import { keeperEyeHeight, metresText, searchTargetHeight } from '@/config/rift-distance';
import { surfaceRay } from '@/generation/world-study/rift-surface';
import type { WorldProductionMap } from '@/generation/world-study/production-map';
import type { R100PatrolWindow } from '@/generation/world-study/r100-patrol-windows';
import type { Vector2 } from '@/types/game-types';
import type { Field } from './model';
import type { SearchArrival } from './search-arrival';
import { rehearseApproach } from './rehearsal';
import type { Inspection } from './terrain';

export interface SearchReview {
  id: string;
  kind: 'fuel' | 'loot';
  name: string;
  position: Vector2;
  before?: R100PatrolWindow;
  after?: R100PatrolWindow;
  timeChanged: boolean;
  moved: boolean;
  turnGroup?: number;
  correction?: string;
}

const same = (a: Vector2, b: Vector2) => a.x === b.x && a.y === b.y;
const changed = (r: SearchReview) => r.timeChanged || r.moved || r.turnGroup !== undefined;

/** Explain the original interaction, independently of subsequent edits. */
function correction(map: WorldProductionMap, before: R100PatrolWindow, position: Vector2) {
  const { extractionPoint: exit, kindlingNodes, contaminantNodes } = map.layout;
  const distance = (p: Vector2) => Math.hypot(p.x - before.seat.x, p.y - before.seat.y);
  if (exit && distance(exit.position) <= Math.min(exit.triggerRadius, distance(position)))
    return '原站位会先触发撤离。';
  const ordered = [...kindlingNodes, ...contaminantNodes];
  const closest = ordered.reduce((a, b) => distance(a.position) < distance(b.position) ? a : b);
  if (closest.id !== before.id) return '原站位会先翻找另一份物资。';
  const surface = map.native?.surface;
  if (surface && !surfaceRay(surface, before.seat, position, 0, 0, keeperEyeHeight, searchTargetHeight))
    return '成图后从原站位看不到这份物资。';
  return '成图后守卫能在原时段看到这里。';
}

/** Both sets of windows come from the generator. Never use a moved draft
 * pin as the anchor, and never substitute the earlier test for a missing one. */
export function collectSearchReview(map: WorldProductionMap): readonly SearchReview[] | undefined {
  const { searchWindows } = map.metadata;
  if (!searchWindows?.length) return;
  const expedition = map.native?.diagnostics.expedition as
    | { patrolWindows?: readonly R100PatrolWindow[] }
    | undefined;
  const list: SearchReview[] = [];
  for (const kind of ['fuel', 'loot'] as const) {
    const nodes = kind === 'fuel' ? map.layout.kindlingNodes : map.layout.contaminantNodes;
    const numbered = new Map<string, number>();
    for (const { id, tier, position } of nodes) {
      if (tier === 'safe') continue;
      const before = expedition?.patrolWindows?.find((w) => w.id === id);
      const after = searchWindows.find((w) => w.id === id);
      const zone = tier === 'contested' ? '争夺区' : tier === 'deep' ? '深处' : '其他区域';
      const number = (numbered.get(zone) ?? 0) + 1;
      numbered.set(zone, number);
      const item: SearchReview = {
        id,
        kind,
        name: zone + ' · ' + (kind === 'fuel' ? '薪柴' : '污染物') + ' ' + number,
        position: { ...position },
        before,
        after,
        timeChanged:
          !!before &&
          !!after &&
          (before.startMs !== after.startMs || before.durationMs !== after.durationMs),
        turnGroup: map.metadata.searchTurns?.find((t) => t.node === id)?.group,
        moved: !!before && !!after && !same(before.seat, after.seat),
      };
      if (before && changed(item)) item.correction = correction(map, before, position);
      list.push(item);
    }
  }
  return list.sort((a, b) => Number(changed(b)) - Number(changed(a)));
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);
const span = (start: number, duration: number) => seconds(start) + '–' + seconds(start + duration) + ' 秒';
const period = (w: R100PatrolWindow) => span(w.startMs, w.durationMs);
const xy = (p: Vector2) => '(' + p.x + ', ' + p.y + ')';

type ApproachRisk = { exposedMs: number; heardMs: number };

export function approachRisk(f: Field, check: Inspection, route: SearchArrival): ApproachRisk | undefined {
  if ('reason' in route) return;
  const book = rehearseApproach(f, check, route.points);
  if (!book) return;
  const { exposedMs, heardMs } = book.baseline;
  return { exposedMs, heardMs };
}

