import type { HabitatTools } from '../habitat-tools';
import { skirt } from './kilns/wall';
import { furnace } from './kilns/hearth';
import { wheel } from './kilns/work';
import { bands } from './kilns/hoops';
import { rails } from './kilns/floor';
import { vault } from './kilns/vault';

/** 回火环窑。正门装料，东壁断开。炉前是近路，绕炉后可利用炉体遮挡。
 * 只移除 roof，炉顶压砖、窑墙、传动机构和转轨仍各自有支承。 */
export default function kiln(t: HabitatTools) {
  skirt(t.shell);
  furnace(t.heart, t.fittings);
  wheel(t.fittings);
  rails(t.bed);
  vault(t.roof);
  bands(t.fittings, t.roof);
}
