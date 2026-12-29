import { power, qualities } from '@/generated/arsenal-data';
import {
  affixes,
  mechanics,
  rawStats,
  statDefs,
  gates,
  groups,
  debts,
  category,
  isWeapon,
  valueOf,
  attackModes,
  mechanismRates,
  minStatTier,
  type Stat,
  type Base,
  type Affix,
} from '@/systems/arsenal/catalog';
import { amountText, describe, price, statText } from '@/systems/arsenal/describe';
import { gradePaths } from '@/ui/dom/gear-grade';
import type { GearRank } from '@/types/inventory-types';
import { distance } from '@/systems/arsenal/wording';
import { gearSightPercent } from '@/systems/arsenal/projection';
import { sightExample } from '@/ui/sight-example';
import { combatDetail } from './combat-detail';
import { mark, dial, reference } from './ornament';
import { fmt, heading, viewers, type Showcase } from './presentation';
import {
  sections,
  canToggleTier,
  clash,
  tiers,
  matching,
  wordOf,
  linkOf,
  slotFor,
  situations,
  type Fitting,
  type Projection,
  type Page,
  type Position,
} from './fitting';
import type { examples } from './pairings';

const slotName = { pre: '前缀', post: '后缀' };
const sectionName = { pre: '常驻前缀', condition: '条件后缀', mechanism: '机制后缀', matches: '搭配示例' };
type Examples = ReturnType<typeof examples>;
export const qualified = (r: Projection) => qualities[r.g.roll!.rank]!.display_name + ' · ' + r.z.name;
function basicStat(key: Stat, value: number) {
  return `<button data-to="stat:${key}" title="查看${statDefs[key]!.name}规则">${statDefs[key]!.name}<b>+${amountText(key, value)}</b>${mark('right')}</button>`;
}

export function profile(b: Base, spec: Showcase) {
  const arm = isWeapon(b);
  const route = './docs/qa/artifacts/arsenal/index.html' + (arm ? '?view=field' : '') + '#' + b.id;
  const facts = rawStats(b)
    .map(([id, n]) => basicStat(id, n))
    .join('');
  const baseAction = arm ? `<span class="pattern">${attackModes[b.mode]} · 最多 ${b.targets} 人</span>` : '';
  return `<div class="engraving"><div class="rose" aria-hidden="true">${dial()}</div>
    <div class="mount"></div>
    <button class="enlarge" data-view="object" aria-label="放大查看${b.name}" title="放大查看">${mark('reset')}</button>
  </div>
  <div class="identity">
    <div class="eyebrow">${mark(arm ? 'weapon' : 'armor')} ${category(b)} <i></i> ${b.shape}</div>
    <div class="object-title"><h2>${b.name}</h2><a href="${route}" target="_blank" rel="noopener">${arm ? '实战对照' : '穿戴记录'} ↗</a></div>
  </div>
  <div class="inherent">
    <div class="line boon"><strong>固有属性</strong><div>${baseAction}${facts || (arm ? `<span class="pattern">距离 ${distance(b.reach)}</span>` : '')}</div></div>
    <div class="line debt"><strong>异化代价</strong><button data-to="cost:${b.cost}" title="查看代价与应对">${mark('cost')}<span>${price(b.cost)}</span>${mark('right')}</button></div>
  </div>
  ${viewers(spec)}`;
}

export function groupsFor(b: Base, recipes: Examples) {
  const by = matching(b);
  const count = recipes.filter((x) => x.exact).length;
  return `<div class="pool-tabs" role="group" aria-label="查看候选词缀或搭配">
    ${sections
      .map((p) => {
        const name = p === 'matches' && !count ? '换装比较' : sectionName[p];
        const number = p === 'matches' ? count : by[p].length;
        return `<button data-page="${p}" aria-pressed="false" aria-controls="pool-content">${p === 'matches' ? mark('build') : ''}<span>${name}</span>${number ? `<em>${number}</em>` : ''}</button>`;
      })
      .join('')}
  </div>`;
}

function range(w: Affix) {
  const label = statDefs[w.stat]!.name;
  const lead = w.stat === 'light' ? '' : '+';
  const [lo, hi] = [1, 3].map((i) => amountText(w.stat, valueOf(w, i)));
  return `${label} <b>${lead}${lo!.replace(/[^0-9.]+$/, '')}–${hi}</b>`;
}
export function choices(b: Base, page: Exclude<Page, 'matches'>, s: Fitting) {
  const items = matching(b)[page];
  const entry = ({ id, name }: { id: string; name: string }) => {
    const side = slotFor(id),
      prior = s[side],
      word = affixes[id],
      special = mechanics[id];
    const used = id === prior,
      conflict = clash(b, s, id);
    const topic = special ? groups[special.group] : word && word.when !== 'always' ? gates[word.when] : '';
    const summary = word ? range(word) : special!.text;
    const label = used ? '已选' : conflict ? '冲突' : prior ? '替换' : '试配';
    const detail = conflict
      ? '与「' + conflict.name + '」增加同一属性'
      : used
        ? '从试配中移除' + name
        : prior
          ? '用' + name + '替换' + wordOf(prior).name
          : '试配' + name;
    return `<div class="choice ${conflict ? 'blocked' : ''} ${used ? 'chosen' : ''}">
      <button class="lookup" data-to="${linkOf(id)}" title="查看${name}的规则和关联装备">
        <span class="choice-head"><b>${name}</b>${mark('upRight')}${topic ? `<small>${topic}</small>` : ''}</span>
        <span class="effect">${summary}</span>
        ${conflict ? `<span class="reason">${detail}</span>` : ''}
      </button>
      <button class="pick" data-pick="${id}" aria-pressed="${used}" title="${detail}" aria-label="${detail}" ${conflict ? 'disabled' : ''}>${label}${used ? mark('close') : ''}</button>
    </div>`;
  };
  return `<div class="choice-list ${page}">${items.map(entry).join('')}</div>`;
}

