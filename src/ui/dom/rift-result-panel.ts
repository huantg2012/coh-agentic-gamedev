import { getContaminantQualityName, supportsContaminantQuality } from '@/systems/contaminant-quality';
import type { ContaminantQuality } from '@/types/game-types';
/**
 * RiftResultPanel - DOM overlay for the rift sortie result (extraction / death).
 *
 * B-class world-in-terminal (ui-art-overhaul.md v2 §A0 #4): a device readout
 * report, visually of a piece with the impact result panel (#13). Replaces the
 * old centered Phaser Text version (V-A5-2, "结算面板仍是 Phaser Text").
 *
 * Pure presentation: RiftScene/HUD own the R-key restart binding, this module
 * only renders what happened.
 */

import type { ContaminantRarity, ContaminantType } from '@/types/game-types';
import { getDefenseName, getToolName } from '@/ui/contaminant-names';
import { getDomUiRoot, injectPanelStyles } from './panel-styles';
import type { RunPassiveReceiptView } from '@/systems/run-passive-receipt';
import { pickAtmosphere } from '@/narrative/atmosphere';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RiftResultData {
  survived: boolean;
  abandoned?: boolean;
  /** Explicit DEV destination; production retains its ordinary base return. */
  returnLabel?: '返回净化点' | '返回配置';
  kindlingGained: number;
  killCount: number;
  peakChaos: number;
  elapsedMs: number;
  /** Every contaminant picked up this sortie, in pickup order. */
  acquired: readonly { type: ContaminantType; rarity: ContaminantRarity; quality?: ContaminantQuality; publicName?: string; icon?: string }[];
  /** Passive tool trigger counts this sortie, keyed by contaminant type. */
  weapons?: readonly string[];
  equipment?: readonly { name: string; icon?: string }[];
  passiveTriggers: ReadonlyMap<ContaminantType, number>;
  passiveCompanions?: readonly RunPassiveReceiptView[];
}

