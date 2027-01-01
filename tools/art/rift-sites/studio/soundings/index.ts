import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { room } from './room';
import { supply } from './supply';

const soundings: SiteDesign = { room, bridge, supply };
export default soundings;
