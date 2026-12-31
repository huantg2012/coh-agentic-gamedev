import { riftMetres } from '@/config/rift-distance';
import { surfaceRay } from '@/generation/world-study/rift-surface';
import { discernible } from '@/systems/crystal/field-focus';
import { createLightEaterSample, sampleLightEater } from '@/systems/vision-light-eater';
import type { Vector2 } from '@/types/game-types';
import { cell, center, distance, type Field } from './model';
import { referenceLight, sightRadius } from './survey';
import type { Inspection } from './terrain';

/** Each colour compares two horizontal observations of the same ground
 * target. Exclude the immediate crossing, which trivially favours the floor
 * underneath. Never count invisible/void cells or conflate sight with reach. */
export const sightCutoff = 48;
export const vantageColors = ['', '#ffb187', '#6cfbc4', '#90bbf7'];
export interface Vantage {
  origin: Vector2;
  radius: number;
  mask: Uint8Array;
  gained: number;
  lost: number;
  common: number;
  posts: Array<{ point: Vector2; name: string; state: number }>;
}
const cache = new WeakMap<Inspection, Vantage>();
export function bridgeView(f: Field, c: Inspection): Vantage | undefined {
  const s = c.surface,
    d = s?.decks[0];
  if (!s || !d || !c.accessible(d) || !c.accessible(d, 1) || c.issues.some((p) => p.id === 'bridge')) return;
  const known = cache.get(c);
  if (known) return known;
  const radius = sightRadius(d, f);
  const light = referenceLight(d, f.sightScale),
    sample = createLightEaterSample();
  function visible(p: Vector2) {
    if (!discernible(sampleLightEater(sample, p.x, p.y, light).transmission)) return 0;
    return (surfaceRay(s!, d!, p, 0, 0) ? 1 : 0) + (surfaceRay(s!, d!, p, 1, 0) ? 2 : 0);
  }
  const mask = new Uint8Array(f.land.length),
    totals = [0, 0, 0, 0];
  const n = Math.ceil(radius / f.unit);
  const at = cell(f, d);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const k = at + i * f.cols + j;
      if (!(c.prev[k]! >= 0)) continue;
      const p = center(f, k),
        r = distance(d, p);
      if (r < sightCutoff || r > radius) continue;
      const state = visible(p);
      mask[k] = state;
      totals[state] = totals[state]! + 1;
    }
  const area = (kind: number) => totals[kind]! * riftMetres(f.unit) ** 2;
  const posts = f.pins
    .filter((p) => p.kind === 'patrol' && !c.invalid.has(p.id))
    .map((p, i) => ({
      name: p.name + ' ' + (i + 1),
      point: { x: p.x, y: p.y },
      state: visible(p),
    }))
    .sort((a, b) => {
      const rank = [3, 1, 0, 2];
      return rank[a.state]! - rank[b.state]! || distance(a.point, d) - distance(b.point, d);
    });
  const result = {
    origin: { x: d.x, y: d.y },
    radius,
    mask,
    gained: area(2),
    lost: area(1),
    common: area(3),
    posts,
  };
  cache.set(c, result);
  return result;
}
