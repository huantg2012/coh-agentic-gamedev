import { GAME_CONSTANTS } from '@/config/constants';
import { createEnemyTypeConfig } from '@/entities/enemy-factory';
import {
  advancePatrolTrack,
  createPatrolTrack,
  patrolStepMs,
} from '@/generation/world-study/r100-patrol-windows';
import { surfaceLayerStep, surfaceRay } from '@/generation/world-study/rift-surface';
import { footstepScale, weatherShelter } from '@/generation/world-study/rift-weather';
import { discernible } from '@/systems/crystal/field-focus';
import {
  createLightEaterSample,
  sampleLightEater,
  resolveLightEaterExtent,
} from '@/systems/vision-light-eater';
import { patrolRecognitionScale } from '@/systems/rift-sight';
import { shortestArc } from '@/utils/math';
import type { EnemySpawnData } from '@/types/map-types';
import type { Vector2 } from '@/types/game-types';
import { directExit, type DirectExit } from './direct-exit';
import { draftPatrols } from './draft-patrols';
import { facilities } from './facilities';
import { facilityRoutes, type FacilityRoute } from './facility-route';
import { distance, type Field } from './model';
import { referenceLight, type TracePoint } from './survey';
import type { Inspection } from './terrain';

export type RouteKind = 'main' | 'detour' | 'exit';
export type Travel = 'ground' | FacilityRoute['way'];
export const wayName = { ground: '原路线', over: '上桥', under: '桥下', through: '穿屋', alternate: '另一条通道' };
export const routeName = { main: '补给短线', detour: '深入支路', exit: '直达撤离' };
export interface Reading extends TracePoint {
  elapsed: number;
  /** Shared full tick or an independent pose at this journey's end. */
  xyAngle: Float32Array;
  walked: number;
  /** Actual bends crossed since the previous sample, for the drawn guide.
   * The patrol clock and exposure totals stay at their original cadence. */
  bends?: (TracePoint & { walked: number })[];
  stop?: string;
  waiting?: boolean;
  sees: number;
  exposed: number;
  // Set bits 1 and 2 for a patrol the keeper can spot and a patrol
  // whose own view covers the keeper, respectively.
  flags: Uint8Array;
  // A separate channel. Sound may reach a guard behind visible cover.
  audible: Int8Array; // 1 within hearing, -1 outside only because of the weather
  heard: number;
  masked: number;
  stepRange: number;
  shelter: ReturnType<typeof weatherShelter>;
}
export interface Journey {
  passage?: FacilityRoute['passage'];
  samples: Reading[];
  duration: number;
  exposedMs: number;
  clearMs: number;
  heardMs: number;
  maskedMs: number;
  seen: number;
  observers: number;
}
interface PatrolFrame {
  xyAngle: Float32Array;
}
export interface Rehearsal {
  direct?: DirectExit;
  guards: { name: string; id: string; watch?: EnemySpawnData['watch'] }[];
  frames: PatrolFrame[];
  baseline: Journey;
  options: { way: Travel; journey: Journey }[];
}

const cache = new WeakMap<Inspection, Map<string, Rehearsal>>();
const bySurface = new WeakMap<Inspection, ReturnType<typeof patrols>>();

/** A route ends between two patrol samples. Interpolate the last short
 * interval, including turns crossing the -π/π boundary. Never change the
 * full samples cached for longer routes on the same field. */
export function partialPatrol(a: Float32Array, b: Float32Array, fraction: number) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i += 3) {
    out[i] = a[i]! + (b[i]! - a[i]!) * fraction;
    out[i + 1] = a[i + 1]! + (b[i + 1]! - a[i + 1]!) * fraction;
    out[i + 2] = shortestArc(a[i + 2]! + shortestArc(b[i + 2]! - a[i + 2]!) * fraction);
  }
  return out;
}

