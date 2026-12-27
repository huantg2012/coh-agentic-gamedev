import { catalog, category } from './catalog';
import type { Beat } from './melee';

const swing = {
  rate: [1, 1.06, .84], volume: [.83, .74, .98],
  hitRate: [1, 1.1, 1], hitVolume: [.91, .84, 1],
} as const;
const thrust = {
  rate: [.98, .94, .84], volume: [.88, .92, .98],
  hitRate: [1, .94, 1], hitVolume: [.93, .96, 1],
} as const;

// The test room and Rift use the same performances. Playback pitch follows
// hand speed on a swing, the resonance of the material on a paid contact.
export function strikeSound(id: string, index: Beat, speed = 1) {
  const family = category(catalog[id]!);
  const mix = family === '矛' ? thrust : swing;
  const instrument = family === '矛' ? 'spear' : family === '刀' ? 'blade' : family === '棍' ? 'club' : 'hammer';
  const key = 'sfx-melee-' + instrument + '-';
  return {
    air: key + 'air', hit: key + (index === 2 ? 'finish' : 'hit'),
    swing: {
      pan: index === 1 ? -.24 : .25,
      rate: speed * mix.rate[index], volume: mix.volume[index],
    },
    contact: {
      rate: (.76 + .24 * Math.sqrt(speed)) * mix.hitRate[index], volume: mix.hitVolume[index],
    },
  };
}
