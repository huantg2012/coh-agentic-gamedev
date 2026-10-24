import { Model, add, sub, mul, cross, dot, type Triangle, type V3 } from '../../docs/art/demos/purification-last-light/model.ts';
import { buildGrayBody } from '../assimilation-gray-bodies/model.ts';
import type { JointFrame, JointSurface, StudyFamily, StudyPose } from './protocol.ts';

/** B0-art.1b-1 only. Stable reference vertices are carried through every pose.
 * The two approved gray constructions stay editable in their original source;
 * this binding names its closed primitive ranges and asserts their topology.
 */
interface Reference {
  triangles: readonly Triangle[];
  surfaces: readonly JointSurface[];
  anchors: ReturnType<typeof buildGrayBody>['anchors'];
  gelVolumeRatio: number;
}
type PartRange = readonly [name: string, count: number, kind?: JointSurface['kind']];
const ranges: Record<StudyFamily, readonly PartRange[]> = {
  'folded-slab': [
    ['slab-foot-back', 42, 'seam'], ['slab-foot-front', 42, 'seam'],
    ['slab-support-back', 42, 'seam'], ['slab-support-front', 42, 'seam'],
    ['slab-lower', 36], ['slab-middle', 36], ['slab-spine', 24, 'seam'],
    ['slab-upper', 36], ['slab-crown', 36], ['slab-grip', 28, 'seam'],
  ],
  'gel-flow': [
    ['gel-foot-back', 42, 'seam'], ['gel-foot-front', 42, 'seam'],
    ['gel-rear', 168], ['gel-pour', 80], ['gel-bridge', 54, 'seam'], ['gel-grip', 36, 'seam'],
  ],
};
const cache = new Map<StudyFamily, Reference>();
const TAU = Math.PI * 2;
const STEP = .65;
const DUTY = .64;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const smooth = (x: number): number => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a: V3, b: V3, t: number): V3 => add(mul(a, 1 - t), mul(b, t));
const rotateY = (p: V3, a: number): V3 => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const rotateX = (p: V3, a: number): V3 => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
const around = (p: V3, center: V3, pitch: number, yaw: number, shift: V3): V3 => add(add(center, rotateY(rotateX(sub(p, center), pitch), yaw)), shift);

function volume(triangles: readonly Triangle[]): number {
  return Math.abs(triangles.reduce((sum, t) => sum + dot(t.a, cross(t.b, t.c)) / 6, 0));
}

function reference(family: StudyFamily): Reference {
  const existing = cache.get(family);
  if (existing) return existing;
  const built = buildGrayBody(family);
  const surfaces: JointSurface[] = [];
  for (const [part, count, kind = 'body'] of ranges[family]) for (let i = 0; i < count; i++) surfaces.push({ part, kind });
  const bodyCount = built.model.triangles.filter(t => t.object === 81).length;
  if (surfaces.length !== bodyCount) throw new Error(`${family}: reference topology changed; rebind named primitive ranges`);
  for (let i = bodyCount; i < built.model.triangles.length; i++) {
    const object = built.model.triangles[i]!.object;
    const kind = object === 82 ? 'tool' : object === 83 ? 'lamp' : object === 84 ? 'pack' : undefined;
    if (!kind) throw new Error(`${family}: unsupported attachment object ${object}`);
    surfaces.push({ part: `${family}-${kind}`, kind });
  }
  const triangles = built.model.triangles.map(t => Object.freeze({ ...t, a: Object.freeze([...t.a]) as V3, b: Object.freeze([...t.b]) as V3, c: Object.freeze([...t.c]) as V3, normal: Object.freeze([...t.normal]) as V3 }));
  const partVolume = (part: string): number => volume(triangles.filter((_, i) => surfaces[i]!.part === part));
  const value: Reference = {
    triangles: Object.freeze(triangles), surfaces: Object.freeze(surfaces.map(s => Object.freeze(s))), anchors: built.anchors,
    gelVolumeRatio: family === 'gel-flow' ? partVolume('gel-rear') / Math.max(.001, partVolume('gel-pour')) : 1,
  };
  cache.set(family, value);
  return value;
}

