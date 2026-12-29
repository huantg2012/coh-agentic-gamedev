import { sightText } from '@/config/rift-distance';
import { bodyPercent, sourceName, relationName } from '../assimilation-readout';
import { gameState } from '@/managers/game-state';
import { resolvePrimaryAssimilation, type AssimilationSources } from '@/systems/assimilation-system';
import { commitEffects } from '@/core/commit-effects';
import { FieldReadout, pressureReadoutColor } from './rift-pressure-readout';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { qualities } from '@/generated/arsenal-data';
import { gearMark } from './gear-grade';
import { GAME_CONSTANTS } from '@/config/constants';
import { eventBus } from '@/core/event-bus';
import { t } from '@/i18n';
import type { ContaminantType } from '@/types/game-types';
import { GameEvent } from '@/types/events';
import { getDomUiRoot, injectPanelStyles, showToastInline } from './panel-styles';

const HEALTH_LOW_THRESHOLD = 0.25;
function valuePair(element: HTMLElement, current: number, limit: number) {
  const value = Math.round(current);
  const suffix = ` / ${Math.round(limit)}`;
  if (element.textContent === value + suffix) return;
  const cap = document.createElement('small');
  cap.textContent = suffix;
  element.replaceChildren(String(value), cap);
}
function chaosTierLabel(value: number): string {
  const C = GAME_CONSTANTS.CHAOS;
  if (value < C.THRESHOLD_1) return '稳定';
  if (value < C.THRESHOLD_2) return '渗透';
  if (value < C.THRESHOLD_3) return '侵蚀';
  return '临界';
}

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
  slotId: string;
  itemId?: string;
  label: string;
  name: string;
  icon?: string;
  qualityRank?: number;
  usesRemaining?: number;
  maxDurability?: number;
  mode?: string;
  cost?: string;
  isPassive?: boolean;
  perTrip?: boolean;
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
  getAssimilationWorld?: () => string | undefined;
  /** Unobstructed radius in world units, also used by the open bag. */
  getFieldSight?: () => number;
}

export class RiftHud {
  private config!: HUDConfig;
  private active = false;

  // Left margin: transient conditions, integrity and pollution.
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

  private burdenEl!: HTMLButtonElement;
  private bagShortcut = 'Tab';
  private burdenReadout!: FieldReadout;

  private kindlingReadout!: FieldReadout;
  private sightEl!: HTMLDivElement;
  private sightValue!: HTMLSpanElement;
  private lastSight: string | null = null;
  private assimilationReadout!: FieldReadout;
  private lastBurden = '';
  private assimilationEl!: HTMLDivElement;
  private affinityEl!: HTMLDivElement;
  private lastSources?: AssimilationSources;
  private lastWorld?: string;
  private lastAssimilation: string | null = null;
  private extractPromptEl!: HTMLDivElement;
  private extractPromptVisible = false;
  private extractPromptSuppressed = false;

  // Right margin: equipped relics, wear, carried weight and supplies.
  private toolSlotEl: HTMLDivElement | null = null;
  private toolSlotData: ToolSlotInfo[] = [];
  private equipmentData: readonly RiftEquipmentSlot[] = [];
  private equipmentSignature = '';

  // State
  private chaosValue = 0;
  private gainAccent?: Animation;
  private healthCurrent = 0;
  private healthMax = 1;
  private healthFrac = 1;
  private kindling = 0;
  private activeEffects: ActiveEffectInfo[] = [];

