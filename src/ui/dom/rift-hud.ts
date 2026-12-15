import { instrument, glyph } from './engraving';
import { commitEffects } from '@/core/commit-effects';
import { FieldReadout, pressureReadoutColor } from './rift-pressure-readout';
/**
 * RiftHud - DOM overlay for the rift scene (A-class world-in-device readout,
 * ui-art-overhaul.md v2 §A0 #2/#3/#4).
 *
 * Slice 5.5 playtest fix (人反馈 #1, "rift 场景看不到 HUD"): this used to be Phaser
 * Graphics/Text with `setScrollFactor(0)`, anchored in the `cam.width/zoomX`
 * (640x427) coordinate space. scrollFactor(0) does not exempt a game object from
 * the camera's zoom transform - zoom scales around the viewport centre, so at
 * ZOOM=1.5 every corner-anchored element (HP top-left, kindling top-right, tool
 * slots bottom-left, extract prompt bottom-centre) rendered outside the visible
 * viewport entirely (rift-scene.ts's own dev-overlay comment already documented
 * this exact Phaser behaviour for a different element - this HUD just hadn't been
 * moved onto the same fix yet). Moving the HUD into the DOM under `#dom-ui-root`
 * sidesteps the whole bug class: that root tracks the canvas's actual on-screen CSS
 * box directly (`panel-styles.ts` `bindDomUiRootToGame`), independent of whatever
 * the Phaser camera's zoom is doing - 1 declared px here is always 1 on-screen px.
 *
 * Content: HP (label+bar+value), chaos (label + 0–150 bar with 50/75/100 ticks +
 * number + separate stage caption), kindling, tool slots (key+name+uses),
 * active-effect lines, extract prompt, pickup/passive toasts, overflow veil.
 */

import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { GAME_CONSTANTS } from '@/config/constants';
import { eventBus } from '@/core/event-bus';
import { t } from '@/i18n';
import type { ContaminantType } from '@/types/game-types';
import { GameEvent } from '@/types/events';
import { getDomUiRoot, injectPanelStyles, showToastInline } from './panel-styles';

// ---------------------------------------------------------------------------
// Layout constants (DOM px, 960x640 logical canvas - ui-art-overhaul.md §A1
// "对齐规则": 1 DOM CSS px (声明值) ⇔ 1 Phaser 逻辑画布 px. The old Phaser HUD's
// coordinates were declared in the pre-zoom `cam.width/zoomX` space (640x427 at
// ZOOM=1.5), so every position/size below is the old value x1.5 to land on the
// same on-screen spot the design already specified.
// ---------------------------------------------------------------------------

const MARGIN = 12; // was BAR_MARGIN 8
const HEALTH_BAR_WIDTH = 144;
const CHAOS_BAR_WIDTH = 144;
const BAR_HEIGHT = 6;

const CHAOS_COLOR = '#1aad96';
const CHAOS_OVERFLOW_COLOR = '#2ae6c8';
const CHAOS_GAIN_PEAK = '#2ae6c8';
const CHAOS_OVERFLOW_GAIN_PEAK = '#3cffd4';
const CHAOS_GAIN_HOLD_MS = 80;
const CHAOS_GAIN_TOTAL_MS = 180;
const HEALTH_COLOR = '#f4be76';
const HEALTH_LOW_COLOR = '#fe7158';
const HEALTH_LOW_THRESHOLD = 0.25;
const KINDLING_COLOR = '#c4873a';
const TEXT_BRIGHT = '#fff3d7';
const TEXT_DIM = '#c1d5cb';
const NOISE_SVG =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.10  0 0 0 0 0.68  0 0 0 0 0.59  0 0 0 0.55 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")";

const PULSE_STYLE_ID = 'rift-hud-pulse-style';

/** Idempotent - same critical-pulse idiom as purification-hud.ts's
 *  `hud-critical-pulse` (alpha 0.6-1.0, 300ms cycle, ui-art-overhaul.md A6). Moving
 *  the pulse into CSS (vs. the old per-frame JS alpha write) means low-HP / chaos-
 *  overflow no longer need a per-frame update - they're driven by their own change
 *  events, same as every other readout here. */
