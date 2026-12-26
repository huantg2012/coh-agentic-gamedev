import * as T from 'three';
import { curve } from '@/systems/motion/phrasing';
import type { gripController } from './grip/controller';
import { strokePressure } from './grip/pressure';
import type { StrokeTransition } from './hammer-stroke';
import { strokeSequence, type Stroke } from './stroke-sequence';
import { level, low, high, plantedHigh, drivingHigh, type SpearKey } from './short-spear-strokes';
import { spearDrive, spearFollow } from './short-spear-follow';
import { spearHeads } from './spear-heads';
import { mm } from './grip/contact';

// The view model ends at the shoulder. During the lunge the seam at
// that cut can cross the bottom of the image. Extend both cloth layers
// toward the torso in bind space (+Z), without changing bones or assets.
export function spearSleeve(sleeve: T.Object3D) {
  const layers: { mesh: T.SkinnedMesh; original: T.BufferGeometry; extended: T.BufferGeometry }[] = [];
  sleeve.traverse(mesh => {
    if (!(mesh instanceof T.SkinnedMesh)) return;
    const original = mesh.geometry, extended = original.clone();
    const p = extended.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      p.setZ(i, z + .18 * T.MathUtils.smootherstep(z, .425, .55));
    }
    layers.push({ mesh, original, extended });
  });
  function show(near: boolean) {
    for (const layer of layers) layer.mesh.geometry = near ? layer.extended : layer.original;
  }
  function dispose() {
    show(false);
    for (const { extended } of layers) extended.dispose();
  }
  return { show, dispose };
}

// Bail xyz, roll and cage pitch (rad), opposite shoulder height and depth.
// The lantern drops away from the line of attack and swings through the
// stop. The next solo inherits both hands at the previous withdrawal.
const rest = [-1.08, -.126, -1.953, -.05, -.717, -.758, .074];
const lowered = [-1.219, -.408, -1.831, -.107, -.836, -.97, .123];
const lifted = [-1.18, -.473, -1.826, -.075, -.812, -1.048, .117];
const ready = [.61, .76, -10, 4, .65];
const loose = [.56, .85, -12, 6, .89];
const brace = [.59, .87, -12, 5, .91];

const clips = {
  7: { ...level, brace: [
    [0, ...rest], [99, -1.012, -.064, -2.007, -.009, -.672, -.743, -.03],
    [166, -1.065, -.085, -1.979, .031, -.634, -.804, -.072],
    [246, -1.21, -.275, -1.858, -.038, -.721, -.92, .09],
    [311, -1.27, -.402, -1.782, -.146, -.934, -.953, .174],
    [382, ...lowered], [522, -1.109, -.161, -1.952, .008, -.635, -.797, .047],
    [608, -1.076, -.117, -1.96, -.052, -.735, -.751, .071], [level.interval, ...rest],
  ], fingers: strokePressure(level, [
    [0, ...ready], [147, .48, .94, -9, 2, .86], [211, .93, 1, -11, 4, .94],
    [level.contact, 1, 1, -12, 5, .97], [301, .86, .96, -13, 7, 1],
    [382, ...loose], [517, .44, .74, -10, 3, .72], [level.interval, ...ready],
  ], [[333, .88, .98], [382, .56, .85], [517, .44, .74], [level.interval, .61, .76]]) },
  8: { ...low, brace: [
    [0, ...lowered], [86, -1.121, -.345, -1.967, -.035, -.641, -1.067, -.062],
    [143, -1.182, -.423, -1.903, .02, -.617, -1.169, -.002],
    [218, -1.295, -.628, -1.741, -.117, -.889, -1.219, .16],
    [253, -1.281, -.639, -1.742, -.164, -.948, -1.187, .163],
    [314, ...lifted], [449, -1.052, -.138, -1.993, .008, -.631, -.793, -.027],
    [543, -1.084, -.123, -1.947, -.056, -.738, -.756, .077], [low.interval, ...rest],
  ], fingers: strokePressure(low, [
    [0, ...loose], [83, .49, .92, -10, 2, .91], [low.contact, 1, 1, -13, 6, .98],
    [242, .83, .98, -14, 7, 1], [314, ...brace], [464, .47, .73, -9, 3, .73], [low.interval, ...ready],
  ], [[262, .8, .95], [314, .59, .87], [464, .47, .73], [low.interval, .61, .76]]) },
  6: { ...high, brace: [
    [0, ...lifted], [105, -1.031, -.153, -2.026, -.013, -.613, -.838, -.073],
    [206, -.989, .036, -2.059, .067, -.541, -.641, -.178],
    [279, -1.093, -.053, -1.964, .049, -.66, -.653, -.14],
    [359, -1.274, -.331, -1.769, -.06, -.759, -.811, .128],
    [436, -1.384, -.563, -1.658, -.206, -1.029, -.953, .238],
    [518, -1.297, -.492, -1.746, -.156, -.927, -.909, .145],
    [661, -1.066, -.158, -1.984, .051, -.562, -.751, -.006],
    [809, -1.091, -.164, -1.93, -.081, -.79, -.786, .092], [high.interval, ...rest],
  ], fingers: strokePressure(high, [
    [0, ...brace], [129, .45, .89, -9, 2, .82], [221, .53, .96, -8, 1, .89],
    [304, .91, 1, -11, 3, .95], [high.contact, 1, 1, -13, 6, .99], [441, .91, 1, -14, 8, 1],
    [578, .61, .89, -12, 6, .86], [723, .46, .74, -9, 2, .71], [high.interval, ...ready],
  ], [[502, .88, .99], [578, .61, .89], [723, .46, .74], [high.interval, .61, .76]]) },
};

