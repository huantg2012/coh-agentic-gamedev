/** Revision-12 G2. VOID-only LOS witnesses never modify the body graph. */
import {hasLineOfSight} from '@/utils/grid-raycast';
import type {OccluderGrid} from '@/types/map-types';
import {NATIVE_SPATIAL_DIRECTIONS as directions,NATIVE_SPATIAL_EDGE_COSTS as costs,nativeCellPoint,type NativeSpatialGeometry} from './native-spatial-geometry';
import type {NativeSpatialStructure} from './native-spatial-structures';
import type {NativeSpatialGateResult,NativeSpatialPolicy} from './native-spatial-types';

/** Reuse one frontier across the hundreds of short reveal probes. Reset only
 * touched cells. The heap holds a single entry per cell and preserves the
 * frozen (integer cost, row, column) order, including on a decrease-key.
 * Distance and parent views are valid until the next call to this search. */
export function createNativeRouteSearch(geometry: NativeSpatialGeometry, mode: 'ordered' | 'extend-coverage' = 'ordered') {
  const count = geometry.reachable.length, cols = geometry.terrain.cols;
  const offsets = directions.map(([dx, dy]) => dx + dy * cols);
  const distance = new Float64Array(count).fill(Infinity), parent = new Int32Array(count).fill(-1);
  const heap = new Int32Array(count), positions = new Int32Array(count).fill(-1);
  const touched = new Int32Array(count);
  // Coverage adds witnesses monotonically. Its consumer sorts the failed
  // cells by current distance and id, and never depends on discovery order.
  const coverage: number[] | undefined = mode === 'extend-coverage' ? [] : undefined;
  let length = 0, used = 0;
  const before = (a: number, b: number) =>
    distance[a]! < distance[b]! || (distance[a] === distance[b] && a < b);

  function offer(cell: number, cost: number, via: number) {
    if (distance[cell] === Infinity) {
      touched[used++] = cell;
      coverage?.push(cell);
    }
    distance[cell] = cost;
    parent[cell] = via;
    let at = positions[cell]!;
    if (at === -1) at = length++;
    while (at > 0) {
      const up = (at - 1) >> 1, old = heap[up]!;
      if (!before(cell, old)) break;
      heap[at] = old; positions[old] = at; at = up;
    }
    heap[at] = cell; positions[cell] = at;
  }

  function pop() {
    const first = heap[0]!, last = heap[--length]!;
    positions[first] = -1;
    if (length) {
      let at = 0;
      while (at * 2 + 1 < length) {
        let child = at * 2 + 1;
        if (child + 1 < length && before(heap[child + 1]!, heap[child]!)) child++;
        const next = heap[child]!;
        if (!before(next, last)) break;
        heap[at] = next; positions[next] = at; at = child;
      }
      heap[at] = last; positions[last] = at;
    }
    return first;
  }

  return (starts: readonly number[], limitPx: number, stop?: (cell: number, cost: number) => boolean) => {
    if (coverage) {
      if (stop || limitPx !== Infinity) throw new Error('Incremental coverage requires complete searches');
    } else {
      for (let i = 0; i < used; i++) {
        const cell = touched[i]!;
        distance[cell] = Infinity; positions[cell] = parent[cell] = -1;
      }
      used = length = 0;
    }
    const visited: number[] = coverage ?? [];
    for (const start of starts)
      if (geometry.reachable[start] && distance[start] !== 0) offer(start, 0, -1);
    const limit = limitPx * 1000;
    while (length) {
      const cell = pop(), base = distance[cell]!, mask = geometry.links8[cell]!;
      if (stop) {
        if (stop(cell, base)) break;
      } else if (!coverage) visited.push(cell);
      for (let dir = 0; dir < 8; dir++) {
        if (!(mask & (1 << dir))) continue;
        const next = cell + offsets[dir]!, cost = base + costs[dir]!;
        if (cost > limit || !geometry.reachable[next]) continue;
        if (cost < distance[next]!) offer(next, cost, cell);
        else if (cost === distance[next] && cell < parent[next]!) parent[next] = cell;
      }
    }
    return { distance, parent, visited };
  };
}

/** Short G2 searches only consume sampled reveal centres in exact (cost,
 * row, column) order. A six-pixel bucket cannot improve a peer: every edge
 * costs 8000 or 11314 thousandths. Settle all unsampled centres normally,
 * but only sort and report the sampled ones. Distances are never rounded. */
