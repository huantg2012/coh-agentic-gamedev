import { metresText, riftUnitsPerMetre } from '@/config/rift-distance';
import { routeName, wayName, type Journey, type RouteKind, type Travel } from './rehearsal';
import type { TracePoint } from './survey';
import type { VisitSample } from './walkthrough';

type Mark = TracePoint & { stop: boolean; direction?: number };
export interface RouteGuide {
  label: string;
  destination: 'exit' | 'station';
  length: number;
  marks: Mark[];
}

// Detach only the player path. The recorder never needs to retain predicted
// enemy positions, visibility masks, or a copy of the workshop field.
export function routeGuide(route: RouteKind, way: Travel, journey: Journey): RouteGuide {
  const label = route === 'exit' ? routeName.exit : routeName[route] + ' · ' + (journey.passage?.name ?? wayName[way]);
  return guidedPath(label, journey, 'exit');
}

export function stationGuide(name: string, journey: Journey): RouteGuide {
  return guidedPath('至' + name, journey, 'station');
}

function guidedPath(label: string, journey: Journey, destination: RouteGuide['destination']): RouteGuide {
  const marks: Mark[] = [];
  let next = 2 * riftUnitsPerMetre;
  const points: (TracePoint & { walked: number; stop?: string })[] = journey.passage
    ? journey.samples.flatMap((q) => q.bends ? [...q.bends, q] : [q])
    : journey.samples;
  for (const { x, y, walked, layer, stop } of points) {
    const last = marks[marks.length - 1];
    if (last && last.x === x && last.y === y && last.layer === layer) {
      if (stop) last.stop = true;
      continue;
    }
    const mark: Mark = { x, y, layer, stop: !!stop };
    if (last && walked >= next) {
      mark.direction = Math.atan2(y - last.y, x - last.x);
      next += 4 * riftUnitsPerMetre;
    }
    marks.push(mark);
  }
  return {
    label,
    destination,
    length: journey.samples[journey.samples.length - 1]!.walked,
    marks,
  };
}

// A loop can revisit the same position. Measure lateral separation only,
// never infer how much of the itinerary was completed or searched.
export function guideOffset(guide: RouteGuide, at: TracePoint) {
  let nearest = Infinity,
    other = Infinity,
    x = at.x,
    y = at.y;
  const points = guide.marks;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!,
      b = points[i + 1] ?? a;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const squared = dx * dx + dy * dy;
    // At a ramp seam the floor assignment is known at the two sampled
    // endpoints. Do not project an upper position onto the floor below.
    const u =
      a.layer === b.layer && squared
        ? Math.min(1, Math.max(0, ((at.x - a.x) * dx + (at.y - a.y) * dy) / squared))
        : 0;
    const px = a.x + u * dx,
      py = a.y + u * dy;
    const d = (px - at.x) ** 2 + (py - at.y) ** 2;
    if (a.layer !== at.layer) other = Math.min(other, d);
    else if (d < nearest) {
      nearest = d;
      x = px;
      y = py;
    }
  }
  // One half-body is enough tolerance for the short gap at each ramp joint.
  return { x, y, distance: Math.sqrt(nearest), differentLevel: other <= 100 && nearest > 100 };
}

function lineText(at: TracePoint, offset: ReturnType<typeof guideOffset>) {
  if (offset.differentLevel) return at.layer ? '参照线在下层' : '参照线在桥面';
  if (!Number.isFinite(offset.distance)) return '参照线不经过这一层';
  return '距同层参照线 ' + metresText(offset.distance);
}

export function offsetText(guide: RouteGuide, at: TracePoint, offset = guideOffset(guide, at)) {
  const side = lineText(at, offset);
  if (guide.destination !== 'station') return side;
  // The last mark is the interaction position, not the item. Even a zero
  // horizontal distance cannot prove arrival on this layer or a completed search.
  const seat = guide.marks[guide.marks.length - 1]!;
  const layer = seat.layer === at.layer ? '' : seat.layer ? '桥面' : '下层';
  const range = Math.hypot(seat.x - at.x, seat.y - at.y);
  const distance = range > 0 && range < 0.05 * riftUnitsPerMetre ? '不足 0.1 米' : metresText(range);
  return side + '\n' + layer + '站位 · 水平直线 ' + distance;
}

