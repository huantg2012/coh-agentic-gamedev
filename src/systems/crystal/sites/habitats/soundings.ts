import type { HabitatTools } from '../habitat-tools';
import { awning } from './soundings/awning';
import { hold, sole } from './soundings/hold';
import { hull } from './soundings/hull';
import { reefs } from './soundings/reefs';
import { horns, rigging } from './soundings/ribs';

/**
 * 裂舷捕鲸船 · U points to the raised stem. The flooded hold is open
 * on three sides; the detached rudder marks the narrow stern retreat.
 * Only the tensioned sheet and its running rigging lift in cutaway.
 */
export default function wreck(t: HabitatTools) {
  hull(t.shell);
  horns(t.shell);
  hold(t.heart);
  rigging(t.fittings);
  reefs(t.fittings);
  sole(t.bed);
  awning(t.roof);
}
