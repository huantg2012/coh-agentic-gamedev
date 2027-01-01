import { mix32 } from '@/generation/seed-fork';
import { RIFT_RELIEF } from '@/generated/rift-relief';
import type { TileMapData } from '@/types/map-types';
import type { DistrictPlan } from './rift-districts';
import { habitatPlan, type HabitatPose } from './rift-habitats';
import type { RiftDeck } from './rift-surface';

export interface RiftReliefPolicy {
  readonly worldId: string;
  readonly rise: number;
  readonly scale: number;
  readonly basinDepth: number;
  readonly deckName: string;
  readonly building: string;
  readonly wallHeight: number;
  readonly coverHeight: number;
  /** Omitted in the first revision-15 previews. Their signatures remain replayable. */
  readonly siteRule?: 2 | 3;
}

export function validRiftRelief(value: unknown, worldId: string): value is RiftReliefPolicy {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as RiftReliefPolicy;
  const between = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  return (
    ((Object.keys(value).length === 8 && !('siteRule' in p)) ||
      (Object.keys(value).length === 9 && (p.siteRule === 2 || p.siteRule === 3))) &&
    p.worldId === worldId &&
    between(p.rise, 20, 90) &&
    between(p.scale, 128, 320) &&
    between(p.basinDepth, 10, 70) &&
    between(p.wallHeight, 48, 90) &&
    between(p.coverHeight, 8, 30) &&
    [p.deckName, p.building].every((name) => typeof name === 'string' && name.trim() && name.length <= 24)
  );
}
// The names are part of the hashed recipe used by old links and drafts.
const oldTitles: Record<string, string> = {
  'crystal-fibre': '结晶根窟',
  'cinder-ridge': '装料棚',
  'ruptured-film': '残存货舱',
};
export function createRiftRelief(worldId: string, rule?: 2 | 3): RiftReliefPolicy {
  const policy = RIFT_RELIEF.find((r) => r.worldId === worldId);
  if (!validRiftRelief(policy, worldId)) throw Error('Unknown relief: ' + worldId);
  if (rule === 2) return { ...policy, building: oldTitles[worldId]!, siteRule: 2 };
  return { ...policy };
}

const bell = (v: number) => Math.exp(-v * v);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** A landform follows its places and ground plan. Low frequency relief creates
 * sight breaks; the noise-free corridors around a bridge are load-bearing. */
