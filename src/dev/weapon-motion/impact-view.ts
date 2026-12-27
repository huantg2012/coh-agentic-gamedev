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

// Eye translation in near-scene units, angles in degrees. Lead with the
// shoulder but keep the gaze behind the hand until the shaft brakes.
// Tracking the rising point here would erase its on-screen follow-through.
const open = [
  [-302, 0, 0, 0, 0, 0, 0],
  [-172, .068, .046, .088, 1.1, -2.75, -1.76],
  [-102, .119, .073, .148, 1.39, -4.31, -2.28],
  [-46, .066, .037, .04, .39, -2.36, -1.14],
  [0, .015, -.012, -.143, -.38, -.58, .76],
  [48, .021, -.036, -.327, -.04, -1.17, 1.48],
  [92, .038, -.019, -.398, .62, -2.04, 1.16],
  [123, .002, -.042, -.373, .31, -1.32, .95],
  [181, -.024, -.028, -.048, -.36, .37, .22],
  [206, 0, 0, 0, 0, 0, 0],
];
const scoop = [
  [-372, 0, 0, 0, 0, 0, 0],
  [-244, -.051, -.043, .058, -.94, 1.13, 1.34],
  [-138, -.124, -.112, .104, -1.44, 2.83, 2.74],
  [-62, -.129, -.18, .069, -4.88, 3.24, 2.22],
  [-22, -.068, -.182, -.059, -4.69, 2.15, .61],
  [14, -.025, -.149, -.218, -3.89, 1.71, -.83],
  [62, -.031, -.164, -.38, -4.04, 1.78, -1.65],
  [98, -.042, -.19, -.457, -4.87, 2.21, -1.94],
  [126, -.019, -.15, -.436, -3.86, 1.71, -1.53],
  [188, .009, .006, -.054, .04, -.18, -.2],
  [210, 0, 0, 0, 0, 0, 0],
];
export function applyTurn(camera: PerspectiveCamera, ms: number, hit: boolean, index: number) {
  if (index === 2) return applySpearRush(camera, ms, hit);
  const reverse = index === 1;
  const [, x, y, z, pitch, yaw, roll] = curve(reverse ? scoop : open, ms, eyePose);
  const kick = hit ? MathUtils.smoothstep(ms, 0, 16) - MathUtils.smoothstep(ms, 16, 87) : 0;
  camera.translateX(x!);
  camera.translateY(y!);
  camera.translateZ(z! + .073 * kick);
  camera.rotateX(MathUtils.degToRad(pitch! + (reverse ? -2.19 : 1.87) * kick));
  camera.rotateY(MathUtils.degToRad(yaw! + (reverse ? .96 : -1.22) * kick));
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
    [-365, 0, 0, 0, 0, 0, 0], [-250, .095, .027, .107, 1.96, -3.18, -1.9],
    [-142, .183, .136, .334, 7.65, -5.36, -3.81], [-86, .148, .151, .25, 7.63, -4.22, -3.11],
    [-30, .047, .046, .023, 2.95, -1.83, -1.13], [3, -.044, -.071, -.176, -.83, .62, 1.34],
    [77, -.178, -.321, -.311, -5.99, 4.2, 3.32], [122, -.209, -.413, -.263, -7.87, 4.68, 3.04],
    [232, -.063, -.12, -.069, -1.63, 1.23, .82], [315, .015, .019, .012, .29, -.22, -.15],
    [410, 0, 0, 0, 0, 0, 0],
  ],
] as const;
export function applySlash(camera: PerspectiveCamera, ms: number, hit: boolean, backhand: boolean, heavy: boolean) {
  const arc = slashes[heavy ? 2 : backhand ? 1 : 0];
  if (ms <= arc[0][0] || ms >= arc[arc.length - 1]![0]) return;
  const [, x, y, z, pitch, yaw, roll] = curve(arc, ms, eyePose);
  const snap = hit ? MathUtils.smoothstep(ms, 0, 13) - MathUtils.smoothstep(ms, 13, heavy ? 94 : 72) : 0;
  const kick = snap * (heavy ? 1.48 : 1);
  camera.translateX(x! + (backhand ? -.03 : .03) * kick);
  camera.translateY(y!);
  camera.translateZ(z! + .083 * kick);
  camera.rotateX(MathUtils.degToRad(pitch! + (backhand ? -1.42 : heavy ? 1.81 : 1.25) * kick));
  camera.rotateY(MathUtils.degToRad(yaw! + (backhand ? 1.26 : heavy ? -.83 : -1.49) * kick));
  camera.rotateZ(MathUtils.degToRad(roll! + (backhand ? 1.01 : -.94) * kick));
}

export function applyCut(camera: PerspectiveCamera, take: Take, clock: number) {
  for (let i = 0; i < take.strikes.length; i++) {
    const s = take.strikes[i]!, ms = (clock - s.at) * take.rate;
    const heavy = take.version === 6 || i === 2;
    applySlash(camera, ms, s.hit, s.backhand, heavy);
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
