import habitat from '../habitats/soundings';
import type { SiteDesign } from '../design';
import { bridge } from './bridge';
import { supply } from './supply';
import { cover } from './cover';
import { outcrop, cradle, apron } from '../field/soundings';
import { room } from './room';

const soundings: SiteDesign = { habitat, room, bridge, supply, cover, outcrop, cradle, apron };
export default soundings;
