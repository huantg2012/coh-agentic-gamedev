import { qualities } from '@/generated/arsenal-data';
import { CATALOG_QUALITIES } from '@/generated/contaminant-catalog-data';
import {
  byGrantId,
  grantEntries,
  grantOptions,
  maxBatch,
  type GrantEntry,
  type GrantDestination,
  type GrantRequest,
} from '@/systems/debug-grant';
import type { GearRank } from '@/types/inventory-types';

export const metrics = [
  { id: 'fps', name: '帧率', hint: '每秒帧数与最近的平均帧耗时' },
  { id: 'scene', name: '场景', hint: '当前区域、画面分辨率与地图种子' },
  { id: 'pos', name: '坐标', hint: '玩家位置与朝向角度' },
  { id: 'combat', name: '战斗', hint: '生命、污染、攻击阶段与本趟命中次数' },
  { id: 'gear', name: '行装', hint: '武器耐久、负重与容量' },
] as const;
export type Metric = (typeof metrics)[number]['id'];
export const destinations = { stash: '入库', equip: '装配', bag: '随身' };
const commands = [
  { id: 'grant', name: '发放物品' },
  ...metrics,
  { id: 'hud', name: '全部调试信息' },
  { id: 'help', name: '命令帮助' },
];
export function suggestion(input: string) {
  const key = input.trim().toLowerCase().replace(/^\//, '');
  if (!key || (key.length === 1 && /[a-z]/.test(key)) || findEntry(key)) return;
  return commands.find((c) => c.id !== key && (c.id.startsWith(key) || c.name.startsWith(key)));
}
const findEntry = (text: string) => byGrantId.get(text) ?? grantEntries.find((e) => e.name === text);
export function grantQualityName(entry: GrantEntry, rank: GearRank) {
  const q = qualities[rank];
  return entry.base ? q.display_name : entry.group === '灯饰' ? '' : CATALOG_QUALITIES[q.id]!.name;
}
export function matches(text: string) {
  const key = text.trim().toLowerCase().replace(/\s+/g, '');
  const exact = findEntry(key);
  if (exact) return [exact];
  return grantEntries.filter((e) =>
    [e.name, e.id, e.kind, e.group, e.group + e.kind, e.relic?.familyId].some((x) => x?.includes(key)),
  );
}
export const grantLine = (r: GrantRequest) =>
  ['grant', r.id, qualities[r.rank].id, r.quantity, r.dest, r.prefix && 'p=' + r.prefix, r.suffix && 's=' + r.suffix]
    .filter(Boolean)
    .join(' ');

type Command =
  | { kind: 'help' }
  | { kind: 'search'; query: string }
  | { kind: 'monitor'; id: Metric | 'hud'; value?: boolean }
  | { kind: 'grant'; request: GrantRequest }
  | { kind: 'error'; message: string; query?: string };

export function parseCommand(input: string): Command {
  const [verb = '', ...args] = input.trim().toLowerCase().replace(/^\//, '').split(/\s+/);
  if (['?', 'help', '帮助'].includes(verb)) return { kind: 'help' };
  const id = ['hud', '监测'].includes(verb) ? 'hud' : metrics.find((m) => m.id === verb || m.name === verb)?.id;
  if (id) {
    const [arg = 'toggle'] = args;
    const on = ['on', '开', '开启', '1'].includes(arg);
    if (args.length > 1 || !(on || ['off', '关', '关闭', '0', '切换', 'toggle'].includes(arg)))
      return { kind: 'error', message: '请输入 on 开启、off 关闭，也可直接点选下方开关。' };
    return { kind: 'monitor', id, value: ['toggle', '切换'].includes(arg) ? undefined : on };
  }
  if (!['grant', '发放', '给予'].includes(verb)) return { kind: 'search', query: [verb, ...args].join(' ') };
  const [key = '', ...options] = args;
  const entry = findEntry(key);
  if (!entry)
    return {
      kind: 'error',
      query: key,
      message: key ? '请从列表选取完整名称或编号。' : '选择一件物品，再点下方发放按钮。',
    };
  const req: GrantRequest = { id: entry.id, rank: 0, quantity: 1, dest: 'stash' };
  const used = new Set<string>();
  for (const token of options) {
    const rank = qualities.findIndex((q, i) => q.id === token || grantQualityName(entry, i as GearRank) === token ||
      (entry.base && q.legacy_name === token));
    const dest = (Object.keys(destinations) as GrantDestination[]).find((k) => [k, destinations[k]].includes(token));
    let field: string;
    if (rank >= 0) {
      req.rank = rank as GearRank;
      field = 'rank';
    } else if (dest) {
      req.dest = dest;
      field = 'dest';
    } else if (/^\d+$/.test(token)) {
      req.quantity = Number(token);
      field = 'quantity';
    } else if (/^[ps]=.+/.test(token)) {
      field = token.startsWith('p=') ? 'prefix' : 'suffix';
      if (field === 'prefix') req.prefix = token.slice(2);
      else req.suffix = token.slice(2);
    } else return { kind: 'error', query: key, message: '无法识别「' + token + '」。可点选品质、数量和去向生成命令。' };
    if (used.has(field)) return { kind: 'error', query: key, message: '同一参数只能填写一次。' };
    used.add(field);
  }
  if (req.quantity < 1 || req.quantity > maxBatch || (req.dest === 'equip' && req.quantity !== 1))
    return { kind: 'error', query: key, message: '每次可发放 1 至 ' + maxBatch + ' 件，立即装配时限 1 件。' };
  if (req.prefix || req.suffix) {
    const pool = entry.base && grantOptions(entry.base, req.rank, req.prefix);
    if (
      !pool ||
      (req.prefix && !pool.first.some((a) => a.id === req.prefix)) ||
      (req.suffix && !pool.second.some((a) => a.id === req.suffix))
    )
      return { kind: 'error', query: key, message: '词缀与物品、品质或其他词缀冲突，请用下拉列表重新选取。' };
  }
  return { kind: 'grant', request: req };
}
