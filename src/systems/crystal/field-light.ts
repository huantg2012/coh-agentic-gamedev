import { PointLight, type Color, type DirectionalLight, type FogExp2, type HemisphereLight } from 'three';
import type { FirstPersonWorld } from '@/generation/world-study/first-person';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import type { RiftWeather } from '@/generation/world-study/rift-weather';

/** World light radiated by the lantern. The first-person hands have a
 * separate near camera and their own local fill light. */
export const createKeeperLamp = () => new PointLight(0xffc581, 410, 144, 1.46);

export function setKeeperLamp(
  lamp: PointLight, x: number, z: number, elevation: number, yaw: number,
  pressure: number, seconds: number, pulse: number,
) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  lamp.position.set(x + 8 * sin + cos * 6, elevation + 21, z - 8 * cos + sin * 6);
  lamp.intensity = (405 + 20 * Math.sin(seconds * 8) + 40 * pulse) * (1 - 0.007 * pressure);
}

// Sun and hemisphere before weather.
const basinFill = [0xbde6e5, 0x956874, 1.14] as const;
const kilnFill = [0xadc3e3, 0x83514a, 1.12] as const;
const lamps = {
  'crystal-fibre': {
    low:    { sun: 0xffe8b9, power: 2.77, fill: [0xb3cbcc, 0x937044, 1.26] },
    medium: { sun: 0x8ce6d7, power: 2.17, fill: [0x99b6cc, 0x815855, 0.91] },
    severe: { sun: 0xc0abff, power: 2.17, fill: [0xb1a1e2, 0x804d87, 0.91] },
  },
  'cinder-ridge': {
    low:    { sun: 0xd4ddec, power: 2.5,  fill: kilnFill },
    medium: { sun: 0xffb475, power: 2.5,  fill: kilnFill },
    severe: { sun: 0xff7742, power: 2.12, fill: [0x908398, 0xa43924, 0.96] },
  },
  'ruptured-film': {
    low:    { sun: 0xfff6da, power: 3.03, fill: basinFill },
    medium: { sun: 0xa3e9ed, power: 2.56, fill: basinFill },
    severe: { sun: 0x74b7ff, power: 2.17, fill: [0x9fc0f4, 0xb92d56, 0.97] },
  },
} as const;

export function setFieldLights(
  sun: DirectionalLight, ambient: HemisphereLight, world: FirstPersonWorld, grade: PollutionGrade, gain = 1,
) {
  const { sun: colour, power, fill } = lamps[world][grade];
  sun.color.set(colour);
  sun.intensity = power * gain;
  ambient.color.set(fill[0]);
  ambient.groundColor.set(fill[1]);
  ambient.intensity = fill[2] * gain;
}

export const weatherLight = (light: number) => 0.22 + light * 0.012;
export const weatherTint = (sky: RiftWeather['sky']) =>
  sky === 'rain' ? 0x4c7792 : sky === 'ash' ? 0x91513c : 0x669995;

/** Always apply this once to freshly restored base fog. */
export function applyWeatherFog(fog: FogExp2, front: Pick<RiftWeather, 'fog' | 'intensity'>, tint: Color) {
  fog.density *= 0.62 + front.fog * 0.019;
  fog.color.lerp(tint, front.intensity * 0.0016);
}
