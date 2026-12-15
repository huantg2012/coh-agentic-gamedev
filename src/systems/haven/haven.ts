import { optics } from './optics';
import { useLocalLights } from '../render/local-lights';
import Phaser from 'phaser';
import * as T from 'three';
import { gameState } from '../../managers/game-state';
import type { LastLightState } from '../../scenes/last-light-visual';
import { type ChamberDevice, LAST_LIGHT_ARRIVAL_YAW, LAST_LIGHT_STATIONS } from '../last-light-layout';
import { Foundry, v } from './forge';
import { drownedCity } from './drowned-city';
import { havenKeeper } from './keeper-model';
import type { KeeperGait } from './keeper-pace';
import { ShoulderCamera, shoulderDistance, shoulderFov } from './shoulder-camera';
import { firelight, pumpingHouse, tideLighting } from './station';
export type { LastLightState };

const centerHeight = { core: 2.2, purifier: 1.62, storage: 0.99, offering: 1.25, growth: 1.48, rift: 0.52 };
const back = (a: number) => v(Math.sin(a), 0, Math.cos(a));
const right = (a: number) => v(Math.cos(a), 0, -Math.sin(a));
const angular = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
export class Haven {
  private readonly world = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(shoulderFov, 1.5, 0.05, 180);
  private readonly renderer = new T.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  private readonly f = new Foundry();
  private readonly actor = havenKeeper(this.world, this.f);
  private readonly clock = { value: 0 };
  private readonly city = drownedCity(this.world, this.f, this.clock);
  private readonly house = pumpingHouse(this.world, this.f, this.clock);
  private readonly film = optics(this.renderer);
  private readonly viewport = document.createElement('div');
  private readonly resize = new ResizeObserver(() => this.fit());
  private readonly events = new AbortController();
  private readonly keys = new Set<string>();
  private readonly reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly flame: T.PointLight;
  private readonly lamp = new T.PointLight(0xffb152, 1.12, 2.4);
  private readonly shoulder: ShoulderCamera;
  private readonly motion = new T.Vector3();
  private readonly deviceBounds = new Map<string, T.Vector3[]>();
  private readonly projectedBounds = new Map<string, { left: number; right: number; top: number; bottom: number }>();
  private readonly boundsView = new T.Matrix4();
  private readonly boundsProjection = new T.Matrix4();
  private readonly boundsProbe = new T.Vector3();
  private yaw = LAST_LIGHT_ARRIVAL_YAW;
  private pitch = 0.042;
  private length = shoulderDistance;
  private dragging = false;
  private active = false;
  private transition?: {
    eye: T.Vector3;
    rotation: T.Quaternion;
    fov: number;
    age: number;
    duration: number;
  };
  private readonly standing = new T.Vector3();
  private readonly bench = new T.Vector3();
  private seatProgress = 0;
  private sit = 0;
  private target: ChamberDevice | null = null;
  private screenX = 0;
  private initialized = false;
  private previous = v(0, 0, 0);
  private disposed = false;
  equipped = false;