// The first two strikes and the entry into the third are shared. Keep
// the old returns intact for both of the earlier versions.
const planted = { ...clips, 6: { ...clips[6], ...plantedHigh } };
const driving = { ...clips, 6: {
  ...clips[6], ...drivingHigh,
  fingers(ms: number, hit: boolean, out: Float64Array) {
    clips[6].fingers(ms, hit, out);
    if (hit && ms >= high.contact) curve(releaseGrip, ms, out);
    return out;
  },
} };
const releaseGrip = [[high.contact + spearDrive.draw, 1, 1], [556, .88, .99],
  [610, .61, .89], [723, .46, .74], [high.interval, ...ready.slice(0, 2)]];
const { turn, join } = strokeSequence<SpearKey>(clips,
  (v, ms, hit, out) => clips[v].poseAt(ms, hit, out),
  (v, ms, hit, out) => clips[v].fingers(ms, hit, out), 12);

// Catch the arm on the way out of the previous thrust, never at idle.
const sink = turn(7, true, 8, 325, 374, 65, [], [], []);
const sinkPast = turn(7, false, 8, 303, 359, 65, [], [], []);
const raise = turn(8, true, 6, 260, 315, 100, [], [], []);
const raisePast = turn(8, false, 6, 245, 302, 100, [], [], []);
const reload = turn(6, true, 7, 566, 681, 96, [
  [83, 1.248, .472, -1.747, 32, -13, 190, 24, .823, -.613, .115, 43],
], [[114, -1.066, -.139, -1.976, .046, -.578, -.756, .025]], []);
const reloadPast = turn(6, false, 7, 536, 696, 96, [
  [121, 1.239, .487, -1.708, 32, -14, 191, 24, .839, -.612, .166, 44],
], [[135, -1.059, -.15, -1.981, .044, -.581, -.756, .016]], []);

const driveSequence = strokeSequence<SpearKey>(driving,
  (v, ms, hit, out) => driving[v].poseAt(ms, hit, out),
  (v, ms, hit, out) => driving[v].fingers(ms, hit, out), 12);
const driveReload = driveSequence.turn(6, true, 7, 603, 681, 96, [
  [59, 1.274, .415, -1.709, 32, -12, 191, 24, .84, -.591, .141, 38],
], [], []);
const drivePast = driveSequence.turn(6, false, 7, 606, 696, 96, [
  [62, 1.27, .339, -1.653, 32, -12, 191, 24, .859, -.613, .171, 38],
], [], []);
function combo(hits: boolean[], loop = false, drive = false) {
  const second = hits.length === 3 ? hits[1] ? raise : raisePast : undefined;
  const restart = drive ? hits[2] ? driveReload : drivePast : hits[2] ? reload : reloadPast;
  return (drive ? driveSequence.join : join)(hits, hits[0] ? sink : sinkPast, second, loop && second ? restart : undefined);
}

export function shortSpearTake(grip: ReturnType<typeof gripController>, bar: T.Object3D, lamp: T.Object3D,
  edition: 'impact' | 'yield' | 'planted' = 'impact') {
  return thrustTake(grip, bar, lamp, 'short_spear', edition);
}

export function spearTake(grip: ReturnType<typeof gripController>, bar: T.Object3D, lamp: T.Object3D, id: string) {
  return thrustTake(grip, bar, lamp, id, 'impact');
}

