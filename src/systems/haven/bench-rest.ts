import { Box3, MathUtils, Mesh, Vector3, type Object3D } from 'three';
import { REST_POSITION, REST_YAW } from '../last-light-layout';
import type { LastLightMovementState, stepLastLightMovement } from '../last-light-locomotion';

const { sin, cos, atan2, hypot, abs } = Math;
const { clamp, smoothstep } = MathUtils;
const forwardX = sin(REST_YAW), forwardZ = cos(REST_YAW);

// Normalised keys from tools/keeper/motion.py. The clip's first and last
// eighths lean over the feet; only its middle sits on the planks.
export const seatedDepth = (phase: number) => smoothstep(phase, 0.127, 0.37) - smoothstep(phase, 0.63, 0.874);

/** The planks push a long shaft up through the back strap. Evaluate the
 * uncorrected tip after posing the chest, even during a cancelled approach
 * or the idle lean just after standing. The strap itself never leaves the pack. */
export function benchCarry(sling: Object3D) {
  let current: Object3D | undefined;
  let tail = 0, pitch = 0;
  const mount = new Vector3(), axis = new Vector3(), direction = new Vector3(), box = new Box3();
  return () => {
    if (!sling.children.length) {
      current = undefined;
      return;
    }
    const weapon = sling.children[0]!;
    if (current !== weapon) {
      current = weapon;
      tail = 0;
      pitch = weapon.rotation.x;
      // rigidCopy flattens all parts into the weapon's local coordinates.
      for (const part of weapon.children) {
        if (!(part instanceof Mesh)) continue;
        part.updateMatrix();
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        const min = box.copy(part.geometry.boundingBox).applyMatrix4(part.matrix).min.y;
        tail = Math.max(tail, -min * weapon.scale.y);
      }
    }
    if (tail < 0.24) return;
    sling.updateWorldMatrix(true, false);
    mount.setFromMatrixPosition(sling.matrixWorld);
    const dx = mount.x - REST_POSITION.x, dz = mount.z - REST_POSITION.z;
    // The six planks in tide-hearth.ts rise to 46 cm. Feather the outer
    // edge so the butt does not pop as a turn sweeps it across the wood.
    const edge = Math.max(abs(dx * forwardZ - dz * forwardX - 0.098) - 1.336,
      abs(dx * forwardX + dz * forwardZ + 0.096) - 0.409);
    const weight = 1 - smoothstep(edge, 0.34, 0.84);
    // Tip the shaft four degrees away from the hood before the knees bend.
    weapon.rotation.x = pitch - weight * 0.07;
    direction.set(0, 1, 0).applyQuaternion(weapon.quaternion);
    axis.copy(direction).transformDirection(sling.matrixWorld);
    const bottom = mount.y - tail * axis.y;
    const lift = Math.max(0, REST_POSITION.y + 0.485 - bottom);
    weapon.position.copy(direction).multiplyScalar(weight * lift / Math.max(0.5, axis.y));
  };
}

type Stage = 'free' | 'approach' | 'turn' | 'lower' | 'rest' | 'rise' | 'cancel';
type Mark = { x: number; z: number };
function mark(across: number, ahead: number): Mark {
  return {
    x: REST_POSITION.x + forwardZ * across + forwardX * ahead,
    z: REST_POSITION.z - forwardX * across + forwardZ * ahead,
  };
}

/** One clock owns the approach, hand/knee contact, camera and input release.
 * The root never leaves the collision mesh. The pelvis moves back over the
 * bench within the authored clip, with both feet already on the floor. */
export class BenchRest {
  private stage: Stage = 'free';
  private path: Mark[] = [];
  private elapsed = 0;
  private duration = 0;
  private startFraming = 0;
  private blocked = 0;
  phase = 0;
  framing = 0;

  get active() { return this.stage !== 'free'; }
  get settled() { return this.stage === 'rest'; }
  get requested() { return this.active && this.stage !== 'rise' && this.stage !== 'cancel'; }

