import * as T from 'three';
import type { Exhibit, PoseTake } from './catalog';
import type { Studio } from './studio';

const control = <E extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as E;
const pressed = (id: string) => control(id).getAttribute('aria-pressed') === 'true';
const press = (id: string, on: boolean) => control(id).setAttribute('aria-pressed', String(on));

// Run clips on an explicit clock so the final sample, paused seeks and blends
// don't depend on the mixer's internal loop counter. GLB has key times, no standard FPS.
class ClipPlayer {
  private mixer: T.AnimationMixer;
  private active: T.AnimationAction;
  private outgoing?: T.AnimationAction;
  private fade = 0;
  time = 0;
  constructor(
    root: T.Object3D,
    private clips: T.AnimationClip[],
  ) {
    this.mixer = new T.AnimationMixer(root);
    this.active = this.action(0);
    this.seek(0);
  }
  get duration() {
    return this.active.getClip().duration;
  }
  private action(index: number) {
    const a = this.mixer.clipAction(this.clips[index]!).reset().play();
    a.paused = true;
    return a;
  }
  private finishBlend() {
    this.outgoing?.stop();
    this.outgoing = undefined;
    this.active.setEffectiveWeight(1);
  }
  switch(index: number, blend: boolean) {
    this.finishBlend();
    if (blend) {
      this.outgoing = this.active;
      this.fade = 0;
    } else this.active.stop();
    this.active = this.action(index);
    this.time = 0;
    this.advance(0, false);
  }
  seek(time: number) {
    this.finishBlend();
    this.time = this.active.time = T.MathUtils.clamp(time, 0, this.duration);
    this.mixer.update(0);
  }
  advance(dt: number, loop: boolean) {
    const tick = (time: number, d: number) => (loop ? (time + dt) % d : Math.min(time + dt, d));
    this.time = this.active.time = tick(this.time, this.duration);
    if (this.outgoing) {
      this.fade = Math.min(1, this.fade + dt / Math.min(this.duration, 0.25));
      this.outgoing.time = tick(this.outgoing.time, this.outgoing.getClip().duration);
      this.outgoing.setEffectiveWeight(1 - this.fade);
      this.active.setEffectiveWeight(this.fade);
      if (this.fade === 1) this.finishBlend();
    }
    this.mixer.update(0);
  }
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}

// A scene pose can be sampled without baking a second, possibly different
// animation. The clip and the sampled clock share transport controls.
class PosePlayer {
  time = 0;
  private take?: PoseTake;
  constructor(private readonly entry: Exhibit) {}
  get duration() {
    return this.take?.seconds ?? this.entry.previewSeconds!;
  }
  switch(index: number) {
    this.take = this.entry.takes?.[index - 1];
    this.seek(0);
  }
  private sample(time: number, dt: number) {
    if (this.take) this.take.sample(time);
    else this.entry.tick!(time, dt);
  }
  seek(time: number) {
    this.time = T.MathUtils.clamp(time, 0, this.duration);
    this.sample(this.time, 0);
  }
  advance(dt: number, loop: boolean) {
    this.time = loop ? (this.time + dt) % this.duration : Math.min(this.duration, this.time + dt);
    this.sample(this.time, dt);
  }
}

export function skeleton(roots: T.Object3D[], pivots: T.Object3D[] = []) {
  const joints = new Set<T.Object3D>(pivots);
  for (const root of roots)
    root.traverseVisible((o) => {
      if (o instanceof T.Bone) joints.add(o);
      // A detached detail may share a much larger skeleton. When the
      // exhibit supplies pivots, only infer bones inside the shown subtree.
      if (!pivots.length && o instanceof T.SkinnedMesh) for (const b of o.skeleton.bones) joints.add(b);
    });
  return new Map(Array.from(joints, (b) => [b, new T.Vector3()] as const));
}

