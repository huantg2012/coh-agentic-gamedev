/** A paired experiment on the same generated world. Only change the siting
 * rule. Both alternatives go through the workshop's real bridge analysis. */
import assert from 'node:assert/strict';
import { riftMetres } from '@/config/rift-distance';
import { facilities } from '@/dev/map-workshop/facilities';
import { facilityRoutes } from '@/dev/map-workshop/facility-route';
import { inspect, type Inspection } from '@/dev/map-workshop/terrain';
import { bridgeView } from '@/dev/map-workshop/vantage';
import type { Field } from '@/dev/map-workshop/model';
import type { GeneratedRiftLayout } from '@/generation/types';
import { planFacilities } from '@/generation/world-study/rift-facilities';
import { makeRelief } from '@/generation/world-study/rift-relief';
import { packSurface } from '@/generation/world-study/rift-surface';
import type { R100PatrolWindow } from '@/generation/world-study/r100-patrol-windows';

function stats(f: Field, check: Inspection, layout: GeneratedRiftLayout) {
  const surface = check.surface!;
  const deck = facilities(f).find((q) => q.deck)!;
  const watch = bridgeView(f, check);
  assert(watch, JSON.stringify(check.issues));
  const routes = facilityRoutes(f, check, deck);
  const extra = (route: 'main' | 'detour', way: 'over' | 'under') => {
    const alternative = routes.find((r) => r.route === route && r.way === way);
    return alternative ? riftMetres(alternative.length - alternative.baseline).toFixed(2) : '';
  };
  const posts = (kind: number) => watch.posts.filter((p) => p.state === kind).length;
  const rooms = surface.structures.filter((r) => r.kind === 'roof');
  const stock = [...layout.kindlingNodes, ...layout.contaminantNodes].filter(
    (n) =>
      n.tier !== 'safe' &&
      rooms.some(
        (r) =>
          Math.abs(r.x - n.position.x) + 10 <= r.sizeX / 2 &&
          Math.abs(r.y - n.position.y) + 10 <= r.sizeY / 2,
      ),
  );
  return {
    rooms: rooms.length,
    stock: stock.length,
    stops: stock.filter((n) => surface.districts.places.some((p) => p.nodeId === n.id)).length,
    bridge_x: deck.x,
    bridge_y: deck.y,
    axis: deck.deck!.axis,
    gained_posts: posts(2),
    lost_posts: posts(1),
    shared_posts: posts(3),
    gained_m2: watch.gained.toFixed(2),
    lost_m2: watch.lost.toFixed(2),
    shared_m2: watch.common.toFixed(2),
    main_over_m: extra('main', 'over'),
    main_under_m: extra('main', 'under'),
    branch_over_m: extra('detour', 'over'),
    branch_under_m: extra('detour', 'under'),
  };
}

export function compareSites(
  f: Field,
  current: Inspection,
  layout: GeneratedRiftLayout,
  margin: Float32Array,
  diagnostics: unknown,
) {
  const { patrolWindows } = diagnostics as { patrolWindows: readonly R100PatrolWindow[] };
  const { siteRule, ...first } = f.reliefPolicy!;
  assert.equal(siteRule, 2);
  const plan = current.surface!.districts;
  const { decks, structures } = planFacilities(
    layout,
    plan,
    first,
    margin,
    patrolWindows,
    Math.round(f.sightScale * 100),
  );
  const heights = makeRelief(layout.tileMap, plan, first, f.geometrySeed, decks);
  const surface = packSurface(layout, plan, heights, f.rockHeights, structures, decks);
  const before = { ...f, surface, heights, reliefPolicy: first };
  return [stats(before, inspect(before), layout), stats(f, current, layout)];
}
