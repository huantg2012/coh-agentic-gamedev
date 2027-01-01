import { habitatPlan, habitatPoint } from '@/generation/world-study/rift-habitats';
import { deckPoint, maxSlope } from '@/generation/world-study/rift-surface';
import type { Vector2 } from '@/types/game-types';
import { facilities } from './facilities';
import type { Field } from './model';
import type { Layers } from './plan';
import { sightRadius, traceSight, type TracePoint } from './survey';
import type { Inspection } from './terrain';
import type { FacilityRoute } from './facility-route';
import { type Vantage, vantageColors } from './vantage';
export interface Overlays {
  changes?: boolean;
  watch?: Vantage;
  post?: number;
  via?: FacilityRoute;
  playback?: import('./rehearsal-view').Playback;
  visit?: import('./walkthrough').Walkthrough;
}
const images = new WeakMap<Vantage, HTMLCanvasElement>();
function drawWatch(g: CanvasRenderingContext2D, f: Field, w: Vantage) {
  let image = images.get(w);
  if (!image) {
    image = document.createElement('canvas');
    image.width = f.cols;
    image.height = f.rows;
    const pixels = image.getContext('2d')!;
    for (let i = 0; i < w.mask.length; i++)
      if (w.mask[i]) {
        pixels.fillStyle = vantageColors[w.mask[i]!]!;
        pixels.fillRect(i % f.cols, Math.floor(i / f.cols), 1, 1);
      }
    images.set(w, image);
  }
  g.save();
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 0.63;
  g.drawImage(image, 0, 0, f.cols * f.unit, f.rows * f.unit);
  g.restore();
}

const colors = { main: '#ffd48a', detour: '#92d9ff' };
export function grade(f: Field, i: number) {
  let ratio = 0;
  for (const j of [i - 1, i + 1, i - f.cols, i + f.cols]) {
    if (f.land[j] && Math.abs((j % f.cols) - (i % f.cols)) <= 1)
      ratio = Math.max(ratio, Math.abs(f.heights[i]! - f.heights[j]!) / f.unit);
  }
  return ratio;
}

export function tint(g: ImageData, f: Field, i: number, l: Layers) {
  if (l.slope && f.land[i]) {
    const ratio = grade(f, i) / maxSlope;
    g.data.set(
      ratio > 1 ? [239, 93, 67, 255] : [47 + 191 * ratio, 116 + 55 * ratio, 121 - 59 * ratio, 255],
      i * 4,
    );
  }
  if (l.locks && f.locks[i]) {
    const stripe = ((i % f.cols) + Math.floor(i / f.cols)) % 4 === 0;
    g.data.set(stripe ? [230, 206, 255, 255] : [117, 91, 160, 230], i * 4);
  }
}

