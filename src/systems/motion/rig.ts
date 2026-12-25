import { Bone, Euler, MathUtils, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';

// A GLB bone points along its edit axis. All choreography below is written in
// the same space as the drawing: +Y up, +Z forward, +X the actor's left.
// Keep each sampled transform so Three's mixer (which skips unchanged tracks)
// never sees a procedural offset as part of the next frame's pose.
class Joint {
  readonly rest = new Quaternion();
  readonly undo = new Quaternion();
  readonly q = new Quaternion();
  readonly p = new Vector3();
  readonly bind = new Vector3();

  constructor(
    readonly bone: Bone,
    readonly root: Object3D,
  ) {
    this.parentRotation(this.rest);
    this.undo.copy(this.rest).invert();
    this.position(this.bind);
  }

  parentRotation(out: Quaternion) {
    out.identity();
    for (let b = this.bone.parent; b && b !== this.root; b = b.parent) out.premultiply(b.quaternion);
    return out;
  }

  position(out: Vector3) {
    out.copy(this.bone.position);
    for (let b = this.bone.parent; b && b !== this.root; b = b.parent)
      out.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
    return out;
  }
}

export class Rig {
  private readonly bones = new Map<string, Joint>();
  private readonly changed = new Set<Joint>();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly rot = new Quaternion();
  private readonly offset = new Vector3();

  constructor(private readonly root: Object3D) {
    root.traverse((node) => {
      if (node instanceof Bone) this.bones.set(node.name, new Joint(node, root));
    });
  }

  joint(name: string) {
    const joint = this.bones.get(name);
    if (!joint) throw new Error('动作缺少关节 ' + name);
    return joint;
  }

  edit(j: Joint) {
    if (!this.changed.has(j)) {
      j.q.copy(j.bone.quaternion);
      j.p.copy(j.bone.position);
      this.changed.add(j);
    }
    return j.bone;
  }

  restore() {
    for (const j of this.changed) {
      j.bone.quaternion.copy(j.q);
      j.bone.position.copy(j.p);
    }
    this.changed.clear();
  }

  turn(name: string, pitch: number, yaw: number, roll: number) {
    if (!(pitch || yaw || roll)) return;
    const j = this.joint(name);
    this.rot
      .setFromEuler(this.angles.set(pitch, yaw, roll))
      .premultiply(j.undo)
      .multiply(j.rest);
    this.edit(j).quaternion.premultiply(this.rot);
  }

  move(name: string, x: number, y: number, z: number) {
    const j = this.joint(name);
    this.edit(j).position.add(this.offset.set(x, y, z).applyQuaternion(j.undo));
  }

  lift(name: string, height: number) {
    if (!height) return;
    const j = this.joint(name);
    const up = this.offset.set(0, height, 0).applyQuaternion(j.parentRotation(this.rot).invert());
    this.edit(j).position.add(up);
  }

  /** A prop held by a pivot follows the hand in translation, but is free
   * to stay upright and swing at a different phase from the forearm. */
  pendulum(name: string) {
    const j = this.joint(name);
    const bearing = new Quaternion();
    return {
      pin: () => j.parentRotation(bearing).multiply(j.bone.quaternion),
      swing: (pitch: number, yaw: number, bank: number) => {
        const target = bearing.premultiply(this.rot.setFromEuler(this.angles.set(pitch, yaw, bank)));
        this.edit(j).quaternion.copy(j.parentRotation(this.rot).invert().multiply(target));
      },
    };
  }

  // A skirt train hangs in gravity, not in the tilting frame of the hips.
  // Preserve the baked free edge while the top gathers at the waist.
  drape(name: string) {
    const j = this.joint(name);
    const position = new Vector3(),
      rotation = new Quaternion();
    return {
      pin() {
        j.position(position);
        j.parentRotation(rotation).multiply(j.bone.quaternion);
      },
      release: (lift: number, weight: number) => {
        const q = j.parentRotation(this.rot).invert();
        const bone = this.edit(j);
        bone.quaternion.slerp(rotation.premultiply(q), weight);
        j.position(this.offset);
        this.offset.set(0, (position.y - this.offset.y + lift) * weight, 0);
        bone.position.add(this.offset.applyQuaternion(q));
      },
    };
  }

  limb(upper: string, lower: string, end: string) {
    return new Chain(this, this.joint(upper), this.joint(lower), this.joint(end));
  }

  /** A pitched foot bears on the rim. A nearly flat foot can bear on
   * the inboard tread instead. Keep both sets of contact points. */
  solePlane() {
    return this.supportPlane(/^(foot|toe)[LR]$/i, 0.014, [0.015, 0.25]);
  }

  /** Gather only the panel that touches the floor. The feet still carry
   * the body when the pelvis rolls or drops into a windup. */
  skirt(name: string) {
    const edge = this.supportPlane(new RegExp('^' + name + '$'), 0.32, [0.15, 0.5, 1.2]);
    return (ground: number) => this.lift(name, Math.max(0, ground + 0.002 - edge()));
  }

  private supportPlane(names: RegExp, height: number, slopes: number[]) {
    const axes = [new Vector3(0, -1, 0)];
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8;
      for (const slope of slopes)
        axes.push(new Vector3(slope * Math.sin(angle), -1, slope * Math.cos(angle)));
    }
    const treads = new Map<Joint, { local: Vector3; score: number }[]>();
    const p = new Vector3(),
      up = new Vector3();
    this.root.traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh)) return;
      const { bones, boneInverses } = mesh.skeleton;
      const pos = mesh.geometry.getAttribute('position'),
        skin = mesh.geometry.getAttribute('skinIndex');
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > height) continue;
        const b = skin.getX(i),
          name = bones[b]?.name;
        if (!name || !names.test(name)) continue;
        const joint = this.joint(name);
        let probes = treads.get(joint);
        if (!probes)
          treads.set(joint, (probes = axes.map(() => ({ local: new Vector3(), score: -Infinity }))));
        p.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
        for (let j = 0; j < probes.length; j++) {
          const probe = probes[j]!,
            score = p.dot(axes[j]!);
          if (score <= probe.score) continue;
          probe.local.copy(p).applyMatrix4(boneInverses[b]!);
          probe.score = score;
        }
      }
    });
    for (const [joint, probes] of treads)
      treads.set(joint, probes.filter((a, i) => probes.findIndex((b) => b.local.equals(a.local)) === i));
    const model = new Matrix4(), local = new Matrix4();
    return () => {
      let lowest = Infinity;
      for (const [joint, probes] of treads) {
        // The kiln and basin listeners stretch the skeleton along one axis.
        // Use the whole model-space Y row for both the ankle and the tread.
        // Rotating a unit up vector alone drops the ancestor's nonuniform scale.
        model.identity();
        for (let b: Object3D | null = joint.bone; b && b !== this.root; b = b.parent)
          model.premultiply(local.compose(b.position, b.quaternion, b.scale));
        const m = model.elements;
        up.set(m[1], m[5], m[9]);
        for (const probe of probes) lowest = Math.min(lowest, m[13] + probe.local.dot(up));
      }
      return Number.isFinite(lowest) ? lowest : 0;
    };
  }
}

