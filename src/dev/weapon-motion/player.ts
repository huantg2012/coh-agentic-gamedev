import * as T from 'three';
import { PosePlayer, skeleton, project } from '../showroom/workshop-motion';
import type { Studio } from '../showroom/studio';
import { drawTrace, studyFps, type WeaponStudy } from './weapon-study';
import { strokeVersions, type Item, type Version, type Take } from './library';
import { heavyCutLoadMs } from '../showroom/blade-strokes';
import { speedPlot } from './speed-plot';
import { gripInspection } from '../showroom/grip/inspection';
import type { Hand } from '../showroom/grip/controller';
import { drawCut, drawImpact, drawSpearRush, drawTurn } from './impact-view';

const control = <E extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as E;
const pressed = (id: string) => control(id).getAttribute('aria-pressed') === 'true';
const press = (id: string, on: boolean) => control(id).setAttribute('aria-pressed', String(on));

function strikeAt(take: Take, ms: number) {
  let i = 0;
  while (i + 1 < take.strikes.length && ms >= take.strikes[i + 1]!.start - 1e-6) i++;
  return i;
}

// Align windup, planted frames and recovery separately. A strike ends at
// the next handoff, which need not be halfway through a two-stroke take.
function boundaries(take: Take, index: number) {
  const s = take.strikes[index]!;
  return [s.start, s.at, s.at + s.hold, take.strikes[index + 1]?.start ?? take.seconds * 1000] as const;
}

// The resisted branch still moves. Mapping its hold onto a miss of
// zero hold would jump back to first contact. Stay on the chosen strike
// even if the comparison take has less windup or an earlier handoff.
function offsetFromContact(take: Take, index: number, delta: number) {
  const s = take.strikes[index]!, next = take.strikes[index + 1];
  return T.MathUtils.clamp(s.at + delta, s.start, next ? next.start - .001 : take.seconds * 1000);
}

