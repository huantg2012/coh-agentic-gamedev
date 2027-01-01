/** Space shared by the worker, first-person scene and map workshop.
 * Horizontal coordinates are game x/y (Three x/z). All elevations use game
 * units, not renderer metres. The packed arrays have no scene ownership. */
import type { HabitatPose } from './rift-habitats';
import { shellBlocksRay } from './rift-canopy';
import { TileType } from '@/types/game-types';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { NativeVolumeMesh } from './native-volume-geometry';
import { keeperEyeHeight } from '@/config/rift-distance';
import type { Vector2 } from '@/types/game-types';
import type { DistrictPlan } from './rift-districts';
import type { RiftWeather } from './rift-weather';

/** Draft-only art direction. The footprint and traversal still use the
 * unsigned axis, but a half turn must swap both ends of the model. */
interface OrientedPart extends Vector2 {
  readonly reversed?: true;
}
export interface RiftDeck extends OrientedPart {
  readonly axis: 'x' | 'y';
  readonly halfLength: number;
  readonly halfWidth: number;
  /** Distance from the centre to the start of each solid approach ramp. */
  readonly span: number;
  readonly rise: number;
  readonly thickness: number;
  readonly name: string;
}
export interface RiftBlock extends OrientedPart {
  /** Shared origin of every wall, low bank and roof strip of a drawn site. */
  readonly habitat?: HabitatPose;
  /** A square footprint cannot encode which way the model faces. */
  readonly sideways?: true;
  /** Moving a draft wall must not regenerate its asymmetric root pattern. */
  readonly patternOrigin?: Vector2;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly height: number;
  /** Clear space under a lintel or canopy. */
  readonly bottom: number;
  readonly kind: 'wall' | 'post' | 'roof' | 'cover' | 'supply';
  readonly place: string;
}
export interface RiftSurface {
  readonly cols: number;
  readonly rows: number;
  readonly unit: number;
  readonly heights: Float32Array;
  /** Per-cell top of the floor-bound matter, relative to terrain. Void absorbs light. */
  readonly cover: Float32Array;
  /** Walls and steep ground added to the original plan (no overhead members). */
  readonly blocked: Uint8Array;
  readonly ceiling: Float32Array;
  /** A ground path cannot enter the solid undersides of the approaches. */
  readonly ramps: Uint8Array;
  readonly decks: readonly RiftDeck[];
  readonly structures: readonly RiftBlock[];
  readonly districts: DistrictPlan;
  readonly weather?: RiftWeather;
}

export const strikeHeight = {waist:14, shoulder:27} as const;
export const maxSlope = 5 / 8;
export const rockVerticalScale = 1.4;
export const deckSideClearance = 10;

/** Consistent triangular interpolation. Same diagonal as the terrain mesh.
 * The outermost strip extends its last sample into the background. */
export function groundHeight(s: Pick<RiftSurface,'heights'|'cols'|'rows'|'unit'>, x: number, y: number): number {
  const u = Math.min(s.cols - 1, Math.max(0, x / s.unit - .5));
  const v = Math.min(s.rows - 1, Math.max(0, y / s.unit - .5));
  const ix = Math.min(s.cols - 2, Math.floor(u)), iy = Math.min(s.rows - 2, Math.floor(v));
  const i = iy * s.cols + ix, a = u - ix, b = v - iy, h = s.heights;
  return a + b <= 1
    ? h[i]! * (1 - a - b) + h[i + 1]! * a + h[i + s.cols]! * b
    : h[i + s.cols + 1]! * (a + b - 1) + h[i + 1]! * (1 - b) + h[i + s.cols]! * (1 - a);
}

export const deckLong = (d: RiftDeck, x: number, y: number) => d.axis === 'x' ? x - d.x : y - d.y;
export const deckCross = (d: RiftDeck, x: number, y: number) => d.axis === 'x' ? y - d.y : x - d.x;
export function deckRise(d: RiftDeck, x: number, y: number): number {
  if (Math.abs(deckCross(d, x, y)) > d.halfWidth) return 0;
  const ramp = (d.halfLength - Math.abs(deckLong(d, x, y))) / (d.halfLength - d.span);
  return d.rise * Math.min(1, Math.max(0, ramp));
}
export function deckPoint(d: RiftDeck, along: number, across = 0): Vector2 {
  return d.axis === 'x' ? {x:d.x + along, y:d.y + across} : {x:d.x + across, y:d.y + along};
}
export function floorHeight(s: RiftSurface | undefined, x: number, y: number, layer = 0): number {
  if (!s) return 0;
  const h = groundHeight(s, x, y);
  if (layer) for (const deck of s.decks) {
    const rise = deckRise(deck, x, y);
    if (rise > 0) return h + rise;
  }
  return h;
}

/** A body can go up from either end or cross beneath the horizontal span.
 * The layer is carried across the ambiguous shared XY position. The outer
 * rail stops sideways departures; no implicit falling or teleporting. */
