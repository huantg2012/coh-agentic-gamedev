import { footstepReading } from './footstep-reading';
import { metresText } from '@/config/rift-distance';
import { patrolStepMs } from '@/generation/world-study/r100-patrol-windows';
import { mountPatrolPreview, patrolCounts, previewPanel, previewPatrols } from './patrol-preview';
import { facilities } from './facilities';
import { routeChange, signedDelta } from './route-change';
import type { Field } from './model';
import type { PanelState } from './panel';
import {
  rehearse,
  rehearseApproach,
  routeRecognition,
  routeName,
  wayName,
  type Reading,
  type Rehearsal,
  type Journey,
} from './rehearsal';
import type { Inspection } from './terrain';

export interface Playback {
  book: Rehearsal;
  path: Journey;
  index: number;
  watchGroup?: number;
}
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const exposed = '#ff9470',
  advantage = '#74efce',
  covered = '#b9c9ce';
const audible = '#f6cd7c',
  hushed = '#9ac6ff';
const soundInk = (r: Reading) => (r.heard ? audible : r.masked ? hushed : 'transparent');
const ink = (r: Reading) => (r.exposed ? exposed : r.sees ? advantage : covered);

export function playback(f: Field, s: PanelState, c: Inspection): Playback | undefined {
  const { approach, arrival } = s.searchReview ?? {};
  const book =
    s.stage === 'enemies' && approach
      ? arrival && 'points' in arrival
        ? rehearseApproach(f, c, arrival.points)
        : undefined
      : rehearse(f, c, s.itinerary, s.facilityId);
  if (!book) return;
  const path = (book.options.find((q) => q.way === s.way) ?? book.options[0]!).journey;
  const index = Math.max(0, Math.min(path.samples.length - 1, s.tick));
  return { book, path, index, watchGroup: s.watchGroup };
}

function comparePatrols(book: Rehearsal, path: Journey) {
  const rows = previewPatrols(path, book);
  if (!rows.length) return '';
  const base = patrolCounts(previewPatrols(book.baseline, book));
  const next = patrolCounts(rows);
  return `<div id="patrol-delta" aria-label="预计巡逻组数，从原路线到改道后">
    <span>先看清<b>${base.ahead} → ${next.ahead} 组</b></span>
    <span>范围重叠<b>${base.overlaps} → ${next.overlaps} 组</b></span>
    <span>间隔短<b>${base.brief} → ${next.brief} 组</b></span>
    </div>`;
}

function exitPanel({ result, reference, identified }: NonNullable<Rehearsal['direct']>) {
  function row(name: string, radius: number, seen: number, gap: typeof reference) {
    const duration = gap.length * patrolStepMs;
    const jump = (tick: number, title: string) =>
      '<button type="button" data-exit-tick="' +
      tick +
      '" aria-label="' +
      name +
      ' · 定位空段' +
      title +
      '">' +
      seconds(tick * patrolStepMs) +
      '</button>';
    return (
      '<div><span>' +
      name +
      '<small>' +
      metresText(radius) +
      '</small></span><strong>' +
      seen +
      ' 人</strong>' +
      '<span>' +
      seconds(duration) +
      ' 秒</span><div>' +
      (duration ? jump(gap.first, '起点') + '–' + jump(gap.first + gap.length, '终点') : '全程可见') +
      '</div></div>'
    );
  }
  const { openingSight } = result;
  return (
    '<div id="exit-review"><div><b>前方视距</b><span>见过</span><span>最长空段</span><span>起止（秒）</span></div>' +
    row('开局', openingSight.radiusPx, openingSight.seen, identified) +
    row('固定', result.referenceRadiusPx, result.seen, reference) +
    '</div>' +
    '<small>先在原地观察两秒，再沿地面撤离，途中不翻找。点击起止时刻可查看最长空段。开局视距由污染档位决定，固定视距用来比较各档。每名守卫只计一次，瞥见也算。</small>'
  );
}

