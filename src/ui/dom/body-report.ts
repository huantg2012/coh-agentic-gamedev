import { bodyPercent, exposurePreview } from '../assimilation-readout';
import { metresText } from '@/config/rift-distance';
import { forecastPatrolSight, forecastSight } from '@/systems/rift-sight';
import { POLLUTION_SATURATION } from '@/systems/assimilation-system';
import { POLLUTION_GRADES } from '@/generation/world-study/pollution-grade';
import type { InventoryPanelSnapshot } from './inventory-panel';
import type { Projection } from '../arsenal-fitting';

function text<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, value = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = value;
  return node;
}

/** Rehearse a longer stay from a detached fitting, never advance the run clock. */
export function renderBodyReport(
  root: HTMLElement, snapshot: InventoryPanelSnapshot,
  full: { resistancePercent: number; sight: number; trial: boolean; total?: Projection },
) {
  const body = snapshot.physiology;
  if (!body?.reading) return;
  const { amount, now, sources, cycles, after } = body.reading;
  const grades = snapshot.departureGrades;
  const grade = POLLUTION_GRADES.find(g => g === grades?.selected);
  const label = grades?.options.find(g => g.id === grade)?.label;
  const head = text('div', 'fit-identity');
  head.append(text('h4', '', '当前同化　' + bodyPercent(amount)));
  root.append(head, text('p', 'fit-note', '污染达到上限后，留得越久，同化越深。回到净化点，污染会消退，同化会留下。'));
  // Failing a trial leaves the rehearsal inventory unmodified. Do not label
  // projections of the previously worn items as projections of the trial.
  const fit = full.total;
  const blocked = fit?.error || (fit?.conflicts.length ? fit.conflicts[0] + '。请先停用一项冲突的效果。'
    : fit && fit.own > fit.capacity ? '这身行装超重了，请先卸下一些物品。' : '');
  if (blocked) {
    const reason = text('p', 'fit-cost', blocked);
    reason.setAttribute('role', 'status');
    root.append(text('h4', 'fit-sub', '暂时无法估算'), reason);
  } else if (grade && label) {
    const rangeAt = (value: number) => metresText(forecastSight(grade, POLLUTION_SATURATION, value,
      full.sight, body.opening?.visionScale));
    const patrolAt = (value: number) => metresText(forecastPatrolSight(grade, value));
    const controls = text('div', 'fit-options');
    controls.append(text('span', 'fit-note', '污染满后再留'));
    const compare = text('dl', 'fit-specific');
    compare.setAttribute('aria-live', 'polite');
    compare.dataset.exposure = grade;
    function forecast(minutes: number) {
      const preview = exposurePreview(amount, grade!, full.resistancePercent, body?.growthResistance ?? 0, minutes);
      for (const b of controls.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.value === String(minutes)));
      compare.replaceChildren();
      for (const [name, first, next] of [
        ['同化程度', bodyPercent(amount), bodyPercent(preview.projected)],
        ['污染满时的视距', rangeAt(amount), rangeAt(preview.projected)],
        ['巡逻兵正面视距', patrolAt(amount), patrolAt(preview.projected)],
        ['敌人察觉范围缩小', bodyPercent(100 - now.detection), bodyPercent(100 - preview.detection)],
      ] as const) {
        compare.append(text('dt', '', name), text('dd', '', first + ' → ' + next));
      }
    }
    for (const minutes of [1, 5, 10]) {
      const b = text('button', 'fit-option', minutes + ' 分钟');
      b.type = 'button';
      b.value = String(minutes);
      b.addEventListener('click', () => forecast(minutes));
      controls.append(b);
    }
    forecast(1);
    root.append(text('h4', 'fit-sub', label + ' · ' + (full.trial ? '试装估算' : '本趟估算')), controls, compare,
      text('p', 'fit-note', '已计入行装和自身抗性。以仍在巡逻、前方无遮挡的普通敌人为例。同化越深，你在雾中看得越远，敌人越难发现你。响声仍会惊动它们。'));
  }
  if (sources.length) {
    root.append(text('h4', 'fit-sub', '同化来自哪里'));
    const contributions = text('div', 'fit-sources');
    for (const { name, points } of sources) {
      const cell = text('span', 'fit-source', name);
      cell.append(text('b', '', bodyPercent(points)));
      contributions.append(cell);
    }
    root.append(contributions);
  }
  root.append(text('h4', 'fit-sub', '保留还是疗愈'), text('p', '', cycles
    ? '疗愈一次，同化可降到 ' + bodyPercent(after) + '。完全清除需要 ' + cycles + ' 次。每次疗愈，净化点都要承受一次冲击，适应能力也会减弱。'
    : '尚未同化。污染接近上限时，可以尽早撤离，或先用物品降低污染。'));
}