export interface SearchSelection {
  index?: number;
  arrival?: SearchArrival;
  compare?: {
    original: SearchArrival;
    nearby: SearchArrival;
    chosen: 'original' | 'nearby';
    risk?: { original?: ApproachRisk; nearby?: ApproachRisk };
  };
  approach?: boolean;
}

export function canCompareSeat(arrival: SearchArrival) {
  return 'points' in arrival && (arrival.startMs === undefined || arrival.startMs - arrival.arrivalMs >= 2400);
}

// Comparing routes never edits the admitted window. The cached arrival
// object belongs to one inspection and one station. Drop both alternatives
// if an undo, hand edit or station change has invalidated its route.
export function updateArrival(selection: SearchSelection, original?: SearchArrival) {
  if (selection.compare && selection.compare.original !== original) {
    selection.compare = undefined;
    selection.approach = false;
  }
  const pair = selection.compare;
  selection.arrival = pair?.chosen === 'nearby' && 'points' in pair.nearby ? pair.nearby : original;
  if (!selection.arrival || 'reason' in selection.arrival || !selection.arrival.length)
    selection.approach = false;
}

function comparePanel(f: Field, row: SearchReview, state: SearchSelection) {
  if (!f.pins.some((p) => p.kind === row.kind && p.id === row.id && same(p, row.position))) return '';
  const pair = state.compare;
  if (!pair)
    return state.arrival && canCompareSeat(state.arrival)
      ? '<button type="button" class="row" id="compare-seat">找更早能翻找的附近站位</button>'
      : '';
  const { original, nearby, chosen } = pair;
  if ('reason' in original) return '';
  if ('reason' in nearby) return '<p id="seat-result" role="status">' + nearby.reason + '</p>';
  const option = (a: typeof original, value: 'original' | 'nearby', label: string) => {
    const risk = pair.risk?.[value];
    const time = (ms: number) => ms > 0 && ms < 100 ? '不足 0.1' : seconds(ms);
    return `<button type="button" data-seat="${value}" aria-pressed="${chosen === value}">
      <span>${label} ${xy(a.points[a.points.length - 1]!)}</span>
      <b>${a.startMs === undefined ? '一分钟内无空档' : seconds(a.startMs) + ' 秒可开始'}</b>
      ${risk ? `<small>沿途进入视野 ${time(risk.exposedMs)} 秒 · 脚步可闻 ${time(risk.heardMs)} 秒</small>` : ''}
    </button>`;
  };
  const gain = original.startMs === undefined ? '可找到完整空档' :
    '可提前约 ' + seconds(original.startMs - nearby.startMs!) + ' 秒开始';
  return `<div id="seat-result" role="group" aria-label="切换预演终点">
    ${option(original, 'original', '原站位')}${option(nearby, 'nearby', '附近站位')}
    <p>从原站位多走 ${metresText(nearby.length - original.length)}，${gain}。只切换预演终点，不搬动物资。经过原位时仍可能暴露。</p>
  </div>`;
}

function estimatePanel(r: SearchReview, a: SearchArrival, nearby: boolean) {
  const delay = 'reason' in a || a.startMs === undefined ? '' : a.startMs - a.arrivalMs < 100
    ? a.startMs === a.arrivalMs ? '抵达时已有空档。' : '抵达后不到 0.1 秒就有空档。'
    : '距空档约 ' + seconds(a.startMs - a.arrivalMs) + ' 秒，等候处仍可能暴露。';
  const detail = 'reason' in a
    ? a.reason
    : `从出生点步行 ${metresText(a.length)}，约 ${seconds(a.arrivalMs)} 秒抵达。<br>
      <b>${a.startMs === undefined ? '抵达后 60 秒内未找到完整空档。' : '抵达后首个空档 ' + span(a.startMs, 2400)}</b>${delay ? '<br>' + delay : ''}`;
  return `<div class="result" id="search-arrival" role="status">
    <strong>草案估算 · ${r.name}${nearby ? ' · 附近站位' : ''}</strong><br>${detail}
  </div>`;
}

