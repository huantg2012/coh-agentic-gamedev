import { Haze } from './haze';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { RiftDevRuntime, RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { audioManager } from '@/managers/audio-manager';
import { getDomUiRoot } from '@/ui/dom/panel-styles';
import { MasterMaterialAudio } from '../r100-world/audio';
import type { MasterSourceCell } from '../r100-world/source-cells';
import {
  r100MaterialPressure,
  r100PresentationIdentity,
  validR100PresentationState,
  type R100PresentationState,
} from '../r100-world/presentation-state';
import { growForest, randomStream } from './forest';
import { Affliction } from './affliction';
import { Actors, glowTexture } from './actors';
import { Hands, landmarks } from './equipment';

export async function loadRemnants(signal?: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'crystal/remnants.glb', { signal });
  if (!response.ok) throw new Error('未能读取晶化林床的污染体');
  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  for (const root of ['Bearer', 'Choir'])
    for (const part of [
      '',
      'Spine',
      'Mask',
      'ArmL',
      'ArmR',
      'ClawL',
      'ClawR',
      'LegL',
      'LegR',
      'ShinL',
      'ShinR',
    ])
      if (!scene.getObjectByName(root + part)) throw new Error('晶化林床的污染体模型不完整');
  for (const [id, n] of [
    ['Hound', 4],
    ['Loom', 8],
  ] as const) {
    for (const joint of [
      '',
      'Mask',
      ...Array.from({ length: n }, (_, i) => ['Leg' + i, 'Shin' + i]).flat(),
      ...(id === 'Hound' ? ['Tail', 'Jaw'] : []),
    ])
      if (!scene.getObjectByName(id + joint)) throw new Error('晶化动物的关节不完整');
  }
  return scene;
}

export class CrystalRuntime implements RiftDevRuntime {
  private renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(69, 1.5, 0.55, 920);
  private haze;
  private mist = new T.FogExp2(0x244447, 0.006);
  private sun = new T.DirectionalLight(0x8bbcac, 1.87);
  private lamp = new T.PointLight(0xffc581, 410, 144, 1.46);
  private forest;
  private motes;
  private hands;
  private actors;
  private layout;
  private glass = document.createElement('div');
  private affliction;
  private reticleLayer = document.createElement('div');
  private hint = document.createElement('span');
  private audio;
  private sources;
  private identity;
  private time = 0;
  private last = 0;
  private step = 0;
  private walking = 0;
  private tex = glowTexture();
  private disposed = false;

