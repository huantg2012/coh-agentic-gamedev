import { metresText } from '@/config/rift-distance';
import { forecastSight } from '@/systems/rift-sight';

/** A labelled example for item pages without a selected destination.
 * The departure panel and live HUD have their own actual field inputs. */
export function sightExample(before: number, after: number, pollution = 15) {
  const range = (bonus: number) => metresText(forecastSight('medium', pollution, 0, bonus));
  return {
    from: range(before),
    to: range(after),
    conditions: `假设你在中污染裂隙中，个人污染为 ${pollution}，尚未同化，前方无遮挡。`,
  };
}