export function motionTools(studio: Studio, events: {
  changed: (version: Version, take: Take, time: number) => void;
  frame: (strike: number, study: WeaponStudy) => void;
}) {
  const clip = control<HTMLSelectElement>('clip'),
    speed = control<HTMLSelectElement>('speed');
  const timeline = control<HTMLInputElement>('timeline'),
    overlay = control<HTMLCanvasElement>('joints');
  const comboTools = control<HTMLDivElement>('combo-tools');
  const hitButtons = Array.from(comboTools.querySelectorAll<HTMLButtonElement>('.tabs button'));
  const comboRate = control<HTMLSelectElement>('combo-rate');
  let version: Version, item: Item, strokes: Version[];
  let hits = [true, true, true];
  let player: PosePlayer | undefined;
  let joints: ReturnType<typeof skeleton> = new Map();
  const empty: typeof joints = new Map();
  let study: WeaponStudy | undefined;
  const fps = studyFps;
  const studyControls = ['strike-info', 'strike-cues', 'strike-marks', 'trace', 'arm-side', 'arm-only', 'expand', 'hand-tools'];
  const main = document.querySelector('main')!;
  const velocities = speedPlot(seek);
  const inspector = gripInspection(studio);
  const tabs = control<HTMLElement>('motion-versions');
  const editions = new Map<string, HTMLButtonElement>();
  const floor = control('floor-grid');
  studio.showGrid = false;
  floor.onclick = () => {
    studio.showGrid = !studio.showGrid;
    press(floor.id, studio.showGrid);
    const url = new URL(location.href);
    if (studio.showGrid) url.searchParams.set('grid', '1');
    else url.searchParams.delete('grid');
    history.replaceState(null, '', url);
  };
  const kick = control('impact-kick');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  press(kick.id, !reduceMotion.matches);
  kick.onclick = () => press(kick.id, !pressed(kick.id));
  reduceMotion.addEventListener('change', () => press(kick.id, !reduceMotion.matches));
  const cycling = () => !!version.loop && pressed('combo-loop');
  function versionTabs() {
    tabs.replaceChildren();
    editions.clear();
    for (const group of ['动作集', '版本']) {
      const buttons = item.versions.filter(v => v.group === group);
      if (!buttons.length) continue;
      const row = document.createElement('div');
      row.className = 'tabs';
      row.setAttribute('aria-label', group);
      if (group === '版本') for (const { edition } of item.versions) {
        if (!edition || editions.has(edition.id)) continue;
        const button = document.createElement('button');
        button.id = 'motion-edition-' + edition.id;
        button.textContent = edition.label;
        button.title = '保留击次、命中选择和播放进度，切换到' + edition.label;
        button.onclick = () => {
          const part = version.edition?.part ?? 0;
          const next = item.versions.find(v => v.edition?.id === edition.id && v.edition.part === part);
          if (next) compare(next);
        };
        editions.set(edition.id, button);
        row.append(button);
      }
      for (const v of buttons) {
        const button = document.createElement('button');
        button.id = (item.base.type === '锤' && study!.hasDraft ? 'hammer-' : 'motion-') + v.button;
        button.dataset.draft = String(v.draft);
        button.title = v.label + ' · ' + v.note;
        const [prefix, detail] = v.label.split(' · ');
        button.textContent = prefix!;
        if (detail) {
          const suffix = document.createElement('span');
          suffix.textContent = ' · ' + detail;
          button.append(suffix);
        }
        button.onclick = () => compare(v);
        row.append(button);
      }
      tabs.append(row);
    }
  }
  // The isolated return starts across the body and ends at idle. Repeating
  // that take would jump between the two poses on every playback.
  let previousRepeat: boolean | undefined;
  let ended = false;
  function restoreRepeat() {
    if (previousRepeat !== undefined) press('repeat', previousRepeat);
    previousRepeat = undefined;
  }
  function chooseVersion(selected: Version) {
    if (!study) return;
    version = selected;
    strokes = strokeVersions(item, version);
    ended = false;
    restoreRepeat();
    if (version.once) {
      previousRepeat = pressed('repeat');
      press('repeat', false);
    }
    const combo = !!version.strokes;
    study.selectDraft(version.draft, combo ? {
      hits: hits.slice(0, strokes.length), rate: Number(comboRate.value), loop: cycling(),
    } : undefined);
    studio.grid.position.y = study.floorY;
    clip.replaceChildren(...study.takes.map(t => new Option(t.name, String(t.slot))));
    clip.hidden = combo;
    comboTools.hidden = !combo;
    control('combo-loop').hidden = !version.loop;
    if (combo) hitButtons.forEach((button, i) => {
      button.hidden = i >= study!.takes[0].strikes.length;
      button.textContent = (strokes[i]?.short ?? String(i + 1)) + (hits[i] ? '命中' : '挥空');
      press(button.id, hits[i]!);
    });
    for (const [id, button] of editions) button.setAttribute('aria-pressed', String(id === version.edition?.id));
    const edition = version.edition ?? item.versions[0]!.edition;
    for (const button of tabs.querySelectorAll<HTMLButtonElement>('button[data-draft]')) {
      const v = item.versions.find(v => v.draft === Number(button.dataset.draft))!;
      button.hidden = !!v.edition && v.edition.id !== edition?.id;
      button.setAttribute('aria-pressed', String(v === version));
    }
    control('trace').textContent = version.trace ?? study.traceName;
  }
  function compare(next: Version, reconfigure = false) {
    if (!study || !player) return;
    const old = study.takes[clip.selectedIndex]!;
    if (!reconfigure && next === version) return;
    const previous = version;
    const replay = ended && (previous.once || next.once || previous.strokes || next.strokes);
    const ms = player.time * 1000;
    const i = strikeAt(old, ms);
    const before = old.strikes[i]!;
    chooseVersion(next);
    // Single strikes use stable clip IDs. Match the selected hit or miss
    // and align the solo backhand and overhead to their place in the combo.
    const slot = previous.strokes ? (!before.hit ? 1 : comboRate.value === '1.25' ? 3 : 0) : old.slot;
    const index = study.takes.findIndex(t => t.slot === slot);
    clip.selectedIndex = next.strokes ? 0 : index >= 0 ? index : before.hit ? 0 : 1;
    player.switch(clip.selectedIndex);
    const take = study.takes[clip.selectedIndex]!;
    if (replay) running(true);
    else {
      let j = Math.min(i, take.strikes.length - 1);
      const matched = next.strokes?.indexOf(previous.draft) ?? -1;
      if (matched >= 0) j = matched;
      const from = boundaries(old, i), to = boundaries(take, j);
      const k = ms <= from[1] + 1e-6 ? 0 : ms < from[2] ? 1 : 2;
      const t = T.MathUtils.clamp((ms - from[k]) / (from[k + 1]! - from[k]), 0, 1);
      const sameStroke = ((old.cut && take.cut) || (old.turning && take.turning)) &&
        (previous.strokes?.[i] ?? previous.draft) === (next.strokes?.[j] ?? next.draft);
      // Compare the final thrust across editions, including its withdrawal.
      const sameThrust = old.thirdThrust && take.thirdThrust && i === old.strikes.length - 1 &&
        j === take.strikes.length - 1 && ms >= before.at;
      const target = sameStroke || sameThrust ? offsetFromContact(take, j, (ms - before.at) * old.rate / take.rate)
        : T.MathUtils.lerp(to[k], to[k + 1]!, t);
      player.seek(target / 1000);
    }
    cues();
    timecode();
  }
  function updateCombo() {
    if (study && version.strokes) compare(version, true);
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
    if (study && player && (!study.hasDraft || version.draft >= 2)) {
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
    if (!player || !study) return;
    timeline.max = String(player.duration);
    timeline.value = String(player.time);
    const ms = player.time * 1000;
    velocities.update(ms);
    inspector.measure(study);
    const take = study.takes[clip.selectedIndex]!;
    const { strikes } = take;
    const i = strikeAt(take, ms);
    const s = strikes[i]!;
    const finish = take.followAt(i);
    const since = (ms - s.at) * take.rate + 1e-6;
    let phase = s.hit ? '命中回收' : '挥空回收';
    if (ms < s.at - 1e-6) {
      if (version.strokes) phase = strokes[i]!.name!;
      else if (ms < (peak ?? s.start + (s.at - s.start) * .5)) phase = '起手';
      else phase = version.name ?? item.track;
    } else if (finish && s.hit && since < finish.draw) {
      phase = since < finish.separate ? '推靶前送' : since < finish.pointStop ? '离靶减速'
        : since < finish.shoulderStop ? '肩肘承力' : '收住余势';
    } else if (finish && !s.hit && since < finish.missStop) phase = '继续前探';
    else if (ms < s.at + s.hold - 1e-6) phase = take.cut ? '刃口受阻' : '命中停顿';
    else if (take.cut && since < 88) phase = '顺势切出';
    else if (version.strokes && i + 1 < strikes.length) phase = take.thrust ? '回抽接续' : '随挥接续';
    else if (cycling()) phase = '接第一击';
    else if (follow !== undefined && ms <= follow) phase = take.thrust ? '继续前探' :
      take.downward ? '向下随挥' : s.backhand ? '向右随挥' : '向左随挥';
    else if (player.time >= player.duration) phase = '复位';
    control('strike-phase').textContent = (strikes.length > 1 ? '第 ' + (i + 1) + ' 击 · ' : '') + phase;
    events.frame(i, study);
    const side = inspector.side ?? 'R';
    const { angle, aboveShoulder } = study.elbowPose(side);
    control('elbow-angle').textContent = (side === 'R' ? '右肘 ' : '左肘 ') + angle.toFixed(1) + '°';
    const height = control('elbow-height');
    height.hidden = !!inspector.side || !pressed('bones');
    if (!height.hidden) height.textContent = Math.abs(aboveShoulder) < .05 ? '肘与肩齐平'
      : (aboveShoulder > 0 ? '肘高于肩 ' : '肘低于肩 ') + Math.abs(aboveShoulder).toFixed(1) + ' cm';
    const frame = Math.floor(player.time * fps + 1e-6);
    const label = 'F' + frame + '  ·  ' + ms.toFixed(1) + ' / ' + Math.round(player.duration * 1000) + ' ms';
    control('timecode').textContent = label;
    timeline.setAttribute('aria-valuetext', label);
  }
  let peak: number | undefined, follow: number | undefined;
  function cues() {
    if (!study || !player) return;
    const take = study.takes[clip.selectedIndex]!;
    const { strikes, seconds } = take;
    graph();
    events.changed(version, take, player.time);
    control('strike-pad').hidden = !take.withPad;
    const rush = take.cut || take.turning || (version.edition?.id === 'drive' && take.thirdThrust);
    kick.hidden = !rush && (!take.withPad || (!take.thrust && version.edition?.id !== 'impact'));
    kick.textContent = rush ? '镜头跟进' : '命中震动';
    kick.title = take.cut ? '镜头跟随转肩和随挥，暂停时保留当前视角。关闭跟进或查看骨架、轨迹时使用固定机位。'
      : take.turning ? '镜头跟随三次引肘和贯入，命中时回震。暂停保留视角，查看骨架或轨迹时固定机位。'
      : rush ? '镜头随第三刺蓄势、前冲，命中时回震。暂停或查看骨架、轨迹时保持固定。'
      : '第一人称播放命中时，镜头随冲击短暂震动。暂停或查看骨架、轨迹时镜头保持稳定。';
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
    follow = take.followAt(0) ? undefined : marks3d?.follow;
    if (marks3d) {
      const events = [{ label: marks3d.label, ms: marks3d.peak }];
      if (take.cut && take.version === 6) events.push({ label: '高位蓄势', ms: strikes[0]!.at - heavyCutLoadMs / take.rate });
      if (marks3d.reentry !== undefined) events.push({ label: '入画约', ms: marks3d.reentry });
      if (pressed('bones')) events.push(...marks3d.crests);
      for (const event of events.sort((a, b) => a.ms - b.ms)) add(event.label, event.ms);
    }
    for (const [i, s] of strikes.entries()) {
      const prefix = version.strokes ? (i + 1) + ' ' : '';
      if (take.cut && i === 2) add(prefix + '高位蓄势', s.at - heavyCutLoadMs / take.rate);
      add(prefix + (s.hit ? '命中' : '挥空'), s.at);
      const finish = take.followAt(i);
      if (finish && s.hit) {
        add(prefix + '离靶', s.at + finish.separate / take.rate);
        add(prefix + s.point.label + '停住', s.at + finish.pointStop / take.rate);
        add(prefix + '肩部收住', s.at + finish.shoulderStop / take.rate);
        add(prefix + '开始回抽', s.at + s.hold);
      } else if (finish) add(prefix + '前探最远', s.at + finish.missStop / take.rate);
      else if (s.hold) add(prefix + (take.cut ? '切出' : '停顿结束'), s.at + s.hold);
      if (take.cut) add(prefix + '随挥对照', s.at + 76 / take.rate);
      const mark = document.createElement('i');
      mark.style.left = (s.at / 1000 / seconds) * 100 + '%';
      mark.style.width = (s.hold / 1000 / seconds) * 100 + '%';
      marks.append(mark);
    }
    if (follow !== undefined) add(take.thrust ? '前探最远约' :
      take.downward ? '随挥最低约' : take.version === 8 ? '随挥最右约' : '随挥最左约', follow);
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
  control('repeat').onclick = () => press('repeat', !pressed('repeat'));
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
    player = undefined;
    joints.clear();
    study = undefined;
    if (inspector.side) focus();
    inspector.contacts(false);
    velocities.show();
    control('arm-elbow').hidden = control('analysis-tools').hidden = true;
    tabs.replaceChildren();
    comboTools.hidden = true;
    expand(false);
    press('trace', false);
    timeline.removeAttribute('aria-valuetext');
    control('eye-frame').hidden = true;
    for (const id of studyControls) control(id).hidden = true;
    bones(false);
    control('bones').hidden = control('motion').hidden = true;
    clip.onchange = null;
  }
  function select(weapon: WeaponStudy, selection: Item, bookmark: URLSearchParams) {
    study = weapon;
    item = selection;
    const { entry } = study;
    control('arm-elbow').hidden = control('analysis-tools').hidden = false;
    versionTabs();
    const requested = item.versions.find(v => String(v.draft) === bookmark.get('draft')) ?? item.versions[0]!;
    const pattern = bookmark.get('hits') ?? '';
    const valid = pattern.length === requested.strokes?.length && /^[01]+$/.test(pattern);
    hits = hitButtons.map((_, i) => !valid || pattern[i] !== '0');
    press('repeat', true);
    press('combo-loop', !!requested.loop && bookmark.get('loop') === '1');
    comboRate.value = String(Number(bookmark.get('rate')));
    if (!comboRate.value) comboRate.value = '1';
    chooseVersion(requested);
    const graph = bookmark.get('velocity');
    const angles = bookmark.get('angles');
    const defaults = graph == null && angles == null ? version.plot : undefined;
    press('angles', angles === '1' || defaults === 'angles');
    press('velocity', !pressed('angles') && (graph === '1' || defaults === 'velocity'));
    inspector.contacts(bookmark.get('contacts') === '1');
    press('strike-pad', bookmark.get('pad') !== '0');
    if (bookmark.has('grid')) studio.showGrid = bookmark.get('grid') === '1';
    press(floor.id, studio.showGrid);
    if (bookmark.has('kick')) press(kick.id, bookmark.get('kick') === '1' && !reduceMotion.matches);
    study.togglePad(pressed('strike-pad'));
    control('previous').title = '上一帧（按 ' + fps + ' 帧/秒采样）';
    control('next').title = '下一帧（按 ' + fps + ' 帧/秒采样）';
    for (const id of studyControls) control(id).hidden = false;
    expand(bookmark.get('focus') === '1');
    control('reset').textContent = '回到第一人称';
    press('trace', bookmark.get('trace') === '1');
    player = new PosePlayer(entry);
    player.seek(0);
    clip.onchange = () => {
      if (!player) return;
      const time = player.time, duration = player.duration;
      player.switch(clip.selectedIndex);
      if (version.once && ended) running(true);
      else if (!studio.running) player.seek((study?.takes[0].thirdThrust || study?.takes[0].cut) ? time * player.duration / duration : time);
      cues();
      timecode();
    };
    joints = skeleton(entry.roots, entry.pivots);
    control('bones').hidden = !joints.size;
    control('bones').textContent = (entry.pivots ? '关节 · ' : '骨架 · ') + joints.size;
    for (const tip of study.shoulders) joints.set(tip, new T.Vector3());
    bones(!!joints.size && !!version.plot);
    if (bookmark.has('repeat')) press('repeat', bookmark.get('repeat') === '1');
    speed.value = bookmark.get('speed') ?? '1';
    if (!speed.value) speed.value = '1';
    control('motion').hidden = false;
    running(true);
    studio.select({ ...entry, tick: undefined });
    isolate(bookmark.get('rightOnly') === '1');
    if (bookmark.get('side') === '1') control('arm-side').click();
    else if (bookmark.get('elbow') === '1') studio.inspectElbow();
    if (bookmark.has('bones') && joints.size) bones(bookmark.get('bones') === '1');
    {
      const slot = Number(bookmark.get('clip'));
      const index = Array.from(clip.options).findIndex(o => Number(o.value) === slot);
      if (index > 0) {
        clip.selectedIndex = index;
        player.switch(index);
      }
      const at = Number(bookmark.get('at'));
      if (bookmark.has('at') && Number.isFinite(at)) {
        // Knives differ in preparation time. Preserve the offset to the
        // same contact when moving between paused cuts.
        const take = study.takes[clip.selectedIndex]!;
        const index = Number(bookmark.get('match')), delta = Number(bookmark.get('delta'));
        seek(bookmark.has('match') && take.strikes[index] && Number.isFinite(delta)
          ? offsetFromContact(take, index, delta) / 1000 : at);
      }
    }
    const hand = bookmark.get('hand');
    if (hand === 'R' || hand === 'L') focus(hand, bookmark.get('palm') === '1');
    cues();
    timecode();
  }
  function bookmark(params: URLSearchParams) {
    if (studio.showGrid) params.set('grid', '1');
    if (joints.size) params.set('bones', pressed('bones') ? '1' : '0');
    if (study && pressed('trace')) params.set('trace', '1');
    if (study && pressed('arm-only')) params.set('rightOnly', '1');
    if (studio.atElbow) params.set('elbow', '1');
    if (study && !inspector.side && Math.abs(studio.orbit.getAzimuthalAngle() - sideYaw) < 1e-5 &&
        Math.abs(studio.orbit.getPolarAngle() - (Math.PI / 2 - sidePitch)) < 1e-5) params.set('side', '1');
    params.set('draft', String(version.draft));
    if (study?.hasDraft && !pressed('strike-pad')) params.set('pad', '0');
    if ((version.edition?.id === 'impact' || study?.takes[0].thrust || study?.takes[0].cut) && !pressed(kick.id)) params.set('kick', '0');
    params.set('velocity', pressed('velocity') ? '1' : '0');
    if (study) {
      inspector.bookmark(params);
      if (main.classList.contains('focus')) params.set('focus', '1');
      params.set('angles', pressed('angles') ? '1' : '0');
      params.set('repeat', pressed('repeat') ? '1' : '0');
      params.set('speed', speed.value);
      if (version.strokes) {
        params.set('hits', study.takes[0].strikes.map(s => Number(s.hit)).join(''));
        if (version.loop) params.set('loop', cycling() ? '1' : '0');
        params.set('rate', comboRate.value);
      }
    }
    if (!player) return;
    if (!clip.hidden) params.set('clip', clip.value);
    if (!studio.running) params.set('at', String(player.time));
  }
  // A deliberate pause lets the reviewer swap weapons at exactly the same
  // point in the take. Finished solos and unshared drafts start normally.
  function pausedReview(next: Item) {
    if (!study || !player || studio.running || ended || next === item) return;
    const edition = version.edition?.id;
    if (edition !== 'windup' && edition !== 'impact' && edition !== 'drive' && edition !== 'turn' && edition !== 'cut') return;
    if (!next.versions.some(v => v.draft === version.draft && v.edition?.id === edition)) return;
    const params = new URLSearchParams({ mode: studio.mode });
    bookmark(params);
    if (edition === 'cut') {
      const take = study.takes[clip.selectedIndex]!;
      const index = strikeAt(take, player.time * 1000);
      params.set('match', String(index));
      params.set('delta', String(player.time * 1000 - take.strikes[index]!.at));
    }
    return params;
  }
  function draw(dt: number) {
    const delta = dt * Number(speed.value);
    if (player && studio.running) {
      player.advance(delta, pressed('repeat'));
      if (player.time >= player.duration) running(false, true);
      timecode();
    }
    if (study) inspector.follow(study, dt);
    if (study?.sleeve && player) {
      const take = study.takes[clip.selectedIndex]!;
      const lunge = (take.turning || version.edition?.id === 'drive') && take.thirdThrust &&
        strikeAt(take, player.time * 1000) === take.strikes.length - 1;
      study.sleeve.show((take.cut || lunge) && studio.atPlayerEye && !inspector.side);
    }
    const view = study?.takes[clip.selectedIndex];
    if (view && player && !kick.hidden && (studio.running || view.cut || view.turning) &&
        overlay.hidden && studio.atPlayerEye &&
        !studio.spinning && !inspector.side && !pressed('arm-only') && pressed(kick.id)) {
      const take = view;
      const ms = player.time * 1000;
      const index = strikeAt(take, ms);
      const strike = take.strikes[index]!;
      const elapsed = (ms - strike.at) * take.rate;
      if (take.cut) drawCut(studio, dt, take, ms);
      else if (take.turning) {
        drawTurn(studio, dt, elapsed, strike.hit, take.version === 6 ? 2 : strike.backhand ? 1 : index);
      } else if (version.edition?.id === 'drive' && take.thirdThrust && index === take.strikes.length - 1) {
        drawSpearRush(studio, dt, elapsed, strike.hit);
      } else drawImpact(studio, dt, strike.hit ? elapsed : -1, take.downward || index === 2 || take.version === 6,
        strike.backhand, take.thrust);
    } else studio.draw(dt);
    if (study) control('eye-frame').hidden = !studio.atPlayerEye;
    if (!overlay.hidden) {
      const { ctx, w, h } = project(pressed('bones') ? joints : empty, studio, overlay);
      if (study && player && pressed('trace') && inspector.side !== 'L') drawTrace(ctx, studio.camera, w, h, study, clip.selectedIndex, player.time);
      if (study) inspector.draw(ctx, w, h, study);
    }
  }
  return { select, clear, draw, bookmark, pausedReview, shortcut, resetView, seek };
}
