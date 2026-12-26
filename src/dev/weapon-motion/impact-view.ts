import { MathUtils } from 'three';
import type { Studio } from '../showroom/studio';

// A single directional jolt, followed by a smaller counter-motion. Use
// the stroke clock so changing the viewing speed also slows the rebound.
export function drawClubImpact(studio: Studio, dt: number, ms: number, drop: boolean, backhand: boolean) {
  if (ms <= 0 || ms >= 140) return studio.draw(dt);
  const weight = Math.sin(ms * Math.PI / 33) * Math.exp(-ms / 39) * (1 - MathUtils.smoothstep(ms, 88, 140));
  const angle = MathUtils.degToRad(weight);
  const { orbit, camera } = studio;
  const rest = camera.quaternion.clone();
  const enabled = orbit.enabled;
  // Keep the orbit pivot and the inspected pose independent of the kick.
  // Restore the eye immediately after this draw, even when paused mid-hit.
  try {
    orbit.enabled = false;
    camera.rotateX(angle * (drop ? -1.95 : backhand ? .32 : -.86));
    camera.rotateY(angle * (drop ? .15 : backhand ? -1.38 : 1.12));
    camera.rotateZ(angle * (drop ? -.24 : backhand ? .67 : -.5));
    studio.draw(dt);
  } finally {
    camera.quaternion.copy(rest);
    camera.updateMatrixWorld();
    orbit.enabled = enabled;
  }
}
