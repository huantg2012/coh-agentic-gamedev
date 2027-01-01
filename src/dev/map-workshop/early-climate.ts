import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import type { RiftWeather } from '@/generation/world-study/rift-weather';

// Frozen from 25f51f269:data/rift-weather.csv. The first revision-16 editor
// saved the edited weather only. Phase had no table offset until 452cf0e79
// added both that column and the draft's baseWeather. Never regenerate this
// snapshot from the live table or use it to create a new departure.
const rows = [
  ['crystal-fibre', 'low', 'snow', 72, 18, 26, 12, 46, 18, 12],
  ['crystal-fibre', 'medium', 'snow', 67, 21, 39, 18, 39, 25, 12],
  ['crystal-fibre', 'severe', 'snow', 64, 23, 52, 28, 33, 31, 12],
  ['cinder-ridge', 'low', 'ash', 71, 17, 29, 14, 40, 20, 15],
  ['cinder-ridge', 'medium', 'ash', 67, 21, 43, 24, 35, 29, 15],
  ['cinder-ridge', 'severe', 'ash', 64, 23, 53, 32, 31, 32, 15],
  ['ruptured-film', 'low', 'rain', 71, 18, 28, 18, 44, 22, 20],
  ['ruptured-film', 'medium', 'rain', 68, 20, 42, 27, 36, 29, 20],
  ['ruptured-film', 'severe', 'rain', 65, 23, 55, 36, 32, 33, 20],
] as const;

export function earlyDraftWeather(worldId: string, grade: PollutionGrade, seed: number): RiftWeather {
  const row = rows.find(([id, level]) => id === worldId && level === grade);
  if (!row) throw Error('无法恢复旧版草案的天气。');
  const [, , sky, light, fog, intensity, wind, period, swing, mask] = row;
  let k = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  const phase = ((k ^ (k >>> 16)) >>> 0) % 100;
  return {
    sky, light, fog, intensity, wind: k < 0 ? -wind : wind,
    cycle: { period, phase, swing, mask },
  };
}
