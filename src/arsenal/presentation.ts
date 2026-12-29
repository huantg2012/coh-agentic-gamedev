import type { BreachKind } from '@/types/inventory-types';
import { armorSlot, isWeapon, type Base } from '@/systems/arsenal/catalog';
import type { AttackPlan } from '@/systems/arsenal/projection';
import { gradedModelId } from '@/systems/outfit/catalog';
import type { WornModels } from '@/systems/outfit/dressing';
import { distance, seconds } from '@/systems/arsenal/wording';
import { mark } from './ornament';
import { hasMotionStudy } from './motion-workshop';

export type Showcase = {
  id: string;
  modelId?: string;
  name: string;
  plan?: AttackPlan;
  use?: { kind: BreachKind; ms: number; name: string };
  wear?: WornModels;
  slot?: string;
};
export const plain = (): WornModels => ({
  weapon: null,
  coat: null,
  mask: null,
  tools: [null, null, null],
  charm: null,
});
export const note = (s: string) => `<p>${s}</p>`;
export const heading = (s: string) => `<h3>${s}</h3>`;
export const facts = (rows: (string | number)[][]) =>
  `<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
export const fmt = (n: number) => String(Math.round(n * 100) / 100);
export function metricValue(id: string, value: number) {
  if (id === 'search' || id === 'interval') return seconds(value);
  if (id === 'speed') return distance(value) + ' / 秒';
  return fmt(value);
}
export const handPreview = (spec: Showcase) => ['hand', 'wrist', 'coat', 'charm'].includes(spec.slot ?? '');
export const viewers = (spec: Showcase) =>
  spec.id
    ? `<div class="views">
  <button data-view="object">${mark('model')}看实物</button>${spec.wear ? `<button data-view="actor">${mark(spec.plan ? 'play' : 'armor')}${spec.plan ? '看出手' : spec.use ? '看破封' : '试穿'}</button>` : ''}
  ${spec.plan || spec.use || handPreview(spec) ? '<button data-view="near">第一人称</button>' : ''}
  ${spec.plan && hasMotionStudy(spec.plan.base) ? `<a href="./weapon-motion.html?weapon=${encodeURIComponent(spec.plan.base)}" target="_blank" rel="noopener">武器动作工坊 ↗</a>` : ''}</div>`
    : '';
export function baseWear(b: Base, rank = 1) {
  const wear = plain();
  const slot = isWeapon(b) ? 'weapon' : armorSlot(b);
  const modelId = gradedModelId(b.id, rank);
  wear[slot] = modelId;
  return { wear, slot, modelId };
}
