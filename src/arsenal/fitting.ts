import type { GearInstance, GearRank } from '@/types/inventory-types';
import {
  affixes,
  mechanics,
  isWeapon,
  legalRoll,
  minStatTier,
  exclusion,
  mechanismPool,
  statPool,
  rollStat,
  type Base,
  type Gate,
} from '@/systems/arsenal/catalog';
import { describe, trial } from '@/systems/arsenal/describe';
import { opening } from '@/systems/arsenal/melee';
import { attackPlan, attackSeries, evaluate } from '@/systems/arsenal/projection';

export const sections = ['pre', 'condition', 'mechanism', 'matches'] as const;
export type Page = (typeof sections)[number];
export type Position = 'pre' | 'post';
export type Fitting = {
  rank: GearRank;
  pre: string;
  post: string;
  tier: Record<Position, 1 | 2 | 3>;
  last: Position;
  active: boolean;
};
export function empty(): Fitting {
  return { rank: 0, pre: '', post: '', tier: { pre: 1, post: 1 }, last: 'pre', active: false };
}
export const tiers = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
export const pageFor = (id: string): Page =>
  mechanics[id] ? 'mechanism' : affixes[id]?.side === 'P' ? 'pre' : 'condition';
export const slotFor = (id: string): Position => (pageFor(id) === 'pre' ? 'pre' : 'post');
export const other = (pos: Position): Position => (pos === 'post' ? 'pre' : 'post');
export const wordOf = (id: string) => (mechanics[id] || affixes[id])!;
export const linkOf = (id: string) => (mechanics[id] ? 'mechanism:' : 'affix:') + id;
export const matching = (b: Base) => ({
  pre: statPool(b, 'P'),
  condition: statPool(b, 'S'),
  mechanism: mechanismPool(b),
});

// Each side remains visible even when the other side rules out a candidate.
// Use the same conflict check as the game when testing either direction.
export function clash(b: Base, s: Fitting, id: string) {
  const across = affixes[s[other(slotFor(id))]],
    candidate = affixes[id];
  return across && candidate && exclusion(b, candidate, across) ? across : undefined;
}

function setTier(s: Fitting, pos: Position, tier: number) {
  s.tier[pos] = Math.max(1, s.rank - 1, Math.min(s.rank, tier)) as 1 | 2 | 3;
}

/** A click on a candidate always expresses a slot choice. Never roll the other
 * slot, or replace a second choice behind the player's back. */
export function choose(b: Base, s: Fitting, id: string) {
  if (clash(b, s, id)) return;
  const side = slotFor(id);
  const remove = id === s[side];
  s[side] = remove ? '' : id;
  s.last = remove ? other(side) : side;
  const count = Number(!!s.pre) + Number(!!s.post);
  const upgrading = s.rank === 1 && count === 2;
  s.rank = (count === 2 && s.rank === 3 ? 3 : count) as GearRank;
  setTier(s, side, s.rank);
  // Both selection orders start with the same default tiers. Replacing a
  // word at the same rank leaves a deliberately adjusted opposite tier alone.
  setTier(s, other(side), upgrading ? s.rank : s.tier[other(side)]);
  if (side === 'post') s.active = false;
}

/** Asking for a specific quality instead of picking words explicitly fills
 * missing slots with a legal example, keeping the latest choice on downgrade. */
export function grade(b: Base, s: Fitting, rank: GearRank) {
  if (s.rank === rank) return;
  if (!rank) {
    Object.assign(s, empty());
    return;
  }
  s.rank = rank;
  if (rank === 1 && s.pre && s.post) s[other(s.last)] = '';
  if (!s.pre && (rank > 1 || !s.post)) s.pre = statPool(b, 'P').find((w) => !clash(b, s, w.id))!.id;
  if (rank > 1 && !s.post) s.post = statPool(b, 'S', affixes[s.pre])[0]?.id ?? mechanismPool(b)[0]!.id;
  if (!s.post) s.active = false;
  setTier(s, 'pre', rank);
  setTier(s, 'post', rank);
}
export function canToggleTier(b: Base, s: Fitting, pos: Position) {
  return !!affixes[s[pos]] && minStatTier(b, s.rank, pos === 'pre' ? 'P' : 'S') < s.rank;
}
export function toggleTier(b: Base, s: Fitting, pos: Position) {
  if (!canToggleTier(b, s, pos)) return;
  setTier(s, pos, s.tier[pos] === s.rank ? s.rank - 1 : s.rank);
}
export function fromGear(g: GearInstance): Fitting {
  const r = g.roll!,
    s = empty();
  s.rank = r.rank;
  s.pre = r.prefix?.id ?? '';
  s.post = r.mechanism ?? r.suffix?.id ?? '';
  s.last = s.post ? 'post' : 'pre';
  setTier(s, 'pre', r.prefix?.tier ?? 1);
  setTier(s, 'post', r.suffix?.tier ?? 1);
  return s;
}

export const situations: Record<Exclude<Gate, 'always'>, [string, string]> = {
  light: ['超过半载', '半载及以下'],
  full: ['不超过 ¾ 载重', '超过 ¾ 载重'],
  calm: ['被追击', '未被追击'],
  chase: ['未被追击', '被追击'],
  high: ['污染低于 75', '污染达到 75'],
};
export function project(b: Base, s: Fitting) {
  const g = trial(b, s.rank, s.pre, s.post);
  if (s.pre) g.roll!.prefix = rollStat(affixes[s.pre]!, s.tier.pre);
  if (g.roll!.suffix) g.roll!.suffix = rollStat(affixes[s.post]!, s.tier.post);
  if (!legalRoll(b, g.roll!)) throw Error('试算词缀组合无效 ' + b.id);
  const z = describe(g);
  const gate = affixes[s.post]?.when;
  const on = s.active;
  const stats = gate
    ? evaluate(z.kit, {
        weight: Math.round(z.z.condition.capacity * (gate === 'full' && on ? 0.9 : gate === 'light' && on ? 0.4 : 0.6)),
        capacity: z.z.condition.capacity,
        pollution: gate === 'high' && on ? 80 : 0,
        chase: gate === 'chase' ? on : gate === 'calm' && !on,
        fire: 0,
      })
    : z.z;
  const plan = isWeapon(b) ? attackPlan(g, stats, 1, opening) : undefined;
  return { g, z, stats, plan, series: plan ? attackSeries(g, stats) : [], gate: gate && gate !== 'always' ? gate : undefined };
}
export type Projection = ReturnType<typeof project>;
