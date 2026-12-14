// No game, input emulation or storage. Drive real combat against angularly
// separated targets and compare its held frame with the workshop renderer.
import assert from 'node:assert/strict';
import { Vector3, MathUtils } from 'three';
import { CombatSystem } from '@/systems/combat-system';
import { CRYSTAL_SWINGS } from '@/generated/crystal-swings';
import { WEAPON_ATTACK_PROFILES } from '@/generated/weapon-data';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { Hands, groveFieldOfView, groveAspect } from '@/systems/crystal/equipment';
import { handTakes } from '@/dev/showroom/cast-takes';
import { strokeContactProgress, strokeImpact } from '@/systems/motion/crystal-contact';
import { readModels } from './read-models.mjs';

const base = WEAPON_ATTACK_PROFILES.crowbar;
const interval = base.minIntervalMs;
const ids = Object.keys(CRYSTAL_SWINGS);
const origin = { x: 80, y: 80 };
function fixture(bearings, { firstPerson = true, blocked = false, consume = true } = {}) {
  const combat = new CombatSystem();
  const hits = [],
    cues = [];
  let uses = 0;
  const targets = bearings.map((deg, i) => ({
    id: 'n' + i,
    angle: deg,
    getPosition() {
      const a = MathUtils.degToRad(this.angle);
      return { x: 80 + 30 * Math.cos(a), y: 80 + 30 * Math.sin(a) };
    },
    isAlive: () => true,
    applyHit(damage) {
      const contact = combat.getResolvingStroke();
      assert.equal(Boolean(contact), firstPerson);
      hits.push([this.angle, damage, contact]);
    },
  }));
  Object.assign(combat, {
    player: {
      getPosition: () => origin,
      getFacingAngle: () => 0,
      setSpeedModifier() {},
      clearSpeedModifier() {},
    },
    occluders: { cols: 20, rows: 20, tileSize: 8, version: 0, isOpaque: (x) => blocked && x === 12 },
    ai: { getEnemies: () => [] },
    hooks: {
      firstPersonStrokes: firstPerson,
      onNoise() {},
      onCue: (id) => cues.push(id),
      consumeWeaponUse() {
        uses++;
        return consume;
      },
    },
    stepFx() {},
    drawVisuals() {},
  });
  combat.configureWeapon('crowbar_plain', 7);
  combat.registerMeleeTargets({ collectMeleeTargets: (out) => out.push(...targets) });
  combat.enableRuntimeRecovery({
    signature: 'contact',
    runSeed: 7,
    externalTargetIds: targets.map((t) => t.id),
  });
  function advance(ms, step = 16) {
    while (ms > 1e-8) {
      const dt = Math.min(ms, step);
      combat.update(dt);
      ms -= dt;
    }
  }
  return { combat, hits, cues, advance, targets, uses: () => uses };
}

// Swing selection and the damage stream must not depend on the frame rate.
for (const step of [100, 1000 / 60]) {
  const { combat, hits, advance, cues, uses } = fixture([-24, 24]);
  combat.requestPlayerAttack();
  for (const id of ids) {
    assert.equal(combat.getWeaponVisualState().stroke.id, id);
    advance(interval - 133, step);
    const state = combat.exportRuntimeState();
    assert.equal(state.stroke.id, id);
    combat.requestPlayerAttack();
    combat.requestPlayerAttack(); // at most one buffered intent
    advance(133, step);
  }
  assert.deepEqual(
    hits.map(([angle]) => angle),
    [24, -24, -24, 24, 24, -24],
  );
  assert.equal(uses(), 3);
  assert.equal(cues.filter((c) => c === 'combat.cue.swing').length, 4);
  assert.equal(combat.getSwingSnapshot().sequence, 5);
  assert.equal(combat.getWeaponVisualState().stroke.id, ids[0]);
}
for (const options of [{ blocked: true }, { consume: false }]) {
  const { combat, hits, cues, advance } = fixture([0], options);
  combat.requestPlayerAttack();
  advance(215);
  assert.equal(combat.getWeaponVisualState().contactRemainingMs, 0);
  assert(!hits.length && !cues.includes('combat.cue.hit'));
}
const legacy = fixture([20, -20], { firstPerson: false });
legacy.combat.requestPlayerAttack();
legacy.advance(interval);
assert.deepEqual(
  legacy.hits.map((h) => h[0]),
  [-20, 20],
);
assert.equal(legacy.combat.getWeaponVisualState().stroke, undefined);
// Yaw follows the near pass. Turning during windup drops the old bearing.
const turning = fixture([0, 78]);
let heading = 0;
turning.combat.player.getFacingAngle = () => heading;
turning.combat.requestPlayerAttack();
turning.advance(70);
heading = MathUtils.degToRad(78);
turning.advance(265);
assert.deepEqual(
  turning.hits.map(([angle]) => angle),
  [78],
);

const interrupted = fixture([27, -26]);
interrupted.combat.requestPlayerAttack();
interrupted.advance(180);
assert.equal(interrupted.hits.length, 1);
interrupted.targets[1].angle = -112;
interrupted.advance(633);
assert.equal(interrupted.hits.length, 1);
interrupted.combat.requestPlayerAttack();
assert.equal(interrupted.combat.getWeaponVisualState().stroke.id, 'forehand');
assert.equal(interrupted.combat.getWeaponVisualState().stroke.from, undefined);

const models = await readModels(['arms', 'lantern']);
const live = new Hands(models),
  studio = new Hands(models);
