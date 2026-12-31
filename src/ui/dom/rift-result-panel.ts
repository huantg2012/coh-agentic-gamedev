import { getContaminantQualityName, supportsContaminantQuality } from '@/systems/contaminant-quality';
import type { ContaminantQuality, ContaminantRarity, ContaminantType } from '@/types/game-types';
import { getDefenseName, getRarityName, getToolName } from '@/ui/contaminant-names';
import { fieldLossNotice } from '@/ui/return-copy';
import { createGamePanel, getDomUiRoot } from './panel-styles';
import type { RunPassiveReceiptView } from '@/systems/run-passive-receipt';
import { pickAtmosphere } from '@/narrative/atmosphere';
import { printText } from './print-text';
import { bindReportScroll } from './report-scroll';
import { gameState } from '@/managers/game-state';
import { isImpactExempt } from '@/systems/impact-system';
import { ASSIMILATION_MAX } from '@/systems/assimilation-system';
import { bodyPercent, primaryName, sourceName } from '../assimilation-readout';

import { kitList, recap, bindRecap, gradeSealHtml } from './gear-receipt';

export interface RiftResultData {
  gearReport?: import('@/systems/arsenal/events').GearReport;
  belongings?: readonly import('@/systems/arsenal/manifest').Belonging[];
  survived: boolean;
  abandoned?: boolean;
  /** Explicit DEV destination; production retains its ordinary base return. */
  returnLabel?: '返回净化点' | '返回配置' | '返回工坊';
  kindlingGained: number;
  killCount: number;
  peakChaos: number;
  elapsedMs: number;
  /** Contaminants returned by the settled run, in receipt order. */
  acquired: readonly {
    type: ContaminantType;
    rarity: ContaminantRarity;
    quality?: ContaminantQuality;
    publicName?: string;
    icon?: string;
  }[];
  weapons?: readonly string[];
  equipment?: readonly { name: string; icon?: string; qualityRank?: number }[];
  passiveTriggers: ReadonlyMap<ContaminantType, number>;
  passiveCompanions?: readonly RunPassiveReceiptView[];
}

let panel: HTMLDivElement | null = null;
let stopReading: (() => void) | null = null;

function cargoLine(name: string, icon?: string, quality?: string, qualityRank?: number) {
  return `<li>${icon ? `<img alt="" src="${printText(icon)}" width="37" height="37">` : ''}<span>${printText(name)}</span>
    ${quality ? `<small>${printText(quality)}</small>` : gradeSealHtml(qualityRank)}</li>`;
}

/** Read the still-unsettled trip. The return impact has not happened yet. */
function assimilationSummary(data: RiftResultData) {
  const trip = gameState.getAssimilationTrip();
  if (!trip || data.returnLabel === '返回配置') return '';
  const amount = gameState.getAssimilation();
  const source = sourceName(trip.worldId);
  const gain = amount - trip.before;
  const longStay = data.gearReport?.totals.assimilation;
  const changes: string[] = [];
  if (gain > 0) {
    if (longStay === undefined) changes.push('+' + bodyPercent(gain));
    else {
      if (gain - longStay > 1e-8) changes.push('首次深入 +' + bodyPercent(gain - longStay));
      if (longStay > 0) changes.push('满污停留 +' + bodyPercent(longStay));
    }
    if (!data.survived) changes.push('已保留');
  }
  let next = '';
  if (amount > 0) {
    const primary = gameState.getAssimilationPrimary();
    const body = '总同化 ' + bodyPercent(amount) + '　' + (primary ? '主源 ' : '')
      + primaryName(primary, gameState.getAssimilationSources());
    const earned = data.survived && data.kindlingGained > 0 && trip.searches > 0 && !isImpactExempt(gameState.getCycle(), 'return');
    next = body + (earned ? '　·　归返后可到培养藏查看定向疗愈' : gain ? '　·　可在培养藏查看与疗愈' : '');
  }
  if (!changes.length && !next && amount < ASSIMILATION_MAX && trip.searches === 1 && !gameState.hasAssimilationContact(trip.worldId)) {
    next = '下次在' + source + '搜完两处，就会留下当地的同化。';
  }
  if (!changes.length && !next) return '';
  const summary = changes.length ? '<strong>' + printText(source + '同化　' + changes.join('　')) + '</strong>' : '';
  return `<div class="result-assimilation">${summary}${next ? '<p>' + printText(next) + '</p>' : ''}</div>`;
}

