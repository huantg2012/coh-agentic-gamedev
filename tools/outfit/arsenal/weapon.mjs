/** Workshop sculptors receive only a verified source pair, via build.mjs. */
import { trident, short_spear, long_spear, boar_spear, hook_spear } from './spears.mjs';

import { baton, baseball_bat, cane, telescopic_baton, crowbar } from './clubs.mjs';
import { iron_hammer, claw_hammer, mallet, pick_hammer, flail } from './hammers.mjs';
import { short_knife, dagger, machete, sabre, boning_knife } from './knives.mjs';
import { sickle, serrated_sickle, long_sickle, double_sickle, chain_sickle } from './sickles.mjs';
import { harpoon, gig, barbed_harpoon, whaling_harpoon, speargun } from './harpoons.mjs';
const weapons = {
  speargun,
  barbed_harpoon,
  whaling_harpoon,
  harpoon,
  gig,
  double_sickle,
  chain_sickle,
  sickle,
  serrated_sickle,
  long_sickle,
  crowbar,
  machete,
  sabre,
  boning_knife,
  short_knife,
  dagger,
  flail,
  iron_hammer,
  claw_hammer,
  mallet,
  pick_hammer,
  baton,
  baseball_bat,
  cane,
  telescopic_baton,
  boar_spear,
  hook_spear,
  short_spear,
  long_spear,
  trident,
};
export default function sculpt(o, id, item) {
  if (!weapons[id]) throw Error('缺少按图制作的武器 ' + id);
  o.scope([-0.08, 0, 0], [0, 0, 0], 1, () => weapons[id](o, item?.grade, item?.artStudy));
}