export function validSurfaceLayer(s: RiftSurface, p: Vector2, layer: number): boolean {
  if (layer !== 0 && layer !== 1) return false;
  for (const d of s.decks) {
    const along = Math.abs(deckLong(d, p.x, p.y)), across = Math.abs(deckCross(d, p.x, p.y));
    if (layer === 1 && along < d.halfLength && across <= d.halfWidth - deckSideClearance) return true;
    if (layer === 0 && along > d.span - deckSideClearance && along < d.halfLength + deckSideClearance &&
        across < d.halfWidth + deckSideClearance &&
        !(along >= d.halfLength && across <= d.halfWidth - deckSideClearance)) return false;
  }
  return layer === 0;
}

/** Test the *whole* step, including an editor teleport or a fast dash.
 * The caller applies the native void / triangle / wall sweep separately. */
export function surfaceLayerStep(s: RiftSurface, from: Vector2, to: Vector2, layer: number): number {
  const dx = to.x - from.x, dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (s.unit / 2)));
  if (!Number.isFinite(steps) || steps > (s.cols + s.rows) * 2) return -1;
  let x = from.x, y = from.y;
  for (let k = 1; k <= steps; k++) {
    const px = from.x + dx * (k / steps), py = from.y + dy * (k / steps);
    const col = Math.floor(px / s.unit), row = Math.floor(py / s.unit);
    if (col < 0 || row < 0 || col >= s.cols || row >= s.rows || s.blocked[row * s.cols + col]) return -1;
    let next = 0;
    for (const d of s.decks) {
      const along = Math.abs(deckLong(d, px, py)), across = Math.abs(deckCross(d, px, py));
      if (along >= d.halfLength + deckSideClearance || across >= d.halfWidth + deckSideClearance) continue;
      const lane = across <= d.halfWidth - deckSideClearance;
      if (layer || Math.abs(deckLong(d, x, y)) >= d.halfLength) {
        if (!lane) return -1;
        if (along < d.halfLength) next = 1;
      } else if (along > d.span - deckSideClearance) return -1;
    }
    x = px; y = py; layer = next;
  }
  return layer;
}

function cellBlocksRay(s: RiftSurface, index: number, h: number, x: number, y: number): boolean {
  const ceiling = s.ceiling[index]!;
  return h <= s.cover[index]! || (ceiling > 0 && h >= ceiling &&
    (h <= ceiling + lintelThickness || shellBlocksRay(s, x, y, h)));
}

/** A diagonal segment can enter the end wall of the bridge and leave at
 * the side of the ramp between consecutive samples. Intersect both faces
 * analytically. Interpolate in the same order in both directions, leaving
 * a single exterior corner tangent and an open span unobstructed. */
function crossesAbutment(s: RiftSurface, d: RiftDeck, a: Vector2, b: Vector2, z0: number, z1: number) {
  const u = deckLong(d, a.x, a.y), v = deckLong(d, b.x, b.y);
  const left = Math.min(u, v), right = Math.max(u, v);
  if (right <= -d.span || left >= d.span || (left >= -d.span && right <= d.span)) return false;
  const p = u < v ? a : b, q = u < v ? b : a;
  const start = u < v ? z0 : z1, end = u < v ? z1 : z0;
  for (let side = -1; side <= 1; side += 2) {
    const face = side * d.span;
    if (left >= face || right <= face) continue;
    const t = (face - left) / (right - left);
    const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
    if (Math.abs(deckCross(d, x, y)) < d.halfWidth &&
        start + (end - start) * t <= groundHeight(s, x, y) + d.rise) return true;
  }
  return false;
}

/** Visibility and strikes share the same obstructions, using distinct source
 * and target heights. Thin overhead surfaces require crossing tests even for
 * a nearly vertical ray with no significant horizontal travel. */
