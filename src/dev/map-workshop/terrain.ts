import { makeRelief } from '@/generation/world-study/rift-relief';
import { surfaceLayerStep, trialCover } from '@/generation/world-study/rift-surface';
import { bodyPathClear } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import { accessibleSpace, facilityIssues, districtSurvey } from './survey';
import { patrolStartConflicts } from './patrol-starts';
import { mix32 } from '@/generation/seed-fork';
import type { Vector2 } from '@/types/game-types';
import {
  cell,
  center,
  colonyArea,
  distance,
  limit,
  snapColony,
  type Field,
  type Kind,
  type Pin,
} from './model';

export type Brush = 'fill' | 'cut' | 'raise' | 'lower' | 'level' | 'lock' | 'unlock';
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
      if (tool === 'lock' || tool === 'unlock') {
        f.locks[i] = Number(tool === 'lock');
        continue;
      }
      if (f.locks[i]) continue;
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
        const ripple =
          0.13 * Math.sin(x / 117 + phase) * Math.cos(y / 96) + 0.05 * Math.cos((x + y) / 42 + phase);
        heights[i] = limit((large + ripple) * amplitude, -90, 180);
      }
  }
  for (let i = 0; i < heights.length; i++) if (f.locks[i]) heights[i] = f.heights[i]!;
  return { ...f, heights };
}

/** Regenerate relief around the edited landmark, deep resource and new
 * ramps. Keep the source recipe, generation seed and painted locks intact. */
export function regenerateRelief(f: Field, check: Inspection): Field {
  const { surface, districts, tiles } = check;
  if (!surface || !districts || !f.reliefPolicy) return f;
  for (const role of ['arrival', 'landmark', 'depth'])
    if (!districts.places.some((p) => p.role === role)) {
      const place = surface.districts.places.find((p) => p.role === role)!;
      throw Error('请先恢复「' + place.name + '」的点位，再按地点重算地貌。');
    }
  const heights = makeRelief(tiles, districts, f.reliefPolicy, f.geometrySeed, surface.decks, surface.structures.find(p=>p.habitat)?.habitat);
  for (let i = 0; i < heights.length; i++) if (f.locks[i]) heights[i] = f.heights[i]!;
  return { ...f, heights };
}

type Space = ReturnType<typeof accessibleSpace>;
function colonyFits(f: Field, c: Space, pin: Pin) {
  const { x, y, w, h, core } = colonyArea(f, pin);
  const { unit, cols, rows } = f;
  if (x < 0 || y < 0 || x + w > cols * unit || y + h > rows * unit || !c.accessible(core)) return false;
  for (let py = y; py < y + h; py += unit)
    for (let px = x; px < x + w; px += unit) {
      const i = cell(f, { x: px, y: py });
      if (!f.land[i] || f.walls[i]) return false;
    }
  return true;
}

/** Trial cover is a 24 × 24 solid. Check its entire base and keep the bridge
 * lane, pillars, wall blocks and neighbouring cover out of the footprint.
 * An unobstructed spot underneath a shelter roof remains legal. */
function coverFits(f: Field, c: Space, p: Vector2, pins: Pin[]) {
  const { x, y } = p,
    { unit, rows, cols } = f;
  const radius = trialCover.sizeX / 2;
  if (
    x < radius ||
    y < radius ||
    x + radius > cols * unit ||
    y + radius > rows * unit ||
    !f.collision.supports(p, radius, radius)
  )
    return false;
  for (let row = Math.floor((y - radius) / unit); row < (y + radius) / unit; row++)
    for (let col = Math.floor((x - radius) / unit); col < (x + radius) / unit; col++) {
      const i = row * cols + col;
      if (!f.land[i] || f.walls[i]) return false;
    }
  function overlaps(q: Vector2, w: number, h: number) {
    return Math.abs(x - q.x) < radius + w / 2 && Math.abs(y - q.y) < radius + h / 2;
  }
  if (pins.some((q) => q !== p && q.kind === 'cover' && overlaps(q, radius * 2, radius * 2))) return false;
  if (
    c.surface?.structures.some((q) => q.bottom === 0 && q.place !== 'trial' && overlaps(q, q.sizeX, q.sizeY))
  )
    return false;
  return !c.surface?.decks.some((q) =>
    overlaps(
      q,
      2 * (q.axis === 'x' ? q.halfLength : q.halfWidth),
      2 * (q.axis === 'y' ? q.halfLength : q.halfWidth),
    ),
  );
}

// Both levels are traversable. Ground-only encounters cannot borrow the
// upper walk surface when testing the two ends of a patrol.
export function inspect(f: Field) {
  const { land, heights, cols, unit, pins } = f;
  const space = accessibleSpace(f);
  const { walk, accessible, surface } = space;
  const ground = surface && new TileGrid(space.tiles, surface);
  const leg = (p: Vector2, q: Vector2) => {
    if (!accessible(p) || !accessible(q) || distance(p, q) < unit) return false;
    const dx = q.x - p.x,
      dy = q.y - p.y,
      steps = Math.ceil(distance(p, q) / (unit * 0.5));
    if (f.collision.displacementFraction(p, 10, 10, dx, dy) < 1) return false;
    // The rock probe excludes facilities. A diagonal can clip a doorpost
    // between samples and make the live guard detour off the displayed line.
    if (ground && !bodyPathClear(ground, p, 10, 10, dx, dy)) return false;
    if (surface && surfaceLayerStep(surface, p, q, 0) !== 0) return false;
    let last = cell(f, p);
    for (let k = 1; k <= steps; k++) {
      const i = cell(f, { x: p.x + (dx * k) / steps, y: p.y + (dy * k) / steps });
      const diagonal = Math.abs(last - i) > 1 && Math.abs(last - i) !== cols;
      if (!walk[i] || Math.abs(heights[i]! - heights[last]!) > (diagonal ? Math.SQRT2 : 1) * 5) return false;
      last = i;
    }
    return true;
  };
  const patrolConflicts = patrolStartConflicts(f);
  const invalid = new Set(patrolConflicts);
  for (const p of pins) {
    if (p.kind === 'paint' || p.kind === 'mist') {
      if (!colonyFits(f, space, p)) invalid.add(p.id);
    } else if (
      p.kind === 'cover' ? !coverFits(f, space, p, pins) : !accessible(p) || (p.end && !leg(p, p.end))
    )
      invalid.add(p.id);
  }
  const floating = f.meshes.filter((m) => m.spec.blocking && !land[cell(f, m.spec)]).length;
  return {
    ...space,
    invalid,
    patrolConflicts,
    leg,
    floating,
    issues: facilityIssues(f, space),
    districts: districtSurvey(f, space),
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
    const pin = snapColony(f, { ...center(f, i), kind, name, id: newId(pins) });
    const p: Vector2 = pin;
    if ((kind === 'paint' || kind === 'mist') && !colonyFits(f, check, pin)) continue;
    if (pins.some((q) => distance(p, q) < (q.kind === 'spawn' ? 140 : 80))) continue;
    if (kind === 'cover') {
      if (!coverFits(f, check, p, pins) || path.some((q) => distance(p, q) < 48)) continue;
      const obstructs = pins.some((q) => {
        if (!q.end) return false;
        const dx = q.end.x - q.x,
          dy = q.end.y - q.y;
        const t = limit(((p.x - q.x) * dx + (p.y - q.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
        return distance(p, { x: q.x + t * dx, y: q.y + t * dy }) < 36;
      });
      if (obstructs) continue;
    }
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
