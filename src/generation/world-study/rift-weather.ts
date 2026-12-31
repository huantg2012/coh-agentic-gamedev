import { RIFT_WEATHER } from '../../generated/rift-weather';
import { sampleClimate, type RiftClimate } from './rift-climate';
import type { PollutionGrade } from './pollution-grade';
import { deckRise, groundHeight, lintelThickness, type RiftSurface } from './rift-surface';

/** The first five fields are also the complete, constant weather in old workshop files.
 * A front is frozen at departure. Its clock is elapsed expedition time, including
 * after recovery. Nothing uses wall time or consumes the layout's random stream. */
export interface RiftWeather {
  sky: 'clear' | 'rain' | 'snow' | 'ash';
  light: number;
  fog: number;
  intensity: number;
  wind: number;
  cycle?: {
    period: number; // seconds
    phase: number; // starting percent of cycle, 0 = lull, 50 = peak
    swing: number; // absolute precipitation points on either side of intensity
    mask: number; // maximum percentage reduction of moving footstep range
  };
}

let climates: readonly RiftClimate[] = RIFT_WEATHER;

/** A development table update affects only new requests. Neither a live
 * expedition nor the editable draft may be reset by hot replacement. */
export function currentClimate(world: string, grade: PollutionGrade) {
  const row = climates.find((v) => v.worldId === world && v.grade === grade);
  if (!row) throw Error('没有对应的裂隙天气配置。');
  return row;
}
/** Make a confirmed editor write available to a same-tab generation even
 * before hot replacement arrives. Never supersede a newer module update. */
export function acceptClimateWrite(previous: RiftClimate, confirmed: RiftClimate) {
  if (import.meta.env?.DEV && previous.worldId === confirmed.worldId && previous.grade === confirmed.grade)
    climates = climates.map((row) => (row === previous ? confirmed : row));
}

export function createWeather(world: string, grade: PollutionGrade, seed: number): RiftWeather {
  return sampleClimate(currentClimate(world, grade), seed);
}

if (import.meta.hot) {
  import.meta.hot.accept('../../generated/rift-weather', (next) => {
    if (next?.RIFT_WEATHER) climates = next.RIFT_WEATHER;
  });
}

const within = (v: number, a: number, b: number) => Number.isFinite(v) && v >= a && v <= b;
export function validWeather(w: RiftWeather | undefined, dynamic: boolean): w is RiftWeather {
  if (
    !w ||
    typeof w !== 'object' ||
    Array.isArray(w) ||
    !['clear', 'rain', 'snow', 'ash'].includes(w.sky) ||
    !within(w.light, 0, 100) ||
    !within(w.fog, 0, 100) ||
    !within(w.intensity, 0, 100) ||
    !within(w.wind, -100, 100)
  )
    return false;
  const c = w.cycle;
  if (Object.keys(w).length !== (dynamic ? 6 : 5)) return false;
  if (!dynamic) return !('cycle' in w);
  return (
    !!c &&
    typeof c === 'object' &&
    !Array.isArray(c) &&
    Object.keys(c).length === 4 &&
    within(c.period, 12, 120) &&
    within(c.phase, 0, 99) &&
    within(c.swing, 0, 50) &&
    within(c.mask, 0, 25)
  );
}

const amount = (value: number) => Math.max(0, Math.min(100, value));
export function weatherAt(w: RiftWeather, elapsedMs: number) {
  const t = Math.max(0, elapsedMs) * 0.001;
  const c = w.sky === 'clear' ? undefined : w.cycle;
  const angle = c ? 2 * Math.PI * (t / c.period + c.phase / 100) : 0;
  const wave = c ? -Math.cos(angle) : 0;
  const intensity = w.sky === 'clear' ? 0 : amount(w.intensity + wave * (c?.swing ?? 0));
  const change = c ? intensity - w.intensity : 0;
  const gust = (c?.swing ?? 0) / 100;
  // Integrate the varying velocity. Multiplying instantaneous wind by elapsed
  // time would reverse the storm and fling drops sideways on a long trip.
  const drift = w.wind * (t - ((gust * (c?.period ?? 0)) / (2 * Math.PI)) * Math.sin(angle));
  return {
    sky: w.sky,
    intensity,
    wind: w.wind * (1 + gust * wave),
    drift,
    fog: amount(w.fog + change * 0.15),
    light: amount(w.light - change * 0.18),
    footstep: 1 - (intensity * (c?.mask ?? 0)) / 10000,
  };
}

/** Walls, terrain, the roof and the deck stop precipitation. Void is open air. */
export function weatherFloor(s: RiftSurface, x: number, y: number) {
  const col = Math.floor(x / s.unit),
    row = Math.floor(y / s.unit);
  if (col < 0 || row < 0 || col >= s.cols || row >= s.rows) return -Infinity;
  const i = row * s.cols + col;
  const overhead = s.ceiling[i]!;
  let top = Math.max(
    Number.isFinite(s.cover[i]) ? s.cover[i]! : 0,
    overhead ? overhead + lintelThickness : 0,
  );
  for (const d of s.decks) top = Math.max(top, deckRise(d, x, y));
  return groundHeight(s, x, y) + top;
}

export function weatherShelter(s: RiftSurface, x: number, y: number, layer: number) {
  if (layer !== 0) return;
  const col = Math.floor(x / s.unit),
    row = Math.floor(y / s.unit);
  if (col < 0 || row < 0 || col >= s.cols || row >= s.rows) return;
  if (s.ceiling[row * s.cols + col]) return 'roof';
  if (s.decks.some((d) => deckRise(d, x, y) > 0)) return 'bridge';
}

export function footstepScale(
  s: RiftSurface | undefined,
  x: number,
  y: number,
  layer: number,
  elapsedMs: number,
) {
  if (!s?.weather?.cycle || weatherShelter(s, x, y, layer)) return 1;
  return weatherAt(s.weather, elapsedMs).footstep;
}