export function rehearsalPanel(f: Field, s: PanelState, c: Inspection) {
  if (s.model && !s.routeEye)
    return '<p>回到平面图后可以拖动时间，查看沿途的巡逻位置和视线。</p><button id="edit">回到平面图</button>';
  const approach = s.stage === 'enemies' && s.searchReview?.approach;
  const direct = !approach && s.itinerary === 'exit';
  const opts = approach || direct ? [] : facilities(f).filter((q) => q.type !== 'supply' && !q.hidden);
  const controls = approach
    ? '<button type="button" class="row" id="back-station">返回翻找站位</button>' +
      '<p>从出生点步行至翻找站位。只走地面，不计等待、翻找和撤离。</p>'
    : '<div class="path-controls"><select id="destination" aria-label="搜撤目标">' +
      (f.record.revision >= 16 ? ['main', 'detour', 'exit'] as const : ['main', 'detour'] as const)
        .map(
          (k) =>
            '<option value="' +
            k +
            '" ' +
            (s.itinerary === k ? 'selected' : '') +
            '>' +
            routeName[k] +
            '</option>',
        )
        .join('') +
      '</select>' +
      (opts.length
        ? '<select id="facility" aria-label="比较设施">' +
          opts
            .map(
              (q) =>
                '<option value="' +
                q.id +
                '" ' +
                (q.id === s.facilityId ? 'selected' : '') +
                '>' +
                q.name +
                '</option>',
            )
            .join('') +
          '</select>'
        : '') +
      '</div>';
  const session = playback(f, s, c);
  if (!session)
    return controls + (direct ? '<p class="error">没有可连续步行的直达地面路线。请检查地图冲突、桥坡和岸边净空。</p>' :
      '<p class="error">所选路线或巡逻无法走通。请检查地图标出的冲突和缺失的目标。</p>');
  const { book, path, index } = session;
  const site = opts.find(p => p.id === s.facilityId);
  const delta = site && routeChange(book.baseline, path, site, s.way);
  const comparison = delta ? `<div id="route-delta">
    <div><b>全程与原路线相比</b>${delta.tick < 0 ? '' :
      `<button id="jump-facility" data-tick="${delta.tick}">定位${delta.place}</button>`}</div>
    <div><span>路程<b>${signedDelta(delta.metres, '米')}</b></span>
      <span>暴露<b>${signedDelta(delta.exposed, '秒')}</b></span>
      <span>进入听距<b>${signedDelta(delta.heard, '秒')}</b></span></div>
    ${comparePatrols(book, path)}
    </div>` : '';
  const compare = approach
    ? '<div><b>至站位</b><span>' +
      seconds(path.duration) +
      '</span><span>' +
      seconds(path.clearMs) +
      '</span><span>' +
      seconds(path.exposedMs) +
      '</span></div>'
    : book.options
        .map(
          ({ way, journey: j }) =>
            '<button data-way="' +
            way +
            '" aria-pressed="' +
            (j === path) +
            '"><b>' +
            (book.direct ? '直达撤离' : (j.passage?.name ?? wayName[way])) +
            '</b><span>' +
            seconds(j.duration) +
            '</span><span>' +
            seconds(j.clearMs) +
            '</span><span>' +
            seconds(j.exposedMs) +
            '</span></button>',
        )
        .join('');
  const samples = path.samples;
  function bars(paint: (r: Reading) => string) {
    const bars: string[] = [];
    for (let i = 0; i < samples.length; ) {
      const first = i,
        color = paint(samples[i]!);
      while (i < samples.length && paint(samples[i]!) === color) i++;
      bars.push('<i style="flex:' + (i - first) + ';background:' + color + '"></i>');
    }
    return bars.join('');
  }
  return (
    controls + (book.direct ? exitPanel(book.direct):'') +
    '<div class="routes outcomes"><div><b>单位 · 秒</b><span>全程</span><span>单向观察</span><span>暴露</span></div>' +
    compare +
    '</div>' + comparison +
    (book.direct ? '<small class="route-facts">沿途环顾可辨认 ' : '<small class="route-facts">沿途可辨认 ') +
    path.seen +
    ' 人，可能被 ' +
    path.observers +
    ' 人看见</small>' +
    (s.routeEye ? '<div class="route-tools">' : '') +
    (import.meta.env.DEV && f.weather.cycle ? routeViewBar(!!s.routeEye) : '') +
    '<div class="ticker"><button id="run-clock">播放</button><output id="read-clock"></output><button id="next-risk" ' +
    (!path.exposedMs ? 'disabled' : '') +
    '>下次暴露</button></div>' +
    '<div class="sequence">' +
    bars(ink) +
    '</div><div class="sequence sound-sequence" aria-label="脚步听距时间带">' +
    bars(soundInk) +
    '</div><input type="range" id="clock" aria-label="沿线观察时间" min="0" max="' +
    (samples.length - 1) +
    '" step="1" value="' +
    index +
    '">' +
    `<div class="sound-times">
    <button id="next-hearing" ${!path.heardMs ? 'disabled' : ''} title="跳到下一段可能被听见的脚步"><i style="background:${audible}"></i>进入听距 ${seconds(path.heardMs)} 秒</button>
    <button id="next-mask" ${!path.maskedMs ? 'disabled' : ''} title="跳到下一段被风雨遮住的脚步"><i style="background:${hushed}"></i>天气掩声 ${seconds(path.maskedMs)} 秒</button></div>` +
    '<div class="result" id="passage"></div>' +
    (s.routeEye ? '</div>' : '') +
    (routeRecognition(f) < 1
      ? '<small>未警戒守卫的视距和听距为基础值的 ' + Math.round(routeRecognition(f) * 100) +
        '%。上方听距显示天气生效后的比例，隔墙还会缩短。翻找时段按完整范围检查。</small>'
      : f.record.revision === 15 ? '<small>沿用第 15 版推演，守卫按完整视距和听距计算。</small>' : '') +
    previewPanel(path, book) +
    (import.meta.env.DEV
      ? '<button id="trial-route" class="row">带路线试玩</button><small>从出生点开始，沿青色箭头试走当前方案。返回后可对照实际轨迹。</small>'
      : '') +
    '<p class="path-key"><b>单向观察</b>　环顾可辨认守卫，没人能看见你。<br><b>暴露</b>　至少一名守卫的视线覆盖当前位置。<br><b>天气掩声</b>　晴天能听到的脚步，现在没有守卫能听到。仍可能被看见。</p>' +
    '<details><summary>试算条件和范围</summary><p>每 0.1 秒取样，按基础步速行走。' +
    (direct ? '直达路线按段取整步数，夹角按行进方向测量，守卫连续往返。前方视距两行不统计抵达后的画面。' : approach ? '途中不翻找。' : '每个指定物资点停 1.2 秒。') +
    '污染固定为 15，同化为 0。守卫按未警戒的巡逻速度、停步和视锥计算。下方时间带按行程天气、屋檐、桥面、墙体和各守卫的听距计算移动脚步。点两个时长可跳到相应路段。停步翻找不算脚步。未模拟感知积累、警戒、装备、战斗和追击，进入听距或视线不代表已经被发现。</p></details>'
  );
}

