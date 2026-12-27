// Run with node --import tsx tools/arsenal/fit-grips.mjs after changing a
// handle or the hand mesh. The browser only interpolates the baked keys.
import * as T from 'three';
import { writeFile } from 'node:fs/promises';
import { gripModels } from './grip-models.mjs';
import { motions } from '../../src/systems/arsenal/motion.ts';
import { hammerHeads } from '../../src/dev/showroom/hammer-heads.ts';
import { gripBones, channels } from '../../src/dev/showroom/grip/pose.ts';
import { fingerPads, handSurface, handleSurface, mm } from '../../src/dev/showroom/grip/contact.ts';

function solve(matrix) {
  // J'J + damping is positive definite.
  const n = matrix.length;
  for (let i = 0; i < n; i++) {
    const pivot = matrix[i][i];
    for (let j = i; j <= n; j++) matrix[i][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const m = matrix[r][i];
      for (let j = i; j <= n; j++) matrix[r][j] -= m * matrix[i][j];
    }
  }
  return matrix.map(row => row[n]);
}

function dot(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}

function fit(arm, frame, surface, skin, rig, seed, prior, thumbLoad) {
  const { skeleton, samples, names } = skin;
  const inv = frame.matrixWorld.clone().invert();
  const palette = skeleton.bones.map(() => new T.Matrix4());
  const p = new T.Vector3(), temp = new T.Vector3();
  function transform(x) {
    rig.apply(frame, x);
    arm.anchor.updateWorldMatrix(true, true);
    for (let i = 0; i < palette.length; i++) {
      palette[i].multiplyMatrices(inv, skeleton.bones[i].matrixWorld).multiply(skeleton.boneInverses[i]);
    }
  }
  function vertex(s) {
    p.set(0, 0, 0);
    for (let k = 0; k < s.weights.length; k++) {
      p.addScaledVector(temp.copy(s.p).applyMatrix4(palette[s.indices[k]]), s.weights[k]);
    }
    return p.multiplyScalar(1 / mm);
  }
  function gap(s) {
    const v = vertex(s);
    return surface.gap(v.x, v.y, v.z);
  }
  // Freeze the set of closest vertices during one Jacobian calculation.
  // Otherwise a different seam may acquire the constraint mid-iteration.
  function contacts(x) {
    transform(x);
    const near = names.map(() => []);
    for (const s of samples) {
      if (s.region === 4) continue;
      const d = gap(s);
      if (d < 18) near[s.bone].push([s, d]);
    }
    return near.map((points, i) => ({
      pad: names[i].endsWith('3') || names[i] === 'Palm',
      points: points.sort((a, b) => a[1] - b[1]).slice(0, 12).map(v => v[0]),
    })).filter(s => s.points.length);
  }
  // The artist fixes inclination, roll, seat and finger spacing. Fit the
  // palm's two remaining translations, bank and twelve joint angles.
  const weights = [.46, .37, .4, ...Array.from({ length: 4 }, () => [.095, .117, .13]).flat()];
  function residual(x, active) {
    transform(x);
    const y = weights.map((w, i) => (x[i + 3] - seed[i + 3]) * w);
    for (let i = 6; i < 18; i++) {
      y.push(Math.max(0, x[i] - 11) * .45, Math.min(0, x[i] + (i % 3 === 0 ? 26 : 18)) * .45);
    }
    for (const { pad, points } of active) {
      const g = Math.min(18, gap(points[0]));
      y.push(pad ? (g - .04) * 2.4 : Math.max(0, g - 2.2) * .39);
      for (const point of points) {
        const d = gap(point);
        y.push(Math.min(0, d) * 1.5, Math.min(0, d + .38) * 4);
      }
    }
    return y;
  }
  let x = seed.slice(), damping = .3;
  if (prior) {
    for (let i = 3; i < 18; i++) x[i] = (seed[i] + 2 * prior[i]) / 3;
  }
  for (let k = 0; k < 28; k++) {
    const active = contacts(x), y = residual(x, active);
    const jac = weights.map((_, i) => {
      const q = x.slice();
      q[i + 3] += .008;
      return residual(q, active).map((v, j) => (v - y[j]) / .008);
    });
    const normal = jac.map(a => [...jac.map(b => dot(a, b)), -dot(a, y)]);
    let delta = 0;
    for (let iter = 0; iter < 10; iter++) {
      const dx = solve(normal.map((r, i) => r.map((v, j) => i === j ? v + damping : v)));
      const next = x.slice();
      dx.forEach((v, i) => next[i + 3] += v);
      const y1 = residual(next, active);
      if (dot(y1, y1) <= dot(y, y)) {
        x = next;
        damping = Math.max(.0002, damping * .4);
        delta = dot(dx, dx);
        break;
      }
      damping *= 3;
    }
    if (delta < .00001) break;
  }
  // Close the thumb onto the outer leather of the curled fingers, or the
  // shaft if it gets there first. The 0.8 mm allowance is for vertex spacing.
  transform(x);
  const pads = samples.filter(v => v.region <= 2 && !names[v.bone].endsWith('1'));
  const thumb = samples.filter(v => names[v.bone] === 'thumb3');
  const grid = fingerPads();
  for (const sample of pads) grid.add(vertex(sample).clone());
  function touches(u) {
    x.splice(22, 5, ...[12, -17, -25, 11, 5].map(n => n * u));
    transform(x);
    for (const t of thumb) {
      const v = vertex(t);
      if (surface.gap(v.x, v.y, v.z) < -.05) return true;
      if (grid.gap(v) < .8) return true;
    }
    return false;
  }
  let lo = -.4, hi = 1.2;
  for (let step = 0; step < 10; step++) {
    const mid = (lo + hi) / 2;
    if (touches(mid)) hi = mid;
    else lo = mid;
  }
  touches(lo + thumbLoad);
  return x.map(v => +v.toFixed(2));
}

