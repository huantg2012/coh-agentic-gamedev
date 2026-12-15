import { saltWind } from './tide-weather';
import { hearth } from './tide-hearth';
import * as T from 'three';
import type { LastLightState } from '../../scenes/last-light-visual';
import type { Foundry } from './forge';
import { masonry } from './tide-masonry';
import { gallery } from './tide-gallery';
import { tideGate } from './tide-gate';
import { tideDevices } from './tide-devices';

export function pumpingHouse(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const deck = masonry(scene, f, clock);
  const east = gallery(scene, f, clock);
  const gate = tideGate(scene, f, clock);
  const equipment = tideDevices(scene, f, clock);
  const camp = hearth(scene, f, clock);
  const weather = new T.Group();
  weather.name = 'salt-wind';
  saltWind(weather, f, clock);
  scene.add(weather);
  const devices = new Map([...equipment.devices, ...camp.devices]);
  return {
    floor: deck.floor,
    occluders: [...deck.occluders, ...east.occluders],
    devices,
    pulse: equipment.pulse,
    update(state: LastLightState, dt: number) {
      east.update();
      camp.update();
      gate();
      equipment.update(state, dt);
    },
  };
}

/** Shared by the live level and the rotating full-scene review. */
export function tideLighting(world: T.Scene, renderer: T.WebGLRenderer) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  world.fog = new T.FogExp2(0x4a4e55, 0.023);
  world.add(new T.HemisphereLight(0xc8cdd4, 0x5a5f66, 1.33));
  const sun = new T.DirectionalLight(0xc8cdd4, 2.42);
  sun.position.set(-7, 8.8, -15);
  sun.target.position.set(4, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, bottom: -14, top: 14, near: 0.1, far: 44 });
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 3;
  const rim = new T.DirectionalLight(0x8a8f96, 2.07);
  rim.position.set(7, 4, 5);
  world.add(sun, sun.target, rim);
  const add = (x: number, y: number, z: number, c: number, p: number, r = 7) => {
    const l = new T.PointLight(c, p, r);
    l.position.set(x, y, z);
    world.add(l);
    return l;
  };
  // The last live circuits. The unpowered gallery and gate catch stray light only.
  add(11.7, 2.74, 2.9, 0x7fffee, 13, 5.6);
  add(1.6, 0.48, 5.16, 0x2ae6c8, 3.0, 3.4);
  add(5.65, 4.34, -5.8, 0x7fffee, 2.6, 3.7);
  add(-1.7, 1.5, 2.3, 0xe0a848, 2.6, 3.8);
  add(-2.72, 1.4, -3.36, 0xe0a848, 2.1, 3.6);
  add(10.51, 4.39, -4.59, 0xe0a848, 5.7, 4.9);
  add(4.92, 1.17, -1.1, 0xe0a848, 4.3, 4.1);
  return add(5.8, 1.06, 3.95, 0xff7320, 6, 6);
}

export function firelight(t: number) {
  return 6.2 + 0.89 * Math.sin(t * 8.7) + 0.56 * Math.cos(t * 15.6) + 0.51 * Math.sin(t * 2.3);
}
