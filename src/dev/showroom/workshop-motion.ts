import * as T from 'three';
import type { Exhibit, PoseTake } from './catalog';
import type { Studio } from './studio';
import { drawTrace, studyFps, type WeaponStudy } from './weapon-study';
import type { HammerVersion } from './hammer-take';
import { speedPlot } from './speed-plot';
import { gripInspection } from './grip/inspection';
import type { Hand } from './grip/controller';

const control = <E extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as E;
const pressed = (id: string) => control(id).getAttribute('aria-pressed') === 'true';
const press = (id: string, on: boolean) => control(id).setAttribute('aria-pressed', String(on));

type WeaponTake = WeaponStudy['takes'][number];
function strikeAt(take: WeaponTake, ms: number) {
  let i = 0;
  while (i + 1 < take.strikes.length && ms >= take.strikes[i + 1]!.start - 1e-6) i++;
  return i;
}

// Align windup, planted frames and recovery separately. A strike ends at
// the next handoff, which need not be halfway through a two-stroke take.
function boundaries(take: WeaponTake, index: number) {
  const s = take.strikes[index]!;
  return [s.start, s.at, s.at + s.hold, take.strikes[index + 1]?.start ?? take.seconds * 1000] as const;
}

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
  return { ctx, w, h };
}

export function motionTools(studio: Studio) {
  const clip = control<HTMLSelectElement>('clip'),
    speed = control<HTMLSelectElement>('speed');
  const timeline = control<HTMLInputElement>('timeline'),
    overlay = control<HTMLCanvasElement>('joints');
  const comboTools = control<HTMLDivElement>('combo-tools');
  const hitButtons = Array.from(comboTools.querySelectorAll<HTMLButtonElement>('.tabs button'));
  const comboRate = control<HTMLSelectElement>('combo-rate');
  const strokeNames = ['正手', '反手', '过顶'];
  let hits = [true, true, true];
  let player: ClipPlayer | PosePlayer | undefined;
  let joints: ReturnType<typeof skeleton> = new Map();
  const empty: typeof joints = new Map();
  let study: WeaponStudy | undefined;
  let fps = 30;
  const studyControls = ['strike-info', 'strike-cues', 'strike-marks', 'trace', 'arm-side', 'arm-only', 'expand', 'hand-tools'];
  const main = document.querySelector('main')!;
  const velocities = speedPlot(seek);
  const inspector = gripInspection(studio);
  const versions = [
    [0, 'hammer-game'], [1, 'hammer-draft'], [2, 'hammer-heavy'], [3, 'hammer-drive'],
    [4, 'hammer-release'], [5, 'hammer-grip'], [6, 'hammer-sink'], [7, 'hammer-forehand'],
    [8, 'hammer-backhand'], [9, 'hammer-pair'], [10, 'hammer-triple'],
  ] as const;
  const cycling = () => study?.takes[0].version === 10 && pressed('combo-loop');
  // The isolated return starts across the body and ends at idle. Repeating
  // that take would jump between the two poses on every playback.
  let previousRepeat: boolean | undefined;
  let ended = false;
  function restoreRepeat() {
    if (previousRepeat !== undefined) press('repeat', previousRepeat);
    previousRepeat = undefined;
  }
  function chooseVersion(draft: HammerVersion) {
    if (!study) return;
    if (!study.hasDraft && draft !== 5) draft = 0;
    ended = false;
    restoreRepeat();
    if (draft === 8) {
      previousRepeat = pressed('repeat');
      press('repeat', false);
    }
    const combo = draft >= 9;
    study.selectDraft(draft, combo ? {
      hits: hits.slice(0, draft === 10 ? 3 : 2), rate: Number(comboRate.value),
      loop: draft === 10 && pressed('combo-loop'),
    } : undefined);
    clip.replaceChildren(...study.takes.map(t => new Option(t.name, String(t.slot))));
    clip.hidden = combo;
    comboTools.hidden = !combo;
    control('combo-loop').hidden = draft !== 10;
    if (combo) hitButtons.forEach((button, i) => {
      button.hidden = i >= study!.takes[0].strikes.length;
      button.textContent = strokeNames[i]! + (hits[i] ? '命中' : '挥空');
      press(button.id, hits[i]!);
    });
    control('hammer-strokes').hidden = !study.hasDraft;
    control('hammer-combos').hidden = !study.hasDraft;
    versions.forEach(([i, id]) => {
      control(id).hidden = !study!.hasDraft && i !== 0 && i !== 5;
      press(id, i === draft);
    });
    control('hammer-grip').textContent = study.hasDraft ? 'V5 · 动态握持' : '动态握持';
    control('trace').textContent = combo ? '锤面 / 羊角轨迹' : draft === 8 ? '羊角轨迹' : study.traceName;
    control('velocity').hidden = !study.hasDraft;
  }
  function compare(draft: HammerVersion, reconfigure = false) {
    if (!study || !(player instanceof PosePlayer)) return;
    const old = study.takes[clip.selectedIndex]!;
    if (!reconfigure && draft === old.version) return;
    const replay = ended && (old.version >= 8 || draft >= 8);
    const ms = player.time * 1000;
    const i = strikeAt(old, ms);
    const before = old.strikes[i]!;
    chooseVersion(draft);
    // Single strikes use stable clip IDs. Match the selected hit or miss
    // and align the solo backhand and overhead to their place in the combo.
    const slot = old.version >= 9 ? (!before.hit ? 1 : comboRate.value === '1.25' ? 3 : 0) : old.slot;
    const index = study.takes.findIndex(t => t.slot === slot);
    clip.selectedIndex = draft >= 9 ? 0 : index >= 0 ? index : before.hit ? 0 : 1;
    player.switch(clip.selectedIndex);
    const take = study.takes[clip.selectedIndex]!;
    if (replay) running(true);
    else {
      let j = Math.min(i, take.strikes.length - 1);
      if (old.version === 8 && draft >= 9) j = 1;
      if (old.version === 6 && draft === 10) j = 2;
      const from = boundaries(old, i), to = boundaries(take, j);
      const k = ms <= from[1] + 1e-6 ? 0 : ms < from[2] ? 1 : 2;
      const t = T.MathUtils.clamp((ms - from[k]) / (from[k + 1]! - from[k]), 0, 1);
      player.seek(T.MathUtils.lerp(to[k], to[k + 1]!, t) / 1000);
    }
    cues();
    timecode();
  }
  for (const [version, id] of versions) control(id).onclick = () => compare(version);
  function updateCombo() {
    if (study && study.takes[0].version >= 9) compare(study.takes[0].version, true);
  }
  hitButtons.forEach((button, i) => button.onclick = () => {
    hits[i] = !hits[i];
    updateCombo();
  });
  comboRate.onchange = updateCombo;
  control('combo-loop').onclick = () => {
    press('combo-loop', !pressed('combo-loop'));
    if (pressed('combo-loop')) press('repeat', true);
    updateCombo();
  };
  function graph() {
    const angles = pressed('angles');
    velocities.show(angles || pressed('velocity') ? study?.takes[clip.selectedIndex] : undefined, player?.time, angles);
  }
  for (const id of ['velocity', 'angles']) control(id).onclick = () => {
    press(id, !pressed(id));
    press(id === 'velocity' ? 'angles' : 'velocity', false);
    graph();
  };
  function focus(side?: Hand, inner = false) {
    studio.spinning = false;
    press('turn', false);
    inspector.focus(side, inner);
    study?.closeUp(side);
    control('trace').disabled = side === 'L';
    control('strike-pad').disabled = !!side || pressed('arm-only');
    control('arm-only').disabled = !!side;
    if (study) timecode();
  }
  control('focus-right').onclick = () => focus(inspector.side === 'R' ? undefined : 'R');
  control('focus-left').onclick = () => focus(inspector.side === 'L' ? undefined : 'L');
  control('contacts').onclick = () => {
    inspector.contacts(!pressed('contacts'));
    bones(pressed('bones'));
    if (study) inspector.measure(study);
  };
  control('strike-pad').onclick = () => {
    const on = !pressed('strike-pad');
    press('strike-pad', on);
    study?.togglePad(on);
  };
  function expand(on: boolean) {
    main.classList.toggle('focus', on);
    control('expand').textContent = on ? '退出放大' : '放大视图';
  }
  control('expand').onclick = () => expand(!main.classList.contains('focus'));
  control('arm-elbow').onclick = () => {
    focus();
    studio.inspectElbow();
  };
  const sideYaw = Math.PI / 2, sidePitch = .1;
  control('arm-side').onclick = () => {
    focus();
    // The neutral pose misses both ends of the overhead arc. Include the
    // full miss even for a hit, so changing clips keeps the same scale.
    let sweep: T.Box3 | undefined;
    if (study?.hasDraft && player && study.takes[0].version >= 2) {
      sweep = new T.Box3();
      const miss = study.takes[1] ?? study.takes[0];
      for (const { p } of miss.trace(0)) sweep.expandByPoint(p);
      player.seek(player.time);
    }
    studio.reset(sideYaw, sidePitch, sweep);
  };
  function isolate(on: boolean) {
    press('arm-only', on);
    control('strike-pad').disabled = on;
    study?.isolate(on);
  }
  control('arm-only').onclick = () => isolate(!pressed('arm-only'));
  function resetView() {
    if (study) {
      focus();
      isolate(false);
    }
    studio.reset();
  }
  function running(on: boolean, completed = false) {
    ended = completed;
    studio.running = on;
    control('play').textContent = on ? '暂停' : '播放';
  }
  function timecode() {
    if (!player) return;
    timeline.max = String(player.duration);
    timeline.value = String(player.time);
    if (study) {
      const ms = player.time * 1000;
      velocities.update(ms);
      inspector.measure(study);
      const take = study.takes[clip.selectedIndex]!;
      const { strikes } = take;
      const i = strikeAt(take, ms);
      const s = strikes[i]!;
      let phase = s.hit ? '命中回收' : '挥空回收';
      if (ms < s.at - 1e-6) {
        if (take.version >= 9) phase = i === 2 ? '过顶重砸' : s.claw ? '反手回击' : '正手斜砸';
        else if (ms < (peak ?? Infinity)) phase = '起手';
        else phase = s.claw ? '反手回击' : take.version === 7 ? '斜砸' : '下砸';
      } else if (ms < s.at + s.hold - 1e-6) phase = '命中停顿';
      else if (take.version >= 9 && i + 1 < strikes.length) phase = '随挥接续';
      else if (cycling()) phase = '接第一击';
      else if (follow !== undefined && ms <= follow) phase = s.claw ? '向右随挥' : '向左随挥';
      else if (player.time >= player.duration) phase = '复位';
      control('strike-phase').textContent = (strikes.length > 1 ? '第 ' + (i + 1) + ' 击 · ' : '') + phase;
      const side = inspector.side ?? 'R';
      const { angle, aboveShoulder } = study.elbowPose(side);
      control('elbow-angle').textContent = (side === 'R' ? '右肘 ' : '左肘 ') + angle.toFixed(1) + '°';
      const height = control('elbow-height');
      height.hidden = !study.hasDraft || !!inspector.side || !pressed('bones');
      if (!height.hidden) height.textContent = Math.abs(aboveShoulder) < .05 ? '肘与肩齐平'
        : (aboveShoulder > 0 ? '肘高于肩 ' : '肘低于肩 ') + Math.abs(aboveShoulder).toFixed(1) + ' cm';
      const frame = Math.floor(player.time * fps + 1e-6);
      const label = 'F' + frame + '  ·  ' + ms.toFixed(1) + ' / ' + Math.round(player.duration * 1000) + ' ms';
      control('timecode').textContent = label;
      timeline.setAttribute('aria-valuetext', label);
      return;
    }
    control('timecode').textContent = player.time.toFixed(2) + ' / ' + player.duration.toFixed(2) + ' s';
  }
  let peak: number | undefined, follow: number | undefined;
  function cues() {
    if (!study || !player) return;
    const take = study.takes[clip.selectedIndex]!;
    const { strikes, seconds } = take;
    graph();
    control('strike-pad').hidden = !take.withPad;
    control('strike-align').hidden = take.withPad;
    const controls = control('strike-cues'), marks = control('strike-marks');
    controls.replaceChildren();
    marks.replaceChildren();
    function add(label: string, ms: number) {
      const button = document.createElement('button');
      const stamp = document.createElement('span');
      const name = label.replace(/约$/, '');
      stamp.textContent = label.slice(name.length) + ' ' + Number(ms.toFixed(2)) + ' ms';
      button.title = name + stamp.textContent;
      button.append(name, stamp);
      button.onclick = () => seek(ms / 1000);
      controls.append(button);
    }
    add('起点', 0);
    const marks3d = take.landmarks(player.time);
    peak = marks3d?.peak;
    follow = marks3d?.follow;
    if (marks3d) {
      const events = [{ label: take.version === 8 ? '羊角最低约' : '锤头最高约', ms: marks3d.peak }];
      if (marks3d.reentry !== undefined) events.push({ label: '入画约', ms: marks3d.reentry });
      if (pressed('bones')) events.push(...marks3d.crests);
      for (const event of events.sort((a, b) => a.ms - b.ms)) add(event.label, event.ms);
    }
    for (const [i, s] of strikes.entries()) {
      const prefix = take.version >= 9 ? (i + 1) + ' ' : '';
      add(prefix + (s.hit ? '命中' : '挥空'), s.at);
      if (s.hold) add(prefix + '停顿结束', s.at + s.hold);
      const mark = document.createElement('i');
      mark.style.left = (s.at / 1000 / seconds) * 100 + '%';
      mark.style.width = (s.hold / 1000 / seconds) * 100 + '%';
      marks.append(mark);
    }
    if (follow !== undefined) add(take.version === 8 ? '随挥最右约' : '随挥最左约', follow);
    if (cycling()) add('接第一击', seconds * 1000);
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
    if (!player) return;
    const t = cycling() && player.time === 0 ? player.duration : player.time;
    seek((Math.ceil(t * fps - 1e-6) - 1) / fps);
  };
  control('next').onclick = () => {
    if (!player) return;
    const t = cycling() && player.time >= player.duration ? 0 : player.time;
    seek((Math.floor(t * fps + 1e-6) + 1) / fps);
  };
  timeline.onpointerdown = () => running(false);
  timeline.oninput = () => seek(timeline.valueAsNumber);
  function shortcut(e: KeyboardEvent) {
    if (!study || e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
        (e.target instanceof HTMLInputElement && e.target !== timeline) ||
        e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return false;
    if (e.key === 'ArrowLeft') control('previous').click();
    else if (e.key === 'ArrowRight') control('next').click();
    else if (e.key === ' ' && (!(e.target instanceof HTMLButtonElement) || e.target.closest('#model-tools, #hand-tools, #grip-readout'))) {
      if (!e.repeat) control('play').click();
    } else if (e.key === 'Escape' && main.classList.contains('focus')) expand(false);
    else return false;
    e.preventDefault();
    return true;
  }
  for (const id of ['repeat', 'blend']) control(id).onclick = () => press(id, !pressed(id));
  function bones(on: boolean) {
    press('bones', on);
    overlay.hidden = !on && !pressed('trace') && !pressed('contacts');
  }
  control('bones').onclick = () => {
    bones(!pressed('bones'));
    cues();
    if (study) timecode();
  };
  control('trace').onclick = () => {
    press('trace', !pressed('trace'));
    bones(pressed('bones'));
  };
  function clear() {
    restoreRepeat();
    if (player instanceof ClipPlayer) player.dispose();
    player = undefined;
    joints.clear();
    study = undefined;
    if (inspector.side) focus();
    inspector.contacts(false);
    velocities.show();
    control('arm-elbow').hidden = true;
    control('hammer-versions').hidden = true;
    comboTools.hidden = true;
    expand(false);
    press('trace', false);
    timeline.removeAttribute('aria-valuetext');
    control('eye-frame').hidden = true;
    for (const id of studyControls) control(id).hidden = true;
    control('step-keys').textContent = '使用 ← → 键切换阶段';
    control('reset').textContent = '复位';
    bones(false);
    control('bones').hidden = control('motion').hidden = true;
    clip.onchange = null;
  }
  function select(entry: Exhibit, showBones: boolean, bookmark?: URLSearchParams, weapon?: WeaponStudy) {
    study = weapon;
    control('hammer-versions').hidden = !study;
    control('arm-elbow').hidden = !study?.hasDraft;
    const requested = Number(bookmark?.get('draft'));
    const pattern = bookmark?.get('hits') ?? '';
    const valid = requested === 10 ? /^[01]{3}$/.test(pattern) : requested === 9 && /^[01]{2}$/.test(pattern);
    hits = strokeNames.map((_, i) => !valid || pattern[i] !== '0');
    press('combo-loop', requested === 10 && bookmark?.get('loop') === '1');
    comboRate.value = String(Number(bookmark?.get('rate')));
    if (!comboRate.value) comboRate.value = '1';
    chooseVersion(versions.find(([v]) => v === requested)?.[0] ?? 0);
    const version = study?.takes[0].version ?? 0;
    const graph = bookmark?.get('velocity');
    const angles = bookmark?.get('angles');
    const cleanStart = version >= 7;
    press('angles', !!study && (angles === '1' || (angles == null && !cleanStart && version >= 5 && graph == null)));
    press('velocity', !pressed('angles') && !!study?.hasDraft && (graph === '1' || (graph == null && !cleanStart && version >= 3)));
    inspector.contacts(!!study && bookmark?.get('contacts') === '1');
    press('strike-pad', bookmark?.get('pad') !== '0');
    study?.togglePad(pressed('strike-pad'));
    fps = study ? studyFps : 30;
    control('previous').title = '上一帧（按 ' + fps + ' 帧/秒采样）';
    control('next').title = '下一帧（按 ' + fps + ' 帧/秒采样）';
    if (study) {
      for (const id of studyControls) control(id).hidden = false;
      expand(bookmark?.get('focus') === '1');
      control('step-keys').textContent = '← → 逐帧 · 空格播放或暂停';
      control('reset').textContent = '回到第一人称';
      press('trace', bookmark?.get('trace') === '1');
    }
    const { motion } = entry;
    const clips = motion?.clips.filter((c) => c.duration > 0 && Number.isFinite(c.duration)) ?? [];
    if (motion && clips.length) player = new ClipPlayer(motion.root, clips);
    else if (entry.tick && entry.previewSeconds) {
      player = new PosePlayer(entry);
      player.seek(study ? 0 : 0.7);
    }
    // Never apply the catalog's default animation on top of an explicitly selected clip.
    const preview = { ...entry, tick: player ? undefined : entry.tick };
    if (!study) {
      const names =
        player instanceof PosePlayer && entry.takes?.length
          ? ['连续演示', ...entry.takes.map((take) => take.name)]
          : clips.map((c, i) => c.name || '动作 ' + (i + 1));
      clip.replaceChildren(...names.map((n, i) => new Option(n, String(i))));
      clip.hidden = !clip.options.length;
    }
    clip.onchange = () => {
      const index = clip.selectedIndex;
      if (player instanceof ClipPlayer) player.switch(index, studio.running && pressed('blend'));
      else if (player instanceof PosePlayer) {
        const time = player.time;
        player.switch(index);
        if (study?.takes[0].version === 8 && ended) running(true);
        else if (study && !studio.running) player.seek(time);
      }
      cues();
      timecode();
    };
    joints = skeleton(entry.roots, entry.pivots);
    control('bones').hidden = !joints.size;
    control('bones').textContent = (entry.pivots ? '关节 · ' : '骨架 · ') + joints.size;
    if (study) for (const tip of study.shoulders) joints.set(tip, new T.Vector3());
    bones(showBones && !!joints.size && !cleanStart);
    speed.value = study && !study.takes[0].version ? '0.25' : '1';
    if (version >= 9) {
      if (bookmark?.has('repeat')) press('repeat', bookmark.get('repeat') === '1');
      else if (cycling()) press('repeat', true);
      speed.value = bookmark?.get('speed') ?? '1';
      if (!speed.value) speed.value = '1';
    }
    for (const id of ['previous', 'next', 'repeat', 'scrub']) control(id).hidden = !player;
    control('blend').hidden = !player || clips.length < 2;
    const canPlay = !!(player || preview.tick);
    control('motion').hidden = !canPlay;
    control('play').disabled = !canPlay;
    running(canPlay);
    // Frame the same initial pose even when a link opens halfway through a sit or stride.
    studio.select(preview);
    if (study) isolate(bookmark?.get('rightOnly') === '1');
    if (study && bookmark?.get('side') === '1') control('arm-side').click();
    else if (study?.hasDraft && bookmark?.get('elbow') === '1') studio.inspectElbow();
    if (bookmark?.has('bones') && joints.size) bones(bookmark.get('bones') === '1');
    if (player && bookmark) {
      const slot = Number(bookmark.get('clip'));
      const index = Array.from(clip.options).findIndex(o => Number(o.value) === slot);
      if (index > 0) {
        clip.selectedIndex = index;
        player.switch(index, false);
      }
      const at = Number(bookmark.get('at'));
      if (bookmark.has('at') && Number.isFinite(at)) seek(at);
    }
    const hand = bookmark?.get('hand');
    if (study && (hand === 'R' || hand === 'L')) focus(hand, bookmark?.get('palm') === '1');
    cues();
    timecode();
  }
  function bookmark(params: URLSearchParams) {
    if (joints.size) params.set('bones', pressed('bones') ? '1' : '0');
    if (study && pressed('trace')) params.set('trace', '1');
    if (study && pressed('arm-only')) params.set('rightOnly', '1');
    if (study?.hasDraft && studio.atElbow) params.set('elbow', '1');
    if (study && !inspector.side && Math.abs(studio.orbit.getAzimuthalAngle() - sideYaw) < 1e-5 &&
        Math.abs(studio.orbit.getPolarAngle() - (Math.PI / 2 - sidePitch)) < 1e-5) params.set('side', '1');
    if (study?.takes[0].version) params.set('draft', String(study.takes[0].version));
    if (study?.hasDraft && !pressed('strike-pad')) params.set('pad', '0');
    if (study?.hasDraft) params.set('velocity', pressed('velocity') ? '1' : '0');
    if (study) {
      inspector.bookmark(params);
      if (main.classList.contains('focus')) params.set('focus', '1');
      params.set('angles', pressed('angles') ? '1' : '0');
      if (study.takes[0].version >= 9) {
        params.set('hits', study.takes[0].strikes.map(s => Number(s.hit)).join(''));
        if (study.takes[0].version === 10) params.set('loop', cycling() ? '1' : '0');
        params.set('rate', comboRate.value);
        params.set('repeat', pressed('repeat') ? '1' : '0');
        params.set('speed', speed.value);
      }
    }
    if (!player) return;
    if (!clip.hidden) params.set('clip', clip.value);
    if (!studio.running) params.set('at', String(player.time));
  }
  function draw(dt: number) {
    const delta = dt * Number(speed.value);
    if (player && studio.running) {
      player.advance(delta, pressed('repeat'));
      if (player.time >= player.duration) running(false, true);
      timecode();
    }
    if (study) inspector.follow(study, dt);
    studio.draw(player ? dt : delta);
    if (study) control('eye-frame').hidden = !studio.atPlayerEye;
    if (!overlay.hidden) {
      const { ctx, w, h } = project(pressed('bones') ? joints : empty, studio, overlay);
      if (study && player && pressed('trace') && inspector.side !== 'L') drawTrace(ctx, studio.camera, w, h, study, clip.selectedIndex, player.time);
      if (study) inspector.draw(ctx, w, h, study);
    }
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
  return { select, clear, draw, snapshot, bookmark, shortcut, resetView,
    get draft() { return study?.takes[0].version; },
  };
}