function patrols(f: Field) {
  const guards = draftPatrols(f);
  const tracks = guards.map(createPatrolTrack);
  const senses = guards.map((g) => createEnemyTypeConfig(g.type, g.form, g.patrolRules));
  const labels = guards.map((g, i) => ({
    id: g.id,
    watch: g.watch,
    name: f.pins.find((p) => p.id === g.id)!.name + ' ' + (i + 1),
  }));
  const frames: PatrolFrame[] = [];
  function frame(i: number) {
    while (frames.length <= i) {
      const xyAngle = new Float32Array(tracks.length * 3);
      for (const [j, t] of tracks.entries()) {
        xyAngle[3 * j] = t.position.x;
        xyAngle[3 * j + 1] = t.position.y;
        xyAngle[3 * j + 2] = t.facing;
        advancePatrolTrack(t, true);
      }
      frames.push({ xyAngle });
    }
    return frames[i]!;
  }
  return { senses, labels, frames, frame };
}

/** Move at the nominal walking speed and stop once at each intended
 * resource, in itinerary order. Preserve sub-tick movement across corners.
 * This is an unalerted sight-line study, not a second combat simulation. */
export function rehearse(
  f: Field,
  c: Inspection,
  route: RouteKind,
  facilityId: string,
): Rehearsal | undefined {
  if (!c.surface || c.invalid.size || c.issues.length || c.floating) return;
  const surface = c.surface;
  const bucket = cache.get(c) ?? new Map<string, Rehearsal>();
  cache.set(c, bucket);
  const key = route === 'exit' ? route : route + '/' + facilityId;
  const found = bucket.get(key);
  if (found) return found;
  if (route === 'exit') {
    const direct = directExit(f, c);
    if (!direct) return;
    const { patrol, assess } = study(f, c, surface, []);
    const frames = direct.frames;
    // Use the probe's continuous patrol positions for this route only.
    // Switching back to the supply routes must restore their discrete tracks.
    const baseline = assess(frames[frames.length - 1]!.elapsed, (i) => {
      const { x, y, walked, xyAngle, waiting } = frames[i]!;
      return { x, y, layer: 0, walked, xyAngle, waiting };
    });
    if (!baseline) return;
    const book: Rehearsal = {
      guards: patrol.labels,
      frames,
      direct,
      baseline,
      options: [{ way: 'ground', journey: baseline }],
    };
    bucket.set(key, book);
    return book;
  }
  if (!c.districts?.[route]) return;
  const links = c.districts.links.filter((l) => l.route === route);
  const stops = links.slice(0, -1).map((l) => c.districts!.places.find((p) => p.id === l.to)!);
  const { patrol, predict } = study(f, c, surface, stops);
  // An empty facility selects the unmodified itinerary. Share that journey
  // across facilities only within this inspection and this route.
  const groundKey = route + '/';
  let ground = bucket.get(groundKey);
  if (!ground) {
    const baseline = predict(links.flatMap((l) => l.points.map((q) => ({ x: q.x, y: q.y, layer: 0 }))));
    if (!baseline) return;
    ground = {
      guards: patrol.labels,
      frames: patrol.frames,
      baseline,
      options: [{ way: 'ground', journey: baseline }],
    };
    bucket.set(groundKey, ground);
  }
  const pick = facilityId && facilities(f).find((p) => p.id === facilityId);
  if (!pick) return ground;
  const options = ground.options.slice();
  for (const alternative of facilityRoutes(f, c, pick)) {
    if (alternative.route !== route) continue;
    const journey = predict(alternative.points, alternative.passage);
    if (journey) options.push({ way: alternative.way, journey });
  }
  const value = { ...ground, options };
  bucket.set(key, value);
  return value;
}

// Only retain one set of approach samples per draft. Changing station or
// editing the field replaces it. The guide ends at the measured seat, before
// any waiting or interaction. No normal itinerary stop is inserted here.
const approaches = new WeakMap<Inspection, { points: readonly Vector2[]; book: Rehearsal }>();
export function rehearseApproach(f: Field, c: Inspection, points: readonly Vector2[]): Rehearsal | undefined {
  if (!c.surface || c.invalid.size || c.issues.length || c.floating) return;
  const cached = approaches.get(c);
  if (cached?.points === points) return cached.book;
  const { patrol, predict } = study(f, c, c.surface, []);
  const baseline = predict(points.map(({ x, y }) => ({ x, y, layer: 0 })));
  if (!baseline) return;
  const book: Rehearsal = {
    guards: patrol.labels,
    frames: patrol.frames,
    baseline,
    options: [{ way: 'ground', journey: baseline }],
  };
  approaches.set(c, { points, book });
  return book;
}

