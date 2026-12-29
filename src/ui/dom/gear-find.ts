import type { InventoryPanelItem } from './inventory-panel';
import { qualities } from '@/generated/arsenal-data';
import { equipmentRank } from './gear-grade';

import type { BreachKind } from '@/types/inventory-types';

const alias: Record<string, string> = {
  留伤: '造成裂伤',
  用伤: '撕开裂伤',
  回血: '缝肉',
  治疗: '缝肉',
  降污染: '析污',
  净化: '析污',
  解控: '脱缚',
  脚印: '回迹',
  护盾: '代伤',
  重载: '超过四分之三',
  高污: '污染达到 75',
  半载: '半载及以下',
};
export function matchingMode(item: InventoryPanelItem, query: string): BreachKind | undefined {
  const terms = fold(query).trim().split(/\s+/);
  return item.modes?.find((mode) => terms.some((t) => !!t && mode.title.includes(alias[t] ?? t)))?.kind;
}
const fold = (s: string) => s.normalize('NFKC').replace(/≥/g, '>=').replace(/≤/g, '<=').toLowerCase();
/** Keep ungraded objects together, after the three independent rank scales. */
export function byQuality(a: InventoryPanelItem, b: InventoryPanelItem) {
  const group = (i: InventoryPanelItem) =>
    !i.qualityRank ? 3 : i.kind === 'weapon' ? 0 : i.kind === 'apparel' ? 1 : 2;
  return group(a) - group(b) ||
    (b.qualityRank ?? 0) - (a.qualityRank ?? 0) ||
    (a.baseName ?? a.name).localeCompare(b.baseName ?? b.name, 'zh-CN') ||
    (b.usesRemaining ?? -1) - (a.usesRemaining ?? -1) ||
    a.name.localeCompare(b.name, 'zh-CN');
}

/** Only index the public projection. A sealed object does not participate in
 * a search for its future ability, affixes, model identifier or actual name. */
export function matchesItem(item: InventoryPanelItem, q: string) {
  const text = fold(q).trim();
  if (!text) return true;
  const location = item.discovery
    ? '已见 已解锁'
    : { defense: '供奉中', stash: '库存 库房', carried: '随身 携带', ground: '地面' }[item.location];
  const label = item.kind === 'weapon' ? '武器' : item.kind === 'apparel' ? '防具' : '污染物';
  const fields = [
    item.name,
    item.trait,
    item.flaw,
    item.quality,
    item.stageLabel,
    item.equippedLabel,
    item.description,
    item.keywords,
    location,
    label,
    item.canOffer ? '待供奉' : '',
    item.equippedLabel ? '已装配' : '',
    ...(item.stats ?? []).map((v) => v.label + ' ' + v.value),
    ...(item.modes ?? []).map((v) => v.title + ' ' + v.cost + ' 破封'),
  ]
    .filter(Boolean)
    .join(' ');
  const index = fold(fields);
  return text.split(/\s+/).every((token) => {
    // Exact rank terms must not match incidental words such as “普通敌人”.
    const grade = qualities.find(q => token === q.display_name || token === q.legacy_name);
    if (grade) return item.kind === 'contaminant'
      ? token === grade.legacy_name && !!item.quality?.includes(token)
      : equipmentRank(item) === grade.quality_rank;
    if (token === '无档') return !item.qualityRank;
    if (token === '可改造') return !!item.direct?.length;
    const count = /^(余次?|次数|耐久|余量|余趟|趟数|剩余(?:次数|趟数)?|重|重量|负重)(>=?|<=?|=)?(\d+(\.\d+)?)$/.exec(token);
    if (count) {
      const amount = count[1]!.includes('重') ? item.weight / 10 : item.usesRemaining;
      const threshold = Number(count[3]);
      return (
        amount !== undefined &&
        (count[2] === '<'
          ? amount < threshold
          : count[2] === '<='
            ? amount <= threshold
            : count[2] === '>'
              ? amount > threshold
              : count[2] === '>='
                ? amount >= threshold
                : amount === threshold)
      );
    }
    if (token === '已成熟' || token === '成熟') return item.stageLabel === '可装备' || item.stageLabel === '已成熟' || item.canEquip;
    if (token === '供奉中' || token === '待供奉')
      return token === '供奉中' ? item.location === 'defense' : item.canOffer;
    if (token === '已装配') return !!item.equippedLabel;
    return (
      index.includes(token) || !!(Object.prototype.hasOwnProperty.call(alias, token) && index.includes(alias[token]!))
    );
  });
}

export function findInput(label: string, filter: () => void) {
  const input = document.createElement('input');
  input.type = 'search';
  input.maxLength = 64;
  input.className = 'gear-find';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = '名称、档位或词缀';
  input.title = '用空格组合条件，如「尽染 矛」「精良 耐久≤30」「可改造」。旧档名也能查到。';
  input.setAttribute('aria-label', label);
  input.setAttribute('aria-keyshortcuts', '/');
  input.addEventListener('input', filter);
  return input;
}

export const findStyles = `
#inventory-panel .gear-find {
  min-width:0;flex:1 1 174px;max-width:246px;color:#eee7d5;appearance:auto;
  background:#0b151641;border:1px solid #a7b4a74a;border-radius:3px;padding:4px 9px;
  letter-spacing:.4px;font:13px/18px var(--ui-font);cursor:text;outline-offset:1px;
}
#inventory-panel .gear-find::placeholder {color:#c8cec3af}
#inventory-panel .gear-find:focus {outline:1px solid #d6bd90;background:#162728}
#inventory-panel .gear-find::-webkit-search-cancel-button {cursor:pointer;color-scheme:dark}
#inventory-panel.is-catalog .inventory-filters {gap:13px}
#inventory-panel .fit-heading .gear-find {max-width:184px;margin-left:auto;flex-shrink:1}
#inventory-panel .fit-heading :is(h3,span){flex:none;white-space:nowrap}
#inventory-panel .fit-heading span:empty{display:none}
#inventory-panel .fit-heading small{flex:none;white-space:nowrap;margin-left:0}
`;
