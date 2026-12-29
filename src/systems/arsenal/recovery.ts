/** Check the transaction that joins inventory, action and world. This module
 * never reads a live store. It also runs during cold admission, before a scene exists. */
import type { InventoryState, InventoryItem, RunInventoryLedger } from '@/types/inventory-types';
import type { ActiveRiftRecoveryState } from '../rift-recovery-state';
import type { CombatRuntimeState } from '../combat-system';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { opening } from './melee';
import { assemble, evaluate, attackPlan, type Condition } from './projection';
import { gearOf, validGear } from './catalog';
import { validDiscoveryRun, pileGear } from './loot';
import { searchPlan } from './events';
import { breachPlan } from './tools';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const conditions = (c: Condition) =>
  !!c &&
  Number.isSafeInteger(c.weight) &&
  c.weight >= 0 &&
  Number.isSafeInteger(c.capacity) &&
  c.capacity > 0 &&
  c.weight <= c.capacity &&
  Number.isFinite(c.pollution) &&
  c.pollution >= 0 &&
  c.pollution <= 100 &&
  typeof c.chase === 'boolean' &&
  Number.isInteger(c.fire) &&
  c.fire >= 0 &&
  c.fire <= 2;

function validStrike(combat: CombatRuntimeState, inventory: Readonly<InventoryState>) {
  const plan = combat.plan;
  if (!plan) return true;
  const { start, ...saved } = plan;
  if (
    !start ||
    !conditions(start.condition) ||
    typeof start.disabled !== 'boolean' ||
    !Number.isFinite(start.growth) ||
    start.growth < 1 ||
    start.growth > 2
  )
    return false;
  const w = start.weapon,
    item = inventory.items.find((x) => x.id === plan.id);
  if (
    !w ||
    w.id !== plan.id ||
    w.definitionId !== combat.swingWeaponId ||
    w.stage !== 'tool' ||
    !Number.isSafeInteger(w.usesRemaining) ||
    w.usesRemaining < 1 ||
    (w.roll ? !validGear(w, 'weapon') : !WEAPON_DATA[w.definitionId])
  )
    return false;
  const ledger = inventory.run!,
    eq = inventory.equipment;
  const receipt = ledger.actionReceipts?.['strike:' + combat.attackSequence];
  const remaining = w.usesRemaining - Number(combat.weaponUseCommitted);
  if (
    !ledger.carriedOutIds.includes(w.id) ||
    !!receipt !== combat.weaponUseCommitted ||
    combat.weaponUseCommitted !== !!combat.hitSet.length ||
    combat.hitNoiseSent !== !!receipt ||
    (receipt && (receipt.itemId !== w.id || receipt.usesLeft !== remaining || combat.swingElapsedMs < plan.contact))
  )
    return false;
  let kit;
  if (remaining === 0) {
    if (item || eq.weaponId || !receipt?.broken || !ledger.destroyedIds.includes(w.id)) return false;
    // The last hit has already been paid. Rebuild the old kit only for verifying
    // the recorded motion, never for a second hit or to equip the weapon again.
    const before = { ...eq, weaponId: w.id, disabled: [...(eq.disabled ?? []), ...(start.disabled ? [w.id] : [])] };
    const original: InventoryItem = { id: w.id, kind: 'weapon', location: { kind: 'carried' }, weapon: w };
    kit = assemble({ equipment: before, items: [...inventory.items, original] });
  } else {
    if (
      item?.kind !== 'weapon' ||
      eq.weaponId !== w.id ||
      !!eq.disabled?.includes(w.id) !== start.disabled ||
      !same({ ...w, usesRemaining: remaining }, item.weapon)
    )
      return false;
    kit = assemble(inventory);
  }
  const passage = ledger.meleeVersion ? (plan.combo ?? opening) : undefined;
  if (plan.combo && plan.combo.from !== 'rest') {
    const previous = ledger.actionReceipts?.['strike:' + (combat.attackSequence - 1)];
    if ((plan.combo.from === 'hit') !== !!previous) return false;
  }
  return !kit.conflicts.length && same(attackPlan(w, evaluate(kit, start.condition), start.growth, passage), saved);
}