export function searchReviewPanel(f: Field, state?: SearchSelection): string {
  const list = f.record.searchReview;
  if (!list?.length) return '';
  const toggle = `<button id="toggle-search-review" type="button" aria-expanded="${!!state}"
    aria-controls="search-review">成图后翻找复核 · ${list.length} 处 ${state ? '▴' : '▾'}</button>`;
  if (!state) return toggle + '<div id="search-review" hidden></div>';
  const rows = list.map((r, i) => {
    const { before, after } = r;
    const pin = f.pins.find((p) => p.id === r.id && p.kind === r.kind);
    const draft = !pin ? '草案中已移除' : !same(pin, r.position) ? '草案中已移位' : '';
    const detail = after
      ? `<span>底图空档 ${period(after)}</span>
         ${r.timeChanged && before ? '<small>原空档 ' + period(before) + '</small>' : ''}
         ${r.correction ? '<small>' + r.correction + '</small>' : ''}
         ${r.turnGroup !== undefined ? '<small>已调整第 ' + (r.turnGroup + 1) + ' 组的折返点</small>' : ''}
         <small>站位 ${xy(after.seat)}${r.moved && before ? '，原为 ' + xy(before.seat) : ''}</small>`
      : '<small>缺少成图后的复核记录</small>';
    return `<button type="button" data-search-row="${i}" aria-pressed="${state.index === i}"
      ${changed(r) ? 'data-changed' : ''} ${after ? '' : 'disabled'}>
      <b>${r.name}</b>${detail}${draft ? '<small class="error">' + draft + '</small>' : ''}
    </button>`;
  });
  const row = state.index === undefined ? undefined : list[state.index];
  return toggle + `<section id="search-review">
    <p>下列 2.4 秒空档来自底图，时间从开场算起。点击一处物资，按草案中未警戒的巡逻路线估算抵达后的空档。</p>
    ${row && state.arrival ? estimatePanel(row, state.arrival, state.compare?.chosen === 'nearby') : ''}
    ${row ? comparePanel(f, row, state) : ''}
    ${state.arrival && 'points' in state.arrival && state.arrival.length > 0
      ? '<button type="button" id="approach-station" class="row">预演到这里的路线</button>'
      : ''}
    <p>以上空档只考虑站位视线。预演可检查沿途的视线和听距，实战中仍可能惊动怪物。</p>
    <div id="search-rows">${rows.join('')}</div>
  </section>`;
}

/** Plan has restored its pixel transform. Keep both labels readable when a
 * resource and its interaction point coincide, even at full-map scale. */
export function drawSearchReview(
  g: CanvasRenderingContext2D,
  r: SearchReview,
  scale: number,
  ox: number,
  oy: number,
  arrival?: SearchArrival,
) {
  if (!r.after) return;
  const p = r.position;
  const original = r.after.seat;
  const seat = arrival && 'points' in arrival ? arrival.points[arrival.points.length - 1] ?? original : original;
  const nearby = !same(original, seat);
  const x = ox + p.x * scale,
    y = oy + p.y * scale;
  const sx = ox + seat.x * scale,
    sy = oy + seat.y * scale;
  const sign = sy < y ? -1 : 1;
  g.save();
  g.font = '600 13px "PingFang SC",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(sx, sy);
  g.strokeStyle = '#0b1919';
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = '#bfe7dc';
  g.lineWidth = 1.5;
  g.stroke();
  function mark(cx: number, cy: number, radius: number, color: string, label: string, offset: number) {
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.strokeStyle = '#0b1919';
    g.lineWidth = 5;
    g.stroke();
    g.strokeText(label, cx, cy + offset);
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2;
    g.stroke();
    g.fillText(label, cx, cy + offset);
  }
  mark(x, y, 12, r.kind === 'fuel' ? '#f7c367' : '#c9abf3', '底图 · ' + r.name, -33 * sign);
  const label = !arrival ? '复核站位 · ' + period(r.after)
    : 'reason' in arrival ? '原站位 · 无法估算'
    : arrival.startMs === undefined ? '抵达后 60 秒内未找到空档'
    : (nearby ? '附近站位 · ' : '草案站位估算 · ') + span(arrival.startMs, 2400);
  if (nearby) {
    // The original circle is deliberately unlabelled. At full-map scale
    // labels for both adjacent seats would overlap the resource.
    g.beginPath();
    g.arc(ox + original.x * scale, oy + original.y * scale, 4, 0, Math.PI * 2);
    g.strokeStyle = '#f7cb83';
    g.stroke();
  }
  mark(sx, sy, 5, '#77e2d2', label, 24 * sign);
  g.restore();
}
