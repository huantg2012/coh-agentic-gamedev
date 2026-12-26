import { MathUtils, type PerspectiveCamera } from 'three';
import { curve } from '@/systems/motion/phrasing';
import type { Studio } from '../showroom/studio';

// Keep the orbit pivot and the inspected pose independent of the moving
// eye. Even an interrupted draw must leave the next sample at rest.
function drawFromEye(studio: Studio, dt: number, move: (camera: PerspectiveCamera) => void) {
  const { orbit, camera } = studio;
  const rest = camera.quaternion.clone();
  const eye = camera.position.clone();
  const enabled = orbit.enabled;
  try {
    orbit.enabled = false;
    move(camera);
    studio.draw(dt);
  } finally {
    camera.position.copy(eye);
    camera.quaternion.copy(rest);
    camera.updateMatrixWorld();
    orbit.enabled = enabled;
  }
}

// Third thrust only. Source ms from contact, near-scene XYZ, pitch/yaw/roll
// in degrees. Load behind the fist, accelerate past contact, then settle
// before the earliest 3 → 1 handoff. The head lags the striking shoulder.
const rush = [
  [-240, 0, 0, 0, 0, 0, 0],
  [-130, -.05, .013, .102, 1, 1.42, -1.54],
  [-64, -.042, .013, .074, .89, 1.24, -1.27],
  [-24, -.011, .004, -.015, -.13, .72, -.72],
  [14, .015, .018, -.21, -.84, .24, .5],
  [66, .049, .044, -.421, .26, -.58, 1.45],
  [106, .081, .064, -.521, .86, -1.05, 1.88],
  [142, .112, .086, -.564, 1.14, -1.66, 1.56],
  [214, .027, -.011, -.139, -.34, .39, -.53],
  [277, -.006, .004, .023, .06, -.05, .08],
  [320, 0, 0, 0, 0, 0, 0],
] as const;
const eyePose = new Float64Array(7);
export function applySpearRush(camera: PerspectiveCamera, ms: number, hit: boolean) {
  const [, x, y, z, pitch, yaw, roll] = curve(rush, ms, eyePose);
  // The fast recoil lifts the view against the descending spear. A miss
  // carries the same body weight through the mark without this impulse.
  const kick = hit ? MathUtils.smoothstep(ms, 0, 17) - MathUtils.smoothstep(ms, 17, 96) : 0;
  camera.translateX(x!);
  camera.translateY(y!);
  camera.translateZ(z! + .064 * kick);
  camera.rotateX(MathUtils.degToRad(pitch! + 2.64 * kick));
  camera.rotateY(MathUtils.degToRad(yaw! - 1.33 * kick));
  camera.rotateZ(MathUtils.degToRad(roll! + 1.15 * kick));
  camera.updateMatrixWorld();
}

export function drawSpearRush(studio: Studio, dt: number, ms: number, hit: boolean) {
  if (ms <= rush[0][0] || ms >= rush[rush.length - 1]![0]) return studio.draw(dt);
  drawFromEye(studio, dt, camera => applySpearRush(camera, ms, hit));
}

// A single directional jolt, followed by a smaller counter-motion. Use
// the stroke clock so changing the viewing speed also slows the rebound.
export function drawImpact(studio: Studio, dt: number, ms: number, heavy: boolean, second: boolean, thrust: boolean) {
  if (ms <= 0 || ms >= 140) return studio.draw(dt);
  drawFromEye(studio, dt, camera => applyImpact(camera, ms, heavy, second, thrust));
}

export function applyImpact(camera: PerspectiveCamera, ms: number, heavy: boolean, second: boolean, thrust: boolean) {
  if (ms <= 0 || ms >= 140) return;
  const weight = Math.sin(ms * Math.PI / 33) * Math.exp(-ms / 39) * (1 - MathUtils.smoothstep(ms, 88, 140));
  const angle = MathUtils.degToRad(weight);
  if (thrust) {
    camera.translateZ(weight * (heavy ? .138 : .074));
    camera.rotateX(angle * (heavy ? -1.18 : second ? .48 : -.66));
    camera.rotateZ(angle * .16);
  } else {
    camera.rotateX(angle * (heavy ? -1.95 : second ? .32 : -.86));
    camera.rotateY(angle * (heavy ? .15 : second ? -1.38 : 1.12));
    camera.rotateZ(angle * (heavy ? -.24 : second ? .67 : -.5));
  }
}
