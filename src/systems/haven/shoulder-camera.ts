import * as T from 'three';
import { REST_YAW } from '../last-light-layout';
import type { KeeperGait } from './keeper-pace';
import { stair } from './tide-masonry';
import { ShoulderObstacles } from './shoulder-obstacles';

const { clamp, damp, lerp, smoothstep } = T.MathUtils;
const { sin, cos, PI } = Math;
export const shoulderFov = 58;
export const shoulderDistance = 1.58;

interface FollowFrame {
  position: T.Vector3;
  motion: T.Vector3; // actual displacement after collision, excluding seat transfers
  gait: KeeperGait;
  yaw: number;
  pitch: number;
  zoom: number;
  seated: number;
  framing: number;
  reduced: boolean;
}

function shortest(angle: number) {
  return Math.atan2(sin(angle), cos(angle));
}

// Use the same continuous slope and landings as the stair mesh. The visitor
// can pause, reverse, or turn on a step without losing sight of the path.
function stairPitch(position: T.Vector3, yaw: number) {
  const dx = position.x - stair.x;
  const dz = position.z - stair.z;
  const along = -dx * sin(stair.yaw) - dz * cos(stair.yaw);
  const across = Math.abs(dx * cos(stair.yaw) - dz * sin(stair.yaw));
  const rise = clamp(along / stair.run, 0, 1) * stair.height;
  if (Math.abs(position.y - rise) > 0.1 || across > stair.width / 2) return 0;
  const onStair = smoothstep(Math.min(along, stair.run - along), -0.7, 0.75);
  return onStair * Math.atan2(stair.height * cos(yaw - stair.yaw), stair.run);
}

/** Move the camera rig relative to the player, never the player's control axes.
 * Resolve occlusion after smoothing so a fast orbit cannot cut through a wall. */
export class ShoulderCamera {
  readonly eye = new T.Vector3();
  readonly rotation = new T.Quaternion();
  fov = shoulderFov;
  visible = true;

  private readonly ray = new T.Raycaster();
  private readonly pivot = new T.Vector3();
  private readonly arm = new T.Vector3();
  private readonly angles = new T.Euler(0, 0, 0, 'YXZ');
  private ready = false;
  private heading = 0;
  private tilt = 0;
  private zoom = shoulderDistance;
  private clearance = Infinity;
  private compressed = false;
  private walk = 0;
  private run = 0;
  private lead = 0;
  private slope = 0;
  private height = 0;

  private readonly obstacles: ShoulderObstacles;

  constructor(occluders: T.Object3D[]) {
    this.obstacles = new ShoulderObstacles(occluders);
  }

  // Device shots own the view until release. The player's orbit and zoom
  // live in Haven and survive the cut, but prior running inertia does not.
  park() {
    this.ready = false;
    this.walk = this.run = this.lead = this.slope = 0;
    this.clearance = Infinity;
    this.compressed = false;
    this.visible = true;
  }

  update(dt: number, frame: FollowFrame) {
    const { position, motion, gait, yaw, pitch, zoom, seated, framing, reduced } = frame;
    const travel = Math.hypot(motion.x, motion.z);
    const side = motion.x * cos(yaw) - motion.z * sin(yaw);
    const weight = reduced ? 0 : (1 - seated) * gait.stride;
    const running = weight * gait.running;

    // A sustained run opens the view. Slow the return slightly so easing
    // off Shift or braking doesn't push the lens into the backpack.
    this.walk = damp(this.walk, weight, 9, dt);
    this.run = damp(this.run, running, running > this.run ? 8 : 6, dt);
    const moving = travel > 0.0001;
    const lateral = moving ? side / travel : 0;
    // The keeper is already on the left. Give more space to a left turn
    // than to a right turn without changing yaw or recentering free look.
    const lead = lateral * (lateral < 0 ? 0.085 : 0.038) * weight * (1 + 0.6 * gait.running);
    this.lead = damp(this.lead, lead, 8, dt);

    // Signed in camera space: backing down a stair still looks uphill.
    // Fade out automatic tilt when the player deliberately looks up/down.
    this.slope = damp(this.slope, reduced ? 0 : stairPitch(position, yaw), 9, dt);
    const assist = (1 - smoothstep(Math.abs(pitch), 0.12, 0.46)) * (1 - seated);
    const incline = this.slope * (this.slope > 0 ? 0.34 : 0.51);
    // Begin reframing as the keeper pivots, then follow the actual pelvic
    // drop. Keep the player's orbit intact when reduced motion is enabled.
    const targetPitch = lerp(pitch, -0.23, framing) + assist * (incline - 0.052 * this.walk - 0.058 * this.run);
    const targetYaw = reduced ? yaw : yaw + shortest(REST_YAW + PI + 0.82 - yaw) * framing;
    const k = this.ready ? 1 - Math.exp(-26 * dt) : 1;
    this.heading += shortest(targetYaw - this.heading) * k;
    this.tilt = lerp(this.tilt, targetPitch, k);
    this.zoom = this.ready ? damp(this.zoom, zoom, 10, dt) : zoom;
    this.height = this.ready && !reduced ? damp(this.height, position.y, 16, dt) : position.y;
    this.ready = true;

    // Follow only a few millimetres of the stride, with no roll and no
    // independent oscillator. A blocked player cannot make the horizon bob.
    const phase = gait.phase * 2 * PI;
    const sway = weight * (0.005 + 0.004 * gait.running) * sin(phase - 0.45);
    const heave = -weight * (0.004 + 0.006 * gait.running) * cos(2 * phase - 1.15);
    const reach = Math.min(3.3, this.zoom + 0.065 * this.walk + 0.255 * this.run) + 0.94 * framing;
    const shoulder = reach * (0.34 + this.lead) + sway;
    const depth = reach * cos(this.tilt);
    const y = this.height + 1.51 - 0.39 * seated + 0.018 * this.walk + 0.043 * this.run + heave;
    this.pivot.set(position.x, y, position.z);
    this.pivot.x -= 0.29 * sin(REST_YAW) * seated;
    this.pivot.z -= 0.29 * cos(REST_YAW) * seated;
    this.arm.set(
      depth * sin(this.heading) + shoulder * cos(this.heading),
      0.065 - reach * sin(this.tilt),
      depth * cos(this.heading) - shoulder * sin(this.heading),
    );
    this.rotation.setFromEuler(this.angles.set(this.tilt, this.heading, 0, 'YXZ'));
    this.fov = shoulderFov + 3 * this.run;
    this.resolveClearance(dt);
  }

  private resolveClearance(dt: number) {
    const length = this.arm.length();
    this.arm.normalize();
    this.ray.set(this.pivot, this.arm);
    this.ray.far = length + 0.14;
    const distance = this.obstacles.nearest(this.ray);
    const hit = Number.isFinite(distance);
    const safe = hit ? Math.max(0.16, distance - 0.14) : length;
    // Shorten immediately; recover gently after passing a pillar. Separate
    // hide/show thresholds prevent flicker in a narrow doorway.
    if (this.compressed && this.clearance < safe - 0.001) {
      this.clearance = damp(this.clearance, safe, 8, dt);
    } else {
      this.clearance = safe;
      this.compressed = hit;
    }
    this.eye.copy(this.pivot).addScaledVector(this.arm, this.clearance);
    this.visible = this.clearance > (this.visible ? 0.57 : 0.69);
  }
}