function validActions(combat: CombatRuntimeState, ledger: RunInventoryLedger) {
  const { serial, report } = combat.field!,
    t = report.totals;
  const entries = Object.entries(ledger.actionReceipts ?? {});
  if (
    serial > entries.length ||
    t.swings !== combat.attackSequence ||
    t.wear !== t.contacts ||
    t.contacts > t.swings ||
    t.hits > t.contacts * 3 ||
    t.kills > t.hits ||
    t.tools < t.openedTools ||
    t.spent > t.fires ||
    t.fires - t.spent < combat.field!.fire ||
    t.alerts > t.noise ||
    Object.values(report.use).reduce((sum, n) => sum + n, 0) !== serial
  )
    return false;
  const opens = new Set<string>(),
    strikes: { sequence: number; id: string; left: number }[] = [];
  const prefix = 'open:' + ledger.id + ':';
  for (const [key, v] of entries) {
    if (
      !v ||
      !ledger.carriedOutIds.includes(v.itemId) ||
      !Number.isSafeInteger(v.usesLeft) ||
      v.usesLeft < 0 ||
      v.broken !== (v.usesLeft === 0) ||
      (v.broken && !ledger.destroyedIds.includes(v.itemId))
    )
      return false;
    if (key.startsWith('open:')) {
      if (!key.startsWith(prefix) || !v.broken || opens.has(v.itemId)) return false;
      opens.add(v.itemId);
    } else if (key.startsWith('strike:')) {
      const sequence = Number(key.slice(7));
      if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > t.swings || key !== 'strike:' + sequence)
        return false;
      strikes.push({ sequence, id: v.itemId, left: v.usesLeft });
    }
  }
  if (opens.size !== serial || strikes.length !== t.wear) return false;
  for (let i = 1; i <= serial; i++) if (!ledger.actionReceipts?.[prefix + i]) return false;
  strikes.sort((a, b) => a.sequence - b.sequence);
  return strikes.every(
    (v, i) => !opens.has(v.id) && (!i || (v.id === strikes[i - 1]!.id && v.left + 1 === strikes[i - 1]!.left)),
  );
}

function validReveals(value: ActiveRiftRecoveryState, inventory: Readonly<InventoryState>) {
  const ledger = inventory.run!;
  if (!validDiscoveryRun(ledger, inventory.arsenal)) return false;
  const reveals = new Map(ledger.gearReveals!.map((r) => [r.key, r]));
  let first = ledger.firstAtStart;
  const items = new Map(inventory.items.map((i) => [i.id, i]));
  for (const [key, ids] of Object.entries(ledger.revealedNodes)) {
    if (!Array.isArray(ids) || ids.length !== 1) return false;
    const item = items.get(ids[0]!);
    if (!item || item.kind === 'contaminant') continue;
    const g = gearOf(item),
      r = reveals.get(key);
    if (!r || !g?.roll || g.definitionId !== r.base || g.roll.origin !== r.origin ||
        !validGear(g, item.kind)) return false;
    if (item.kind === 'weapon') first = true;
    reveals.delete(key);
  }
  if (reveals.size || first !== inventory.firstWeaponDiscovered) return false;
  for (const node of value.search.nodes) {
    if (node.kind !== 'kindling' || node.weaponRoll.state === 'unrolled') continue;
    const draw = pileGear(ledger, node.id, node.tier ?? 'safe', value.search.runSeed, node.allowWeapon !== false);
    const actual = node.revealedItem;
    if (
      draw
        ? !actual || actual.id !== draw.id || actual.kind !== draw.kind || !same(gearOf(actual), gearOf(draw))
        : !!actual
    )
      return false;
  }
  return true;
}

export function validArsenalRecovery(value: ActiveRiftRecoveryState, inventory: Readonly<InventoryState>) {
  const { combat, search, tools } = value,
    field = combat.field,
    ledger = inventory.run!;
  if (!field) return ledger.arsenalVersion === undefined;
  if (
    ledger.arsenalVersion !== 8 ||
    !validActions(combat, ledger) ||
    !validStrike(combat, inventory) ||
    !validReveals(value, inventory)
  )
    return false;
  const kit = assemble(inventory);
  if (
    kit.conflicts.length ||
    (field.fire && !kit.effects.source && !kit.effects.sink) ||
    field.enemies.some((e) => !combat.enemies.some((row) => row.id === e.id))
  )
    return false;
  const dash = tools.catalog?.effects.find((e) => e.resolvedParams.familyId === 'dash');
  if (dash?.sourceInstanceId !== field.landing?.itemId) return false;
  if (dash && ledger.actionReceipts?.[dash.actionId]?.usesLeft !== field.landing!.before - 1) return false;
  const lock = field.search;
  if (lock?.node !== search.channel?.nodeId || lock?.duration !== search.channel?.durationMs) return false;
  if (lock) {
    const { condition: c, silenced } = lock;
    if (!conditions(c) || typeof silenced !== 'boolean') return false;
    const restored = searchPlan(evaluate(kit, c), c.weight, c.capacity, silenced, c.fire);
    if (
      lock.duration !== restored.duration ||
      lock.reserved !== restored.reserved ||
      lock.full !== restored.full ||
      lock.mutter !== restored.mutter ||
      lock.sound !== restored.sound
    )
      return false;
  }
  const cast = field.cast;
  if (cast) {
    const item = inventory.items.find((i) => i.id === cast.id);
    if (
      dash ||
      inventory.equipment.toolIds[cast.slot] !== cast.id ||
      inventory.equipment.breach?.[cast.id] !== cast.kind ||
      item?.kind !== 'contaminant' ||
      combat.phase !== 'idle'
    )
      return false;
    const plan = breachPlan(item.contaminant, cast.kind);
    if (!plan || cast.time !== plan.time + (cast.kind === 'rush' ? kit.penalties.stiff : 0)) return false;
    if (cast.target && !search.nodes.some((n) => n.id === cast.target && !n.collected)) return false;
  }
  return true;
}
