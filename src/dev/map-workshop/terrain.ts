import { mix32 } from '@/generation/seed-fork';
import type { Vector2 } from '@/types/game-types';
import { cell, center, distance, inside, limit, type Field, type Kind, type Pin } from './model';

export type Brush = 'fill' | 'cut' | 'raise' | 'lower' | 'level';
export function stamp(f: Field, tool: Brush, p: Vector2, radius: number, strength: number) {
  const { cols, rows, unit, land, heights } = f;
  const x0 = Math.max(0, Math.floor((p.x - radius) / unit)),
    x1 = Math.min(cols - 1, Math.floor((p.x + radius) / unit));
  const y0 = Math.max(0, Math.floor((p.y - radius) / unit)),
    y1 = Math.min(rows - 1, Math.floor((p.y + radius) / unit));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * cols + x,
        d = distance(p, center(f, i)) / radius;
      if (d > 1) continue;
      if (tool === 'cut' || tool === 'fill') {
        land[i] = Number(tool === 'fill');
        if (!land[i]) heights[i] = 0;
      } else if (land[i]) {
        const v = (1 - d * d) ** 2,
          h = heights[i]!;
        heights[i] =
          tool === 'level' ? h * (1 - v) : limit(h + (tool === 'raise' ? 1 : -1) * v * strength, -90, 180);
      }
    }
}

// Explicit recipes replace the editable terrain only. The production surface remains available for comparison.
export function relief(f: Field, style: 'ridge' | 'bowl' | 'flat', amplitude: number): Field {
  const heights = new Float32Array(f.land.length);
  if (style !== 'flat') {
    const phase = (mix32(f.seed, 'relief') / 0x100000000) * Math.PI * 2;
    for (let i = 0; i < heights.length; i++)
      if (f.land[i]) {
        const { x, y } = center(f, i),
          u = x / (f.cols * f.unit) - 0.5,
          v = y / (f.rows * f.unit) - 0.5;
        const cross = v + 0.16 * Math.sin(u * 8 + phase) + 0.034 * Math.sin(x / 62);
        const large =
          style === 'ridge'
            ? Math.exp(-cross * cross * 30) * (0.77 + 0.23 * Math.cos(u * 13))
            : Math.min(1, 3.2 * (u * u + v * v)) - 0.37;
        const ripple = 0.13 * Math.sin(x / 117 + phase) * Math.cos(y / 96) + 0.05 * Math.cos((x + y) / 42 + phase);
        heights[i] = limit((large + ripple) * amplitude, -90, 180);
      }
  }
  return { ...f, heights };
}