  // Event references for cleanup
  private readonly onChaosChanged = (payload: { value: number; delta: number; rate: number }): void => {
    if (commitEffects.defer(() => this.onChaosChanged(payload))) return;
    if (!this.active) return;
    this.chaosValue = payload.value;
    this.updateChaosBar();
    if (payload.delta > 0) this.playChaosGainAccent();
  };
  private readonly onHealthChanged = (payload: { current: number; max: number }): void => {
    if (commitEffects.defer(() => this.onHealthChanged(payload))) return;
    if (!this.active) return;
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
  private readonly onToolUsed = (payload: {
    contaminantId: string;
    toolType: ContaminantType;
    usesLeft: number;
  }): void => {
    if (commitEffects.defer(() => this.onToolUsed(payload))) return;
    const actual = this.equipmentData.find((slot) => slot.itemId === payload.contaminantId);
    const definition = payload.toolType === 'catalog' ? undefined : CONTAMINANT_DATA[payload.toolType];
    // Consumption synchronously removes the last item before TOOL_USED is emitted.
    // Identity must therefore come from the event, not the now-empty equipment slot.
    if (definition?.toolType === 'passive')
      this.showPassiveFlash(actual?.name ?? definition.displayNameTool, payload.toolType);
    if (this.equipmentData.length) return;
    const slot = this.toolSlotData.find(
      (s) => s.type === payload.toolType && s.usesRemaining > payload.usesLeft,
    );
    if (slot) {
      slot.usesRemaining = payload.usesLeft;
    }
    this.updateToolSlotText();
  };

  create(config: HUDConfig): void {
    if (this.active) this.destroy();
    this.config = config;
    this.active = true;
    this.equipmentData = [];
    this.equipmentSignature = '';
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
    this.refreshFieldConditions();
    this.updateToolSlotText();

    eventBus.on(GameEvent.CHAOS_CHANGED, this.onChaosChanged);
    eventBus.on(GameEvent.PLAYER_HEALTH_CHANGED, this.onHealthChanged);
    eventBus.on(GameEvent.KINDLING_COLLECTED, this.onKindlingCollected);
    eventBus.on(GameEvent.TOOL_USED, this.onToolUsed);
  }

  setTargetLock(locked: boolean) {
    const shortcut = locked ? 'B' : 'Tab';
    if (!this.burdenEl || this.bagShortcut === shortcut) return;
    this.bagShortcut = shortcut;
    this.burdenEl.querySelector('kbd')!.textContent = shortcut;
    this.burdenEl.setAttribute('aria-keyshortcuts', shortcut);
  }

  setBurden(weight: number, capacity: number): void {
    if (!this.burdenEl) return;
    const next = `${(weight / 10).toFixed(1)} / ${(capacity / 10).toFixed(1)}`;
    if (next === this.lastBurden) return;
    this.lastBurden = next;
    this.burdenEl.setAttribute('aria-label', `查看随身物品，负重 ${next}`);
    this.burdenReadout.set(next, [
      {
        text: (weight / 10).toFixed(1),
        color: pressureReadoutColor('burden', capacity > 0 ? weight / capacity : weight > 0 ? 1 : 0),
      },
      { text: ` / ${(capacity / 10).toFixed(1)}`, color: '#acb7b5' },
    ]);
  }

  /** Read the same committed frame as the bag. Do not rebuild either row
   * as the raw values drift between two displayed tenths. */
  refreshFieldConditions(): void {
    if (!this.active || !this.assimilationEl) return;
    const sight = sightText(this.config.getFieldSight?.()) ?? null;
    if (sight !== this.lastSight) {
      this.lastSight = sight;
      this.sightEl.hidden = sight === null;
      this.sightValue.textContent = sight ?? '';
    }
    const assimilation = this.config.getAssimilation?.() ?? null;
    const text = assimilation === null ? null : bodyPercent(assimilation);
    const world = this.config.getAssimilationWorld?.();
    const sources = world && assimilation ? gameState.getAssimilationSources() : undefined;
    if (sources !== this.lastSources || world !== this.lastWorld) {
      this.lastSources = sources;
      this.lastWorld = world;
      const effect = world && sources ? resolvePrimaryAssimilation(sources, gameState.getAssimilationPrimary(), world) : undefined;
      const affinity = effect?.primary ? '主源 ' + sourceName(effect.primary) + ' ' + bodyPercent(effect.points) + '　' + relationName(effect) : sources ? '无主源' : '';
      if (this.affinityEl.textContent !== affinity) {
        this.affinityEl.dataset.relation = effect?.relation ?? 'neutral';
        this.affinityEl.textContent = affinity;
      }
    }
    if (text === this.lastAssimilation) return;
    this.lastAssimilation = text;
    this.assimilationEl.hidden = assimilation === null || assimilation <= 0;
    this.assimilationReadout.set(text ?? '', [
      { text: text ?? '', color: pressureReadoutColor('assimilation', (assimilation ?? 0) / 100) },
    ]);
  }

  setEquipment(slots: readonly RiftEquipmentSlot[]): void {
    const signature = JSON.stringify(slots);
    if (!this.toolSlotEl || signature === this.equipmentSignature) return;
    this.equipmentSignature = signature;
    this.equipmentData = slots;
    const host = this.toolSlotEl;
    const present = new Set<string>();
    // Keep the actual images in place through durability ticks. Rebuilding the
    // whole strip here flashes every equipped relic on every successful hit.
    for (const slot of slots) {
      if (!slot.itemId) continue;
      present.add(slot.slotId);
      const weapon = slot.slotId === 'weapon';
      let row = Array.from(host.children).find((el) => (el as HTMLElement).dataset.slotId === slot.slotId) as
        | HTMLElement
        | undefined;
      if (!row) {
        row = document.createElement('div');
        row.className = 'rift-equipment-row';
        row.setAttribute('role', 'group');
        row.dataset.slotId = slot.slotId;
        row.innerHTML =
          (weapon ? '<span class="rift-weapon-icon"><img alt=""></span>' : '<img alt="">') +
          '<span class="rift-equipment-key"></span><span class="rift-equipment-name"></span><span class="rift-equipment-uses"></span>';
        host.append(row);
      }
      row.style.order = weapon ? '10' : slot.slotId;
      row.dataset.itemId = slot.itemId;
      const icon = row.querySelector('img')!;
      if (slot.icon && icon.getAttribute('src') !== slot.icon) icon.src = slot.icon;
      icon.hidden = !slot.icon;
      const rank = weapon ? slot.qualityRank : undefined;
      if (row.dataset.rank !== String(rank ?? '')) {
        row.dataset.rank = String(rank ?? '');
        row.querySelector('.gear-mark')?.remove();
        if (rank) icon.after(gearMark(rank));
      }
      row.classList.toggle('text-only', !slot.icon);
      row.classList.toggle('spent', !slot.perTrip && slot.usesRemaining === 0);
      row.classList.toggle(
        'wear',
        weapon && !!slot.maxDurability && (slot.usesRemaining ?? 0) / slot.maxDurability <= 0.2,
      );
      const key = row.querySelector<HTMLElement>('.rift-equipment-key')!;
      key.textContent = slot.label + (slot.mode ? ' · ' + slot.mode : '');
      row.classList.toggle('is-breach', !!slot.mode);
      const name = row.querySelector<HTMLElement>('.rift-equipment-name')!;
      name.textContent = slot.name;
      const uses = row.querySelector<HTMLElement>('.rift-equipment-uses')!;
      if(slot.mode)uses.textContent=slot.cost??'破封';
      else if (slot.maxDurability !== undefined) valuePair(uses, slot.usesRemaining ?? 0, slot.maxDurability);
      else
        uses.textContent = slot.perTrip
          ? '本趟'
          : slot.usesRemaining === 0
            ? '耗尽'
            : String(slot.usesRemaining ?? '');
      if (!slot.mode && slot.cost) key.textContent += ' · ' + slot.cost;
      const description = weapon
        ? [slot.name, rank && qualities[rank - 1]?.display_name, '在手', row.classList.contains('wear') && '耐久告急',
          '耐久 ' + uses.textContent].filter(Boolean).join('，')
        : `${slot.label} ${slot.name} ${slot.mode ?? slot.cost ?? ''} ${uses.textContent}${slot.perTrip ? '生效' : ''}`;
      row.setAttribute('aria-label', description);
      row.title = description;
    }
    for (const child of Array.from(host.children)) {
      if (!present.has((child as HTMLElement).dataset.slotId ?? '')) child.remove();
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
        this.extractPromptEl.hidden = true;
      }
      return;
    }
    const shouldShow = !this.config.isRunEnded() && this.config.canExtract();
    if (shouldShow !== this.extractPromptVisible) {
      this.extractPromptVisible = shouldShow;
      this.extractPromptEl.hidden = !shouldShow;
    }
  }

