import { gates, statDefs, type Stat } from '@/systems/arsenal/catalog';
import { amountText, damageRange, statText } from '@/systems/arsenal/describe';
import { fitWeight, type Projection } from './arsenal-fitting';

interface Readout {
  label: string;
  before: string;
  after: string;
  change: number;
  magnitude: number;
}

/** When an exchange has two outputs, keep the input before payment in
 * the caption so all three final values still fit in the comparison. */
export function tradeSummary(after: Projection, before?: Projection) {
  const trade = after.trade;
  if (!trade?.paid) return;
  const key = trade.input;
  if (key === 'guard') return { text: '卸甲已生效，常驻减伤已换为负重上限。' };
  const from = before?.investment(key), to = after.investment(key);
  const prior = from === undefined || from === to ? '' : amountText(key, from) + ' → ';
  return {
    text: `${trade.name}已生效，交换前常驻${statDefs[key]!.name} ${prior}${amountText(key, to)}。`,
    // Only an exact repeat of the stat and its entire contribution can
    // move into the details. A smaller contribution stays on the first page.
    coveredWord: gates.always + ' · ' + statText(key, to),
  };
}

/** Show both overflow amounts without spending a second line on the rule. */
export function tradeWarnings(after: Projection, warnings: string[]) {
  if (warnings.length < 2 || !after.trade?.paid || after.conflicts.length) return warnings;
  const [, first, second] = after.trade.effect.stat.split('/') as [Stat, Stat, Stat?];
  if (!second) return warnings;
  const pair = [first, second].map(key => {
    const n = after.excess[key], name = statDefs[key]!.name;
    const warning = warnings.find(text => text.startsWith(name + '已达上限'));
    return n && warning ? { warning, amount: name + ' ' + amountText(key, n) } : undefined;
  });
  const [a, b] = pair;
  if (!a || !b) return warnings;
  return warnings.filter(s => s !== a.warning && s !== b.warning)
    .concat(`超限无效　${a.amount}、${b.amount}`);
}

/** Select the most useful comparisons for the first page of the folio.
 * All numbers come from the same two evaluated outfits. */
export function fitHighlights(
  before: Projection, after: Projection, weapon: boolean, trial: boolean,
  sight: { label: string; before?: string; after?: string },
) {
  const result: Readout[] = [];
  const row = (label: string, a: string, b: string, delta: number, scale: number, always = false) => {
    if (result.some((r) => r.label === label) || (a === b && !always)) return;
    const change = a === b ? 0 : delta;
    result.push({ label, before: a, after: b, change, magnitude: Math.abs(change) / Math.max(1, scale) });
  };
  const metric = (label: string, always = false) => {
    const a = before.rows[label], b = after.rows[label];
    if (a && b) row(label, a.value, b.value, b.score - a.score, Math.max(Math.abs(a.score), Math.abs(b.score)), always);
  };
  const range = (always = false) => {
    if (sight.before && sight.after)
      row(sight.label, sight.before, sight.after, after.sight - before.sight, statDefs.sight!.cap, always);
  };
  const stat = (key: Stat, label = String(statDefs[key]!.name), always = false) =>
    row(label, amountText(key, before.values[key]), amountText(key, after.values[key]),
      after.values[key] - before.values[key], statDefs[key]!.cap, always);
  const capacity = (always = false) =>
    row('负重上限', fitWeight(before.capacity), fitWeight(after.capacity), after.capacity - before.capacity,
      statDefs.carry!.cap, always);

  const a = before.attack, b = after.attack;
  const damage = (always = false) => {
    if (b) row('首击伤害', a ? damageRange(a) : '—', damageRange(b),
      a ? b.low + b.high + 2 * b.shapeDamage - a.low - a.high - 2 * a.shapeDamage : 0, 2 * statDefs.force!.cap, always);
  };
  if (weapon) {
    damage(!trial || a?.base !== b?.base);
    const wear = (x: Projection) => x.durability ? `${x.durability.remaining} / ${x.durability.max}` : '—';
    row('耐久', wear(before), wear(after), (after.durability?.remaining ?? 0) - (before.durability?.remaining ?? 0),
      after.durability?.max ?? 1, !trial);
    if (a && b && a.base !== b.base) {
      metric('每击最多命中', true);
      metric('攻击距离', true);
      metric('单击用时', true);
      return result;
    }
    metric('每击最多命中');
    if (!trial) range(true);
  }

  const paidBefore = before.trade?.paid ? before.trade : undefined;
  const paidAfter = after.trade?.paid ? after.trade : undefined;
  const trade = paidAfter ?? paidBefore;
  if (trade && !weapon && (paidBefore?.effect !== paidAfter?.effect ||
    (trade.input === 'guard' && before.investment('guard') !== after.investment('guard')))) {
    // Crossing the threshold in either direction changes both benefits.
    // Use the capped totals, even if one of them is already at the limit.
    const [key, target, extra] = trade.effect.stat.split('/') as [Stat, Stat, Stat?];
    if (!extra) row('交换前' + statDefs[key]!.name,
      amountText(key, before.investment(key)), amountText(key, after.investment(key)), 0, 1, true);
    stat(key, '实际' + statDefs[key]!.name, true);
    if (extra) {
      stat(target, undefined, true);
      stat(extra, undefined, true);
    } else capacity(true);
    return result;
  }
  // Rank the remaining changes by the fraction of the corresponding cap,
  // or of the larger observed value for timings, risks and sound ranges.
  const top = result.length;
  stat('guard', '实际减伤');
  stat('ward', '实际抗污');
  capacity();
  range();
  damage();
  for (const key of ['slow', 'load', 'tread'] as const) stat(key);
  for (const key of ['单击用时', '首击最多增加的污染', '平地步速', '翻找耗时', '翻找声传出', '命中声传出']) metric(key);
  // Don't repeat a guard/ward change in every resulting risk.
  if (before.values.shell !== after.values.shell) metric('环境减伤');
  if (before.values.seal !== after.values.seal) metric('地面污染变化');
  if (before.values.hide !== after.values.hide) metric('被发现时增加污染');
  if (before.values.ward === after.values.ward) metric('污染自然增速变化');
  const ranked = result.splice(top).sort((x, y) => y.magnitude - x.magnitude);
  result.push(...ranked);
  // The departure header already shows the net weight and its delta.
  return result.slice(0, 3);
}
