import { reserveLandmark, type Landmark } from './rift-facilities';
import { surfaceBlockCells } from './rift-surface';
import { TileType } from '@/types/game-types';
import type { RiftDistrictPolicy } from './rift-districts';
import { planAutomaticSupply, type AutomaticSupplyPlan, type AutomaticSupplyAdmittedSeats } from './automatic-supply';
import { automaticSupplyTravelEligible, type R100AutomaticSupplyPolicy } from './automatic-supply-policy';
import { expeditionRoad, fieldPatrols } from './field-patrols';
import { placeSideWatches } from './field-side-watches';
import type { WatchRule } from './field-watch-rule';
import { finalizeSearchWindows, type FurnishedDeployment } from './field-search-windows';
import { assignPatrolSpecies } from './crystal-fauna';
import { findR100PatrolWindows } from './r100-patrol-windows';
import { hasLineOfSight } from '@/utils/grid-raycast';
/** Complete v3 route/content deployment on the approved native geometry. */
import { GAME_CONSTANTS } from '@/config/constants';
import { INFILTRATOR_FORM, REWRITER_FORM } from '@/generation/contamination-draw';
import { mix32 } from '@/generation/seed-fork';
import type { GeneratedRiftLayout } from '@/generation/types';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import { expeditionGraph, type ExpeditionGraph } from './automatic-supply-navigation';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2, TileCoord } from '@/types/game-types';
import type { ContaminantNodeDef, EnemySpawnData, KindlingNodeDef, KindlingTier } from '@/types/map-types';
import type { PollutionGrade } from './pollution-grade';
import type { MasterWorld } from './r100-master-world';
import { SearchSitePlanner } from './search-site-placement';
import type { R100SearchSitePlacement, R100SearchSitePolicy } from './search-site-types';

export interface R100ExpeditionDefinition {
  readonly grade_id: PollutionGrade;
  readonly version: 1 | 2;
  readonly status: string;
  readonly label: string;
  readonly public_risk: string;
  readonly public_preparation: string;
  readonly public_reward: string;
  readonly enemy_count: number;
  readonly hunt?: import('./field-pressure').Hunt;
  readonly kindling_safe_count: number;
  readonly kindling_contested_count: number;
  readonly kindling_deep_count: number;
  readonly kindling_safe_value: number;
  readonly kindling_contested_value: number;
  readonly kindling_deep_value: number;
  /** Explicit frozen low-risk supply guarantee; absent preserves old weapon rolls. */
  readonly kindling_safe_allow_weapon?: boolean;
  readonly contaminant_safe_count: number;
  readonly contaminant_contested_count: number;
  readonly contaminant_deep_count: number;
}
const HALF = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
const TIERS = ['safe', 'contested', 'deep'] as const;
interface RouteField { readonly distance: Float64Array; readonly parent: Int32Array; readonly seats: Uint8Array }
interface Seat { readonly cell: number; readonly position: Vector2; readonly distance: number; readonly approachDistance: number; readonly interactionSeats: number; readonly pollutionDistance: number; readonly interactionCells?: readonly number[] }
/** A trip via an interaction seat cannot be shorter than the direct shortest
 * return. Clamp floating-point cancellation at zero; unreachable stays absent. */
