import { metresText } from '@/config/rift-distance';
import type { Journey, Rehearsal } from './rehearsal';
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

export function previewPanel(path: Journey, book: Rehearsal) {
  const rows = previewPatrols(path, book);
  if (!rows.length) return '';
  const ready = rows.filter((r) => r.ready !== undefined).length;
  const ahead = rows.filter(beforeContact).length;
  return `<details id="approaches">
    <summary>正前方看清 ${ready} 组　其中先看清 ${ahead} 组</summary>
    <p>选一组跳到相应位置，白圈标记该组。时间按走路方向估算。</p>
    <div class="approach-list">${rows
      .map((r) => {
        const i = focusTick(r);
        const at = Number.isFinite(i) ? (path.samples[i]!.elapsed / 1000).toFixed(1) + ' 秒' : '—';
        return `<button data-approach="${r.group}" data-tick="${Number.isFinite(i) ? i : ''}" aria-pressed="false" class="${beforeContact(r) ? 'early' : ''}"><b>${r.group + 1} · ${r.duty}</b><span>${at}</span><span>${previewLabel(r)}</span></button>`;
      })
      .join('')}</div>
    <p id="guard-times" aria-live="polite"></p>
    <p>行进时，前方左右各 44° 内能连续辨认同组守卫至少 0.4 秒，且距离缩短至约 ${metresText(165)} 以内，计为看清。若此时还未进入该组的视野或脚步听距，计为先看清。</p>
    <p>同组只计一次。试算假设守卫按原路线巡逻。实际战斗、追击和两场间隔请在验收图集核对。</p>
  </details>`;
}

export function mountPatrolPreview(
  path: Journey,
  book: Rehearsal,
  state: { tick: number; watchGroup?: number },
  seek: (i: number) => void,
) {
  const choices = document.querySelectorAll<HTMLButtonElement>('[data-approach]');
  const timings = document.getElementById('guard-times');
  if (!timings) return;
  const records = previewPatrols(path, book);
  const time = (i?: number) => (i === undefined ? '—' : (path.samples[i]!.elapsed / 1000).toFixed(1) + ' 秒');
  function select(group?: number) {
    const record = records.find((r) => r.group === group);
    state.watchGroup = record?.group;
    for (const button of choices)
      button.setAttribute('aria-pressed', String(Number(button.dataset.approach) === state.watchGroup));
    timings!.innerHTML = record
      ? `<strong>第 ${record.group + 1} 组 · ${record.count} 人</strong>
        <span>看清<b>${time(record.ready)}</b></span>
        <span>进入视野<b>${time(record.sight)}</b></span>
        <span>脚步传到<b>${time(record.hearing)}</b></span>`
      : '';
    return record;
  }
  select(state.watchGroup);
  for (const button of choices) {
    button.onclick = () => {
      const group = Number(button.dataset.approach);
      const record = select(state.watchGroup === group ? undefined : group);
      const tick = record && focusTick(record);
      seek(tick !== undefined && Number.isFinite(tick) ? tick : state.tick);
    };
  }
}
