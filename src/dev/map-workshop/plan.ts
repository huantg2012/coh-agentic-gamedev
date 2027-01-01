import type { Vector2 } from '@/types/game-types';
import { center, colors, colonyArea, distance, duties, isEnemy, labels, limit, type Field, type Pin } from './model';
import { drawUnit } from './watch-editor';
import { beforePatrol, drawPatrolChanges } from './patrol-changes';
import { drawSearchReview, type SearchReview, type SearchSelection } from './search-review';
import type { Inspection } from './terrain';
import { drawPlayback } from './rehearsal-view';
import { drawVisit } from './walkthrough-view';
import { drawSurvey, placeNames, tint, type Overlays } from './plan-survey';
import type { TracePoint } from './survey';

export type PlanOverlays = Overlays & { editGroup?: number; search?: SearchReview; arrival?: SearchSelection['arrival'] };

export type Layers = {
  blocks: boolean;
  route: boolean;
  objects: boolean;
  enemies: boolean;
  access: boolean;
  districts: boolean;
  main: boolean;
  detour: boolean;
  slope: boolean;
  locks: boolean;
  structures: boolean;
};
export const visible = (p: Pin, l: Layers) =>
  p.kind === 'spawn' || p.kind === 'exit' || (isEnemy(p.kind) ? l.enemies : l.objects);
export function nearby(p: Vector2, pins: Pin[], tolerance: number) {
  let nearest: Pin | undefined;
  for (const pin of pins) {
    const d = distance(p, pin);
    if (d < tolerance) {
      nearest = pin;
      tolerance = d;
    }
  }
  return nearest;
}

const paper = {
  'crystal-fibre': [55, 101, 94],
  'cinder-ridge': [131, 80, 59],
  'ruptured-film': [60, 91, 125],
} as const;
function ground(f: Field, check: Inspection, layers: Layers) {
  const { access } = layers;
  const { cols, rows, land, heights } = f;
  const tile = document.createElement('canvas');
  tile.width = cols;
  tile.height = rows;
  const ctx = tile.getContext('2d')!,
    image = ctx.createImageData(cols, rows);
  const rgb = paper[f.world];
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) {
      tint(image, f, i, layers);
      continue;
    }
    const h = heights[i]!;
    const slope = (land[i - 1] ? h - heights[i - 1]! : 0) + (land[i - cols] ? h - heights[i - cols]! : 0);
    const contour =
      (land[i - 1] && Math.floor(h / 20) !== Math.floor(heights[i - 1]! / 20)) ||
      (land[i - cols] && Math.floor(h / 20) !== Math.floor(heights[i - cols]! / 20));
    const coast =
      !land[i - 1] ||
      !land[i + 1] ||
      !land[i - cols] ||
      !land[i + cols] ||
      i % cols === 0 ||
      i % cols === cols - 1;
    const shade =
      limit(slope * 5, -36, 44) + (contour ? 28 : 0) + (coast ? 50 : 0) + Math.sin(i * 443.71) * 2;
    const blocked = access && check.prev[i] === -1;
    image.data[i * 4] = blocked ? 112 : rgb[0] + shade + h * 0.75;
    image.data[i * 4 + 1] = blocked ? 62 : rgb[1] + shade + h * 0.49;
    image.data[i * 4 + 2] = blocked ? 58 : rgb[2] + shade + h * 0.24;
    image.data[i * 4 + 3] = 255;
    if (!blocked) tint(image, f, i, layers);
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

function rocks(f: Field) {
  const sheet = document.createElement('canvas');
  sheet.width = f.cols * f.unit;
  sheet.height = f.rows * f.unit;
  const ctx = sheet.getContext('2d')!;
  for (const { positions: v, indices, spec } of f.meshes) {
    ctx.beginPath();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i]! * 3,
        b = indices[i + 1]! * 3,
        c = indices[i + 2]! * 3;
      // Near and far faces overlap in plan. Give both the same winding so their projections form a union.
      const swap = (v[b]! - v[a]!) * (v[c + 1]! - v[a + 1]!) < (v[c]! - v[a]!) * (v[b + 1]! - v[a + 1]!);
      const u = swap ? c : b,
        t = swap ? b : c;
      ctx.moveTo(v[a]!, v[a + 1]!);
      ctx.lineTo(v[u]!, v[u + 1]!);
      ctx.lineTo(v[t]!, v[t + 1]!);
      ctx.closePath();
    }
    ctx.strokeStyle = spec.blocking ? '#162827' : '#c1e6d629';
    ctx.lineWidth = spec.blocking ? 4 : 1;
    ctx.stroke();
    ctx.fillStyle = spec.blocking ? '#91b0ad' : '#c1e6d61c';
    ctx.fill();
  }
  return sheet;
}

