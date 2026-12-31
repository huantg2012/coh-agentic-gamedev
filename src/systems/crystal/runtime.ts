import { GAME_CONSTANTS } from '@/config/constants';
import { ease } from '../motion/phrasing';
import { inspectionClock } from './inspection';
import { meleeEye, resetEye, strikeDisplay } from './melee-eye';
import { playerResponse, swingView } from './hand-motion';
import { FieldPowers } from '../outfit/field-powers';
import { releaseUnusedOutfitResources } from '../outfit/assets';
import { readWornModels } from '../outfit/dressing';
import { FieldLens } from '../outfit/field-lens';
import { Haze } from './haze';
import { fieldFogDensity, tintFieldFog } from './field-fog';
import { EquipmentReadout } from './gear-readout';
import { BattleReadout } from './battle-readout';
import { CreatureView } from './creature-screen';
import { geometryLevels } from './creature-lod';
import * as T from 'three';
import type { ModelBank } from './models';
import type { RiftDevRuntime, RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import type { Vector2 } from '@/types/game-types';
import { titanView } from '../rift-sky/titan-view';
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
import { raiseBasin } from '../basin/basin';
import { lightBasin, setTideLight } from '../basin/tide';
import { basinLandmarks } from '../basin/landmarks';
import { raiseKilns } from '../cinder/ridge';
import { lightKilns, setAshLight } from '../cinder/ash-sky';
import { kilnLandmarks } from '../cinder/landmarks';
import { growForest } from './forest';
import { useLocalLights } from '../render/local-lights';
import { encounterLights } from './encounter-lights';
import { Affliction } from './affliction';
import { Actors, glowTexture } from './actors';
import { Hands, landmarks, keeperEyeHeight, groveFieldOfView, groveAspect } from './equipment';
import { keeperShadow } from './keeper-shadow';
import { fieldWeather } from './field-weather';
import { buildRiftStructures } from './rift-structures';

export { loadRemnants } from './models';
export { prepareKeeper } from '../haven/keeper-model';

export class CrystalRuntime implements RiftDevRuntime {
  private renderer = new T.WebGLRenderer({
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  private scene = new T.Scene();
  private readonly creatureView = new CreatureView();
  private camera = new T.PerspectiveCamera(groveFieldOfView, groveAspect, 0.55, 920);
  private haze;
  private mist = new T.FogExp2(0x244447, 0.006);
  private sun = new T.DirectionalLight(0xc5d8e2, 2.04);
  private lamp = new T.PointLight(0xffc581, 410, 144, 1.46);
  private readonly kilns: boolean;
  private readonly basin: boolean;
  private forest;
  private weather?: ReturnType<typeof fieldWeather>;
  private hands;
  private bodyShadow?: ReturnType<typeof keeperShadow>;
  private actors;
  private lights;
  private layout;
  private powers: FieldPowers;
  private lens: FieldLens;
  private glass = document.createElement('div');
  private affliction;
  private gearUI: EquipmentReadout;
  private battle?: BattleReadout;
  private reticleLayer = document.createElement('div');
  private titan?: ReturnType<typeof titanView>;
  private hint = document.createElement('span');
  private audio;
  private sources;
  private identity;
  private time = 0;
  private last = 0;
  private step = 0;
  private readonly inspect = inspectionClock((part, pan, rate, volume) => {
    audioManager.playSFX('sfx-inspect-' + part, { priority: 'low', pan, rate, volume });
  });
  private readonly displayStrike = strikeDisplay();
  private walking = 0;
  private readonly reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private tex = glowTexture();
  private disposed = false;
  private terminalAt?: number;
  private lastEdge = 0;
  private lastPressure?: number;
  private finished = false;

  constructor(
    private context: RiftDevRuntimeContext,
    private world: MasterWorld,
    cells: readonly MasterSourceCell[],
    models: ModelBank,
  ) {
    const { scene, renderer, sun, glass, hint } = this;
    this.gearUI = new EquipmentReadout(context.crystal?.floorAt);
    this.basin = world.definition.profile === 'ruptured-film';
    this.kilns = world.definition.profile === 'cinder-ridge';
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
      // The world root never moves. Dynamic children still update their
      // matrices, static instance batches no longer inherit a forced update.
      scene.matrixAutoUpdate = false;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.autoClear = false;
      renderer.domElement.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated';
      scene.fog = this.mist;
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -155, right: 155, top: 155, bottom: -155, near: 1, far: 620 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = 0.25;
      sun.shadow.bias = -0.00034;
      sun.shadow.radius = 2;
      scene.add(sun, sun.target, this.lamp);
      const worn = readWornModels();
      // Start the saved swing's model with the other clothes, before the
      // first zero-time frame. Keep the actual loadout empty for other uses.
      const weapon = context.crystal?.resumingWeapon ?? worn.weapon;
      this.hands = new Hands(models, { ...worn, weapon });
      if (this.basin) {
        this.camera.far = 1930;
        this.camera.updateProjectionMatrix();
        lightBasin(scene, sun, this.hands.scene);
        const sea = world.definition.grade;
        sun.color.set(sea === 'low' ? 0xfff6da : sea === 'medium' ? 0xa3e9ed : 0x74b7ff);
        sun.intensity = sea === 'low' ? 3.03 : sea === 'medium' ? 2.56 : 2.17;
        const skylight = scene.children.find(
          (node): node is T.HemisphereLight => node instanceof T.HemisphereLight,
        );
        if (skylight && sea === 'severe') {
          skylight.color.set(0x9fc0f4);
          skylight.groundColor.set(0xb92d56);
          skylight.intensity = 0.97;
        }
        this.forest = raiseBasin(scene, world);
      } else if (this.kilns) {
        this.camera.far = 1630;
        this.camera.updateProjectionMatrix();
        lightKilns(scene, sun, this.hands.scene);
        const ash = world.definition.grade;
        sun.color.set(ash === 'low' ? 0xd4ddec : ash === 'medium' ? 0xffb475 : 0xff7742);
        sun.intensity = ash === 'severe' ? 2.12 : 2.5;
        const sky = scene.children.find(
          (node): node is T.HemisphereLight => node instanceof T.HemisphereLight,
        );
        if (sky && ash === 'severe') {
          sky.color.set(0x908398);
          sky.groundColor.set(0xa43924);
          sky.intensity = 0.96;
        }
        this.forest = raiseKilns(scene, world);
      } else {
        const grove = world.definition.grade;
        sun.color.set(grove === 'low' ? 0xffe8b9 : grove === 'medium' ? 0x8ce6d7 : 0xc0abff);
        sun.intensity = grove === 'low' ? 2.77 : 2.17;
        scene.add(
          new T.HemisphereLight(
            grove === 'low' ? 0xb3cbcc : grove === 'medium' ? 0x99b6cc : 0xb1a1e2,
            grove === 'low' ? 0x937044 : grove === 'medium' ? 0x815855 : 0x804d87,
            grove === 'low' ? 1.26 : 0.91,
          ),
        );
        this.forest = growForest(scene, world);
      }
      if (world.surface) {
        const structures = buildRiftStructures(world.surface);
        for (const mesh of structures) scene.add(mesh);
        this.weather = fieldWeather(scene, world.surface, audioManager, structures);
      }
      // A missing or incompatible keeper skin must never block a saved trip.
      try {
        this.bodyShadow = keeperShadow(scene, this.hands, sun.shadow.getFrustum());
      } catch (error) {
        console.warn('守灯人投影未能绑定，保留第一人称双臂', error);
      }
      this.powers = new FieldPowers(scene, context.visibilityAt, undefined, world.surface);
      this.lens = new FieldLens(this.hands.scene);
      this.haze = new Haze(renderer, this.camera, this.hands, world.definition.profile);
      this.actors = new Actors(
        context,
        scene,
        models,
        this.tex,
        world.definition.grade,
        this.hands.scene.environment,
      );
      const assemble = this.basin ? basinLandmarks : this.kilns ? kilnLandmarks : landmarks;
      const initial = context.readPresentationFrame();
      this.layout = assemble(scene, initial, this.tex);
      useLocalLights(scene);
      glass.dataset.crystal = 'first-person';
      glass.dataset.rift = world.definition.profile;
      glass.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:-1;overflow:hidden';
      const shade = document.createElement('div');
      shade.style.cssText =
        'position:absolute;inset:0;background:linear-gradient(180deg,#09080770,transparent 22%,transparent 74%,#060808be),radial-gradient(ellipse at center,transparent 42%,#08070695)';
      glass.append(renderer.domElement, shade);
      const reticle = document.createElement('i');
      reticle.className = 'field-reticle';
      hint.className = 'field-help';
      this.reticleLayer.style.cssText = 'position:absolute;inset:0';
      glass.append(this.reticleLayer, reticle, hint, this.gearUI.root);
      if (context.crystal!.controls.focus) {
        this.battle = new BattleReadout(context.crystal!.controls.focus);
        glass.append(this.battle.hud.root);
      }
      if (context.crystal?.titan)
        this.titan = titanView(scene, context.crystal.titan, world.layout.spawnPoint, models, glass, world.surface);
      this.lights = encounterLights(scene);
      if (initial.enemies.length) {
        this.layout.prepareDrops(model => this.haze.prepareDrop(renderer, scene, this.camera, model));
        const resuming = context.crystal?.resumingEffect;
        this.powers.prepare(worn, initial.tools.powers, resuming === 'image_lure');
        this.haze.prepareWorld(renderer, scene, this.camera, !!resuming || worn.tools.some(Boolean) || !!initial.tools.powers.length);
      }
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
  dropObscured(eye: Readonly<Vector2>, position: Readonly<Vector2>) {
    const crystal = this.context.crystal;
    if (!this.world.surface || !crystal?.floorAt) return this.layout.dropObscured(eye, position);
    return this.layout.dropObscured(
      {...eye, elevation: crystal.floorAt(eye.x, eye.y, crystal.layer?.('player'))},
      {...position, elevation: crystal.floorAt(position.x, position.y, (position as {layer?: number}).layer)});
  }
  update(elapsedMs: number, ended: boolean) {
    const dt = Math.max(0, elapsedMs - this.last);
    this.last = elapsedMs;
    if (ended) {
      this.audio.destroy();
      this.weather?.stopSound();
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
      this.weather?.stopSound();
      this.gearUI.root.hidden = true;
      if (this.battle) this.battle.hud.root.hidden = true;
      this.hint.hidden = true;
      this.titan?.(this.time, frame.player.position, true);
      this.affliction.update();
      // The simulation clock freezes immediately. Only animate the last
      // visible pose during the scene's existing settlement delay. No extra
      // simulation step, visibility query or delay on an extraction/abandon.
      if (frame.player.hp <= 0 && frame.player.maxHp > 0 && !this.finished) {
        const now = this.context.scene.time.now;
        this.terminalAt ??= now;
        const progress = T.MathUtils.clamp(
          (now - this.terminalAt) / GAME_CONSTANTS.EXTRACTION.SETTLE_DELAY_MS,
          0,
          1,
        );
        const fall = ease(progress, 0.13, 0.94);
        const death = Math.max(0.0001, progress);
        resetEye(this.hands.eye);
        this.hands.update(frame, this.step, this.walking * (1 - fall), death);
        this.bodyShadow?.update(frame, death);
        const { direction, recoil } = playerResponse(frame, progress);
        this.camera.rotation.x = this.context.crystal!.controls.pitch + 0.052 * recoil - 0.337 * fall;
        this.camera.rotation.z = -0.038 * direction * recoil - (Math.sign(direction) || 1) * 0.189 * fall;
        this.lamp.intensity = 405 * (1 - 0.81 * fall);
        const { range, pressure } = this.context.crystal!;
        this.haze.render(
          this.renderer,
          this.scene,
          this.camera,
          this.time / 1000,
          range(),
          pressure(),
          this.lastEdge,
        );
        this.finished = progress >= 1;
      }
      return;
    }
    const { camera, sun, renderer, walking, step } = this;
    const t = this.time / 1000,
      p = frame.player,
      a = p.facing;
    const { x, y: z } = p.position;
    const crystal = this.context.crystal!;
    const { controls } = crystal;
    const range = crystal.range(),
      pressure = crystal.pressure();
    const { direction, recoil } = playerResponse(frame, 0);
    const weight = this.reduceMotion.matches || p.attack.plan?.combo ? undefined : swingView(p.attack);
    const pulse = r100MaterialPressure(this.time, this.world.definition.motion_period);
    this.audio.update(this.time, pulse, p.position, this.sources, true);
    const elevation = p.position.elevation ?? 0;
    camera.position.set(x, elevation + keeperEyeHeight + 0.48 * walking * Math.sin(step * 2) + 0.1 * Math.sin(t * 2), z);
    camera.rotation.set(
      controls.pitch + recoil * 0.052 + (weight?.pitch ?? 0),
      -Math.PI / 2 - a,
      walking * 0.005 * Math.sin(step) - direction * recoil * 0.038 + (weight?.roll ?? 0),
      'YXZ',
    );
    const attack = this.displayStrike(p.attack);
    meleeEye(this.hands.eye, camera, attack, this.reduceMotion.matches);
    this.forest.dome.position.copy(camera.position);
    const edge = (this.lastEdge = this.forest.update(x, z, t, true));
    if (this.basin) {
      setTideLight(this.mist, sun, x, z, range, edge);
    } else if (this.kilns) {
      setAshLight(this.mist, sun, x, z, range, edge);
    } else {
      sun.position.set(x + 125, 208, z - 83);
      sun.target.position.set(x, 0, z);
      this.mist.density = fieldFogDensity(range, edge);
      this.mist.color.setRGB(0.029 + edge * 0.019, 0.063 + edge * 0.042, 0.077 + edge * 0.027);
    }
    sun.position.y += elevation;
    sun.target.position.y += elevation;
    tintFieldFog(this.mist, this.world.definition.grade, this.basin, this.kilns, edge);
    this.weather?.update(camera.position, this.time, this.mist, this.reduceMotion.matches, crystal.layer?.('player'));
    this.lamp.position.set(x + 8 * Math.sin(a) + Math.cos(a) * 6, elevation + 21, z - 8 * Math.cos(a) + Math.sin(a) * 6);
    this.lamp.intensity = (405 + 20 * Math.sin(t * 8) + 40 * pulse) * (1 - 0.007 * pressure);
    this.creatureView.begin(camera);
    this.actors.update(frame, t, this.creatureView);
    this.affliction.update(this.context.crystal!.hosts.getCrystalExposure());
    this.layout(frame, t, this.context.visibilityAt);
    this.lights.update(camera.position);
    this.powers.update(frame);
    this.lens.update(frame, pressure, this.reduceMotion.matches);
    const warning = this.titan?.(this.time, p.position, false, this.creatureView);
    const study = this.inspect.update(this.time, a, controls.pitch,
      !!p.resting && !warning && !this.reduceMotion.matches, p.attack.phase !== 'idle');
    const focus = p.attack.phase !== 'idle' ? 'attack' :
      study && study.ms > 130 && study.weight > .5 && p.resting ? 'inspect' : undefined;
    if (focus !== this.glass.dataset.handFocus) {
      if (focus) this.glass.dataset.handFocus = focus;
      else delete this.glass.dataset.handFocus;
    }
    this.hands.update(frame, step, walking, 0, study, attack);
    this.bodyShadow?.update(frame);
    this.gearUI.update(frame, camera, this.hands, this.context.visibilityAt, controls.focus?.lock.id);
    this.battle?.update(frame, camera, this.time, this.reduceMotion.matches, !controls.accepting, this.context.visibilityAt);
    const hidden = !!warning || this.time > 15000 || controls.locked || !!controls.focus?.lock.count ||
      !!controls.focus?.lock.id || !!controls.focus?.notice;
    if (this.hint.hidden !== hidden) this.hint.hidden = hidden;
    if (pressure !== this.lastPressure) {
      this.lastPressure = pressure;
      this.reticleLayer.style.boxShadow =
        'inset 0 0 105px 24px rgba(2,6,6,' + (0.53 + 0.003 * pressure) + ')';
    }
    const message = controls.locked
      ? ''
      : this.time < 10000
        ? this.world.sample.profile.label + '　·　WASD 移动　单击接管视角　' + (p.melee ? '左键点按出招，按住连击' : '左键挥击') + '　长按 E 翻找'
        : '右键拖动或方向键转向　' + (p.melee ? '空格点按出招，按住连击' : '空格挥击') + '　Tab 背包';
    if (this.hint.textContent !== message) this.hint.textContent = message;
    const detach = this.powers.primeAfterimage();
    try {
      this.haze.render(renderer, this.scene, camera, t, range, pressure, edge);
    } finally {
      detach?.();
    }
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
    this.creatureView.revision++;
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
    this.battle?.hud.destroy();
    this.glass.remove();
    this.audio.destroy();
    this.bodyShadow?.dispose();
    this.weather?.dispose();
    this.lights?.dispose();
    this.haze?.dispose();
    this.hands?.disposeKit();
    this.layout?.dispose();
    this.powers?.dispose();
    this.lens?.dispose();
    const materials = new Set<T.Material>(),
      geometry = new Set<T.BufferGeometry>();
    for (const scene of [this.scene, this.hands?.scene])
      scene?.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite) {
          if (!(obj instanceof T.Sprite)) {
            const pair = geometryLevels(obj.geometry);
            if (pair) pair.forEach((level) => geometry.add(level));
            else geometry.add(obj.geometry);
          }
          for (const mat of [obj.material].flat()) materials.add(mat);
        }
        if (obj instanceof T.InstancedMesh) obj.dispose();
        if (obj instanceof T.SkinnedMesh) obj.skeleton.dispose();
      });
    geometry.forEach((g) => g.dispose());
    const textures = new Set<T.Texture>();
    for (const m of materials) {
      for (const item of Object.values(m)) if (item instanceof T.Texture) textures.add(item);
      m.dispose();
    }
    if (this.hands?.scene.environment) textures.add(this.hands.scene.environment);
    textures.delete(this.tex);
    textures.forEach((t) => t.dispose());
    this.actors?.dispose();
    this.tex.dispose();
    this.sun.shadow.dispose();
    releaseUnusedOutfitResources();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
