import type { WorldProductionMap } from '@/generation/world-study/production-map';
import type { R100PatrolWindow } from '@/generation/world-study/r100-patrol-windows';
import type { Vector2 } from '@/types/game-types';
import type { Field } from './model';

export interface SearchReview {
  id: string;
  kind: 'fuel' | 'loot';
  name: string;
  position: Vector2;
  before?: R100PatrolWindow;
  after?: R100PatrolWindow;
  timeChanged: boolean;
  moved: boolean;
}

const same = (a: Vector2, b: Vector2) => a.x === b.x && a.y === b.y;
const changed = (r: SearchReview) => r.timeChanged || r.moved;

/** Both sets of windows come from the generator. Never use a moved draft
 * pin as the anchor, and never substitute the earlier test for a missing one. */
export function collectSearchReview(map: WorldProductionMap): readonly SearchReview[] | undefined {
  const { searchWindows } = map.metadata as WorldProductionMap['metadata'] & {
    readonly searchWindows?: readonly R100PatrolWindow[];
  };
  if (!searchWindows?.length) return;
  const expedition = map.native?.diagnostics.expedition as
    | { patrolWindows?: readonly R100PatrolWindow[] }
    | undefined;
  const list: SearchReview[] = [];
  for (const kind of ['fuel', 'loot'] as const) {
    const nodes = kind === 'fuel' ? map.layout.kindlingNodes : map.layout.contaminantNodes;
    let number = 0;
    for (const { id, tier, position } of nodes) {
      if (tier === 'safe') continue;
      const before = expedition?.patrolWindows?.find((w) => w.id === id);
      const after = searchWindows.find((w) => w.id === id);
      const zone = tier === 'contested' ? '争夺区' : tier === 'deep' ? '深处' : '其他区域';
      list.push({
        id,
        kind,
        name: zone + ' · ' + (kind === 'fuel' ? '薪柴' : '污染物') + ' ' + ++number,
        position: { ...position },
        before,
        after,
        timeChanged:
          !!before &&
          !!after &&
          (before.startMs !== after.startMs || before.durationMs !== after.durationMs),
        moved: !!before && !!after && !same(before.seat, after.seat),
      });
    }
  }
  return list.sort((a, b) => Number(changed(b)) - Number(changed(a)));
}

const period = (w: R100PatrolWindow) =>
  (w.startMs / 1000).toFixed(1) + '–' + ((w.startMs + w.durationMs) / 1000).toFixed(1) + ' 秒';
const xy = (p: Vector2) => '(' + p.x + ', ' + p.y + ')';

export function searchReviewPanel(f: Field, state?: { index?: number }): string {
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
      ? `<span>空档 ${period(after)}</span>
         ${r.timeChanged && before ? '<small>原空档 ' + period(before) + '</small>' : ''}
         <small>站位 ${xy(after.seat)}${r.moved && before ? '，原为 ' + xy(before.seat) : ''}</small>`
      : '<small>缺少成图后的复核记录</small>';
    return `<button type="button" data-search-row="${i}" aria-pressed="${state.index === i}"
      ${changed(r) ? 'data-changed' : ''} ${after ? '' : 'disabled'}>
      <b>${r.name}</b>${detail}${draft ? '<small class="error">' + draft + '</small>' : ''}
    </button>`;
  });
  return toggle + `<section id="search-review">
    <p>生成器按未警戒的巡逻路线，复核安全区外每处物资的 2.4 秒翻找空档。时间从开场算起。</p>
    <p>点击查看底图物资与站位。这里不验证草案改动，接近物资时仍可能惊动怪物。</p>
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
) {
  if (!r.after) return;
  const p = r.position,
    seat = r.after.seat;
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
  mark(sx, sy, 5, '#77e2d2', '复核站位 · ' + period(r.after), 24 * sign);
  g.restore();
}