  begin(body: LastLightMovementState) {
    if (this.active) return;
    const dx = body.x - REST_POSITION.x, dz = body.z - REST_POSITION.z;
    const across = dx * forwardZ - dz * forwardX;
    const ahead = dx * forwardX + dz * forwardZ;
    // The near plank ends 31.4 cm from centre. Leave a boot radius in
    // front, with room for the books and the spool at the two ends.
    const next = mark(clamp(across, -0.18, 0.16), 0.56);
    this.path.length = 0;
    if (ahead < 0.534) this.path.push(mark(across, 0.78));
    this.path.push(next);
    // Give the shoulders a head start when approaching from behind.
    const target = this.path[0]!;
    const turn = atan2(target.x - body.x, target.z - body.z) - body.facing;
    this.duration = Math.max(0, (abs(atan2(sin(turn), cos(turn))) - 0.68) / 6);
    this.elapsed = this.blocked = 0;
    this.stage = 'approach';
  }

  leave() {
    if (!this.requested) return;
    // Reverse a partly completed drop without ever jumping to the rising
    // pose. After contact the released hand leads the authored ascent.
    this.stage = this.phase >= 0.406 ? 'rise' : 'cancel';
    this.elapsed = 0;
    this.startFraming = this.framing;
    this.duration = this.stage === 'rise' ? (1 - this.phase) * 2.08 : Math.max(0.21, this.phase * 2.34);
  }

  update(body: LastLightMovementState, dt: number, step: typeof stepLastLightMovement) {
    if (!this.active || dt <= 0) return;
    this.elapsed += dt;
    if (this.stage === 'approach') {
      const point = this.path[0]!;
      const dx = point.x - body.x, dz = point.z - body.z;
      const distance = hypot(dx, dz);
      if (distance <= 0.002) {
        this.path.shift();
        if (this.path.length) return;
        const turn = REST_YAW - body.facing;
        this.duration = 0.19 + abs(atan2(sin(turn), cos(turn))) / 6;
        body.facing = REST_YAW;
        this.stage = 'turn';
        this.elapsed = 0;
        return;
      }
      body.facing = atan2(dx, dz);
      if (this.elapsed <= this.duration) return;
      const speed = Math.min(1.47, 0.22 + 7 * (this.elapsed - this.duration),
        this.path.length === 1 ? Math.sqrt(12 * distance) : Infinity, distance / dt);
      const { x, z } = body;
      step(body, { x: dx / distance, y: dz / distance }, dt * 1000, speed, 0);
      this.blocked = hypot(body.x - x, body.z - z) < 1e-5 ? this.blocked + dt : 0;
      if (this.blocked > 0.2 || this.elapsed > 4) this.leave();
    } else if (this.stage === 'turn') {
      this.framing = 0.36 * smoothstep(this.elapsed, 0, this.duration);
      if (this.elapsed >= this.duration) {
        this.stage = 'lower';
        this.elapsed = 0;
      }
    } else if (this.stage === 'lower') {
      this.phase = Math.min(0.45, this.elapsed / 2.55);
      this.framing = 0.36 + 0.64 * smoothstep(this.phase, 0, 0.395);
      if (this.phase === 0.45) {
        this.stage = 'rest';
        this.elapsed = 0;
      }
    } else if (this.stage === 'rest') {
      this.phase = 0.49 - 0.04 * cos(this.elapsed * 1.55);
    } else {
      this.phase += dt * (this.stage === 'rise' ? 1 / 2.08 : -1 / 2.34);
      this.phase = clamp(this.phase, 0, 1);
      this.framing = this.startFraming * (1 - smoothstep(this.elapsed, 0, this.duration));
      if (this.elapsed >= this.duration) {
        this.phase = this.framing = 0;
        this.stage = 'free';
      }
    }
  }
}