export function createNativeRevealSearch(geometry: NativeSpatialGeometry, probes: readonly number[],
  minPx: number, maxPx: number) {
  const { reachable, links8, terrain: { cols } } = geometry;
  const offsets = directions.map(([dx, dy]) => dx + dy * cols);
  const eligible = new Uint8Array(reachable.length);
  for (const probe of probes) eligible[probe] = 1;
  const minimum = minPx * 1000, limit = maxPx * 1000, width = 6000;
  const distance = new Float64Array(reachable.length).fill(Infinity);
  const touched = new Int32Array(reachable.length), ordered: number[] = [];
  const queues: number[][] = [[], [], []];
  const byDistance = (a: number, b: number) => distance[a]! - distance[b]! || a - b;
  let used = 0;
  return (start: number, stop: (cell: number, cost: number) => boolean): void => {
    for (let i = 0; i < used; i++) distance[touched[i]!] = Infinity;
    for (const queue of queues) queue.length = 0;
    used = 0;
    if (!reachable[start]) return;
    touched[used++] = start;
    distance[start] = 0;
    queues[0]!.push(start);
    let last = 0;
    for (let bucket = 0; bucket <= last; bucket++) {
      const queue = queues[bucket % 3]!;
      ordered.length = 0;
      for (const cell of queue) {
        const base = distance[cell]!;
        if (base < bucket * width) continue; // improved into an earlier bucket
        if (eligible[cell] && base >= minimum) ordered.push(cell);
        const mask = links8[cell]!;
        for (let dir = 0; dir < 8; dir++) {
          if (!(mask & (1 << dir))) continue;
          const next = cell + offsets[dir]!, cost = base + costs[dir]!, old = distance[next]!;
          if (cost > limit || cost >= old || !reachable[next]) continue;
          if (old === Infinity) touched[used++] = next;
          distance[next] = cost;
          const target = Math.floor(cost / width);
          if (old >= (target + 1) * width) queues[target % 3]!.push(next);
          if (target > last) last = target;
        }
      }
      queue.length = 0;
      if (ordered.length > 1) ordered.sort(byDistance);
      for (const cell of ordered) if (stop(cell, distance[cell]!)) return;
    }
  };
}

// Public results are independent. Only local visibility probes reuse storage.
export function nativeSpatialShortestPaths(geometry: NativeSpatialGeometry, starts: readonly number[], limitPx = Infinity) {
  return createNativeRouteSearch(geometry)(starts, limitPx);
}
interface Witness {readonly q:number;readonly v:number;readonly t:number;readonly routePx:number;readonly sightPx:number}
/** A supplied coverage search must be fresh for this proposal. Its caller
 * can extend the same distances when proving additional local witnesses. */