function ensurePulseKeyframes(): void {
  if (document.getElementById(PULSE_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = PULSE_STYLE_ID;
  style.textContent = [
    '@keyframes rift-hud-pulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }',
    '@keyframes rift-overflow-jump {',
    '  0%, 76%, 100% { opacity: 0; }',
    '  80% { opacity: 1; }',
    '  84% { opacity: 0.12; }',
    '  88% { opacity: 0.55; }',
    '  93% { opacity: 0; }',
    '}',
  ].join('\n');
  document.head.appendChild(style);
}

/** 混乱 tier tag — thematic escalation words (world.md "渗透/侵蚀/临界"), not admin
 *  severity words. Mirrors `ChaosSystem.getStage()`'s thresholds without importing it
 *  (HUD only receives CHAOS_CHANGED's raw value over the bus). */
function chaosTierLabel(value: number): string {
  const C = GAME_CONSTANTS.CHAOS;
  if (value < C.THRESHOLD_1) return '稳定';
  if (value < C.THRESHOLD_2) return '渗透';
  if (value < C.THRESHOLD_3) return '侵蚀';
  return '临界';
}

/** Mix two locked teal hexes for the 80–180ms ease-out. No white. */
function lerpChaosHex(from: string, to: string, t: number): string {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

// ---------------------------------------------------------------------------
// RiftHud class
// ---------------------------------------------------------------------------

export interface ToolSlotInfo {
  /** Hotkey label ('Q'/'F'/'G') or '被动' for the passive slot. */
  label: string;
  /** Type id, used to match TOOL_USED payloads - never used for display. */
  type: ContaminantType;
  /** Display name, already resolved by the caller via `getToolName()`. */
  name: string;
  usesRemaining: number;
  isPassive: boolean;
}

/** A sortie-duration status effect line (IA S10 "生效中状态"). */
export interface RiftEquipmentSlot {
  slotId: string; itemId?: string; label: string; name: string; icon?: string; usesRemaining?: number; maxDurability?: number; isPassive?: boolean; perTrip?: boolean;
}

export interface ActiveEffectInfo {
  /** Pre-formatted line, e.g. "移速 -10%". Resolved by the caller, which owns the
   *  CSV source name and the effect-specific phrasing. */
  label: string;
  /** Effective current benefit, separate from the object name and remaining time. */
  value?: string;
  /** ms remaining; omitted = lasts the whole sortie (no countdown shown). */
  remainingMs?: number;
}

export interface HUDConfig {
  canExtract: () => boolean;
  isRunEnded: () => boolean;
  /** Sortie loadout slots (max 4: Q, F, G, Passive). Undefined if no loadout. */
  toolSlots?: ToolSlotInfo[];
  /** When true, [E] prompt is owned by LootSearchHud (search / extract). */
  suppressExtractPrompt?: boolean;
  onInventory?: () => void;
  /** null denotes the frozen legacy pollution protocol. */
  getAssimilation?: () => number | null;
}

export class RiftHud {
  private config!: HUDConfig;
  private active = false;

  // Root + status cluster (top-left): HP row, chaos row, active-effects lines
  private root: HTMLDivElement | null = null;
  private hpFill!: HTMLDivElement;
  private hpValue!: HTMLSpanElement;
  private hpStateEl!: HTMLSpanElement;
  private chaosFill!: HTMLDivElement;
  private chaosOverflowFill!: HTMLDivElement;
  private chaosValueEl!: HTMLSpanElement;
  private chaosStageEl!: HTMLSpanElement;
  private chaosLabelEl!: HTMLSpanElement;
  private overflowVeil!: HTMLDivElement;
  private overflowJump!: HTMLDivElement;
  private overflowGrain!: HTMLDivElement;
  private effectsEl!: HTMLDivElement;
  private lastEffectsString = '';

  private kindlingEl!: HTMLDivElement;
  private burdenEl!: HTMLButtonElement;
  private burdenValueEl!: HTMLSpanElement;
  private burdenReadout!: FieldReadout;
  private kindlingReadout!: FieldReadout;
  private assimilationReadout!: FieldReadout;
  private lastBurden = "";
  private assimilationEl!: HTMLDivElement;
  private assimilationValueEl!: HTMLSpanElement;
  private lastAssimilation: string | null = null;
  private extractPromptEl!: HTMLDivElement;
  private extractPromptVisible = false;
  private extractPromptSuppressed = false;

  // Tool slot display (bottom left)
  private toolSlotEl: HTMLDivElement | null = null;
  private toolSlotData: ToolSlotInfo[] = [];
  private equipmentData: readonly RiftEquipmentSlot[] = [];
  private equipmentSignature = "";

  // State
  private chaosValue = 0;
  private chaosOverflowing = false;
  private chaosGainGen = 0;
  private chaosGainRaf = 0;
  private healthCurrent = 0;
  private healthMax = 1;
  private healthFrac = 1;
  private kindling = 0;
  private activeEffects: ActiveEffectInfo[] = [];

  // Event references for cleanup
  private readonly onChaosChanged = (payload: { value: number; delta: number; rate: number }): void => {
    if (commitEffects.defer(() => this.onChaosChanged(payload))) return;
    this.chaosValue = payload.value;
    this.updateChaosBar();
    if (payload.delta > 0) this.playChaosGainAccent();
  };
  private readonly onHealthChanged = (payload: { current: number; max: number }): void => {
    if (commitEffects.defer(() => this.onHealthChanged(payload))) return;
    this.healthCurrent = payload.current;
    this.healthMax = payload.max;
    this.healthFrac = payload.max > 0 ? payload.current / payload.max : 0;
    this.updateHealthBar();
  };
  private readonly onKindlingCollected = (payload: { amount: number; total: number }): void => {
    if (commitEffects.defer(() => this.onKindlingCollected(payload))) return;
    if (!this.active) return;
    this.kindling = payload.total;
    this.updateKindlingText();
    this.showPickupFlash(payload.amount);
  };
  private readonly onToolUsed = (payload: { contaminantId: string; toolType: ContaminantType; usesLeft: number }): void => {
    if (commitEffects.defer(() => this.onToolUsed(payload))) return;
    const actual = this.equipmentData.find(slot => slot.itemId === payload.contaminantId);
    const definition = payload.toolType === 'catalog' ? undefined : CONTAMINANT_DATA[payload.toolType];
    // Consumption synchronously removes the last item before TOOL_USED is emitted.
    // Identity must therefore come from the event, not the now-empty equipment slot.
    if (definition?.toolType === 'passive') this.showPassiveFlash(actual?.name ?? definition.displayNameTool, payload.toolType);
    if (this.equipmentData.length) return;
    const slot = this.toolSlotData.find((s) => s.type === payload.toolType && s.usesRemaining > payload.usesLeft);
    if (slot) {
      slot.usesRemaining = payload.usesLeft;

    }
    this.updateToolSlotText();
  };

  create(config: HUDConfig): void {
    this.stopChaosGainAccent(false);
    ensurePulseKeyframes();
    this.config = config;
    this.active = true;
    this.equipmentData = []; this.equipmentSignature = "";
    this.chaosValue = 0;
    this.healthFrac = 1;
    this.healthCurrent = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.healthMax = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.kindling = 0;
    this.activeEffects = [];
    this.lastEffectsString = '';
    this.extractPromptVisible = false;
    this.extractPromptSuppressed = config.suppressExtractPrompt === true;
    this.toolSlotData = config.toolSlots ? config.toolSlots.map((s) => ({ ...s })) : [];

    injectPanelStyles();
    this.buildDom();
    this.updateHealthBar();
    this.updateChaosBar();
    this.updateKindlingText();
    this.refreshAssimilation();
    this.updateToolSlotText();

    eventBus.on(GameEvent.CHAOS_CHANGED, this.onChaosChanged);
    eventBus.on(GameEvent.PLAYER_HEALTH_CHANGED, this.onHealthChanged);
    eventBus.on(GameEvent.KINDLING_COLLECTED, this.onKindlingCollected);
    eventBus.on(GameEvent.TOOL_USED, this.onToolUsed);
  }

  /**
   * Sets the sortie-duration status effects (defense side-effects carried into this
   * sortie). Renders as a persistent HUD line for as long as they are active, not a
   * transient notification.
   */
  setBurden(weight: number, capacity: number): void {
    if (!this.burdenEl) return;
    const next = `${(weight / 10).toFixed(1)} / ${(capacity / 10).toFixed(1)}`;
    if (next === this.lastBurden) return;
    this.lastBurden = next;
    this.burdenEl.setAttribute('aria-label', `查看随身物品，负重 ${next}`);
    this.burdenReadout.set(next, [
      { text: (weight / 10).toFixed(1), color: pressureReadoutColor('burden', capacity > 0 ? weight / capacity : weight > 0 ? 1 : 0) },
      { text: ` / ${(capacity / 10).toFixed(1)}`, color: '#c6ccc0' },
    ]);
  }

  /** Read persistent body state only after the scene commits it. */
  refreshAssimilation(): void {
    if (!this.active || !this.assimilationEl) return;
    const assimilation = this.config.getAssimilation?.() ?? null;
    const text = assimilation === null ? null : `${assimilation.toFixed(1)}%`;
    if (text === this.lastAssimilation) return;
    this.lastAssimilation = text;
    this.assimilationEl.hidden = text === null;
    this.assimilationReadout.set(text ?? '', [{ text: text ?? '', color: pressureReadoutColor('assimilation', (assimilation ?? 0) / 100) }]);
  }

  setEquipment(slots: readonly RiftEquipmentSlot[]): void {
    const signature = JSON.stringify(slots);
    if (!this.root || signature === this.equipmentSignature) return;
    this.equipmentSignature = signature; this.equipmentData = slots;
    if (!this.toolSlotEl) { this.toolSlotEl = document.createElement('div'); this.toolSlotEl.id = 'rift-hud-tools'; this.toolSlotEl.className = 'device-plate'; this.root.append(this.toolSlotEl); }
    this.toolSlotEl.replaceChildren();
    for (const slot of slots) {
      const row = document.createElement('div'); row.className = `rift-equipment-row${slot.itemId ? '' : ' is-empty'}`; row.dataset.slotId = slot.slotId; row.dataset.itemId = slot.itemId ?? '';
      const icon = document.createElement('img'); if (slot.icon) icon.src = slot.icon; else icon.style.visibility = 'hidden'; icon.alt = '';
      const key = document.createElement('span'); key.className = 'rift-equipment-key'; key.textContent = slot.label;
      const name = document.createElement('span'); name.className = 'rift-equipment-name'; name.textContent = slot.name;
      const uses = document.createElement('span'); uses.className = 'rift-equipment-uses'; uses.textContent = slot.perTrip ? '本趟' : slot.usesRemaining === undefined ? '—' : slot.maxDurability !== undefined ? `${slot.usesRemaining}/${slot.maxDurability}` : String(slot.usesRemaining);
      row.append(icon, key, name, uses); row.setAttribute('aria-label', `${slot.label} ${slot.name}${slot.perTrip ? '，本趟生效' : slot.usesRemaining === undefined ? '' : slot.maxDurability !== undefined ? `，耐久度 ${slot.usesRemaining} / ${slot.maxDurability}` : `，剩余 ${slot.usesRemaining} 次`}`); this.toolSlotEl.append(row);
    }
  }

  setActiveEffects(effects: ActiveEffectInfo[]): void {
    this.activeEffects = effects.map((e) => ({ ...e }));
    this.renderEffectsText();
  }

  /** Called from scene update for extract-prompt visibility.
   *  Effect remainingMs is authoritative from `setActiveEffects` each frame
   *  (rift-scene merges defense residue + tool-system remaining). Do not tick
   *  remaining here — that would double-count against per-frame set. */
  update(_deltaMs: number): void {
    if (this.extractPromptSuppressed) {
      if (this.extractPromptVisible) {
        this.extractPromptVisible = false;
        this.extractPromptEl.style.display = 'none';
      }
      return;
    }
    const shouldShow = !this.config.isRunEnded() && this.config.canExtract();
    if (shouldShow !== this.extractPromptVisible) {
      this.extractPromptVisible = shouldShow;
      this.extractPromptEl.style.display = shouldShow ? 'block' : 'none';
    }
  }

  /** Hydrate committed numbers without pickup flashes, healing or threshold events. */
  restoreReadouts(value: { health: number; maxHealth: number; chaos: number; kindling: number }): void {
    this.healthCurrent = value.health; this.healthMax = value.maxHealth;
    this.healthFrac = value.maxHealth > 0 ? value.health / value.maxHealth : 0;
    this.chaosValue = value.chaos; this.kindling = value.kindling;
    this.updateHealthBar(); this.updateChaosBar(); this.updateKindlingText(); this.refreshAssimilation();
  }

  reset(): void {
    this.chaosValue = 0;
    this.healthFrac = 1;
    this.healthCurrent = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.healthMax = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.kindling = 0;
    this.activeEffects = [];
    this.lastEffectsString = '';
    this.updateChaosBar();
    this.updateHealthBar();
    this.updateKindlingText();
    this.refreshAssimilation();
    this.renderEffectsText();
    this.extractPromptVisible = false;
    this.extractPromptEl.style.display = 'none';
    this.stopChaosGainAccent(true);
  }

  destroy(): void {
    this.active = false;
    this.stopChaosGainAccent(false);
    eventBus.off(GameEvent.CHAOS_CHANGED, this.onChaosChanged);
    eventBus.off(GameEvent.PLAYER_HEALTH_CHANGED, this.onHealthChanged);
    eventBus.off(GameEvent.KINDLING_COLLECTED, this.onKindlingCollected);
    eventBus.off(GameEvent.TOOL_USED, this.onToolUsed);

    this.root?.remove();
    this.root = null;
    this.toolSlotEl = null;
  }

  // ------------------------------------------------------------------ internal

  private buildDom(): void {
    document.getElementById('rift-hud')?.remove();

    const root = document.createElement('div');
    root.id = 'rift-hud';
    const statusPlate = document.createElement('div');
    statusPlate.id = 'rift-hud-status';
    statusPlate.className = 'device-plate';
    const hpRow = document.createElement('div');
    hpRow.className = 'rift-readout-header';
    const hpLabel = document.createElement('span');
    hpLabel.textContent = t('hud.health.label');
    hpLabel.className = 'rift-hud-label';

    const hpBarWrap = document.createElement('div');
    hpBarWrap.className = 'field-gauge';
    hpBarWrap.style.cssText = `width:${HEALTH_BAR_WIDTH}px;height:${BAR_HEIGHT}px;background:#080a0c;border:0;position:relative;overflow:hidden;`;
    this.hpFill = document.createElement('div');
    this.hpFill.style.cssText = `height:100%;width:100%;background:${HEALTH_COLOR};`;
    hpBarWrap.appendChild(this.hpFill);

    this.hpValue = document.createElement('span');
    this.hpValue.className = 'rift-hud-value';

    hpRow.appendChild(hpLabel);
    hpRow.appendChild(this.hpValue);

    this.hpStateEl = document.createElement('span');
    this.hpStateEl.className = 'rift-hud-state';
    const chaosCluster = document.createElement('div');
    chaosCluster.id = 'rift-hud-chaos';
    chaosCluster.className = 'device-plate';
    const chaosRow = document.createElement('div');
    chaosRow.className = 'rift-readout-header';
    const chaosLabel = document.createElement('span');
    this.chaosLabelEl = chaosLabel;
    chaosLabel.textContent = '混乱';
    chaosLabel.className = 'rift-hud-label';

    const chaosBarWrap = document.createElement('div');
    chaosBarWrap.className = 'field-gauge';
    chaosBarWrap.style.cssText = `width:${CHAOS_BAR_WIDTH}px;height:${BAR_HEIGHT}px;background:#080a0c;border:0;position:relative;overflow:hidden;`;
    this.chaosFill = document.createElement('div');
    this.chaosFill.style.cssText = `position:absolute;left:0;top:0;height:100%;width:0;background:${CHAOS_COLOR};`;
    this.chaosOverflowFill = document.createElement('div');
    this.chaosOverflowFill.style.cssText = `position:absolute;top:0;height:100%;width:0;background:${CHAOS_OVERFLOW_COLOR};`;
    chaosBarWrap.appendChild(this.chaosFill);
    chaosBarWrap.appendChild(this.chaosOverflowFill);
    const cap = this.config.getAssimilation?.() != null ? GAME_CONSTANTS.CHAOS.MAX_VALUE : GAME_CONSTANTS.CHAOS.HARD_CAP;
    for (const mark of [GAME_CONSTANTS.CHAOS.THRESHOLD_1, GAME_CONSTANTS.CHAOS.THRESHOLD_2, GAME_CONSTANTS.CHAOS.THRESHOLD_3]) {
      const gate = mark === GAME_CONSTANTS.CHAOS.THRESHOLD_3;
      const tick = document.createElement('div');
      tick.style.cssText = [
        'position:absolute', 'top:0', 'bottom:0',
        `left:${(mark / cap) * 100}%`,
        `width:${gate ? 2 : 1}px`,
        `background:${gate ? '#8a8f96' : '#5a5f66'}`,
      ].join(';');
      chaosBarWrap.appendChild(tick);
    }

    this.chaosValueEl = document.createElement('span');
    this.chaosValueEl.className = 'rift-hud-value';

    chaosRow.appendChild(chaosLabel);
    chaosRow.appendChild(this.chaosValueEl);

    this.chaosStageEl = document.createElement('span');
    this.chaosStageEl.className = 'rift-hud-state';
    chaosCluster.appendChild(chaosRow);
    chaosCluster.appendChild(chaosBarWrap);
    chaosCluster.appendChild(this.chaosStageEl);
    this.effectsEl = document.createElement('div');
    this.effectsEl.id = 'rift-hud-effects';
    this.effectsEl.className = 'device-plate';
    statusPlate.appendChild(hpRow);
    statusPlate.appendChild(hpBarWrap);
    statusPlate.appendChild(this.hpStateEl);

    this.kindlingEl = document.createElement('div');
    this.kindlingEl.id = 'rift-hud-kindling';
    this.kindlingEl.className = 'device-plate';
    const kindlingLabel = document.createElement('span');
    kindlingLabel.textContent = t('hud.kindling.label');
    kindlingLabel.className = 'rift-hud-label';
    const kindlingValue = document.createElement('span');
    kindlingValue.className = 'rift-hud-value';
    this.kindlingReadout = new FieldReadout(kindlingValue);
    this.kindlingEl.insertAdjacentHTML('afterbegin',glyph('flame'));
    this.kindlingEl.appendChild(kindlingLabel);
    this.kindlingEl.appendChild(kindlingValue);
    this.burdenEl = document.createElement('button');
    this.burdenEl.type = 'button';
    this.burdenEl.className = 'hud-report-entry';
    this.burdenEl.setAttribute('aria-label', '查看负重与随身物品');
    this.burdenEl.setAttribute('aria-keyshortcuts', 'Tab');
    this.burdenEl.hidden = !this.config.onInventory;
    this.burdenEl.innerHTML = glyph('pack') + '<span>负重</span>';
    this.burdenValueEl = document.createElement('span');
    this.burdenValueEl.className = 'hud-entry-weight';
    this.burdenReadout = new FieldReadout(this.burdenValueEl);
    this.burdenEl.append(this.burdenValueEl);
    this.burdenEl.addEventListener('click', event => { event.stopPropagation(); if (!this.config.isRunEnded()) this.config.onInventory?.(); });
    for (const name of ['pointerdown', 'keydown', 'keyup'] as const) this.burdenEl.addEventListener(name, event => { if (!(event instanceof KeyboardEvent) || ['Enter', ' '].includes(event.key)) event.stopPropagation(); });
    this.burdenEl.id = 'rift-hud-burden';
    this.lastBurden = "";

    this.assimilationEl = document.createElement('div');
    this.assimilationEl.id = 'rift-hud-assimilation';
    this.assimilationEl.hidden = true;
    const assimilationLabel = document.createElement('span');
    assimilationLabel.className = 'rift-assimilation-label';
    assimilationLabel.textContent = '同化';
    this.assimilationValueEl = document.createElement('span');
    this.assimilationValueEl.className = 'rift-assimilation-value';
    this.assimilationReadout = new FieldReadout(this.assimilationValueEl);
    this.assimilationEl.insertAdjacentHTML('afterbegin',glyph('drop'));
    this.assimilationEl.append(assimilationLabel, this.assimilationValueEl);
    this.lastAssimilation = null;

    this.extractPromptEl = document.createElement('div');
    this.extractPromptEl.id = 'rift-extract-prompt';
    this.extractPromptEl.className = 'device-plate';
    this.extractPromptEl.innerHTML = '<kbd>E</kbd> 撤离';

    this.overflowVeil = document.createElement('div');
    this.overflowVeil.style.cssText = [
      'position:absolute', 'inset:0', 'pointer-events:none', 'opacity:0',
      'background:rgba(8,12,14,0.55)',
    ].join(';');
    this.overflowGrain = document.createElement('div');
    this.overflowGrain.style.cssText = [
      'position:absolute', 'inset:0', 'pointer-events:none', 'opacity:0',
      `background-image:${NOISE_SVG}`,
      'background-size:80px 80px',
    ].join(';');
    this.overflowJump = document.createElement('div');
    this.overflowJump.style.cssText = [
      'position:absolute', 'inset:0', 'pointer-events:none', 'opacity:0',
      'background:rgba(26,173,150,0.22)',
    ].join(';');

    root.appendChild(this.overflowVeil);
    root.appendChild(this.overflowGrain);
    root.appendChild(this.overflowJump);
    const statusStack = document.createElement('div');
    statusStack.id = 'rift-hud-status-stack';
    statusStack.innerHTML = instrument('heart');
    statusStack.append(statusPlate, chaosCluster, this.effectsEl);
    const resourceStack = document.createElement('div');
    resourceStack.id = 'rift-hud-resource-stack';
    resourceStack.append(this.kindlingEl, this.burdenEl, this.assimilationEl);
    root.append(statusStack, resourceStack);
    root.appendChild(this.extractPromptEl);

    // --- Tool slot display (bottom-left) ---
    if (this.toolSlotData.length > 0) {
      this.toolSlotEl = document.createElement('div');
      this.toolSlotEl.id = 'rift-hud-tools';
      this.toolSlotEl.className = 'device-plate';
      root.appendChild(this.toolSlotEl);
    } else {
      this.toolSlotEl = null;
    }

    getDomUiRoot().appendChild(root);
    this.root = root;
  }

  private updateChaosBar(): void {
    const C = GAME_CONSTANTS.CHAOS;
    const adapted = (this.config.getAssimilation?.() ?? null) !== null;
    const cap = adapted ? C.MAX_VALUE : C.HARD_CAP;
    const gate = C.MAX_VALUE;
    const value = Math.max(0, this.chaosValue);
    const overflowing = value > gate;
    const overflowFrac = !adapted && overflowing ? Math.min((value - gate) / (cap - gate), 1) : 0;

    this.root?.style.setProperty('--pressure', (Math.min(1,value/cap)*270-135)+'deg');
    this.chaosFill.style.width = `${CHAOS_BAR_WIDTH * Math.min(value, gate) / cap}px`;
    this.chaosOverflowFill.style.left = `${CHAOS_BAR_WIDTH * gate / cap}px`;
    this.chaosOverflowFill.style.width = `${CHAOS_BAR_WIDTH * Math.max(0, Math.min(value, cap) - gate) / cap}px`;

    this.chaosLabelEl.textContent = adapted ? '污染' : '混乱';
    this.chaosValueEl.textContent = adapted ? `${Math.round(value)} / 100` : `${Math.round(value)}`;
    this.chaosValueEl.style.color = TEXT_BRIGHT;

    this.chaosStageEl.textContent = chaosTierLabel(value);
    this.chaosStageEl.style.color = overflowing || (adapted && value >= gate) ? TEXT_BRIGHT : TEXT_DIM;

    // The world stays contaminated as the character learns to see through it.
    const pollution = Math.min(1, value / gate);
    this.overflowVeil.style.opacity = adapted ? String(0.02 + pollution * 0.10) : overflowing ? String(0.10 + overflowFrac * 0.22) : '0';
    this.overflowGrain.style.opacity = adapted ? String(0.02 + pollution * 0.14) : overflowing ? String(0.12 + overflowFrac * 0.28) : '0';
    this.overflowJump.style.background = `rgba(26,173,150,${0.12 + overflowFrac * 0.20})`;
    if (overflowing !== this.chaosOverflowing) {
      this.chaosOverflowing = overflowing;
      this.chaosOverflowFill.style.animation = overflowing ? 'rift-hud-pulse 300ms ease-in-out infinite' : '';
      this.overflowJump.style.animation = overflowing
        ? `rift-overflow-jump ${GAME_CONSTANTS.VISIBILITY.FLICKER_JUMP_PERIOD_MS}ms ease-in-out infinite`
        : 'none';
      if (!overflowing) this.overflowJump.style.opacity = '0';
    }
  }

  /**
   * Discrete positive-delta readout (chaos spec 32a / CH-HUD-2): only the bar-head
   * fill background, 180ms, no rift-hud-pulse, no animation restart on overflow.
   * Re-entry interrupts and restarts; does not stack a second brightness layer.
   */
  private playChaosGainAccent(): void {
    this.chaosGainGen += 1;
    const gen = this.chaosGainGen;
    if (this.chaosGainRaf !== 0) {
      cancelAnimationFrame(this.chaosGainRaf);
      this.chaosGainRaf = 0;
    }
    this.chaosFill.style.background = CHAOS_COLOR;
    this.chaosOverflowFill.style.background = CHAOS_OVERFLOW_COLOR;

    const overflowing = this.chaosValue > GAME_CONSTANTS.CHAOS.MAX_VALUE;
    const fill = overflowing ? this.chaosOverflowFill : this.chaosFill;
    const rest = overflowing ? CHAOS_OVERFLOW_COLOR : CHAOS_COLOR;
    const peak = overflowing ? CHAOS_OVERFLOW_GAIN_PEAK : CHAOS_GAIN_PEAK;
    fill.style.background = peak;

    const startedAt = performance.now();
    const tick = (now: number): void => {
      if (gen !== this.chaosGainGen || !this.active) return;
      const elapsed = now - startedAt;
      if (elapsed >= CHAOS_GAIN_TOTAL_MS) {
        fill.style.background = rest;
        this.chaosGainRaf = 0;
        return;
      }
      if (elapsed < CHAOS_GAIN_HOLD_MS) {
        fill.style.background = peak;
        this.chaosGainRaf = requestAnimationFrame(tick);
        return;
      }
      const t = (elapsed - CHAOS_GAIN_HOLD_MS) / (CHAOS_GAIN_TOTAL_MS - CHAOS_GAIN_HOLD_MS);
      const eased = 1 - (1 - t) ** 3;
      fill.style.background = lerpChaosHex(peak, rest, eased);
      this.chaosGainRaf = requestAnimationFrame(tick);
    };
    this.chaosGainRaf = requestAnimationFrame(tick);
  }

  private stopChaosGainAccent(restore: boolean): void {
    this.chaosGainGen += 1;
    if (this.chaosGainRaf !== 0) {
      cancelAnimationFrame(this.chaosGainRaf);
      this.chaosGainRaf = 0;
    }
    if (restore) {
      this.chaosFill.style.background = CHAOS_COLOR;
      this.chaosOverflowFill.style.background = CHAOS_OVERFLOW_COLOR;
    }
  }

  private updateHealthBar(): void {
    this.root?.style.setProperty('--vital', String(100 * Math.max(0,Math.min(1,this.healthFrac))));
    this.hpFill.style.width = `${HEALTH_BAR_WIDTH * this.healthFrac}px`;
    this.hpValue.textContent = `${Math.round(this.healthCurrent)}/${Math.round(this.healthMax)}`;

    const low = this.healthFrac < HEALTH_LOW_THRESHOLD;
    this.root?.classList.toggle('critical',low);
    this.hpFill.style.background = low ? HEALTH_LOW_COLOR : HEALTH_COLOR;
    this.hpFill.style.animation = low ? 'rift-hud-pulse 300ms ease-in-out infinite' : '';
    this.hpValue.style.color = TEXT_BRIGHT;
    this.hpStateEl.textContent = low ? '危急' : '';
    this.hpStateEl.hidden = !low;
  }

  private updateKindlingText(): void {
    this.kindlingReadout.set(String(this.kindling), [{ text: String(this.kindling), color: '#f9cb87' }]);
  }

  private renderEffectsText(): void {
    const next = this.activeEffects
      .map((e) => `${e.label}\t${e.value ?? ''}\t${e.remainingMs !== undefined ? Math.ceil(e.remainingMs / 1000) : ''}`)
      .join('\n');
    if (next === this.lastEffectsString) return;
    this.lastEffectsString = next;
    this.effectsEl.replaceChildren();
    for (const e of this.activeEffects) {
      const line = document.createElement('div');
      line.className = 'device-effect';
      const name = document.createElement('span');
      name.className = 'device-effect-name';
      name.textContent = e.label;
      line.appendChild(name);
      if (e.value) {
        const value = document.createElement('span');
        value.className = 'device-effect-time';
        value.textContent = e.value;
        line.appendChild(value);
      }
      if (e.remainingMs !== undefined) {
        const time = document.createElement('span');
        time.className = 'device-effect-time';
        time.textContent = `${Math.ceil(e.remainingMs / 1000)}s`;
        line.appendChild(time);
      }
      this.effectsEl.appendChild(line);
    }
  }

  /** toast-inline near the kindling counter (ui-art-overhaul.md §A4/A6). */
  private showPickupFlash(amount: number): void {
    if (!this.active) return;
    showToastInline(`+${amount}`, {
      position: 'top:92px;right:24px;',
      color: KINDLING_COLOR,
      extraStyle: 'font-size:11px;padding:2px 4px;',
      durationMs: 800,
      skipQueue: true,
    });
  }

  /**
   * toast-inline over the passive slot (ui-art-overhaul.md §A4/A6 "toast-inline"
   * variant). Gives the three passive tools (碎影/消声步/寄生引流) a perceptible
   * trigger instead of a silently-shrinking dot.
   */
  private showPassiveFlash(name: string, type: ContaminantType): void {
    if (!this.active || !this.toolSlotEl) return;
    const meaning = type === 'muffle' ? '声响压住' : type === 'scatter' ? '辨认变慢' : type === 'siphon' ? '抗污增强' : type === 'retrograde' ? '留下旧影' : '生效';
    showToastInline(`<span>${name}</span> <span>${meaning}</span>`, {
      position: `left:${MARGIN}px;bottom:146px;`,
      color: CHAOS_COLOR,
      extraStyle: 'font-size:11px;padding:2px 4px;',
      durationMs: 800,
      skipQueue: true,
    });
  }

  private updateToolSlotText(): void {
    if (!this.toolSlotEl || this.equipmentData.length) return;

    this.toolSlotEl.replaceChildren();
    for (const slot of this.toolSlotData) {
      const row = document.createElement('div');
      row.className = 'rift-tool-row';
      const key = document.createElement('span');
      key.className = 'rift-tool-key';
      key.textContent = slot.isPassive ? '被动' : `[${slot.label}]`;
      const name = document.createElement('span');
      name.textContent = slot.name;
      const uses = document.createElement('span');
      uses.className = 'rift-tool-uses';
      uses.textContent = slot.usesRemaining > 0 ? String(slot.usesRemaining) : '耗尽';
      row.append(key, name, uses);
      this.toolSlotEl.appendChild(row);
    }
  }
}