function selectSlot(b: Base, s: Fitting, pos: Position) {
  const id = s[pos],
    selected = id && wordOf(id),
    mechanical = mechanics[id],
    w = affixes[id];
  const pools = matching(b);
  const options = (arr: readonly { id: string; name: string }[]) =>
    arr
      .map((x) => {
        const blocked = clash(b, s, x.id);
        return `<option value="${x.id}" ${blocked ? 'disabled' : ''} ${x.id === id ? 'selected' : ''}>${x.name}${blocked ? '（同属性冲突）' : ''}</option>`;
      })
      .join('');
  const list =
    pos === 'pre'
      ? options(pools.pre)
      : `<optgroup label="条件后缀">${options(pools.condition)}</optgroup><optgroup label="机制后缀">${options(pools.mechanism)}</optgroup>`;
  const tier = w ? tiers[s.tier[pos]] : '';
  const extra = canToggleTier(b, s, pos)
      ? `<button class="roll-tier" data-change="${pos === 'pre' ? 'pt' : 'st'}" title="切换数值档位" aria-label="切换${w!.name}档位，当前${tier}档">${tier} ⇅</button>`
      : w ? `<span class="fixed-tier">${tier} 档</span>` : '';
  const meaning = mechanical ? mechanical.text : w ? statText(w.stat, valueOf(w, s.tier[pos])) : '';
  return `<div class="socket ${id ? 'filled' : ''}">
    <div class="socket-row">
      <label for="${pos}">${slotName[pos]}</label>
      <select id="${pos}" data-input="${pos}" aria-label="试配${slotName[pos]}">
        <option value="" ${id ? '' : 'selected'}>${id ? '移除' + slotName[pos] : '未选'}</option>${list}
      </select>
      ${extra}
      ${selected ? `<button class="unsocket" data-remove="${pos}" aria-label="移除${selected.name}" title="移除${selected.name}">${mark('close')}</button>` : ''}
    </div>
    ${selected ? `<div class="socket-note"><button class="word" data-to="${linkOf(id)}">${mechanical ? '机制 · ' + groups[mechanical.group] : gates[w!.when]}${mark('upRight')}</button><span>${meaning}</span></div>` : ''}
  </div>`;
}
function totals(b: Base, p: Projection) {
  const { stats, plan, z } = p;
  const fixed = new Map(rawStats(b));
  const rows: string[] = [];
  for (const key of new Set(stats.properties.map((k) => k.stat))) {
    if (key === 'light') continue;
    const initial = key === 'carry' ? z.z.condition.capacity - z.kit.capacityBonus : key === 'life' ? z.rank.max_uses : 0;
    const val = initial + stats.values[key],
      base = initial + (fixed.get(key) ?? 0);
    const amount = val === base ? '' : `<s>${amountText(key, base)}</s> ${mark('right')}`;
    const label = key === 'force' ? '伤害加成' : key === 'haste' ? '攻速加成' : statDefs[key]!.name;
    rows.push(
      `<button data-to="stat:${key}" class="total-row"><span>${label} ${mark('upRight')}</span>${amount}<b class="${val === base ? '' : val > base ? 'gain' : 'loss'}">${amountText(key, val)}</b></button>`,
    );
  }
  let note = '';
  if (stats.penalties.veil || stats.properties.some(p => p.stat === 'sight')) {
    const { from, to, conditions } = sightExample(0, gearSightPercent(stats), stats.condition.pollution || 15);
    rows.push(`<div class="total-row sight-example"><span>视距示例</span><b>${from} → ${to}</b></div>`);
    note = `<p class="rules sight-conditions">只计这件物品。${conditions}</p>`;
  }
  const weight = z.weight !== b.weight_tenths ? `<s>${b.weight_tenths / 10}</s> ${mark('right')}` : '';
  const attack = plan
    ? `<div class="primary"><b>${plan.low + plan.shapeDamage}–${plan.high + plan.shapeDamage}</b> ${plan.combo ? '首击' : '伤害'} <span>${fmt(1000 * p.series.length / p.series.reduce((n, a) => n + a.interval, 0))} 次 / 秒</span></div>`
    : '';
  return `${attack}<div class="applied">${rows.join('')}<div class="total-row"><span>重量</span>${weight}<b>${(z.weight / 10).toFixed(1)}</b></div></div>${note}`;
}