/** Analytic two-link IK. Solve once in figure space, independent of the
 * showroom turntable, the enemy's heading and the scale of the model. */
class Chain {
  readonly goal = new Vector3();
  readonly pole = new Vector3();
  private readonly endFrame = new Quaternion();
  private readonly start = new Vector3();
  private readonly axis = new Vector3();
  private readonly bend = new Vector3();
  private readonly first = new Vector3();
  private readonly delta = new Quaternion();
  private readonly world = new Quaternion();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly a: number;
  private readonly b: number;

  constructor(
    private rig: Rig,
    private upper: Joint,
    private lower: Joint,
    private end: Joint,
  ) {
    this.a = lower.bind.distanceTo(upper.bind);
    this.b = end.bind.distanceTo(lower.bind);
  }

  pin() {
    this.end.position(this.goal);
    this.end.parentRotation(this.endFrame).multiply(this.end.bone.quaternion);
  }

  private aim(joint: Joint, child: Joint, direction: Vector3, amount: number) {
    const bone = this.rig.edit(joint);
    joint.parentRotation(this.world).invert();
    this.from.copy(child.bone.position).normalize().applyQuaternion(bone.quaternion);
    this.to.copy(direction).applyQuaternion(this.world).normalize();
    this.delta.setFromUnitVectors(this.from, this.to).multiply(bone.quaternion);
    bone.quaternion.slerp(this.delta, amount);
  }

  solve(amount = 1, flat = false) {
    if (amount <= 0) return;
    const { a, b, axis, bend } = this;
    this.upper.position(this.start);
    axis.subVectors(this.goal, this.start);
    const far = a + b - 0.002;
    const near = Math.abs(a - b) + 0.002;
    let d = MathUtils.clamp(axis.length(), near, far);
    // A rigid stop at full extension makes the elbow shoot through the
    // final few degrees in one sample. Ease the reach into the limit.
    if (!flat) {
      const pad = Math.min(a, b) * 0.21;
      if (d > far - pad) d = far - pad * Math.exp((far - pad - axis.length()) / pad);
      if (d < near + pad) d = near + pad * Math.exp((axis.length() - near - pad) / pad);
    }
    axis.normalize();
    const span = (a * a - b * b + d * d) / (2 * d);
    bend.copy(this.pole).addScaledVector(axis, -axis.dot(this.pole)).normalize();
    this.first
      .copy(axis)
      .multiplyScalar(span)
      .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - span * span)));
    this.aim(this.upper, this.lower, this.first, amount);
    this.aim(this.lower, this.end, axis.multiplyScalar(d).sub(this.first), amount);
    if (flat) {
      const q = this.rig.edit(this.end).quaternion;
      q.slerp(this.end.parentRotation(this.world).invert().multiply(this.endFrame), amount);
    }
  }
}
