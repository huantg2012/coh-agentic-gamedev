import { GAME_CONSTANTS } from '@/config/constants';
import type { RiftCheckpoint } from '@/types/rift-checkpoint';
import type { ActiveRiftRecoveryState } from '../rift-recovery-state';
import { catalog, isWeapon, mechanics } from './catalog';
import { strikeTiming, validStrokePlan } from './melee';

// Only used to recognise a sealed v1 save halfway through one swing.
// No runtime planner, loot roll or HUD reads these historical values.
const oldEdges: Record<string, [number, number, number, number]> = {
  crowbar: [39, 134, 45, 78], baseball_bat: [46, 154, 52, 90], cane: [46, 22, 55, 14],
  telescopic_baton: [45, 112, 50, 66], short_spear: [53, 21, 68, 15], long_spear: [67, 18, 89, 13],
  trident: [52, 42, 63, 32], boar_spear: [59, 26, 74, 19], hook_spear: [58, 24, 70, 18],
  iron_hammer: [38, 30, 45, 22], claw_hammer: [38, 24, 44, 17], mallet: [41, 110, 47, 74],
  pick_hammer: [41, 19, 49, 13], short_knife: [39, 105, 44, 62], dagger: [40, 17, 46, 11],
  machete: [42, 122, 49, 76], sabre: [45, 146, 51, 88], boning_knife: [39, 21, 45, 16],
};
const oldThrusts = [
  { contact: 238, hold: 48, interval: 658, hit: [326, 348], miss: [313, 348] },
  { contact: 372, hold: 44, interval: 922, hit: [440, 472], miss: [433, 472] },
] as const;

// Map the old pose between matching landmarks. Keep both sides of contact
// distinct so a resume can never repay a hit, or skip an unpaid thrust.
type Marker = [number, number];
function remap(t: number, marks: Marker[]) {
  for (let i = 1; i < marks.length; i++) {
    const [a, from] = marks[i - 1]!, [b, to] = marks[i]!;
    if (t === b) return to;
    if (t < b) return Math.min(to - 1e-9, from + (t - a) / (b - a) * (to - from));
  }
  return t;
}

/** An unfinished attack snapshots the whole effect, including its tooltip.
 * Refresh only that text. The saved rule fields must still match the attack
 * rebuilt from the inventory, and the caller checks the original bytes first. */
function refreshTooltips(checkpoint: RiftCheckpoint): RiftCheckpoint {
  const state = checkpoint.state as ActiveRiftRecoveryState;
  const plan = state?.combat?.plan;
  if (state?.phase !== 'active' || !plan?.effects || Array.isArray(plan.effects)) return checkpoint;
  let changed = false;
  const effects = Object.fromEntries(Object.entries(plan.effects).map(([group, effect]) => {
    const current = typeof effect?.id === 'string' && mechanics[effect.id];
    if (!current || typeof effect.text !== 'string' || effect.text === current.text) return [group, effect];
    changed = true;
    return [group, { ...effect, text: current.text }];
  }));
  return changed
    ? { ...checkpoint, state: { ...state, combat: { ...state.combat, plan: { ...plan, effects } } } }
    : checkpoint;
}

/** Call only after checking the original bytes. The returned copy still
 * passes through ordinary combat, inventory and world admission checks. */
export function upgradeStrike(original: RiftCheckpoint, version?: number): RiftCheckpoint {
  const checkpoint = refreshTooltips(original);
  if (version !== 1) return checkpoint;
  const state = checkpoint.state as ActiveRiftRecoveryState;
  const c = state?.combat, a = c?.plan, combo = a?.combo;
  if (state?.phase !== 'active' || !a || !combo || !Object.prototype.hasOwnProperty.call(oldEdges, a.base)) return checkpoint;
  const b = catalog[a.base];
  if (!b || !isWeapon(b) || !validStrokePlan(combo, b)) return checkpoint;
  const { index, rate, to, cancelledAt } = combo;
  const [r2, w2, r3, w3] = oldEdges[a.base]!;
  const extra = (a.effects?.shape?.b ?? 0) / (b.mode === 'fan' ? 1 : 2);
  if (a.reach !== [b.reach, r2, r3][index] || a.width !== [b.width, w2, w3][index]! + extra) return checkpoint;
  const plan = { ...a, reach: b.reach, width: b.width + extra };
  const old = b.type === '矛' && index !== 2 && oldThrusts[index];
  if (!old) return index === 0 ? checkpoint : { ...checkpoint, state: { ...state, combat: { ...c, plan } } };

  const hit = c.weaponUseCommitted, branch = hit ? 'hit' : 'miss';
  const [cut, end] = old[branch], t = c.swingElapsedMs;
  const activeEnd = a.contact + old.hold / rate;
  const phase = t < a.contact ? 'windup' : t < activeEnd ? 'active' : 'recovery';
  if (a.contact !== old.contact / rate || a.interval !== (to === 'rest' ? old.interval : end) / rate ||
    c.phase !== phase || !Number.isFinite(t) || t < 0 || t >= a.interval ||
    !Number.isFinite(c.cooldownRemainingMs) || Math.abs(c.cooldownRemainingMs + t - a.interval) > 1e-4 ||
    c.contactElapsedMs !== (hit ? a.contact : 0) || !Number.isFinite(c.contactRemainingMs) ||
    Math.abs(c.contactRemainingMs - (hit ? Math.max(0, activeEnd - t) : 0)) > 1e-5 ||
    (cancelledAt !== undefined && (cancelledAt < cut / rate || cancelledAt >= end / rate || cancelledAt > t)))
    return checkpoint;

  const clock = strikeTiming(a.base, combo);
  const link = strikeTiming(a.base, { ...combo, to: branch });
  const marks: Marker[] = [[0, 0], [a.contact, clock.contact], [activeEnd, clock.contact + clock.hold],
    [cut / rate, hit ? clock.hitCut : clock.missCut], [end / rate, link.interval]];
  if (to === 'rest') marks.push([a.interval, clock.interval]);
  const elapsed = remap(t, marks);
  const next = { ...combo };
  if (cancelledAt !== undefined) next.cancelledAt = remap(cancelledAt, marks);
  const combat = {
    ...c, plan: { ...plan, combo: next, contact: clock.contact, interval: clock.interval },
    swingElapsedMs: elapsed, cooldownRemainingMs: clock.interval - elapsed,
    contactElapsedMs: hit ? clock.contact : 0,
    contactRemainingMs: hit ? Math.max(0, clock.contact + clock.hold - elapsed) : 0,
  };
  const modifiers = state.player?.speedModifiers;
  if (!Array.isArray(modifiers) || modifiers.some(row => !Array.isArray(row) || row.length !== 2)) return checkpoint;
  const attacks = modifiers.filter(([key]) => key === 'attack');
  if (attacks.length > 1 || (attacks.length && attacks[0]![1] !== GAME_CONSTANTS.COMBAT.ATTACK_SELF_SLOW))
    return checkpoint;
  const slow = elapsed < .8 * clock.interval;
  const speedModifiers = modifiers.filter(([key]) => key !== 'attack');
  if (slow) speedModifiers.push(['attack', GAME_CONSTANTS.COMBAT.ATTACK_SELF_SLOW]);
  return { ...checkpoint, state: { ...state, combat, player: { ...state.player, speedModifiers } } };
}