// Each entry describes a physical mounting point on the actual prop.
function initial(id, tilt, hammer) {
  const x = Array(channels).fill(0);
  const lamp = id === 'lantern';
  const seats = {
    pick_hammer: 4, baton: -4, short_knife: -6, sabre: -17,
    iron_hammer: 15, dagger: -20, short_spear: -34,
    long_sickle: 8, whaling_harpoon: -37, speargun: -7, cane: 17,
  };
  const slide = motions[id]?.track === 'thrust' && id.includes('spear') ? (tilt - 12) * .46 : 0;
  // V6 rolls the glove around the handle as the heel closes. Fit these
  // steeper inclinations on the side of the shaft the fingers now load.
  const yaw = lamp ? -8 + tilt * -.55 : hammer ? -6 - 2 * Math.max(0, tilt - 25) : 0;
  const seat = (hammer ? hammerHeads[id].seatMm : seats[id] ?? 0) + slide + (lamp ? -.15 * tilt : hammer ? -.09 * tilt : 0);
  x.splice(0, 6, tilt, yaw, seat, lamp ? -2 : 3, lamp ? 1 : 0, !hammer && id === 'pick_hammer' ? -13 : 0);
  const arch = Math.max(0, tilt);
  x[18] = -.08 * arch;
  if (hammer && id !== 'claw_hammer') {
    // Fit the curled fingertips with the index already leaning towards
    // the middle finger. Only the archived claw take adds this at runtime.
    const wrap = T.MathUtils.smoothstep(tilt, 20, 37);
    x[18] += 17 * wrap;
    x[19] += 3 * wrap;
  }
  x[27] = lamp ? 0 : Math.min(6.2, .29 * arch);
  x[28] = -.23 * arch;
  for (let i = 0; i < 4; i++) {
    x[6 + 3 * i] = -tilt * (1 - i * .39) - (lamp ? 0 : 3);
    x[7 + 3 * i] = lamp ? 2 : -3;
  }
  return x;
}

