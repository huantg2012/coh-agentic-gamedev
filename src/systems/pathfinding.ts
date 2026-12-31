/**
 * Grid A* pathfinding - a shared service module, not a system (it holds no game state
 * and anything may import it, the same way `utils/grid-raycast` may be imported).
 *
 * 8-connected, octile heuristic, straight cost 1 and diagonal sqrt(2)
 * (docs/specs/system-enemy-ai.md rule N1). Diagonal steps are only legal when both
 * orthogonal neighbours are walkable (rule N2): the same geometric discipline the sight
 * rules apply to diagonal seams, so an enemy can never come through a corner the player
 * reads as sealed.
 *
 * Deviation from the spec's declared `findPath(grid, from, to, maxNodes)` free function:
 * this is a class with pre-allocated buffers that writes into a caller-owned array.
 * Searches are requested from the game loop, and the loop must not allocate (architecture
 * performance rules) - the same reason `utils/grid-raycast` writes into a caller-owned
 * `RayHit`. Occupancy is read through `WalkGrid` and the smoothing pass through
 * `OccluderGrid`, because the two are contractually separate even though Slice 1 derives
 * both from one tile array.
 */

import type { Vector2 } from '@/types/game-types';
import type { OccluderGrid, WalkGrid } from '@/types/map-types';
import { hasClearPath, hasLegacyPatrolPath } from '@/utils/grid-raycast';
import { bodyDisplacementFraction, bodyHasSupport } from './ai/physical-grid';

const SQRT2 = Math.SQRT2;
/** Octile heuristic weight for the diagonal part: sqrt(2) - 2. */
const OCTILE_D = SQRT2 - 2;

const enum NodeState {
  Unseen = 0,
  Open = 1,
  Closed = 2,
}

/** 8-neighbour offsets, orthogonals first so ties prefer straight steps. */
const NEIGHBOUR_COL = [1, -1, 0, 0, 1, 1, -1, -1] as const;
const NEIGHBOUR_ROW = [0, 0, 1, -1, 1, -1, 1, -1] as const;

export interface PathfinderStats {
  /** Nodes expanded by the most recent search. */
  readonly nodesExpanded: number;
  /** Wall-clock cost of the most recent search (ms). */
  readonly lastMs: number;
  readonly avgMs: number;
  readonly searches: number;
}

export class GridPathfinder {
  private readonly cols: number;
  private readonly rows: number;
  private readonly tileSize: number;

  // --- search buffers, allocated once for the lifetime of the grid ---
  private readonly gScore: Float64Array;
  private readonly fScore: Float64Array;
  private readonly cameFrom: Int32Array;
  private readonly nodeState: Uint8Array;
  /** Generation each entry belongs to, so a search never has to clear the buffers. */
  private readonly stamp: Uint32Array;
  private readonly heap: Int32Array;
  private readonly rawPath: Int32Array;
  /** Unknown / blocked / supported at the centre for this footprint and grid revision. */
  private readonly support: Uint8Array;
  private supportVersion = -1;

  private generation = 0;
  private heapSize = 0;

  private nodesExpanded = 0;
  private lastMs = 0;
  private totalMs = 0;
  private searches = 0;

  private readonly anchor: Vector2 = { x: 0, y: 0 };
  private readonly probe: Vector2 = { x: 0, y: 0 };

  /**
   * @param clearance Width (px) of the square body, for both search and smoothing.
   *   A zero-width walker uses the original point-grid API.
   */
  constructor(
    private readonly walk: WalkGrid,
    private readonly occluders: OccluderGrid,
    private readonly clearance = 0
  ) {
    this.cols = walk.cols;
    this.rows = walk.rows;
    this.tileSize = walk.tileSize;

    const cells = this.cols * this.rows;
    this.gScore = new Float64Array(cells);
    this.fScore = new Float64Array(cells);
    this.cameFrom = new Int32Array(cells);
    this.nodeState = new Uint8Array(cells);
    this.stamp = new Uint32Array(cells);
    // Lazy deletion means a node can sit in the heap more than once.
    this.heap = new Int32Array(cells * 4);
    this.rawPath = new Int32Array(cells + 1); // extra point for an off-centre goal
    this.support = new Uint8Array(cells);
  }

