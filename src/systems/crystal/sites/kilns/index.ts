import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { room } from './shelter';
import { supply } from './trough';

const kilnWorks: SiteDesign = { room, bridge, supply };
export default kilnWorks;