/** Travel previews use the same unalerted, zero-assimilation recognition
 * as the field. Keep historical revision-15 reports on their original basis.
 * Layout admission always tests the more conservative full patrol radius. */
export function routeRecognition(f: Field) {
  return f.record.revision === 15 ? 1 : patrolRecognitionScale(f.sightScale, 1);
}

function study(
  f: Field,
  c: Inspection,
  surface: NonNullable<Inspection['surface']>,
  stops: readonly (Vector2 & { name: string })[],
) {
  const patrol = bySurface.get(c) ?? patrols(f);
  bySurface.set(c, patrol);
  const recognition = routeRecognition(f);
  const speed = GAME_CONSTANTS.PLAYER.SPEED / 1000;
  const dwell = GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS;
  const lightSample = createLightEaterSample();
  function predict(points: TracePoint[], passage?: FacilityRoute['passage']): Journey | undefined {
    const segments: {
      from: TracePoint;
      to: TracePoint;
      at: number;
      end: number;
      walked: number;
      stop?: string;
    }[] = [];
    let length = 0,
      duration = 0,
      stopIndex = 0;
    for (let j = 1; j < points.length; j++) {
      const from = points[j - 1]!,
        to = points[j]!,
        step = distance(from, to);
      if (!step) continue;
      if (surfaceLayerStep(surface, from, to, from.layer) !== to.layer) return;
      const end = duration + step / speed;
      segments.push({ from, to, at: duration, end, walked: length });
      length += step;
      duration = end;
      const stop = stops[stopIndex];
      if (stop && !to.layer && distance(to, stop) < 0.01) {
        segments.push({ from: to, to, at: duration, end: duration + dwell, walked: length, stop: stop.name });
        duration += dwell;
        stopIndex++;
      }
    }
    if (!duration || stopIndex !== stops.length) return;
    let index = 0;
    const journey = assess(duration, (i, elapsed) => {
      let bends: Reading['bends'];
      while (index + 1 < segments.length && segments[index]!.end <= elapsed) {
        const prior = segments[index++]!;
        if (!passage || prior.stop || prior.end === elapsed) continue;
        const after = segments[index]!;
        const a = prior.from,
          b = prior.to,
          c = after.to;
        const u = b.x - a.x,
          v = b.y - a.y,
          dx = c.x - b.x,
          dy = c.y - b.y;
        // Preserve turns and reversals. A chord between 100 ms samples
        // can otherwise cut through a bulkhead even on a swept route.
        if (Math.abs(u * dy - v * dx) > 1e-5 || u * dx + v * dy < 0)
          (bends ??= []).push({ ...b, walked: after.walked });
      }
      const { from, to, at, end, walked, stop } = segments[index]!;
      const u = (elapsed - at) / (end - at);
      const x = from.x + u * (to.x - from.x),
        y = from.y + u * (to.y - from.y);
      const layer =
        from.layer === to.layer || u === 0
          ? from.layer
          : surfaceLayerStep(surface, from, { x, y }, from.layer);
      if (layer < 0) return;
      const poses = patrol.frame(i).xyAngle;
      const xyAngle =
        i * patrolStepMs > elapsed && f.record.revision >= 16
          ? partialPatrol(
              patrol.frame(i - 1).xyAngle,
              poses,
              (elapsed - (i - 1) * patrolStepMs) / patrolStepMs,
            )
          : poses;
      return { x, y, layer, xyAngle, walked: walked + (stop ? 0 : (elapsed - at) * speed), stop, bends };
    });
    if (journey && passage) journey.passage = passage;
    return journey;
  }
  type Pose = Pick<Reading, 'x' | 'y' | 'layer' | 'xyAngle' | 'walked' | 'stop' | 'waiting' | 'bends'>;
  function assess(
    duration: number,
    poseAt: (i: number, elapsed: number) => Pose | undefined,
  ): Journey | undefined {
    let exposedMs = 0,
      clearMs = 0,
      heardMs = 0,
      maskedMs = 0;
    const seen = new Set<number>(),
      observers = new Set<number>();
    const samples: Reading[] = [];
    // Left-end samples, with a partial final interval. Never count overlapping
    // patrols twice when measuring time under observation.
    for (let i = 0; i <= Math.ceil(duration / patrolStepMs); i++) {
      const elapsed = Math.min(i * patrolStepMs, duration),
        dt = Math.min(patrolStepMs, duration - elapsed);
      const pose = poseAt(i, elapsed);
      if (!pose) return;
      const { x, y, layer, xyAngle } = pose;
      const row: Reading = {
        ...pose,
        elapsed,
        sees: 0,
        exposed: 0,
        flags: new Uint8Array(patrol.labels.length),
        audible: new Int8Array(patrol.labels.length),
        heard: 0,
        masked: 0,
        stepRange: footstepScale(surface, x, y, layer, elapsed),
        shelter: weatherShelter(surface, x, y, layer),
      };
      const light = referenceLight(row, f.sightScale);
      light.elapsedMs = elapsed;
      const radius = resolveLightEaterExtent(light);
      for (let j = 0; j < patrol.labels.length; j++) {
        const sx = xyAngle[j * 3]!,
          sy = xyAngle[j * 3 + 1]!,
          angle = xyAngle[j * 3 + 2]!;
        const dx = x - sx,
          dy = y - sy;
        const { sight, hearing, profile } = patrol.senses[j]!;
        // Unalerted on their beat, with no carried effects or chase.
        // Stopping to search emits no moving footsteps.
        const dry = !row.waiting && !row.stop && dt > 0 ? profile.hearingRange * recognition : 0;
        const core = sight.rangeCore * recognition,
          peripheral = sight.rangePeripheral * recognition;
        const range = Math.max(radius, core, peripheral, dry);
        if (Math.abs(dx) > range || Math.abs(dy) > range) continue;
        const r = Math.hypot(dx, dy);
        if (r > range) continue;
        if (dry > 0 && r <= dry) {
          const reach = dry * (surfaceRay(surface, { x: sx, y: sy }, row, 0, layer) ? 1 : hearing.wallFactor);
          if (r <= reach * row.stepRange) {
            row.audible[j] = 1;
            row.heard++;
          } else if (r <= reach) {
            row.audible[j] = -1;
            row.masked++;
          }
        }
        if (!surfaceRay(surface, row, { x: sx, y: sy }, layer, 0)) continue;
        if (r <= radius && discernible(sampleLightEater(lightSample, sx, sy, light).transmission)) {
          row.sees++;
          seen.add(j);
          row.flags[j] = 1;
        }
        const off = Math.abs(shortestArc(Math.atan2(dy, dx) - angle));
        if (
          r <= GAME_CONSTANTS.AI.ARRIVE_EPSILON ||
          (r <= core && off <= sight.halfAngleCore) ||
          (r <= peripheral && off <= sight.halfAnglePeripheral)
        ) {
          row.exposed++;
          observers.add(j);
          row.flags[j] = row.flags[j]! | 2;
        }
      }
      // Count time, not listeners. If one guard still hears the step,
      // the weather has not covered this interval.
      if (row.heard) heardMs += dt;
      else if (row.masked) maskedMs += dt;
      if (row.exposed) exposedMs += dt;
      else if (row.sees) clearMs += dt;
      samples.push(row);
    }
    return {
      samples,
      duration,
      exposedMs,
      clearMs,
      heardMs,
      maskedMs,
      seen: seen.size,
      observers: observers.size,
    };
  }
  return { predict, patrol, assess };
}
