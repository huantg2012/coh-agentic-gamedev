import { optics } from './optics';
import Phaser from 'phaser';
import * as T from 'three';
import { gameState } from '../../managers/game-state';
import { keeperDirection } from './keeper-motion';
import type { LastLightState } from '../../scenes/last-light-visual';
import { type ChamberDevice, LAST_LIGHT_STATIONS, REST_YAW } from '../last-light-layout';
import { Foundry, v, seed } from './forge';
import { drownedCity } from './drowned-city';
import { keeper } from './keeper';
import { pumpingHouse } from './station';
export type { LastLightState };

const centerHeight = { core: 2.1, purifier: 1, storage: 0.93, offering: 1.31, growth: 1.45, rift: 1.36 };
const back = (a: number) => v(Math.sin(a), 0, Math.cos(a));
const right = (a: number) => v(Math.cos(a), 0, -Math.sin(a));
const damp = T.MathUtils.damp;
const angular = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
export class Haven {
  private readonly world = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(58, 1.5, 0.05, 180);
  private readonly renderer = new T.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  private readonly f = new Foundry();
  private readonly actor = keeper(this.world, this.f);
  private readonly clock = { value: 0 };
  private readonly city = drownedCity(this.world, this.f, this.clock);
  private readonly house = pumpingHouse(this.world, this.f, this.clock);
  private readonly film = optics(this.renderer);
  private readonly viewport = document.createElement('div');
  private readonly resize = new ResizeObserver(() => this.fit());
  private readonly events = new AbortController();
  private readonly keys = new Set<string>();
  private readonly reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly flame = new T.PointLight(0xff7124, 20, 8);
  private readonly lamp = new T.PointLight(0xffb152, 1.12, 2.4);
  private readonly dust: T.Points;
  private readonly ray = new T.Raycaster();
  private readonly occluders: T.Object3D[] = [];
  private readonly deviceBounds = new Map<string, T.Vector3[]>();
  private yaw = 0.38;
  private pitch = -0.134;
  private length = 1.58;
  private dragging = false;
  private active = false;
  private distance = 1.58;
  private sit = 0;
  private target: ChamberDevice | null = null;
  private screenX = 0;
  private initialized = false;
  private heading = this.yaw + Math.PI;
  private readonly movement = keeperDirection(this.actor.root);
  private previous = v(0, 0, 0);
  private disposed = false;
  equipped = false;