  constructor(private scene: Phaser.Scene) {
    const { world, renderer } = this;
    this.flame = tideLighting(world, renderer);
    world.add(this.lamp);
    useLocalLights(world);
    const occluders: T.Object3D[] = [...this.house.occluders];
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
      occluders.push(g.children[0]!);
    }
    this.shoulder = new ShoulderCamera(occluders);
    // Phaser still owns input and device readouts at 960 × 640. Keep the
    // native scene below its transparent canvas to avoid a second downsample.
    const canvas = scene.game.canvas;
    this.viewport.style.cssText = 'position:fixed;overflow:hidden;pointer-events:none';
    renderer.domElement.style.cssText =
      'width:100%;height:100%;display:block;image-rendering:pixelated;transform-origin:0 0';
    renderer.domElement.dataset.world = 'haven';
    renderer.domElement.dataset.keeper = this.actor.version;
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
  focus(key: ChamberDevice | null, screenX = 320, immediate = false) {
    if (key !== this.target) {
      if (key) this.shoulder.park();
      // Capture the visible shot, including a partly completed transition.
      // Return exactly when the scene releases its 180 ms input gate.
      this.transition = immediate || !this.initialized ? undefined : {
        eye: this.camera.position.clone(),
        rotation: this.camera.quaternion.clone(),
        fov: this.camera.fov,
        age: 0,
        duration: key ? 0.25 : 0.18,
      };
    }
    this.target = key;
    this.screenX = screenX;
  }
  private aim(dt: number, gait: KeeperGait) {
    const { camera, actor, target } = this;
    const p = actor.root.position;
    let eye: T.Vector3;
    let rotation: T.Quaternion;
    let fov = shoulderFov;
    if (target && target !== 'rift') {
      const station = LAST_LIGHT_STATIONS.find((s) => s.key === target)!;
      const aim = this.house.devices.get(target)!.position.clone();
      aim.y += centerHeight[target];
      const a = Math.atan2(station.approach[0]! - aim.x, station.approach[2]! - aim.z);
      const dist =
        target === 'core'
          ? 8.2
          : target === 'storage'
            ? 5.45
            : target === 'purifier'
              ? 6.45
              : target === 'growth'
                ? 5.55
                : 4.12;
      eye = aim.clone().addScaledVector(back(a), dist);
      eye.y += 0.66;
      const side = ((480 - this.screenX) / 320) * Math.tan(T.MathUtils.degToRad(fov * 0.5)) * dist;
      eye.addScaledVector(right(a), side);
      rotation = new T.Quaternion().setFromEuler(new T.Euler(-Math.atan(0.66 / dist), a, 0, 'YXZ'));
    } else if (target === 'rift') {
      const a = 0.72;
      eye = p.clone().addScaledVector(back(a), 2.13).addScaledVector(right(a), 1.095);
      eye.y += 1.48;
      rotation = new T.Quaternion().setFromEuler(new T.Euler(-0.202, a, 0, 'YXZ'));
    } else {
      this.shoulder.update(dt, {
        position: p,
        motion: this.motion,
        gait,
        yaw: this.yaw,
        pitch: this.pitch,
        zoom: this.length,
        seated: this.sit,
        reduced: this.reduce.matches,
      });
      eye = this.shoulder.eye;
      rotation = this.shoulder.rotation;
      fov = this.shoulder.fov;
    }
    const shot = this.transition;
    if (shot) {
      shot.age += dt;
      const k = T.MathUtils.smoothstep(shot.age, 0, shot.duration);
      camera.position.lerpVectors(shot.eye, eye, k);
      camera.quaternion.slerpQuaternions(shot.rotation, rotation, k);
      fov = T.MathUtils.lerp(shot.fov, fov, k);
      if (k === 1) this.transition = undefined;
    } else {
      camera.position.copy(eye);
      camera.quaternion.copy(rotation);
    }
    if (Math.abs(camera.fov - fov) > 0.0001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    actor.root.visible = target ? target === 'rift' : this.shoulder.visible;
    if (shot && actor.root.visible && Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 0.54)
      actor.root.visible = false;
    this.initialized = true;
  }
  update(_time: number, ms: number, state: LastLightState) {
    const dt = T.MathUtils.clamp(ms, 0, 100) / 1000;
    if (!this.reduce.matches) this.clock.value += dt;
    const t = this.clock.value;
    this.city();
    this.house.update(state, dt);
    this.flame.intensity = firelight(t);
    const p = this.actor.root.position,
      dest = state.worldPlayer;
    if (this.initialized && state.walking && !state.resting) this.motion.copy(dest).sub(this.previous);
    else this.motion.set(0, 0, 0);
    const travel = Math.hypot(this.motion.x, this.motion.z);
    this.previous.copy(dest);
    // The bench marker can be metres from the player's legal standing spot.
    // Ease the visual root and orbit along the same curve, never feed the
    // transfer into the walking distance or move the physical player.
    (state.resting ? this.bench : this.standing).copy(dest);
    this.seatProgress = this.initialized
      ? T.MathUtils.clamp(this.seatProgress + (state.resting ? dt / 0.5 : -dt / 0.35), 0, 1)
      : Number(state.resting);
    this.sit = T.MathUtils.smoothstep(this.seatProgress, 0, 1);
    p.lerpVectors(this.standing, this.bench, this.sit);
    const yaw = this.actor.root.rotation.y;
    const targetYaw = this.target === 'rift' ? 0.87 : state.facingYaw;
    const turn = angular(yaw, targetYaw, 1) - yaw;
    this.actor.root.rotation.y = this.initialized
      ? yaw + T.MathUtils.clamp(turn * (1 - Math.exp(-dt * 14)), -6 * dt, 6 * dt)
      : targetYaw;
    const gait = this.actor.pose(t, dt, travel, this.sit);
    this.house.devices.get('rift')!.visible = this.target !== 'rift';
    this.actor.tool.visible = this.equipped;
    this.actor.setAssimilation(gameState.getAssimilation());
    this.actor.wick.getWorldPosition(this.lamp.position);
    this.aim(dt, gait);
    this.film.render(this.world, this.camera);
    return gait.landed;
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
    // All three integrity labels reserve the other stations' silhouettes.
    // Their world-space samples are immutable, including during a focus cut.
    const { matrixWorldInverse, projectionMatrix } = this.camera;
    if (!this.boundsView.equals(matrixWorldInverse) || !this.boundsProjection.equals(projectionMatrix)) {
      this.projectedBounds.clear();
      this.boundsView.copy(matrixWorldInverse);
      this.boundsProjection.copy(projectionMatrix);
    }
    const cached = this.projectedBounds.get(id);
    if (cached) return cached;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const point of b) {
      const p = this.boundsProbe.copy(point).project(this.camera);
      if (p.z > 1 || p.z < -1) continue;
      const x = (1 + p.x) * 480, y = (1 - p.y) * 320;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const rect = isFinite(left) ? { left, right, top, bottom } : { left: -200, right: -190, top: -200, bottom: -190 };
    this.projectedBounds.set(id, rect);
    return rect;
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
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.events.abort();
    this.actor.dispose();
    this.scene.events.off(Phaser.Scenes.Events.RENDER, this.syncCamera);
    this.resize.disconnect();
    this.viewport.remove();
    this.scene.game.canvas.style.position = this.previousPosition;
    delete this.scene.game.canvas.dataset.lastLightRenderer;
    this.world.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.LineSegments) {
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
