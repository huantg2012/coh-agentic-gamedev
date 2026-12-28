import { R100_WORLD_SELECTION_POLICY } from '@/generated/r100-world-selection';
import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import { gameState } from '@/managers/game-state';
import { sourcePoints } from '@/managers/assimilation-progress';
import { getAssimilationAdjustment, getHealingPreview, type AssimilationAdjustment, type HealingPreview } from '@/managers/healing-cycle';
import { POLLUTION_SATURATION, resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { forecastPrimarySight } from '@/systems/rift-sight';
import { metresText } from '@/config/rift-distance';
import { SEVERITY_LABEL } from '@/systems/impact-system';
import { bodyPercent, factorChange, sourceName } from '../assimilation-readout';
import { MODULE_LABEL, MODULE_ORDER } from './module-labels';
import { printText } from './print-text';

export type HealingChoice = { action: 'broad' | 'target' | 'deepen'; target?: string };
type Choice = HealingChoice & { name: string; preview: HealingPreview | AssimilationAdjustment };
const pct = (amount: number) => printText(bodyPercent(amount).replace(/\.0%$/, '%'));

/** Keep separate legacy balances individually identifiable, including when
 * there is also a balance with no recorded origin at all. */
function healingSourceName(id: string): string {
  const known = (key: string) => R100_NATIVE_WORLDS.some(w => w.id === key);
  if (id === 'unattributed' || known(id)) return sourceName(id);
  const retired = Object.keys(gameState.getAssimilationSources().worlds).filter(key => !known(key)).sort();
  return retired.length > 1 ? '旧来源 ' + (retired.indexOf(id) + 1) : '旧来源';
}

/** The list chooses an intervention. Only the game state can choose a primary. */
export function healingChoices(): Choice[] {
  const offer = gameState.getAssimilationOpportunity();
  const broad: Choice = { action: 'broad', name: '广谱疗愈', preview: getHealingPreview() };
  if (!offer) return [broad];
  const sources = gameState.getAssimilationSources();
  const targets = Object.keys(sources.worlds).sort((a, b) => sourcePoints(sources, b) - sourcePoints(sources, a));
  if (sources.unattributed > 1e-8) targets.push('unattributed');
  const choices: Choice[] = [];
  if (offer.searches >= 2) choices.push({
    action: 'deepen', name: '深化 · ' + sourceName(offer.worldId), preview: getAssimilationAdjustment('deepen'),
  });
  for (const target of targets) {
    choices.push({ action: 'target', target, name: '疗愈 · ' + healingSourceName(target), preview: getAssimilationAdjustment('target', target) });
  }
  return [...choices, broad];
}

function reasonText(reason: Choice['preview']['reason'], required: number) {
  switch (reason) {
    case 'unaffected': return '在同一趟裂隙中首次搜完两处，就会获得当地的同化。';
    case 'purifier-damaged': return `净化器受损。请先修到 ${required} 点完整度。`;
    case 'pending-save': return '上次进度尚未保存，请先重试。';
    case 'full': return '同化已满。先疗愈，才能继续深化。';
    case 'impact-skipped': return '本次归返免受冲击，无法定向疗愈。';
    case 'insufficient-searches': return '搜完两处并带回薪柴，才能深化同化。';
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

/** A secondary source can grow or shrink without any change to the active
 * effects. Tell the player when the action only frees or occupies space. */
function consequences(choice: Choice): string[] {
  const p = choice.preview;
  const old = gameState.getAssimilationPrimary();
  const home = p.primary;
  if (!home && p.candidates.length > 1) return [p.candidates.map(sourceName).join('、') + '并列。', '确认时等概率随机选定主源。'];
  if (!home) return old ? ['主源消失。', '同源适应和异源排斥一同消失。'] : ['没有主源，行动能力不变。'];
  const id = sourceName(home);
  const prior = gameState.getAssimilationSources();
  if (home !== old) return [id + '将成为主源。', old ? '回到' + sourceName(old) + '将受到排斥。' : '前往其他裂隙会受到排斥。'];
  if (Math.abs(sourcePoints(prior, home) - sourcePoints(p.sources, home)) < 1e-8)
    return [id + '仍是主源，行动能力不变。', choice.action === 'deepen' ? '这次深化会占用同化空间。' : '这次疗愈会腾出同化空间。'];
  const before = resolvePrimaryAssimilation(prior, old, home);
  const after = resolvePrimaryAssimilation(p.sources, home, home);
  const away = R100_WORLD_SELECTION_POLICY.departureWorlds.find(x => x !== home)!;
  const danger = resolvePrimaryAssimilation(p.sources, home, away).lethal;
  const gain = after.points > before.points;
  const local = after.friendly ? id + '的污染物不会攻击你。'
    : before.friendly ? id + '的污染物将重新攻击你。'
    : '在' + id + (gain ? '，你更难被发现。' : '，你更容易被发现。');
  const foreign = danger ? '进入其他裂隙可能致命。'
    : gain ? '在其他裂隙，行动更慢，受伤更重。' : '在其他裂隙，行动更快，受伤更轻。';
  return [local, foreign];
}

function summary(choice: Choice, broad: HealingPreview) {
  const p = choice.preview;
  const target = 'worldId' in p ? p.worldId : null;
  const from = target ? sourcePoints(gameState.getAssimilationSources(), target) : broad.assimilationBefore;
  const to = !p.available ? from : target ? sourcePoints(p.sources, target) : broad.assimilationAfter;
  const primary = target && gameState.getAssimilationPrimary() === target;
  const name = target ? healingSourceName(target) : '总同化';
  const label = broad.assimilationBefore === 0 && !p.available ? '尚未同化' : name;
  const advice = p.available ? consequences(choice).map(line => `<p>${printText(line)}</p>`).join('')
    : `<p data-healing-reason>${reasonText(p.reason, broad.requiredPurifierHp)}</p>`;
  return `<div class="healing-preview" data-direction="${to > from ? 'deepen' : 'heal'}">
    <h3>${printText(label)}${primary ? '<small>主源</small>' : ''}</h3>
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
  const worlds = [...new Set([...Object.keys(prior.worlds), ...Object.keys(next.worlds)])]
    .sort((a, b) => sourcePoints(prior, b) - sourcePoints(prior, a));
  if (prior.unattributed > 1e-8) worlds.push('unattributed');
  const row = (label: string, from: string, to: string, css = '') =>
    `<div class="stat-row ${css}"><span>${printText(label)}</span><span>${from && from !== to ? from + ' → ' : ''}${to}</span></div>`;
  const composition = worlds.map(id => row(healingSourceName(id) + (primary === id ? ' · 主源' : ''),
    pct(sourcePoints(prior, id)), pct(sourcePoints(next, id)), 'healing-source')).join('');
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
    facts.push('<p>最高占比并列，确认后等概率随机选定一个主源。</p>');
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
  return `<div class="healing-effects"><h4>${p.available ? '调整后' : '当前状态'}</h4>${total}${composition}${facts.join('')}</div>`;
}

export function healingReadout(choices: Choice[], index: number, enabled: boolean, expanded: boolean) {
  const offer = gameState.getAssimilationOpportunity();
  const route = gameState.getAssimilationRoute();
  const heading = route.remaining === 0 ? '随机去向 · ' + sourceName(route.worldId) : offer ? '本次归返' : '调整同化';
  const broad = choices[choices.length - 1]!.preview as HealingPreview;
  const selected = choices[index]!;
  const action = { broad: '广谱疗愈', deepen: '深化同化', target: '定向疗愈' }[selected.action];
  const options = choices.map((item, i) =>
    `<button type="button" class="upgrade-card healing-choice${i === index ? ' card-selected' : ''}"
      data-healing-action="${item.action}" data-healing-index="${i}" ${item.target ? 'data-healing-source="' + printText(item.target) + '"' : ''}
      aria-pressed="${i === index}" data-available="${item.preview.available}">
        <span>${printText(item.name)}</span>${item.preview.available ? '' : '<span class="healing-locked">暂不可用</span>'}
    </button>`).join('');
  // A return receipt can exist without a usable action (one search and
  // nothing to heal, or full capacity on an exempt return). Repair is allowed.
  const opportunity = choices.some(item => item.action !== 'broad'
    && (item.preview.available || item.preview.reason === 'purifier-damaged'));
  const note = !offer ? '搜完两处并带回薪柴，可在这里深化当地同化。'
    : !opportunity ? (offer.searches < 2 ? '本趟只搜了一处，无法深化。' : '本趟归返免受冲击。')
    : selected.action === 'broad' ? '广谱疗愈会推进潮汐与供奉。' : '本次机会仅在下次出发前有效。';
  // The price stays on screen when the player opens details or changes focus.
  const price = selected.action === 'broad'
    ? `<strong>净化点承受一次冲击</strong><span>薪柴 0</span><span>${opportunity ? '本次归返机会失效' : '潮汐与供奉推进'}</span>`
    : '<strong>归返机会 1 次</strong><span>薪柴 0</span><span>无额外冲击</span>';
  return `<div class="healing-content">
    <div class="healing-face scroll-area">
      <div class="growth-category">${printText(heading)}</div>
      ${options}
      <p class="healing-terms">${note}</p>
    </div>
    <div class="decision-aside readout-detail" aria-live="polite">
      ${expanded ? details(selected, broad) : summary(selected, broad)}
    </div>
  </div>
  <div class="key-hint-bar">
    <div class="healing-price" role="status" data-action="${selected.action}" id="healing-price"><span>本次消耗</span>${price}</div>
    <button type="button" class="paper-tab" id="healing-confirm-btn" aria-describedby="healing-price" ${enabled && selected.preview.available ? '' : 'disabled'}><kbd>Enter</kbd> ${action}</button>
    ${choices.length > 1 ? '<span><kbd>↑ ↓</kbd> 选择</span>' : ''}
    <button type="button" id="healing-details" aria-expanded="${expanded}"><kbd>V</kbd> ${expanded ? '收起' : '详情'}</button>
    <button type="button" id="growth-close-btn"><kbd>Esc</kbd> ${expanded ? '返回' : '保留并离开'}</button>
  </div>`;
}
