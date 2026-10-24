import {JointTurnPresentation} from '@/art/assimilation-model/motion';
import {jointContactPixels} from '@/art/assimilation-model/contact';
import { decodeLastLightDataPng } from './player-last-light-png';
import Phaser from 'phaser';
import { renderCrowbarPixels, type CrowbarQuality, type CrowbarVariant } from '@/art/crowbar-pixels';
import type { WeaponAttackPose } from '@/systems/weapon-swing';
import type { PlayerExternalVisuals } from './player-external-visuals';
import { lastLightAttackSampleIndex } from './player-last-light-combat';
import { unprojectLastLight, type LightVector } from '@/art/last-light-spatial';
import { LAST_LIGHT_STRIDE_METRES } from '@/art/last-light-gait';
import {
  ASSIMILATION_SURFACE_STRIDE, AssimilationLookParameters, createAssimilationLookMetrics,
  getAssimilationLookPalettes, recordAssimilationLookTime, sampleAssimilationSurface, writeAssimilationSurface,
  ASSIMILATION_GRIP_CONTACT_RADIUS,
  type AssimilationLookMetrics, type AssimilationLookState,
} from '@/art/assimilation-appearance';
import { sampleWorldMaterialLight, type WorldMaterialLighting } from './form-renderers/d/world-material-light';
import { LAST_LIGHT_PLAYER_CAMERA as CAMERA, LAST_LIGHT_PLAYER_BASIS as BASIS,
  RIFT_PLAYER_PRESENTATION_SCALE as DISPLAY_SCALE,
  lastLightToNative, lastLightScreenHeading, nearestLastLightYaw } from './player-last-light-math';
import type { AssimilationModelFrame, AssimilationModelFrameSource, AssimilationModelFrameQuery } from '@/art/assimilation-model/protocol';
type MutableModelQuery = { -readonly [K in keyof AssimilationModelFrameQuery]: AssimilationModelFrameQuery[K] };

interface ExportFrame {
  materialBaked?: boolean; toolTip?:LightVector; key: string; yawIndex: number; yaw: number; pose: 'idle' | 'walk' | 'attack'; phase: number | string;
  wristWorld: LightVector; shoulderWorld: LightVector; wrist: LightVector; shoulder: LightVector; glovePixels: number[]; sweep?: number;
  rect: [number, number, number, number]; lampWorld: LightVector;
}
interface ExportManifest {
  frame: { width: number; height: number; foot: [number, number]; scale: number };
  variants: { id: string; atlas: Record<string, string>; frames: ExportFrame[] }[];
  bodyWithoutArm: { width: number; height: number; atlas: Record<string,string> };
  attackArm: { width: number; height: number; atlas: Record<string,string>; frames: ExportFrame[] };
}
interface PreparedFrame {
  readonly source: ExportFrame;
  readonly offsets: Uint16Array;
  /** Native local XYZ, native normal XYZ, albedo RGB, AO, emission. */
  readonly pixels: Float32Array;
  readonly roughness?:Float32Array;
  readonly contact: ImageData | null;
  readonly depths: Float32Array;
  readonly lamp: readonly [number, number, number];
  readonly wrist: LightVector;
  readonly shoulder: LightVector;
}
export interface LastLightPlayerAssets {
  readonly frames: readonly PreparedFrame[];
  readonly headings: readonly number[];
  readonly bodyWithoutArm: readonly PreparedFrame[];
  readonly attackArm: readonly PreparedFrame[];
}
const ASSET_ROOT = '/assets/player-last-light-a/';
let cachedAssets: LastLightPlayerAssets | null = null;

