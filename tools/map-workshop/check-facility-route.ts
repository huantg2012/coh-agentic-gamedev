/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-facility-route.ts [--all] */
import assert from 'node:assert/strict';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { NativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { habitatPlan, habitatPoint } from '@/generation/world-study/rift-habitats';
import { deckPoint, floorHeight, surfaceLayerStep } from '@/generation/world-study/rift-surface';
import { editFacility, facilities, type Facility } from '@/dev/map-workshop/facilities';
import { facilityRoutes, type FacilityRoute } from '@/dev/map-workshop/facility-route';
import { center, distance, fromProduction, type Field, type Source } from '@/dev/map-workshop/model';
import { inspect, type Inspection } from '@/dev/map-workshop/terrain';
import type { Vector2 } from '@/types/game-types';

function verify(f: Field, c: Inspection, p: Facility, line: FacilityRoute) {
  const s = c.surface!,
    plan = c.districts!;
  const { points, route, way } = line;
  const instances = f.meshes.map((m) => ({
    ...m.spec,
    role: m.spec.blocking ? ('solid' as const) : ('relief' as const),
  }));
  const body = new NativeBodyCollision({ definition: { instances }, meshes: f.meshes, surface: s }, c.tiles);
  assert.equal(line.baseline, plan[route]!.length);
  const links = plan.links.filter((l) => l.route === route);
  const anchors = [links[0]!.from, ...links.map((l) => l.to)];
  const at = (pos: Vector2, start = 0, layer = 0) =>
    points.findIndex((q, i) => i >= start && distance(q, pos) < 0.001 && q.layer === layer);
  let next = 0;
  for (const id of anchors) {
    next = at(plan.places.find((a) => a.id === id)!, next);
    assert(next >= 0, 'Missing or out-of-order anchor ' + id);
  }
  assert.equal(next, points.length - 1);
  assert.equal(
    points.some((q) => q.layer === 1),
    way === 'over',
  );
  if (p.habitat) {
    const pose = p.habitat;
    const path = habitatPlan(pose.site).paths[way === 'through' ? 0 : 1];
    assert.equal(line.passage?.name, path.name);
    const bends = path.points.map((uv) => habitatPoint(pose, uv));
    const follows = (ordered: Vector2[]) => {
      let i = -1;
      return ordered.every((q) => (i = at(q, i + 1)) >= 0);
    };
    assert(follows(bends) || follows(bends.reverse()), path.name + ' 缺少入口或转角');
  } else {
    const d = p.deck;
    const portal = (sign: number) =>
      d
        ? way === 'over'
          ? deckPoint(d, sign * (d.halfLength + 16))
          : deckPoint(d, 0, sign * (d.halfWidth + 16))
        : p.spanX > p.spanY
          ? { x: p.x + sign * (p.spanX / 2 + 12), y: p.y }
          : { x: p.x, y: p.y + sign * (p.spanY / 2 + 12) };
    assert(
      [-1, 1].some((sign) => {
        const a = at(portal(sign)),
          mid = at(p, a, Number(way === 'over'));
        return a >= 0 && mid > a && at(portal(-sign), mid) > mid;
      }),
      'Route must traverse both portals',
    );
  }
  let length = 0,
    climb = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      d = distance(a, b);
    assert(d > 0 && d <= f.unit + 0.001);
    assert.equal(surfaceLayerStep(s, a, b, a.layer), b.layer);
    assert.equal(body.displacementFraction(a, 10, 10, b.x - a.x, b.y - a.y), 1);
    length += d;
    climb += Math.max(0, floorHeight(s, b.x, b.y, b.layer) - floorHeight(s, a.x, a.y, a.layer));
  }
  assert(Math.abs(line.length - length) < 0.001);
  assert(Math.abs(line.climb - climb) < 0.001);
}

function check(source: Source, edits = false) {
  const recipe = createR100ProductionRecipe(source.world, source.seed, source.grade);
  const f = fromProduction(source, recipe, createR100ProductionMap(recipe), 0);
  const c = inspect(f),
    list = facilities(f);
  const bridge = list.find((p) => p.deck)!;
  assert(bridge && list.some((p) => p.type === 'building'));
  if (f.reliefPolicy?.siteRule === 3) assert(list.some((p) => p.habitat));
  const timings: string[] = [];
  for (const p of list) {
    const start = performance.now();
    const lines = facilityRoutes(f, c, p);
    const ms = performance.now() - start;
    if (p.type === 'supply') {
      assert.equal(lines.length, 0);
      continue;
    }
    timings.push(p.id + ' ' + ms.toFixed(1) + 'ms');
    assert.equal(facilityRoutes(f, c, p), lines, 'cached lines');
    const expected = p.deck ? ['over', 'under'] : p.habitat ? ['through', 'alternate'] : ['through'];
    for (const label of ['main', 'detour']) {
      assert.deepEqual(
        lines.filter((l) => l.route === label).map((l) => l.way),
        expected,
      );
    }
    for (const line of lines) verify(f, c, p, line);
  }
  console.log(source.world, source.grade, source.seed, timings.join(' · '));
  if (!edits) return;
  const hidden = editFacility(f, bridge.id, 'toggle');
  assert.deepEqual(facilityRoutes(hidden, inspect(hidden), bridge), []);
  const blocked = {
    ...f,
    pins: [...f.pins, { id: 'test-cover', name: '堵门', kind: 'cover' as const, x: bridge.x, y: bridge.y }],
  };
  assert.deepEqual(facilityRoutes(blocked, inspect(blocked), bridge), []);
  const id = c.districts!.places.find((p) => p.role === 'cache')!.nodeId;
  const removed = { ...f, pins: f.pins.filter((p) => p.id !== id) };
  const detours = facilityRoutes(removed, inspect(removed), bridge);
  assert.deepEqual(
    detours.map((l) => l.route),
    ['detour', 'detour'],
  );
  const place = center(f, c.route[Math.floor(c.route.length / 3)]!);
  const moved = { ...f, pins: f.pins.map((p) => (p.id === id ? { ...p, ...place } : p)) };
  const updated = inspect(moved);
  const lines = facilityRoutes(moved, updated, bridge);
  assert.equal(lines.length, 4);
  for (const line of lines) verify(moved, updated, bridge, line);
  assert(
    lines.filter((l) => l.route === 'main').every((l) => l.points.some((p) => distance(p, place) < 0.001)),
  );
}

const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'] as const;
const grades = ['low', 'medium', 'severe'] as const;
for (const [i, world] of worlds.entries())
  for (const [j, grade] of grades.entries()) {
    if (i === j || process.argv.includes('--all'))
      check({ world, grade, seed: i === 1 ? 92 : 156 }, i === 0 && j === 0);
  }
