import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { wearFinish } from './site-wear-finish';

// The four signed bytes at a cell centre are the weights of the east/west
// and north/south paths, contact darkening and the weighted lateral offset.
// No paths are inferred between separate buildings or towards resource pins.
const fade = (x: number, start: number, end: number) => 1 - T.MathUtils.smoothstep(x, start, end);

export function siteWear(s: RiftSurface) {
  const { cols, rows, unit, decks, structures } = s;
  const grid = new Int8Array(cols * rows * 4);
  function patch(
    centre: { x: number; y: number },
    alongX: boolean,
    half: number,
    width: number,
    stamp: (along: number, across: number, cell: number) => void,
  ) {
    const rx = alongX ? half : width;
    const ry = alongX ? width : half;
    const endX = Math.min(cols, Math.ceil((centre.x + rx) / unit));
    const endY = Math.min(rows, Math.ceil((centre.y + ry) / unit));
    for (let j = Math.max(0, Math.floor((centre.y - ry) / unit)); j < endY; j++) {
      for (let i = Math.max(0, Math.floor((centre.x - rx) / unit)); i < endX; i++) {
        const x = (i + 0.5) * unit - centre.x;
        const y = (j + 0.5) * unit - centre.y;
        stamp(alongX ? x : y, alongX ? y : x, j * cols + i);
      }
    }
  }
  function track(cell: number, alongX: boolean, amount: number, offset: number) {
    if (s.blocked[cell] || s.cover[cell]! > 0 || s.ramps[cell]) return;
    const i = cell * 4;
    const strength = Math.round(127 * amount);
    if (strength <= Math.max(grid[i]!, grid[i + 1]!)) return;
    grid[i] = alongX ? strength : 0;
    grid[i + 1] = alongX ? 0 : strength;
    grid[i + 3] = Math.round(T.MathUtils.clamp(offset / 40, -1, 1) * strength);
  }
  function darken(cell: number, amount: number) {
    const i = cell * 4 + 2;
    grid[i] = Math.max(grid[i]!, Math.round(127 * amount));
  }

  for (const deck of decks) {
    const { span, halfLength: half, halfWidth: width } = deck;
    const alongX = deck.axis === 'x';
    patch(deck, alongX, half + 64, width + 56, (u, v, cell) => {
      const a = Math.abs(u),
        b = Math.abs(v);
      // The cart lane ends at the foot of each ramp. The underpass goes
      // across the bridge, perpendicular to the upper traffic.
      track(cell, alongX, fade(Math.abs(a - half), 14, 64) * fade(b, width * 0.48, width + 4), v);
      track(cell, !alongX, fade(a, span * 0.35, span * 0.82) * fade(b, width + 6, width + 56), u);
      const depth = Math.max(a - half, b - width);
      const abutment = Math.max(span - a, depth);
      darken(cell, Math.max(0.84 * fade(abutment, -4, 16), 0.36 * fade(depth, -7, 11)));
    });
  }
  for (const p of structures) {
    if (p.kind !== 'roof') {
      const rx = p.sizeX * 0.5,
        ry = p.sizeY * 0.5;
      patch(p, true, rx + 16, ry + 16, (u, v, cell) => {
        const d = Math.hypot(Math.max(Math.abs(u) - rx, 0), Math.max(Math.abs(v) - ry, 0));
        darken(cell, fade(d, 0, 16));
      });
      continue;
    }
    // A square roof cannot tell the doors from the low window. The intact
    // long wall does, even after a quarter turn or a shortened open porch.
    const wall = structures.find((q) => q.place === p.place && q.kind === 'wall');
    if (!wall) continue;
    const alongX = wall.sizeX > wall.sizeY;
    const half = (alongX ? p.sizeX : p.sizeY) * 0.5;
    const clearance =
      Math.abs(alongX ? p.y - wall.y : p.x - wall.x) - 0.5 * (alongX ? wall.sizeY : wall.sizeX);
    const width = Math.max(0, Math.min(34, clearance - 3));
    if (!width) continue;
    patch(p, alongX, half + 48, width, (u, v, cell) => {
      const a = Math.abs(u);
      const scuff = 0.68 + 0.32 * fade(Math.abs(a - half + 8), 8, 38);
      track(cell, alongX, scuff * fade(a, half + 4, half + 48) * fade(Math.abs(v), width * 0.48, width), v);
    });
  }
  return grid;
}

/** The workshop splits the field's triangles once more. Resample the same
 * cell-centre field onto those midpoints, including its diagonal edges. */
export function wearAttribute(s: RiftSurface, geometry: T.BufferGeometry) {
  const { cols, rows, unit } = s;
  const grid = siteWear(s);
  const position = geometry.getAttribute('position');
  const data = new Int8Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / unit - 0.5,
      y = position.getZ(i) / unit - 0.5;
    if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1) continue;
    const u = Math.floor(x),
      v = Math.floor(y);
    const k = (v * cols + u) * 4;
    if (u === x && v === y) {
      for (let j = 0; j < 4; j++) data[i * 4 + j] = grid[k + j]!;
    } else {
      const a = k + (x === u ? 0 : 4),
        b = k + (y === v ? 0 : cols * 4);
      for (let j = 0; j < 4; j++) data[i * 4 + j] = Math.round((grid[a + j]! + grid[b + j]!) * 0.5);
    }
  }
  return new T.BufferAttribute(data, 4, true);
}

export function bindSiteWear(s: RiftSurface | undefined, geometry: T.BufferGeometry, bed: T.Material) {
  if (!s || (!s.decks.length && !s.structures.length)) return;
  geometry.setAttribute('siteWear', wearAttribute(s, geometry));
  const finish = s.districts.archetype;
  const prepare = bed.onBeforeCompile;
  const key = bed.customProgramCacheKey();
  // The forest and ridge share one program with their rocks. Only the bed
  // owns this attribute. Set all four components to zero on other meshes.
  Object.assign(bed, { defaultAttributeValues: { siteWear: [0, 0, 0, 0] } });
  bed.customProgramCacheKey = () => key + '/site-wear/' + finish;
  bed.onBeforeCompile = (shader, renderer) => {
    prepare.call(bed, shader, renderer);
    const vary = 'varying vec4 tread; varying vec2 treadXZ;\n';
    shader.vertexShader =
      'attribute vec4 siteWear;\n' +
      vary +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'tread = siteWear; treadXZ = position.xz;\n#include <project_vertex>',
      );
    shader.fragmentShader =
      vary +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        wearFinish(finish) + '\n#include <lights_physical_fragment>',
      );
  };
}
