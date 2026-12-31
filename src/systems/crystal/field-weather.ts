import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherAt, weatherShelter } from '@/generation/world-study/rift-weather';
import type { MasterAudioPort } from '../r100-world/audio';
import { weatherAudio } from './weather-audio';
import { bindStructureWeather } from './rift-structures';
import { precipitation } from './precipitation';

/** Authored world light is the reference for every frame. A stationary camera
 * must never compound attenuation. Motion preferences affect streaks only. */
export function fieldWeather(
  scene: T.Scene,
  surface: RiftSurface,
  audio?: MasterAudioPort,
  structures?: readonly T.Mesh[],
) {
  const weather = surface.weather;
  if (!weather) return;
  const finish = structures && weather.cycle ? bindStructureWeather(structures) : undefined;
  const sound = audio && weatherAudio(weather, audio);
  const lights = scene.children
    .filter(
      (n): n is T.DirectionalLight | T.HemisphereLight =>
        n instanceof T.DirectionalLight || n instanceof T.HemisphereLight,
    )
    .map((light) => ({ light, base: light.intensity }));
  const particles = precipitation(scene);
  const tint = new T.Color(weather.sky === 'rain' ? 0x4c7792 : weather.sky === 'ash' ? 0x91513c : 0x669995);
  return {
    update(eye: T.Vector3, elapsedMs: number, mist: T.FogExp2, reduced: boolean, layer = 0) {
      const front = weatherAt(weather, elapsedMs);
      finish?.(front);
      sound?.update(elapsedMs, front.intensity, !!weatherShelter(surface, eye.x, eye.z, layer));
      for (const { light, base } of lights) light.intensity = base * (0.22 + front.light * 0.012);
      // CrystalRuntime first rebuilds the physical visibility fog and colour.
      mist.density *= 0.62 + front.fog * 0.019;
      mist.color.lerp(tint, front.intensity * 0.0016);
      particles.update(front, eye, elapsedMs / 1000, surface, 535, reduced);
    },
    stopSound() {
      sound?.dispose();
    },
    dispose() {
      sound?.dispose();
      for (const { light, base } of lights) light.intensity = base;
      finish?.();
      particles.dispose();
    },
  };
}
