import { catalog } from '@/systems/arsenal/catalog';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { stationPrint } from '@/art/station-print';
import { gameState, type ModuleType } from '@/managers/game-state';
import { MODULE_LABEL } from './module-labels';
import { printText } from './print-text';
import { gradeSealHtml } from './gear-receipt';
import { bodyPercent } from '../assimilation-readout';
import { bindReportScroll } from './report-scroll';
import type { ImpactDamageEntry, ForecastSeverity } from '@/systems/impact-system';
import { SEVERITY_LABEL } from '@/systems/impact-system';
import type { DefenseResult, SlotDisclosure } from '@/systems/defense-engine';
import type { PhaseChangeInfo } from '@/systems/tide-system';
import type { ContaminantType } from '@/types/game-types';
import { getDefenseName, getToolName } from '@/ui/contaminant-names';
import { describeSideEffectBody } from '@/ui/side-effect-labels';
import { createGamePanel, getDomUiRoot } from './panel-styles';
import { audioManager } from '@/managers/audio-manager';
import { pickAtmosphere } from '@/narrative/atmosphere';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Charge change data for a single defense slot. Display name is derived from
 *  `type` via `getDefenseName` (CLAUDE.md 策划数据源规则) — not carried here, so
 *  there is no local copy that can drift from the CSV. */
export interface ChargeChangeEntry {
  slotIndex: number;
  itemId?: string;
  type: ContaminantType | null;
  weaponDefinitionId?: string;
  qualityRank?: number;
  before: number;
  after: number;
  threshold: number;
  transformed: boolean;
  publicName?: string;
  publicIcon?: string;
  revealedName?: string;
  revealedSummary?: string;
  revealedIcon?: string;
  revealedInert?: boolean;
  revealedSlot?: 'active' | 'passive' | null;
  revealedUses?: number;
  revealedPerTrip?: boolean;
  /** Integer tenths, matching the public inventory projection. */
  revealedWeight?: number;
}