// A fast design check, distinct from the expedition's route and encounter acceptance tests.
// At 8-unit cell centres a 20×20 body needs the surrounding 3×3 ground tiles.
export function inspect(f: Field) {
  const { land, heights, cols, unit, pins } = f;
  const walk = new Uint8Array(land.length);
  const prev = new Int32Array(land.length).fill(-1);
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    min = Math.min(min, heights[i]!);
    max = Math.max(max, heights[i]!);
    if (f.solids[i] || i % cols === 0 || i % cols === cols - 1) continue;
    if (
      land[i - 1] &&
      land[i + 1] &&
      land[i - cols - 1] &&
      land[i - cols] &&
      land[i - cols + 1] &&
      land[i + cols - 1] &&
      land[i + cols] &&
      land[i + cols + 1]
    )
      walk[i] = 1;
  }
  for (const p of pins)
    if (p.kind === 'cover') {
      const range = Math.ceil(26 / unit);
      for (let y = -range; y <= range; y++)
        for (let x = -range; x <= range; x++) {
          const i = cell(f, p) + y * cols + x;
          if (walk[i] && distance(center(f, i), p) < 26) walk[i] = 0;
        }
    }
  const start = cell(f, pins.find((p) => p.kind === 'spawn')!),
    exit = cell(f, pins.find((p) => p.kind === 'exit')!);
  const queue: number[] = [];
  if (walk[start]) {
    prev[start] = start;
    queue.push(start);
  }
  const dirs = [1, -1, cols, -cols];
  for (let j = 0; j < queue.length; j++) {
    const i = queue[j]!;
    for (const step of dirs) {
      const n = i + step;
      if (!walk[n] || prev[n] !== -1 || Math.abs(heights[i]! - heights[n]!) > 5) continue;
      prev[n] = i;
      queue.push(n);
    }
  }
  const route: number[] = [];
  if (prev[exit] !== -1)
    for (let i = exit; ; i = prev[i]!) {
      route.push(i);
      if (i === start) break;
    }
  const accessible = (p: Vector2) => inside(f, p) && prev[cell(f, p)] !== -1;
  const leg = (p: Vector2, q: Vector2) => {
    if (!accessible(p) || !accessible(q) || distance(p, q) < unit) return false;
    const dx = q.x - p.x,
      dy = q.y - p.y,
      steps = Math.ceil(distance(p, q) / (unit * 0.5));
    if (f.collision.displacementFraction(p, 10, 10, dx, dy) < 1) return false;
    let last = cell(f, p);
    for (let k = 1; k <= steps; k++) {
      const i = cell(f, { x: p.x + (dx * k) / steps, y: p.y + (dy * k) / steps });
      const diagonal = Math.abs(last - i) > 1 && Math.abs(last - i) !== cols;
      if (!walk[i] || Math.abs(heights[i]! - heights[last]!) > (diagonal ? Math.SQRT2 : 1) * 5) return false;
      last = i;
    }
    return true;
  };
  const invalid = new Set<string>();
  for (const p of pins)
    if (
      p.kind === 'cover' ? !land[cell(f, p)] || f.solids[cell(f, p)] : !accessible(p) || (p.end && !leg(p, p.end))
    )
      invalid.add(p.id);
  const floating = f.meshes.filter((m) => m.spec.blocking && !land[cell(f, m.spec)]).length;
  return {
    route,
    invalid,
    walk,
    prev,
    leg,
    floating,
    min: min === Infinity ? 0 : min,
    max: max === -Infinity ? 0 : max,
  };
}
export type Inspection = ReturnType<typeof inspect>;

// Sample reachable ground, leaving an open strip along the current route for static cover.
export function scatter(f: Field, check: Inspection, kind: Kind, name: string, count: number) {
  const pins = f.pins.slice();
  const path = check.route.map((i) => center(f, i));
  const offset = mix32(f.seed, kind + '-' + pins.length);
  for (let k = 0; k < 1200 && pins.length < f.pins.length + count; k++) {
    const i = mix32(offset, String(k)) % f.land.length;
    if (check.prev[i] === -1) continue;
    const p = center(f, i);
    if (pins.some((q) => distance(p, q) < (q.kind === 'spawn' ? 140 : 80))) continue;
    if (kind === 'cover') {
      if (path.some((q) => distance(p, q) < 48)) continue;
      const obstructs = pins.some((q) => {
        if (!q.end) return false;
        const dx = q.end.x - q.x,
          dy = q.end.y - q.y;
        const t = limit(((p.x - q.x) * dx + (p.y - q.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
        return distance(p, { x: q.x + t * dx, y: q.y + t * dy }) < 36;
      });
      if (obstructs) continue;
    }
    const pin: Pin = { ...p, kind, name, id: newId(pins) };
    if (kind === 'patrol') {
      const angle = (mix32(offset, 'dir' + k) / 0x100000000) * Math.PI * 2;
      const q = {
        x: p.x + Math.round(Math.cos(angle) * 12) * f.unit,
        y: p.y + Math.round(Math.sin(angle) * 12) * f.unit,
      };
      if (!check.leg(p, q)) continue;
      pin.end = q;
    }
    pins.push(pin);
  }
  return { ...f, pins };
}

export function newId(pins: Pin[]) {
  let i = pins.length;
  while (pins.some((p) => p.id === 'draft-' + i)) i++;
  return 'draft-' + i;
}
