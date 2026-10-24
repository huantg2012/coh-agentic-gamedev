import { REST_POSE, type StudyPose } from '../assimilation-joint/protocol';
import { turnHeading } from '../assimilation-joint/motion';
import { LAST_LIGHT_STRIDE_METRES } from '../last-light-gait';
import { LAST_LIGHT_ATTACK_SAMPLES } from '../../entities/player-last-light-combat';
import type { AssimilationModelFrameQuery, AssimilationModelRequest } from './protocol';

export function jointAttackProgress(index: number): number {
  const s = LAST_LIGHT_ATTACK_SAMPLES[index]!;
  return s.phase === 'windup' ? .26 * s.progress : s.phase === 'active' ? .26 + .39 * s.progress : .65 + .35 * s.progress;
}

/** Two shorter steps per original locomotion cycle preserve actual travel.
 * A turn consumes only the outward half of the approved stepping clip. */
export function runtimeJointPose(r: AssimilationModelRequest): StudyPose {
  const gait = (r.phase ?? 0) * 2, strideLength = LAST_LIGHT_STRIDE_METRES / 2;
  const turning = r.pose === 'turn', turn = turning ? (r.turnStage === 0 ? .21 : .39) : undefined;
  const from = r.turnFromYaw ?? r.yaw;
  const delta = Math.atan2(Math.sin(r.yaw - from), Math.cos(r.yaw - from));
  return { ...REST_POSE, amount: r.amount, gait, strideLength, travel: gait / (Math.PI * 2) * strideLength,
    footMotionScale:r.phase===null?0:1-(r.settle??0),
    stride: r.phase === null ? 0 : 1 - (r.settle ?? 0), breath: Math.sin(r.breath) * .018,
    yaw: turning ? from + delta * turnHeading(turn!) / 1.3 : r.yaw,
    turn, turnBaseYaw: from, turnAngle: delta,
    attack: r.part === 'strike' ? jointAttackProgress(r.attackSample!) : 0, settle: r.pose === 'sit' ? 1 : 0 };
}

/** Presentation-only stepping. Never delays aiming, collision or combat. */
export class JointTurnPresentation {
  private yaw: number | null = null;
  private from = 0;
  private started = -Infinity;
  select(pose: AssimilationModelFrameQuery, yaws: readonly number[], now: number): AssimilationModelFrameQuery {
    const target = pose.yaw;
    if (this.yaw === null || pose.phase !== null || pose.pose === 'sit' || pose.part === 'strike') {
      this.yaw = target; this.started = -Infinity; return pose;
    }
    if (now - this.started >= 320 && Math.abs(Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))) > .01) {
      const current = yaws.reduce((best, y, i) => Math.abs(Math.atan2(Math.sin(y - this.yaw!), Math.cos(y - this.yaw!))) <
        Math.abs(Math.atan2(Math.sin(yaws[best]! - this.yaw!), Math.cos(yaws[best]! - this.yaw!))) ? i : best, 0);
      const direction = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)) >= 0 ? 1 : -1;
      // Yaws are ordered around the circle by their actual angle, not atlas row.
      const sorted = [...yaws].sort((a, b) => a - b), index = sorted.indexOf(yaws[current]!);
      this.from = this.yaw;
      this.yaw = sorted[(index + direction + sorted.length) % sorted.length]!;
      this.started = now;
    }
    if (now - this.started >= 320) return pose;
    const direction = Math.atan2(Math.sin(this.yaw - this.from), Math.cos(this.yaw - this.from)) >= 0 ? 1 : -1;
    return { ...pose, yaw: this.yaw, pose: 'turn', turnDirection: direction, turnStage: now - this.started < 160 ? 0 : 1 };
  }
}
