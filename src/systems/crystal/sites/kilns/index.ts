import habitat from '../habitats/kilns';
import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { room } from './shelter';
import { supply } from './trough';

const kilnWorks: SiteDesign = { habitat, room, bridge, supply };
export default kilnWorks;