// Same rarity ramp as loadout/defense/status/impact panels (Degree not Kind,
// ui-art-overhaul.md §A2) - kept local here rather than importing one of those
// panel modules, since none of them exports it as a shared constant yet.
const RARITY_STARS: Record<ContaminantRarity, string> = {
  common: '★',
  fine: '★★',
  rare: '★★★',
};
const RARITY_COLORS: Record<ContaminantRarity, string> = {
  common: '#8a8f96',
  fine: '#729887',
  rare: '#9bb3a2',
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let panel: HTMLDivElement | null = null;
let continueCallback: (() => boolean | void) | null = null;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const riftResultPanel = {
  isOpen(): boolean {
    return panel !== null;
  },

  show(data: RiftResultData, onContinue?: () => boolean | void): void {
    if (panel) destroyPanel();
    injectPanelStyles();

    panel = document.createElement('div');
    panel.id = 'rift-result-panel';
    panel.dataset.outcome = data.survived ? 'return' : 'lost';
    panel.className = 'game-panel crt-stack scene-menu scene-menu-result';
    panel.style.zIndex = '1001';
    continueCallback = onContinue ?? null;

    const root = getDomUiRoot();
    const backdrop = document.createElement('div');
    backdrop.className = 'game-panel-backdrop scene-menu-backdrop scene-menu-compact-backdrop';
    backdrop.id = 'rift-result-backdrop';
    root.appendChild(backdrop);

    const titleText = data.abandoned ? '放弃本趟' : data.survived ? '撤离成功' : '阵亡';
    const elapsedS = Math.round(data.elapsedMs / 1000);
    const peak = Math.round(data.peakChaos);
    const equipment = data.equipment ?? data.weapons?.map(name => ({ name, icon: undefined })) ?? [];
    const returned = data.acquired.length + equipment.length;

    let html = `<div class="panel-title">${titleText}</div><div class="scroll-area">
      <div class="readout-note" data-result-narration></div>
      ${data.survived ? '' : '<div class="readout-note">本次出击结束。带入的装备与沿途所得全部遗失。</div>'}
      <div class="readout-hero"><span class="readout-label">带回薪柴</span>
        <strong style="color:#b29a73">${data.kindlingGained}</strong>
      </div>`;

    html += `<div class="stat-grid" style="margin-bottom:8px;">
      <div class="stat-row"><span class="stat-label">带回物件</span><span class="stat-value">${returned}</span></div>
      <div class="stat-row"><span class="stat-label">击杀</span><span class="stat-value">${data.killCount}</span></div>
      <div class="stat-row"><span class="stat-label">峰值混乱</span><span class="stat-value">${peak}</span></div>
      <div class="stat-row"><span class="stat-label">用时</span><span class="stat-value">${elapsedS}s</span></div>
    </div>`;

    if (data.acquired.length > 0) {
      html += `<div class="separator"></div>`;
      html += `<div class="section-title">带回污染物</div>`;
      html += `<div class="tile-grid">`;
      for (const c of data.acquired) {
        const name = c.publicName ?? getDefenseName(c.type);
        const color = supportsContaminantQuality(c.type) ? '#a3b3a0' : RARITY_COLORS[c.rarity];
        const stars = supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : RARITY_STARS[c.rarity];
        html += `<span class="pill" style="color:${color};">${c.icon ? `<img src="${c.icon}" width="24" height="24" alt="" style="object-fit:contain">` : ''}${name} ${stars}</span>`;
      }
      html += `</div>`;
    }

    if (equipment.length) {
      html += `<div class="section-title">带回装备</div><div class="tile-grid">`;
      for (const { name, icon } of equipment) html += `<span class="pill">${icon ? `<img src="${icon}" width="24" height="24" alt="" style="object-fit:contain">` : ''}${name.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))}</span>`;
      html += `</div>`;
    }
    if (returned > 0) html += '<div class="readout-note">把新物件放上供奉台。供奉完成后，可在临行时装配。</div>';
    if (data.passiveTriggers.size > 0) {
      html += `<div class="section-title">被动触发</div>`;
      html += `<div class="tile-grid">`;
      for (const [type, count] of data.passiveTriggers) {
        html += `<span class="pill">${getToolName(type)} x${count}</span>`;
      }
      html += `</div>`;
    }
    if (data.passiveCompanions?.length) {
      html += `<div class="section-title">本趟伴随</div><div class="readout-note">整趟生效</div><div class="tile-grid">`;
      for (const companion of data.passiveCompanions) {
        const text = `${companion.name} · ${companion.effect} · ${companion.consumption}`;
        html += `<span class="pill">${text.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!))}</span>`;
      }
      html += `</div>`;
    }

    html += `</div><div class="key-hint-bar">
      ${continueCallback ? '<button class="action-btn" id="rift-result-continue">' : '<span>'}
      <span class="key">R</span> ${data.returnLabel ?? '返回净化点'}
      ${continueCallback ? '</button>' : '</span>'}
    </div>`;

    panel.innerHTML = html;
    const hasReturns = data.kindlingGained > 0 || returned > 0;
    panel.querySelector('[data-result-narration]')!.textContent = pickAtmosphere(data.abandoned ? 'result.abandon'
      : !data.survived ? 'result.death' : hasReturns ? 'result.return' : 'result.empty');
    panel.querySelector('#rift-result-continue')?.addEventListener('click', () => {
      const callback = continueCallback;
      if (callback?.() !== false) destroyPanel();
    });
    root.appendChild(panel);
  },

  close(): void {
    destroyPanel();
  },

  destroy(): void {
    destroyPanel();
  },
};

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

function destroyPanel(): void {
  continueCallback = null;
  if (panel) {
    panel.remove();
    panel = null;
  }
  document.getElementById('rift-result-backdrop')?.remove();
}
