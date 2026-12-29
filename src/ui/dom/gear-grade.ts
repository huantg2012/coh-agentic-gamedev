import { qualities } from '@/generated/arsenal-data';
import type { InventoryPanelItem } from './inventory-panel';

/** A single split with one to four tips. Public equipment ranks are 1–4,
 * unlike the zero-based roll stored on an instance. */
export const gradePaths = [
  'M4 22 10 16 12 8 16 5 15 14 12 19 Z',
  'M3 25 8 18 10 10 14 6 13 15 16 12 24 5 21 13 14 19 Z',
  'M2 27 7 18 7 11 12 5 11 16 16 12 21 2 21 11 16 17 22 15 29 10 25 19 14 21 Z',
  'M2 27 6 17 6 10 12 4 10 16 15 11 18 2 21 9 18 13 28 5 27 13 22 18 30 15 24 24 15 27 10 24 Z M11 21 17 23 23 19 17 18 Z',
] as const;

/** Contaminants use the same four numbers for a different purpose. */
export function equipmentRank(item: InventoryPanelItem) {
  if (item.kind === 'contaminant' || item.kitSlot || item.discovery) return;
  if (item.qualityRank && gradePaths[item.qualityRank - 1]) return item.qualityRank;
}

export function itemRemainder(item: InventoryPanelItem) {
  if (item.offering) return '供奉 ' + item.offering.current + ' / ' + item.offering.need;
  if (item.usesRemaining === undefined) return '';
  if (item.kind === 'weapon') return '耐久 ' + item.usesRemaining + (item.maxDurability ? ' / ' + item.maxDurability : '');
  return '余 ' + item.usesRemaining + ' ' + (item.useUnit ?? '次');
}

export function itemLabel(item: InventoryPanelItem, state?: string) {
  return [item.name, item.quality, state, itemRemainder(item)].filter(Boolean).join('，');
}

/** The nearest button or readout supplies the spoken name and grade once. */
export function gearMark(rank: number): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', 'gear-mark');
  svg.setAttribute('aria-hidden', 'true');
  svg.dataset.rank = String(rank);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', gradePaths[rank - 1] ?? '');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

export function gearSeal(rank: number): HTMLSpanElement {
  const seal = document.createElement('span');
  seal.className = 'gear-seal';
  seal.textContent = qualities[rank - 1]?.display_name ?? '';
  return seal;
}

export const gearGradeStyles = `
svg.gear-mark {width:20px;height:20px;flex:none;vertical-align:middle;pointer-events:none;
  color:#e8e4d6;stroke:none;filter:drop-shadow(0 1px 1px #071011) drop-shadow(0 0 2px #071011)}
.gear-seal {display:inline-block;flex:none;vertical-align:middle;rotate:-4deg;white-space:nowrap;
  color:#e1d8bf;border:1px solid #d7c7a7b3;padding:0 3px 0 5px;
  font:600 14px/20px var(--ui-title);letter-spacing:2px}
`;