export function drawSurvey(
  g: CanvasRenderingContext2D,
  f: Field,
  c: Inspection,
  l: Layers,
  s: number,
  selected: string,
  trace: TracePoint[],
  overlays: Overlays,
) {
  if (!c.surface) return;
  g.save();
  g.lineJoin = 'round';
  if (overlays.watch) drawWatch(g, f, overlays.watch);
  const line = (points: Vector2[], color: string, width: number, dashed = false) => {
    if (!points.length) return;
    g.beginPath();
    for (const p of points) g.lineTo(p.x, p.y);
    g.strokeStyle = '#0b1a22bb';
    g.lineWidth = (width + 2.7) / s;
    g.stroke();
    if (dashed) g.setLineDash([6 / s, 4 / s]);
    g.strokeStyle = color;
    g.lineWidth = width / s;
    g.stroke();
    g.setLineDash([]);
  };
  if (l.structures)
    for (const p of facilities(f)) {
      if (!p.hidden) {
        // Do not paint a seam along every grid strip of a curved structure.
        const sequence = p.habitat ? [...p.blocks].sort((a,b)=>b.bottom-a.bottom) : p.blocks;
        for (const part of sequence) {
          const roof = part.kind === 'roof';
          g.fillStyle = roof ? '#dddcc11f' : part.height < 30 ? '#dab07c' : '#142727';
          g.strokeStyle = roof ? '#f4dfae99' : '#eed7a7';
          g.lineWidth = 1 / s;
          const x = part.x - part.sizeX / 2,
            y = part.y - part.sizeY / 2;
          g.fillRect(x, y, part.sizeX, part.sizeY);
          if(!p.habitat)g.strokeRect(x, y, part.sizeX, part.sizeY);
        }
        if(p.habitat && p.id===selected){
          const pose=p.habitat;
          for (const [i,walk] of habitatPlan(pose.site).paths.entries()) {
            const pts=walk.points.map(uv=>habitatPoint(pose,uv));
            line(pts,i?'#ffb875':'#87ebd0',1.85,i===1);
            for(const tip of [pts[0]!,pts[pts.length-1]!]){
              g.fillStyle='#e6e2c5';
              g.beginPath();
              g.arc(tip.x,tip.y,2.8/s,0,2*Math.PI);
              g.fill();
            }
          }
        }
        if (p.deck) {
          const d = p.deck,
            h = d.halfLength,
            w = d.halfWidth;
          g.fillStyle = '#162829ae';
          g.fillRect(d.x - p.spanX / 2, d.y - p.spanY / 2, p.spanX, p.spanY);
          for (const sign of [-1, 1]) {
            line([deckPoint(d, -h, w * sign), deckPoint(d, h, w * sign)], '#ffe2af', 1.8);
            for (let a = 0; a < h - d.span; a += 22) {
              const start = (h - a) * sign;
              line(
                [
                  deckPoint(d, start, -w * 0.7),
                  deckPoint(d, start - sign * 10),
                  deckPoint(d, start, w * 0.7),
                ],
                '#ffe2afa6',
                1.2,
              );
            }
          }
          line([deckPoint(d, 0, -w - 16), deckPoint(d, 0, w + 16)], '#e3fff4', 1.8, true);
        }
      }
      const warning = c.issues.some((q) => q.id === p.id);
      if (selected === p.id || warning) {
        g.lineWidth = 2 / s;
        g.strokeStyle = warning ? '#ff775a' : '#fcf0c6';
        g.setLineDash([6 / s, 3 / s]);
        g.strokeRect(
          p.x - p.spanX / 2 - 5 / s,
          p.y - p.spanY / 2 - 5 / s,
          p.spanX + 10 / s,
          p.spanY + 10 / s,
        );
        g.setLineDash([]);
        // A half turn has the same floor plan. Mark the same end as in the
        // facility panel, keeping the triangle legible at survey zoom.
        if (selected === p.id && !p.hidden) {
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.heading * Math.PI / 2);
          g.translate((p.heading % 2 ? p.spanY : p.spanX) / 2, 0);
          g.scale(1 / s, 1 / s);
          g.beginPath();
          g.moveTo(14, 0);
          g.lineTo(3, -5);
          g.lineTo(3, 5);
          g.closePath();
          g.fillStyle = warning ? '#ff9166' : '#fcf0c6';
          g.strokeStyle = '#142727';
          g.lineWidth = 1.5;
          g.fill();
          g.stroke();
          g.restore();
        }
      }
    }
  for (const { points, route } of c.districts?.links ?? [])
    if (l[route]) line(points, colors[route], 2.4, route === 'detour');
  if (l.districts)
    for (const p of c.districts?.places ?? []) {
      g.beginPath();
      g.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      g.fillStyle = '#efdeb90e';
      g.fill();
      g.lineWidth = 1.2 / s;
      g.strokeStyle = '#f8e6bf85';
      g.stroke();
    }
  if (overlays.via) {
    line(overlays.via.points, '#85ffc0', 3.4);
    const raised = overlays.via.points.filter((p) => p.layer);
    if (raised.length) line(raised, '#fff3b0', 4.5);
  }
  if (overlays.watch) {
    const w = overlays.watch,
      q = w.posts[overlays.post ?? 0];
    g.beginPath();
    g.arc(w.origin.x, w.origin.y, w.radius, 0, Math.PI * 2);
    g.strokeStyle = '#c0eee0';
    g.lineWidth = 1.5 / s;
    g.stroke();
    if (q) line([w.origin, q.point], vantageColors[q.state] || '#ff9d88', 3, true);
    for (const p of q ? [w.origin, q.point] : [w.origin]) {
      g.beginPath();
      g.arc(p.x, p.y, 8 / s, 0, Math.PI * 2);
      g.fillStyle = p === w.origin ? '#fff7c3' : '#ff987a';
      g.fill();
      g.strokeStyle = '#132122';
      g.lineWidth = 2 / s;
      g.stroke();
    }
  }
  const [a, b] = trace;
  if (a) {
    g.beginPath();
    g.arc(a.x, a.y, sightRadius(a, f), 0, Math.PI * 2);
    g.fillStyle = '#89f7dc14';
    g.fill();
    g.lineWidth = 1.3 / s;
    g.strokeStyle = '#97e8d8';
    g.stroke();
    if (b) line([a, b], traceSight(c.surface, a, b, f.sightScale).sight ? '#afffe0' : '#ff7653', 3);
    for (const p of trace) {
      g.beginPath();
      g.arc(p.x, p.y, (p.layer ? 10 : 7) / s, 0, Math.PI * 2);
      g.strokeStyle = '#091317';
      g.lineWidth = 4 / s;
      g.stroke();
      g.lineWidth = 2 / s;
      g.strokeStyle = p.layer ? '#ffe1a5' : '#b0e6ff';
      g.stroke();
    }
  }
  g.restore();
}

export function placeNames(
  c: Inspection,
  l: Pick<Layers, 'districts'>,
  trace: TracePoint[],
  s: number,
  ox: number,
  oy: number,
  view: { width: number; height: number; measure: (name: string) => number },
  text: (name: string, x: number, y: number, color: string) => void,
) {
  const used: { x: number; y: number; half: number }[] = [];
  const label = (name: string, point: Vector2, color: string, below = false) => {
    const px = point.x * s + ox,
      py = point.y * s + oy;
    // Panning past a point should remove its label, not pin it to an edge.
    if (px < 0 || px > view.width || py < 0 || py > view.height) return;
    const half = view.measure(name) / 2 + 5;
    const x = Math.max(half, Math.min(view.width - half, px));
    const offsets = below ? [30, -18, 49, -37, 68, -56] : [-17, 27, -36, 46, -55, 65];
    const lines = offsets.map((v) => py + v).filter((y) => y >= 16 && y <= view.height - 6);
    const y =
      lines.find((y) => used.every((q) => Math.abs(q.x - x) >= q.half + half || Math.abs(q.y - y) >= 18)) ??
      lines[0];
    if (y === undefined) return;
    used.push({ x, y, half });
    text(name, x, y, color);
  };
  if (l.districts)
    for (const p of c.districts?.places ?? []) {
      const role = p.role;
      const name = role === 'arrival' ? '出生 · ' + p.name : role === 'exit' ? '撤离 · ' + p.name : p.name;
      label(
        name,
        p,
        role === 'depth' || role === 'landmark' ? colors.detour : role === 'exit' ? '#94ecdc' : colors.main,
      );
    }
  trace.forEach((p, i) =>
    label((i ? 'B' : 'A') + (p.layer ? ' · 桥面' : ' · 地面'), p, i ? '#b0e6ff' : '#ffe1a5', !!i),
  );
}
