import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { part, source, type ModelBank } from './models';

const back = new T.Vector3(0, 0, 1);
const mm = 0.001;
export const handScale = 3.98;

type Side = 'L' | 'R';

// A pose in the wrist frame. Blender's edit-bone Y axes become joint-local
// axes in glTF. Conjugate each desired bend by the imported bind orientation.
class Bend {
  private readonly next = new T.Quaternion();
  readonly node: T.Bone;
  readonly rest: T.Quaternion;
  readonly basis: T.Quaternion;
  readonly undo: T.Quaternion;
  constructor(parent: T.Object3D, name: string, frame: T.Quaternion) {
    this.node = part(parent, name) as T.Bone;
    this.rest = this.node.quaternion.clone();
    this.basis = frame.clone();
    this.undo = frame.clone().invert();
  }
  set(delta: T.Quaternion, weight: number) {
    const next = this.next.copy(this.undo).multiply(delta).multiply(this.basis).multiply(this.rest);
    if (weight === 1) this.node.quaternion.copy(next);
    else this.node.quaternion.slerp(next, weight);
  }
}

/** One continuous glove from an open hand through to a closed grasp.
 * Fingers run on their own Blender action. The arm chain is solved from the
 * contact point back to the shoulder, so neither hand slips off its object.
 */
export class ViewArm {
  readonly anchor = new T.Group();
  readonly rig: T.Object3D;
  readonly glove: T.Object3D;
  readonly cuff: T.Object3D;
  readonly sleeve: T.Object3D;
  /** Wrist-relative axes in metres, before the close camera scales the arm. */
  readonly brace = new T.Group();
  readonly palm: T.Object3D;
  /** Wrist-space rest matrices before the grip action closes the fingers. */
  readonly handRest = new Map<string,T.Matrix4>();
  private readonly mixer: T.AnimationMixer;
  private readonly flexion: T.AnimationAction;
  private readonly forearm: Bend;
  private readonly upper: Bend;
  private readonly fold: Bend;
  private readonly foreLength: number;
  private readonly upperLength: number;
  private readonly wrist = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly plane = new T.Vector3();
  private readonly elbow = new T.Vector3();
  private readonly target = new T.Vector3();
  private readonly inv = new T.Quaternion();
  private readonly swing = new T.Quaternion();
  private readonly bend = new T.Quaternion();
  private readonly half = new T.Quaternion();