  getStats(): PathfinderStats {
    return {
      nodesExpanded: this.nodesExpanded,
      lastMs: this.lastMs,
      avgMs: this.searches > 0 ? this.totalMs / this.searches : 0,
      searches: this.searches,
    };
  }

  /**
   * Searches from `from` to `to` and writes the smoothed waypoints into `out`, returning
   * how many were written (0 = no path within `maxNodes`).
   *
   * `out` must already hold `Vector2` objects; nothing is allocated. A path needing more
   * turns than `out.length` is truncated - the follower then simply asks again when it
   * reaches the last point it was given, which costs one extra search and never stalls.
   * The enemy's own position is not emitted: the first point is always somewhere to go.
   */
  findPath(from: Readonly<Vector2>, to: Readonly<Vector2>, out: Vector2[], maxNodes: number): number {
    return this.runSearch(from, to, out, maxNodes, false);
  }

  /** Older checkpoints include the precise precomputed patrol turns in the AI roster.
   * Keep that reconstruction isolated from all dynamic searches. */
  findPatrolPath(from: Readonly<Vector2>, to: Readonly<Vector2>, out: Vector2[], maxNodes: number): number {
    const legacy = !('surface' in this.walk && this.walk.surface);
    return this.runSearch(from, to, out, maxNodes, legacy);
  }

  private runSearch(from: Readonly<Vector2>, to: Readonly<Vector2>, out: Vector2[], maxNodes: number, legacy: boolean): number {
    const startedAt = performance.now();
    const count = this.search(from, to, out, maxNodes, legacy);

    this.lastMs = performance.now() - startedAt;
    this.totalMs += this.lastMs;
    this.searches++;
    return count;
  }

