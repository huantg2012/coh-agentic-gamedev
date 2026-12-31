import { metresText } from '@/config/rift-distance';
import type { Journey, Rehearsal } from './rehearsal';
import { contactIntervals, intervalHint, type ContactInterval } from './patrol-intervals';
import { duties } from './model';

export interface PatrolPreview {
  group: number;
  duty: string;
  count: number;
  sight?: number;
  hearing?: number;
  around?: number;
  forward?: number;
  ready?: number;
  interval?: ContactInterval;
}

const cache = new WeakMap<Journey, PatrolPreview[]>();
const cosine = Math.cos(0.77);

/** Use the actual direction of travel, not a 360 degree look. A patrol
 * is one group even when a second member takes over at the edge of view.
 * An unalerted projection cannot claim a live decision or a successful escape. */
export function previewPatrols(path: Journey, book: Pick<Rehearsal, 'guards' | 'frames'>) {
  const saved = cache.get(path);
  if (saved) return saved;
  const groups = new Map<number, PatrolPreview>();
  const members = book.guards.map(({ watch }) => {
    if (!watch) return;
    const { group, duty } = watch;
    if (!groups.has(group)) groups.set(group, { group, duty: duties[duty], count: 0 });
    const record = groups.get(group)!;
    record.count++;
    return record;
  });
  const start = new Map<PatrolPreview, number>();
  const visible = new Map<PatrolPreview, number>();
  const { samples } = path;
  for (let i = 0; i < samples.length; i++) {
    const row = samples[i]!,
      next = samples[i + 1] ?? row;
    const dx = next.x - row.x,
      dy = next.y - row.y;
    const travel = row.stop ? 0 : Math.hypot(dx, dy);
    const xy = book.frames[i]!.xyAngle;
    visible.clear();
    for (let j = 0; j < members.length; j++) {
      const record = members[j];
      if (!record) continue;
      if (row.flags[j]! & 2) record.sight ??= i;
      if (row.audible[j] === 1) record.hearing ??= i;
      if (!(row.flags[j]! & 1)) continue;
      record.around ??= i;
      if (!travel || record.ready !== undefined) continue;
      const x = xy[3 * j]! - row.x,
        y = xy[3 * j + 1]! - row.y;
      const r = Math.hypot(x, y);
      if (r <= 205 && x * dx + y * dy >= cosine * r * travel) {
        visible.set(record, Math.min(visible.get(record) ?? Infinity, r));
        record.forward ??= i;
      }
    }
    for (const [record, first] of start) {
      const range = visible.get(record);
      if (range === undefined) start.delete(record);
      else if (range <= 165 && row.elapsed - samples[first]!.elapsed >= 400) {
        record.ready = i;
        start.delete(record);
      }
    }
    for (const record of visible.keys())
      if (!start.has(record) && record.ready === undefined) start.set(record, i);
  }
  const intervals = contactIntervals(
    samples,
    members.map((m) => m?.group),
  );
  for (const [group, interval] of intervals) groups.get(group)!.interval = interval;
  const previews = [...groups.values()].sort((a, b) => focusTick(a) - focusTick(b) || a.group - b.group);
  cache.set(path, previews);
  return previews;
}

const firstRisk = (row: PatrolPreview) => Math.min(row.sight ?? Infinity, row.hearing ?? Infinity);
export const focusTick = (row: PatrolPreview) => row.ready ?? row.forward ?? row.around ?? firstRisk(row);
export const beforeContact = (row: PatrolPreview) => row.ready !== undefined && row.ready < firstRisk(row);

export function previewLabel(row: PatrolPreview) {
  if (beforeContact(row)) return '先看清';
  if (row.ready !== undefined) return '已进感知范围';
  if (row.forward !== undefined) return '观察不足';
  if (row.around !== undefined) return '需转头';
  return Number.isFinite(firstRisk(row)) ? '只进感知范围' : '未遇见';
}

/** A projected first exposure is a geometric condition on the path.
 * Only the real field trace can say when a guard actually gives chase. */
export function recognitionMargin(path: Pick<Journey, 'samples'>, row: PatrolPreview) {
  const first = firstRisk(row);
  if (row.ready === undefined)
    return Number.isFinite(first) ? '进入感知范围时还没看清，本程也没有完整观察。' : '';
  if (!Number.isFinite(first)) return '已看清，本程未进入这组的感知范围。';
  const ms = path.samples[first]!.elapsed - path.samples[row.ready]!.elapsed;
  if (!ms) return '看清和进入感知范围发生在同一次采样。';
  const time = (Math.abs(ms) / 1000).toFixed(1);
  return ms > 0 ? '先看清，' + time + ' 秒后进入这组的感知范围。'
    : '进入这组的感知范围后，又过 ' + time + ' 秒才看清。';
}

function intervalDetail(row: PatrolPreview) {
  const interval = row.interval;
  if (!interval) return '';
  const { previous, first, others, quietMs } = interval;
  const teams = '第 ' + others.map((id) => id + 1).join('、') + ' 组';
  if (previous === first)
    return `<div class="contact-gap">首次进入本组感知范围时，${teams}也能看到你或听到脚步。
      <button type="button" data-risk-tick="${first}">看范围重叠处</button></div>`;
  const gap = quietMs ? '空档 ' + (quietMs / 1000).toFixed(1) + ' 秒' : '两次采样之间没有发现空档';
  return `<div class="contact-gap">从${teams}到本组，${gap}。
    <div><button type="button" data-risk-tick="${previous}">看上次暴露</button>
    <button type="button" data-risk-tick="${first}">看本组首次感知</button></div></div>`;
}

/** A live event identifies a watch, not a location on this projection.
 * Resolve the displayed (1-based) number against the signed map. The
 * projected walk may never encounter the group that chased the player. */
