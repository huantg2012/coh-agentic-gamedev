import assert from 'node:assert/strict';
import * as T from 'three';
import { siteWear, wearAttribute } from '@/systems/crystal/site-wear';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { deckPoint, type RiftSurface } from '@/generation/world-study/rift-surface';
import { fromProduction } from '@/dev/map-workshop/model';
import { draftSurface, editFacility, facilities } from '@/dev/map-workshop/facilities';

const read = (s: RiftSurface, data: Int8Array, x: number, z: number) => {
  const i = (Math.floor(z / s.unit) * s.cols + Math.floor(x / s.unit)) * 4;
  return [...data.slice(i, i + 4)];
};
for (const [world, seed] of [
  ['crystal-fibre', 156],
  ['cinder-ridge', 92],
  ['ruptured-film', 156],
] as const) {
  const recipe = createR100ProductionRecipe(world, seed, 'low');
  const map = createR100ProductionMap(recipe);
  const f = fromProduction({ world, seed, grade: 'low' }, recipe, map, 0);
  const s = map.native!.surface!;
  const baseline = siteWear(s);
  assert.deepEqual(siteWear(draftSurface(f)!), baseline);
  const d = s.decks[0]!;
  const lane = d.axis === 'x' ? 0 : 1;
  const strength = (u: number, v: number) => {
    const p = deckPoint(d, u, v);
    return read(s, baseline, p.x, p.y);
  };
  for (const sign of [-1, 1]) {
    const foot = strength(sign * (d.halfLength + 9), 2);
    const cross = strength(2, sign * (d.halfWidth + 4));
    assert(foot[lane]! > 60 && !foot[1 - lane], 'approach');
    assert(cross[1 - lane]! > 60 && !cross[lane], 'underpass');
    assert(strength(sign * (d.span + 6), 0)[2]! > 0, 'abutment');
  }
  const bare = { ...s, decks: [], structures: [] };
  assert(!siteWear(bare).some(Boolean));
  const flat = {
    ...bare,
    cover: new Float32Array(s.cover.length),
    blocked: new Uint8Array(s.blocked.length),
    ramps: new Uint8Array(s.ramps.length),
  };
  for (const id of ['bridge', facilities(f).find((p) => p.type === 'building')!.id]) {
    const at = { x: 320, y: 320 };
    let shifted = editFacility(f, id, at);
    let direction: number | undefined;
    for (let k = 0; k < 4; k++) {
      const item = facilities(shifted).find((p) => p.id === id)!;
      const q = { ...flat, decks: item.deck ? [item.deck] : [], structures: item.blocks };
      const mask = siteWear(q);
      const centre = read(q, mask, at.x, at.y);
      const now = centre[0] ? 0 : 1;
      if (direction !== undefined) assert.notEqual(direction, now);
      direction = now;
      assert(centre[direction]! > 60 && !centre[1 - direction]);
      if (!item.deck) {
        const sill = item.blocks.find((p) => p.kind === 'cover')!;
        const underWindow = read(q, mask, sill.x, sill.y);
        assert(underWindow[2]! > 90 && !underWindow[0] && !underWindow[1], 'window is not an aisle');
        assert.equal(now, item.blocks.some((p) => p.kind === 'wall' && p.sizeX > p.sizeY) ? 0 : 1);
      }
      const blocked = q.blocked.slice();
      blocked[40 * q.cols + 40] = 1;
      const centreBlock = read(q, siteWear({ ...q, blocked }), at.x, at.y);
      assert(!centreBlock[0] && !centreBlock[1]);
      const moved = editFacility(shifted, id, { x: 768, y: 768 });
      const second = facilities(moved).find((p) => p.id === id)!;
      const after = siteWear({ ...flat, decks: second.deck ? [second.deck] : [], structures: second.blocks });
      assert.deepEqual(read(flat, after, 320, 320), [0, 0, 0, 0]);
      assert.deepEqual(read(flat, after, 768, 768), centre);
      shifted = editFacility(shifted, id, 'turn');
    }
  }
  const coordinates = [];
  for (let i = -160; i < 160; i += 8) {
    const x = d.x + i,
      z = d.y;
    coordinates.push(x - 4, 0, z + 4, x + 4, 0, z - 4, x, 0, z);
  }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(coordinates, 3));
  const probe = wearAttribute(s, g);
  let nonzero = 0;
  for (let i = 0; i < probe.count; i += 3) {
    for (let channel = 0; channel < 4; channel++) {
      const a = probe.getComponent(i, channel),
        b = probe.getComponent(i + 1, channel);
      if (a || b) nonzero++;
      assert(Math.abs((a + b) * 0.5 - probe.getComponent(i + 2, channel)) <= 0.51 / 127);
    }
  }
  assert(nonzero);
  for (let i = 0; i < s.cover.length; i++) {
    if (s.blocked[i] || s.ramps[i] || s.cover[i]! > 0) assert(!baseline[i * 4] && !baseline[i * 4 + 1]);
  }
  assert.deepEqual(siteWear(s), baseline);
  console.log(world, '桥上、桥下、门、窗与转向后的地面磨损正确');
}