interface FootState { point: V3; stance: boolean; delta: V3; }
function footPose(base: V3, offset: number, pose: StudyPose): FootState {
  const q = pose.gait / TAU + offset;
  const cycle = Math.floor(q), u = q - cycle;
  const stance = u < DUTY;
  const swing = smooth((u - DUTY) / (1 - DUTY));
  // Landing is fixed in world space during stance. With travel=STEP*gait/TAU,
  // adding the returned root exactly cancels local stance motion at full stride.
  const landing = STEP * (cycle - offset + DUTY / 2);
  const relative = landing + (u < DUTY ? 0 : STEP * swing) - pose.travel;
  const lift = u < DUTY ? 0 : .10 * Math.sin(Math.PI * clamp((u - DUTY) / (1 - DUTY)));
  // Stride controls upper-body response, never the planted support. The
  // caller decelerates gait/travel together and stops at a double stance.
  const delta: V3 = [0, lift, relative];
  return { point: add(base, delta), stance, delta };
}

function attackAngle(a: number): number {
  if (a <= 0 || a >= 1) return 0;
  if (a < .28) return -.82 * smooth(a / .28);
  if (a < .5) return -.82 + 1.38 * smooth((a - .28) / .22);
  return .56 * (1 - smooth((a - .5) / .5));
}