/** The four columns always describe the same base, before trial affixes.
 * A selected example must never move the baseline shown here. */
function gradeComparison(b: Base, s: Fitting) {
  const row = (label: string, values: readonly (string | number)[]) =>
    `<tr><th scope="row">${label}</th>${values.map((n, i) => `<td class="${i === s.rank ? 'selected' : ''}">${n}</td>`).join('')}</tr>`;
  const strengths = (side: 'P' | 'S') => qualities.map((_, i) => {
    const floor = minStatTier(b, i as GearRank, side);
    return !i ? '—' : floor === i ? tiers[i]! : tiers[floor] + '/' + tiers[i];
  });
  const heads = qualities.map((q, i) =>
    `<th scope="col"><button data-change="rank" data-i="${i}" aria-pressed="${i === s.rank}" title="切换到${q.display_name}预览">
      <svg aria-hidden="true" viewBox="0 0 32 32"><path d="${gradePaths[i]}" fill-rule="evenodd" fill="currentColor"/></svg>${q.display_name}</button></th>`,
  ).join('');
  const basis = isWeapon(b)
    ? row('首击', power[b.power - 1]!.map(range => range.join('–'))) + row('耐久', qualities.map(q => q.max_uses))
    : row('前缀', strengths('P')) + row('数值后缀', strengths('S'));
  return `<table class="qualities" aria-label="${b.name}自然掉落四档对照，选择档名切换预览">
    <thead><tr><th scope="col">受染</th>${heads}</tr></thead>
    <tbody>${basis}${row('词缀数', qualities.map((_, i) => Math.min(i, 2)))}
    ${row('机制概率', mechanismRates.map(n => Math.round(n * 100) + '%'))}</tbody></table>`;
}

function qualityNote(b: Base, s: Fitting) {
  if (!s.rank) return '试配第一条词缀时，预览会切换为侵染。';
  if (s.rank === 1) return '前缀和后缀只能选一个。';
  if (!isWeapon(b)) return '机制占用后缀位置，没有强度档次。';
  return s.rank === 2 ? '数值词缀可选Ⅰ或Ⅱ档，机制不分档。' : '数值词缀可选Ⅱ或Ⅲ档，机制不分档。';
}

function exchangeNote({ stats, g }: Projection) {
  const trade = stats.effects.trade;
  if (!trade || !stats.exchange) return '';
  const key = trade.stat.split('/')[0] as Stat;
  const before = describe(g, true).z.values[key];
  const amount = `常驻${statDefs[key]!.name} ${amountText(key, before)}`;
  if (!stats.exchange.paid)
    return `<p class="exchange cannot">${trade.name}未生效。${amount}，还需其他防具提供 ${amountText(key, trade.a - before)}。</p>`;
  return `<p class="exchange">${trade.name}已生效。${amount} → ${amountText(key, stats.values[key])}。备行时可以停用这条机制。</p>`;
}
export function result(b: Base, s: Fitting, p: Projection, rows: Examples) {
  const { z, stats, plan, gate } = p;
  const toggle = gate
    ? `<div class="tabs condition-test" role="group" aria-label="试算后缀条件">${situations[gate].map((txt, i) => `<button data-change="test" data-i="${i}" aria-pressed="${i === Number(s.active)}">${txt}${i ? ' · 生效' : ''}</button>`).join('')}</div>`
    : '';
  const review = isWeapon(b) && plan ? combatDetail(b, plan, p.series, stats, z.rows[z.rows.length - 1]![1]!) : '';
  const match = rows.find((r) => r.exact);
  return `<div class="sheet-title"><h3>${mark('trial')}试配结果</h3><button data-clear ${s.rank ? '' : 'disabled'}>${mark('resetAll')}重置</button></div>
    <p class="rules">${isWeapon(b) ? '首击与耐久不计词缀。' : '各档固有属性相同。'}切换预览不会改动行装。</p>
    ${gradeComparison(b, s)}
    <p class="rules quality-note">${qualityNote(b, s)}</p>
    <div class="trial-name" aria-live="polite"><span class="example-name">${z.name}</span></div>
    <div class="sockets">${selectSlot(b, s, 'pre')}${selectSlot(b, s, 'post')}</div>
    ${toggle}${exchangeNote(p)}
    ${heading('单件属性合计 · 基础 → 试配')}${totals(b, p)}
    <button class="case-link" data-page="matches">${mark('build')}${match ? '搭配示例 · ' + match.title : '换入其他搭配试算'}${mark('right')}</button>
    ${review}
    <details class="explanation"><summary>${isWeapon(b) ? '异化与供奉' : '穿戴、异化与供奉'}</summary>
      ${isWeapon(b) ? '' : `<p>${b.wear}。</p>`}
      <p>${b.warning}。${debts[b.cost]!.response}。</p>
      <p>自然掉落需供奉 ${z.need} 点。机制概率指已获得该档装备时，抽到机制后缀的概率。</p>
      ${reference('guide:rank', '受染与词缀生成')}${reference('guide:offer', '如何供奉与改造')}
    </details>
    <button class="copy" data-action="copy">${mark('share')} 复制物品链接</button>`;
}
