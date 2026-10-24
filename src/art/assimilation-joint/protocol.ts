import type { Model, Triangle, V3 } from '../../../docs/art/demos/purification-last-light/model.ts';

/** Offline B0-art.1b-1 contracts. Author metres, Y up, +Z forward. */
export type StudyFamily = 'gel-flow' | 'folded-slab';
export type SurfaceKind = 'body' | 'seam' | 'lamp' | 'tool' | 'pack' | 'human' | 'legacy';
export interface StudyPose {
  /** Unwrapped gait in radians; one cycle advances 0.65 author units. */
  gait: number;
  breath?: number;
  /** 0=stopped, 1=full stride. */
  stride: number;
  yaw: number;
  /** Optional step-turn clip progress, not a permanent pivot on either foot. */
  turn?: number;
  /** Runtime turn starts at a real heading; author viewer defaults stay unchanged. */
  turnAngle?: number;
  turnBaseYaw?: number;
  strideLength?: number;
  footMotionScale?: number;
  /** 0..1: windup -> contact -> recovery. 0 is at rest. */
  attack: number;
  /** 0..1: standing -> folded resting posture. */
  settle: number;
  /** Selected review model level, 0..1. The legacy high-body solver has a narrower range. */
  amount: number;
  /** Root translation along fixed world +Z; turning pivots around root. */
  travel: number;
}
export interface JointSurface { gelMix?: number; family?: StudyFamily; part: string; kind: SurfaceKind; material?: string; tint?: number; infection?: number; }
export interface JointFrame {
  /** Posed triangles, rotated by pose.yaw, relative to root. */
  model: Model;
  /** Immutable reference surface, in exactly the same triangle/vertex order. */
  restTriangles: readonly Triangle[];
  /** One stable semantic assignment per triangle. */
  surfaces: readonly JointSurface[];
  /** World translation: view may follow it, but ground and contact checks don't. */
  root: V3;
  anchors: { feet: V3[]; lamp: V3; grip: V3; toolTip: V3; pack: V3 };
  contacts: { id: string; point: V3; stance: boolean }[];
}
export const REST_POSE: StudyPose = { gait: 0, stride: 0, yaw: 0, attack: 0, settle: 0, amount: 1, travel: 0 };
