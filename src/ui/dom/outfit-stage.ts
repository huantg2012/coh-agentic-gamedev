import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { keeperMotionSource, prepareKeeper } from '@/systems/haven/keeper-model';
import { poseAt, weaponScale } from '@/systems/arsenal/choreography';
import { outfitBaseId } from '@/systems/outfit/catalog';
import { poseKeeper } from '@/systems/arsenal/display';
import { deployment } from '@/systems/arsenal/motion';
import type { AttackPlan } from '@/systems/arsenal/projection';
import { type WornModels } from '@/systems/outfit/dressing';
import { releaseUnusedOutfitResources } from '@/systems/outfit/assets';
import { canopyReflection } from '@/systems/crystal/hand-lamp';

const closeHeight: Record<string, number> = {
  mask: 1.56, head: 1.61, weapon: 1.12, coat: 1.24, leg: 0.52, waist: 1, foot: 0.2,
};
const closeDistance: Record<string, number> = {
  head: 1.61, mask: 1.5, weapon: 3.48, foot: 1.88, leg: 2.54, hand: 1.75, lantern: 1.86,
};

/** An independent idle pose of the production actor. Only the skeleton and
 * dressing are local to the fitting room. The original scene keeps its pose. */
export class OutfitStage {
  private readonly world = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(27, 350 / 520, 0.05, 10);
  private readonly anchor = new T.Vector3();
  private readonly turntable = new T.Group();
  private readonly lamp = new T.PointLight(0xffa538, 0.31, 1.06, 1.9);
  private readonly glow: T.Sprite;
  private readonly renderer: T.WebGLRenderer;
  private readonly controls = new AbortController();
  private actor?: T.Object3D;
  private flame?: T.Object3D;
  private lantern?: T.Object3D;
  private wrist?: T.Object3D;
  private studio?: ReturnType<typeof poseKeeper>;
  private plan?: AttackPlan;
  private demo?: number;
  private playhead?: number;
  private look?: WornModels;
  private target = -0.255;
  private close = false;
  private height = 0.879;
  private z = 4.29;
  private last = 0;
  private seconds = 0;
  private request = 0;
  private disposed = false;
  private paused = false;
  private focus = 'mask';
  private readonly motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(
    private host: HTMLElement,
    private locate?: (x: number, y: number) => void,
  ) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    }));
    renderer.setSize(840, 1248, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.setAttribute('aria-label', '守灯人试装，拖动可转身');
    this.host.append(renderer.domElement);
    this.world.environment = canopyReflection();
    this.world.environmentIntensity = 0.59;
    const key = new T.DirectionalLight(0xffdfa8, 2.34);
    key.position.set(-2.4, 3, 3.2);
    const rim = new T.DirectionalLight(0x9adde9, 4.1);
    rim.position.set(0.93, 1.37, -1.5);
    const edge = new T.DirectionalLight(0xffb457, 1.29);
    edge.position.set(-1.9, 0.77, -2.1);
    this.turntable.rotation.y = this.target;
    const disk = document.createElement('canvas');
    disk.width = disk.height = 128;
    const ctx = disk.getContext('2d')!;
    const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, '#fff2ba');
    light.addColorStop(0.23, '#ffae384f');
    light.addColorStop(0.57, '#e7932e16');
    light.addColorStop(1, '#ab702000');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 128, 128);
    const map = new T.CanvasTexture(disk);
    map.colorSpace = T.SRGBColorSpace;
    this.glow = new T.Sprite(
      new T.SpriteMaterial({
        map,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.glow.scale.set(0.57, 0.57, 1);
    this.world.add(
      this.turntable,
      key,
      rim,
      edge,
      this.lamp,
      this.glow,
      new T.HemisphereLight(0xd1e9ff, 0xad907b, 1.32),
    );
    const el = renderer.domElement,
      signal = this.controls.signal;
    this.motion.addEventListener('change', this.invalidate, { signal });
    document.addEventListener('visibilitychange', this.invalidate, { signal });
    el.addEventListener('webglcontextrestored', this.invalidate, { signal });
    let drag: { x: number; angle: number } | undefined;
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return;
        el.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, angle: this.turntable.rotation.y };
      },
      { signal },
    );
    el.addEventListener(
      'pointermove',
      (e) => {
        if (!drag || !el.hasPointerCapture(e.pointerId)) return;
        this.target =
          drag.angle + ((e.clientX - drag.x) * 7.5) / Math.max(1, el.getBoundingClientRect().width);
        this.turntable.rotation.y = this.target;
        this.invalidate();
      },
      { signal },
    );
    el.addEventListener(
      'lostpointercapture',
      () => {
        drag = undefined;
      },
      { signal },
    );
    void this.load().catch((error) => {
      if (!this.disposed) this.host.dataset.unavailable = 'true';
      console.warn('行装试穿预览未能载入', error);
    });
  }

  private async load() {
    await prepareKeeper();
    if (this.disposed) return;
    const source = keeperMotionSource();
    if (!source) throw Error('角色不可用');
    const actor = (this.actor = clone(source.scene));
    actor.traverse((o) => {
      if (o instanceof T.Mesh) o.frustumCulled = false;
    });
    this.flame = actor.getObjectByName('Wick');
    this.lantern = actor.getObjectByName('Lantern');
    this.wrist = actor.getObjectByName('handR');
    this.turntable.add(actor);
    this.studio = poseKeeper(actor, source.animations, true);
    if (this.look) this.set(this.look, this.plan);
    this.invalidate();
  }
  /** Reduced motion only needs a frame after input or a model has arrived. */
  private invalidate = () => {
    if (this.request || !this.actor || this.disposed || document.hidden || this.paused) return;
    this.request = requestAnimationFrame(this.render);
  };
  private render = (now: number) => {
    this.request = 0;
    if (this.disposed || document.hidden || this.paused || !this.host.isConnected) {
      this.last = 0;
      return;
    }
    const steady = this.motion.matches && this.demo === undefined;
    if (!steady) this.invalidate();
    const age = now - this.last;
    if (!steady && age < 31) return;
    const dt = Math.min(0.07, age / 1000);
    this.last = now;
    const a = this.plan,
      elapsed = this.demo !== undefined ? Math.max(0, now - this.demo) : 0;
    const time = a ? Math.min(a.interval * 2, this.playhead ?? elapsed * 0.7) : 0;
    const seq = a && time >= a.interval ? 2 : 1;
    // Having an attack available does not mean one is in progress. Feeding
    // frame zero here every tick used to freeze both arms and the idle mixer.
    const showing = this.demo !== undefined || this.playhead !== undefined;
    const p = a && showing
      ? poseAt(a, time - (seq - 1) * a.interval, seq === 1, seq) : undefined;
    const flight = p ? deployment(p) : 0;
    if (!steady) this.seconds += dt;
    this.studio?.sample(this.playhead ?? (steady ? 860 : this.seconds * 1000), p);
    if (a && time >= a.interval * 2) this.demo = undefined;
    const k = steady ? 1 : 1 - Math.exp(-dt * 11);
    this.turntable.rotation.y = T.MathUtils.lerp(this.turntable.rotation.y, this.target, k);
    const focusLamp = this.focus === 'lantern' || this.focus === 'charm';
    const focusHand = this.focus === 'hand' || this.focus === 'wrist';
    const moving = focusLamp ? this.flame : focusHand || this.focus === 'weapon' ? this.wrist : undefined;
    if (moving) moving.getWorldPosition(this.anchor);
    // Preserve the grip when the keeper turns. Frame the projecting shaft
    // with the camera instead of tilting the wrist to keep it on screen.
    const base = outfitBaseId(this.look?.weapon ?? '');
    const long = base === 'long_spear';
    const pole = weaponScale(base) > 0.36;
    const side = Math.sin(this.turntable.rotation.y);
    let high = long ? 0.966 : 0.9;
    let x = side * (long ? 0.3 : pole ? 0.23 : 0.135);
    let z = (long ? 5.1 : 4.45) + Math.abs(side) * (pole ? 0.85 : 0.55);
    if (this.close) {
      const track = moving && (focusLamp || focusHand);
      x = track ? this.anchor.x : 0;
      z = closeDistance[this.focus] ?? 2.24;
      high = track ? this.anchor.y : closeHeight[this.focus] ?? 0.98;
      if (focusLamp) high += this.focus === 'lantern' ? 0.04 : 0.015;
    } else if (showing) {
      x = (long ? 0.61 : pole ? 0.425 : 0.365) + flight * 0.68;
      z = (long ? 7.1 : 6.15) + flight * 2.9;
    }
    this.height = T.MathUtils.lerp(this.height, high, k);
    this.z = T.MathUtils.lerp(this.z, z, k);
    this.camera.position.x = T.MathUtils.lerp(this.camera.position.x, x, k);
    this.camera.position.y = this.height + 0.127;
    this.camera.position.z = this.z;
    this.camera.lookAt(this.camera.position.x, this.height, 0);
    if (this.flame) {
      this.flame.getWorldPosition(this.lamp.position);
      this.glow.position.copy(this.lamp.position);
      this.glow.position.z += 0.093;
      this.glow.material.opacity = steady ? 0.62 : 0.62 + 0.062 * Math.sin(0.006 * now);
    }
    this.renderer.render(this.world, this.camera);
    if (!this.host.dataset.ready) this.host.dataset.ready = 'true';
    // Project the left silhouette for this framing. Use the lamp's moving
    // wick to follow a swinging charm, even when the keeper turns around.
    const anchor = this.anchor;
    if (this.focus === 'lantern' && this.lantern)
      this.lantern.getWorldPosition(anchor).lerp(this.lamp.position, 0.57);
    else if (this.focus === 'weapon' && this.look?.weapon && this.studio)
      this.studio.socket.localToWorld(anchor.set(0, 0.118, 0));
    else if (!moving) {
      if (this.focus === 'head') anchor.set(-0.14, 1.73, 0.06);
      else if (this.focus === 'leg' || this.focus === 'foot')
        anchor.set(-0.13, this.focus === 'foot' ? 0.15 : 0.53, 0.05).applyMatrix4(this.turntable.matrixWorld);
      else if (this.focus === 'mask') anchor.set(-0.154, 1.59, 0.08);
      else if (this.focus === 'coat') anchor.set(-0.253, 1.35, 0.06);
      else anchor.set(-0.17, 0.98, 0.17);
    }
    anchor.project(this.camera);
    this.locate?.(175 * (1 + anchor.x), 260 * (1 - anchor.y));
  };
  set(look: WornModels, plan?: AttackPlan) {
    if (!plan || look.weapon !== this.look?.weapon) this.demo = this.playhead = undefined;
    this.look = look;
    this.plan = plan;
    void this.studio?.appearance.set(look).then(this.invalidate);
  }
  scrub(time: number) {
    this.playhead = time;
    this.invalidate();
  }
  strike() {
    if (!this.plan) return;
    this.close = false;
    this.face(1.035);
    this.demo = performance.now() + 220;
    this.playhead = undefined;
    this.invalidate();
  }
  visible(yes: boolean) {
    this.paused = !yes;
    if (yes) this.invalidate();
  }
  slot(id: string) {
    this.focus = id;
    this.demo = this.playhead = undefined;
    this.face(id === 'weapon' ? -0.162 : id === 'charm' || id === 'lantern' ? -0.32 : -0.135);
  }
  private face(angle: number) {
    const d = angle - this.turntable.rotation.y;
    this.target = this.turntable.rotation.y + Math.atan2(Math.sin(d), Math.cos(d));
    this.invalidate();
  }
  turn() {
    this.face(this.target + Math.PI);
  }
  zoom() {
    this.invalidate();
    return (this.close = !this.close);
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.request);
    this.controls.abort();
    this.studio?.dispose();
    this.world.environment?.dispose();
    this.glow.material.map?.dispose();
    this.glow.material.dispose();
    releaseUnusedOutfitResources();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