export function r100ExtraTravelPx(outbound:number,homebound:number,directReturn:number):number {
  return Number.isFinite(outbound)&&Number.isFinite(homebound)&&Number.isFinite(directReturn)
    ?Math.max(0,outbound+homebound-directReturn):Infinity;
}
function center(grid: TileGrid, cell: number): Vector2 {
  return { x: (cell % grid.cols + .5) * grid.tileSize, y: (Math.floor(cell / grid.cols) + .5) * grid.tileSize };
}
function cellOf(grid: TileGrid, point: Readonly<Vector2>): number {
  return Math.floor(point.y / grid.tileSize) * grid.cols + Math.floor(point.x / grid.tileSize);
}
function routes(graph: ExpeditionGraph, starts: number | readonly number[], limit = Infinity,
  effort?: Float32Array, targets?: readonly number[]): RouteField {
  const { seats, edges, offsets, costs } = graph, size = seats.length;
  const distance = new Float64Array(size).fill(Infinity), parent = new Int32Array(size).fill(-1);
  const heap: { cell: number; distance: number }[] = [];
  const push = (cell: number, cost: number): void => {
    let index = heap.length;
    while (index > 0) { const above = (index - 1) >> 1; if (heap[above]!.distance <= cost) break; heap[index] = heap[above]!; index = above; }
    heap[index] = { cell, distance: cost };
  };
  const pop = (): { cell: number; distance: number } => {
    const first = heap[0]!, last = heap.pop()!;
    if (heap.length) { let index = 0;
      while (index * 2 + 1 < heap.length) { let next = index * 2 + 1;
        if (next + 1 < heap.length && heap[next + 1]!.distance < heap[next]!.distance) next++;
        if (heap[next]!.distance >= last.distance) break; heap[index] = heap[next]!; index = next;
      } heap[index] = last;
    } return first;
  };
  for (const start of typeof starts === 'number' ? [starts] : starts) {
    if (!seats[start]) throw new Error('Native production entrance lacks full body support');
    distance[start] = 0; parent[start] = start; push(start, 0);
  }
  // Known destinations only need their parent chains. The watch costs are
  // positive, so every predecessor has settled when the target leaves the
  // heap. Any unreachable target forces the same full search as before.
  const pending = targets?.length ? new Set(targets) : undefined;
  while (heap.length) {
    const entry = pop(), cell = entry.cell;
    // Pop in the original heap order (including ties) so selected patrols
    // keep their exact parent chains. No later pop can reach a nearer seat.
    if (entry.distance > limit) break;
    if (entry.distance !== distance[cell]) continue;
    if (pending?.delete(cell) && !pending.size) break;
    const mask = edges[cell]!;
    for (let dir = 0; dir < offsets.length; dir++) {
      if (!(mask & (1 << dir))) continue;
      const next = cell + offsets[dir]!, step = costs[dir]!;
      const cost = entry.distance + (effort ? step * effort[next]! : step);
      if (cost >= distance[next]!) continue;
      distance[next] = cost; parent[next] = cell; push(next, cost);
    }
  }
  return { seats, distance, parent };
}
export { routes as expeditionRoutes };
function pathTo(grid: TileGrid, parent: Int32Array, cell: number): TileCoord[] {
  const cells = [cell];
  if (parent[cell]! < 0) throw new Error('Native production patrol target unreachable');
  while (parent[cells[cells.length - 1]!] !== cells[cells.length - 1]) cells.push(parent[cells[cells.length - 1]!]!);
  cells.reverse();
  return cells.filter((value, index) => index === 0 || index === cells.length - 1
    || value - cells[index - 1]! !== cells[index + 1]! - value)
    .map(value => ({ col: value % grid.cols, row: Math.floor(value / grid.cols) }));
}

