import habitat from '../habitats/kilns';
import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { supply } from './trough';
import { cover } from './damper';
import { outcrop, cradle, apron } from '../field/kilns';
import { room } from './shelter';

const kilnWorks: SiteDesign = { habitat, room, bridge, supply, cover, outcrop, cradle, apron };
export default kilnWorks;
