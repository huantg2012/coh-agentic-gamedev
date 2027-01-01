import { riftMetres } from '@/config/rift-distance';
import type { Facility } from './facilities';
import type { Journey, Travel } from './rehearsal';

/** Compare the whole journey, including later stops at their new times.
 * On a crossing the nearest XY position alone cannot distinguish levels. */
export function routeChange(base: Journey, path: Journey, site: Facility, way: Travel) {
  if (way === 'ground' || path === base) return;
  const crossing = way === 'over';
  const inside = way === 'through' || way === 'alternate';
  if (site.hidden || (inside ? site.type !== 'building' : !site.deck)) return;
  let tick = -1,
    closest = Infinity;
  path.samples.forEach((p, i) => {
    if (inside && path.passage) {
      // The branch of interest can be open to the sky. Its arc length
      // identifies the intended visit even if a supply stop revisits it.
      const gap = Math.abs(p.walked - path.passage.walked);
      if (gap < closest) {
        closest = gap;
        tick = i;
      }
      return;
    }
    const dx = Math.abs(p.x - site.x),
      dy = Math.abs(p.y - site.y);
    if (dx > site.spanX / 2 || dy > site.spanY / 2) return;
    if (crossing ? p.layer !== 1 : p.layer !== 0 || p.shelter !== (inside ? 'roof' : 'bridge')) return;
    const distance = dx * dx + dy * dy;
    if (distance < closest) {
      closest = distance;
      tick = i;
    }
  });
  const total = (j: Journey) => j.samples[j.samples.length - 1]!.walked;
  return {
    tick,
    place: path.passage?.name ?? (crossing ? '桥面' : inside ? '屋内' : '桥下'),
    metres: riftMetres(total(path) - total(base)),
    exposed: (path.exposedMs - base.exposedMs) / 1000,
    heard: (path.heardMs - base.heardMs) / 1000,
  };
}

export function signedDelta(n: number, unit: string) {
  return Math.abs(n) < 0.05 ? '相近' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(1) + ' ' + unit;
}
