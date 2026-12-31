// TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-patrol-corners.ts
import assert from 'node:assert/strict';
import { editFacility, facilities } from '@/dev/map-workshop/facilities';
import type { Field, Pin } from '@/dev/map-workshop/model';
import { roomContents } from '@/dev/map-workshop/room-shelter';
import { weatherShelter } from '@/generation/world-study/rift-weather';
import { inspect } from '@/dev/map-workshop/terrain';
import { NativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { deckPoint, packSurface, surfaceLayerStep } from '@/generation/world-study/rift-surface';
import { bodyPathClear, createMovementOccluders } from '@/systems/ai/physical-grid';
import { GridPathfinder } from '@/systems/pathfinding';
import { TileGrid } from '@/systems/tile-grid';
import { TileType } from '@/types/game-types';

const cols = 80,
  rows = 80,
  count = rows * cols;
const tiles = Array.from({ length: rows }, () => Array<number>(cols).fill(TileType.FLOOR));
const tileMap = { cols, rows, tileSize: 8, tiles };
const heights = new Float32Array(count),
  rockHeights = new Float32Array(count);
const native = { definition: { instances: [] }, meshes: [] };
const parts = facilityParts(createRiftRelief('ruptured-film'), 'inlet');
const hall = { x: 176, y: 168 };
const surface = packSurface(
  { tileMap },
  { archetype: 'inlet', name: '', places: [], links: [] },
  heights,
  rockHeights,
  [
    ...parts.walls(hall, 'x', 'hall', 40, parts.wallLength),
    parts.roof(hall, 'x', 'hall', 96, parts.wallLength + 16),
    parts.supply({ x: 464, y: 168, sizeX: 48, sizeY: 16 }, 'stock'),
  ],
  [parts.crossing(320, 440, 'x')],
);
const pins: Pin[] = [
  { id: 'spawn', kind: 'spawn', name: '', x: 60, y: 60 },
  { id: 'exit', kind: 'exit', name: '', x: 580, y: 580 },
];
const fixture: Partial<Field> = {
  cols,
  rows,
  unit: 8,
  land: new Uint8Array(count).fill(1),
  heights,
  rockHeights,
  surface,
  solids: new Uint8Array(count),
  walls: new Uint8Array(count),
  pins,
  edits: [],
  meshes: [],
  collision: new NativeBodyCollision(native, tileMap),
};
const initial = fixture as Field;

// The same floor without an expedition surface has neither portals nor
// pillars. Preserve the old direct query and its original void check.
{
  const old = { ...initial, surface: undefined };
  const a = { x: 156, y: 444 },
    b = { x: 484, y: 444 };
  assert(inspect(old).leg(a, b));
  const land = old.land.slice();
  land[55 * cols + 40] = 0;
  assert(!inspect({ ...old, land }).leg(a, b));
}

for (const site of facilities(initial))
  for (const field of [initial, editFacility(initial, site.id, 'turn')]) {
    const part = facilities(field).find((p) => p.id === site.id)!;
    const check = inspect(field),
      s = check.surface!;
    assert.deepEqual(check.issues, []);
    if (part.deck) {
      // Ground patrols may walk under the crossing. The upper route remains
      // accessible to the keeper, never as a shortcut for a ground patrol.
      const d = part.deck;
      assert(check.leg(deckPoint(d, 4, -68), deckPoint(d, 4, 68)));
      assert(check.accessible(d, 0) && check.accessible(d, 1));
      const a = deckPoint(d, -164, 4),
        b = deckPoint(d, 164, 4);
      assert.equal(surfaceLayerStep(s, a, d, 0), 1);
      assert.equal(surfaceLayerStep(s, d, b, 1), 0);
      assert(!check.leg(a, b));
      continue;
    }
    if (part.type === 'building') {
      const inside: Pin = { id: 'a', kind: 'loot', x: part.x, y: part.y, name: '污染物' };
      const at = (offset: number): Pin => ({
        id: 'b',
        kind: 'fuel',
        name: '薪柴',
        x: part.x + (part.spanX > part.spanY ? part.spanX / 2 + offset : 0),
        y: part.y + (part.spanX > part.spanY ? 0 : part.spanY / 2 + offset),
      });
      const edge = at(-4),
        outside = at(4);
      assert.equal(weatherShelter(s, edge.x, edge.y, 0), 'roof');
      assert.equal(weatherShelter(s, outside.x, outside.y, 0), undefined);
      assert.equal(roomContents(s, part.id, [edge]), '檐口有薪柴');
      assert.equal(roomContents(s, part.id, [outside]), '屋内无物资');
      assert.equal(roomContents(s, part.id, [inside, edge]), '屋内有污染物，檐口有薪柴');
      const edited = editFacility(field, part.id, 'toggle');
      assert.equal(roomContents(inspect(edited).surface, part.id, [inside]), '');
    }
    const block = part.blocks.find((b) => b.kind === 'supply' || b.kind === 'post')!;
    const x = block.x - block.sizeX / 2,
      y = block.y - block.sizeY / 2;
    const grid = new TileGrid(check.tiles, s);
    const solid = new NativeBodyCollision({ ...native, surface: s }, check.tiles);
    const ai = new GridPathfinder(grid, createMovementOccluders(grid), 20);
    const start = { x: x - 20, y: y + 4 },
      end = { x: x + 4, y: y - 20 };
    // The nine half-cell intervals miss the midpoint (-8,-8) relative to the
    // corner. Here the real body overlaps 2x2; a tangent at (-10,-10) is legal.
    for (const [a, b] of [
      [start, end],
      [end, start],
    ] as const) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      assert(check.accessible(a) && check.accessible(b));
      assert.equal(field.collision.displacementFraction(a, 10, 10, dx, dy), 1);
      assert.equal(surfaceLayerStep(s, a, b, 0), 0);
      assert(solid.displacementFraction(a, 10, 10, dx, dy) < 1);
      assert(!bodyPathClear(grid, a, 10, 10, dx, dy));
      const out = Array.from({ length: 12 }, () => ({ x: 0, y: 0 }));
      assert(ai.findPatrolPath(a, b, out, 256) > 1, 'a real guard needs a detour');
      const pin: Pin = { ...a, kind: 'patrol', name: '', id: 'guard', end: b };
      assert(
        inspect({ ...field, pins: [...pins, pin] }).invalid.has(pin.id),
        'draft allowed a clipped patrol',
      );
    }
    const tangent = { x: x + 20, y: y - 52 };
    assert(bodyPathClear(grid, start, 10, 10, 40, -56));
    assert(check.leg(start, tangent) && check.leg(tangent, start));
    assert(check.leg({ ...start, x: start.x - 8 }, { ...end, y: end.y - 8 }));
  }
console.log('PASS workshop patrol corners, rotated doors and supplies, underpasses and bridge access');
