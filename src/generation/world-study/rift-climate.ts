import { SeededRandom } from '../../utils/random';
import type { PollutionGrade } from './pollution-grade';
import type { RiftWeather } from './rift-weather';

type Range = readonly [number, number];

/** The authoring table holds chances and ranges. Only sampled values enter
 * the immutable recipe, so old journeys never need today's table. */
export interface RiftClimate {
  readonly worldId: string;
  readonly name: string;
  readonly sky: RiftWeather['sky'];
  readonly low: number;
  readonly medium: number;
  readonly severe: number;
  readonly light: Range;
  readonly fog: Range;
  readonly intensity: Range;
  readonly wind: Range;
  readonly period: Range;
  readonly swing: Range;
  readonly mask: number;
}

/** Optional reproducible pin for authoring links. Normal departures never
 * get a URL parameter in production, even when the map seed is known. */
export function linkedWeatherSeed(params: URLSearchParams | null): number | undefined {
  const value = params?.get('weatherSeed');
  return value && /^\d+$/.test(value) && +value <= 0xffffffff ? +value : undefined;
}

export function sampleClimate(
  options: readonly RiftClimate[],
  grade: PollutionGrade,
  weatherSeed: number,
): RiftWeather {
  const rng = new SeededRandom(weatherSeed);
  let pick = rng.nextInt(1, 100);
  const front = options.find((row) => (pick -= row[grade]) <= 0);
  if (!front) throw Error('没有可选的裂隙天气。');
  const wind = rng.nextInt(...front.wind);
  return {
    sky: front.sky,
    light: rng.nextInt(...front.light),
    fog: rng.nextInt(...front.fog),
    intensity: rng.nextInt(...front.intensity),
    wind: wind && rng.next() < 0.5 ? -wind : wind,
    cycle: {
      period: rng.nextInt(...front.period),
      phase: rng.nextInt(0, 99),
      swing: rng.nextInt(...front.swing),
      mask: front.mask,
    },
  };
}
