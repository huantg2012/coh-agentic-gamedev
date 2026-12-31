import type { CrystalPopulation, Species } from '@/generation/world-study/crystal-fauna';

export function describeExposure(row: Species) {
  return {
    title: `${row.name} · ${row.affliction}　${row.kind === 'paint' ? '当心脚下，快离开' : '快离开这片区域'}`,
    rate: `未计防护　减速 ${row.slow}%　每秒 ${row.damage} 点伤害、${row.pollution} 点污染`,
  };
}

export interface ExposureState {
  host: string | null;
  remainingMs: number;
}
export function validExposure(v: unknown, ids: ReadonlySet<string>): v is ExposureState {
  const s = v as ExposureState;
  return (
    !!s &&
    (s.host === null || ids.has(s.host)) &&
    Number.isFinite(s.remainingMs) &&
    s.remainingMs >= 0 &&
    s.remainingMs <= 1000
  );
}

// One shared damage clock prevents repeated edge crossings or overlapping
// colonies from bypassing the tick interval. Interference clears on exit.
export class CrystalExposure {
  private next: string | null = null;
  private state: ExposureState = { host: null, remainingMs: 0 };
  constructor(
    readonly population: CrystalPopulation,
    private speed: (scale: number) => void,
    private readonly touchesGround: () => boolean = () => true,
  ) {}
  get active(): Species | undefined {
    return this.state.host ? this.population[this.state.host] : undefined;
  }
  get remaining() {
    return this.state.remainingMs;
  }
  contact(id: string) {
    if (!this.touchesGround()) return;
    const row = this.population[id]!;
    if (!this.next || row.slow > this.population[this.next]!.slow) this.next = id;
  }
  tick(ms: number, damage: (id: string, amount: number) => void, pollute: (value: number) => void) {
    const s = this.state;
    if (this.next !== s.host) {
      s.host = this.next;
      this.speed(1 - (this.active?.slow ?? 0) / 100);
    }
    this.next = null;
    if (ms <= 0) return;
    s.remainingMs -= ms;
    const row = this.active;
    if (row && s.host) {
      pollute(row.pollution * ms * 0.001);
      if (s.remainingMs < 0) {
        s.remainingMs += 1000;
        damage(s.host, row.damage);
      }
    } else s.remainingMs = Math.max(0, s.remainingMs);
  }
  export() {
    return { ...this.state };
  }
  restore(state: ExposureState) {
    this.next = null;
    this.state = { ...state };
  }
}
