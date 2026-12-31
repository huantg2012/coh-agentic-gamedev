import { distanceFromRoad, type RiftDistrictPolicy } from './rift-districts';
import { mix32 } from '@/generation/seed-fork';
import type { TileGrid } from '@/systems/tile-grid';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { Vector2 } from '@/types/game-types';
import type { KindlingTier } from '@/types/map-types';
import type { R100ExpeditionDefinition } from './r100-expedition';
import { validAutomaticSupplyPolicy, type R100AutomaticSupplyPolicy } from './automatic-supply-policy';
import { AutomaticSupplyNavigation, automaticSupplyBudget, type AutomaticSupplyCoverage, type ExpeditionGraph } from './automatic-supply-navigation';

export interface AutomaticSupplyCandidate {
  readonly cell: number;
  readonly position: Vector2;
  readonly distance: number;
  readonly approachDistance: number;
  readonly interactionSeats: number;
  readonly pollutionDistance: number;
  readonly interactionCells: readonly number[];
  readonly tiers: readonly KindlingTier[];
  readonly environmentScore: number | ((position: Vector2) => number);
}
export interface AutomaticSupplySelection {
  readonly seat: AutomaticSupplyCandidate;
  readonly tier: KindlingTier;
  readonly kind: 'kindling' | 'contaminant';
  readonly necessaryFuel: boolean;
}
/** Admission is performed after enemy patrol placement. Cells are dry legal
 * operation stations, and non-safe nodes require a complete patrol window. */
export interface AutomaticSupplyAdmittedSeats {
  readonly nodeId: string;
  readonly position: Vector2;
  readonly cells: readonly number[];
}
interface Quota { readonly kind: 'kindling' | 'contaminant'; readonly tier: KindlingTier; remaining: number }
export interface AutomaticSupplyPlan {
  readonly selected: readonly AutomaticSupplySelection[];
  /** Must run after full placement/patrol admission; it rebuilds the distance
   * field from the actual final positions, never trusts incremental receipts. */
  readonly verify: (nodes: readonly { readonly id: string; readonly position: Vector2; readonly allowWeapon?: boolean; readonly tier: KindlingTier }[], contaminants: readonly { readonly id: string; readonly position: Vector2 }[], admittedSeats: readonly AutomaticSupplyAdmittedSeats[]) => Readonly<Record<string, unknown>>;
}
function roadMark(road: readonly Vector2[], percent: number): Vector2 {
  if (road.length < 2) throw Error('Missing expedition road');
  const legs = road.slice(1).map((p, i) => Math.hypot(p.x - road[i]!.x, p.y - road[i]!.y));
  let target = legs.reduce((sum, d) => sum + d, 0) * percent / 100;
  for (const [i, d] of legs.entries()) {
    if (target <= d && d > 0) {
      const a = road[i]!, b = road[i+1]!;
      return { x: a.x + (b.x-a.x)*target/d, y: a.y + (b.y-a.y)*target/d };
    }
    target -= d;
  }
  return road[road.length-1]!;
}