  constructor(
    models: ModelBank,
    private readonly side: Side,
  ) {
    const { root, clips } = source(models, 'arms');
    const hand = (this.rig = clone(part(root, 'Arm' + side)));
    this.anchor.name = side === 'L' ? 'left' : 'right';
    const grip = hand.userData.grip_mm as [number, number, number];
    hand.scale.setScalar(handScale);
    hand.position.set(-grip[0], -grip[2], grip[1]).multiplyScalar(mm * handScale);
    this.anchor.add(hand);
    this.glove = part(hand, 'Glove' + side);
    this.cuff = part(hand, 'Cuff' + side);
    this.sleeve = part(hand, 'Sleeve' + side);
    this.cuff.userData.gear = side === 'L' ? 'cuff-l' : 'cuff-r';
    this.palm = part(hand, side + '_Palm');
    hand.updateMatrixWorld(true);
    const local=hand.matrixWorld.clone().invert();
    this.palm.traverse(node=>{
      if(node instanceof T.Bone)this.handRest.set(node.name,new T.Matrix4().multiplyMatrices(local,node.matrixWorld));
    });
    this.forearm = new Bend(hand, side + '_Forearm', this.palm.quaternion);
    const frame = this.palm.quaternion.clone().multiply(this.forearm.rest);
    this.brace.quaternion.copy(frame).invert();
    this.forearm.node.add(this.brace);
    this.upper = new Bend(hand, side + '_Upper', frame);
    this.fold = new Bend(hand, side + '_Fold', frame);
    this.foreLength = hand.userData.elbow_mm * mm * handScale;
    this.upperLength = hand.userData.upper_mm * mm * handScale;
    this.mixer = new T.AnimationMixer(hand);
    const clip = T.AnimationClip.findByName(clips, 'Flex' + side);
    if (!clip) throw new Error('缺少手指动作 Flex' + side);
    // Ignore the exporter's constant channels, especially the arm and wrist
    // transforms. Frame 0 is a spread hand, the last frame holds the bail.
    const fingers = clip.tracks.filter((t) =>
      /_(?:index|middle|ring|little|thumb)[123]\.quaternion$/.test(t.name),
    );
    if (fingers.length !== 15) throw new Error('手套的指骨动作不完整');
    this.flexion = this.mixer.clipAction(new T.AnimationClip(clip.name, clip.duration, fingers));
    this.flexion.setLoop(T.LoopOnce, 0).play();
    this.flexion.clampWhenFinished = true;
    this.flexion.paused = true;
    hand.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        o.frustumCulled = false;
        o.castShadow = o.receiveShadow = true;
      }
    });
  }

  flex(t: number) {
    this.flexion.time = T.MathUtils.clamp(t, 0, 1) * this.flexion.getClip().duration;
    this.mixer.update(0);
  }

  // Estimate the arm direction including the palm before rotating a carried
  // object. This prevents a large swing from forcing the wrist to fold back.
  pivot(poleX: number, poleY: number, recoil: number) {
    this.locate(this.anchor.position, this.foreLength + this.rig.position.z, poleX, poleY, recoil);
    return this.swing.setFromUnitVectors(
      back,
      this.axis.copy(this.elbow).sub(this.anchor.position).normalize(),
    );
  }

  private locate(wrist: T.Vector3, length: number, poleX: number, poleY: number, recoil: number) {
    const sign = this.side === 'L' ? -1 : 1;
    const shoulder = this.target.set(sign * 0.823, -0.758 + recoil * 0.087, 0.074);
    const axis = this.axis.copy(shoulder).sub(wrist);
    const distance = T.MathUtils.clamp(
      axis.length(),
      Math.abs(this.upperLength - length) + 0.001,
      length + this.upperLength - 0.001,
    );
    axis.normalize();
    const middle = (length ** 2 - this.upperLength ** 2 + distance ** 2) / (2 * distance);
    const radius = Math.sqrt(Math.max(0, length ** 2 - middle ** 2));
    const pole = this.plane.set(poleX, poleY, -0.85).sub(wrist);
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    this.elbow.copy(wrist).addScaledVector(axis, middle).addScaledVector(pole, radius);
  }

  solve(poleX: number, poleY: number, recoil: number) {
    const q = this.anchor.quaternion;
    const wrist = this.wrist.copy(this.rig.position).applyQuaternion(q).add(this.anchor.position);
    this.locate(wrist, this.foreLength, poleX, poleY, recoil);
    this.bendTo(this.target, this.elbow, wrist);
  }

  // A fitted spear supplies its own elbow plane. While stowing it, blend
  // from the ordinary solve in joint space so neither bone changes length.
  bendTo(shoulder: T.Vector3, elbow: T.Vector3, wrist: T.Vector3, weight = 1) {
    // +Z in the source arm points from wrist to shoulder.
    this.inv.copy(this.anchor.quaternion).invert();
    const lo = this.axis.copy(elbow).sub(wrist).normalize().applyQuaternion(this.inv);
    this.swing.setFromUnitVectors(back, lo);
    const hi = this.plane.copy(shoulder).sub(elbow).normalize().applyQuaternion(this.inv);
    this.bend.copy(this.swing).invert().multiply(this.half.setFromUnitVectors(back, hi));
    this.forearm.set(this.swing, weight);
    this.upper.set(this.bend, weight);
    this.fold.set(this.half.identity().slerp(this.bend, 0.5), weight);
  }
}
