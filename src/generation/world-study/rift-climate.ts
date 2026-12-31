import type { PollutionGrade } from './pollution-grade';
import type { RiftWeather } from './rift-weather';

/** A designer edits one sample. Converting back to the table removes this
 * seed's phase and wind polarity so other journeys keep their variation. */
export interface RiftClimate {
  worldId: string;
  grade: PollutionGrade;
  sky: RiftWeather['sky'];
  light: number;
  fog: number;
  intensity: number;
  wind: number;
  period: number;
  swing: number;
  mask: number;
  offset: number;
}

export const columns = [
  'worldId',
  'grade',
  'sky',
  'light',
  'fog',
  'intensity',
  'wind',
  'period',
  'swing',
  'mask',
  'offset',
] as const;
export function climateError(row: RiftClimate) {
  if (
    !row ||
    typeof row !== 'object' ||
    Object.keys(row).length !== columns.length ||
    !columns.every((key) => Object.prototype.hasOwnProperty.call(row, key))
  )
    return '天气行的字段有误。';
  if (
    !['crystal-fibre', 'cinder-ridge', 'ruptured-film'].includes(row.worldId) ||
    !['low', 'medium', 'severe'].includes(row.grade) ||
    !['clear', 'snow', 'rain', 'ash'].includes(row.sky)
  )
    return '请选择开放世界、污染档和天气。';
  const within = (n: number, min = 0, max = 100) => Number.isInteger(n) && n >= min && n <= max;
  if (!within(row.light) || !within(row.fog) || !within(row.intensity) || !within(row.wind, -100))
    return '光照、雾和强度须为 0 到 100 的整数，横风可为负。';
  if (
    !within(row.period, 12, 120) ||
    !within(row.swing, 0, 50) ||
    !within(row.mask, 0, 25) ||
    !within(row.offset, 0, 99)
  )
    return '天气周期、强度起伏、听距或开场进度超出范围。';
  if (row.sky !== 'clear' && (row.intensity < row.swing || row.intensity + row.swing > 100))
    return '请减小强度起伏，使整轮强度都在 0 到 100 之间。';
  return '';
}
export const sameClimate = (a: RiftClimate, b: RiftClimate) => columns.every((key) => a[key] === b[key]);

function pattern(seed: number) {
  let k = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  const phase = ((k ^ (k >>> 16)) >>> 0) % 100;
  return { phase, sign: k < 0 ? -1 : 1 };
}

export function sampleClimate(row: RiftClimate, seed: number): RiftWeather {
  const { sky, light, fog, intensity, wind, period, swing, mask, offset } = row;
  const { phase, sign } = pattern(seed);
  return {
    sky,
    light,
    fog,
    intensity,
    wind: wind * sign || 0,
    cycle: { period, phase: (phase + offset) % 100, swing, mask },
  };
}
export function editClimate(
  worldId: string,
  grade: PollutionGrade,
  seed: number,
  w: RiftWeather,
): RiftClimate {
  if (!w.cycle) throw Error('旧版天气不能写入新行程。');
  const { sky, light, fog, intensity, wind } = w;
  const { phase, sign } = pattern(seed);
  const { period, swing, mask } = w.cycle;
  return {
    worldId,
    grade,
    sky,
    light,
    fog,
    intensity,
    wind: wind * sign || 0,
    period,
    swing,
    mask,
    offset: (w.cycle.phase + 100 - phase) % 100,
  };
}