const mint = '#82ead8';
const gold = '#ffcd79';
function routeStroke(
  g: CanvasRenderingContext2D,
  route: RouteGuide,
  scale: number,
  layer: number,
  mini: boolean,
) {
  for (const same of [false, true]) {
    g.beginPath();
    for (let i = 1; i < route.marks.length; i++) {
      const a = route.marks[i - 1]!,
        b = route.marks[i]!;
      if ((a.layer === layer) !== same) continue;
      g.moveTo(a.x * scale, a.y * scale);
      g.lineTo(b.x * scale, b.y * scale);
    }
    g.lineWidth = same ? 3 : 2;
    g.strokeStyle = same ? mint : '#93a1ad';
    g.stroke();
  }
  for (const p of route.marks) {
    const x = p.x * scale,
      y = p.y * scale;
    g.fillStyle = p.layer === layer ? mint : '#93a1ad';
    if (p.stop) {
      g.fillStyle = '#fff1bc';
      g.fillRect(x - 4, y - 4, 8, 8);
    } else if (p.direction !== undefined) {
      g.save();
      g.translate(x, y);
      g.rotate(p.direction);
      g.beginPath();
      g.moveTo(5, 0);
      g.lineTo(-4, -5);
      g.lineTo(-4, 5);
      g.closePath();
      g.strokeStyle = '#0c1c20';
      g.lineWidth = 1;
      g.stroke();
      g.fill();
      g.restore();
    }
  }
  if (mini || route.destination === 'station') {
    const last = route.marks[route.marks.length - 1]!;
    g.beginPath();
    g.arc(last.x * scale, last.y * scale, 6, 0, 2 * Math.PI);
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
  }
}

export function drawReference(g: CanvasRenderingContext2D, guide: RouteGuide, at: TracePoint, scale: number) {
  g.save();
  routeStroke(g, guide, scale, at.layer, false);
  const gap = guideOffset(guide, at);
  if (gap.distance > 10 && Number.isFinite(gap.distance)) {
    g.beginPath();
    g.setLineDash([3, 4]);
    g.moveTo(at.x * scale, at.y * scale);
    g.lineTo(gap.x * scale, gap.y * scale);
    g.strokeStyle = '#f2eccc';
    g.lineWidth = 1.5;
    g.stroke();
  }
  g.restore();
}

/** Parent-owned overlay. The trial never receives navigation, a target,
 * or synthetic movement. Hiding this aid does not alter the recording. */
export interface GuidedTrial {
  guide: RouteGuide;
  paper: HTMLCanvasElement;
  unit: number;
}
export function trialGuide({ guide, paper, unit }: GuidedTrial, focus: () => void) {
  const panel = document.querySelector<HTMLElement>('#trial-guide')!;
  const toggle = document.querySelector<HTMLButtonElement>('#toggle-guide')!;
  const canvas = panel.querySelector('canvas')!;
  const status = panel.querySelector('output')!;
  status.style.whiteSpace = 'pre-line';
  const g = canvas.getContext('2d')!;
  let current: VisitSample | undefined;
  panel.querySelector('strong')!.textContent = guide.label;
  panel.querySelector('span')!.textContent = guide.destination === 'station'
    ? '○ 翻找站位　灰线在另一层　到位长按 E'
    : guide.marks.some((m) => m.stop)
      ? '■ 搜索点　○ 撤离点　灰线在另一层'
      : '○ 撤离点　沿地面前进，不翻找';
  panel.hidden = toggle.hidden = false;
  toggle.setAttribute('aria-pressed', 'true');
  function update(p?: VisitSample) {
    current = p;
    if (panel.hidden) return;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 240, 144);
    if (!p) {
      status.textContent = '等待试走开始';
      return;
    }
    const gap = guideOffset(guide, p);
    status.textContent = (p.layer ? '桥面' : '地面') + ' · ' + offsetText(guide, p, gap);
    // Same orientation as the plan. Zoom out on a detour to keep a nearby
    // portion of the intended path on screen.
    const scale = Math.min(0.52, 57 / Math.max(1, Number.isFinite(gap.distance) ? gap.distance : 0));
    g.save();
    g.translate(120 - p.x * scale, 72 - p.y * scale);
    g.lineCap = 'round';
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 0.66;
    g.drawImage(paper, 0, 0, paper.width * unit * scale, paper.height * unit * scale);
    g.globalAlpha = 1;
    routeStroke(g, guide, scale, p.layer, true);
    g.restore();
    g.save();
    g.translate(120, 72);
    g.rotate(p.facing ?? 0);
    g.beginPath();
    g.moveTo(11, 0);
    g.lineTo(-8, -7);
    g.lineTo(-4, 0);
    g.lineTo(-8, 7);
    g.closePath();
    g.fillStyle = gold;
    g.strokeStyle = '#101b1e';
    g.lineWidth = 3;
    g.stroke();
    g.fill();
    g.restore();
  }
  // Moving focus out of the trial pauses the game. A pointer click here
  // only changes a visual aid. Tab and real window switches still pause.
  toggle.onmousedown = (event) => event.preventDefault();
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-pressed', String(!panel.hidden));
    update(current);
    focus();
  };
  return {
    update,
    close() {
      toggle.onmousedown = toggle.onclick = null;
      toggle.hidden = panel.hidden = true;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
