// Cross the corners of the actual meshes between successive half-cell ray samples.
import assert from 'node:assert/strict';
import * as T from 'three';
import { keeperEyeHeight } from '@/config/rift-distance.ts';
import { TileType } from '@/types/game-types.ts';
import { bodyHasSupport } from '@/systems/ai/physical-grid.ts';
import { TileGrid } from '@/systems/tile-grid.ts';
import { createRiftRelief } from '@/generation/world-study/rift-relief.ts';
import { facilityParts } from '@/generation/world-study/rift-facilities.ts';
import {
  deckPoint,
  deckLong,
  floorHeight,
  packSurface,
  strikeHeight,
  surfaceRay,
  validSurfaceLayer,
} from '@/generation/world-study/rift-surface.ts';
import { buildRiftStructures } from '@/systems/crystal/rift-structures.ts';
import { hasLineOfSight } from '@/utils/grid-raycast';

const cols = 48,
  rows = 48,
  unit = 8;
const tileMap = {
  cols,
  rows,
  tileSize: unit,
  tiles: Array.from({ length: rows }, () => Array(cols).fill(TileType.FLOOR)),
};
const relief = {
  flat: (_u: number) => 0,
  rising: (u: number) => u / 4,
  falling: (u: number) => -u / 4,
  ridge: (u: number) => Math.max(0, 6 - Math.abs(Math.abs(u) - 48) / 2),
  hollow: (u: number) => Math.min(0, -6 + Math.abs(Math.abs(u) - 48) / 2),
};
const worlds = [
  ['crystal-fibre', 'grove'],
  ['cinder-ridge', 'ridge'],
  ['ruptured-film', 'inlet'],
] as const;
let count = 0;
for (const [worldId, archetype] of worlds) {
  const parts = facilityParts(createRiftRelief(worldId), archetype);
  for (const axis of ['x', 'y'] as const) {
    const d = parts.crossing(192, 192, axis);
    for (const [profile, h] of Object.entries(relief)) {
      const heights = Float32Array.from({ length: rows * cols }, (_, i) =>
        h(deckLong(d, ((i % cols) + 0.5) * unit, (Math.floor(i / cols) + 0.5) * unit)),
      );
      const s = packSurface(
        { tileMap },
        { archetype, name: worldId, links: [], places: [] },
        heights,
        new Float32Array(cols * rows),
        [],
        [d],
      );
      const grid = new TileGrid(tileMap, s);
      const meshes = buildRiftStructures(s);
      const record = (
        name: string,
        a: { x: number; y: number },
        b: { x: number; y: number },
        z: number,
        l0 = 0,
        l1 = 0,
      ) => {
        for (const [p, layer] of [
          [a, l0],
          [b, l1],
        ] as const) {
          assert(validSurfaceLayer(s, p, layer));
          if (layer === 0) assert(bodyHasSupport(grid, p, 10, 10));
        }
        const z0 = floorHeight(s, a.x, a.y, l0) + z,
          z1 = floorHeight(s, b.x, b.y, l1) + z;
        const start = new T.Vector3(a.x, z0, a.y),
          end = new T.Vector3(b.x, z1, b.y);
        const hit = new T.Raycaster(
          start,
          end.clone().sub(start).normalize(),
          0,
          start.distanceTo(end),
        ).intersectObjects(meshes, false)[0];
        const visible = surfaceRay(s, a, b, l0, l1, z, z);
        if (z === keeperEyeHeight && l0 === 0 && l1 === 0) assert.equal(hasLineOfSight(grid, a, b), visible);
        count++;
        return { worldId, axis, profile, name, a, b, z, l0, l1, visible, hit: hit?.point.toArray() };
      };
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const pt = (a: number, b: number) => deckPoint(d, u * a, v * b);
          for (const [label, y, expect] of [
            ['inside', 52, false],
            ['insideLip', 59.5, false],
            ['tangent', 60, true],
            ['outsideLip', 60.5, true],
            ['wide', 68, true],
            ['solid', 44, false],
          ] as const) {
            const p = pt(36, 20),
              q = pt(76, y);
            for (const z of [strikeHeight.waist, keeperEyeHeight])
              for (const [a, b] of [
                [p, q],
                [q, p],
              ] as const) {
                const sample = record(label, a, b, z);
                const detail = JSON.stringify(sample);
                if (label !== 'tangent') assert.equal(!sample.hit, expect, detail);
                assert.equal(sample.visible, expect, detail);
              }
          }
          // High rays crossing the face above the walk surface must remain open.
          for (const [a, b] of [
            [pt(36, 20), pt(76, 52)],
            [pt(76, 52), pt(36, 20)],
          ] as const) {
            const sample = record('above', a, b, 80);
            assert(sample.visible && !sample.hit, JSON.stringify(sample));
          }
        }
      // The central underpass is not a wall.
      for (const side of [-1, 1])
        for (const z of [strikeHeight.waist, keeperEyeHeight]) {
          const through = record('through', deckPoint(d, 0, side * 56), deckPoint(d, 0, -side * 56), z);
          assert(through.visible && !through.hit, JSON.stringify(through));
        }
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        for (const m of [mesh.material].flat()) m.dispose();
      }
    }
  }
}
assert.equal(count, 3240);
console.log('三地桥台遮挡通过，共', count, '条射线，覆盖两轴、五种地形、腰高、眼高、相切、越顶和桥下通视。');
