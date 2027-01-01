import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { room } from './walls';
import { supply } from './supply';

export default { room, bridge, supply } satisfies SiteDesign;
