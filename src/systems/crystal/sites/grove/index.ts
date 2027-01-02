import habitat from '../habitats/grove';
import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { supply } from './supply';
import { cover } from './gate';
import { outcrop, cradle, apron } from '../field/grove';
import { room } from './walls';

export default { habitat, room, bridge, supply, cover, outcrop, cradle, apron } satisfies SiteDesign;
