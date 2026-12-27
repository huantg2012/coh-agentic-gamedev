import { MathUtils, type PerspectiveCamera } from 'three';
import { curve } from '@/systems/motion/phrasing';
import type { Take } from './library';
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

// Eye translation in near-scene units, angles in degrees. Each envelope
// settles before the next stroke clock starts, even on a missed swing.
const open = [
  [-238, 0, 0, 0, 0, 0, 0],
  [-111, .067, .025, .084, .86, -2.6, -1.68],
  [-73, .081, .029, .073, .72, -2.79, -1.56],
  [-29, .035, .006, .008, -.24, -1.43, -.31],
  [4, -.024, -.031, -.138, -.97, .64, .76],
  [37, -.048, -.042, -.202, -1.53, 1.38, 1.14],
  [77, -.018, -.023, -.054, -.68, .54, .41],
  [110, 0, 0, 0, 0, 0, 0],
];
const scoop = [
  [-372, 0, 0, 0, 0, 0, 0],
  [-244, -.051, -.043, .058, -.94, 1.13, 1.34],
  [-138, -.124, -.112, .094, -1.44, 2.83, 2.74],
  [-62, -.129, -.18, .069, -4.88, 3.24, 2.22],
  [-22, -.068, -.168, -.059, -4.91, 2.15, .61],
  [14, -.013, -.078, -.207, -2.92, 1.07, -.83],
  [42, .031, .015, -.29, -.42, -.13, -1.53],
  [71, .015, .023, -.125, .53, -.39, -.76],
  [100, 0, 0, 0, 0, 0, 0],
];
export function applyTurn(camera: PerspectiveCamera, ms: number, hit: boolean, index: number) {
  if (index === 2) return applySpearRush(camera, ms, hit);
  const reverse = index === 1;
  const [, x, y, z, pitch, yaw, roll] = curve(reverse ? scoop : open, ms, eyePose);
  const kick = hit ? MathUtils.smoothstep(ms, 0, 13) - MathUtils.smoothstep(ms, 13, 74) : 0;
  camera.translateX(x!);
  camera.translateY(y!);
  camera.translateZ(z! + .073 * kick);
  camera.rotateX(MathUtils.degToRad(pitch! + (reverse ? -1.83 : 1.27) * kick));
  camera.rotateY(MathUtils.degToRad(yaw! + (reverse ? .81 : -1.04) * kick));
  camera.rotateZ(MathUtils.degToRad(roll! + (reverse ? .94 : -.71) * kick));
  camera.updateMatrixWorld();
}

export function drawTurn(studio: Studio, dt: number, ms: number, hit: boolean, index: number) {
  drawFromEye(studio, dt, camera => applyTurn(camera, ms, hit, index));
}

// The eye follows the turn, with a late snap against resistance only on
// contact. Sum the tails so a change of stroke clock cannot cut a roll
// short. Keys are relative to impact in ms, view units and degrees.
const slashes = [
  [
    [-220, 0, 0, 0, 0, 0, 0], [-102, .109, .055, .126, 1.5, -3.32, -2.07],
    [-48, .067, .026, .046, .82, -1.92, -1.41], [3, -.031, -.055, -.123, -1.29, 1.36, 1.56],
    [51, -.132, -.094, -.168, -2.39, 3.46, 2.73], [201, 0, 0, 0, 0, 0, 0],
  ],
  [
    [-267, 0, 0, 0, 0, 0, 0], [-120, -.127, -.097, .083, -2.46, 3.02, 2.16],
    [-52, -.065, -.056, .006, -1.72, 1.82, 1.44], [5, .051, .038, -.117, .83, -1.03, -.87],
    [55, .135, .083, -.146, 2.12, -3.42, -2.38], [203, 0, 0, 0, 0, 0, 0],
  ],
  [
    [-278, 0, 0, 0, 0, 0, 0], [-132, .168, .049, .162, 1.52, -4.26, -2.4],
    [-60, .104, .019, .053, .44, -2.63, -1.53], [1, -.044, -.033, -.18, -.67, 1.25, 1.62],
    [63, -.21, -.06, -.247, -1.07, 5.06, 3.19], [139, -.111, -.042, -.113, -.92, 3.01, 1.55],
    [266, .019, .007, .016, .18, -.31, -.14], [357, 0, 0, 0, 0, 0, 0],
  ],
] as const;
export function applyCut(camera: PerspectiveCamera, take: Take, clock: number) {
  for (let i = 0; i < take.strikes.length; i++) {
    const s = take.strikes[i]!, ms = (clock - s.at) * take.rate;
    const heavy = take.version === 6 || i === 2;
    const arc = slashes[heavy ? 2 : s.backhand ? 1 : 0];
    if (ms <= arc[0][0] || ms >= arc[arc.length - 1]![0]) continue;
    const [, x, y, z, pitch, yaw, roll] = curve(arc, ms, eyePose);
    const snap = s.hit ? MathUtils.smoothstep(ms, 0, 13) - MathUtils.smoothstep(ms, 13, heavy ? 94 : 72) : 0;
    const kick = snap * (heavy ? 1.48 : 1);
    camera.translateX(x! + (s.backhand ? -.03 : .03) * kick);
    camera.translateY(y!);
    camera.translateZ(z! + .083 * kick);
    camera.rotateX(MathUtils.degToRad(pitch! + (s.backhand ? -1.42 : heavy ? .56 : 1.25) * kick));
    camera.rotateY(MathUtils.degToRad(yaw! + (s.backhand ? 1.26 : -1.49) * kick));
    camera.rotateZ(MathUtils.degToRad(roll! + (s.backhand ? 1.01 : -.94) * kick));
  }
  camera.updateMatrixWorld();
}

export function drawCut(studio: Studio, dt: number, take: Take, ms: number) {
  drawFromEye(studio, dt, camera => applyCut(camera, take, ms));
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
