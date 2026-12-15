// Contact tracks in tools/keeper/motion.py. Lengths are baked metres per
// two steps, not desired movement speeds. Left strike is 0, right is 0.5.
export const slowGait = { cycle: 40 / 30, reach: 0.353, toeOff: 25 / 40 };
export const runGait = { cycle: (2.8 * 22) / 30, reach: 0.29, toeOff: 8 / 22 };

/** Same contact clock for the pose, shoulder camera and boot sounds. */
export interface KeeperGait {
  phase: number; // 0..1 across two steps
  stride: number; // idle to moving
  running: number; // walk to run
  landed: boolean;
}

export function runWeight(speed: number, previous: number, dt: number) {
  // Leave a little deadband above walking and below running speed. Bound
  // the blend rate if a collision or sudden reversal interrupts a stride.
  const u = Math.min(1, Math.max(0, (speed - 1.04) / (2.75 - 1.04)));
  const target = u * u * (3 - 2 * u);
  return previous + Math.max(-dt * 5, Math.min(dt * 5, target - previous));
}