  /**
   * Breadth-first search for the nearest walkable tile centre around a world position,
   * written into `out`. Used for spawn recovery and for pulling extrapolated search
   * points back onto the floor. Returns false if nothing walkable is within `maxRadius`
   * tiles (a broken map, not a runtime condition).
   */
  findNearestWalkable(x: number, y: number, out: Vector2, maxRadius = 6): boolean {
    const startCol = Math.floor(x / this.tileSize);
    const startRow = Math.floor(y / this.tileSize);

    this.refreshSupport();
    this.probe.x = x;
    this.probe.y = y;
    if (this.walk.isWalkable(startCol, startRow) && (this.clearance <= 0 ||
      bodyHasSupport(this.walk, this.probe, this.clearance / 2, this.clearance / 2))) {
      out.x = x;
      out.y = y;
      return true;
    }

    for (let radius = 0; radius <= maxRadius; radius++) {
      for (let dRow = -radius; dRow <= radius; dRow++) {
        for (let dCol = -radius; dCol <= radius; dCol++) {
          // Only the ring at this radius; inner rings were checked already.
          if (Math.abs(dRow) !== radius && Math.abs(dCol) !== radius) continue;
          const col = startCol + dCol;
          const row = startRow + dRow;
          if (!this.centerOpen(col, row, this.clearance > 0)) continue;
          out.x = (col + 0.5) * this.tileSize;
          out.y = (row + 0.5) * this.tileSize;
          return true;
        }
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ internals

  private refreshSupport(): void {
    if (this.supportVersion === this.walk.version) return;
    this.support.fill(0);
    this.supportVersion = this.walk.version;
  }

  private centerOpen(col: number, row: number, body: boolean): boolean {
    if (!body) return this.walk.isWalkable(col, row);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
    const index = row * this.cols + col;
    const known = this.support[index];
    if (known) return known === 2;
    this.probe.x = (col + .5) * this.tileSize;
    this.probe.y = (row + .5) * this.tileSize;
    const open = bodyHasSupport(this.walk, this.probe, this.clearance / 2, this.clearance / 2);
    this.support[index] = open ? 2 : 1;
    return open;
  }

  private search(
    from: Readonly<Vector2>,
    to: Readonly<Vector2>,
    out: Vector2[],
    maxNodes: number,
    legacy: boolean
  ): number {
    this.nodesExpanded = 0;
    if (out.length === 0) return 0;

    const tileSize = this.tileSize;
    const startCol = Math.floor(from.x / tileSize);
    const startRow = Math.floor(from.y / tileSize);
    const goalCol = Math.floor(to.x / tileSize);
    const goalRow = Math.floor(to.y / tileSize);

    if (!this.walk.isWalkable(startCol, startRow)) return 0;
    if (!this.walk.isWalkable(goalCol, goalRow)) return 0;
    const body = !legacy && this.clearance > 0;
    const half = this.clearance / 2;
    if (body && (!bodyHasSupport(this.walk, from, half, half) || !bodyHasSupport(this.walk, to, half, half))) return 0;

    const start = startRow * this.cols + startCol;
    const goal = goalRow * this.cols + goalCol;

    // Same tile: the goal is directly reachable, no search needed.
    if (start === goal) {
      if (body && !hasClearPath(this.occluders, from, to, this.clearance)) return 0;
      out[0]!.x = to.x;
      out[0]!.y = to.y;
      return 1;
    }

    // For a legal position near the edge of a cell the centre can still be blocked.
    // Connect that exact endpoint to its neighbours by sweeping the real segment.
    if (body) this.refreshSupport();
    const exactStart = body && !this.centerOpen(startCol, startRow, true);
    const exactGoal = body && !this.centerOpen(goalCol, goalRow, true);
    const viaStart = body && !exactStart &&
      (from.x !== (startCol + .5) * tileSize || from.y !== (startRow + .5) * tileSize);
    const viaGoal = body && !exactGoal &&
      (to.x !== (goalCol + .5) * tileSize || to.y !== (goalRow + .5) * tileSize);

    this.generation++;
    this.heapSize = 0;

    this.stamp[start] = this.generation;
    this.nodeState[start] = NodeState.Open;
    this.gScore[start] = 0;
    this.cameFrom[start] = -1;
    this.fScore[start] = this.heuristic(startCol, startRow, goalCol, goalRow);
    this.heapPush(start);

    while (this.heapSize > 0) {
      const current = this.heapPop();
      if (this.nodeState[current] === NodeState.Closed) continue;
      this.nodeState[current] = NodeState.Closed;

      if (current === goal) return this.buildPath(from, to, goal, out, legacy, viaStart, viaGoal);

      if (++this.nodesExpanded >= maxNodes) return 0;

      const col = current % this.cols;
      const row = (current - col) / this.cols;
      const currentG = this.gScore[current]!;

      for (let i = 0; i < 8; i++) {
        const nextCol = col + NEIGHBOUR_COL[i]!;
        const nextRow = row + NEIGHBOUR_ROW[i]!;
        const next = nextRow * this.cols + nextCol;
        if (!(exactGoal && nextCol === goalCol && nextRow === goalRow) && !this.centerOpen(nextCol, nextRow, body)) continue;

        const diagonal = i >= 4;
        if (diagonal) {
          // N2: the four supported centres cover the entire swept tile rectangle.
          if (!this.centerOpen(nextCol, row, body) || !this.centerOpen(col, nextRow, body)) continue;
        }

        if (this.stamp[next] === this.generation && this.nodeState[next] === NodeState.Closed) {
          continue;
        }

        const tentative = currentG + (diagonal ? SQRT2 : 1);
        const seen = this.stamp[next] === this.generation;
        if (seen && tentative >= this.gScore[next]!) continue;

        if ((exactStart && current === start) || (exactGoal && next === goal)) {
          this.anchor.x = exactStart && current === start ? from.x : (col + .5) * tileSize;
          this.anchor.y = exactStart && current === start ? from.y : (row + .5) * tileSize;
          const x = exactGoal && next === goal ? to.x : (nextCol + .5) * tileSize;
          const y = exactGoal && next === goal ? to.y : (nextRow + .5) * tileSize;
          if (bodyDisplacementFraction(this.walk, this.anchor, half, half, x - this.anchor.x, y - this.anchor.y) < 1) continue;
        }

        this.stamp[next] = this.generation;
        this.nodeState[next] = NodeState.Open;
        this.gScore[next] = tentative;
        this.cameFrom[next] = current;
        this.fScore[next] = tentative + this.heuristic(nextCol, nextRow, goalCol, goalRow);
        this.heapPush(next);
      }
    }

    return 0;
  }

  private heuristic(col: number, row: number, goalCol: number, goalRow: number): number {
    const dCol = Math.abs(col - goalCol);
    const dRow = Math.abs(row - goalRow);
    return dCol + dRow + OCTILE_D * Math.min(dCol, dRow);
  }

  /**
   * Walks `cameFrom` back from the goal, then string-pulls the tile chain (rule N7):
   * each point is skipped while the previous kept point still has a clear path to the
   * next one, which leaves only the real turns. Without this, enemies walk the grid
   * staircase and read as pieces on a board rather than as creatures.
   *
   * The start and goal centres are optional turns when the endpoints are off-grid.
   * Drop them only after checking the actual sweep from the previous position.
   */
  private buildPath(
    from: Readonly<Vector2>,
    to: Readonly<Vector2>,
    goal: number,
    out: Vector2[],
    legacy: boolean,
    viaStart: boolean,
    viaGoal: boolean
  ): number {
    let length = viaGoal ? 1 : 0; // slot 0 represents the exact destination
    for (let node = goal; node !== -1; node = this.cameFrom[node]!) {
      this.rawPath[length++] = node;
    }

    // rawPath is goal -> start; index it backwards.
    const tileSize = this.tileSize;
    const nodeCount = viaStart ? length : length - 1;
    const pointAt = (index: number, target: Vector2): void => {
      if (index === nodeCount - 1) {
        target.x = to.x;
        target.y = to.y;
        return;
      }
      const node = this.rawPath[nodeCount - 1 - index]!;
      const col = node % this.cols;
      const row = (node - col) / this.cols;
      target.x = (col + 0.5) * tileSize;
      target.y = (row + 0.5) * tileSize;
    };

    this.anchor.x = from.x;
    this.anchor.y = from.y;

    const clear = legacy ? hasLegacyPatrolPath : hasClearPath;
    const body = !legacy && this.clearance > 0;
    let written = 0;
    let index = 0;
    while (index < nodeCount && written < out.length) {
      // Grow the look-ahead on open terrain, halve on contact. Retest every
      // chosen shortcut from the anchor, without sweeping every long prefix.
      let furthest = index - 1;
      let step = 1;
      while (furthest + 1 < nodeCount) {
        const probeIndex = Math.min(furthest + step, nodeCount - 1);
        pointAt(probeIndex, this.probe);
        if (!clear(this.occluders, this.anchor, this.probe, this.clearance)) {
          step = Math.floor((probeIndex - furthest) / 2);
          if (step === 0) break;
          continue;
        }
        furthest = probeIndex;
        if (body) step *= 2;
      }
      if (furthest < index) {
        if (body) return 0;
        furthest = index;
      }

      const emitted = out[written]!;
      pointAt(furthest, emitted);
      written++;
      this.anchor.x = emitted.x;
      this.anchor.y = emitted.y;
      index = furthest + 1;
    }

    return written;
  }

  private heapPush(node: number): void {
    if (this.heapSize >= this.heap.length) {
      // Only reachable if maxNodes is raised far past the buffer; drop the worst option
      // rather than crash, and let the search fail cleanly.
      return;
    }
    let child = this.heapSize++;
    this.heap[child] = node;
    const score = this.fScore[node]!;

    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (this.fScore[this.heap[parent]!]! <= score) break;
      this.heap[child] = this.heap[parent]!;
      this.heap[parent] = node;
      child = parent;
    }
  }

  private heapPop(): number {
    const top = this.heap[0]!;
    const last = this.heap[--this.heapSize]!;
    if (this.heapSize === 0) return top;

    this.heap[0] = last;
    const score = this.fScore[last]!;
    let parent = 0;

    for (;;) {
      const left = parent * 2 + 1;
      if (left >= this.heapSize) break;
      const right = left + 1;
      let best = left;
      if (right < this.heapSize && this.fScore[this.heap[right]!]! < this.fScore[this.heap[left]!]!) {
        best = right;
      }
      if (this.fScore[this.heap[best]!]! >= score) break;
      this.heap[parent] = this.heap[best]!;
      this.heap[best] = last;
      parent = best;
    }

    return top;
  }
}