export function watchFromEvent(path: Journey, book: Rehearsal, number: string | null) {
  const row = previewPatrols(path, book).find((v) => String(v.group + 1) === number);
  if (!row) return;
  const tick = focusTick(row);
  return { group: row.group, tick: Number.isFinite(tick) ? tick : 0 };
}

/** Recompute the first contact from this map. Archive links can select
 * a kind of incident, never an arbitrary time, group or position. */
export function firstContact(path: Journey, book: Rehearsal, kind: string | null) {
  const label = kind === 'overlap' ? '范围重叠' : kind === 'brief' ? '间隔短' : undefined;
  if (!label) return;
  let selected: { group: number; tick: number } | undefined;
  for (const { group, interval } of previewPatrols(path, book)) {
    if (!interval || intervalHint(interval) !== label) continue;
    const tick = interval.first;
    if (!selected || tick < selected.tick || (tick === selected.tick && group < selected.group))
      selected = { group, tick };
  }
  return selected;
}

export function patrolCounts(rows: readonly PatrolPreview[]) {
  return {
    ready: rows.filter((r) => r.ready !== undefined).length,
    ahead: rows.filter(beforeContact).length,
    overlaps: rows.filter((r) => intervalHint(r.interval) === '范围重叠').length,
    brief: rows.filter((r) => intervalHint(r.interval) === '间隔短').length,
  };
}

export function previewPanel(path: Journey, book: Rehearsal) {
  const rows = previewPatrols(path, book);
  if (!rows.length) return '';
  const { ready, ahead, overlaps, brief } = patrolCounts(rows);
  return `<details id="approaches">
    <summary>正前方看清 ${ready} 组　其中先看清 ${ahead} 组</summary>
    <p>选一组用白圈标出守卫。点击下方时刻定位到看清、进入视野或脚步传到的位置。时间按走路方向估算。</p>
    <p>首次进入各组的视野或脚步听距时，${overlaps} 组与其他组范围重叠，${brief} 组与上次暴露相隔不足 0.75 秒。</p>
    <div class="approach-list">${rows
      .map((r) => {
        const i = focusTick(r);
        const at = Number.isFinite(i) ? (path.samples[i]!.elapsed / 1000).toFixed(1) + ' 秒' : '—';
        const hint = intervalHint(r.interval);
        return `<button data-interval="${hint}" data-approach="${r.group}" data-tick="${Number.isFinite(i) ? i : ''}" aria-pressed="false" class="${beforeContact(r) ? 'early' : ''}"><b>${r.group + 1} · ${r.duty}</b><span>${at}</span><span>${previewLabel(r)}${hint ? `<small>${hint}</small>` : ''}</span></button>`;
      })
      .join('')}</div>
    <p id="guard-times" aria-live="polite"></p>
    <p>行进时，前方左右各 44° 内能连续辨认同组守卫至少 0.4 秒，且距离缩短至约 ${metresText(165)} 以内，计为看清。若此时还未进入该组的视野或脚步听距，计为先看清。</p>
    <p>只统计有组号的岗哨，同组计一次。空档从首次脱离所有守卫的视野和听距时算起。预演按未警戒巡逻估算，实际追击与脱身请在试玩和验收图集核对。</p>
  </details>`;
}

export function mountPatrolPreview(
  path: Journey,
  book: Rehearsal,
  state: { tick: number; watchGroup?: number },
  seek: (i: number, locate?: boolean) => void,
) {
  const choices = document.querySelectorAll<HTMLButtonElement>('[data-approach]');
  const timings = document.getElementById('guard-times');
  if (!timings) return;
  const records = previewPatrols(path, book);
  const mark = (label: string, i?: number) => {
    const value = i === undefined ? '—' : (path.samples[i]!.elapsed / 1000).toFixed(1) + ' 秒';
    const jump = i === undefined ? 'disabled' : 'data-observe-at="' + i + '"';
    return `<button type="button" class="guard-moment" ${jump}>${label}<b>${value}</b></button>`;
  };
  function select(group?: number) {
    const record = records.find((r) => r.group === group);
    state.watchGroup = record?.group;
    for (const button of choices)
      button.setAttribute('aria-pressed', String(Number(button.dataset.approach) === state.watchGroup));
    timings!.innerHTML = record
      ? `<strong>第 ${record.group + 1} 组 · ${record.count} 人</strong>
        ${mark('看清', record.ready)}${mark('进入视野', record.sight)}${mark('脚步传到', record.hearing)}
        <span class="guard-margin">${recognitionMargin(path, record)}</span>${intervalDetail(record)}`
      : '';
    for (const step of timings!.querySelectorAll<HTMLButtonElement>('[data-risk-tick], [data-observe-at]'))
      step.onclick = () => seek(Number(step.dataset.riskTick ?? step.dataset.observeAt), true);
    return record;
  }
  if (select(state.watchGroup)) {
    // Both a watch comparison and a route in the atlas can start on a
    // guard below the fold. Open the record and scroll its own list only.
    const details = document.querySelector<HTMLDetailsElement>('#approaches');
    const chosen = document.querySelector<HTMLElement>('[data-approach][aria-pressed=true]');
    const list = chosen?.parentElement;
    if (details && chosen && list) {
      details.open = true;
      const top = chosen.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTop += top - (list.clientHeight - chosen.offsetHeight) / 2;
    }
  }
  for (const button of choices) {
    button.onclick = () => {
      const group = Number(button.dataset.approach);
      const record = select(state.watchGroup === group ? undefined : group);
      const tick = record && focusTick(record);
      seek(tick !== undefined && Number.isFinite(tick) ? tick : state.tick);
    };
  }
}
