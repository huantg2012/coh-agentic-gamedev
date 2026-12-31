import type { TitanRules } from '@/generation/world-study/field-pressure';
import type { Vector2 } from '@/types/game-types';
import type { OccluderGrid } from '@/types/map-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';

/** Fixed ground coordinates. The scene owns the clock and the single hit
 * ledger. Repainting the telegraph (including on resume) never deals damage. */
export interface TitanStrike extends Vector2 {
  layer?: number;
  yaw: number;
  dueMs: number;
}
export interface TitanState {
  cycle: number;
  resolved: number;
  strikes: TitanStrike[];
}

const NO_STRIKES: readonly TitanStrike[] = [];
const volley = (r: TitanRules) => (r.kind === 'kiln' ? 3 : 1);
const cycleAt = (r: TitanRules, ms: number) =>
  ms < r.firstMs ? -1 : Math.floor((ms - r.firstMs) / r.intervalMs);
const begin = (r: TitanRules, cycle: number) => r.firstMs + r.intervalMs * cycle;
function impact(r: TitanRules, cycle: number, index: number) {
  return begin(r, cycle) + r.windupMs + index * r.spacingMs;
}

export function validTitanState(
  value: unknown,
  rules: TitanRules | undefined,
  ms: number,
  grid: Pick<OccluderGrid, 'rows' | 'cols' | 'tileSize' | 'surface'>,
): boolean {
  if (!rules) return value === undefined;
  const s = value as TitanState | undefined;
  if (
    !s ||
    !Number.isFinite(ms) ||
    ms < 0 ||
    !Number.isSafeInteger(s.cycle) ||
    s.cycle !== cycleAt(rules, ms) ||
    !Array.isArray(s.strikes) ||
    s.strikes.length !== (s.cycle < 0 ? 0 : volley(rules))
  )
    return false;
  let resolved = 0;
  for (const [i, mark] of s.strikes.entries()) {
    if (
      !mark ||
      !Number.isFinite(mark.x) ||
      !Number.isFinite(mark.y) ||
      !Number.isFinite(mark.yaw) ||
      Math.abs(mark.yaw) > Math.PI * 2 + 0.00001 ||
      mark.x < 0 ||
      mark.y < 0 ||
      mark.x >= grid.cols * grid.tileSize ||
      mark.y >= grid.rows * grid.tileSize ||
      (grid.surface ? mark.layer === undefined || !validSurfaceLayer(grid.surface, mark, mark.layer) : mark.layer !== undefined) ||
      mark.dueMs !== impact(rules, s.cycle, i)
    )
      return false;
    if (mark.dueMs <= ms) resolved++;
  }
  return s.resolved === resolved;
}

export function inFootprint(r: TitanRules, m: TitanStrike, p: Vector2): boolean {
  const dx = p.x - m.x,
    dy = p.y - m.y;
  if (r.kind === 'stag') {
    const c = Math.cos(m.yaw),
      s = Math.sin(m.yaw);
    return Math.abs(dx * c + dy * s) <= r.radius * 4 && Math.abs(dy * c - dx * s) <= r.radius;
  }
  const d2 = dx * dx + dy * dy;
  return d2 <= r.radius * r.radius && d2 >= r.inner * r.inner;
}

export class TitanHunt {
  private state: TitanState = { cycle: -1, resolved: 0, strikes: [] };
  private peaceful = false;
  constructor(
    readonly rules: TitanRules,
    private grid: OccluderGrid,
    private cue?: (event: 'call' | 'impact') => void,
  ) {}
  /** Keep the frozen volley clock for cold recovery. Disarm even a telegraph
   * already in progress and hide its marks from rendering and targeting. */
  setFriendly(value: boolean): void {
    this.peaceful = value;
  }
  get friendly() {
    return this.peaceful;
  }
  get marks(): readonly TitanStrike[] {
    return this.peaceful ? NO_STRIKES : this.state.strikes;
  }
  get resolved() {
    return this.peaceful ? 0 : this.state.resolved;
  }
  get cycle() {
    return this.state.cycle;
  }
  get startedMs() {
    return this.cycle < 0 ? Infinity : begin(this.rules, this.cycle);
  }
  exposed(m: TitanStrike, p: Vector2) {
    if (this.grid.surface) {
      const layer = this.grid.sightLayer?.() ?? 0;
      return m.layer === layer && surfaceRay(this.grid.surface, m, p, layer, layer, 14, 14);
    }
    return hasLineOfSight(this.grid, m, p);
  }
  threatens(m: TitanStrike, p: Vector2) {
    return !this.peaceful && inFootprint(this.rules, m, p) && this.exposed(m, p);
  }
  /** A whale leaves a navigable eye in front. A kiln throws a line of
   * staggered impacts. Redirect subsequent marks around solid cover. */
  private place(p: Vector2, yaw: number, distance: number, dueMs: number): TitanStrike {
    const floor = this.grid.surface ? { layer: this.grid.sightLayer?.() ?? 0 } : {};
    if (distance) {
      for (let i = 0; i < 24; i++) {
        const a = yaw + ((i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 12;
        const m = { x: p.x + Math.cos(a) * distance, y: p.y + Math.sin(a) * distance, yaw: a, dueMs, ...floor };
        if (this.grid.surface) {
          if (validSurfaceLayer(this.grid.surface, m, floor.layer!) && this.exposed(m, p)) return m;
        } else if (hasLineOfSight(this.grid, p, m) && hasLineOfSight(this.grid, m, p)) return m;
      }
    }
    return { x: p.x, y: p.y, yaw, dueMs, ...floor };
  }
  advance(ms: number, p: Vector2, yaw: number, hit: (source: string, damage: number) => void) {
    const r = this.rules,
      cycle = cycleAt(r, ms);
    if (cycle < 0) return;
    if (cycle !== this.cycle) {
      const strikes: TitanStrike[] = [];
      for (let i = 0; i < volley(r); i++) {
        const distance = r.kind === 'whale' ? (r.inner + r.radius) * 0.5 : i * r.radius * 1.36;
        strikes.push(this.place(p, yaw, distance, impact(r, cycle, i)));
      }
      this.state = { cycle, resolved: 0, strikes };
      if (!this.peaceful) this.cue?.('call');
    }
    while (this.state.resolved < this.state.strikes.length) {
      const m = this.state.strikes[this.state.resolved]!;
      if (ms < m.dueMs) break;
      this.state.resolved++;
      if (this.peaceful) continue;
      this.cue?.('impact');
      if (this.threatens(m, p)) hit('titan-' + r.kind, r.damage);
    }
  }
  exportState(): TitanState {
    return structuredClone(this.state);
  }
  restore(value: unknown, ms: number) {
    if (!validTitanState(value, this.rules, ms, this.grid)) throw new Error('巨兽袭击记录无效');
    this.state = structuredClone(value as TitanState);
  }
}