export function buildJointFrame(family: StudyFamily, requested: StudyPose): JointFrame {
  const ref = reference(family);
  const pose: StudyPose = { ...requested, stride: clamp(requested.stride), attack: clamp(requested.attack), settle: clamp(requested.settle), amount: clamp(requested.amount, .9, 1) };
  for (const value of Object.values(pose)) if (!Number.isFinite(value)) throw new Error('Joint pose must be finite');
  const back = footPose(ref.anchors.feet[0]!, .5, pose), front = footPose(ref.anchors.feet[1]!, 0, pose);
  // The stopped yaw probe pivots on the actual front contact. Rear support
  // leaves the floor continuously; its connected seam uses this same delta.
  const turnLift = .08 * smooth(Math.abs(pose.yaw) / .25);
  if (turnLift > 0) {
    back.delta = add(back.delta, [0, turnLift, 0]);
    back.point = add(back.point, [0, turnLift, 0]);
    back.stance = false;
  }
  const face = (p: V3): V3 => pose.yaw === 0 ? p : add(front.point, rotateY(sub(p, front.point), pose.yaw));
  const phase = pose.gait, stride = pose.stride, settle = pose.settle, healing = (1 - pose.amount) * 10;
  const sway = Math.sin(phase) * stride;
  const hit = attackAngle(pose.attack);
  const bodyShift: V3 = [.013 * sway, .012 * Math.sin(phase * 2) ** 2 * stride + (pose.breath??0), .025 * sway];

  // Rigid plates rotate/slide independently. Only the named seam primitives
  // interpolate between supports, so a plate never stretches into rubber.
  const lower = (p: V3): V3 => around(p, [-.07, .48, .03], .035 * sway - .07 * settle, 0,
    add(bodyShift, [0, -.055 * settle, -.025 * settle]));
  const middle = (p: V3): V3 => around(p, [.12, .86, .15], .045 * Math.sin(phase - .3) * stride + .07 * settle, -.035 * sway,
    add(bodyShift, [.015 * sway, -.13 * settle, -.025 * settle + .018 * healing]));
  const upper = (p: V3): V3 => around(p, [-.15, 1.28, -.07], .055 * Math.sin(phase - .6) * stride + .16 * settle, -.035 * Math.sin(phase - .4) * stride,
    add(bodyShift, [.018 * Math.sin(phase - .4) * stride, -.23 * settle, -.065 * settle + .035 * healing]));
  const slabShoulder: V3 = [.22, .91, .24];
  const slabHand = (p: V3): V3 => add(middle(slabShoulder), rotateY(sub(p, slabShoulder), hit));
  const slabMap = (p: V3, part: string): V3 => {
    switch (part) {
      case 'slab-foot-back': return add(p, back.delta);
      case 'slab-foot-front': return add(p, front.delta);
      case 'slab-support-back': return mix(add(p, back.delta), middle(p), smooth((p[1] - .15) / .65));
      case 'slab-support-front': return mix(add(p, front.delta), lower(p), smooth((p[1] - .15) / .45));
      case 'slab-lower': return lower(p);
      case 'slab-middle': return middle(p);
      case 'slab-spine': return mix(lower(p), upper(p), smooth((p[1] - .54) / .74));
      case 'slab-upper': case 'slab-crown': return upper(p);
      case 'slab-grip': return mix(middle(p), slabHand(p), smooth((p[2] - .24) / .15));
      default: throw new Error(`Unbound slab part ${part}`);
    }
  };

  // Local volume passes from rear to front. Reciprocal elongation keeps each
  // selected volume factor intentional, instead of uniformly scaling the actor.
  const transfer = .032 * Math.sin(phase - .40) * stride;
  const rearVolume = 1 - transfer, frontVolume = 1 + transfer * ref.gelVolumeRatio;
  const gelRear = (p: V3): V3 => {
    const c: V3 = [-.28, .56, -.08], v = sub(p, c);
    const stretch = 1 + .13 * sway;
    // Settling lowers the rear cage; the stored volume spreads horizontally
    // above the planted contact instead of disappearing with the lowered top.
    const sx = Math.sqrt(rearVolume / stretch) * (1 + .075 * settle), sy = stretch, sz = sx;
    const q: V3 = [c[0] + v[0] * sx - .025 * sway,
      c[1] + v[1] * sy + (pose.breath??0) - .14 * settle + .035 * healing,
      c[2] + v[2] * sz + .11 * Math.sin(phase - .5) * stride - .025 * settle];
    return mix(add(p, back.delta), q, smooth((p[1] - .04) / .40));
  };
  const gelFront = (p: V3): V3 => {
    const c: V3 = [.32, .48, .10], v = sub(p, c);
    const stretch = 1 - .035 * sway;
    const radial = Math.sqrt(Math.max(.8, frontVolume) / stretch) * (1 + .045 * settle);
    const q: V3 = [c[0] + v[0] * radial + .018 * sway,
      c[1] + v[1] * stretch - .065 * settle + .012 * healing,
      c[2] + v[2] * radial + .025 * sway];
    return mix(add(p, front.delta), q, smooth((p[1] - .14) / .30));
  };
  const gelBridge = (p: V3): V3 => mix(gelRear(p), gelFront(p), smooth((p[0] + .19) / .50));
  const gelShoulder: V3 = [.32, .47, .08];
  const gelHand = (p: V3): V3 => add(gelFront(gelShoulder), rotateY(sub(p, gelShoulder), hit));
  const gelMap = (p: V3, part: string): V3 => {
    switch (part) {
      case 'gel-foot-back': return add(p, back.delta);
      case 'gel-foot-front': return add(p, front.delta);
      case 'gel-rear': return gelRear(p);
      case 'gel-pour': case 'gel-bridge': return gelBridge(p);
      case 'gel-grip': return mix(gelFront(p), gelHand(p), smooth((p[2] - .08) / .24));
      default: throw new Error(`Unbound gel part ${part}`);
    }
  };

  const isSlab = family === 'folded-slab';
  const hand = isSlab ? slabHand : gelHand;
  const lampAnchor = isSlab ? upper(ref.anchors.lamp) : gelRear(ref.anchors.lamp);
  const packAnchor = isSlab ? middle(ref.anchors.pack) : gelRear(ref.anchors.pack);
  const map = (p: V3, surface: JointSurface): V3 => {
    if (surface.kind === 'tool') return hand(p);
    if (surface.kind === 'lamp') return isSlab ? upper(p) : add(lampAnchor, sub(p, ref.anchors.lamp));
    if (surface.kind === 'pack') return isSlab ? middle(p) : add(packAnchor, sub(p, ref.anchors.pack));
    return isSlab ? slabMap(p, surface.part) : gelMap(p, surface.part);
  };
  const model = new Model();
  for (let i = 0; i < ref.triangles.length; i++) {
    const t = ref.triangles[i]!, surface = ref.surfaces[i]!;
    model.object = t.object; model.layer = t.layer;
    model.triangle(face(map(t.a, surface)), face(map(t.b, surface)), face(map(t.c, surface)), t.material, t.tint);
  }
  const anchors = {
    feet: [face(back.point), face(front.point)],
    lamp: face(lampAnchor), grip: face(hand(ref.anchors.grip)),
    toolTip: face(hand(ref.anchors.toolTip)), pack: face(packAnchor),
  };
  return {
    model, restTriangles: ref.triangles, surfaces: ref.surfaces, root: [0, 0, pose.travel], anchors,
    contacts: [{ id: 'back', point: anchors.feet[0]!, stance: back.stance }, { id: 'front', point: anchors.feet[1]!, stance: front.stance }],
  };
}