function routeViewBar(active: boolean) {
  if (!active)
    return '<button type="button" id="route-eye" class="row">第一人称看这里</button>';
  return `<div class="route-inspect">
    <div><button type="button" id="route-eye">回到平面图</button>
    <button type="button" id="track-guard">看向最近守卫</button></div>
    <small><span id="route-heading"></span><span id="route-storm"></span></small>
    <output id="route-picture">正在载入巡逻模型…</output>
    <details><summary>画幅与判断范围</summary>
    <p>画幅按可辨认守卫的身体中心估算。树枝、门框和雾可能挡住细节。环顾包括身后。转头或跟随不会改变沿行进方向的判断。未警戒预演只显示巡逻守卫，实际追击请带路线试玩。</p></details></div>`;
}

/** Keep the slider node and keyboard focus intact while scrubbing. All
 * playback is cancelled on panel changes, history moves and trial entry. */
export function mountPlayback(
  session: Playback,
  f: Field,
  s: PanelState,
  draw: () => void,
  locate: (sample: Reading) => void,
) {
  const slider = document.querySelector<HTMLInputElement>('#clock');
  if (!slider) return;
  const { book, path } = session;
  const recognition = routeRecognition(f);
  const play = document.querySelector<HTMLButtonElement>('#run-clock')!;
  const label = document.getElementById('read-clock')!;
  const detail = document.getElementById('passage')!;
  const end = path.samples.length - 1;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = '播放';
  };
  function update(n: number) {
    const row = path.samples[n]!;
    session.index = s.tick = n;
    session.watchGroup = s.watchGroup;
    slider!.value = String(n);
    label.textContent = seconds(row.elapsed) + ' / ' + seconds(path.duration) + ' 秒';
    const observers = book.guards.filter((_, j) => row.flags[j]! & 2).map((p) => p.name);
    const here = row.waiting ? '出发前观察' : row.stop ? '翻找 · ' + row.stop : row.layer ? '桥面' : '地面';
    detail.replaceChildren(
      document.createTextNode(here + '　已走 ' + metresText(row.walked)),
      document.createElement('br'),
      document.createTextNode('环顾可辨认 ' + row.sees + ' 人　能看见你 ' + row.exposed + ' 人'),
    );
    if (book.direct) {
      const frame = book.direct.frames[n]!;
      const lines = document.createElement('span');
      lines.id = 'exit-sight';
      lines.textContent =
        n === end
          ? '到达撤离点'
          : '前方可见 · 开局 ' + frame.identified.length + ' 人　固定 ' + frame.reference.length + ' 人';
      detail.append(document.createElement('br'), lines);
    }
    const who = document.createElement('span');
    who.style.color = ink(row);
    who.textContent = observers.length
      ? observers.join('、')
      : row.sees
        ? '看见 ' +
          book.guards
            .filter((_, j) => row.flags[j]! & 1)
            .map((q) => q.name)
            .join('、')
        : '双方暂时看不见彼此';
    detail.append(document.createElement('br'), who);
    const heard = book.guards.filter((_, j) => row.audible[j] === 1).map((q) => q.name);
    const area =
      row.shelter === 'roof' ? '屋内' : row.shelter === 'bridge' ? '桥下' : row.layer ? '桥面' : '露天';
    const note = document.createElement('span');
    note.id = 'hearing-now';
    if (row.heard || row.masked) note.style.color = soundInk(row);
    note.textContent =
      area +
      ' · ' +
      footstepReading(recognition, row.stepRange) +
      (row.waiting || row.stop || n === end
        ? ' · 已停步'
        : heard.length
          ? ' · 范围内有' + heard.join('、')
          : row.masked
            ? ' · 天气遮住脚步'
            : ' · 无人能听见脚步');
    detail.append(document.createElement('br'), note);
    draw();
  }
  slider.oninput = () => {
    stop();
    update(slider.valueAsNumber);
  };
  play.onclick = () => {
    if (frame) {
      stop();
      return;
    }
    if (s.tick >= end) update(0);
    const start = performance.now() - s.tick * patrolStepMs;
    const step = (now: number) => {
      if (!slider.isConnected || document.hidden) {
        stop();
        return;
      }
      const n = Math.max(0, Math.min(end, Math.floor((now - start) / patrolStepMs)));
      if (n !== s.tick) update(n);
      if (n < end) frame = requestAnimationFrame(step);
      else stop();
    };
    play.textContent = '暂停';
    frame = requestAnimationFrame(step);
  };
  function next(pick: (row: Reading) => number | boolean) {
    return () => {
      stop();
      for (let i = 1; i <= end + 1; i++) {
        const n = (i + s.tick) % (end + 1);
        if (pick(path.samples[n]!) && (!n || !pick(path.samples[n - 1]!))) {
          update(n);
          return;
        }
      }
    };
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-exit-tick]')) {
    button.onclick = () => {
      stop();
      const tick = Number(button.dataset.exitTick);
      locate(path.samples[tick]!);
      update(tick);
      slider.focus({ preventScroll: true });
    };
  }
  const jump = document.getElementById('jump-facility');
  if (jump) jump.onclick = () => {
    stop();
    const tick = Number(jump.dataset.tick);
    locate(path.samples[tick]!);
    update(tick);
    slider.focus({ preventScroll: true });
  };
  document.getElementById('next-risk')!.onclick = next((row) => row.exposed);
  document.getElementById('next-hearing')!.onclick = next((row) => row.heard);
  document.getElementById('next-mask')!.onclick = next((row) => !row.heard && row.masked > 0);
  mountPatrolPreview(path, book, s, (i, centre) => {
    stop();
    if (centre) locate(path.samples[i]!);
    update(i);
  });
  update(session.index);
  return stop;
}