export function makeRelief(
  map: TileMapData,
  plan: DistrictPlan,
  p: RiftReliefPolicy,
  seed: number,
  decks: readonly RiftDeck[],
  building?: HabitatPose,
): Float32Array {
  const { cols, rows, tileSize: u } = map;
  const heights = new Float32Array(cols * rows);
  const a = plan.places.find((place) => place.role === 'arrival')!;
  const high = plan.places.find((place) => place.role === 'landmark')!;
  const low = plan.places.find((place) => place.role === 'depth')!;
  const phi = (mix32(seed, 'rift-relief') / 4294967296) * Math.PI * 2;
  const width = cols * u,
    height = rows * u;
  const scale = p.scale;
  const raw = (x: number, y: number) => {
    const highDist = Math.hypot(x - high.x, y - high.y),
      lowDist = Math.hypot(x - low.x, y - low.y);
    const spur = 0.38 * p.rise * bell(highDist / scale) - p.basinDepth * 0.6 * bell(lowDist / scale);
    const axis = height * 0.5 + 58 * Math.sin(x / 221 + phi);
    switch (plan.archetype) {
      case 'grove': {
        // Forked crowns of roots give way to shallow, connected hollows.
        const angle = 0.68 * Math.sin((x - high.x) / 297 + phi);
        const crag = Math.cos((y - high.y) / 84 + angle) * Math.sin((x - high.x) / 145 + angle + phi);
        const fork = bell((Math.abs(y - axis) - Math.abs(x - width / 2) * 0.52) / 103);
        return spur + p.rise * (0.54 * crag + 0.59 * fork - 0.27);
      }
      case 'ridge': {
        // The haul road sits above a lateral drainage trench, with a low
        // saddle between the platforms. Which bank hosts the trench varies.
        const across = (y - axis) * (low.y < axis ? -1 : 1);
        const saddle = 0.76 + 0.21 * Math.sin((x - high.x) / 181 + phi);
        return spur + p.rise * bell(across / scale) * saddle - p.basinDepth * bell((across - 230) / 136);
      }
      case 'inlet': {
        // The land falls toward an off-centre anchorage. Unequal sand bars
        // flank the two piers, so walking back reveals a different skyline.
        const radius = Math.hypot((x - width * 0.57) / (width * 0.46), (y - axis) / (height * 0.5));
        const sand = Math.sin(y / 81 + Math.sin(x / 199) + phi) * 0.29;
        return spur + p.rise * (clamp(radius) + sand) - p.basinDepth * bell(radius * 1.65);
      }
    }
  };
  // Blend the approach to a single foundation before clipping the grade.
  // Real arch rings, water lines and bulkheads must not buckle on a steep bank.
  const planSize = building && habitatPlan(building.site);
  const pad = building &&
    planSize && {
      x: building.x,
      y: building.y,
      h: raw(building.x, building.y),
      w: (building.turn % 2 ? planSize.depth : planSize.width) / 2 + 8,
      d: (building.turn % 2 ? planSize.width : planSize.depth) / 2 + 8,
    };
  const datum = raw(a.x, a.y);
  let lowest = Infinity;
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * u,
        y = (row + 0.5) * u;
      let value = raw(x, y);
      for (const d of decks) {
        const axial = Math.abs(d.axis === 'x' ? x - d.x : y - d.y);
        const lateral = Math.abs(d.axis === 'x' ? y - d.y : x - d.x);
        const t = clamp(
          Math.hypot(Math.max(0, axial - d.halfLength - 16), Math.max(0, lateral - d.halfWidth - 16)) / 160,
        );
        const base = raw(d.x, d.y);
        value = base + (value - base) * t * t * (3 - 2 * t);
      }
      if (pad) {
        const gap = Math.hypot(
          Math.max(0, Math.abs(x - pad.x) - pad.w),
          Math.max(0, Math.abs(y - pad.y) - pad.d),
        );
        if (gap < 120) {
          let fade = 120;
          for (const d of decks) {
            const dx = Math.max(0, Math.abs(x - d.x) - (d.axis === 'x' ? d.halfLength : d.halfWidth) - 8);
            const dy = Math.max(0, Math.abs(y - d.y) - (d.axis === 'y' ? d.halfLength : d.halfWidth) - 8);
            fade = Math.min(fade, Math.hypot(dx, dy));
          }
          const t = clamp(gap / Math.max(1, fade + gap * (1 - fade / 120)));
          value = pad.h + (value - pad.h) * t * t * (3 - 2 * t);
        }
      }
      const h = Math.round((value - datum) * 16) / 16;
      lowest = Math.min(lowest, h);
      heights[row * cols + col] = h;
    }
  // A high entry must not create a clipped, perfectly flat basin floor.
  const lift = Math.max(0, -88 - lowest);
  for (let i = 0; i < heights.length; i++) heights[i] = Math.min(176, heights[i]! + lift);
  // Clipping the gradient preserves continuous approaches to all old
  // standable points without flattening the major silhouettes.
  const limit = u * 0.39;
  for (const delta of [1, -1, cols, -cols]) {
    const end = delta > 0 ? heights.length : -1;
    for (let i = delta > 0 ? delta : heights.length + delta - 1; i !== end; i += Math.sign(delta)) {
      if (Math.abs(delta) === 1 && Math.floor(i / cols) !== Math.floor((i - delta) / cols)) continue;
      const b = heights[i - delta]!;
      heights[i] = Math.min(b + limit, Math.max(b - limit, heights[i]!));
    }
  }
  return heights;
}