async function loadPixels(path: string, signal?: AbortSignal): Promise<{ width: number; height: number; data: Uint8Array | Uint8ClampedArray }> {
  const response = await fetch(ASSET_ROOT + path, { signal });
  if (!response.ok) throw new Error(`Player A texture: ${response.status} ${path}`);
  if (path.endsWith('/material.png')) return decodeLastLightDataPng(new Uint8Array(await response.arrayBuffer()));
  const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  try {
    signal?.throwIfAborted();
    const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Player A texture decoding needs a 2D canvas');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally { bitmap.close(); }
}

/** Synchronous admission check; asynchronous preparation belongs to departure/recovery. */
export function getPreparedLastLightPlayerAssets(): LastLightPlayerAssets | null { return cachedAssets; }

/** Load the selected production package; no inspection-light channel is shipped. */
export async function prepareLastLightPlayerAssets(options: { signal?: AbortSignal } = {}): Promise<LastLightPlayerAssets> {
  options.signal?.throwIfAborted();
  if (cachedAssets) return cachedAssets;
  const response = await fetch(ASSET_ROOT + 'manifest.json', { signal: options.signal });
  if (!response.ok) throw new Error(`Player A manifest: ${response.status}`);
  const manifest = await response.json() as ExportManifest;
  const variant = manifest.variants.find(value => value.id === 'a');
  if (!variant || manifest.frame.width !== 64 || manifest.frame.height !== 80 || manifest.frame.scale !== 26.5
    || manifest.frame.foot[0] !== 32 || manifest.frame.foot[1] !== 66 || variant.frames.length !== 104 || manifest.attackArm?.frames.length !== 120)
    throw new Error('Player A export contract changed');
  const prepareGroup = async (atlas: Record<string,string>, sources: readonly ExportFrame[], width: number, height: number): Promise<PreparedFrame[]> => {
    const [albedo, normal, material, depth, contact] = await Promise.all(
      ['albedo','normal','material','depth','contact'].map(channel => atlas[channel] ? loadPixels(atlas[channel]!, options.signal) : Promise.resolve(null)));
    if (![albedo,normal,material,depth].every(channel => channel?.width === width && channel.height === height)) throw new Error('Player A atlas dimensions changed');
    const frames: PreparedFrame[] = [];
    for (const source of sources) {
      const offsets: number[] = [], pixels: number[] = [];
      const depths = new Float32Array(64 * 80).fill(-Infinity);
      const contactPixels = contact ? new Uint8ClampedArray(64 * 80 * 4) : null;
      for (let y = 0; y < 80; y++) for (let x = 0; x < 64; x++) {
        const i = ((source.rect[1] + y) * width + source.rect[0] + x) * 4, j = (y * 64 + x) * 4;
        if (contactPixels && contact) contactPixels.set(contact.data.subarray(i, i + 4), j);
        if (!albedo!.data[i + 3]) continue;
        const cameraDepth = (depth!.data[i]! * 256 + depth!.data[i + 1]!) / 256 - 80;
        depths[j / 4] = cameraDepth;
        const point = unprojectLastLight(x + .5, y + .5, cameraDepth, CAMERA, BASIS), p = lastLightToNative(point);
        const n = lastLightToNative([normal!.data[i]! / 127.5 - 1, normal!.data[i + 1]! / 127.5 - 1, normal!.data[i + 2]! / 127.5 - 1]);
        offsets.push(j);
        pixels.push(p[0] * CAMERA.scale, p[1] * CAMERA.scale, p[2] * CAMERA.scale, ...n,
          albedo!.data[i]!, albedo!.data[i + 1]!, albedo!.data[i + 2]!, material!.data[i + 2]! / 255, material!.data[i + 3]! / 255 * 2);
      }
      const lamp = lastLightToNative(source.lampWorld ?? [0,0,0]);
      frames.push({ source, offsets: new Uint16Array(offsets), pixels: new Float32Array(pixels), depths,
        contact: contactPixels ? new ImageData(contactPixels, 64, 80) : null,
        lamp: [lamp[0] * CAMERA.scale, lamp[1] * CAMERA.scale, lamp[2] * CAMERA.scale],
        wrist: lastLightToNative(source.wristWorld), shoulder: lastLightToNative(source.shoulderWorld) });
    }
    return frames;
  };
  const [frames, bodyWithoutArm, attackArm] = await Promise.all([
    prepareGroup(variant.atlas, variant.frames, 832, 640),
    prepareGroup(manifest.bodyWithoutArm.atlas, variant.frames, 832, 640),
    prepareGroup(manifest.attackArm.atlas, manifest.attackArm.frames, 960, 640),
  ]);
  options.signal?.throwIfAborted();
  cachedAssets = { frames, bodyWithoutArm, attackArm, headings: frames.filter(frame => frame.source.pose === 'idle').map(frame => lastLightScreenHeading(frame.source.yaw)) };
  return cachedAssets;
}

interface PlayerPresentationSource {
  getPosition(): Readonly<{ x: number; y: number }>;
  getGroundY(): number;
  getFacingAngle(): number;
  isMoving(): boolean;
  getSprite(): { visible: boolean };
}
interface AssimilationFrameSurface {
  readonly pixels: Uint8Array;
  readonly normalX: number;
  readonly normalY: number;
}
let nextTextureId = 0;
export class LastLightPlayerPresentation implements PlayerExternalVisuals {
  private readonly image: Phaser.GameObjects.Image;
  private readonly contact: Phaser.GameObjects.Image;
  private readonly weapon: Phaser.GameObjects.Image;
  private readonly glove: Phaser.GameObjects.Image;
  private readonly gloveTexture: Phaser.Textures.CanvasTexture;
  private readonly gloveOutput = new ImageData(64, 80);
  private readonly composedDepth = new Float32Array(64 * 80);
  private readonly composedArm = new Uint8Array(64 * 80);
  private readonly bodyImages: readonly Phaser.GameObjects.Image[];
  private readonly boundsScratch = new Phaser.Geom.Rectangle();
  private readonly grip = { x: 0, y: 0, z: 0 };
  private quality: CrowbarQuality | null = null;
  private variant: CrowbarVariant = 'standard';
  private attackPose: Readonly<WeaponAttackPose> | null = null;
  private attackIndex = -1;
  private wholeBodyAttack=false;
  private readonly turnPresentation=new JointTurnPresentation();
  private readonly modelYaws:readonly number[];
  private armOffsetX = 0;
  private armOffsetY = 0;
  private armDepthDelta = 0;
  private readonly armNativeDelta: [number, number, number] = [0, 0, 0];
  private groundDepth = 30;
  private weaponBehind = false;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly contactTexture: Phaser.Textures.CanvasTexture;
  private readonly output = new ImageData(64, 80);
  private readonly light: [number, number, number] = [0, 0, 0];
  private readonly specularLight:[number,number,number]=[0,0,0];
  private readonly viewDirection=lastLightToNative(BASIS.back);
  private readonly lamp = { x: 0, y: 0, z: 0 };
  private frameIndex = 0;
  private previousContactFrame = -1;
  private previousX = NaN;
  private previousY = NaN;
  private distance = 0;
  private rendered = false;
  private destroyed = false;
  private readonly assimilationLook = new AssimilationLookParameters();
  private readonly assimilationMetrics = createAssimilationLookMetrics();
  private readonly assimilationSurfaces = new Map<PreparedFrame, AssimilationFrameSurface>();
  private readonly assimilationScratch = new Float32Array(5);
  private assimilationModel: PreparedFrame | null = null;
  private assimilationBodyWithoutArm: PreparedFrame | null = null;
  private assimilationAttackArm: PreparedFrame | null = null;
  private assimilationModelSource: AssimilationModelFrameSource | null = null;
  private readonly assimilationFrames = new Map<number, PreparedFrame>();
  private readonly assimilationPose: MutableModelQuery = { yaw: 0, phase: null, breath: 0, part: 'body', pose: 'idle' };
  private assimilationBasePrepared = false;
  constructor(private readonly scene: Phaser.Scene, private readonly player: PlayerPresentationSource,
    private readonly assets: LastLightPlayerAssets, private readonly lighting: WorldMaterialLighting) {
    this.modelYaws=assets.frames.filter(f=>f.source.pose==='idle').map(f=>f.source.yaw);
    const key = `last-light-player-a-${++nextTextureId}`;
    const texture = scene.textures.createCanvas(key, 64, 80);
    const contactTexture = scene.textures.createCanvas(`${key}-contact`, 64, 80);
    if (!texture || !contactTexture) {
      if (texture) scene.textures.remove(texture.key);
      if (contactTexture) scene.textures.remove(contactTexture.key);
      throw new Error('Cannot allocate Player A textures');
    }
    const gloveTexture = scene.textures.createCanvas(`${key}-glove`, 64, 80);
    if (!gloveTexture) { scene.textures.remove(texture.key); scene.textures.remove(contactTexture.key); throw new Error('Cannot allocate Player A glove'); }
    this.gloveTexture = gloveTexture;
    this.texture = texture; this.contactTexture = contactTexture;
    for (const item of [texture, contactTexture, gloveTexture]) item.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.contact = scene.add.image(0, 0, contactTexture.key).setOrigin(.5, 66 / 80).setScale(DISPLAY_SCALE);
    this.image = scene.add.image(0, 0, texture.key).setOrigin(.5, 66 / 80).setScale(DISPLAY_SCALE);
    this.weapon = scene.add.image(0, 0, texture.key).setOrigin(.5, .75).setScale(.68 * DISPLAY_SCALE).setVisible(false);
    this.glove = scene.add.image(0, 0, gloveTexture.key).setOrigin(.5, 66 / 80).setScale(DISPLAY_SCALE).setVisible(false);
    this.bodyImages = [this.image, this.glove];
    this.syncPose();
  }
  syncPose(): void {
    if (this.destroyed) return;
    const position = this.player.getPosition(), groundY = this.player.getGroundY();
    const delta = Math.hypot(position.x - this.previousX, position.y - this.previousY);
    if (Number.isFinite(delta) && delta < 32 && this.player.isMoving()) this.distance += delta;
    this.previousX = position.x; this.previousY = position.y;
    const row = nearestLastLightYaw(this.player.getFacingAngle(), this.assets.headings);
    const column = this.player.isMoving() ? 1 + Math.floor(this.distance / (LAST_LIGHT_STRIDE_METRES * CAMERA.scale * DISPLAY_SCALE) * 12) % 12 : 0;
    this.frameIndex = row * 13 + column;
    const sample = this.quality ? lastLightAttackSampleIndex(this.attackPose) : -1;
    this.attackIndex = sample < 0 ? -1 : row * 15 + sample;
    this.selectAssimilationFrames(sample);
    const frame = this.assimilationModel ?? this.assets.frames[this.frameIndex]!;
    this.image.setPosition(position.x, groundY); this.contact.setPosition(position.x, groundY); this.glove.setPosition(position.x, groundY);
    const arm = this.attackIndex < 0 || this.wholeBodyAttack ? null : this.assimilationAttackArm ?? this.assets.attackArm[this.attackIndex]!;
    let wrist = frame.source.wrist;
    this.armOffsetX = this.armOffsetY = this.armDepthDelta = 0; this.armNativeDelta.fill(0);
    if (arm) {
      this.armOffsetX = Math.round(frame.source.shoulder[0] - arm.source.shoulder[0]);
      this.armOffsetY = Math.round(frame.source.shoulder[1] - arm.source.shoulder[1]);
      this.armDepthDelta = frame.source.shoulder[2] - arm.source.shoulder[2];
      for (let i = 0; i < 3; i++) this.armNativeDelta[i] = (frame.shoulder[i]! - arm.shoulder[i]!) * CAMERA.scale;
      wrist = arm.source.wrist;
    }
    const nativeWrist = (arm ?? frame).wrist;
    this.grip.x = position.x + (wrist[0] - 32 + this.armOffsetX) * DISPLAY_SCALE;
    this.grip.y = groundY + (wrist[1] - 66 + this.armOffsetY) * DISPLAY_SCALE;
    this.grip.z = (nativeWrist[2] * CAMERA.scale + this.armNativeDelta[2]) * DISPLAY_SCALE;
    const gx = Math.max(0,Math.min(63,Math.floor(wrist[0]+this.armOffsetX))), gy = Math.max(0,Math.min(79,Math.floor(wrist[1]+this.armOffsetY)));
    const body = arm ? this.assimilationBodyWithoutArm ?? this.assets.bodyWithoutArm[this.frameIndex]! : frame;
    this.weaponBehind = wrist[2] + this.armDepthDelta < body.depths[gy * 64 + gx]! - .03;
    this.weapon.setScale(.68*DISPLAY_SCALE).setPosition(this.grip.x, this.grip.y).setRotation(lastLightScreenHeading(frame.source.yaw) + (arm?.source.sweep ?? .55) + Math.PI / 2);
    if(frame.source.toolTip&&!arm){const tip=frame.source.toolTip;this.weapon.setRotation(Math.atan2(tip[1]-wrist[1],tip[0]-wrist[0])+Math.PI/2);this.weapon.setScale(Math.hypot(tip[0]-wrist[0],tip[1]-wrist[1])/20*DISPLAY_SCALE);}
    this.weapon.setDepth(this.groundDepth + (this.weaponBehind ? .08 : .14));
    this.lamp.x = position.x + frame.lamp[0] * DISPLAY_SCALE;
    this.lamp.y = groundY + frame.lamp[1] * DISPLAY_SCALE; this.lamp.z = frame.lamp[2] * DISPLAY_SCALE;
  }
  getLampPosition = (): Readonly<{ x: number; y: number; z: number }> => this.lamp;
  getAssimilationModelPose(): { yaw: number; phase: number | null; breath: number } {
    const source = this.assets.frames[this.frameIndex]!.source;
    return { yaw: source.yaw, phase: source.pose === 'walk' ? Number(source.phase) : null, breath: 0 };
  }
  /** A completed cache epoch is queried synchronously from the current pose.
   * Worker completion never advances movement or combat clocks. */
  setAssimilationModelSource(source: AssimilationModelFrameSource | null): void {
    if (this.destroyed || this.assimilationModelSource === source) return;
    this.assimilationModelSource = source;
    this.assimilationModel = this.assimilationBodyWithoutArm = this.assimilationAttackArm = null;
  }
  private selectAssimilationFrames(attackSample: number): void {
    this.wholeBodyAttack=false;
    const source = this.assimilationModelSource;
    if (source&&attackSample>=0){
      const base=this.assets.frames[this.frameIndex]!.source;
      const strike=source.getFrame({yaw:base.yaw,phase:null,breath:0,part:'strike',attackSample});
      if(strike){this.turnPresentation.select({yaw:base.yaw,phase:null,breath:0,part:'strike'},this.modelYaws,performance.now());this.assimilationModel=this.prepareModelFrame(strike);this.assimilationBodyWithoutArm=this.assimilationAttackArm=null;this.wholeBodyAttack=true;return;}
    }
    if (!source) {
      // The isolated single-frame study has no split body. Never combine a
      // complete rest arm with a second attack arm.
      if (attackSample >= 0) this.assimilationModel = null;
      return;
    }
    const live=this.assets.frames[this.frameIndex]!.source;
    const turn=this.turnPresentation.select({yaw:live.yaw,phase:live.pose==='walk'?Number(live.phase):null,breath:0,part:attackSample>=0?'strike':'body'},this.modelYaws,performance.now());
    if(turn.pose==='turn'&&attackSample<0){const stepped=source.getFrame(turn);if(stepped){this.assimilationModel=this.prepareModelFrame(stepped);this.assimilationBodyWithoutArm=this.assimilationAttackArm=null;return;}}
    if (this.assimilationLook.amount <= 0) {
      this.assimilationModel = this.assimilationBodyWithoutArm = this.assimilationAttackArm = null;
      return;
    }
    const base = this.assets.frames[this.frameIndex]!.source, pose = this.assimilationPose;
    pose.yaw = base.yaw; pose.pose = base.pose === 'walk' ? 'walk' : 'idle';
    pose.phase = base.pose === 'walk' ? Number(base.phase) : null; pose.breath = 0;
    pose.part = 'body'; pose.attackSample = undefined;
    const full = source.getFrame(pose);
    this.assimilationModel = full ? this.prepareModelFrame(full) : null;
    this.assimilationBodyWithoutArm = this.assimilationAttackArm = null;
    if (attackSample < 0) return;
    pose.part = 'withoutArm';
    const body = source.getFrame(pose);
    pose.part = 'arm'; pose.attackSample = attackSample; pose.phase = null; pose.breath = 0; pose.settle = 0;
    const arm = source.getFrame(pose);
    // Incomplete caches fall back to this exact live pose, never a stale one.
    if (!full || !body || !arm) { this.assimilationModel = null; return; }
    this.assimilationBodyWithoutArm = this.prepareModelFrame(body);
    this.assimilationAttackArm = this.prepareModelFrame(arm);
  }
  /** Compatibility hook for the isolated one-frame study. */
  setAssimilationModel(value: AssimilationModelFrame | null): void {
    if (!import.meta.env.DEV || this.destroyed) return;
    this.assimilationModel = value ? this.prepareModelFrame(value) : null;
  }
  private prepareModelFrame(value: AssimilationModelFrame): PreparedFrame {
    const cached = this.assimilationFrames.get(value.id);
    if (cached) {
      this.assimilationFrames.delete(value.id); this.assimilationFrames.set(value.id, cached);
      return cached;
    }
    const { albedo, normal, material, depth } = value;
    const offsets: number[] = [], pixels: number[] = [], glovePixels: number[] = [], roughness:number[]=[];
    const depths = new Float32Array(64 * 80).fill(-Infinity);
    for (let y = 0; y < 80; y++) for (let x = 0; x < 64; x++) {
      const j = (y * 64 + x) * 4;
      if (!albedo[j + 3]) continue;
      const d = (depth[j]! * 256 + depth[j + 1]!) / 256 - 80;
      depths[j / 4] = d;
      const point = unprojectLastLight(x + .5, y + .5, d, CAMERA, BASIS), p = lastLightToNative(point);
      const n = lastLightToNative([normal[j]! / 127.5 - 1, normal[j + 1]! / 127.5 - 1, normal[j + 2]! / 127.5 - 1]);
      offsets.push(j);roughness.push(material[j]!/255);
      pixels.push(p[0] * CAMERA.scale, p[1] * CAMERA.scale, p[2] * CAMERA.scale, ...n,
        albedo[j]!, albedo[j + 1]!, albedo[j + 2]!, material[j + 2]! / 255, material[j + 3]! / 255 * 2);
      if (Math.hypot(...point.map((v, i) => v - value.meta.wrist.world[i]!)) < .1) glovePixels.push(j / 4);
    }
    const screen = (socket: AssimilationModelFrame['meta']['wrist']): LightVector =>
      [socket.screen[0], socket.screen[1], socket.world.reduce((v, p, i) => v + p * BASIS.back[i]!, 0)];
    const lamp = lastLightToNative(value.meta.lamp);
    const frame: PreparedFrame = {
      source: { materialBaked:value.meta.materialBaked,toolTip:value.meta.toolTip?screen(value.meta.toolTip):undefined,key: `assimilation-${value.id}`, yawIndex: 0, yaw: value.meta.yaw,
        pose: value.meta.part === 'arm' ? 'attack' : value.meta.phase === null ? 'idle' : 'walk',
        phase: value.meta.phase ?? 0, rect: [0, 0, 64, 80], lampWorld: value.meta.lamp,
        wristWorld: value.meta.wrist.world, shoulderWorld: value.meta.shoulder.world,
        wrist: screen(value.meta.wrist), shoulder: screen(value.meta.shoulder), glovePixels, sweep: value.meta.sweep },
      offsets: new Uint16Array(offsets), pixels: new Float32Array(pixels), roughness:value.meta.materialBaked?new Float32Array(roughness):undefined, depths, contact: value.meta.feet ? new ImageData(jointContactPixels(value.meta.feet),64,80) : null,
      lamp: [lamp[0] * CAMERA.scale, lamp[1] * CAMERA.scale, lamp[2] * CAMERA.scale],
      wrist: lastLightToNative(value.meta.wrist.world), shoulder: lastLightToNative(value.meta.shoulder.world),
    };
    this.assimilationFrames.set(value.id, frame);
    if(!value.meta.materialBaked)this.prepareAssimilationSurface(frame);
    while (this.assimilationFrames.size > 64) {
      const oldest = this.assimilationFrames.keys().next().value!;
      const oldFrame = this.assimilationFrames.get(oldest)!;
      const oldSurface = this.assimilationSurfaces.get(oldFrame);
      if (oldSurface) this.assimilationMetrics.maskBytes -= oldSurface.pixels.byteLength;
      this.assimilationSurfaces.delete(oldFrame); this.assimilationFrames.delete(oldest);
    }
    return frame;
  }
  /** Presentation inputs only; their gameplay ownership stays with the scene. */
  setAssimilationLook(state: AssimilationLookState | null): void {
    if (this.destroyed) return;
    this.assimilationLook.set(state);
    if (!state || this.assimilationBasePrepared) return;
    getAssimilationLookPalettes();
    for (const frames of [this.assets.frames, this.assets.bodyWithoutArm, this.assets.attackArm])
      for (const frame of frames) this.prepareAssimilationSurface(frame);
    this.assimilationBasePrepared = true;
  }
  private prepareAssimilationSurface(frame: PreparedFrame): void {
    const backLength = Math.hypot(BASIS.back[0], BASIS.back[2]);
    const backX = BASIS.back[0] / backLength, backZ = BASIS.back[2] / backLength;
    const surface = new Uint8Array(frame.offsets.length * ASSIMILATION_SURFACE_STRIDE);
    const c = Math.cos(frame.source.yaw), s = Math.sin(frame.source.yaw), pixels = frame.pixels;
    for (let i = 0; i < frame.offsets.length; i++) {
      const p = i * 11, nx = pixels[p]! / CAMERA.scale, ny = pixels[p + 1]! / CAMERA.scale;
      const worldX = nx * BASIS.right[0] + ny * backX, worldZ = nx * BASIS.right[2] + ny * backZ;
      const localX = worldX * c - worldZ * s, localY = pixels[p + 2]! / CAMERA.scale, localZ = worldX * s + worldZ * c;
      const wrist = frame.source.wristWorld;
      const gripContact = (worldX - wrist[0]) ** 2 + (localY - wrist[1]) ** 2 + (worldZ - wrist[2]) ** 2 < ASSIMILATION_GRIP_CONTACT_RADIUS ** 2;
      writeAssimilationSurface(localX, localY, localZ, Math.max(pixels[p + 6]!, pixels[p + 7]!, pixels[p + 8]!),
        pixels[p + 10]!, surface, i * ASSIMILATION_SURFACE_STRIDE,
        gripContact);
    }
    this.assimilationSurfaces.set(frame, {
      pixels: surface,
      normalX: c * BASIS.right[0] - s * BASIS.right[2],
      normalY: c * backX - s * backZ,
    });
    this.assimilationMetrics.maskBytes += surface.byteLength;
    this.assimilationMetrics.preparedFrames++;
  }
  /** CPU render duration includes the original lighting and texture uploads. */
  getAssimilationLookMetrics(): Readonly<AssimilationLookMetrics> { return this.assimilationMetrics; }
  render(): void {
    if (this.destroyed) return;
    const measure = import.meta.env.DEV && this.assimilationLook.enabled, start = measure ? performance.now() : 0;
    if (measure) this.assimilationMetrics.changedPixels = 0;
    const original = this.assimilationModel ?? this.assets.frames[this.frameIndex]!;
    const arm = this.attackIndex < 0 || this.wholeBodyAttack ? null : this.assimilationAttackArm ?? this.assets.attackArm[this.attackIndex]!;
    const body = arm ? this.assimilationBodyWithoutArm ?? this.assets.bodyWithoutArm[this.frameIndex]! : original;
    this.output.data.fill(0); this.composedDepth.fill(-Infinity); this.composedArm.fill(0);
    this.drawFrame(body, 0, 0, 0, 0, 0, 0, false);
    if (arm) {
      this.drawFrame(arm, this.armOffsetX, this.armOffsetY,
        this.armNativeDelta[0], this.armNativeDelta[1], this.armNativeDelta[2], this.armDepthDelta, true);
    }
    this.texture.context.putImageData(this.output, 0, 0); this.texture.refresh();
    this.gloveOutput.data.fill(0);
    if (this.quality) {
      const source = arm ?? original;
      for (const i of source.source.glovePixels) {
        const x = i % 64 + (arm ? this.armOffsetX : 0), y = Math.floor(i / 64) + (arm ? this.armOffsetY : 0);
        if (x < 0 || x >= 64 || y < 0 || y >= 80) continue;
        const index = y*64+x;
        if (arm && !this.composedArm[index]) continue;
        for (let c=0;c<4;c++) this.gloveOutput.data[index*4+c]=this.output.data[index*4+c]!;
      }
    }
    this.gloveTexture.context.putImageData(this.gloveOutput,0,0); this.gloveTexture.refresh();
    const contactIndex = this.assimilationModel ? nearestLastLightYaw(lastLightScreenHeading(original.source.yaw), this.assets.headings) * 13
      + (original.source.pose === 'walk' ? 1 + Math.round(Number(original.source.phase) / (Math.PI * 2) * 12) % 12 : 0) : this.frameIndex;
    const contactFrame = original.contact?original:this.assets.frames[contactIndex]!;
    const contactKey=original.contact&&this.assimilationModel?-Number(original.source.key.slice(13))-1:contactIndex;
    if (this.previousContactFrame !== contactKey && contactFrame.contact) {
      this.contactTexture.context.putImageData(contactFrame.contact, 0, 0); this.contactTexture.refresh();
      this.previousContactFrame = contactKey;
    }
    this.rendered = true;
    if (measure) recordAssimilationLookTime(this.assimilationMetrics, start);
  }
  private drawFrame(frame:PreparedFrame, dx:number, dy:number, wx:number, wy:number, wz:number, depthDelta:number, arm:boolean):void {
    const pixels=frame.pixels,target=this.output.data;
    const look=this.assimilationLook;
    const surface=look.amount>0&&!frame.source.materialBaked?this.assimilationSurfaces.get(frame):undefined;
    for(let i=0;i<frame.offsets.length;i++) {
      const source=frame.offsets[i]!/4, x=source%64+dx,y=Math.floor(source/64)+dy;
      if(x<0||x>=64||y<0||y>=80)continue;
      const index=y*64+x,depth=frame.depths[source]!+depthDelta;
      if(depth<this.composedDepth[index]!)continue;
      this.composedDepth[index]=depth;this.composedArm[index]=arm?1:0;
      const p=i*11,out=index*4;
      let nx=pixels[p+3]!,ny=pixels[p+4]!,nz=pixels[p+5]!;
      if(surface){
        sampleAssimilationSurface(surface.pixels,i*ASSIMILATION_SURFACE_STRIDE,look,
          pixels[p+6]!,pixels[p+7]!,pixels[p+8]!,this.assimilationScratch);
        const relief=this.assimilationScratch[3]!;
        if(this.assimilationScratch[4]!>0){
          if (import.meta.env.DEV) this.assimilationMetrics.changedPixels++;
          nx+=surface.normalX*relief;ny+=surface.normalY*relief;
          const length=Math.hypot(nx,ny,nz);nx/=length;ny/=length;nz/=length;
        }
      }
      sampleWorldMaterialLight(this.lighting,this.image.x+(pixels[p]!+wx)*DISPLAY_SCALE,this.image.y+(pixels[p+1]!+wy)*DISPLAY_SCALE,(pixels[p+2]!+wz)*DISPLAY_SCALE,
        nx,ny,nz,true,this.light,frame.roughness?this.specularLight:undefined,frame.roughness?.[i]??1,this.viewDirection);
      const received=this.light[0]*.2126+this.light[1]*.7152+this.light[2]*.0722;
      const shadeGain=pixels[p+10]!>0?1:1+.28*Math.max(0,1-received/.8);
      for(let c=0;c<3;c++)target[out+c]=(surface?this.assimilationScratch[c]!:pixels[p+6+c]!)*(this.light[c]!*shadeGain*pixels[p+9]!+pixels[p+10]!)+(frame.roughness?this.specularLight[c]!*180:0);
      target[out+3]=255;
    }
  }
  setWeaponVisual(quality:CrowbarQuality|null,variant:CrowbarVariant='standard'):void {
    if(this.destroyed)return;
    this.quality=quality;this.variant=variant;
    this.weapon.setVisible(quality!==null);this.glove.setVisible(quality!==null);
    if(!quality){this.attackIndex=-1;return;}
    const key=`crowbar-held-${quality}-${variant}`;
    if(!this.scene.textures.exists(key)) {
      const pixels=renderCrowbarPixels(quality,variant,'world'),texture=this.scene.textures.createCanvas(key,32,32);
      if(!texture)throw new Error(`Cannot allocate ${key}`);
      const data=texture.context.createImageData(32,32);data.data.set(pixels.data);
      texture.context.putImageData(data,0,0);texture.refresh();texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.weapon.setTexture(key);
  }
  setWeaponAttackPose(pose:Readonly<WeaponAttackPose>):void {
    this.attackPose=pose;
    if (pose.phase === 'idle') { this.attackIndex = -1; this.assimilationAttackArm = this.assimilationBodyWithoutArm = null; }
  }
  getHitFlashImages():readonly Phaser.GameObjects.Image[] { return this.bodyImages; }
  getVisualBounds(out:Phaser.Geom.Rectangle):Phaser.Geom.Rectangle {
    this.image.getBounds(out);
    if(this.weapon.visible){this.weapon.getBounds(this.boundsScratch);Phaser.Geom.Rectangle.Union(out,this.boundsScratch,out);}
    return out;
  }
  /** The body is already lit in world space. Ground fog must not be applied
   * again at the projected head pixel. Only its opaque, solid-masked footprint
   * is erased; contact, terrain visibility and ground queries stay unchanged. */
  revealBody(visibility: { revealProjectedTerrain(image: Phaser.GameObjects.Image, strength: number): void }): void {
    if (this.rendered && !this.destroyed) { visibility.revealProjectedTerrain(this.image, 1); if(this.weapon.visible)visibility.revealProjectedTerrain(this.weapon,1); }
  }
  setGroundDepth(depth: number, floorDepth: number): void { this.groundDepth=depth;this.image.setDepth(depth + .1);this.glove.setDepth(depth+.15);this.weapon.setDepth(depth+(this.weaponBehind ? .08 : .14)); this.contact.setDepth(floorDepth); }
  getProbe(): Record<string, unknown> {
    const frame = this.assets.frames[this.frameIndex]!;
    return { ready: this.rendered && !this.destroyed, model: 'a', frame: frame.source.key, frameIndex: this.frameIndex,
      yaw: frame.source.yaw, pose: frame.source.pose, foot: { x: this.image.x, y: this.image.y, anchor: [32, 66] },
      lamp: { ...this.lamp }, oldBodyVisible: this.player.getSprite().visible, nativeScale: this.image.scaleX,
      weapon:{quality:this.quality,variant:this.variant,visible:this.weapon.visible,behind:this.weaponBehind},attackPhase:this.attackPose?.phase??'idle',attackFrame:this.attackIndex,gripAnchor:{...this.grip},hitFlash:this.image.tintFill,
      assimilation: { amount: this.assimilationLook.amount, frame: this.assimilationModel?.source.key ?? null,
        body: this.assimilationBodyWithoutArm?.source.key ?? null, arm: this.assimilationAttackArm?.source.key ?? null,
        preparedFrames: this.assimilationFrames.size },
      nativeLights: this.lighting.lights.length, masked: !!this.image.mask, contactMasked: !!this.contact.mask };
  }
  destroy(): void {
    if (this.destroyed) return; this.destroyed = true;
    this.image.destroy(); this.contact.destroy();this.weapon.destroy();this.glove.destroy();
    this.scene.textures.remove(this.gloveTexture.key);
    this.scene.textures.remove(this.texture.key); this.scene.textures.remove(this.contactTexture.key);
    this.assimilationSurfaces.clear();
    this.assimilationFrames.clear(); this.assimilationModelSource = null;
    this.assimilationMetrics.maskBytes = 0;
  }
}