  constructor(private scene: Phaser.Scene) {
    const { world, renderer } = this;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.07;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    world.fog = new T.FogExp2(0x405e66, 0.031);
    world.add(new T.HemisphereLight(0xc1ebff, 0x574139, 1.32));
    const sun = new T.DirectionalLight(0xffce91, 3.7);
    sun.position.set(-6, 10, -12);
    sun.target.position.set(4, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, bottom: -14, top: 14, near: 0.1, far: 44 });
    sun.shadow.normalBias = 0.018;
    sun.shadow.bias = -0.00015;
    sun.shadow.radius = 3;
    world.add(sun, sun.target, this.flame, this.lamp);
    const rim = new T.DirectionalLight(0x81dbff, 1.78);
    rim.position.set(7, 4, -3);
    world.add(rim);
    this.flame.position.set(5.65, 1.23, 3.83);
    const add = (x: number, y: number, z: number, c: number, p: number) => {
      const l = new T.PointLight(c, p, 7);
      l.position.set(x, y, z);
      world.add(l);
    };
    add(11.24, 2, 2.53, 0xff8434, 24);
    add(1.44, 1.23, 4.98, 0x40e8ff, 8);
    add(6.24, 4, -4.14, 0xffa141, 11);
    add(-2, 1.36, -2.91, 0xff8a31, 11);
    const rnd = seed(417),
      geo = new T.BufferGeometry();
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        Array.from({ length: 3700 }, () => [(rnd() - 0.31) * 28, rnd() * 9 - 0.3, (rnd() - 0.5) * 23]).flat(),
        3,
      ),
    );
    this.dust = new T.Points(
      geo,
      new T.PointsMaterial({
        color: 0xffcf81,
        transparent: true,
        opacity: 0.68,
        size: 0.013,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    world.add(this.dust);
    this.occluders.push(this.house.floor);
    for (const [id, g] of this.house.devices) {
      g.updateWorldMatrix(true, true);
      const bounds = new T.Box3().setFromObject(g.children[0]!);
      const points: T.Vector3[] = [];
      // Use the device silhouette, not an axis-aligned world box. A rotated
      // boiler wastes most of its screen margins when bounded twice.
      if (id === 'core' || id === 'storage' || id === 'purifier') {
        g.children[0]!.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          const a = o.geometry.attributes.position;
          for (let i = 0; i < a.count; i += 16)
            points.push(new T.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld));
        });
      } else
        for (const x of [bounds.min.x, bounds.max.x])
          for (const y of [bounds.min.y, bounds.max.y])
            for (const z of [bounds.min.z, bounds.max.z]) points.push(v(x, y, z));
      this.deviceBounds.set(id, points);
      if (id === 'rift') continue;
      this.occluders.push(g.children[0]!);
    }
    // Phaser still owns input and device readouts at 960 × 640. Keep the
    // native scene below its transparent canvas to avoid a second downsample.
    const canvas = scene.game.canvas;
    this.viewport.style.cssText = 'position:fixed;overflow:hidden;pointer-events:none';
    renderer.domElement.style.cssText =
      'width:100%;height:100%;display:block;image-rendering:pixelated;transform-origin:0 0';
    renderer.domElement.dataset.world = 'haven';
    this.viewport.append(renderer.domElement);
    canvas.parentElement!.before(this.viewport);
    this.previousPosition = canvas.style.position;
    canvas.style.position = 'relative';
    this.fit();
    this.resize.observe(canvas);
    window.addEventListener('resize', this.fit, { signal: this.events.signal });
    scene.events.on(Phaser.Scenes.Events.RENDER, this.syncCamera);
    scene.game.canvas.dataset.lastLightRenderer = 'haven-shoulder';
    const options = { signal: this.events.signal };
    const inside = (e: MouseEvent) => {
      const b = scene.game.canvas.getBoundingClientRect();
      return (
        this.active &&
        e.clientX >= b.left &&
        e.clientX <= b.right &&
        e.clientY >= b.top &&
        e.clientY <= b.bottom
      );
    };
    window.addEventListener(
      'pointerdown',
      (e) => {
        this.dragging = e.button === 0 && inside(e);
      },
      options,
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.active && this.dragging && e.buttons & 1)
          this.orbit(-e.movementX * 0.005, -e.movementY * 0.004);
      },
      options,
    );
    window.addEventListener(
      'pointerup',
      () => {
        this.dragging = false;
      },
      options,
    );
    window.addEventListener(
      'wheel',
      (e) => {
        if (inside(e)) this.length = T.MathUtils.clamp(this.length + 0.002 * e.deltaY, 1.12, 3.3);
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code.startsWith('Arrow')) this.keys.add(e.code);
      },
      options,
    );
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), options);
    window.addEventListener(
      'blur',
      () => {
        this.keys.clear();
        this.dragging = false;
      },
      options,
    );
  }
  private readonly fit = () => {
    const { left, top, width, height } = this.scene.game.canvas.getBoundingClientRect();
    Object.assign(this.viewport.style, {
      left: left + 'px',
      top: top + 'px',
      width: width + 'px',
      height: height + 'px',
    });
  };
  private readonly origin = new Phaser.Math.Vector2();
  private readonly previousPosition: string;
  private readonly syncCamera = () => {
    const camera = this.scene.cameras.main;
    camera.getWorldPoint(0, 0, this.origin);
    const x = -this.origin.x * camera.zoom;
    const y = -this.origin.y * camera.zoom;
    this.renderer.domElement.style.transform = `translate(${(100 * x) / camera.width}%,${(100 * y) / camera.height}%) scale(${camera.zoom})`;
  };
  private orbit(x: number, y: number) {
    this.yaw += x;
    this.pitch = T.MathUtils.clamp(this.pitch + y, -0.83, 0.55);
  }
  controls(ms: number, enabled: boolean) {
    this.active = enabled;
    const held = (k: string) => Number(this.keys.has('Arrow' + k));
    const step = Math.min(100, ms) * 0.0017;
    if (enabled) this.orbit((held('Left') - held('Right')) * step, (held('Up') - held('Down')) * step * 0.68);
    else this.dragging = false;
    return this.yaw;
  }
  focus(key: ChamberDevice | null, screenX = 320) {
    this.target = key;
    this.screenX = screenX;
  }
  private aim(dt: number) {
    const { camera, actor, target } = this;
    const p = actor.root.position;
    const heading = angular(this.yaw, REST_YAW + Math.PI + 0.82, this.sit);
    const pitch = this.pitch * (1 - this.sit) - 0.23 * this.sit;
    const from = p.clone();
    from.y += 1.51 - 0.39 * this.sit;
    let eye = from.clone(),
      rotation = new T.Quaternion();
    if (target && target !== 'rift') {
      const station = LAST_LIGHT_STATIONS.find((s) => s.key === target)!;
      const aim = this.house.devices.get(target)!.position.clone();
      aim.y += centerHeight[target];
      const a =
        target === 'storage' ? -1.21 : Math.atan2(station.approach[0]! - aim.x, station.approach[2]! - aim.z);
      const dist = target === 'core' ? 8.2 : target === 'storage' ? 4.1 : 4.12;
      eye = aim.clone().addScaledVector(back(a), dist);
      eye.y += 0.66;
      const side = ((480 - this.screenX) / 320) * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      eye.addScaledVector(right(a), side);
      rotation.setFromEuler(new T.Euler(-Math.atan(0.66 / dist), a, 0, 'YXZ'));
    } else if (target === 'rift') {
      const a = 0.72;
      eye = p.clone().addScaledVector(back(a), 2.13).addScaledVector(right(a), 1.095);
      eye.y += 1.48;
      rotation.setFromEuler(new T.Euler(-0.202, a, 0, 'YXZ'));
    } else {
      this.distance = damp(this.distance, this.length, 10, dt);
      const reach = this.distance + this.sit * 0.94;
      const offset = back(heading)
        .multiplyScalar(reach * Math.cos(pitch))
        .addScaledVector(right(heading), 0.34 * reach);
      offset.y = -reach * Math.sin(pitch) + 0.065;
      const length = offset.length();
      this.ray.set(from, offset.normalize());
      this.ray.far = length + 0.13;
      const hit = this.ray.intersectObjects(this.occluders, true)[0];
      const actual = hit ? Math.max(0.16, hit.distance - 0.14) : length;
      eye.addScaledVector(offset, actual);
      rotation.setFromEuler(new T.Euler(pitch, heading, 0, 'YXZ'));
    }
    const k = this.initialized ? 1 - Math.exp(-dt * (target ? 17 : 25)) : 1;
    camera.position.lerp(eye, k);
    camera.quaternion.slerp(rotation, k);
    camera.updateMatrixWorld();
    actor.root.visible = (!target || target === 'rift') && camera.position.distanceTo(from) > 0.57;
    this.initialized = true;
  }
  update(_time: number, ms: number, state: LastLightState) {
    const dt = T.MathUtils.clamp(ms, 0, 100) / 1000;
    if (!this.reduce.matches) this.clock.value += dt;
    const t = this.clock.value;
    this.city();
    this.house.update(state, dt);
    this.flame.intensity = 19 + 2.6 * Math.sin(t * 9) + 1.8 * Math.cos(t * 16);
    this.dust.position.set(Math.sin(t * 0.37), 0.41 * Math.sin(t * 0.76), Math.cos(t * 0.3));
    const p = this.actor.root.position,
      dest = state.worldPlayer;
    const travel =
      this.initialized && state.walking && !state.resting
        ? Math.hypot(dest.x - this.previous.x, dest.z - this.previous.z)
        : 0;
    this.previous.copy(dest);
    this.sit = damp(this.sit, Number(state.resting), 8, dt);
    if (!this.initialized || (!state.resting && this.sit < 0.025)) p.copy(dest);
    else p.lerp(this.previous, 1 - Math.exp(-dt * 10));
    if (state.walking || state.resting) this.heading = state.facingYaw;
    this.actor.root.rotation.y = angular(
      this.actor.root.rotation.y,
      this.target === 'rift' ? 0.87 : this.heading,
      this.initialized ? 1 - Math.exp(-dt * 15) : 1,
    );
    this.movement?.restore();
    this.actor.pose(t, dt, travel, this.sit);
    this.movement?.update(t, dt, travel, this.sit);
    this.house.devices.get('rift')!.visible = this.target !== 'rift';
    this.actor.tool.visible = this.equipped;
    this.actor.infection.visible = gameState.getAssimilation() > 0;
    this.actor.infection.scale.x = Math.min(1, 0.3 + gameState.getAssimilation() / 85);
    this.lamp.position.copy(this.actor.lantern.localToWorld(v(0, -0.21, 0)));
    this.aim(dt);
    this.film.render(this.world, this.camera);
  }
  private project(p: T.Vector3) {
    p.project(this.camera);
    return { x: (1 + p.x) * 480, y: (1 - p.y) * 320, z: p.z };
  }
  anchor() {
    if (!this.target) return null;
    const p = this.house.devices.get(this.target)!.position.clone();
    p.y += centerHeight[this.target];
    return this.project(p);
  }
  bounds(id: string) {
    const b = this.deviceBounds.get(id);
    if (!b) return;
    const probe = new T.Vector3();
    const rect = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const point of b) {
      const p = this.project(probe.copy(point));
      if (p.z > 1 || p.z < -1) continue;
      rect.left = Math.min(rect.left, p.x);
      rect.right = Math.max(rect.right, p.x);
      rect.top = Math.min(rect.top, p.y);
      rect.bottom = Math.max(rect.bottom, p.y);
    }
    return isFinite(rect.left) ? rect : { left: -200, right: -190, top: -200, bottom: -190 };
  }
  getActorBounds(out: Phaser.Geom.Rectangle) {
    if (!this.actor.root.visible) return out.setTo(-30, -30, 0, 0);
    const feet = this.actor.root.position;
    const a = this.project(feet.clone().add(v(0, 1.81 - this.sit * 0.4, 0))),
      b = this.project(feet.clone());
    const w = Math.abs(b.y - a.y) * 0.4;
    return out.setTo(a.x - w * 0.5, a.y, w, Math.abs(b.y - a.y));
  }
  getLampPosition(out: { x: number; y: number }) {
    const p = this.project(this.lamp.position.clone());
    out.x = p.x;
    out.y = p.y;
    return out;
  }
  pulse(_kind: string, target = 'player') {
    this.house.pulse(target, this.actor.root.position);
  }
  getPortrait() {
    const c = this.camera.clone();
    const face = this.actor.root.localToWorld(v(0, 1.52, 0));
    c.position.copy(this.actor.root.localToWorld(v(0.26, 1.61, 0.85)));
    c.lookAt(face);
    try {
      this.film.render(this.world, c);
      return this.renderer.domElement.toDataURL('image/jpeg', 0.9);
    } finally {
      this.film.render(this.world, this.camera);
    }
  }
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.events.abort();
    this.scene.events.off(Phaser.Scenes.Events.RENDER, this.syncCamera);
    this.resize.disconnect();
    this.viewport.remove();
    this.scene.game.canvas.style.position = this.previousPosition;
    delete this.scene.game.canvas.dataset.lastLightRenderer;
    this.world.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose();
        o.material.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      }
      if (o instanceof T.DirectionalLight) o.shadow.dispose();
    });
    this.film.dispose();
    this.f.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