export function evaluateNativeSpatialVisibility(geometry:NativeSpatialGeometry,structures:readonly NativeSpatialStructure[],policy:NativeSpatialPolicy,
  coverageSearch?: ReturnType<typeof createNativeRouteSearch>):NativeSpatialGateResult {
  const {cols,rows}=geometry.terrain,stride=policy.probeStepPx/8;
  if(!Number.isInteger(stride)||stride<1)throw new Error('Native spatial probe step must align with support cells');
  const probes:number[]=[];
  for(let row=0;row<rows;row+=stride)for(let col=0;col<cols;col+=stride){const cell=row*cols+col;if(geometry.reachable[cell])probes.push(cell);}
  const qUnion=new Set<number>(),holeReports:Record<string,unknown>[]=[],reasons:string[]=[];
  // Both q and v must be within the same reference sight range of t.
  const maxQT=policy.referenceSightPx;
  const search = createNativeRevealSearch(geometry, probes, policy.revealRouteMinPx, policy.revealRouteMaxPx);
  const rays = directions.map(([dx, dy]) => {
    const offsets: {dx: number; dy: number}[] = [];
    for (let r = stride; Math.hypot(dx * r, dy * r) * 8 <= maxQT; r += stride)
      offsets.push({ dx: dx * r, dy: dy * r });
    return offsets;
  });
  const nested = geometry.sight.tileSize === 8 && !geometry.sight.surface;
  const holes = structures.filter(item => item.kind === 'hole').sort((a,b) => a.id.localeCompare(b.id)).map(hole => {
    const removed = new Set(hole.cells);
    const ablated: OccluderGrid = { ...geometry.sight, isOpaque: (col, row) =>
      col < 0 || row < 0 || col >= cols || row >= rows || (!removed.has(row * cols + col) && geometry.sight.isOpaque(col, row)) };
    const witnesses: Witness[] = [], failureCounts = { outsideWitnessBound: 0, noAttributedTarget: 0, noReachableReveal: 0 };
    return { hole, ablated, report: { id: hole.id, testedQ: 0, witnesses, failureCounts } };
  });
  // The original sight of a target from q is independent of which hole
  // will be removed. Share just this probe's blocked rays, then retest the
  // altered grid for each eligible hole in the original target order.
  const blocked: number[] = [], targets: number[] = [], reverse: number[] = [];
  for (const q of probes) {
    const qp = nativeCellPoint(q, cols);
    let checked = false;
    for (const { hole, ablated, report } of holes) {
      const box = hole.bounds, { witnesses, failureCounts } = report;
      if (qp.x + maxQT < box.minX || qp.x - maxQT > box.maxX || qp.y + maxQT < box.minY ||
          qp.y - maxQT > box.maxY || hole.distance(qp) > maxQT) {
        failureCounts.outsideWitnessBound++;
        continue;
      }
      report.testedQ++;
      if (!checked) {
        checked = true;
        blocked.length = 0;
        // On a flat grid these axial and diagonal centre-to-centre rays
        // visit nested sequences of cells, including both flanks at corners.
        // A clear longer segment proves every shorter one on that ray.
        // Height-dependent sight does not have this property.
        for (const ray of rays) {
          reverse.length = 0;
          for (let i = ray.length - 1; i >= 0; i--) {
            const { dx, dy } = ray[i]!;
            const col = q % cols + dx, row = Math.floor(q / cols) + dy, t = row * cols + col;
            if (col < 0 || row < 0 || col >= cols || row >= rows || !geometry.reachable[t]) continue;
            if (!hasLineOfSight(geometry.sight, qp, nativeCellPoint(t, cols))) reverse.push(t);
            else if (nested) break;
          }
          for (let i = reverse.length - 1; i >= 0; i--) blocked.push(reverse[i]!);
        }
      }
      targets.length = 0;
      for (const t of blocked) if (hasLineOfSight(ablated, qp, nativeCellPoint(t, cols))) targets.push(t);
      if (!targets.length) { failureCounts.noAttributedTarget++; continue; }
      // Target order wins over route length. Once a target is witnessed only
      // earlier targets can supersede it. Target zero settles the query.
      let witness: Witness | undefined;
      let best = targets.length;
      search(q, (v, cost) => {
        const vp = nativeCellPoint(v, cols);
        for (let i = 0; i < best; i++) {
          const t = targets[i]!, tp = nativeCellPoint(t, cols);
          const length = Math.hypot(vp.x - tp.x, vp.y - tp.y);
          if (length <= maxQT && hasLineOfSight(geometry.sight, vp, tp)) {
            witness = { q, v, t, routePx: cost / 1000, sightPx: length };
            best = i;
            break;
          }
        }
        return best === 0;
      });
      if(witness){witnesses.push(witness);qUnion.add(q);}else failureCounts.noReachableReveal++;
    }
  }
  for (const { report } of holes) {
    if (!report.witnesses.length) reasons.push(`hole:${report.id}:no-witness-in-frozen-probes`);
    holeReports.push(report);
  }
  const qCells=[...qUnion].sort((a,b)=>a-b);
  const coverage=coverageSearch ? coverageSearch(qCells,Infinity) : nativeSpatialShortestPaths(geometry,qCells);
  let maxPx=0,overLimit=0,unreachable=0,worstCell=-1;
  for(let cell=0;cell<geometry.reachable.length;cell++)if(geometry.reachable[cell]){const d=coverage.distance[cell]!/1000;if(!Number.isFinite(d))unreachable++;if(d>maxPx){maxPx=d;worstCell=cell;}if(d>policy.maxCoverRoutePx)overLimit++;}
  if(!qCells.length)reasons.push('no-attributed-cover-positions');
  if(overLimit)reasons.push('body-route-to-cover-exceeds-limit');
  return{accepted:reasons.length===0,reasons,metrics:{algorithm:'native-spatial-v1',probeStepPx:policy.probeStepPx,probeOriginPx:[4,4],targetEnumeration:'E,S,W,N,SE,SW,NW,NE; increasing 32px grid offsets; |qt| <= referenceSightPx',revealOrder:'shortest integer route then y,x',qProbeCount:probes.length,qCells,holes:holeReports,coverage:{maxRoutePx:Number.isFinite(maxPx)?maxPx:null,worstCell,overLimit,unreachable,checkedBodyCenters:geometry.reachableCount},scope:'All passing q in the frozen sampling domain; v/t do not contribute coverage. No-witness is a sampling failure, not proof that continuous space has no cover.'}};
}