// Project actual joint origins after the studio renders the pose, including when paused.
export function project(joints: ReturnType<typeof skeleton>, studio: Studio, canvas: HTMLCanvasElement) {
  const view = studio.renderer.domElement;
  if (canvas.width !== view.width || canvas.height !== view.height) {
    canvas.width = view.width;
    canvas.height = view.height;
  }
  const ctx = canvas.getContext('2d')!;
  const d = studio.renderer.getPixelRatio();
  const w = canvas.width / d,
    h = canvas.height / d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const [b, p] of joints) {
    p.setFromMatrixPosition(b.matrixWorld).project(studio.camera);
    for (let parent: T.Object3D | null = b; parent; parent = parent.parent)
      if (!parent.visible) {
        p.z = 2;
        break;
      }
    p.x = ((p.x + 1) * w) / 2;
    p.y = ((1 - p.y) * h) / 2;
  }
  ctx.beginPath();
  for (const [b, p] of joints) {
    const q = b.parent && joints.get(b.parent);
    if (!q || Math.abs(p.z) > 1 || Math.abs(q.z) > 1) continue;
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#10252ded';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#7fffe0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = '#10252d';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#ffcf87';
  for (const [b, p] of joints) {
    if (Math.abs(p.z) > 1) continue;
    const q = b.parent && joints.get(b.parent);
    const radius = q ? T.MathUtils.clamp(Math.hypot(p.x - q.x, p.y - q.y) * 0.16, 1.8, 4) : 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function motionTools(studio: Studio) {
  const clip = control<HTMLSelectElement>('clip'),
    speed = control<HTMLSelectElement>('speed');
  const timeline = control<HTMLInputElement>('timeline'),
    overlay = control<HTMLCanvasElement>('joints');
  let player: ClipPlayer | PosePlayer | undefined;
  let joints: ReturnType<typeof skeleton> = new Map();
  function running(on: boolean) {
    studio.running = on;
    control('play').textContent = on ? '暂停' : '播放';
  }
  function timecode() {
    if (!player) return;
    timeline.max = String(player.duration);
    timeline.value = String(player.time);
    control('timecode').textContent = player.time.toFixed(2) + ' / ' + player.duration.toFixed(2) + ' s';
  }
  function seek(t: number) {
    running(false);
    player?.seek(t);
    timecode();
  }
  control('play').onclick = () => {
    if (!studio.running && player && player.time >= player.duration) player.seek(0);
    running(!studio.running);
  };
  control('previous').onclick = () => {
    if (player) seek((Math.ceil(player.time * 30 - 1e-6) - 1) / 30);
  };
  control('next').onclick = () => {
    if (player) seek((Math.floor(player.time * 30 + 1e-6) + 1) / 30);
  };
  timeline.oninput = () => seek(timeline.valueAsNumber);
  for (const id of ['repeat', 'blend']) control(id).onclick = () => press(id, !pressed(id));
  function bones(on: boolean) {
    overlay.hidden = !on;
    press('bones', on);
  }
  control('bones').onclick = () => bones(overlay.hidden);
  function clear() {
    if (player instanceof ClipPlayer) player.dispose();
    player = undefined;
    joints.clear();
    bones(false);
    control('bones').hidden = control('motion').hidden = true;
    clip.onchange = null;
  }
  function select(entry: Exhibit, showBones: boolean, bookmark?: URLSearchParams) {
    const { motion } = entry;
    const clips = motion?.clips.filter((c) => c.duration > 0 && Number.isFinite(c.duration)) ?? [];
    if (motion && clips.length) player = new ClipPlayer(motion.root, clips);
    else if (entry.tick && entry.previewSeconds) {
      player = new PosePlayer(entry);
      player.seek(0.7);
    }
    // Never apply the catalog's default animation on top of an explicitly selected clip.
    const preview = { ...entry, tick: player ? undefined : entry.tick };
    const names =
      player instanceof PosePlayer && entry.takes?.length
        ? ['连续演示', ...entry.takes.map((take) => take.name)]
        : clips.map((c, i) => c.name || '动作 ' + (i + 1));
    clip.replaceChildren(...names.map((n, i) => new Option(n, String(i))));
    clip.hidden = !names.length;
    clip.onchange = () => {
      const index = clip.selectedIndex;
      if (player instanceof ClipPlayer) player.switch(index, studio.running && pressed('blend'));
      else if (player instanceof PosePlayer) player.switch(index);
      timecode();
    };
    joints = skeleton(entry.roots, entry.pivots);
    control('bones').hidden = !joints.size;
    control('bones').textContent = (entry.pivots ? '关节 · ' : '骨架 · ') + joints.size;
    bones(showBones && !!joints.size);
    speed.value = '1';
    for (const id of ['previous', 'next', 'repeat', 'scrub']) control(id).hidden = !player;
    control('blend').hidden = !player || clips.length < 2;
    const canPlay = !!(player || preview.tick);
    control('motion').hidden = !canPlay;
    control('play').disabled = !canPlay;
    running(canPlay);
    // Frame the same initial pose even when a link opens halfway through a sit or stride.
    studio.select(preview);
    if (bookmark?.has('bones') && joints.size) bones(bookmark.get('bones') === '1');
    if (player && bookmark) {
      const index = Number(bookmark.get('clip'));
      if (Number.isInteger(index) && index > 0 && names[index]) {
        clip.selectedIndex = index;
        player.switch(index, false);
      }
      const at = Number(bookmark.get('at'));
      if (bookmark.has('at') && Number.isFinite(at)) seek(at);
    }
    timecode();
  }
  function bookmark(params: URLSearchParams) {
    if (joints.size) params.set('bones', overlay.hidden ? '0' : '1');
    if (!player) return;
    if (!clip.hidden) params.set('clip', clip.value);
    if (!studio.running) params.set('at', String(player.time));
  }
  function draw(dt: number) {
    const delta = dt * Number(speed.value);
    if (player && studio.running) {
      player.advance(delta, pressed('repeat'));
      if (player.time >= player.duration) running(false);
      timecode();
    }
    studio.draw(player ? dt : delta);
    if (!overlay.hidden) project(joints, studio, overlay);
  }
  function snapshot() {
    draw(0);
    const view = studio.renderer.domElement;
    if (overlay.hidden) return view;
    const canvas = document.createElement('canvas');
    canvas.width = view.width;
    canvas.height = view.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(view, 0, 0);
    ctx.drawImage(overlay, 0, 0);
    return canvas;
  }
  function focusJoints(entry: Exhibit, names: Set<string>) {
    joints = skeleton(entry.roots, entry.pivots);
    for (const bone of joints.keys()) if (!names.has(bone.name)) joints.delete(bone);
    control('bones').textContent = '骨架 · ' + joints.size;
  }
  return { select, clear, draw, snapshot, bookmark, focusJoints };
}