function thrustTake(grip: ReturnType<typeof gripController>, bar: T.Object3D, lamp: T.Object3D, id: string,
  edition: 'impact' | 'yield' | 'planted') {
  const head = spearHeads[id];
  if (!head) throw Error('没有矛类触点配置 ' + id);
  const drive = edition === 'impact';
  const strokes = drive ? driving : edition === 'yield' ? clips : planted;
  const { R, L } = grip;
  const cage = lamp.getObjectByName('Cage')!;
  const arm = new Float64Array(12), light = new Float64Array(8), load = new Float64Array(6);
  const rad = Math.PI / 180, short = id === 'short_spear';
  const { roll, seatMm: seat } = head;
  const tip = new T.Vector3(...head.tip);
  const source = spearHeads.short_spear!;
  const reference = new T.Vector3(...source.tip);
  // Set one stand for all three strikes. Longer shafts move it away
  // along the mean line of attack, accounting for the fitted hand seat.
  const offset = new T.Vector3(-.46, -.19, -.866).multiplyScalar(tip.y - reference.y - seat * mm);
  if (id === 'long_spear') offset.add(new T.Vector3(.12, .05, .04));
  const target = new T.Vector3(-.062, .16, -4.21).add(offset);
  const shift = new T.Vector3(), end = new T.Vector3(), axis = new T.Vector3();
  const point = {
    label: head.label, detail: head.detail,
    position: () => bar.localToWorld(tip.clone()),
  };

  function place(object: T.Object3D, pose: Float64Array) {
    const [, x, y, z, yaw, pitch, twist] = pose;
    object.position.set(x!, y!, z!);
    object.rotation.set((pitch! - 90) * rad, yaw! * rad, 0, 'YXZ');
    object.rotateY((twist! - source.roll) * rad);
    if (short) return;
    // Transfer the original material point to the new stand. Solve the
    // grip and shoulder from that point, never stretch the weapon mesh.
    shift.copy(reference).applyQuaternion(object.quaternion).add(offset);
    object.rotateY((source.roll - roll) * rad);
    shift.sub(end.copy(tip).applyQuaternion(object.quaternion));
    // Bring the long counterweight in beside the body during the load.
    // The grip is already in line before the final axial acceleration.
    if (id === 'long_spear') shift.x -= .125 * (1 - T.MathUtils.smoothstep(pose[7]!, 23.5, 26));
    object.position.add(shift);
    // Unlike the other spears the trident's grip stays at local Y=0
    // across the tilt keys. Compensate for the short spear's seat slope.
    const axial = id === 'trident' ? seat + (26 - pose[7]!) * .46 : seat;
    shift.addScaledVector(axis.set(0, 1, 0).applyQuaternion(object.quaternion), axial * mm);
  }
  // Bind the struck material point in the stationary rig, independently
  // of what was playing when the reviewer changed versions or scrubbed.
  const impact = new T.Object3D();
  high.poseAt(high.contact, true, arm);
  place(impact, arm);
  const contact = edition !== 'planted' ? {
    point: impact.localToWorld(tip.clone()), axis: new T.Vector3(0, 1, 0).applyQuaternion(impact.quaternion), drive,
  } : undefined;

  function sample(version: Stroke, ms: number, hit: boolean, transition?: StrokeTransition) {
    if (!transition) {
      const clip = strokes[version];
      clip.poseAt(ms, hit, arm);
      curve(clip.brace, ms, light);
      clip.fingers(ms, hit, load);
      if (drive && version === 6) {
        // The left shoulder follows the step. The lantern lags the body.
        const t = ms - high.contact;
        const push = T.MathUtils.smootherstep(t, 0, 92) - T.MathUtils.smootherstep(t, 144, 245);
        light[1]! += .06 * push;
        light[2]! += .02 * push;
        light[3]! -= .51 * push;
        light[4]! -= .03 * push;
        light[5]! -= .045 * push;
        light[6]! -= .065 * push;
        light[7]! -= (hit ? .34 : .415) * push;
      }
    }
    const pose = transition?.pose ?? arm;
    place(bar, pose);
    const tilt = pose[7]!, pole = pose[11]! * rad;
    R.s.fromArray(pose, 8).add(shift);
    R.e.set(Math.sin(pole), -Math.cos(pole), 0).add(R.s);

    const [, lx, ly, lz, bank, swing, height, depth] = transition?.brace ?? light;
    lamp.position.set(lx!, ly!, lz!);
    lamp.rotation.set(.757, -.348, bank!, 'XYZ');
    cage.rotation.x = swing!;
    L.s.set(-.823, height!, depth!);
    L.e.set(lx! - .47, ly! - .762, lz! + 1.1);
    grip.grasp(tilt, roll, transition?.pressure ?? load);
  }
  return { clips: strokes, combo: (hits: boolean[], loop = false) => combo(hits, loop, drive),
    sample, target, contact, follow: contact && (drive ? spearDrive : spearFollow),
    points: { 7: point, 8: point, 6: point },
    finish: 'thrust' as const, edition: 'thrust' as const };
}