const { hands, bar, lantern, mount } = await gripModels();
const arms = [hands.rightArm, hands.leftArm];
const skins = arms.map(arm => handSurface(arm));
const rigs = arms.map((arm, i) => gripBones(arm, i ? 'L' : 'R'));
const bail = new T.Group();
const lines = [
  '// Generated by tools/arsenal/fit-grips.mjs. See GripPose for channels and units.',
  "import type { GripPose } from './pose';",
  'export const grips: Record<string, readonly GripPose[]> = {',
];
async function bake(id, hammer, blade = false) {
  const left = id === 'lantern', i = left ? 1 : 0;
  const arm = arms[i], rig = rigs[i], skin = skins[i];
  const object = left ? lantern.getObjectByName('Grip') : await mount(id, hammer);
  const frame = left ? bail : bar;
  if (left) {
    bail.position.copy(lantern.position);
    bail.quaternion.copy(lantern.quaternion);
    bail.rotateZ(lantern.getObjectByName('Lantern').userData.hold_angle - Math.PI / 2);
  }
  const surface = handleSurface(object, frame, id, hammer);
  const dense = ['iron_hammer', 'short_spear', 'dagger', 'double_sickle', 'speargun', 'sabre', 'whaling_harpoon'].includes(id);
  const keys = blade ? [14, 18, 22, 25, 28, 31, 34] : left ? [-12, -6, 0, 6] : hammer ? [-4, 1, 6, 11, 16, 21, 25, 29, 33, 37, 41]
    : dense ? [-4, 0, 4, 8, 12, 16, 20, 23, 26] : [-4, 4, 12, 20, 26];
  let last;
  lines.push('  ' + id + ': [');
  for (const tilt of keys) {
    const seed = initial(id, tilt, hammer);
    // A cutting grip seats the knuckles on the edge side of the oval
    // handle. Refit the pads here, leaving the field mount intact.
    if (blade) seed[1] = 90;
    // The guide finger relaxes in the windup. Keep the thumb seated as
    // the palm opens, easing off the extra pressure once the grip rolls.
    const thumbLoad = hammer && id !== 'claw_hammer' ? .04 * (1 - T.MathUtils.smoothstep(tilt, 4, 15)) : 0;
    const solveGrip = (pose, prior) => fit(arm, frame, surface, skin, rig, pose, prior, thumbLoad);
    let x = solveGrip(seed, last);
    const error = pose => {
      rig.apply(frame, pose);
      return Math.max(...skin.read(frame, surface).map(({ gap }, i) => Math.max(-gap, i === 4 ? 0 : gap - .5)));
    };
    if (error(x) > .65) {
      for (const delta of [0, -4, 4]) {
        const variant = seed.slice();
        variant[4] += delta;
        variant[6] -= 4;
        variant[7] -= 8;
        const candidate = solveGrip(variant);
        if (error(candidate) < error(x)) x = candidate;
        if (error(x) <= .65) break;
      }
    }
    last = x;
    rig.apply(frame, x);
    const gaps = skin.read(frame, surface).map(m => +m.gap.toFixed(1));
    if (gaps.some((g, i) => g < -.9 || (i !== 4 && g > 2))) console.warn(id, tilt, gaps.join(' '));
    lines.push('    [' + x.join(', ') + '],');
    rig.restore();
  }
  lines.push('  ],');
}
for (const id of [...Object.keys(motions), 'lantern']) await bake(id, id === 'claw_hammer');
// Keep each field mount for draft 5. Only the original claw hammer
// was already indexed to the combo grip when its draft 5 was authored.
lines.push('};', 'export const hammerGrips: Record<string, readonly GripPose[]> = {');
for (const id of Object.keys(hammerHeads)) if (id !== 'claw_hammer') await bake(id, true);
lines.push('};', 'export const bladeGrips: Record<string, readonly GripPose[]> = {');
for (const id of ['short_knife', 'dagger', 'machete', 'sabre', 'boning_knife']) await bake(id, false, true);
lines.push('};', '');
await writeFile(new URL('../../src/dev/showroom/grip/grasp-data.ts', import.meta.url), lines.join('\n'));
