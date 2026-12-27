// node --import tsx tools/arsenal/practice-combo.mjs
import assert from 'node:assert/strict';
import { Object3D, PerspectiveCamera } from 'three';
import { applyCut, applyTurn } from '../../src/dev/weapon-motion/impact-view.ts';
import { practiceCombo } from '../../src/dev/weapon-motion/practice-combo.ts';
import { hammerCombo } from '../../src/dev/showroom/hammer-combo.ts';
import { hammerDrafts } from '../../src/dev/showroom/hammer-take.ts';
import { windupCombo, windupStrokes } from '../../src/dev/showroom/crowbar-windup.ts';
import { impactMotion } from '../../src/dev/showroom/club-impact.ts';
import { bladeStrokes } from '../../src/dev/showroom/blade-strokes.ts';
import { bladeEdges } from '../../src/dev/showroom/blade-edges.ts';
import { spearTake } from '../../src/dev/showroom/short-spear.ts';

// Use the authored clocks and blends. Only pose rendering is stubbed.
function clock({ clips, combo }, outcomes, triple = true) {
  const contacts = [];
  let pose;
  function makeTake(hits, loop) {
    const sequence = hits.length > 1 ? combo(hits, loop) : undefined;
    return {
      strikes: sequence?.strikes ?? [{ hit: hits[0], start: 0, at: clips[7].contact }],
      seconds: (sequence?.duration ?? clips[7].interval) / 1000,
      inTransition: ms => !!sequence?.sample(ms).transition,
      sample: t => { pose = { hits, loop, t }; },
    };
  }
  const play = practiceCombo(makeTake, triple, (take, index) => {
    assert.equal(take.strikes[index].hit, false);
    contacts.push([index, take.strikes[index].at]);
    return outcomes[contacts.length - 1] ?? false;
  });
  function tap() {
    play.press();
    play.release();
  }
  return { play, tap, contacts, get pose() { return pose; } };
}

const hammer = { clips: hammerDrafts, combo: hammerCombo };
const club = impactMotion(windupStrokes, windupCombo);
const spear = spearTake({}, new Object3D(), new Object3D(), 'short_spear');
const blades = Object.values(bladeEdges).map(bladeStrokes);
for (const source of [spear, ...blades]) {
  // Releasing, holding and getting a different result on the next
  // strike must not teleport the eye at a clock or cycle boundary.
  const hit = source.combo([true, true, true], true), miss = source.combo([false, false, false], true);
  function eye(take, ms) {
    const camera = new PerspectiveCamera();
    if (source === spear) {
      const i = take.strikes.findLastIndex(s => ms >= s.start);
      const s = take.strikes[i];
      applyTurn(camera, ms - s.at, s.hit, i);
    } else applyCut(camera, { ...take, version: 10, rate: 1 }, ms);
    return camera;
  }
  const gap = (a, b) => a.position.distanceTo(b.position) + a.quaternion.angleTo(b.quaternion);
  // A miss can release earlier. Compare the two views relative to
  // their respective contacts, and check each take's own handoff.
  for (const [i, { at }] of hit.strikes.entries()) {
    const delta = dt => gap(eye(hit, at + dt), eye(miss, miss.strikes[i].at + dt));
    assert.ok(delta(-20) < 1e-6 && delta(0) < 1e-6 && delta(15) > .06 && delta(105) < 1e-6,
      '镜头应在命中后短暂回震，挥空只跟随转体');
    for (const take of [hit, miss]) {
      const { start } = take.strikes[i];
      assert.ok(gap(eye(take, (start || take.duration) - .01), eye(take, start)) < .0001, '镜头接续跳变');
    }
  }
}
for (const source of [hammer, club, spear, ...blades]) {
  for (let mask = 0; mask < 8; mask++) {
    const hits = [1, 2, 4].map(bit => !!(mask & bit));
    const exact = source.combo(hits);
    const test = clock(source, hits);
    test.tap();
    test.tap();
    test.tap();
    for (let i = 0; i < 3; i++) {
      const { at } = exact.strikes[i];
      test.play.advance((at - 1 - test.play.ms) / 1000);
      assert.equal(test.contacts.length, i);
      test.play.advance(.001);
      assert.equal(test.contacts.length, i + 1);
      assert.equal(test.play.index, i);
      assert.deepEqual(test.pose.hits, hits.slice(0, i + 1));
    }
    test.play.advance(2);
    assert.equal(test.play.active, false);
    assert.equal(test.contacts.length, 3);

    // A long frame can cover more than one hit and the loop seam. A
    // wrapped swing inherits the release, but none of the old decisions.
    const held = clock(source, [...hits, !hits[0]]);
    held.play.press();
    held.play.advance((source.combo(hits, true).duration + 20) / 1000);
    assert.equal(held.pose.loop, true);
    assert.deepEqual(held.pose.hits, hits);
    assert.equal(held.play.index, 0);
    held.play.release();
    held.play.advance(source.clips[7].contact / 1000);
    assert.deepEqual(held.pose.hits, [!hits[0]]);
    held.play.advance(3);
    assert.deepEqual(held.contacts.map(c => c[0]), [0, 1, 2, 0]);
  }

  const pair = clock(source, [true, false]);
  pair.tap();
  pair.play.advance((source.clips[7].contact + 20) / 1000);
  pair.tap();
  pair.play.advance(3);
  assert.deepEqual(pair.contacts.map(c => c[0]), [0, 1]);

  const blurred = clock(source, [true]);
  blurred.tap();
  blurred.play.press();
  blurred.play.cancelInput();
  blurred.play.advance(3);
  assert.equal(blurred.contacts.length, 1);
  blurred.play.press();
  blurred.play.reset();
  blurred.play.advance(3);
  assert.equal(blurred.contacts.length, 1);
  assert.equal(blurred.pose.t, 0);
}

const single = clock(hammer, [false, true], false);
single.play.press();
single.play.advance(hammerDrafts[7].interval / 1000);
single.play.release();
single.play.advance(3);
assert.deepEqual(single.contacts.map(c => c[0]), [0, 0]);
console.log('体验模式通过单击、连点、长按、跨帧、取消与四类武器的全部命中组合检查');
