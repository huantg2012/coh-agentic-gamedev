import { bodyPercent, exposurePreview, factorChange, primaryName, relationName, sourceName } from '../assimilation-readout';
import { metresText } from '@/config/rift-distance';
import { previewPrimary, projectSources } from '@/managers/assimilation-progress';
import { forecastPrimaryPatrolSight, forecastPrimarySight } from '@/systems/rift-sight';
import {
  ASSIMILATION_MAX, firstContactGain, POLLUTION_SATURATION, primaryCandidates, resolvePrimaryAssimilation,
} from '@/systems/assimilation-system';
import { isPollutionGrade } from '@/generation/world-study/pollution-grade';
import type { InventoryPanelSnapshot } from './inventory-panel';
import type { Projection } from '../arsenal-fitting';

function text<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, value = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = value;
  return node;
}

type Fitting = { resistancePercent: number; sight: number; trial: boolean; total?: Projection };

/** A rehearsal never draws a tie winner or consumes a first encounter. */
export function renderBodyReport(root: HTMLElement, snapshot: InventoryPanelSnapshot, full: Fitting, entry: Fitting = full) {
  const body = snapshot.physiology;
  if (!body?.reading) return;
  const { amount, sources } = body.reading;
  const { effect, composition } = body;
  const head = text('div', 'fit-identity fit-affinity');
  head.append(text('h4', '', '总同化　' + bodyPercent(amount)));
  const primary = effect?.primary;
  if (!primary) head.append(text('span', 'fit-word', '无主源'));
  root.append(head);
  if (sources.length) {
    const contributions = text('div', 'fit-sources');
    for (const { name, points, active } of sources) {
      const cell = text('span', 'fit-source', name + (active ? ' · 主源' : ''));
      cell.append(text('b', '', bodyPercent(points)));
      contributions.append(cell);
    }
    root.append(contributions);
  }
  if (!effect || !composition) return;
  if (primaryCandidates(composition).length > 1) root.append(text('p', 'fit-note', '最高来源并列，已等概率选定主源。'));
  const grade = snapshot.departureGrades?.selected;
  const fit = full.total;
  const blocked = fit?.error || (fit?.conflicts.length ? fit.conflicts[0] + '。请先停用一项冲突的效果。'
    : fit && fit.own > fit.capacity ? '这身行装超重了，请先卸下一些物品。' : '');
  if (blocked) {
    const reason = text('p', 'fit-cost', blocked);
    reason.setAttribute('role', 'status');
    root.append(text('h4', 'fit-sub', '暂时无法估算'), reason);
    return;
  }
  if (!isPollutionGrade(grade)) return;
  const controls = text('div', 'fit-options fit-exposure');
  const compare = text('section', 'fit-forecast');
  compare.setAttribute('aria-live', 'polite');
  compare.dataset.exposure = grade;
  const world = sourceName(effect.worldId);
  const forecast = (minutes: number) => {
    const { projected } = exposurePreview(amount, grade, full.resistancePercent, body.growthResistance ?? 0, minutes);
    const next = projectSources(composition, amount, projected, effect.worldId);
    const { primary: nextId, candidates } = previewPrimary(composition, effect.primary, next);
    const tied = !nextId && candidates.length > 1;
    const future = resolvePrimaryAssimilation(next, nextId, effect.worldId);
    for (const b of controls.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.value === String(minutes)));
    compare.replaceChildren();
    const heading = text('h4', 'fit-sub', world + (tied ? '' : ' · ' + relationName(future)));
    if (full.trial) heading.append(text('small', 'fit-note', '试装'));
    compare.append(heading);
    if (tied) {
      compare.append(text('p', 'fit-note', '预计同化 ' + bodyPercent(projected) + '。' +
        candidates.map(sourceName).join('、') + '并列，将等概率选定主源。'));
      return;
    }
    if (future.lethal) compare.append(text('p', 'fit-cost', '即使降档也会受到排斥。可回培养藏疗愈。'));
    const facts = text('dl', 'fit-specific');
    const add = (label: string, value: string) => facts.append(text('dt', '', label), text('dd', '', value));
    const pollution = minutes ? POLLUTION_SATURATION : body.opening?.pollution ?? 0;
    const gear = minutes ? full : entry;
    if (minutes) {
      add('预计同化', bodyPercent(projected));
      add('预计主源', primaryName(nextId, next));
    }
    add(minutes ? '满污视距' : '入场视距', metresText(forecastPrimarySight(grade, pollution, future, gear.sight, body.opening?.visionScale)));
    add('巡逻兵正面视距', future.friendly ? '友好，不主动攻击' : metresText(forecastPrimaryPatrolSight(grade, future)));
    if (future.relation !== 'neutral') add('移速', factorChange(future.speedFactor));
    if (future.relation === 'foreign') {
      add('污染增长', factorChange(future.pollutionFactor));
      add('敌人伤害', '×' + Number(future.damageFactor.toFixed(3)));
    }
    compare.append(facts);
    if (!minutes && body.firstContact && amount < ASSIMILATION_MAX) {
      const gain = firstContactGain(amount, entry.resistancePercent / 100, body.growthResistance ?? 0);
      compare.append(text('p', 'fit-note', '首次搜完两处，预计留下 ' + bodyPercent(gain) + ' 当地同化。'));
    } else if (amount >= ASSIMILATION_MAX) {
      compare.append(text('p', 'fit-note', '同化已满。疗愈后才能继续积累。'));
    } else if (minutes) compare.append(text('p', 'fit-note', '只计算在' + world + '满污停留的增长，已计入抗性。'));
    else compare.append(text('p', 'fit-note', '污染满后继续停留，会增加' + world + '的同化。'));
  };
  for (const minutes of [0, 1, 5, 10]) {
    if (minutes === 1) controls.append(text('span', 'fit-note', '满污后'));
    const b = text('button', 'fit-option', minutes ? minutes + ' 分钟' : '入场');
    b.type = 'button';
    b.value = String(minutes);
    b.addEventListener('click', () => forecast(minutes));
    controls.append(b);
  }
  forecast(0);
  root.append(controls, compare);
}
