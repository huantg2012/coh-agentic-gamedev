/** Tide and supplies stay on the edges. The scene supplies one eligible target
 * to both the prompt and keyboard, and checks it again on pointer activation. */
import { bodyPercent, primaryName } from '../assimilation-readout';
import { printText } from './print-text';
import { gameState } from '@/managers/game-state';
import { impactSystem, SEVERITY_LABEL, type ForecastSeverity } from '@/systems/impact-system';
import { tideSystem } from '@/systems/tide-system';
import { FIRST_RETURN_NOTICE, nextReturnPreview } from '@/ui/return-copy';
import type { TidePhase } from '@/types/game-types';
import { getDomUiRoot, injectPanelStyles } from './panel-styles';

export type InteractionTargetType =
  | 'core'
  | 'storage'
  | 'purifier'
  | 'rift'
  | 'defense'
  | 'growth'
  | 'rest'
  | 'stand';
export interface InteractionTarget {
  type: InteractionTargetType;
  distance: number;
  approaching?: boolean;
  moduleData?: { hp: number; maxHp: number; effectPct: number };
}
const MODULE_LABEL: Record<string, string> = { CORE: '核心', STORAGE: '储藏', PURIFIER: '净化器' };
const TIDE_PHASE_LABEL: Record<TidePhase, string> = { rise: '涨潮', crest: '潮峰', ebb: '退潮' };
const ACTION_LABEL: Record<InteractionTargetType, string> = {
  core: '核心',
  storage: '储藏',
  purifier: '净化器',
  rift: '踏入裂隙',
  defense: '供奉',
  growth: '蜕变与疗愈',
  rest: '坐下',
  stand: '起身',
};

function ordinal(n: number): string {
  const digits = '零一二三四五六七八九';
  if (n < 10) return digits[n] ?? String(n);
  if (n >= 100) return String(n);
  return (n < 20 ? '' : digits[Math.floor(n / 10)]) + '十' + (n % 10 ? digits[n % 10] : '');
}

function forecastLine(
  label: string,
  targetId: string,
  severity: ForecastSeverity,
  targetCertain = true,
  severityCertain = true,
) {
  return `<div class="purif-readout-slot" data-grade="${severity}">
    <span>${label}</span><span>${MODULE_LABEL[targetId] ?? '未知'}${targetCertain ? '' : '？'}</span>
    <span>${SEVERITY_LABEL[severity]}${severityCertain ? '' : '？'}</span>
  </div>`;
}

function preview(target: InteractionTarget): string {
  if (target.type === 'rift') {
    const { exempt, forecast } = nextReturnPreview();
    if (exempt) return `第 1 次出击　·　${FIRST_RETURN_NOTICE}`;
    const intensity = forecast
      ? `　·　${forecast.severityCertain ? '预计' : '可能遭遇'}${SEVERITY_LABEL[forecast.severity]}冲击`
      : '';
    return `第 ${gameState.getCycle() + 1} 次出击${intensity}`;
  }
  if (target.type === 'growth' && gameState.getAssimilation() > 0) {
    const primary = gameState.getAssimilationPrimary();
    const name = primaryName(primary, gameState.getAssimilationSources());
    return printText('总同化 ' + bodyPercent(gameState.getAssimilation()) + '　·　' + (primary ? '主源 ' : '') + name);
  }
  const data = target.moduleData;
  if (!data) return '';
  const effect =
    target.type === 'core'
      ? `　污染累积速度 −${data.effectPct}%`
      : target.type === 'storage'
        ? `　薪柴收入 +${data.effectPct}%`
        : '';
  return `完整度　${data.hp} / ${data.maxHp}${effect}`;
}

export class PurificationHud {
  private hudEl: HTMLDivElement | null = null;
  private promptEl: HTMLDivElement | null = null;
  private promptVisible = true;
  private lastPrompt = '';
  private lastHud = '';
  private target: InteractionTargetType | null = null;