export function drawPlayback(
  g: CanvasRenderingContext2D,
  p: Playback,
  scale: number,
  ox: number,
  oy: number,
) {
  const { book, path, index } = p;
  const { samples } = path;
  const r = samples[index]!,
    xy = r.xyAngle;
  g.save();
  g.translate(ox, oy);
  g.scale(scale, scale);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const u = 1 / scale;
  // Keep the original itinerary underneath. The second stroke shows the
  // projected exposure by location; the strip preserves repeats over time.
  g.beginPath();
  const follow = (q: Reading) => {
    if (q.bends) for (const bend of q.bends) g.lineTo(bend.x, bend.y);
    g.lineTo(q.x, q.y);
  };
  for (const q of samples) follow(q);
  g.strokeStyle = '#101e21';
  g.lineWidth = 6 * u;
  g.stroke();
  for (let i = 0; i + 1 < samples.length; ) {
    const color = ink(samples[i]!);
    g.beginPath();
    g.moveTo(samples[i]!.x, samples[i]!.y);
    do {
      i++;
      follow(samples[i]!);
    } while (i + 1 < samples.length && ink(samples[i]!) === color);
    g.lineWidth = 3 * u;
    g.strokeStyle = color;
    g.stroke();
  }
  for (let j = 0; j < r.flags.length; j++) {
    const x = xy[3 * j]!,
      y = xy[3 * j + 1]!,
      status = r.flags[j]!;
    const color = status & 2 ? exposed : status ? advantage : '#d5aaa1';
    if (status) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(r.x, r.y);
      g.strokeStyle = color;
      g.lineWidth = 1.8 * u;
      g.setLineDash([6 * u, 4 * u]);
      g.stroke();
      g.setLineDash([]);
    }
    g.save();
    g.translate(x, y);
    g.rotate(xy[3 * j + 2]!);
    g.scale(u, u);
    if (p.watchGroup !== undefined && book.guards[j]?.watch?.group === p.watchGroup) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 14, 0, Math.PI * 2);
      g.stroke();
    }
    if (r.audible[j]) {
      g.strokeStyle = r.audible[j] === 1 ? audible : hushed;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, 10, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = status ? 1 : 0.74;
    g.beginPath();
    g.moveTo(9, 0);
    g.lineTo(-6, -5.5);
    g.lineTo(-3, 0);
    g.lineTo(-6, 5.5);
    g.closePath();
    g.strokeStyle = '#152422';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = color;
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.arc(r.x, r.y, 10 * u, 0, Math.PI * 2);
  g.fillStyle = '#122b2a';
  g.fill();
  g.strokeStyle = ink(r);
  g.lineWidth = 2.5 * u;
  g.stroke();
  g.beginPath();
  g.arc(r.x, r.y, 4.8 * u, 0, Math.PI * 2);
  g.fillStyle = '#fff6ce';
  g.fill();
  g.restore();
}