export function planAutomaticSupply(grid: TileGrid, originDistance: Float64Array, candidates: readonly AutomaticSupplyCandidate[],
  definition: R100ExpeditionDefinition, policy: R100AutomaticSupplyPolicy, seed: number, nodeSpacingPx: number,
  road?: readonly Vector2[], districts?: RiftDistrictPolicy, terrain?: ExpeditionGraph): AutomaticSupplyPlan {
  if (!validAutomaticSupplyPolicy(policy) || policy.grade !== definition.grade_id) throw new Error('Invalid frozen automatic supply policy or grade');
  const navigation = new AutomaticSupplyNavigation(grid, originDistance, policy, terrain), coverageDistance = navigation.emptyDistances();
  const quotas: Quota[] = (['safe', 'contested', 'deep'] as const).flatMap(tier => (['kindling', 'contaminant'] as const).map(kind => ({
    tier, kind, remaining: kind === 'kindling' && tier === 'safe' ? Math.max(policy.earlyFuelNodes, definition.kindling_safe_count) : definition[`${kind}_${tier}_count`],
  })));
  const minimumNodes = quotas.reduce((sum, quota) => sum + quota.remaining, 0);
  const budget = automaticSupplyBudget(navigation.space, minimumNodes, policy);
  const selected: AutomaticSupplySelection[] = [];
  const admissible = candidates.filter(candidate => candidate.tiers.length > 0 && candidate.interactionCells.length > 0);
  const buckets=new Map<string,AutomaticSupplyCandidate[]>();
  const bucketKey=(x:number,y:number)=>`${Math.floor(x/nodeSpacingPx)}:${Math.floor(y/nodeSpacingPx)}`;
  // A seat can belong to several tiers. Count it once per eligible tier,
  // then remove it once when the first overlapping footprint is placed.
  const available = { safe: 0, contested: 0, deep: 0 };
  function updateSupplyCounts(candidate: AutomaticSupplyCandidate, delta: number) {
    if (candidate.tiers.includes('safe')) available.safe += delta;
    if (candidate.tiers.includes('contested')) available.contested += delta;
    if (candidate.tiers.includes('deep')) available.deep += delta;
  }
  let largestBucket = 0;
  for (const candidate of admissible) {
    updateSupplyCounts(candidate, 1);
    const key = bucketKey(candidate.position.x, candidate.position.y);
    const bucket = buckets.get(key) ?? [];
    bucket.push(candidate);
    buckets.set(key, bucket);
    largestBucket = Math.max(largestBucket, bucket.length);
  }
  const kindlingShare = quotas.filter(quota => quota.kind === 'kindling').reduce((sum, quota) => sum + quota.remaining, 0) / minimumNodes;
  const legalTierCounts = { ...available };
  let legalCoverage: AutomaticSupplyCoverage | undefined;
  const passes = (coverage: AutomaticSupplyCoverage): boolean => coverage.maxPx <= policy.maxCoveragePx && coverage.p95Px <= policy.p95CoveragePx;
  const fail = (reason: string, coverage = navigation.coverage(coverageDistance)): never => {
    throw Object.assign(new Error(`Automatic supply rejected: ${reason}`), { diagnostics: { automaticSupply: {
      stage: 'supply-placement', reason, ...navigation.space, budget, actualCount: selected.length, minimumNodes,
      legalCandidateCount: admissible.length, legalTierCounts, legalCoverage, quotas: quotas.map(quota => ({ ...quota })), coverage, work: { ...navigation.work },
    } } });
  };
  if (budget > policy.maxNodes) fail('node-budget');
  if (!admissible.length) fail(policy.earlyFuelNodes ? 'early-fuel-infeasible' : 'legal-coverage-infeasible');
  // Even unlimited nodes cannot improve on all legal interaction seats. Detect
  // a risk-tier coverage hole once before spending the finite placement budget.
  // Dense cell identifiers let us retain first-seen source order without
  // repeatedly hashing each overlapping interaction disc.
  const legalSources: number[] = [], seen = new Uint8Array(originDistance.length);
  // Bound all actual interaction seats, including clipped or irregular
  // search discs. Do not assume their shape or a particular loot radius.
  const cols = grid.cols;
  let maxOffset = 0;
  for (const candidate of admissible) {
    const x = candidate.cell % cols, y = Math.floor(candidate.cell / cols);
    for (const cell of candidate.interactionCells) {
      maxOffset = Math.max(maxOffset, Math.abs(cell % cols - x), Math.abs(Math.floor(cell / cols) - y));
      if (seen[cell]) continue;
      seen[cell] = 1;
      legalSources.push(cell);
    }
  }
  legalCoverage = navigation.coverage(navigation.distancesFrom(legalSources));
  if(quotas.some(quota=>quota.remaining>0&&!legalTierCounts[quota.tier]))fail('risk-tier-infeasible',legalCoverage);
  if (!passes(legalCoverage)) fail('legal-tier-coverage-infeasible', legalCoverage);
  let spaced = admissible;
  for (let slot = 0; slot < policy.maxNodes; slot++) {
    const earlyFuel = slot < policy.earlyFuelNodes;
    const coverage = slot >= budget && quotas.every(quota => quota.remaining === 0)
      ? navigation.coverage(coverageDistance) : undefined;
    if (coverage && passes(coverage)) break;
    // Allocate scarce risk tiers before coverage-driven fillers can occupy
    // their only spaced locations. Counts and tier eligibility never change.
    // Placement only removes seats. Prior slots have already excluded theirs.
    const previous = selected[slot - 1]?.seat.position;
    if (previous) spaced = spaced.filter(candidate => {
      const dx = previous.x - candidate.position.x, dy = previous.y - candidate.position.y;
      if (Math.abs(dx) >= nodeSpacingPx || Math.abs(dy) >= nodeSpacingPx || Math.hypot(dx, dy) >= nodeSpacingPx) return true;
      updateSupplyCounts(candidate, -1);
      return false;
    });
    const tierRemaining=new Map((['safe','contested','deep'] as const).map(tier=>[tier,quotas.filter(quota=>quota.tier===tier).reduce((sum,quota)=>sum+quota.remaining,0)]));
    const required = quotas.filter(quota => quota.remaining > 0);
    required.sort((a,b)=>available[a.tier]/a.remaining-available[b.tier]/b.remaining);
    // A footprint reaches at most the surrounding 3 × 3 buckets. If every
    // tier has that many spare seats even in the worst case, no candidate
    // can exhaust its quota. Scarce layouts still count exact exclusions.
    const scarce = required.some(({ tier }) =>
      available[tier] - tierRemaining.get(tier)! < 9 * largestBucket);
    const spacedCells = scarce ? new Set(spaced.map(candidate => candidate.cell)) : undefined;
    // Spend existing contested quotas on the outward/return trip. Eligibility,
    // interaction, scarcity, deep prizes and the final coverage check still apply.
    const encounters = definition.hunt?.encounters;
    const offset = slot - policy.earlyFuelNodes;
    const percent = offset === 0 ? districts?.cachePercent ?? encounters?.cachePercent
      : offset === 1 && encounters?.returnPercent ? districts?.returnPercent ?? encounters.returnPercent : 0;
    const meeting = percent && road ? roadMark(road, percent) : undefined;
    // Short exits still need room for the player to break contact. Prefer a
    // loop into a chamber, leaving the short way home available at all times.
    const fromCache = meeting && offset === 1
      ? navigation.distancesFrom(selected[slot-1]!.seat.interactionCells) : undefined;
    const priority = earlyFuel ? required.find(quota=>quota.kind==='kindling'&&quota.tier==='safe')
      : meeting ? required.find(q => q.kind === (offset ? 'contaminant' : 'kindling') && q.tier === 'contested') : required[0];
    // Keep the first fuel within the existing safe corridor. Different
    // approaches open on different sides of the player and at different depths.
    const entry = districts && earlyFuel && road?.[0] ? {
      x: road[0].x + 72 + (mix32(seed, 'fuel-x:' + slot) % 80),
      y: road[0].y + (mix32(seed, 'fuel-y:' + slot) % 145) - 72,
    } : undefined;
    const target = !earlyFuel && meeting === undefined && selected.length
      ? coverage?.worstCell ?? navigation.farthest(coverageDistance) : undefined;
    const targetDistance = target === undefined ? undefined : navigation.distancesFrom([target]);
    const tx = (target ?? 0) % cols, ty = Math.floor((target ?? 0) / cols);
    let best: AutomaticSupplyCandidate | undefined, bestQuota: Quota | undefined, bestScore = Infinity;
    // A district prize can favour an actual ledge or a formation within
    // the source policy's 0–16 point limit. Resist scoring every cell
    // against the meshes. Keep legacy ties, coverage and early fuel intact.
    const useSource = districts && (priority?.tier === 'contested' || priority?.tier === 'deep');
    const tieWindow = useSource ? 16.000001 : .000201;
    let shortest = Infinity;
    const contenders: { candidate: AutomaticSupplyCandidate; quota: Quota | undefined; route: number }[] = [];
    for (const candidate of spaced) {
      const quota = priority && candidate.tiers.includes(priority.tier) ? priority : undefined;
      if (required.length && !quota) continue;
      let route = candidate.approachDistance;
      if (meeting && encounters) {
        // True extra travel is measured through a legal interaction seat, not
        // distance to a straight line which can cross a hollow or a wall.
        const short = fromCache ? encounters.relicGap - fromCache[candidate.cell]!
          : encounters.cacheDepth - candidate.approachDistance;
        route = Math.max(0, short) * 3.5 + Math.hypot(candidate.position.x - meeting.x, candidate.position.y - meeting.y)
          + (hasLineOfSight(grid, candidate.position, meeting, 160) ? 0 : 120) + candidate.distance * .28 +
          Math.max(0, 80 - candidate.pollutionDistance) * 3 +
          (bodyHasSupport(grid, candidate.position, 40, 40) ? 0 : 96);
      }
      const deep = districts && road && quota?.tier === 'deep';
      const travelBonus = deep ? Math.min(candidate.distance, 720) * .35 : 0;
      if (targetDistance) {
        // Every route to a seat needs at least max(dx,dy) steps. On the
        // native grid each axial step costs 8 and a diagonal costs >11.
        // Even a completely open grid cannot beat this integer lower
        // bound. Keep all ties and the entire district scoring allowance.
        if (grid.tileSize === 8) {
          const dx = Math.max(0, Math.abs(candidate.cell % cols - tx) - maxOffset);
          const dy = Math.max(0, Math.abs(Math.floor(candidate.cell / cols) - ty) - maxOffset);
          const lower = 8 * Math.max(dx, dy) + 3 * Math.min(dx, dy);
          if (lower - travelBonus > shortest + tieWindow) continue;
        }
        route = Infinity;
        for (const cell of candidate.interactionCells) {
          if (targetDistance[cell]! < route) route = targetDistance[cell]!;
          if (route === 0) break;
        }
      }
      if (entry) route = Math.hypot(candidate.position.x - entry.x, candidate.position.y - entry.y);
      if (deep) {
        // Seek a side branch with measurable separation from the quick exit.
        // Additional mileage still competes with coverage and tier scarcity.
        const lateral = distanceFromRoad(candidate.position, road);
        route += Math.max(0, districts.detourPx - lateral) * 4 - travelBonus;
      }
      if (route > shortest + tieWindow) continue;
      // One near-spawn choice must not consume every remaining safe seat.
      // Local buckets count the candidates this footprint would exclude; no
      // map-wide pair search or relaxed spacing is needed.
      if (spacedCells) {
        const blocked = { safe: 0, contested: 0, deep: 0 };
        const bx = Math.floor(candidate.position.x / nodeSpacingPx), by = Math.floor(candidate.position.y / nodeSpacingPx);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          for (const other of buckets.get(`${bx+dx}:${by+dy}`) ?? []) {
            if (spacedCells.has(other.cell) &&
                Math.hypot(other.position.x - candidate.position.x, other.position.y - candidate.position.y) < nodeSpacingPx)
              for (const tier of other.tiers) blocked[tier]++;
          }
        }
        if ((['safe','contested','deep'] as const).some(tier =>
          available[tier] - blocked[tier] < tierRemaining.get(tier)! - Number(quota?.tier === tier))) continue;
      }
      if (route + tieWindow < shortest) contenders.length = 0;
      if (route < shortest) shortest = route;
      contenders.push({ candidate, quota, route });
    }
    for (const { candidate, quota, route } of contenders) {
      if (route > shortest + tieWindow) continue;
      const source = candidate.environmentScore;
      const environmentScore = typeof source === 'number' ? source : source(candidate.position);
      const bonus = useSource ? Math.min(16, Math.max(0, environmentScore))
        : Math.min(100, Math.max(-100, environmentScore)) * .000001;
      const score = route - bonus
        + mix32(seed, `automatic-supply-${slot}-${candidate.cell}`) / 0x100000000 * .0000001;
      if (score < bestScore || score === bestScore && candidate.cell < (best?.cell ?? Infinity)) { best = candidate; bestQuota = quota; bestScore = score; }
    }
    if (!best) return fail(earlyFuel ? 'early-fuel-infeasible' : required.length ? 'risk-tier-spacing-infeasible' : 'legal-coverage-infeasible', coverage);
    if (bestQuota) bestQuota.remaining--;
    const kind = bestQuota?.kind ?? (selected.filter(item => item.kind === 'kindling').length < (slot + 1) * kindlingShare ? 'kindling' : 'contaminant');
    const tier = bestQuota?.tier ?? best.tiers[0]!;
    selected.push({ seat: best, tier, kind, necessaryFuel: earlyFuel });
    navigation.addSources(coverageDistance, best.interactionCells);
  }
  const plannedCoverage = navigation.coverage(coverageDistance);
  if (selected.length < budget || quotas.some(quota => quota.remaining) || !passes(plannedCoverage)) fail('coverage-node-limit', plannedCoverage);
  return { selected, verify: (nodes, contaminants, admittedSeats) => {
    const actual = [...nodes, ...contaminants];
    if (actual.length !== selected.length) fail('final-node-count-mismatch');
    if (admittedSeats.length !== actual.length || new Set(admittedSeats.map(row => row.nodeId)).size !== actual.length) fail('final-admitted-seat-count-mismatch');
    const finalCells: number[] = [];
    const remaining = new Set(selected);
    for (const node of actual) {
      const item = [...remaining].find(candidate => candidate.seat.position.x === node.position.x && candidate.seat.position.y === node.position.y);
      if (!item) return fail('final-node-position-mismatch');
      const admitted = admittedSeats.find(row => row.nodeId === node.id && row.position.x === node.position.x && row.position.y === node.position.y);
      if (!admitted || !admitted.cells.length) return fail('final-node-missing-operation-seat');
      if (admitted.cells.some(cell => !item.seat.interactionCells.includes(cell) || !Number.isFinite(originDistance[cell]))) fail('final-operation-seat-invalid');
      remaining.delete(item); finalCells.push(...admitted.cells);
    }
    const safeFuelCount = nodes.filter(node => node.tier === 'safe' && node.allowWeapon === false).length;
    if (safeFuelCount < policy.earlyFuelNodes) fail('final-early-fuel-mismatch');
    const finalCoverage = navigation.coverage(navigation.distancesFrom(finalCells));
    if (!passes(finalCoverage)) fail('final-coverage-mismatch', finalCoverage);
    return { algorithm: policy.algorithm, sourceHash: policy.sourceHash, ...navigation.space, budget, minimumNodes,
      actualCount: actual.length, legalCoverage, safeFuelCount, requiredSafeFuel: policy.earlyFuelNodes, coverage: finalCoverage,
      planningCoverage: plannedCoverage, admittedSeatCounts: admittedSeats.map(row => ({ nodeId: row.nodeId, count: row.cells.length })),
      coverageBasis: 'shortest-20px-body-route-to-dry-48px-operation-seats-with-nonsafe-patrol-window', work: { ...navigation.work } };
  } };
}