export interface ImpactPanelOptions {
  healing?: { before: number; after: number; primary?: string };
  /** First return still has a report, but no impact, defense use or offering charge. */
  firstReturnExempt?: boolean;
  /** An earned opportunity is distinct from meeting the purifier HP threshold. */
  returnTreatment?: string;
  chargeChanges?: readonly ChargeChangeEntry[];
  /** Full defense-engine output for this impact (undefined = no defense slots active). */
  defenseResult?: DefenseResult;
  /** Per-module damage before defense reduction — only meaningful alongside `defenseResult`. */
  baseDamagePerModule?: Record<string, number>;
  /** The forecast the player saw before this impact happened (may be misreported/blurred). */
  forecastPrediction?: {
    targetId: string;
    severity: ForecastSeverity;
    targetCertain?: boolean;
    severityCertain?: boolean;
  } | null;
  /** Ground truth for this impact, to compare against the prediction above. */
  actualPrimaryModuleId?: string;
  actualSeverity?: ForecastSeverity;
  /** Merged in per D5 — replaces the separate tide-phase overlay that used to chain
   *  after this panel closed. */
  phaseChange?: PhaseChangeInfo | null;
  /** Merged in per D5 — replaces the separate stability-milestone overlay for the
   *  specific milestone crossed by this return trip's extraction bonus. */
  stabilityMilestoneMessage?: string | null;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let panel: HTMLDivElement | null = null;
let onDoneCallback: (() => void) | null = null;

let stopReading: (() => void) | null = null;
const MODULE_LABELS: Readonly<Record<string, string>> = MODULE_LABEL;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const impactResultPanel = {
  isOpen(): boolean {
    return panel !== null;
  },

  /** Show the impact result. Calls onDone when the user dismisses the panel. */
  show(
    damages: readonly ImpactDamageEntry[],
    intensity: number,
    onDone: () => void,
    options: ImpactPanelOptions = {},
  ): void {
    if (panel) destroyPanel();

    onDoneCallback = onDone;
    panel = createGamePanel('impact-result-panel');
    panel.setAttribute('aria-labelledby', 'impact-heading');

    const root = getDomUiRoot();
    const backdrop = document.createElement('div');
    backdrop.className = 'game-panel-backdrop';
    backdrop.id = 'impact-backdrop';
    root.appendChild(backdrop);

    panel.innerHTML = buildHtml(damages, intensity, options);
    if (!options.firstReturnExempt) {
      const note = document.createElement('div');
      note.className = 'readout-note';
      note.dataset.impactNarration = '';
      // Only damage that actually occurred may claim something broke this return.
      note.textContent = pickAtmosphere(
        damages.some((entry) => entry.damage > 0 && entry.newHp <= 0)
          ? 'impact.broken'
          : damages.some((entry) => entry.damage > 0)
            ? 'impact.damaged'
            : 'impact.held',
      );
      panel.querySelector('.panel-heading')?.append(note);
    }
    root.appendChild(panel);
    stopReading = bindReportScroll(panel);

    // Wire close button click
    panel.querySelector('#impact-close-btn')?.addEventListener('click', dismiss);

    // Enter/Esc both close — the button text implies Enter, so Enter must actually
    // work (IA §S8 called this out: "按钮文案暗示回车，绑定却没有").
    document.addEventListener('keydown', onKeyDown);
    audioManager.playSFX('sfx-ui-open');
  },

  close(): void {
    dismiss();
  },

  destroy(): void {
    destroyPanel();
  },
};

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function chargeLine(c: ChargeChangeEntry): string {
  const publicName =
    c.publicName ??
    (c.weaponDefinitionId
      ? (catalog[c.weaponDefinitionId]?.name ?? WEAPON_DATA[c.weaponDefinitionId]?.name ?? '武器')
      : c.type
        ? getDefenseName(c.type)
        : '物件');
  const name = printText(publicName) + gradeSealHtml(c.qualityRank);
  const reveal = c.transformed ? (c.revealedName ?? (c.type ? getToolName(c.type) : publicName)) : null;
  const icon = (c.transformed && c.revealedIcon) || c.publicIcon;
  const details: string[] = [];
  if (c.transformed && c.revealedName) {
    if (c.revealedInert) {
      details.push('挂饰已解锁，系上后属性和异化同时生效。不占负重，原件可留存或丢弃。');
    } else {
      if (c.revealedSummary) details.push(printText(c.revealedSummary));
      if (c.revealedSlot) {
        details.push(
          (c.revealedSlot === 'passive' ? '被动' : '主动') +
            (c.revealedUses === undefined ? '' : ` ${c.revealedUses} ${c.revealedPerTrip ? '趟' : '次'}`),
        );
      }
      details.push('出发前可在行装里装配');
    }
    if (c.revealedWeight !== undefined) details.push(`重量 ${c.revealedWeight / 10}`);
  }
  return `<section class="impact-offering" data-slot="${c.slotIndex}">
    ${icon ? `<img src="${printText(icon)}" width="52" height="52" alt="">` : ''}
    <div>
      <div class="impact-line"><span>${name}</span><b>${c.before} → ${c.after} / ${c.threshold}</b></div>
      ${reveal ? `<p class="impact-unlock">供奉完成${reveal !== publicName ? ` · ${printText(reveal)}` : ''}</p>` : ''}
      ${details.length ? `<p class="readout-note">${details.join(' · ')}</p>` : ''}
    </div>
  </section>`;
}

function moduleDamage(d: ImpactDamageEntry, options: ImpactPanelOptions) {
  const { moduleId, damage, newHp } = d;
  const base = options.baseDamagePerModule?.[moduleId] ?? damage;
  // Impact entries snapshot the hit before any equalization or local heal.
  // Use the resolved module only where the receipt says this later step happened.
  const defense = options.defenseResult;
  const changed = defense?.healOut?.[moduleId] || defense?.stitchEqualization?.[moduleId];
  const finalHp = changed ? (gameState.getModule(moduleId)?.hp ?? newHp) : newHp;
  const max = gameState.getModuleMaxHp();
  const pct = (hp: number) => Math.min(100, Math.max(0, (hp / max) * 100));
  const change = finalHp - newHp;
  const detail = [
    base !== damage ? `基础损伤 ${base} → 实际损伤 ${damage}` : '',
    change ? `冲击后 ${newHp} · ${change > 0 ? '修复 +' : '转出 −'}${Math.abs(change)}` : '',
  ].filter(Boolean);
  return `<div class="dmg-row${finalHp <= 0 ? ' damaged' : ''}">
    <div class="dmg-numbers">
      <span>${printText(MODULE_LABELS[moduleId] ?? moduleId)}${finalHp <= 0 ? ' · 损毁' : ''}</span>
      <span>${damage || change ? `${newHp + damage} <i>→</i> <b>${finalHp}</b>` : `<b>${finalHp}</b> / ${max}`}</span>
      <span>${damage ? `损伤 <b>−${damage}</b>` : '未受损伤'}</span>
    </div>
    <div class="pbar-wrap" aria-hidden="true">
      ${damage ? `<div class="dmg-removed" style="width:${pct(newHp + damage)}%"></div>` : ''}
      <div class="dmg-resolved" style="width:${pct(finalHp)}%"></div>
    </div>
    ${detail.length ? `<p class="readout-note">${detail.join(' · ')}</p>` : ''}
  </div>`;
}

function defenseNotes(options: ImpactPanelOptions) {
  const result = options.defenseResult;
  if (!result) return '';
  const disclosures = result.slotDisclosures.map((sd) => {
    const name =
      options.chargeChanges?.find((c) => c.itemId === sd.contaminantId)?.publicName ??
      getDefenseName(sd.type);
    const facts = buildSlotFacts(sd).map(
      (f) =>
        `<span>${f.label} <b class="${f.tone}">${printText(f.value)}${printText(f.unit ?? '')}</b></span>`,
    );
    return `<div class="impact-line"><span>${printText(name)}</span><div>${facts.join(' · ')}</div></div>`;
  });
  const residue = result.sideEffects
    .map((e) => {
      const effect = describeSideEffectBody(e);
      if (!effect) return '';
      const name = e.source ? getDefenseName(e.source as ContaminantType) : '';
      return `<div class="impact-line"><span>${printText(name)}</span><span>${printText(effect)}${e.durationMs ? ` · ${e.durationMs / 1000} 秒` : ''}</span></div>`;
    })
    .join('');
  return `${disclosures.length ? `<h3>供奉效果</h3>${disclosures.join('')}` : ''}${residue ? `<h3>供奉带来的影响</h3>${residue}` : ''}`;
}

function buildHtml(damages: readonly ImpactDamageEntry[], intensity: number, options: ImpactPanelOptions) {
  const { firstReturnExempt: exempt, healing, actualSeverity: severity, phaseChange: phase } = options;
  const worst = damages.reduce<ImpactDamageEntry | undefined>(
    (current, entry) => (!current || entry.damage > current.damage ? entry : current),
    undefined,
  );
  const target = worst?.damage ? worst.moduleId : (options.actualPrimaryModuleId ?? 'CORE');
  const illustration = Object.prototype.hasOwnProperty.call(MODULE_LABELS, target)
    ? stationPrint(target as ModuleType)
    : '';
  const heading = healing ? '疗愈之后' : exempt ? '归来之后' : '冲击之后';
  const headline = exempt
    ? '首次归来，本次免受冲击'
    : worst?.damage
      ? `${printText(MODULE_LABELS[target] ?? target)}受损最重`
      : '本次冲击未造成损伤';
  const note = exempt
    ? '本次免受冲击，供奉进度不变。'
    : `冲击强度　${severity ? SEVERITY_LABEL[severity] + ' · ' : ''}平时的 ${Math.round(intensity * 100)}%`;
  const changes = options.chargeChanges ?? [];
  const charges = changes.length ? `<h3>供奉变化</h3>${changes.map(chargeLine).join('')}` : '';
  const prediction = exempt ? '' : buildForecastHtml(options);
  const notes = defenseNotes(options);
  const tide = phase
    ? `<h3>潮汐</h3><p class="${phase.to === 'crest' ? 'warn' : 'readout-copy'}">${buildPhaseChangeNotice(phase)}</p>`
    : '';
  const milestone = options.stabilityMilestoneMessage
    ? `<h3>稳定度</h3><p>${printText(options.stabilityMilestoneMessage)}</p>`
    : '';
  const treatment = options.returnTreatment
    ? `<h3>培养藏</h3><p class="readout-copy">${printText(options.returnTreatment)}</p>` : '';
  const journal = treatment + charges + notes + prediction + tide + milestone;
  return `<div class="panel-heading">
    <h2 class="panel-title" id="impact-heading">${heading}</h2>
  </div>
  <div class="impact-spread">
    <div class="impact-summary">
      <div class="impact-score">
        <span>${headline}</span>${worst?.damage ? `<strong>−${worst.damage}</strong>` : ''}
      </div>
      <p class="readout-note">${note}</p>
      <h3 class="readout-section">装置完整度</h3>
      ${damages.map((d) => moduleDamage(d, options)).join('')}
    </div>
    <div class="impact-leaf">
      <div class="scroll-area">
        <div class="impact-contents">
          ${
            healing
              ? `<h3>广谱疗愈 · 总同化</h3><div class="healed">${printText(bodyPercent(healing.before))} → ${printText(bodyPercent(healing.after))}</div>
            ${healing.primary ? '<p class="readout-copy">' + printText(healing.primary) + '</p>' : ''}
            <p class="readout-note">净化点已承受一次冲击。潮汐前进了一轮，供奉照常生效。</p>`
              : ''
          }
          ${!charges && !notes && !healing && !treatment ? illustration : ''}
          ${journal || (healing ? '' : `<p class="readout-copy">${exempt ? '三台装置维持原有的完整度。' : '本次没有供奉变化。'}</p>`)}
          ${exempt ? '<p class="readout-note">下次归来将承受冲击。可在泵堂查看预告，提前修复装置或放置供奉。</p>' : ''}
        </div>
      </div>
    </div>
  </div>
  <div class="key-hint-bar">
    <span data-report-scroll hidden><kbd>↑ ↓</kbd> 翻阅</span>
    <button type="button" id="impact-close-btn"><kbd>Enter</kbd> / <kbd>Esc</kbd> 合上</button>
  </div>`;
}

interface SlotFact {
  label: string;
  value: string;
  tone: string;
  unit?: string;
}

function buildSlotFacts(sd: SlotDisclosure): SlotFact[] {
  const facts: SlotFact[] = [];
  if (sd.expandNullified) {
    facts.push({ label: '效果', value: '挡下全部伤害', tone: 'help' });
  } else if (sd.scatterRedistributed) {
    facts.push({ label: '效果', value: '伤害均摊', tone: 'help' });
  } else if (sd.damageBlocked > 0) {
    facts.push({ label: '挡下', value: String(sd.damageBlocked), tone: 'help' });
  } else if (sd.type === 'expand') {
    facts.push({ label: '效果', value: '未生效', tone: 'warn' });
  }

  if (sd.kindlingGain > 0)
    facts.push({ label: '返还', value: String(sd.kindlingGain), tone: 'normal', unit: '薪柴' });
  if (sd.kindlingReturned)
    facts.push({ label: '返还', value: String(sd.kindlingReturned), tone: 'normal', unit: '薪柴' });
  if (sd.stabilityChange !== 0) {
    facts.push({
      label: '稳定度',
      value: `${sd.stabilityChange > 0 ? '+' : ''}${sd.stabilityChange}`,
      tone: 'normal',
    });
  }
  if (sd.upgradeDiscount > 0) {
    facts.push({ label: '改造折扣', value: `+${Math.round(sd.upgradeDiscount * 100)}%`, tone: 'help' });
  }
  if (sd.toolUseGrant) facts.push({ label: '随机工具', value: '次数+1', tone: 'help' });
  if (sd.moduleSwapTriggered) facts.push({ label: '效果', value: '装置交换了功能', tone: 'warn' });
  if (sd.transferredDamage)
    facts.push({
      label: '转移伤害',
      value: String(sd.transferredDamage),
      tone: 'help',
      unit: `至${MODULE_LABELS[sd.transferModuleId ?? ''] ?? ''}`,
    });
  if (sd.repairBonusHp)
    facts.push({ label: '下次有效注入', value: `至多+${sd.repairBonusHp}`, tone: 'help', unit: '完整度' });
  if (sd.equalizationAmount)
    facts.push({ label: '均摊', value: String(sd.equalizationAmount), tone: 'help' });
  if (sd.healAmount) {
    const moduleLabel = MODULE_LABELS[sd.healModuleId ?? ''] ?? sd.healModuleId ?? '';
    facts.push({ label: '修复', value: String(sd.healAmount), tone: 'help', unit: moduleLabel });
  }
  if (sd.bonusChargesGranted) {
    facts.push({ label: '其他槽', value: `+${sd.bonusChargesGranted}`, tone: 'help', unit: '冲击计数' });
  }
  if (sd.bonusDamageDealt) {
    const moduleLabel = MODULE_LABELS[sd.bonusDamageModuleId ?? ''] ?? sd.bonusDamageModuleId ?? '';
    facts.push({ label: '额外命中', value: `-${sd.bonusDamageDealt}`, tone: 'warn', unit: moduleLabel });
  }

  if (facts.length === 0) {
    facts.push({ label: '减伤', value: `${Math.round(sd.damageReductionPct * 100)}%`, tone: 'help' });
  }
  return facts;
}

function buildForecastHtml(options: ImpactPanelOptions): string {
  const predicted = options.forecastPrediction;
  const actualId = options.actualPrimaryModuleId;
  const actualSeverity = options.actualSeverity;
  if (!predicted || !actualId || !actualSeverity) return '';
  const name = (id: string) => printText(MODULE_LABELS[id] ?? id);
  const matched = predicted.targetId === actualId && predicted.severity === actualSeverity;
  return `<h3>${predicted.targetCertain === false || predicted.severityCertain === false ? '先前的推测' : '先前的预告'}</h3>
    <div class="impact-line"><span>${name(predicted.targetId)} · ${SEVERITY_LABEL[predicted.severity]}</span>
    <span class="${matched ? 'help' : 'warn'}">${matched ? '与预期相符' : `实际 ${name(actualId)} · ${SEVERITY_LABEL[actualSeverity]}`}</span></div>`;
}

function buildPhaseChangeNotice(info: PhaseChangeInfo) {
  if (info.to === 'crest') return '潮峰期。冲击强度维持峰值。';
  if (info.to === 'ebb') return '退潮期。压力暂缓。';
  return `第 ${info.newTideNumber} 潮。边界压力上升。`;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' || e.key === 'Enter') {
    e.stopPropagation();
    e.preventDefault();
    if (!e.repeat) dismiss();
  }
}

function dismiss(): void {
  if (!panel) return;
  audioManager.playSFX('sfx-ui-close');
  const cb = onDoneCallback;
  destroyPanel();
  cb?.();
}

function destroyPanel(): void {
  stopReading?.();
  stopReading = null;
  document.removeEventListener('keydown', onKeyDown);
  onDoneCallback = null;
  if (panel) {
    panel.remove();
    panel = null;
  }
  document.getElementById('impact-backdrop')?.remove();
}