export class Plan {
  private ctx: CanvasRenderingContext2D;
  // Pan in world coordinates. A fit → locate pair may run before the next
  // paint and the observer can resize the canvas between selected events.
  private x = 0;
  private y = 0;
  private zoom = 1;
  private tile?: HTMLCanvasElement;
  private forms?: HTMLCanvasElement;
  private last?: Field;
  private access = false;
  private slope = false;
  private locks = true;
  scale = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** Static reference at one pixel per ground cell. Never include predicted
   * enemies, sight cones or access colours in the trial. */
  guideMap(f: Field, check: Inspection, layers: Layers) {
    const paper = ground(f, check, { ...layers, slope: false, locks: false, access: false });
    const g = paper.getContext('2d')!;
    if (this.forms && this.last?.meshes === f.meshes) g.drawImage(this.forms, 0, 0, f.cols, f.rows);
    g.scale(1 / f.unit, 1 / f.unit);
    const parts=check.surface?.structures ?? [];
    for (const part of parts.some(p=>p.habitat)?[...parts].sort((a,b)=>b.bottom-a.bottom):parts) {
      g.fillStyle = part.kind === 'roof' ? '#24323488' : part.habitat && part.kind==='cover' ? '#c58f58':'#d6c098';
      g.fillRect(part.x - part.sizeX / 2, part.y - part.sizeY / 2, part.sizeX, part.sizeY);
    }
    for (const deck of check.surface?.decks ?? []) {
      const halfX = deck.axis === 'x' ? deck.halfLength : deck.halfWidth;
      const halfY = deck.axis === 'y' ? deck.halfLength : deck.halfWidth;
      g.fillStyle = '#18292aab';
      g.fillRect(deck.x - halfX, deck.y - halfY, 2 * halfX, 2 * halfY);
      g.lineWidth = f.unit * 0.6;
      g.strokeStyle = '#ddb87f';
      g.strokeRect(deck.x - halfX, deck.y - halfY, 2 * halfX, 2 * halfY);
    }
    return { paper, unit: f.unit };
  }
  invalidate() {
    this.tile = undefined;
  }
  locate(p: Vector2, f: Field, zoom = 0) {
    if (zoom && this.zoom < zoom) {
      this.scale *= zoom / this.zoom;
      this.zoom = zoom;
    }
    this.x = (f.cols * f.unit) / 2 - p.x;
    this.y = (f.rows * f.unit) / 2 - p.y;
  }
  fit() {
    this.scale /= this.zoom;
    this.zoom = 1;
    this.x = 0;
    this.y = 0;
  }
  pan(dx: number, dy: number) {
    this.x += dx / this.scale;
    this.y += dy / this.scale;
  }
  at(e: MouseEvent): Vector2 {
    const b = this.canvas.getBoundingClientRect(),
      f = this.last!;
    return {
      x: (e.clientX - b.left - b.width / 2) / this.scale - this.x + (f.cols * f.unit) / 2,
      y: (e.clientY - b.top - b.height / 2) / this.scale - this.y + (f.rows * f.unit) / 2,
    };
  }
  get zoomPercent() {
    return Math.round(this.zoom * 100);
  }
  // Buttons keep the centre still. The wheel keeps the point under the
  // cursor still, using the same canvas-relative offset and scale limits.
  magnify(factor: number, cursor?: WheelEvent) {
    const before = this.zoom;
    let x = 0, y = 0;
    if (cursor) {
      const b = this.canvas.getBoundingClientRect();
      x = cursor.clientX - b.left - b.width / 2;
      y = cursor.clientY - b.top - b.height / 2;
    }
    this.zoom = limit(before * factor, 0.6, 8);
    this.pan(x * (before / this.zoom - 1), y * (before / this.zoom - 1));
    this.scale *= this.zoom / before;
  }
  draw(
    f: Field,
    check: Inspection,
    l: Layers,
    hover: Vector2 | undefined,
    radius: number,
    selected: string,
    guide?: Vector2,
    stepIndex = 4,
    facilityId = '',
    trace: TracePoint[] = [],
    overlays: PlanOverlays = {},
  ) {
    const { canvas, ctx: g } = this;
    const { clientWidth: w, clientHeight: h } = canvas,
      dpr = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const W = f.cols * f.unit,
      H = f.rows * f.unit;
    const s = (this.scale = Math.min((w - 26) / W, Math.max(80, h - (w < 600 ? 112 : 80)) / H) * this.zoom);
    const ox = (w - W * s) / 2 + this.x * s,
      oy = (h - H * s) / 2 + this.y * s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (
      !this.tile ||
      this.last?.land !== f.land ||
      this.last?.heights !== f.heights ||
      this.access !== l.access ||
      this.slope !== l.slope ||
      this.locks !== l.locks ||
      this.last?.locks !== f.locks ||
      (l.access && this.last !== f)
    )
      this.tile = ground(f, check, l);
    this.slope = l.slope;
    this.locks = l.locks;
    if (this.last?.meshes !== f.meshes) this.forms = rocks(f);
    this.access = l.access;
    this.last = f;
    g.save();
    g.translate(ox, oy);
    g.scale(s, s);
    g.imageSmoothingEnabled = false;
    g.shadowBlur = 16;
    g.shadowColor = '#060f10';
    g.shadowOffsetY = 7;
    g.drawImage(this.tile!, 0, 0, W, H);
    g.shadowBlur = g.shadowOffsetY = 0;
    g.shadowColor = 'transparent';
    const step = s > 0.4 ? 100 : 200;
    g.lineWidth = 1 / s;
    g.strokeStyle = '#c7f1da14';
    g.beginPath();
    for (let x = 0; x < W; x += step) {
      g.moveTo(x, 0);
      g.lineTo(x, H);
    }
    for (let y = 0; y < H; y += step) {
      g.moveTo(0, y);
      g.lineTo(W, y);
    }
    g.stroke();
    g.imageSmoothingEnabled = true;
    if (stepIndex >= 2) g.drawImage(this.forms!, 0, 0, W, H);
    if (l.blocks) {
      g.setLineDash([6 / s, 5 / s]);
      g.strokeStyle = '#f2daba98';
      for (const r of f.record.spatial.positiveLandRects) g.strokeRect(...r);
      g.strokeStyle = '#cfe9d766';
      if (stepIndex > 0)
        for (const hole of f.record.spatial.holes) for (const r of hole.rects) g.strokeRect(...r);
      g.setLineDash([]);
    }
    if (stepIndex === 4) drawSurvey(g, f, check, l, s, facilityId, trace, overlays);
    if (l.route && stepIndex === 4 && check.route.length) {
      g.beginPath();
      g.lineJoin = 'round';
      for (const i of check.route) {
        const p = center(f, i);
        g.lineTo(p.x, p.y);
      }
      g.strokeStyle = '#11272777';
      g.lineWidth = 4 / s;
      g.stroke();
      g.strokeStyle = '#9bf2dd';
      g.lineWidth = 1.8 / s;
      g.stroke();
    }
    const pins = stepIndex < 2 ? [] : f.pins.filter((p) => visible(p, l));
    for (const p of pins) {
      if (p.kind === 'paint' || p.kind === 'mist') {
        const { x, y, w, h, core } = colonyArea(f, p);
        g.strokeStyle = check.invalid.has(p.id) ? '#ff7653' : colors[p.kind];
        g.lineWidth = 1 / s;
        g.setLineDash([4 / s, 3 / s]);
        g.strokeRect(x, y, w, h);
        g.setLineDash([]);
        g.beginPath();
        g.arc(core.x, core.y, 3 / s, 0, Math.PI * 2);
        g.stroke();
      }
      if (!p.end) continue;
      g.strokeStyle = colors.patrol;
      g.lineWidth = 1.8 / s;
      g.setLineDash([4 / s, 3 / s]);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.end.x, p.end.y);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = colors.patrol;
      g.beginPath();
      g.arc(p.end.x, p.end.y, 2.2 / s, 0, Math.PI * 2);
      g.fill();
    }
    if (hover) {
      g.strokeStyle = '#f2e5cf';
      g.fillStyle = '#e9ebd218';
      g.lineWidth = 1.5 / s;
      g.beginPath();
      if (guide) {
        g.moveTo(guide.x, guide.y);
        g.lineTo(hover.x, hover.y);
        g.stroke();
        g.beginPath();
      }
      g.arc(hover.x, hover.y, radius || 4 / s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    if (overlays.changes && l.enemies) drawPatrolChanges(g, f, s);
    if (overlays.editGroup !== undefined && l.enemies) drawUnit(g, f, overlays.editGroup, s);
    g.restore();
    g.font = '600 13px "PingFang SC",sans-serif';
    const text = (name: string, x: number, y: number, color: string) => {
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = '#0b1919';
      g.strokeText(name, x, y);
      g.fillStyle = color;
      g.fillText(name, x, y);
    };
    const over = hover && nearby(hover, pins, 12 / s);
    for (const p of [...pins].reverse()) {
      const main = p.kind === 'spawn' || p.kind === 'exit',
        x = p.x * s + ox,
        y = p.y * s + oy;
      const r = main ? 8 : p.kind === 'cover' ? Math.max(5, 16 * s) : limit(8 * s, 4, 8);
      g.save();
      g.translate(x, y);
      if (p.id === selected || p === over || check.invalid.has(p.id)) {
        g.strokeStyle = check.invalid.has(p.id) ? '#ff613d' : '#fff2ce';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, r + 5, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath();
      if (p.kind === 'spawn' || p.kind === 'patrol') {
        g.moveTo(0, -r - 1);
        g.lineTo(r + 1, r);
        g.lineTo(-r - 1, r);
        g.closePath();
      } else if (p.kind === 'exit' || p.kind === 'loot') {
        g.rotate(Math.PI / 4);
        g.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      } else if (p.kind === 'cover' || p.kind === 'fuel') g.rect(-r, -r, r * 2, r * 2);
      else g.arc(0, 0, r + 1, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.strokeStyle = '#122120';
      g.stroke();
      g.fillStyle = colors[p.kind];
      g.fill();
      g.restore();
      if (main && !(l.districts && check.districts && stepIndex === 4))
        text(labels[p.kind], x, y - 15, colors[p.kind]);
    }
    if (overlays.playback) drawPlayback(g, overlays.playback, s, ox, oy);
    if (stepIndex === 4)
      placeNames(
        check,
        l,
        trace,
        s,
        ox,
        oy,
        { width: w, height: h, measure: (name) => g.measureText(name).width },
        text,
      );
    if (overlays.visit) drawVisit(g, overlays.visit, s, ox, oy);
    if (overlays.search) drawSearchReview(g, overlays.search, s, ox, oy, overlays.arrival);
    if (overlays.watch) {
      const w = overlays.watch;
      text('桥心', ox + w.origin.x * s, oy + w.origin.y * s - 15, '#fff7c3');
      const target = w.posts[overlays.post ?? 0];
      if (target) text(target.name, ox + target.point.x * s, oy + target.point.y * s - 17, '#ffb29b');
    }
    if (over && !['spawn', 'exit'].includes(over.kind)) {
      const previous = over.kind === 'patrol' ? beforePatrol(f, over)?.watch : undefined;
      const note = previous
        ? '第 ' + (previous.group + 1) + ' 组 · ' + duties[previous.duty] + '（原岗）'
        : f.record.notes.get(over.id);
      const name = over.name + (note ? ' · ' + note : '');
      const margin = Math.min(w / 2, 12 + name.length * 7);
      text(
        name,
        limit(over.x * s + ox, margin, w - margin),
        Math.max(22, over.y * s + oy - 16),
        colors[over.kind],
      );
    }
    for (const m of f.meshes)
      if ('rock-' + m.spec.id === selected) {
        const { minX, minY, maxX, maxY } = m.bounds;
        g.strokeStyle = '#ffd89b';
        g.lineWidth = 2;
        g.strokeRect(ox + minX * s - 3, oy + minY * s - 3, (maxX - minX) * s + 6, (maxY - minY) * s + 6);
      }
  }
}
