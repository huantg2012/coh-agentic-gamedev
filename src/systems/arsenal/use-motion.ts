import * as T from 'three';
import type { BreachKind } from '@/types/inventory-types';
import type { KeeperAction } from '../motion/keeper-combat';
import { ModelSlot, rigidCopy } from '../outfit/assets';
import type { UseGesture } from './reading';

/** The hand, the lamp and the keeper's spine all sample the committed
 * simulation clock. Looking at a pose never advances or completes a use. */
type Track = {
  near: [number, number, number];
  lamp: [number, number, number];
  roll: number;
  goal: [number, number, number];
  pitch: number;
  twist: number;
  raise: number;
};
const targets: Record<BreachKind, Track> = {
  heal: {
    near: [-0.745, 0.048, -1.68],
    lamp: [0.089, 0.145, -0.085],
    roll: -0.22,
    goal: [0.22, 1.168, 0.39],
    pitch: 0.158,
    twist: 0.31,
    raise: 0.1,
  },
  purge: {
    near: [0.39, -0.38, -2.28],
    lamp: [-0.094, 0.092, 0.068],
    roll: 0.74,
    goal: [-0.244, 1.06, 0.52],
    pitch: 0.18,
    twist: 0.24,
    raise: 0.02,
  },
  shield: {
    near: [0.235, -0.406, -1.576],
    lamp: [0.13, 0.1, 0.012],
    roll: -0.54,
    goal: [-0.017, 1.314, 0.236],
    pitch: -0.054,
    twist: -0.15,
    raise: 0.017,
  },
  free: {
    near: [0.488, -0.62, -2.064],
    lamp: [-0.12, 0.32, -0.024],
    roll: 0.12,
    goal: [-0.321, 0.755, 0.317],
    pitch: 0.274,
    twist: 0.17,
    raise: 0.276,
  },
  trace: {
    near: [-0.39, -0.59, -1.954],
    lamp: [0.01, 0.18, -0.05],
    roll: -0.79,
    goal: [0.264, 0.967, 0.44],
    pitch: 0.081,
    twist: 0.163,
    raise: 0.126,
  },
  rush: {
    near: [0.128, -0.58, -2.32],
    lamp: [0.23, 0.06, -0.32],
    roll: 0.4,
    goal: [-0.138, 0.852, 0.611],
    pitch: 0.452,
    twist: -0.222,
    raise: 0.156,
  },
};
const curve = T.MathUtils.smoothstep;
export function gestureAt(u?: UseGesture) {
  if (!u || u.release >= 1) return;
  const track = targets[u.kind],
    t = u.progress,
    w = u.release;
  const lower = curve(t, 0, 0.16) * (1 - curve(w, 0.56, 1));
  const reach = curve(t, 0.16, 0.51) * (1 - curve(w, 0.19, 0.65));
  const working = curve(t, 0.46, 0.94);
  const touch = Math.sin(working * Math.PI);
  const opened = u.outcome === 'opened',
    crack = opened ? curve(w, 0, 0.68) : 0;
  const pulse = Math.sin(t * Math.PI * 6) * reach;
  const show = lower > 0.88;
  const [x, y, z] = track.near;
  const [gx, gy, gz] = track.goal;
  const pull = working - 0.5;
  let dx = 0,
    dy = 0,
    dz = 0,
    turn = 0;
  switch (u.kind) {
    case 'heal':
      dx = -0.124 * pulse;
      dy = 0.057 * pulse;
      dz = 0.103 * touch;
      turn = -0.26 * touch;
      break;
    case 'purge':
      dy = 0.17 * touch;
      dz = -0.38 * pull;
      turn = 1.73 * pull;
      break;
    case 'shield':
      dx = -0.35 * pull;
      dy = 0.14 * touch;
      dz = 0.34 * pull;
      turn = 0.38 * pull;
      break;
    case 'free':
      dx = 0.53 * pull;
      dy = -0.335 * pull;
      turn = 0.6 * pull;
      break;
    case 'trace':
      dx = -0.161 * touch;
      dy = 0.172 * pull;
      dz = -0.12 * touch;
      turn = 0.42 * pull;
      break;
    case 'rush':
      dx = 0.228 * touch;
      dz = -0.69 * pull;
      dy = -0.32 * pull;
      turn = -0.72 * pull;
      break;
  }
  const angle = track.roll + turn,
    flex = 0.702 + 0.177 * working + 0.03 * pulse - 0.46 * crack;
  const body: KeeperAction = {
    gripPose: {
      x: T.MathUtils.lerp(-0.292, gx + dx * 0.24, reach),
      y: T.MathUtils.lerp(0.98, gy + dy * 0.27, reach) - 0.206 * (lower - reach),
      z: T.MathUtils.lerp(0.29, gz - dz * 0.23, reach),
      roll: angle * reach,
      twist: track.twist * reach,
    },
    elbowForward: reach,
    active: reach * 0.41,
    charge: 0,
    through: 0,
    step: 0,
    lift: 0,
    down: 0,
    release: reach * (1 - flex),
    lean: track.pitch * reach,
    lampLift: track.raise * lower,
  };
  return { track, lower, show, reach, crack, flex, angle, x: x + dx, y: y + dy, z: z + dz, body };
}
export type GestureSample = NonNullable<ReturnType<typeof gestureAt>>;

/** Every visible fragment is a submesh of the same reviewed workshop item.
 * The shared source buffers, skinned keeper and seal in the inventory stay intact. */
export function carriedRelic(parent: T.Object3D, span: number, shadow?: (mesh: T.Mesh) => void) {
  const grip = new T.Group();
  parent.add(grip);
  let split: ((k: number) => void) | undefined;
  const slot = new ModelSlot((source) => {
    const item = rigidCopy(source, span);
    const children = item.children.map((o, i) => {
      if (o instanceof T.Mesh) shadow?.(o);
      const start = o.position.clone(),
        size = o.scale.clone(),
        r = o.quaternion.clone();
      const dir = new T.Vector3(Math.sin(i * 2.4), 0.25 + Math.cos(i * 4.41) * 0.6, Math.cos(i * 2.4)).multiplyScalar(
        (0.48 * span) / item.scale.x,
      );
      return (k: number) => {
        o.position.copy(start).addScaledVector(dir, k);
        o.position.y -= (span * k * k) / item.scale.y;
        o.scale.copy(size).multiplyScalar(1 - k * k);
        o.quaternion.copy(r);
        if (k) o.rotateZ(k * (i % 2 ? 1 : -1) * 0.98);
      };
    });
    split = (k) => {
      for (const move of children) move(k);
    };
    grip.add(item);
    return () => {
      item.removeFromParent();
      split = undefined;
    };
  });
  return {
    set(u?: UseGesture, s?: GestureSample) {
      void slot.set(u?.model);
      grip.visible = !!s?.show && s.crack < 0.999;
      if (!s || !grip.visible) return;
      grip.position.set(-0.041 * span, 0.311 * span, 0.045 * span);
      grip.rotation.set(0.19 * s.reach, -0.41 + 0.72 * s.reach, s.angle * 0.21);
      split?.(s.crack);
    },
    dispose() {
      slot.clear();
      grip.removeFromParent();
    },
  };
}
