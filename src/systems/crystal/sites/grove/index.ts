import habitat from '../habitats/grove';
import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { room } from './walls';
import { supply } from './supply';

export default { habitat, room, bridge, supply } satisfies SiteDesign;