  create(onReport?: () => void, onInteract?: (target: InteractionTargetType) => void): void {
    this.destroy();
    injectPanelStyles();
    const root = getDomUiRoot();
    this.hudEl = document.createElement('div');
    this.hudEl.id = 'purif-hud';
    this.hudEl.innerHTML = `<div class="purif-hud-details"></div>
      <div class="purif-supplies"><div class="purif-hud-kindling">
      <img src="/assets/print/wood.svg" alt="">薪柴 <b></b></div>
      ${onReport ? '<button type="button" class="hud-report-entry" id="purif-report-entry" aria-label="打开存续报告（Tab）" aria-keyshortcuts="Tab"><kbd>Tab</kbd>存续报告</button>' : ''}</div>`;
    const report = this.hudEl.querySelector<HTMLButtonElement>('#purif-report-entry');
    report?.addEventListener('click', (event) => {
      event.stopPropagation();
      onReport?.();
    });
    this.promptEl = document.createElement('div');
    this.promptEl.id = 'purif-prompt';
    if (onInteract)
      this.promptEl.addEventListener('click', (event) => {
        if (
          this.target &&
          this.promptVisible &&
          event.target instanceof Element &&
          event.target.closest('button')
        ) {
          event.stopPropagation();
          onInteract(this.target);
        }
      });
    for (const control of [report, this.promptEl]) {
      control?.addEventListener('pointerdown', (event) => event.stopPropagation());
      for (const type of ['keydown', 'keyup'] as const)
        control?.addEventListener(type, (event) => {
          if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) event.stopPropagation();
        });
    }
    root.append(this.hudEl, this.promptEl);
    this.promptVisible = true;
    this.refresh();
    this.updatePrompt(null);
  }

  updatePrompt(target: InteractionTarget | null): void {
    if (!this.promptEl) return;
    const kind = target?.type ?? null;
    const detail = target && this.promptVisible ? preview(target) : '';
    const label = kind && (target?.approaching ? '取消休息' : ACTION_LABEL[kind]);
    const id = label + ':' + detail;
    if (!this.promptVisible || id === this.lastPrompt) return;
    this.lastPrompt = id;
    this.target = kind;
    this.promptEl.innerHTML = kind
      ? `<button type="button" class="purif-prompt-inner" aria-keyshortcuts="E">
      <strong class="press-command"><kbd>E</kbd>${label}</strong>
      ${detail ? `<span class="purif-preview">${detail}</span>` : ''}</button>`
      : `<div class="purif-prompt-hints"><kbd>WASD</kbd>移动<kbd>Shift</kbd>跑步<kbd>拖动</kbd>环视<kbd>滚轮</kbd>远近<kbd>Esc</kbd>记录</div>`;
  }

  refresh(): void {
    if (!this.hudEl) return;
    const reserve = String(gameState.getKindlingReserve());
    const count = this.hudEl.querySelector('b')!;
    if (count.textContent !== reserve) count.textContent = reserve;
    const tide = tideSystem.getState();
    const { exempt, forecast: next } = nextReturnPreview();
    const later = impactSystem.getForecastLookahead();
    const lines = `<img class="tide-print" alt="" src="/assets/print/tide.svg">
      <div><div class="tide-heading">第${ordinal(tide.tideNumber)}潮
      <span>${TIDE_PHASE_LABEL[tide.phase]}</span></div>
      ${exempt ? `<div class="purif-readout-slot"><span>${FIRST_RETURN_NOTICE}</span></div>` : ''}
      ${next ? forecastLine('下次归来', next.targetId, next.severity, next.targetCertain, next.severityCertain) : ''}
      ${later ? forecastLine('再下一轮', later.targetId, later.severity) : ''}</div>`;
    if (lines !== this.lastHud) {
      this.hudEl.querySelector('.purif-hud-details')!.innerHTML = lines;
      this.lastHud = lines;
    }
  }

  setPromptVisible(visible: boolean): void {
    if (!this.promptEl || this.promptVisible === visible) return;
    this.promptVisible = visible;
    this.promptEl.hidden = !visible;
  }

  setReportAvailable(available: boolean): void {
    const button = this.hudEl?.querySelector<HTMLButtonElement>('#purif-report-entry');
    if (button && button.disabled === available) button.disabled = !available;
  }

  setEntryVisible(visible: boolean): readonly HTMLElement[] {
    const elements: HTMLElement[] = [];
    for (const element of [this.hudEl, this.promptEl]) {
      if (!element) continue;
      element.style.visibility = visible ? '' : 'hidden';
      elements.push(element);
    }
    return elements;
  }

  destroy(): void {
    this.hudEl?.remove();
    this.hudEl = null;
    this.promptEl?.remove();
    this.promptEl = null;
    this.lastPrompt = this.lastHud = '';
    this.target = null;
  }
}
export const purificationHud = new PurificationHud();