const takes = handTakes(studio).takes;
const frame = createPresentationFrame();
frame.player.weaponDefinitionId = 'crowbar_plain';
const marker = new Vector3();
const lens = Math.tan(MathUtils.degToRad(groveFieldOfView) * 0.5) * groveAspect;
const crown = live.scene.getObjectByName('GripContact');
// The shaft can follow the correct trace even when the wrist is folded
// almost in half. Compare the metacarpal axis with the actual elbow bone,
// then check the projected directions as well (foreshortening can hide a kink).
const wrist = new Vector3(),
  back = new Vector3(),
  sleeve = new Vector3();
const peak = { left: 0, right: 0, projected: 0 };
function checkWrist(arm, side, ms) {
  arm.rig.getWorldPosition(wrist);
  arm.rig
    .getObjectByName(side + '_Upper')
    .getWorldPosition(sleeve)
    .sub(wrist)
    .normalize();
  back.set(0, 0, 1).transformDirection(arm.rig.matrixWorld);
  const bend = MathUtils.radToDeg(back.angleTo(sleeve));
  const key = side === 'L' ? 'left' : 'right';
  peak[key] = Math.max(peak[key], bend);
  // At a perspective camera the direction at the wrist is proportional
  // to the derivative of (x / -z, y / -z) along each of the two axes.
  for (const axis of [back, sleeve]) {
    axis.set(-axis.x * wrist.z + wrist.x * axis.z, -axis.y * wrist.z + wrist.y * axis.z, 0);
  }
  const apparent = MathUtils.radToDeg(back.angleTo(sleeve));
  peak.projected = Math.max(peak.projected, apparent);
  assert(
    bend < 15 && apparent < 15,
    side + ' wrist at ' + ms + 'ms: ' + bend + '°, projected ' + apparent + '°',
  );
}
for (const clip of [14, 15]) {
  for (let ms = 0; ms <= 2250; ms += 8) {
    takes[clip - 1].sample((ms + 320) * 0.001);
    checkWrist(studio.rightArm, 'R', ms);
    checkWrist(studio.leftArm, 'L', ms);
  }
}
console.log(
  'Peak wrist bend (degrees), left/right/projected:',
  ...Object.values(peak).map((x) => x.toFixed(1)),
);

function comparePose(combat, t, clip) {
  const attack = combat.getWeaponVisualState();
  Object.assign(frame.player.attack, attack);
  frame.elapsedMs = t + 320;
  live.update(frame, frame.elapsedMs * 0.0067, 0);
  live.scene.updateMatrixWorld(true);
  takes[clip - 1].sample((t + 320) * 0.001);
  for (const name of ['bar', 'left', 'Cage', 'right']) {
    const a = live.scene.getObjectByName(name).matrixWorld.elements;
    const b = studio.scene.getObjectByName(name).matrixWorld.elements;
    assert(
      a.every((v, i) => Math.abs(v - b[i]) < 1e-5),
      name + ' out of sync ' + t + ' ms',
    );
  }
}
for (const [clip, angles] of [
  [14, [0]],
  [15, []],
]) {
  const { combat, hits, advance } = fixture(angles);
  let time = 0;
  combat.requestPlayerAttack();
  for (const [i, id] of ids.entries()) {
    const track = CRYSTAL_SWINGS[id];
    const stamp = track.windupMs + track.activeMs * strokeContactProgress(id, 0);
    let last = 0;
    for (const at of [0, 70, stamp + 7, stamp + track.holdMs + 22, 375, 491, interval]) {
      advance(at - last);
      last = at;
      comparePose(combat, time + at, clip);
      if (at === 375 && i < 3) combat.requestPlayerAttack();
      if (at !== stamp + 7) continue;
      const pose = combat.getWeaponVisualState();
      if (angles.length) {
        assert.equal(hits.length, i + 1);
        assert.equal(combat.getResolvingStroke(), undefined);
        const impact = strokeImpact(hits[i][2], 0, -30, -0.13);
        assert.equal(Math.sign(impact.x), [-1, 1, 0, -1][i]);
        if (id === 'drop') assert(impact.lift < -0.9);
        if (id === 'backhand') assert(impact.lift > 0.2);
        assert(Math.abs(pose.contactRemainingMs - (track.holdMs - 7)) < 1e-5);
        const v = crown.getWorldPosition(marker).project(live.eye);
        assert(
          Math.abs(MathUtils.radToDeg(Math.atan(v.x * lens))) < 0.12 && Math.abs(v.y) < 0.006,
          id + ' missed reticle',
        );
        // A concurrent player response still moves the light, never the contact.
        frame.events.push({ kind: 'player-hit', elapsedMs: frame.elapsedMs - 74, direction: { x: 0, y: 1 } });
        live.update(frame, 1.42, 1);
        const previous = v.clone();
        crown.getWorldPosition(marker).project(live.eye);
        assert(previous.distanceTo(marker) < 1e-6, id + ' flinched away from contact');
        frame.events.length = 0;
        const saved = JSON.parse(JSON.stringify(combat.exportRuntimeState()));
        const resumed = fixture(angles);
        resumed.combat.restoreRuntimeState(saved);
        assert.deepEqual(resumed.combat.getWeaponVisualState(), pose);
        resumed.advance(interval - at);
        assert(!resumed.hits.length, 'restoring a contact replayed damage');
        assert(
          !resumed.combat.validateRuntimeState({ ...saved, stroke: { ...saved.stroke, id: 'unknown' } }),
        );
      } else assert.equal(pose.contactRemainingMs, 0);
    }
    time += interval;
  }
}
console.log(
  'Grove contacts, queue, recovery, 4 projected grips, studio hits/misses and unchanged legacy order passed.',
);
