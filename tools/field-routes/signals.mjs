/** Exercise the real HUD in a blank browser tab without a scene or a save.
 * The fixture supplies only a camera, targets and the environment readings. */
import { PerspectiveCamera } from 'three';
import { InventoryStore } from '../../src/systems/inventory-store.ts';
import { FieldArsenal } from '../../src/systems/arsenal/field.ts';
import { caseRun } from '../../src/systems/arsenal/cases.ts';
import { instruments } from '../../src/systems/arsenal/reading.ts';
import { EquipmentReadout } from '../../src/systems/crystal/gear-readout.ts';
import { CombatSystem } from '../../src/systems/combat-system.ts';

export function readSignals() {
  const camera = new PerspectiveCamera(72, 1.5, 1, 350);
  camera.position.set(0, 14, 0);
  const display = new EquipmentReadout();
  let chasing = false,
    quiet = false;
  const field = new FieldArsenal(new InventoryStore(), {
    p: () => 94,
    wardBonus: () => 0,
    silenced: () => quiet,
    chasing: () => chasing,
    shotBlocked: () => false,
  });
  const plan = caseRun(['crowbar'], { steps: [] }).initialAttack;
  const victim = { id: 'first', hp: 65, slow: 0, immobile: false };
  const actor = { id: 'first', hp: 65, visibility: 1, position: { x: 0, y: -33 }, state: 'chase' };
  const spy = { id: 'nearby', hp: 65, visibility: 1, position: { x: 8, y: -95 }, state: 'patrol' };
  const mark = { plan, firstContact: 'body:first', victims: [victim] };
  const untouched = JSON.stringify(field.capture());
  const read = (overrides = {}, target = mark) => {
    const equipment = instruments(field, true, target);
    const frame = {
      equipment,
      player: { attack: { phase: 'idle' } },
      enemies: [actor, { ...spy, ...overrides }],
    };
    display.update(frame, camera, {}, () => 1);
    const aim = display.root.querySelector('.gear-aim');
    return !aim.hidden && aim.textContent.includes('附近还有敌人');
  };
  const risks = [
    read(),
    read({ visibility: 0 }),
    read({ visibility: .019 }),
    read({ visibility: .02 }),
    read({ position: { x: 80, y: -32 } }),
    read({ position: { x: 0, y: 24 } }),
    read({ hp: 0 }),
    read({ state: 'chase' }),
    read({ state: 'alert' }),
    read({ position: { x: 0, y: -228 } }),
    read({ position: { x: 0, y: -228 } }, { ...mark, victims: [{ ...victim, hp: plan.high }] }),
    read({}, { ...mark, firstContact: 'obstacle' }),
  ];
  const calm = instruments(field, true).search;
  chasing = true;
  const chase = instruments(field, true).search;
  quiet = true;
  risks.push(read(), read({ position: { x: 2, y: -54 } }));
  const two = instruments(field, false, { ...mark, victims: [victim, { ...victim, id: 'next' }] }).aim;
  const body = { id: 'body:first', isAlive: () => true, getPosition: () => actor.position };
  const core = {
    id: 'core:small:0',
    hostId: 'small',
    isAlive: () => true,
    getPosition: () => ({ x: 0, y: -18 }),
  };
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    hooks: { arsenal: field },
    phase: 'idle',
    player: { getPosition: () => ({ x: 0, y: 0 }), getFacingAngle: () => -Math.PI / 2 },
    ai: {},
    plan: { ...plan, targets: 1 },
    meleeTargets: [],
    bodyTargets: new Map([['first', body]]),
    enemies: new Map([['first', { health: 65, alive: true }]]),
    occluders: { tileSize: 8, isOpaque: () => false },
    externalTargets: [{ collectMeleeTargets: (out) => out.push(core) }],
  });
  const checkCore = (see, visible, enemy) => {
    const preview = combat.visibleStrike(see);
    const equipment = instruments(field, true, preview);
    display.update({ equipment, player: { attack: { phase: 'idle' } }, enemies: [enemy] }, camera, {}, visible);
    const aim = display.root.querySelector('.gear-aim');
    return [
      preview.victims.length,
      !aim.hidden && aim.textContent.includes('只能击中核心'),
      !display.root.querySelector('.gear-search').hidden,
    ];
  };
  const intercepted = [
    checkCore(
      () => true,
      () => 1,
      actor,
    ),
    checkCore(
      () => true,
      () => 0,
      actor,
    ),
    checkCore(
      (p) => p.y < -20,
      () => 1,
      actor,
    ),
    checkCore(
      (p) => p.y > -20,
      () => 1,
      actor,
    ),
    checkCore(
      () => true,
      () => 1,
      { ...actor, visibility: 0 },
    ),
    checkCore(
      () => true,
      () => 1,
      { ...actor, position: { x: 0, y: 24 } },
    ),
  ];
  combat.plan = { ...plan, targets: 2 };
  intercepted.push(
    checkCore(
      () => true,
      () => 1,
      actor,
    ),
  );
  const second = { ...actor, id: 'second', position: { x: 6, y: -36 } };
  combat.bodyTargets.set('second', { ...body, id: 'body:second', getPosition: () => second.position });
  combat.enemies.set('second', { health: 65, alive: true });
  const mixed = combat.visibleStrike(() => true);
  const mixedFrame = { equipment: instruments(field, true, mixed), player: { attack: { phase: 'idle' } } };
  const blocked = (enemy, see) => {
    display.update({ ...mixedFrame, enemies: [actor, enemy] }, camera, {}, see);
    const aim = display.root.querySelector('.gear-aim');
    return !aim.hidden && aim.textContent.includes('也会击中核心');
  };
  const shared = [
    mixed.victims.length,
    mixed.intercept?.enemy,
    mixedFrame.equipment.aim?.detail.includes('污染 +5'),
    blocked(second, () => 1),
    blocked({ ...second, visibility: 0 }, () => 1),
    blocked({ ...second, position: { x: 0, y: 24 } }, () => 1),
    blocked(second, () => 0),
    blocked(second, () => .019),
    blocked(second, () => .02),
  ];
  return {
    risks,
    search: [calm, chase].map((s) => s.startsWith('有敌人在追你')),
    warn: two.warn,
    sources: two.targets.map((t) => t.alertRadius),
    intercepted,
    shared,
    unchanged: untouched === JSON.stringify(field.capture()),
  };
}
