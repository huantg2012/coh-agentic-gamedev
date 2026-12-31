import { GAME_CONSTANTS } from '@/config/constants';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { nativeBodySeats } from './native-grid';
import type { TileGrid } from '@/systems/tile-grid';
import type { R100AutomaticSupplyPolicy } from './automatic-supply-policy';

const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** All outbound, return and supply searches on an admitted terrain use
 * this same 20px body and direction order. Never share it across terrain rolls. */
export function expeditionGraph(grid: TileGrid, supplied?: Uint8Array) {
  const { cols, rows, tileSize } = grid, half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
  // A supplied route mask can predate furnishings. Validate it once against
  // this exact ground grid (including walls and ramps) before trusting it
  // as a sweep proof. A stale mask or unusual cell size keeps exact sweeps.
  const ground = grid.surface && tileSize === 8 && half === 10 ? nativeBodySeats(grid) : undefined;
  const seats = supplied ?? ground ?? nativeBodySeats(grid);
  const trusted = !grid.surface || (ground && (!supplied || supplied.every((seat, i) => !seat || ground[i])));
  const shortStep = trusted && tileSize <= 2 * half;
  const edges = new Uint8Array(cols * rows);
  const offsets = directions.map(([dx, dy]) => dy * cols + dx);
  const costs = directions.map(([dx, dy]) => Math.hypot(dx, dy) * tileSize);
  for (let cell = 0; cell < seats.length; cell++) {
    if (!seats[cell]) continue;
    const col = cell % cols, row = Math.floor(cell / cols);
    const position = { x: (col + .5) * tileSize, y: (row + .5) * tileSize };
    for (let dir = 0; dir < directions.length; dir++) {
      const [dx, dy] = directions[dir]!, x = col + dx, y = row + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows || !seats[cell + offsets[dir]!]) continue;
      // For a step shorter than the body width, supported endpoints cover
      // the entire axial sweep. Four supported corners cover a diagonal.
      // A missing corner still requires the original exact displacement test.
      const covered = shortStep && (!dx || !dy || seats[cell + dx] && seats[cell + dy * cols]);
      if (covered || bodyDisplacementFraction(grid, position, half, half, dx * tileSize, dy * tileSize) >= 1)
        edges[cell]! |= 1 << dir;
    }
  }
  return { grid, seats, edges, offsets, costs };
}
export type ExpeditionGraph = ReturnType<typeof expeditionGraph>;

export interface AutomaticSupplyCoverage {
  readonly maxPx: number;
  readonly p95Px: number;
  readonly uncoveredFraction: number;
  readonly worstCell: number;
}
export interface AutomaticSupplySpace {
  readonly bodyAreaPx2: number;
  readonly originP95Px: number;
  readonly originMaxPx: number;
}
export function automaticSupplyBudget(space: AutomaticSupplySpace, minimumNodes: number, policy: R100AutomaticSupplyPolicy): number {
  // Area contributes px²/(px² per node); route contributes px/(px per node).
  // Both terms are measured on the reachable 20px-body graph. Equal-area maps
  // with longer detours can require more supply, without a world-specific quota.
  return Math.max(minimumNodes, Math.ceil(space.bodyAreaPx2 / policy.bodyAreaPerNodePx2 + space.originP95Px / policy.routePerNodePx));
}

/** One frozen physical adjacency graph, shared by all supply queries. The work
 * counter covers graph construction and every Dijkstra edge visit, including
 * independent final verification. It cannot restart its allowance per node. */