function cargoDetails(data: RiftResultData, equipment: NonNullable<RiftResultData['equipment']>) {
  const lines: string[] = [];
  const addLines = (title: string, list: string[], wide = false) => {
    if (!list.length) return;
    lines.push(
      `<section><h3>${title}</h3><ul class="${wide ? 'receipt-long' : ''}">${list.join('')}</ul></section>`,
    );
  };
  addLines(
    '新带回污染物',
    data.acquired.map((item) =>
      cargoLine(
        item.publicName ?? getDefenseName(item.type),
        item.icon,
        supportsContaminantQuality(item.type) ? getContaminantQualityName(item) : getRarityName(item.rarity),
      ),
    ),
  );
  addLines(
    '新带回装备',
    equipment.map((item) => cargoLine(item.name, item.icon, undefined, item.qualityRank)),
  );
  if (data.belongings?.length) lines.push(kitList(data.belongings));
  if (data.acquired.length + equipment.length) lines.push('<p>新带回的物品需在净化点完成供奉。</p>');
  addLines(
    '被动触发',
    Array.from(data.passiveTriggers, ([type, count]) =>
      cargoLine(getToolName(type), undefined, `× ${count}`),
    ),
  );
  addLines(
    '全程生效',
    (data.passiveCompanions ?? []).map((c) =>
      cargoLine(c.name, undefined, `${c.effect} · ${c.consumption}`),
    ),
    true,
  );
  if (data.gearReport) return recap(data.gearReport, lines.join(''), data.belongings);
  return lines.length ? `<div class="scroll-area result-manifest"><div>${lines.join('')}</div></div>` : '';
}

/** R remains owned by the scene. Both routes honor its settlement guard. */
export const riftResultPanel = {
  isOpen(): boolean {
    return panel !== null;
  },
  show(data: RiftResultData, onContinue?: () => boolean | void): void {
    if (panel) destroyPanel();
    panel = createGamePanel('rift-result-panel');
    panel.dataset.outcome = data.survived ? 'return' : 'lost';
    panel.dataset.ending = data.abandoned ? 'abandon' : data.survived ? 'extract' : 'death';
    panel.setAttribute('aria-labelledby', 'rift-result-title');

    const root = getDomUiRoot();
    const backdrop = document.createElement('div');
    backdrop.id = 'rift-result-backdrop';
    backdrop.className = 'game-panel-backdrop';
    root.appendChild(backdrop);

    const title = data.abandoned ? '放弃本趟' : data.survived ? '撤离成功' : '阵亡';
    const equipment = data.equipment ?? data.weapons?.map((name) => ({ name })) ?? [];
    const returned = data.acquired.length + equipment.length;
    const hasReturns = data.kindlingGained > 0 || returned > 0;
    const narration = pickAtmosphere(
      data.abandoned
        ? 'result.abandon'
        : !data.survived
          ? 'result.death'
          : hasReturns
            ? 'result.return'
            : 'result.empty',
    );
    const action = `<span class="press-command"><kbd class="prompt-key">R</kbd>${data.returnLabel ?? '返回净化点'}</span>`;
    const stat = (name: string, value: number, suffix = '') =>
      `<span>${name}<b>${Math.round(value)}</b>${suffix}</span>`;
    panel.innerHTML = `<div class="result-story">
      <h2 class="panel-title" id="rift-result-title">${title}</h2>
      <p data-result-narration>${printText(narration)}</p>
      <div class="result-imprint" aria-hidden="true"></div>
      ${data.survived ? '' : '<p class="result-loss">' + fieldLossNotice('result') + '</p>'}
      <div class="result-totals" aria-label="本趟结算">
        ${stat('带回薪柴', data.kindlingGained)}${stat('新带回物件', returned)}${stat('击杀', data.killCount)}
        ${stat('峰值污染', data.peakChaos)}${stat('用时', data.elapsedMs / 1000, ' 秒')}
      </div>
      ${assimilationSummary(data)}
      ${cargoDetails(data, equipment)}
      <div class="result-actions">
        <span data-report-scroll hidden><kbd>↑ ↓</kbd> 翻阅</span>
        ${onContinue ? `<button type="button" id="rift-result-continue">${action}</button>` : action}
      </div>
    </div>`;
    panel.querySelector('#rift-result-continue')?.addEventListener('click', () => {
      if (onContinue?.() !== false) destroyPanel();
    });
    root.appendChild(panel);
    const stopTabs = bindRecap(panel),
      stopScroll = bindReportScroll(panel);
    stopReading = () => {
      stopTabs();
      stopScroll();
    };
  },
  close: destroyPanel,
  destroy: destroyPanel,
};

function destroyPanel(): void {
  stopReading?.();
  stopReading = null;
  panel?.remove();
  panel = null;
  document.getElementById('rift-result-backdrop')?.remove();
}