  /** Hydrate committed numbers without pickup flashes, healing or threshold events. */
  restoreReadouts(value: { health: number; maxHealth: number; chaos: number; kindling: number }): void {
    this.healthCurrent = value.health;
    this.healthMax = value.maxHealth;
    this.healthFrac = value.maxHealth > 0 ? value.health / value.maxHealth : 0;
    this.chaosValue = value.chaos;
    this.kindling = value.kindling;
    this.updateHealthBar();
    this.updateChaosBar();
    this.updateKindlingText();
    this.refreshFieldConditions();
  }

  reset(): void {
    this.chaosValue = 0;
    this.healthFrac = 1;
    this.healthCurrent = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.healthMax = GAME_CONSTANTS.PLAYER.MAX_HEALTH;
    this.kindling = 0;
    this.activeEffects = [];
    this.updateChaosBar();
    this.updateHealthBar();
    this.updateKindlingText();
    this.refreshFieldConditions();
    this.renderEffectsText();
    this.extractPromptVisible = false;
    this.extractPromptEl.hidden = true;
    this.gainAccent?.cancel();
  }

  destroy(): void {
    this.active = false;
    this.gainAccent?.cancel();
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
    this.root = root;
    root.id = 'rift-hud';
    root.innerHTML = `<div class="overflow-veil"></div><div class="overflow-grain"></div><div class="overflow-jump"></div>
      <div class="injury"><div class="injury-bearing"></div></div>
      <div class="strike-contact"></div>
      <div id="rift-hud-status-stack">
        <div class="field-conditions">
          <div id="rift-hud-effects"></div>
          <div id="rift-hud-affinity"></div>
          <div class="field-senses">
            <div id="rift-hud-sight" hidden><span>视距</span> <span class="rift-sight-value"></span></div>
            <div id="rift-hud-assimilation" hidden><span class="rift-assimilation-label">总同化</span> <span class="rift-assimilation-value"></span></div>
          </div>
        </div>
        <div id="rift-hud-status">
          <div class="rift-readout-header"><span class="rift-hud-label">${t('hud.health.label')}</span>
            <span class="rift-hud-state" hidden>危急</span><span class="rift-hud-value"></span></div>
          <div class="field-gauge"><div class="gauge-fill"></div></div>
        </div>
        <div id="rift-hud-chaos">
          <div class="field-gauge"><div class="gauge-fill"></div><div class="gauge-overflow"></div></div>
          <div class="rift-readout-header"><span class="rift-hud-label"></span>
            <span class="rift-hud-state"></span><span class="rift-hud-value"></span></div>
        </div>
      </div>
      <div class="field-pack">
        <div id="rift-hud-tools"></div>
        <div id="rift-hud-resource-stack">
          <button id="rift-hud-burden" type="button" class="hud-report-entry" aria-keyshortcuts="Tab" aria-label="查看负重与随身物品">
            <kbd>Tab</kbd><img alt="" src="/assets/print/pack.svg"><span>负重</span><span class="hud-entry-weight"></span>
          </button>
          <div id="rift-hud-kindling" aria-label="${t('hud.kindling.label')}">
            <img src="/assets/print/wood.svg" alt="${t('hud.kindling.label')}"><span class="rift-hud-value"></span>
          </div>
        </div>
      </div>
      <div id="rift-extract-prompt" class="press-command" hidden><kbd>E</kbd>撤离</div>`;
    const read = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    this.hpFill = read('#rift-hud-status .gauge-fill');
    this.hpStateEl = read('#rift-hud-status .rift-hud-state');
    this.hpValue = read('#rift-hud-status .rift-hud-value');
    this.chaosFill = read('#rift-hud-chaos .gauge-fill');
    this.chaosOverflowFill = read('.gauge-overflow');
    this.chaosLabelEl = read('#rift-hud-chaos .rift-hud-label');
    this.chaosStageEl = read('#rift-hud-chaos .rift-hud-state');
    this.chaosValueEl = read('#rift-hud-chaos .rift-hud-value');
    this.effectsEl = read('#rift-hud-effects');
    this.kindlingReadout = new FieldReadout(read('#rift-hud-kindling .rift-hud-value'));
    this.burdenEl = read('#rift-hud-burden');
    this.bagShortcut = 'Tab';
    this.burdenReadout = new FieldReadout(read('.hud-entry-weight'));
    this.burdenEl.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!this.config.isRunEnded()) this.config.onInventory?.();
    });
    for (const name of ['pointerdown', 'keydown', 'keyup'] as const) {
      this.burdenEl.addEventListener(name, (event) => {
        if (!(event instanceof KeyboardEvent) || ['Enter', ' '].includes(event.key)) event.stopPropagation();
      });
    }
    this.lastBurden = '';
    this.sightEl = read('#rift-hud-sight');
    this.sightValue = read('.rift-sight-value');
    this.lastSight = null;
    this.assimilationEl = read('#rift-hud-assimilation');
    this.affinityEl = read('#rift-hud-affinity');
    this.lastSources = undefined;
    this.lastWorld = undefined;
    this.assimilationReadout = new FieldReadout(read('.rift-assimilation-value'));
    this.lastAssimilation = null;
    this.extractPromptEl = read('#rift-extract-prompt');
    this.toolSlotEl = read<HTMLDivElement>('#rift-hud-tools');
    this.overflowVeil = read('.overflow-veil');
    this.overflowGrain = read('.overflow-grain');
    this.overflowJump = read('.overflow-jump');
    getDomUiRoot().appendChild(root);
  }

  /** The scene projects the source into the same axes as the rim signals.
   * Environmental damage has no invented bearing. */
  showInjury(dx: number, dy: number): void {
    if (!this.active || !this.root) return;
    const injury = this.root.querySelector<HTMLElement>('.injury')!;
    const mark = injury.querySelector<HTMLElement>('.injury-bearing')!;
    mark.hidden = !dx && !dy;
    if (!mark.hidden) {
      const horizontal = Math.abs(dx / 480) > Math.abs(dy / 320);
      const factor = horizontal ? 480 / Math.abs(dx) : 320 / Math.abs(dy);
      const x = horizontal
        ? dx > 0
          ? 960
          : 0
        : Math.max(100, Math.min(dy > 0 ? 690 : 730, 480 + dx * factor));
      const y = horizontal ? Math.max(dx > 0 ? 198 : 90, Math.min(450, 320 + dy * factor)) : dy > 0 ? 640 : 0;
      mark.style.transform = `translate(${x}px,${y}px) rotate(${horizontal ? (dx > 0 ? 90 : -90) : dy > 0 ? 180 : 0}deg) translateX(-50%)`;
    }
    this.flash(injury, 460);
  }

  showContact(): void {
    if (this.active && this.root) this.flash(this.root.querySelector('.strike-contact')!, 165);
  }

  private flash(element: HTMLElement, duration: number): void {
    for (const animation of element.getAnimations()) animation.cancel();
    element.animate([{ opacity: 1 }, { opacity: 0.86, offset: 0.23 }, { opacity: 0 }], {
      duration: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 100 : duration,
      easing: 'ease-out',
    });
  }

  private updateChaosBar(): void {
    const C = GAME_CONSTANTS.CHAOS;
    const adapted = (this.config.getAssimilation?.() ?? null) !== null;
    const cap = adapted ? C.MAX_VALUE : C.HARD_CAP;
    const gate = C.MAX_VALUE;
    const value = Math.max(0, this.chaosValue);
    const overflow = !adapted && value > gate;
    const overflowFrac = overflow ? Math.min((value - gate) / (cap - gate), 1) : 0;
    this.chaosFill.style.width = `${(100 * Math.min(value, gate)) / cap}%`;
    this.chaosOverflowFill.style.left = `${(100 * gate) / cap}%`;
    this.chaosOverflowFill.style.width = `${(100 * Math.max(0, Math.min(value, cap) - gate)) / cap}%`;
    this.chaosLabelEl.textContent = '污染';
    valuePair(this.chaosValueEl, value, cap);
    this.chaosStageEl.textContent = overflow ? '溢出' : chaosTierLabel(value);
    this.root?.classList.toggle('pressure-max', value >= gate);
    this.root?.classList.toggle('pressure-overflow', overflow);
    this.root?.classList.toggle('legacy-gauge', !adapted);
    const pollution = Math.min(1, value / gate);
    this.overflowVeil.style.opacity = String(
      adapted ? 0.02 + pollution * 0.1 : overflow ? 0.1 + overflowFrac * 0.22 : 0,
    );
    this.overflowGrain.style.opacity = String(
      adapted ? 0.02 + pollution * 0.14 : overflow ? 0.12 + overflowFrac * 0.28 : 0,
    );
    this.overflowJump.style.background = `radial-gradient(ellipse,transparent 45%,rgba(80,148,141,${0.12 + overflowFrac * 0.2}))`;
    this.overflowJump.style.animationDuration = GAME_CONSTANTS.VISIBILITY.FLICKER_JUMP_PERIOD_MS + 'ms';
  }

  private playChaosGainAccent(): void {
    if (window.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    this.gainAccent?.cancel();
    const overflow = this.chaosValue > GAME_CONSTANTS.CHAOS.MAX_VALUE;
    const fill = overflow ? this.chaosOverflowFill : this.chaosFill;
    this.gainAccent = fill.animate(
      [{ backgroundColor: '#c3d7ce' }, { backgroundColor: '#c3d7ce', offset: 0.4 }, {}],
      { duration: 190, easing: 'ease-out' },
    );
  }

  private updateHealthBar(): void {
    this.hpFill.style.width = `${100 * Math.max(0, Math.min(1, this.healthFrac))}%`;
    valuePair(this.hpValue, this.healthCurrent, this.healthMax);
    const low = this.healthFrac < HEALTH_LOW_THRESHOLD;
    this.root?.classList.toggle('wounded', this.healthFrac < 1);
    this.root?.classList.toggle('critical', low);
    this.hpStateEl.hidden = !low;
  }

  private updateKindlingText(): void {
    this.kindlingReadout.set(String(this.kindling), [{ text: String(this.kindling), color: '#d2d8d4' }]);
  }

  private renderEffectsText(): void {
    const next = this.activeEffects
      .map(
        (e) =>
          `${e.label}\t${e.value ?? ''}\t${e.remainingMs !== undefined ? Math.ceil(e.remainingMs / 1000) : ''}`,
      )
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
    showToastInline(`薪柴　+${amount}`, {
      channel: 'pickup',
      color: '#cfd3c7',
      durationMs: 800,
    });
  }

  private showPassiveFlash(name: string, type: ContaminantType): void {
    if (!this.active || !this.toolSlotEl) return;
    const meaning =
      type === 'muffle'
        ? '已消声'
        : type === 'scatter'
          ? '敌人更难发现你'
          : type === 'siphon'
            ? '抗污增强'
            : type === 'retrograde'
              ? '留下追兵残影'
              : '生效';
    showToastInline(`${name}　${meaning}`, {
      color: '#a6c4bf',
      durationMs: 800,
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
