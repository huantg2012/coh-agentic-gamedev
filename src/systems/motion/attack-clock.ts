/** Visual time after the simulation tests the hit. Reused by the showroom
 * when sampling the same pose at a selected instant. All times in ms. */
export const STRIKE_MS = 80;
export const RELEASE_MS = 320;

export function enemyRelease(ms: number, facingAngle: number) {
  if (ms < STRIKE_MS) return { phase: 'strike' as const, progress: ms / STRIKE_MS, facingAngle };
  if (ms < RELEASE_MS)
    return { phase: 'recover' as const, progress: (ms - STRIKE_MS) / (RELEASE_MS - STRIKE_MS), facingAngle };
  return { phase: 'idle' as const, progress: 0 };
}
