import { R100_WORLD_SELECTION_POLICY } from '@/generated/r100-world-selection';
import { gameState } from '@/managers/game-state';
import { sourcePoints } from '@/managers/assimilation-progress';
import { getAssimilationAdjustment, getHealingPreview, type AssimilationAdjustment, type HealingPreview } from '@/managers/healing-cycle';
import { POLLUTION_SATURATION, resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { forecastPrimarySight } from '@/systems/rift-sight';
import { metresText } from '@/config/rift-distance';
import { SEVERITY_LABEL } from '@/systems/impact-system';
import { bodyPercent, factorChange, sourceName, sourceRows } from '../assimilation-readout';
import { MODULE_LABEL, MODULE_ORDER } from './module-labels';
import { printText } from './print-text';

export type HealingChoice = { action: 'broad' | 'target'; target?: string };
type Choice = HealingChoice & { name: string; preview: HealingPreview | AssimilationAdjustment };
const pct = (amount: number) => printText(bodyPercent(amount).replace(/\.0%$/, '%'));

// The source list is also the selector. Keep it even on an exempt return,
// after spending the opportunity, and when the purifier is out of service.
export function healingChoices(): Choice[] {
  const choices: Choice[] = sourceRows(gameState.getAssimilationSources(), gameState.getAssimilationPrimary())
    .map(({ id, name }) => ({ action: 'target', target: id, name, preview: getAssimilationAdjustment('target', id) }));
  return [...choices, { action: 'broad', name: '广谱疗愈', preview: getHealingPreview() }];
}

function reasonText(reason: Choice['preview']['reason'], required: number) {
  switch (reason) {
    case 'unaffected': return '首次在一趟内搜完两处，或满污后继续停留，都会留下当地同化。';
    case 'purifier-damaged': return `净化器受损。请先修到 ${required} 点完整度。`;
    case 'pending-save': return '上次进度尚未保存，请先重试。';
    case 'no-opportunity': return '暂无定向疗愈机会。';
    case 'impact-skipped': return '本次归返免受冲击，无法定向疗愈。';
    default: return '当前无法操作。';
  }
}

/** A brass gauge uses the same 0–100 scale for one source and the whole body.
 * Only the interval between the two positions is highlighted. */
function gauge(from: number, to: number) {
  const angle = (n: number) => -78 + 1.56 * n;
  const ticks = Array.from({ length: 51 }, (_, i) =>
    `<path transform="rotate(${angle(i * 2)})" d="M0 -101v${i % 5 === 0 ? 11 : 4}" opacity="${i % 5 === 0 ? .9 : .44}"/>`).join('');
  return `<svg viewBox="0 0 292 118" class="healing-gauge" aria-hidden="true" fill="none">
    <g transform="translate(146 117)" stroke="currentColor">
      <path d="M-111 -23.6A113.5 113.5 0 0 1 111 -23.6" opacity=".45"/>
      <path d="M-86 -18A88 88 0 0 1 86 -18" opacity=".24"/>
      ${ticks}
      <path transform="rotate(${angle(from)})" d="M0 -109v25" opacity=".8"/>
      <path d="M-105.64 -22.46A108 108 0 0 1 105.64 -22.46" pathLength="100" stroke="var(--tint)" stroke-width="5"
        stroke-dasharray="0 ${Math.min(from, to)} ${Math.abs(to - from)} 100"/>
      <g transform="rotate(${angle(to)})" fill="var(--tint)" stroke="none">
        <path d="M0 -111L-3 -6H3Z"/><circle cy="-110" r="3.5"/>
      </g>
      <path d="M-128 0H-13a13 13 0 0 1 26 0H128" opacity=".58"/>
      <circle r="7" fill="#172526"/><circle r="2.4" fill="currentColor"/>
    </g></svg>`;
}

function consequences(choice: Choice): string[] {
  const p = choice.preview;
  const old = gameState.getAssimilationPrimary();
  const home = p.primary;
  if (!home && p.candidates.length > 1) return [p.candidates.map(sourceName).join('、') + '并列。', '确认时等概率随机选定主源。'];
  if (!home) return old ? ['主源消失。', '同源适应和异源排斥一同消失。'] : ['没有主源，行动能力不变。'];
  const id = sourceName(home);
  if (home !== old) return [id + '将成为主源。', old ? '回到' + sourceName(old) + '将受到排斥。' : '前往其他裂隙会受到排斥。'];
  const prior = gameState.getAssimilationSources();
  if (Math.abs(sourcePoints(prior, home) - sourcePoints(p.sources, home)) < 1e-8)
    return [id + '仍是主源，行动能力不变。', '这次疗愈只会腾出同化空间。'];
  const before = resolvePrimaryAssimilation(prior, old, home);
  const after = resolvePrimaryAssimilation(p.sources, home, home);
  const away = R100_WORLD_SELECTION_POLICY.departureWorlds.find(x => x !== home)!;
  const danger = resolvePrimaryAssimilation(p.sources, home, away).lethal;
  const local = after.friendly ? id + '的污染物仍不会攻击你。'
    : before.friendly ? id + '的污染物将重新攻击你。'
    : '在' + id + '，你更容易被发现。';
  const foreign = danger ? '在其他裂隙，排斥仍可能致命。' : '在其他裂隙，行动更快，受伤更轻。';
  return [local, foreign];
}

function summary(choice: Choice, broad: HealingPreview) {
  const p = choice.preview;
  const target = 'worldId' in p ? p.worldId : null;
  const from = target ? sourcePoints(gameState.getAssimilationSources(), target) : broad.assimilationBefore;
  const to = !p.available ? from : target ? sourcePoints(p.sources, target) : broad.assimilationAfter;
  const name = target ? choice.name : '总同化';
  const label = broad.assimilationBefore === 0 && !p.available ? '尚未同化' : name;
  const advice = p.available ? consequences(choice).map(line => `<p>${printText(line)}</p>`).join('')
    : `<p data-healing-reason>${reasonText(p.reason, broad.requiredPurifierHp)}</p>`;
  return `<div class="healing-preview">
    <h3>${printText(label)}</h3>
    ${gauge(from, to)}
    <div class="healing-change">${from === to ? '' : `<span>${pct(from)}</span><i>→</i>`}<strong>${pct(to)}</strong></div>
    <div class="healing-outcome">${advice}</div>
  </div>`;
}

function details(choice: Choice, broad: HealingPreview) {
  const prior = gameState.getAssimilationSources();
  const old = gameState.getAssimilationPrimary();
  const p = choice.preview;
  const next = p.available ? p.sources : prior;
  const primary = p.available ? p.primary : old;
  const rows = sourceRows(prior, old);
  const row = (label: string, from: string, to: string, css = '') =>
    `<div class="stat-row ${css}"><span>${printText(label)}</span><span>${from && from !== to ? from + ' → ' : ''}${to}</span></div>`;
  const composition = rows.map(({ id, name, points }) => row(name + (primary === id ? ' · 主源' : ''),
    pct(points), pct(sourcePoints(next, id)), 'healing-source')).join('');
  const after = 'after' in p ? p.after : p.assimilationAfter;
  const total = row('总同化', pct(broad.assimilationBefore), pct(p.available ? after : broad.assimilationBefore));
  const facts: string[] = [];
  if (primary) {
    const other = R100_WORLD_SELECTION_POLICY.departureWorlds.find(id => id !== primary)!;
    const local = resolvePrimaryAssimilation(next, primary, primary);
    const away = resolvePrimaryAssimilation(next, primary, other);
    const show = (id: string, label: string, format: (e: typeof away) => string) => {
      const before = old === primary ? format(resolvePrimaryAssimilation(prior, old, id)) : '';
      return row(label, printText(before), printText(format(id === primary ? local : away)));
    };
    const speed = (e: typeof away) => factorChange(e.speedFactor);
    const detection = (e: typeof away) => e.friendly ? '友好' : factorChange(e.perceptionFactor);
    facts.push(`<h4>同源 · ${printText(sourceName(primary))}</h4>`,
      show(primary, '满污视距¹', e => metresText(forecastPrimarySight('medium', POLLUTION_SATURATION, e))),
      show(primary, '敌人索敌距离', detection), show(primary, '移速', speed),
      `<h4>异源${away.lethal ? ' · 致命' : ''}</h4>`, show(other, '污染增长', e => factorChange(e.pollutionFactor)),
      show(other, '敌人索敌距离', detection), show(other, '移速', speed),
      show(other, '敌人伤害', e => '×' + Number(e.damageFactor.toFixed(3))),
      '<p>¹ 中污染、无装备加成，前方无遮挡。</p>');
  } else if (p.candidates.length > 1) {
    facts.push('<p>' + printText(consequences(choice).join('')) + '</p>');
  } else facts.push('<p>没有主源，所有裂隙均不产生适应或排斥。</p>');
  if (choice.action === 'broad' && p.available) {
    const f = broad.forecast;
    const target = f && (f.targetId === 'STORAGE' ? '储藏装置' : MODULE_LABEL[f.targetId as keyof typeof MODULE_LABEL]);
    // Only the highest forecast tier reveals pre-offering damage. Keep
    // the amount distinct from the actual post-defense loss on the receipt.
    const base = f?.baseDamagePerModule;
    if (base) {
      const damage = MODULE_ORDER.map(id => MODULE_LABEL[id] + ' ' + (base[id] ?? 0)).join('　');
      facts.unshift(`<p class="healing-cost">供奉减伤前的伤害<br>${damage}</p>`);
    } else if (f && target) {
      facts.unshift(`<p class="healing-cost">${target}${f.targetCertain && f.severityCertain ? '将' : '可能'}受到${SEVERITY_LABEL[f.severity]}冲击。</p>`);
    }
  }
  if (!p.available) facts.push(`<p data-healing-reason>${reasonText(p.reason, broad.requiredPurifierHp)}</p>`);
  return `<div class="healing-effects"><h4>${p.available ? '疗愈后' : '当前状态'}</h4>${total}${composition}${facts.join('')}</div>`;
}

export function healingReadout(choices: Choice[], index: number, enabled: boolean, expanded: boolean) {
  const offer = gameState.getAssimilationOpportunity();
  const route = gameState.getAssimilationRoute();
  const prior = gameState.getAssimilationSources();
  const primary = gameState.getAssimilationPrimary();
  const broad = choices[choices.length - 1]!.preview as HealingPreview;
  const selected = choices[index]!;
  const action = selected.action === 'broad' ? '广谱疗愈' : '定向疗愈';
  const options = choices.map((item, i) => {
    const current = item.target === primary;
    const value = item.target ? pct(sourcePoints(prior, item.target)) : '全部来源';
    return `<button type="button" class="upgrade-card healing-choice${i === index ? ' card-selected' : ''}"
      data-healing-action="${item.action}" data-healing-index="${i}" ${item.target ? 'data-healing-source="' + printText(item.target) + '"' : ''}
      aria-pressed="${i === index}" data-available="${item.preview.available}">
        <span>${printText(item.name)}${current ? '<small>主源</small>' : ''}</span>
        <span class="${item.target ? 'healing-points' : 'healing-scope'}">${value}</span>
    </button>`;
  }).join('');
  const opportunity = choices.some(item => item.action === 'target'
    && (item.preview.available || item.preview.reason === 'purifier-damaged'));
  const routeHint = route.remaining === 0 ? '随机去向 · ' + sourceName(route.worldId) : '';
  const note = selected.action === 'broad' ? (broad.assimilationBefore ? '按比例减轻所有来源。<br>潮汐与供奉推进。' : '')
    : !offer || !offer.impactOccurred ? '在裂隙搜过地点，带回薪柴并经历归返冲击，可定向疗愈一次。'
    : '只减轻所选来源。<br>下次出发前可用一次。';
  const price = selected.action === 'broad'
    ? `<strong>净化点承受一次冲击</strong><span>薪柴 0</span><span>${opportunity ? '本次归返机会失效' : '潮汐与供奉推进'}</span>`
    : '<strong>归返机会 1 次</strong><span>薪柴 0</span><span>无额外冲击</span>';
  return `<div class="healing-content">
    <div class="healing-face scroll-area">
      <div class="healing-total"><span>总同化</span><strong>${pct(broad.assimilationBefore)}</strong></div>
      <div class="growth-category">${choices.length > 1 ? '定向疗愈' : '尚未同化'}${primary ? '' : ' · 无主源'}</div>
      ${options}
      <p class="healing-terms">${note}</p>
      ${routeHint ? `<div class="healing-route">${printText(routeHint)}</div>` : ''}
    </div>
    <div class="decision-aside readout-detail" aria-live="polite">
      ${expanded ? details(selected, broad) : summary(selected, broad)}
    </div>
  </div>
  <div class="key-hint-bar">
    <div class="healing-price" role="status" data-action="${selected.action}" id="healing-price"><span>${selected.preview.available ? '本次消耗' : '所需消耗'}</span>${price}</div>
    <button type="button" class="paper-tab" id="healing-confirm-btn" aria-describedby="healing-price" ${enabled && selected.preview.available ? '' : 'disabled'}><kbd>Enter</kbd> ${action}</button>
    ${choices.length > 1 ? '<span><kbd>↑ ↓</kbd> 选择</span>' : ''}
    <button type="button" id="healing-details" aria-expanded="${expanded}"><kbd>V</kbd> ${expanded ? '收起' : '详情'}</button>
    <button type="button" id="growth-close-btn"><kbd>Esc</kbd> ${expanded ? '返回' : '保留并离开'}</button>
  </div>`;
}