export class AutomaticSupplyNavigation {
  readonly cells: readonly number[];
  readonly space: AutomaticSupplySpace;
  readonly work = { graphEdgeChecks: 0, routeEdgeVisits: 0, routeQueries: 0 };
  private readonly edges: Uint8Array;
  private readonly offsets: readonly number[];
  private readonly costs: readonly number[];
  private readonly pending: Int32Array;
  constructor(grid: TileGrid, originDistance: Float64Array, private readonly policy: R100AutomaticSupplyPolicy,
    terrain?: ExpeditionGraph) {
    const size = grid.cols * grid.rows;
    if (size > policy.maxBodyCells || originDistance.length !== size) this.fail('body-grid-budget');
    this.edges = new Uint8Array(size);
    this.pending = new Int32Array(size);
    this.offsets = directions.map(([dx, dy]) => dy * grid.cols + dx);
    this.costs = directions.map(([dx, dy]) => Math.hypot(dx, dy) * grid.tileSize);
    const cells: number[] = [], distances = new Float64Array(size);
    const links = terrain?.grid === grid ? terrain.edges : undefined;
    const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
    for (let cell = 0; cell < size; cell++) {
      if (!Number.isFinite(originDistance[cell])) continue;
      distances[cells.length] = originDistance[cell]!;
      cells.push(cell);
      const x = cell % grid.cols, y = Math.floor(cell / grid.cols);
      const point = { x: (x + .5) * grid.tileSize, y: (y + .5) * grid.tileSize };
      for (let dir = 0; dir < directions.length; dir++) {
        this.work.graphEdgeChecks++; this.checkWork();
        const [dx, dy] = directions[dir]!, next = cell + this.offsets[dir]!;
        if (x + dx < 0 || y + dy < 0 || x + dx >= grid.cols || y + dy >= grid.rows
          || !Number.isFinite(originDistance[next])) continue;
        // Charge each of the eight checks to this deployment even when
        // the physical result was already computed by the outbound graph.
        if (links ? links[cell]! & (1 << dir) :
          bodyDisplacementFraction(grid, point, half, half, dx * grid.tileSize, dy * grid.tileSize) >= 1) this.edges[cell]! |= 1 << dir;
      }
    }
    if (!cells.length) this.fail('empty-body-domain');
    distances.subarray(0, cells.length).sort();
    this.cells = cells;
    this.space = { bodyAreaPx2: cells.length * grid.tileSize ** 2,
      originP95Px: distances[Math.ceil(cells.length * .95) - 1]!, originMaxPx: distances[cells.length - 1]! };
  }
  emptyDistances(): Float64Array { return new Float64Array(this.edges.length).fill(Infinity); }
  distancesFrom(sources: readonly number[]): Float64Array {
    const distance = this.emptyDistances(); this.addSources(distance, sources); return distance;
  }
  /** Decrease-only multi-source Dijkstra: previously covered cells only expand
   * again when a new legal interaction seat actually improves their distance. */
  addSources(distance: Float64Array, sources: readonly number[]): void {
    this.work.routeQueries++;
    // The shortest edge spans 4/3 buckets and a diagonal spans < 2.
    // Therefore every improvement belongs to one of the next two buckets:
    // no edge can improve a peer in the bucket currently being settled.
    // This is distance-only Dijkstra. It leaves the expedition's separate
    // heap (whose tie order fixes the patrol parent chains) untouched.
    const queues: number[][] = [[], [], []], width = this.costs[0]! * .75;
    const pending = this.pending, cols = this.offsets[1]!;
    pending.fill(-1);
    let last = 0;
    const push = (cell: number, cost: number): void => {
      distance[cell] = cost;
      const bucket = Math.floor(cost / width);
      if (pending[cell] === bucket) return;
      pending[cell] = bucket;
      queues[bucket % 3]!.push(cell);
      if (bucket > last) last = bucket;
    };
    for (const source of sources) {
      if (!Number.isInteger(source) || source < 0 || source >= distance.length) this.fail('invalid-interaction-cell');
      if (distance[source]! > 0) push(source, 0);
    }
    for (let bucket = 0; bucket <= last; bucket++) {
      const queue = queues[bucket % 3]!;
      for (let index = 0; index < queue.length; index++) {
        const cell = queue[index]!;
        if (pending[cell] !== bucket) continue; // improved by a nearer bucket
        const bits = this.edges[cell]!, base = distance[cell]!;
        // Interior cells have all eight neighbours. Visit them in directions
        // order, sharing the two costs. Charge the eight actual visits together
        // only when they all fit. A partial budget still fails on the exact
        // edge below, preserving both the frontier and the rejection receipt.
        if (bits === 0xff && this.work.graphEdgeChecks + this.work.routeEdgeVisits + 8 <= this.policy.maxWorkEdges) {
          const axial = base + this.costs[0]!, diagonal = base + this.costs[4]!;
          const up = cell - cols, down = cell + cols;
          if (axial < distance[cell + 1]!) push(cell + 1, axial);
          if (axial < distance[down]!) push(down, axial);
          if (axial < distance[cell - 1]!) push(cell - 1, axial);
          if (axial < distance[up]!) push(up, axial);
          if (diagonal < distance[down + 1]!) push(down + 1, diagonal);
          if (diagonal < distance[up + 1]!) push(up + 1, diagonal);
          if (diagonal < distance[down - 1]!) push(down - 1, diagonal);
          if (diagonal < distance[up - 1]!) push(up - 1, diagonal);
          this.work.routeEdgeVisits += 8;
          continue;
        }
        for (let dir = 0; dir < directions.length; dir++) {
          if (!(bits & (1 << dir))) continue;
          this.work.routeEdgeVisits++; this.checkWork();
          const next = cell + this.offsets[dir]!, cost = base + this.costs[dir]!;
          if (cost < distance[next]!) push(next, cost);
        }
      }
      queue.length = 0;
    }
  }
  /** Placement only needs the first farthest cell until its node budget
   * and quotas are satisfied. Do not sort the entire graph after every pick. */
  farthest(distance: Float64Array): number {
    let maxPx = -1, worst = -1;
    for (const cell of this.cells) {
      const value = distance[cell]!;
      if (value > maxPx) { maxPx = value; worst = cell; }
    }
    return worst;
  }
  coverage(distance: Float64Array): AutomaticSupplyCoverage {
    const values = new Float64Array(this.cells.length);
    let maxPx = -1, worstCell = -1, uncovered = 0, index = 0;
    for (const cell of this.cells) {
      const value = distance[cell]!; values[index++] = value;
      if (value > maxPx) { maxPx = value; worstCell = cell; }
      if (value > this.policy.p95CoveragePx) uncovered++;
    }
    values.sort();
    return { maxPx, p95Px: values[Math.ceil(values.length * .95) - 1]!, uncoveredFraction: uncovered / values.length, worstCell };
  }
  private checkWork(): void {
    if (this.work.graphEdgeChecks + this.work.routeEdgeVisits > this.policy.maxWorkEdges) this.fail('navigation-work-budget');
  }
  private fail(reason: string): never {
    throw Object.assign(new Error(`Automatic supply rejected: ${reason}`), { diagnostics: { automaticSupply: { stage: 'navigation', reason, work: { ...this.work } } } });
  }
}