  constructor(
    private context: RiftDevRuntimeContext,
    private world: MasterWorld,
    cells: readonly MasterSourceCell[],
    models: T.Group,
  ) {
    const { scene, renderer, sun, glass, hint } = this;
    this.identity = r100PresentationIdentity(world.definition.id, world.sample.seed, world.packageHash);
    this.audio = new MasterMaterialAudio(
      { family: world.definition.family, grade: world.definition.grade, seed: world.sample.seed },
      audioManager,
    );
    this.sources = cells.map(({ cell }) => ({
      x: cell % world.raster.width,
      y: Math.floor(cell / world.raster.width),
    }));
    try {
      renderer.setSize(1440, 960, false);
      this.haze = new Haze(renderer, this.camera);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.autoClear = false;
      renderer.domElement.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      scene.fog = this.mist;
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -155, right: 155, top: 155, bottom: -155, near: 1, far: 620 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = 0.25;
      sun.shadow.bias = -0.00034;
      sun.shadow.radius = 2;
      scene.add(new T.HemisphereLight(0x86cabc, 0x985337, 0.68), sun, sun.target, this.lamp);
      this.forest = growForest(scene, world);
      const rand = randomStream(world.layout.seed);
      const particles = new T.BufferGeometry();
      particles.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          Array.from({ length: 3000 }, () => rand() * 320 - 160),
          3,
        ),
      );
      this.motes = new T.Points(
        particles,
        new T.PointsMaterial({
          size: 1.66,
          color: 0xffbf77,
          map: this.tex,
          transparent: true,
          opacity: 0.87,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      scene.add(this.motes);
      this.hands = new Hands(this.tex);
      this.actors = new Actors(context, scene, models, this.tex);
      this.layout = landmarks(scene, context.readPresentationFrame(), this.tex);
      glass.dataset.crystal = 'first-person';
      glass.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:-1;overflow:hidden';
      const shade = document.createElement('div');
      shade.style.cssText =
        'position:absolute;inset:0;background:linear-gradient(180deg,#09080770,transparent 22%,transparent 74%,#060808be),radial-gradient(ellipse at center,transparent 42%,#08070695)';
      glass.append(renderer.domElement, shade);
      const reticle = document.createElement('i');
      reticle.style.cssText =
        'position:absolute;left:478px;top:318px;width:4px;height:4px;background:#fff1cc;box-shadow:0 0 3px #160e10;transform:rotate(45deg)';
      hint.style.cssText =
        'position:absolute;top:81px;left:0;width:100%;text-align:center;color:#ffebc1;font:14px serif;letter-spacing:1px;text-shadow:0 1px 4px #000,0 0 8px #000';
      this.reticleLayer.style.cssText = 'position:absolute;inset:0';
      glass.append(this.reticleLayer, reticle, hint);
      this.affliction = new Affliction(glass);
      getDomUiRoot().prepend(glass);
      context.setWorldProjector((point, out) => {
        const p = context.readPresentationFrame().player;
        const x = point.x - p.position.x,
          y = point.y - p.position.y;
        const a = p.facing;
        out.x = 480 + Math.cos(a) * y - Math.sin(a) * x;
        out.y = 320 - Math.cos(a) * x - Math.sin(a) * y;
      });
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  update(elapsedMs: number, ended: boolean) {
    const dt = Math.max(0, elapsedMs - this.last);
    this.last = elapsedMs;
    if (ended) {
      this.audio.destroy();
      return;
    }
    this.time += dt;
    const v = this.context.readPresentationFrame().player.velocity;
    const speed = Math.hypot(v.x, v.y);
    this.step += speed * dt * 0.000135;
    this.walking += (Math.min(1, speed / 72) - this.walking) * Math.min(1, dt * 0.01);
  }
  afterUpdate() {
    const frame = this.context.readPresentationFrame();
    if (this.disposed) return;
    if (frame.ended) {
      this.hint.hidden = true;
      this.affliction.update();
      return;
    }
    const { camera, sun, renderer, walking, step } = this;
    const t = this.time / 1000,
      p = frame.player,
      a = p.facing;
    const { x, y: z } = p.position;
    const { controls, range, pressure } = this.context.crystal!;
    const hit = frame.events.find((e) => e.kind === 'player-hit' && frame.elapsedMs - e.elapsedMs < 320);
    const shock = hit ? 1 - (frame.elapsedMs - hit.elapsedMs) / 320 : 0;
    const pulse = r100MaterialPressure(this.time, this.world.definition.motion_period);
    this.audio.update(this.time, pulse, p.position, this.sources, true);
    camera.position.set(x, 30 + 0.48 * walking * Math.sin(step * 2) + 0.1 * Math.sin(t * 2), z);
    camera.rotation.set(
      controls.pitch + shock * 0.052,
      -Math.PI / 2 - a,
      walking * 0.005 * Math.sin(step) + shock * 0.034,
      'YXZ',
    );
    this.forest.dome.position.copy(camera.position);
    this.motes.position.set(
      Math.round(x / 125) * 125,
      36 + Math.sin(t * 0.45) * 6,
      Math.round(z / 125) * 125,
    );
    this.motes.rotation.y = t * 0.027;
    sun.position.set(x + 125, 208, z - 83);
    sun.target.position.set(x, 0, z);
    const edge = this.forest.update(x, z, t);
    this.mist.density = 0.62 / Math.max(40, range()) + edge * edge * 0.005;
    this.mist.color.setRGB(0.011 + edge * 0.019, 0.038 + edge * 0.042, 0.041 + edge * 0.027);
    this.motes.material.size = 1.66 + edge * 2.1;
    this.lamp.position.set(x + 8 * Math.sin(a) + Math.cos(a) * 6, 21, z - 8 * Math.cos(a) + Math.sin(a) * 6);
    this.lamp.intensity = (405 + 20 * Math.sin(t * 8) + 40 * pulse) * (1 - 0.007 * pressure());
    this.actors.update(frame, t);
    this.affliction.update(this.context.crystal!.hosts.getCrystalExposure());
    this.layout(frame, t, this.context.visibilityAt);
    this.hands.update(frame, step, walking);
    this.hint.hidden = this.time > 15000 || controls.locked;
    this.reticleLayer.style.boxShadow =
      'inset 0 0 105px 24px rgba(2,6,6,' + (0.53 + 0.003 * pressure()) + ')';
    this.reticleLayer.style.backgroundImage = hit
      ? 'radial-gradient(ellipse at center, transparent 28%, rgba(131,8,6,' + shock * 0.76 + '))'
      : 'none';
    this.reticleLayer.style.backgroundColor = shock ? 'rgba(255,34,16,' + shock * 0.27 + ')' : 'transparent';
    this.hint.textContent = controls.locked
      ? ''
      : this.time < 10000
        ? '晶化林床　·　WASD 移动　单击锁定视角　左键挥击　长按 E 翻找'
        : '右键拖动或方向键转向　空格挥击　Tab 行装';
    this.haze.render(renderer, this.scene, camera, t, range(), pressure(), edge);
    renderer.clearDepth();
    renderer.render(this.hands.scene, this.hands.eye);
  }
  exportRuntimeState(): R100PresentationState {
    return {
      version: 1,
      kind: 'r100-material-presentation',
      identity: this.identity,
      elapsedMs: this.time,
      lastElapsedMs: this.last,
      audio: this.audio.exportRuntimeState(),
      pitch: this.context.crystal!.controls.pitch,
    };
  }
  validateRuntimeState(value: unknown): value is R100PresentationState {
    return validR100PresentationState(value, this.identity) && value.audio.sourceIndex < this.sources.length;
  }
  restoreRuntimeState(state: unknown) {
    if (!this.validateRuntimeState(state)) throw new Error('Invalid crystal recovery');
    this.time = state.elapsedMs;
    this.last = state.lastElapsedMs;
    this.context.crystal!.controls.pitch = state.pitch ?? -0.13;
    this.audio.restoreRuntimeState(state.audio);
    this.affliction.update(this.context.crystal!.hosts.getCrystalExposure(), true);
  }
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.context.setWorldProjector(null);
    this.glass.remove();
    this.audio.destroy();
    const materials = new Set<T.Material>(),
      geometry = new Set<T.BufferGeometry>();
    for (const scene of [this.scene, this.hands?.scene])
      scene?.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite) {
          if (!(obj instanceof T.Sprite)) geometry.add(obj.geometry);
          for (const mat of [obj.material].flat()) materials.add(mat);
        }
        if (obj instanceof T.InstancedMesh) obj.dispose();
      });
    geometry.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.actors?.dispose();
    this.tex.dispose();
    this.sun.shadow.dispose();
    this.haze?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
