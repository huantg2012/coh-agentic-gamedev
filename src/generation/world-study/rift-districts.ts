import { RIFT_DISTRICTS } from '@/generated/rift-districts';
import { mix32 } from '@/generation/seed-fork';
import type { GeneratedRiftLayout } from '@/generation/types';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { broadRoute } from './field-patrols';
import type { FirstPersonWorld } from './first-person';

type DistrictRole = 'arrival' | 'landmark' | 'cache' | 'depth' | 'exit';
export interface RiftDistrictPolicy extends Readonly<Record<DistrictRole, string>> {
  readonly worldId: FirstPersonWorld;
  readonly archetype: 'grove' | 'ridge' | 'inlet';
  readonly name: string;
  readonly branchPercent: number;
  readonly cachePercent: number;
  readonly returnPercent: number;
  readonly detourPx: number;
}
export interface DistrictPlace extends Vector2 {
  id: string;
  name: string;
  role: DistrictRole;
  radius: number;
  nodeId?: string;
}
export interface DistrictLink {
  from: string;
  to: string;
  route: 'main' | 'detour';
  points: Vector2[];
}
export interface DistrictPlan {
  archetype: RiftDistrictPolicy['archetype'];
  name: string;
  places: DistrictPlace[];
  links: DistrictLink[];
}

/** Validate the frozen strategy itself. New CSV tuning only affects new trips. */
export function validRiftDistrictPolicy(value: unknown, worldId: string): value is RiftDistrictPolicy {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as RiftDistrictPolicy;
  const within = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;
  const names = [p.name, p.arrival, p.landmark, p.cache, p.depth, p.exit];
  return Object.keys(p).length === 12 && p.worldId === worldId &&
    ((worldId === 'crystal-fibre' && p.archetype === 'grove') ||
      (worldId === 'cinder-ridge' && p.archetype === 'ridge') ||
      (worldId === 'ruptured-film' && p.archetype === 'inlet')) &&
    names.every(name => typeof name === 'string' && name.trim().length > 0 && name.length <= 24) &&
    within(p.branchPercent, 20, 48) && within(p.cachePercent, 30, 60) &&
    within(p.returnPercent, p.cachePercent + 15, 85) && within(p.detourPx, 160, 384);
}
export function createRiftDistrictPolicy(worldId: string): RiftDistrictPolicy {
  const row = RIFT_DISTRICTS.find(d => d.worldId === worldId);
  if (!validRiftDistrictPolicy(row, worldId)) throw Error('Missing or invalid district policy for ' + worldId);
  return { ...row };
}

const distance = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distance to the walked polyline, including long straight segments. */
export function distanceFromRoad(p: Vector2, road: readonly Vector2[]) {
  let gap = Infinity;
  for (let i = 1; i < road.length; i++) {
    const a = road[i - 1]!, b = road[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    gap = Math.min(gap, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  }
  return gap;
}

/** Walk through real search sites on the final 20-unit body grid. The short
 * supply run and the deep salvage loop lead to the same single extraction. */
export function buildDistrictPlan(policy: RiftDistrictPolicy, layout: GeneratedRiftLayout, seed: number): DistrictPlan {
  const grid = new TileGrid(layout.tileMap);
  const point = (cell: number) => ({
    x: ((cell % grid.cols) + .5) * grid.tileSize,
    y: (Math.floor(cell / grid.cols) + .5) * grid.tileSize,
  });
  const site = (role: DistrictRole, p: Vector2, radius: number, nodeId?: string): DistrictPlace => ({
    id: role, role, name: policy[role], x: p.x, y: p.y, radius, ...(nodeId && { nodeId }),
  });
  const link = (a: DistrictPlace, b: DistrictPlace, route: DistrictLink['route']): DistrictLink => {
    const end = Math.floor(b.y / grid.tileSize) * grid.cols + Math.floor(b.x / grid.tileSize);
    const points = broadRoute(grid, { x: a.x, y: a.y }, end, point, undefined, 10);
    if (points.length < 2) throw Error('Disconnected district route: ' + a.id + '–' + b.id);
    return { from: a.id, to: b.id, points, route };
  };
  const first = layout.kindlingNodes.find(node => node.tier === 'contested');
  if (!first) throw Error('Missing district supply');
  const start = site('arrival', layout.spawnPoint, 96);
  const exit = site('exit', layout.extractionPoint.position, 96);
  const cache = site('cache', first.position, 116, first.id);
  const links = [link(start, cache, 'main'), link(cache, exit, 'main')];
  const road = [...links[0]!.points, ...links[1]!.points.slice(1)];
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  // A remote branch needs a reason to go there. Prefer the actual deep
  // supply farthest from the short path and a second, distinct salvage site.
  const rank = (p: Vector2, id: string) =>
    distanceFromRoad(p, road) + (mix32(seed, id) / 4294967296) * 8;
  const far = nodes.filter(n => n.tier === 'deep')
    .sort((a,b) => rank(b.position,b.id) - rank(a.position,a.id))[0];
  if (!far) throw Error('Missing deep district supply');
  const depth = site('depth', far.position, 124, far.id);
  const score = (p: Vector2, id: string) => rank(p, id) + .5 * Math.min(320, distance(p, depth))
    - .2 * (distance(p, depth) + Math.min(distance(p, start), distance(p, exit)));
  const ruin = layout.contaminantNodes.filter(n => n.id !== far.id && n.tier !== 'safe')
    .sort((a,b) => score(b.position,b.id) - score(a.position,a.id))[0];
  if (!ruin) throw Error('Missing district salvage');
  const landmark = site('landmark', ruin.position, 128, ruin.id);
  const [near, remote] = distance(start, depth) + distance(landmark, exit) <
    distance(start, landmark) + distance(depth, exit) ? [depth, landmark] : [landmark, depth];
  links.push(link(start, near, 'detour'), link(near, remote, 'detour'), link(remote, exit, 'detour'));
  return { archetype: policy.archetype, name: policy.name, places: [start, cache, near, remote, exit], links };
}