export function surfaceRay(s: RiftSurface, a: Vector2, b: Vector2, fromLayer = 0, toLayer = 0,
  offsetA = keeperEyeHeight, offsetB = keeperEyeHeight): boolean {
  const z0 = floorHeight(s, a.x, a.y, fromLayer) + offsetA;
  const z1 = floorHeight(s, b.x, b.y, toLayer) + offsetB;
  const dx = b.x - a.x, dy = b.y - a.y;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (s.unit / 2)),
    Math.ceil(Math.abs(z1 - z0) / 2));
  if (!Number.isFinite(steps) || steps > 4096) return false;
  for (const d of s.decks) if (crossesAbutment(s, d, a, b, z0, z1)) return false;
  let lastCol = -1, lastRow = -1;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, x = a.x + dx * t, y = a.y + dy * t;
    const col = Math.floor(x / s.unit), row = Math.floor(y / s.unit);
    if (col < 0 || row < 0 || col >= s.cols || row >= s.rows) return false;
    const h = z0 + (z1 - z0) * t - groundHeight(s, x, y);
    if (cellBlocksRay(s, row * s.cols + col, h, x, y)) return false;
    // A half-cell step can cross one boundary on each axis. Between the two
    // crossings the ray passes through a third cell, even for a very short cut.
    if (k && col !== lastCol && row !== lastRow) {
      const xFirst = lastRow * s.cols + col, yFirst = row * s.cols + lastCol;
      if (s.cover[xFirst] || s.cover[yFirst] || s.ceiling[xFirst] || s.ceiling[yFirst]) {
        const tx = (Math.max(col, lastCol) * s.unit - a.x) / dx;
        const ty = (Math.max(row, lastRow) * s.unit - a.y) / dy;
        const mid = (tx + ty) / 2;
        const mx = a.x + dx * mid, my = a.y + dy * mid;
        const height = z0 + (z1 - z0) * mid - groundHeight(s, mx, my);
        if (Math.abs(tx - ty) < 1e-12) {
          // Two diagonal walls meeting at a vertex leave no opening.
          if (cellBlocksRay(s, xFirst, height, mx, my) && cellBlocksRay(s, yFirst, height, mx, my)) return false;
        } else if (cellBlocksRay(s, tx < ty ? xFirst : yFirst, height, mx, my)) return false;
      }
    }
    lastCol = col; lastRow = row;
    for (const d of s.decks) {
      const rise = deckRise(d, x, y);
      if (rise && h <= rise && (rise < d.rise || h >= rise - d.thickness)) return false;
    }
  }
  return true;
}

export const lintelThickness = 6;
export function surfaceBlockCells(s: {cols:number;rows:number;unit:number}, p: RiftBlock, visit:(i:number)=>void) {
  const left = Math.max(0,Math.floor((p.x - p.sizeX/2) / s.unit)), top = Math.max(0,Math.floor((p.y - p.sizeY/2) / s.unit));
  const right = Math.min(s.cols,Math.ceil((p.x + p.sizeX/2) / s.unit)), bottom = Math.min(s.rows,Math.ceil((p.y + p.sizeY/2) / s.unit));
  for(let row=top; row<bottom; row++) for(let col=left; col<right; col++) visit(row*s.cols+col);
}

/** Projection already computed by the native volume rasterizer, including
 * low rocks. A wall's footprint and its optical height are independent. */
export function packSurface(layout: Pick<GeneratedRiftLayout,'tileMap'>, districts: DistrictPlan, heights: Float32Array,
  rockHeights: Float32Array, structures: readonly RiftBlock[], decks: readonly RiftDeck[], weather?: RiftWeather): RiftSurface {
  const { cols, rows, tileSize:unit, tiles } = layout.tileMap, n = cols * rows;
  if (heights.length !== n || rockHeights.length !== n || unit !== 8) throw Error('地表尺寸与地块不一致。');
  const blocked = new Uint8Array(n), cover = new Float32Array(n), ramps = new Uint8Array(n), ceiling = new Float32Array(n);
  const s = {cols, rows, unit, heights, blocked, cover, ramps, ceiling, districts, structures, decks, weather};
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const i = row * cols + col, tile = tiles[row]![col];
    if (tile === TileType.VOID) { cover[i] = Infinity; continue; }
    if (tile === TileType.WALL) cover[i] = rockHeights[i]! * rockVerticalScale;
    for (const j of [i - 1, i + 1, i - cols, i + cols]) {
      if (j < 0 || j >= n || Math.abs((j % cols) - col) > 1) continue;
      if (Math.abs(heights[i]! - heights[j]!) > unit * maxSlope &&
          tiles[Math.floor(j / cols)]?.[j % cols] !== TileType.VOID) blocked[i] = 1;
    }
    for (const d of decks) {
      const x = (col + .5) * unit, y = (row + .5) * unit, along = Math.abs(deckLong(d, x, y));
      if (along > d.span && along < d.halfLength && Math.abs(deckCross(d,x,y)) < d.halfWidth) ramps[i] = 1;
    }
  }
  for (const part of structures) surfaceBlockCells(s,part,i => {
    if (part.bottom > 0) ceiling[i] = part.bottom;
    else { blocked[i] = 1; cover[i] = Math.max(cover[i]!,part.height); }
  });
  return s;
}

/** Manually placed low blocks share a draft tag, never a room identity. */
export const trialCover = { sizeX: 24, sizeY: 24, bottom: 0, height: 23 } as const;

export function rebaseTrialSurface(source: RiftSurface, layout: Pick<GeneratedRiftLayout,'tileMap'>, heights: Float32Array,
  meshes: readonly NativeVolumeMesh[], covers: readonly Vector2[], weather: RiftWeather | undefined,
  rockHeights: Float32Array): RiftSurface {
  if (meshes.some(mesh => !Number.isFinite(mesh.spec.x) || !Number.isFinite(mesh.spec.y))) throw Error('岩体坐标无效。');
  const structures = source.structures.filter(p => p.place !== 'trial');
  for (const p of covers) structures.push({x:p.x,y:p.y,place:'trial',kind:'cover',...trialCover});
  return packSurface(layout,source.districts,heights,rockHeights,structures,source.decks,weather);
}