/** Only shared between rolls on one admitted terrain, never across trips. */
export interface ExpeditionRetry {
  origin?: ReturnType<typeof prepareExpeditionOrigin>;
}
function prepareExpeditionOrigin(world: MasterWorld, reuse: boolean) {
  const base = world.layout, grid = new TileGrid(base.tileMap), start = cellOf(grid, base.spawnPoint);
  const graph = expeditionGraph(grid), field = routes(graph, start);
  // An interaction ray between cell centres cannot leave their enclosing
  // rectangle. Empty windows need no per-seat ray casts. Near voids keep
  // the exact original traversal, including corner and endpoint rules.
  const stride = grid.cols + 1, opaque = new Uint32Array(stride * (grid.rows + 1));
  for (let y = 0; y < grid.rows; y++) {
    let row = 0;
    for (let x = 0; x < grid.cols; x++) {
      row += Number(world.sight.isOpaque(x, y));
      opaque[(y + 1) * stride + x + 1] = opaque[y * stride + x + 1]! + row;
    }
  }
  const clearWindow = (left: number, top: number, right: number, bottom: number) => {
    const t = top * stride, b = (bottom + 1) * stride;
    return opaque[b + right + 1]! - opaque[b + left]! - opaque[t + right + 1]! + opaque[t + left]! === 0;
  };
  // Within one terrain the reachable domain, physical sight and 48px search
  // disc are fixed. Only the travel price to the rolled exit may change.
  const sight = world.sight;
  const nativeSight = !sight.surface && sight.tileSize === 8 && grid.tileSize === 8;
  const visibleByCell: (readonly number[] | undefined)[] | undefined = reuse ? new Array(field.distance.length) : undefined;
  const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS, steps = Math.ceil(radius / grid.tileSize);
  const offsets: { dx: number; dy: number }[] = [];
  for (let dy = -steps; dy <= steps; dy++) for (let dx = -steps; dx <= steps; dx++)
    if (Math.hypot(dx, dy) * grid.tileSize <= radius) offsets.push({ dx, dy });
  function visibleFrom(cell: number, position: Vector2): readonly number[] {
    const prior = visibleByCell?.[cell];
    if (prior) return prior;
    const col = cell % grid.cols, row = Math.floor(cell / grid.cols), visible: number[] = [];
    const clear = clearWindow(Math.max(0, col - steps), Math.max(0, row - steps),
      Math.min(grid.cols - 1, col + steps), Math.min(grid.rows - 1, row + steps));
    for (const { dx, dy } of offsets) {
      const x = col + dx, y = row + dy;
      if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) continue;
      const seat = y * grid.cols + x;
      if (!Number.isFinite(field.distance[seat])) continue;
      // An island edge can clip the disc without touching this ray. The
      // inclusive rectangle also covers both flanks of any crossed corner.
      if (clear || (nativeSight && clearWindow(Math.min(col, x), Math.min(row, y), Math.max(col, x), Math.max(row, y)))
        || hasLineOfSight(sight, center(grid, seat), position, radius + .001)) visible.push(seat);
    }
    if (visibleByCell) visibleByCell[cell] = visible;
    return visible;
  }
  return { grid, start, graph, field, visibleFrom };
}
export function deployR100Expedition(world: MasterWorld, definition: R100ExpeditionDefinition, searchSitePolicy?: R100SearchSitePolicy,
  frozenSupplyPolicy?: R100AutomaticSupplyPolicy, retry?: ExpeditionRetry,
  perimeter?: ReturnType<typeof import('./crystal-space').growCrystalSpace>, stableReversal = false, districts?: RiftDistrictPolicy,
  watchRule?: WatchRule, landmarkSeed?: number): {
  readonly landmarkSite?: Landmark;
  readonly layout: GeneratedRiftLayout; readonly diagnostics: Readonly<Record<string, unknown>> & { readonly patrolWindows: ReturnType<typeof findR100PatrolWindows> };
  readonly searchSites?: readonly R100SearchSitePlacement[];
  readonly finishDeployment?: (layout: GeneratedRiftLayout) => FurnishedDeployment;
} {
  const base = world.layout, origin = retry?.origin ?? prepareExpeditionOrigin(world, !!retry);
  if (retry) retry.origin = origin;
  const { grid, start, graph, field, visibleFrom } = origin;
  const searchSites = searchSitePolicy ? new SearchSitePlanner(world, searchSitePolicy) : undefined;
  const safePoints = world.pollution.safeRoute;
  const exitSeats: number[] = [];
  for (let cell = 0; cell < field.seats.length; cell++) if (field.seats[cell]) {
    const point = center(grid, cell);
    if (Math.hypot(point.x - base.extractionPoint.position.x, point.y - base.extractionPoint.position.y) <= base.extractionPoint.triggerRadius) exitSeats.push(cell);
  }
  const toExit = routes(graph, exitSeats), directReturn = toExit.distance[start]!;
  if (!Number.isFinite(directReturn)) throw new Error('Native production cannot reach its extraction area');
  // Adjacent seats often share the closest paint cell. Its exact distance
  // bounds the next query, even across row breaks. Never share between rolls.
  let closestPaint: Readonly<Vector2> | undefined;
  const pollutionDistance = (point: Readonly<Vector2>): number => {
    const hint = closestPaint;
    let distance = hint ? Math.max(0, Math.hypot(point.x - hint.x, point.y - hint.y) - 24) : Infinity;
    for (const painted of world.pollution.paintCells) {
      if (painted === hint) continue;
      const dx = point.x - painted.x, dy = point.y - painted.y;
      if (Math.abs(dx) > distance + 24 || Math.abs(dy) > distance + 24) continue;
      const d = Math.max(0, Math.hypot(dx, dy) - 24);
      if (d < distance) closestPaint = painted;
      distance = Math.min(distance, d);
    }
    for (const box of world.pollution.volumes) {
      const dx = Math.max(box.minCol * 32 - point.x, 0, point.x - (box.maxCol + 1) * 32);
      const dy = Math.max(box.minRow * 32 - point.y, 0, point.y - (box.maxRow + 1) * 32);
      if (dx > distance + 1 || dy > distance + 1) continue;
      distance = Math.min(distance, Math.hypot(dx, dy));
    }
    return distance;
  };
  const candidates: Seat[] = [];
  // A narrow entrance may have no beam of free floor on the coarser
  // resource lattice. Keep extra sentry seats on the native 8-unit grid
  // without changing which locations are eligible for rewards.
  const entrySeats: Pick<Seat,'cell'|'position'|'pollutionDistance'>[] | undefined = districts ? [] : undefined;
  // Every seat reached from the entrance is also reached from an exit,
  // via the entrance (directReturn is finite). Price each such seat once.
  const travel = new Float64Array(field.distance.length);
  for (let cell = 0; cell < travel.length; cell++)
    travel[cell] = r100ExtraTravelPx(field.distance[cell]!, toExit.distance[cell]!, directReturn);
  for (let cell = 0; cell < field.distance.length; cell++) {
    if (!Number.isFinite(field.distance[cell])) continue;
    const position = center(grid, cell);
    // One 16px candidate lattice, but all navigation/interaction remains native 8px.
    if ((cell % grid.cols) % 2 || Math.floor(cell / grid.cols) % 2) {
      if (entrySeats && position.x > base.spawnPoint.x &&
          Math.hypot(position.x - base.spawnPoint.x, position.y - base.spawnPoint.y) < 392)
        entrySeats.push({cell, position, pollutionDistance:pollutionDistance(position)});
      continue;
    }
    if (Math.hypot(position.x - base.spawnPoint.x, position.y - base.spawnPoint.y) < 64
      || Math.hypot(position.x - base.extractionPoint.position.x, position.y - base.extractionPoint.position.y) < 48) continue;
    let interactionDistance = Infinity, approachDistance = Infinity;
    const interactionCells = visibleFrom(cell, position);
    for (const seat of interactionCells) {
      interactionDistance = Math.min(interactionDistance, travel[seat]!);
      approachDistance = Math.min(approachDistance, field.distance[seat]!);
    }
    candidates.push({ cell, position, distance: interactionDistance, approachDistance, interactionSeats: interactionCells.length,
      pollutionDistance: pollutionDistance(position), ...(frozenSupplyPolicy ? { interactionCells } : {}) });
  }
  const maxDistance = Math.max(...candidates.map(seat => seat.distance));
  const spatial = world.spatialDeployment;
  const chosen: { seat: Seat; tier: KindlingTier; kind: 'kindling' | 'contaminant' }[] = [];
  const nodeDecisions: {kind:'kindling'|'contaminant';tier:KindlingTier;slot:number;rankedCells:readonly number[];selectedCell:number}[]=[];
  const kindlingNodes: KindlingNodeDef[] = [], contaminantNodes: ContaminantNodeDef[] = [];
  let automaticSupply: AutomaticSupplyPlan | undefined;
  const road = definition.hunt?.encounters ? expeditionRoad(grid, base, perimeter) : undefined;
  if (frozenSupplyPolicy) {
    // Keep a uniform record shape while deferring mesh queries to contenders.
    const scoreSite = (position: Vector2) => searchSites?.score(position) ?? 0;
    const automaticCandidates = candidates.map(seat => ({
      cell: seat.cell, position: seat.position, distance: seat.distance, approachDistance: seat.approachDistance,
      interactionSeats: seat.interactionSeats, pollutionDistance: seat.pollutionDistance, interactionCells: seat.interactionCells!,
      environmentScore: scoreSite,
      tiers: TIERS.filter(tier => {
        const minimum = spatial ? tier === 'safe' ? 0 : spatial[`${tier}_min_extra_travel_px`] : maxDistance * (tier === 'safe' ? 0 : tier === 'contested' ? .32 : .65);
        const maximum = spatial ? spatial[`${tier}_max_extra_travel_px`] : maxDistance * (tier === 'safe' ? .4 : tier === 'contested' ? .8 : 1);
        // Long exposure on the main route also carries travel cost. Its entry
        // threshold belongs to the frozen automatic policy, never today's CSV.
        const travelEligible = automaticSupplyTravelEligible(tier,seat.distance,seat.approachDistance,minimum,maximum,frozenSupplyPolicy);
        return travelEligible
          && (!spatial || seat.approachDistance <= (tier === 'safe' ? spatial.safe_max_approach_px : spatial.max_search_approach_px))
          && seat.pollutionDistance >= (tier === 'safe' ? 34 : 16)
          && (tier !== 'safe' || safePoints.some(point => Math.abs(point.x - seat.position.x) < 30 &&
            Math.abs(point.y - seat.position.y) < 30 && Math.hypot(point.x - seat.position.x, point.y - seat.position.y) < 30))
          && (!spatial || tier !== 'deep' || seat.pollutionDistance <= 100);
      }) }));
    automaticSupply = planAutomaticSupply(grid, field.distance, automaticCandidates, definition, frozenSupplyPolicy, base.seed, spatial?.node_spacing_px ?? 52, road, districts, graph);
    const slots = new Map<string, number>();
    for (const item of automaticSupply.selected) {
      const { seat, tier, kind } = item, key = `${kind}-${tier}`, slot = (slots.get(key) ?? 0) + 1;
      slots.set(key, slot); chosen.push({ seat, tier, kind });
      const id = `r100-${key}-${slot}`;
      if (kind === 'kindling') kindlingNodes.push({ id, tier, position: seat.position, value: definition[`kindling_${tier}_value`],
        ...(item.necessaryFuel ? { allowWeapon: false } : {}) });
      else contaminantNodes.push({ id, tier, position: seat.position });
    }
  } else {
  for (const tier of TIERS) for (const kind of ['kindling', 'contaminant'] as const) {
    const count = definition[`${kind}_${tier}_count`];
    for (let slot = 0; slot < count; slot++) {
      const minDepth = tier === 'safe' ? 0 : tier === 'contested' ? .32 : .65;
      const maxDepth = tier === 'safe' ? .4 : tier === 'contested' ? .8 : 1;
      const minimum = spatial ? tier === 'safe' ? 0 : spatial[`${tier}_min_extra_travel_px`] : maxDistance * minDepth;
      const maximum = spatial ? spatial[`${tier}_max_extra_travel_px`] : maxDistance * maxDepth;
      const filters:readonly [string,(seat:Seat)=>boolean][]=[
        ['extra-travel',seat=>seat.distance>=minimum&&seat.distance<=maximum],
        ['approach',seat=>!spatial||seat.approachDistance<=(tier==='safe'?spatial.safe_max_approach_px:spatial.max_search_approach_px)],
        ['pollution-clearance',seat=>seat.pollutionDistance>=(tier==='safe'?34:16)],
        ['safe-route',seat=>tier!=='safe'||safePoints.some(point=>Math.hypot(point.x-seat.position.x,point.y-seat.position.y)<30)],
        ['deep-threat',seat=>!spatial||tier!=='deep'||seat.pollutionDistance<=100],
        ['node-spacing',seat=>chosen.every(other=>Math.hypot(other.seat.position.x-seat.position.x,other.seat.position.y-seat.position.y)>=(spatial?.node_spacing_px??52))],
      ];
      const allowed = candidates.filter(seat=>filters.every(([,accept])=>accept(seat)));
      const goal = spatial ? (minimum + maximum) / 2 : maxDistance * (tier === 'safe' ? .2 : tier === 'contested' ? .57 : .85);
      const score = (seat: Seat): number => -Math.abs(seat.distance - goal)
        + (tier === 'safe' ? Math.min(100, seat.pollutionDistance) * .5 : -Math.min(180, seat.pollutionDistance) * .45)
        + (spatial && chosen.length ? Math.min(600, ...chosen.map(other => Math.hypot(other.seat.position.x - seat.position.x, other.seat.position.y - seat.position.y))) * spatial.node_spread_weight : 0)
        - (spatial && tier === 'safe' ? seat.approachDistance * .2 : 0)
        + (searchSites?.score(seat.position) ?? 0)
        + mix32(base.seed, `r100-content-${kind}-${tier}-${slot}-${seat.cell}`) / 0x100000000 * 64;
      allowed.sort((a, b) => score(b) - score(a) || a.cell - b.cell);
      const seat = allowed[0];
      if (!seat) {
        let remaining=candidates;
        const funnel=filters.map(([name,accept])=>{const before=remaining.length;remaining=remaining.filter(accept);return{name,before,after:remaining.length};});
        throw Object.assign(new Error(`Cannot admit ${kind}/${tier}/${slot} with a full native route`),{diagnostics:{nodePlacement:{
          kind,tier,slot,minimumExtraTravelPx:minimum,maximumExtraTravelPx:maximum,nodeSpacingPx:spatial?.node_spacing_px??52,
          safePoints,spatialDeployment:spatial,candidateCount:candidates.length,funnel,decisions:nodeDecisions,
          selected:chosen.map(item=>({kind:item.kind,tier:item.tier,...item.seat})),
          candidates:candidates.map(item=>({...item,failedFilters:filters.filter(([,accept])=>!accept(item)).map(([name])=>name),score:score(item)})),
        }}});
      }
      nodeDecisions.push({kind,tier,slot,rankedCells:allowed.map(item=>item.cell),selectedCell:seat.cell});
      chosen.push({ seat, tier, kind });
      const id = `r100-${kind}-${tier}-${slot + 1}`;
      if (kind === 'kindling') kindlingNodes.push({ id, tier, position: seat.position, value: definition[`kindling_${tier}_value`],
        ...(tier === 'safe' && definition.kindling_safe_allow_weapon !== undefined ? { allowWeapon: definition.kindling_safe_allow_weapon } : {}) });
      else contaminantNodes.push({ id, tier, position: seat.position });
    }
  }
  }
  // Supply qualification uses the admitted bare island. From here onward
  // local guard paths see the load-bearing walls. Do not mutate the cached
  // support graph shared by other rolls on this terrain.
  const landmarkSite = landmarkSeed !== undefined && districts && perimeter
    ? reserveLandmark({ ...base, tileMap: perimeter.layout.tileMap, kindlingNodes, contaminantNodes }, districts, landmarkSeed)
    : undefined;
  let patrolGrid = grid;
  if (landmarkSite) {
    patrolGrid = new TileGrid(base.tileMap);
    const {cols, rows, tileSize:unit} = patrolGrid;
    for (const part of landmarkSite.blocks) if (!part.bottom)
      surfaceBlockCells({cols,rows,unit}, part, i => patrolGrid.setTile(i % cols, Math.floor(i / cols), TileType.WALL));
  }
  const enemies: EnemySpawnData[] = [];
  if (definition.hunt) {
    const onLand = (p: {position: Vector2}) => bodyHasSupport(patrolGrid,p.position,HALF,HALF);
    const path = landmarkSite ? expeditionRoad(grid, base, perimeter, landmarkSite.grid) : road;
    const patrols = fieldPatrols(world, patrolGrid, landmarkSite ? candidates.filter(onLand) : candidates,
      chosen, field.parent, cellOf(grid, base.extractionPoint.position), definition.hunt.patrol, perimeter,
      definition.hunt.encounters, path, landmarkSite ? entrySeats?.filter(onLand) : entrySeats);
    enemies.push(...assignPatrolSpecies(patrols, base.seed));
  } else {
  const threats = chosen.filter(item => item.tier !== 'safe').sort((a, b) => b.seat.distance - a.seat.distance);
  const safeNodes = chosen.filter(item => item.tier === 'safe');
  const spawns = candidates.filter(seat => seat.distance >= (spatial?.contested_min_extra_travel_px ?? maxDistance * .38) && seat.pollutionDistance >= 14
      && (!spatial || seat.approachDistance <= spatial.max_search_approach_px)
      && Math.hypot(seat.position.x - base.spawnPoint.x, seat.position.y - base.spawnPoint.y) >= 170
      && safeNodes.every(item => Math.hypot(seat.position.x - item.seat.position.x, seat.position.y - item.seat.position.y) >= 112)
      && chosen.every(item => Math.hypot(seat.position.x - item.seat.position.x, seat.position.y - item.seat.position.y) >= 40));
  const endpoints = candidates.filter(point => point.pollutionDistance >= 14
      && Math.hypot(point.position.x - base.spawnPoint.x, point.position.y - base.spawnPoint.y) >= 144
      && safeNodes.every(item => Math.hypot(point.position.x - item.seat.position.x, point.position.y - item.seat.position.y) >= 96)
      && chosen.every(item => Math.hypot(point.position.x - item.seat.position.x, point.position.y - item.seat.position.y) >= 40));
  const patrolLimit = 200;
  for (let slot = 0; slot < definition.enemy_count; slot++) {
    const target = threats[Math.floor(slot * threats.length / definition.enemy_count)]!.seat;
    const allowed = spawns.filter(seat => enemies.every(enemy => Math.hypot(seat.position.x - (enemy.spawn.col + .5) * 8, seat.position.y - (enemy.spawn.row + .5) * 8) >= 96));
    allowed.sort((a, b) => Math.abs(Math.hypot(a.position.x - target.position.x, a.position.y - target.position.y) - 78)
      - Math.abs(Math.hypot(b.position.x - target.position.x, b.position.y - target.position.y) - 78) || a.cell - b.cell);
    // A legal spawn is not enough: narrow pockets can have no full patrol leg.
    // Test the ranked spawn candidates before committing an enemy to one of them.
    let seat: Seat | undefined, local: RouteField | undefined, end: Seat | undefined;
    for (const candidate of allowed) {
      const route = routes(graph, candidate.cell, patrolLimit);
      const patrolTargets = endpoints.filter(point => route.distance[point.cell]! >= 88 && route.distance[point.cell]! <= patrolLimit);
      patrolTargets.sort((a, b) => mix32(base.seed, `patrol-${slot}-${a.cell}`) - mix32(base.seed, `patrol-${slot}-${b.cell}`));
      if (!patrolTargets.length) continue;
      seat = candidate; local = route; end = patrolTargets[0]; break;
    }
    if (!seat || !local || !end) throw new Error('Native patrol has no observable moving route; static fallback is forbidden');
    const waypoints = pathTo(grid, local.parent, end.cell), hearing = slot === definition.enemy_count - 1;
    enemies.push({ id: hearing ? 'ENM_RWR_01' : `ENM_INF_${String(slot + 1).padStart(2, '0')}`,
      type: hearing ? 'rewriter' : 'infiltrator', spawn: { col: seat.cell % grid.cols, row: Math.floor(seat.cell / grid.cols) },
      facing: Math.round(Math.atan2(target.position.y - seat.position.y, target.position.x - seat.position.x) * 180 / Math.PI * 1e6) / 1e6,
      patrol: { mode: waypoints.length > 1 ? 'pingpong' : 'static', waypoints },
      form: hearing ? world.enemyDeployment?.rewriter ?? REWRITER_FORM : world.enemyDeployment?.infiltrator ?? INFILTRATOR_FORM });
  }
  }
  // A deep label must correspond to real distance AND existing hostile coverage.
  for (const item of chosen.filter(item => item.tier === 'deep')) {
    const hostile = enemies.some(enemy => enemy.patrol.waypoints.some(point =>
      Math.hypot((point.col + .5) * 8 - item.seat.position.x, (point.row + .5) * 8 - item.seat.position.y) <= 180
      && hasLineOfSight(world.sight, {x: (point.col + .5) * 8, y: (point.row + .5) * 8}, item.seat.position, 180)));
    if (!hostile && item.seat.pollutionDistance > 100) throw new Error('Deep prize has no actual hostile approach');
  }
  const searchable = [...kindlingNodes, ...contaminantNodes].filter(node => node.tier !== 'safe');
  const patrolWindows = findR100PatrolWindows(definition.hunt ? { ...world, sight: grid } : world, enemies, searchable,
    spatial ? (point, target) => Number.isFinite(field.distance[cellOf(grid, point)]) && (!landmarkSite ||
      (bodyHasSupport(patrolGrid, point, HALF, HALF) &&
       hasLineOfSight(patrolGrid, point, target, GAME_CONSTANTS.LOOT.SEARCH_RADIUS + .001))) : undefined, stableReversal);
  if (patrolWindows.length !== searchable.length) throw new Error(`No complete search window: ${searchable.filter(node => !patrolWindows.some(window => window.id === node.id)).map(node => node.id).join(',')}`);
  function verifySupply(stations: typeof patrolWindows) {
    if (!automaticSupply) return undefined;
    const paint = new Set(world.pollution.paintCells.map(point => `${Math.floor(point.x / 32)},${Math.floor(point.y / 32)}`));
    const admittedSeats: AutomaticSupplyAdmittedSeats[] = [...kindlingNodes, ...contaminantNodes].map(node => {
      const selected = automaticSupply!.selected.find(item => item.seat.position.x === node.position.x && item.seat.position.y === node.position.y)!;
      // Existing patrol admission already proves one complete 2.4s window per
      // non-safe node. Using that real station is deliberately conservative;
      // other visible positions must not impersonate completable searches.
      const points = node.tier === 'safe' ? selected.seat.interactionCells.map(cell => center(grid, cell))
        : stations.filter(window => window.id === node.id).map(window => window.seat);
      const cells = points.filter(point => {
        const cell = cellOf(grid, point), col = Math.floor(point.x / 32), row = Math.floor(point.y / 32);
        return Number.isFinite(field.distance[cell]) && bodyHasSupport(grid, point, HALF, HALF)
          && Math.hypot(point.x - node.position.x, point.y - node.position.y) <= GAME_CONSTANTS.LOOT.SEARCH_RADIUS
          && hasLineOfSight(world.sight, point, node.position, GAME_CONSTANTS.LOOT.SEARCH_RADIUS + .001)
          && !paint.has(`${col},${row}`)
          && !world.pollution.volumes.some(box => col >= box.minCol && col <= box.maxCol && row >= box.minRow && row <= box.maxRow);
      }).map(point => cellOf(grid, point));
      return { nodeId: node.id, position: node.position, cells };
    });
    return automaticSupply.verify(kindlingNodes, contaminantNodes, admittedSeats);
  }
  const automaticSupplyReceipt = verifySupply(patrolWindows);
  const layout: GeneratedRiftLayout = { ...base, recipeId: `r100-native-v3:${world.definition.id}`,
    kindlingNodes, contaminantNodes, enemySpawns: enemies,
    contaminationDraw: { forms: [...enemies.map(enemy => enemy.form!), ...world.pollution.forms], warnings: [] } };
  const placements = searchSites ? [...kindlingNodes, ...contaminantNodes].map(node => searchSites.placement(node.id, node.position)) : undefined;
  const hunt = definition.hunt;
  // The added perimeter and buildings have different support and sight. Never
  // reuse the pre-furnishing graph for travel through the finished island.
  const finishDeployment = watchRule && hunt?.version === 2
    ? (furnished: GeneratedRiftLayout) => {
        let streets: ExpeditionGraph | undefined;
        const posted = hunt.patrol.grade !== 'severe' ? furnished : placeSideWatches(furnished, world, hunt.patrol, hunt.encounters,
          patrolWindows, perimeter?.space.margin, pollutionDistance,
          (walk, supports, source, effort, targets) => {
            streets ??= expeditionGraph(walk, supports);
            return routes(streets, source, Infinity, effort, targets).parent;
          }, field.distance, watchRule);
        return finalizeSearchWindows(posted, world, grid, patrolWindows, field.distance, pollutionDistance,
          hunt.patrol, hunt.encounters, verifySupply);
      }
    : undefined;
  return { layout, ...(landmarkSite ? {landmarkSite} : {}), ...(finishDeployment ? { finishDeployment } : {}), ...(placements ? { searchSites: placements } : {}), diagnostics: { reachableBodySeats: field.distance.reduce((sum, distance) => sum + Number(Number.isFinite(distance)), 0),
    extractionRoutePx: field.distance[cellOf(grid, base.extractionPoint.position)], maximumExtraTravelPx: maxDistance, directReturnRoutePx: directReturn,
    nodes: chosen.map(item => ({ id: `${item.kind}/${item.tier}`, minimumExtraTravelPx: item.seat.distance, approachRoutePx: item.seat.approachDistance, interactionSeats: item.seat.interactionSeats, pollutionDistancePx: item.seat.pollutionDistance })),
    patrolWindows, patrolWindowContract: '2400ms unalerted-route model, dry full-body station; live approach/pursuit verified separately',
    ...(spatial ? { spatialDeployment: spatial, searchExtraTravelCapPx: spatial.deep_max_extra_travel_px } : {}),
    ...(placements ? { searchSites: placements.map(site => ({ nodeId: site.nodeId, sourceKind: site.sourceKind, family: site.family, sourceDomain: site.sourceDomain, sourceObjectId: site.sourceObjectId })), environmentScoreCap: searchSitePolicy!.environmentScoreCap } : {}),
    ...(automaticSupplyReceipt ? { automaticSupply: automaticSupplyReceipt } : {}),
    costBasis: 'all-body-safe-48px-interaction-seats', guaranteedSafeReturn: true, enemyCount: enemies.length, kindlingCount: kindlingNodes.length, contaminantCount: contaminantNodes.length } };
}
