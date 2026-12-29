import type { BreachKind, GearDiscovery } from '@/types/inventory-types';
import type { Projection, FitRequest } from '../arsenal-fitting';
import type { GearKind } from '@/systems/arsenal/loot';
import { byQuality, findInput, matchesItem } from './gear-find';
import { directKey, directPicker } from './gear-controls';
import { equipmentRank, gearMark, gearSeal, itemLabel, itemRemainder } from './gear-grade';
import type { GearTotal } from '@/systems/arsenal/projection';
import { wordLabel, type GearWord } from '../gear-word';
import { OutfitRoom } from './outfit-panel';
import { riftPrint } from '@/art/rift-print';
/** Shared inventory PRESENTATION. Ownership, slots, item stats, transactions,
 * capacity validation, and world time remain the injected domain's concern. */
import { getDomUiRoot, injectPanelStyles } from './panel-styles';
import { mountVeil, type VeilController } from './preparation-veil';
import type { ActorRegion, Grade } from './preparation-veil-types';
import type { PreparationNarrationPort } from '../../narrative/preparation-narration';
import { PREPARATION_THREAT_COPY } from '../../generated/preparation-threat-copy';
import { bodyPercent, factorChange, fieldEffectText, relationName, sourceName, sourceRows } from '../assimilation-readout';
import type { AssimilationSources, PrimaryAssimilation } from '@/systems/assimilation-system';
import { metresText } from '@/config/rift-distance';
import { forecastPrimarySight, forecastPrimaryPatrolSight, forecastSight } from '@/systems/rift-sight';
import { DIRECTED_VISITS } from '@/systems/assimilation-route';

export type InventoryPanelMode = 'catalog' | 'prepare' | 'rift';
export interface InventoryPanelStat { label: string; value: string | number; comparison?: string | number }
export interface InventoryPanelItem {
  /** Inseparable clothing or lamp. Never forward its display ID to the inventory store. */
  kitSlot?: import('../keeper-kit').KitSlot;
  id: string;
  kind: 'weapon' | 'apparel' | 'contaminant';
  modelId?: string;
  apparelSlot?: import('@/generated/outfit-data').ApparelSlot;
  name: string;
  baseName?: string;
  trait?: string;
  keywords?: string;
  flaw?: string;
  activeMode?: BreachKind;
  originalPassive?: boolean;
  modes?: { kind: BreachKind; title: string; label: string; info: string; cost: string }[];
  direct?: {
    id: string; name: string; result: string; gain: string; loss: string;
    retained?: string; warning: string; need: number;
  }[];
  directReason?: string;
  offering?: { current: number; need: number };
  words?: readonly GearWord[];
  /** A learned identity record, not an owned inventory instance. */
  discovery?: boolean;
  quality?: string;
  qualityRank?: number;
  /** Integer tenths; presentation alone divides by ten. */
  weight: number;
  location: 'stash' | 'carried' | 'ground' | 'defense';
  equippedLabel?: string;
  description?: string;
  explanations?: readonly { label: string; text: string }[];
  /** Read-only proposed equipment result, never committed stats. */
  preview?: string;
  stats?: readonly InventoryPanelStat[];
  /** Trusted local image path/data URL, not HTML. Omit for native icons. */
  icon?: string;
  /** Legal tool targets supplied by domain. Omitted = show unlocked tool slots. */
  toolSlots?: readonly string[];
  /** Unoffered residue; navigation cannot consume or equip the item. */
  canOffer?: boolean;
  canEquip?: boolean;
  stageLabel?: string;
  usesRemaining?: number;
  /** Publicly known consumption unit; omitted for unidentified items. */
  useUnit?: '次' | '趟';
  /** Weapon-only display ceiling; consumption still uses the shared lifecycle. */
  maxDurability?: number;
}
export interface InventoryEquipmentSlot { id: string; label: string; itemId?: string | null; locked?: boolean }
export interface InventoryPhysiology {
  assimilation: number | null;
  composition?: AssimilationSources;
  effect?: PrimaryAssimilation;
  firstContact?: boolean;
  losesTreatment?: boolean;
  reading?: ReturnType<typeof import('../assimilation-readout').bodyReading>;
  growthResistance?: number;
  opening?: ReturnType<typeof import('@/systems/rift-sight').departureExposure>;
  /** Formatted in metres from the active vision system. */
  forwardSight?: string;
  /** Example for a standard guard, from this departure's rules. */
  patrolSight?: string;
  unprovokedPerceptionPercent?: number;
}
export interface InventoryPanelSnapshot {
  physiology?: InventoryPhysiology;
  forecast?: (request: FitRequest) => Projection;
  discoveryProgress?: GearDiscovery;
  compare?: (id: string) => string;
  departureGrades?: {
    selected: string;
    destinations?: {
      selected: string;
      remaining: number;
      drawn: string | null;
      options: readonly { id: string; enabled: boolean }[];
    };
    options: readonly { id: string; label: string; risk: string; preparation: string; reward: string }[];
  };
  departureConditions?: readonly { label: string; value: string | number; note?: string }[];
  items: readonly InventoryPanelItem[];
  /** Read-only field inspections, disjoint from exchangeable items. */
  fieldGear?: readonly InventoryPanelItem[];
  kit?: readonly InventoryPanelItem[];
  discoveries?: readonly InventoryPanelItem[];
  lanternCharm?: string | null;
  charms?: readonly InventoryPanelItem[];
  equipment: readonly InventoryEquipmentSlot[];
  weight: number;
  capacity: number;
  equippedWeight?: number;
  survival?: { resistancePercent: number; burdenSpeedFactor: number; guardPercent?: number; sightPercent?: number };
  message?: string;
  canDepart?: boolean;
  departReason?: string;
}
export type InventoryPanelAction =
  | { type: 'inspect'; itemId: string }
  | { type: 'discard'; itemId: string }
  | { type: 'hang'; itemId: string | null }
  | { type: 'wear'; slot: import('@/generated/outfit-data').ApparelSlot; itemId: string | null }
  | { type: 'equipWeapon'; itemId: string|null }
  | { type: 'mechanism'; itemId:string; on:boolean }
  | { type: 'direct'; itemId:string; mechanism:string }
  | { type: 'wish'; kind:GearKind; group:string|null; base?:string }
  | { type: 'equipTool'; itemId: string; slotId: string; mode?:BreachKind }
  | { type: 'unequipTool'; slotId: string }
  | { type: 'take' | 'store' | 'drop'; itemIds: string[] }
  | { type: 'exchange'; takeIds: string[]; dropIds: string[] };
export interface InventoryPanelActionResult { ok: boolean; message?: string }
export interface InventoryPanelOptions {
  mode: InventoryPanelMode;
  getSnapshot: () => InventoryPanelSnapshot;
  /** Lightweight committed-state read, without rebuilding the inventory snapshot. */
  getPhysiology?: () => InventoryPhysiology | undefined;
  getFieldGear?: () => GearTotal | undefined;
  onAction: (action: InventoryPanelAction) => void | InventoryPanelActionResult | Promise<void | InventoryPanelActionResult>;
  onClose: () => void;
  onDepart?: () => void;
  onSelectDepartureGrade?: (id: string) => void;
  onSelectDestination?: (id: string) => void;
  onOffering?: () => void;
  mount?: HTMLElement;
  getPreparationActorRegion?: () => ActorRegion | null;
  isPreparationPaused?: () => boolean;
  preparationNarration?: PreparationNarrationPort;
}
type Filter = 'all' | 'weapon' | 'apparel' | 'contaminant' | 'discovered';
type Sort = 'kept' | 'name' | 'weight' | 'quality' | 'uses';
type Lane = 'main' | 'nearby';
interface ViewMemory { focus: string | null; scroll: number }
interface ListElements { column: HTMLDivElement; heading: HTMLElement; count: HTMLElement; list: HTMLDivElement; position: HTMLDivElement; rows: Map<string, HTMLButtonElement>; ids: string[] }
const DISCARD_HOLD_MS = 1500;
const formatWeight = (weight: number): string => (weight / 10).toLocaleString('en-US', { maximumFractionDigits: 1, useGrouping: false });
export function bagSurvivalText(survival: NonNullable<InventoryPanelSnapshot['survival']>): string {
  const loss = (1 - survival.burdenSpeedFactor) * 100;
  const slowdown = loss > 0 && loss < 0.05 ? '<0.1' : Number(loss.toFixed(1));
  return `负重减速 ${slowdown}%　抗污 ${survival.resistancePercent}%`;
}
const locationName = (item: InventoryPanelItem): string => item.discovery ? '发现记录' : item.equippedLabel || ({ stash: '留存', carried: '随身', ground: '附近', defense: '供奉中' }[item.location]);
function itemState(item: InventoryPanelItem) {
  const stage = item.equippedLabel && item.stageLabel === '可装备' ? '' : item.stageLabel;
  const equipped = item.kind === 'apparel' && !item.kitSlot && item.equippedLabel;
  return [equipped ? '已装配' : '', locationName(item), stage].filter(Boolean).join(' · ');
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(className: string, text: string, action: () => void): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function putIcon(target: HTMLElement, item?: InventoryPanelItem): void {
  target.replaceChildren();
  if (!item) return;
  if (item.icon) {
    const img = element('img'); if (item.kind === 'contaminant') img.className = 'inventory-native-item'; img.src = item.icon; img.alt = ''; img.draggable = false; target.append(img);
  } else {
    // Unidentified legacy entries have no public model. Use their sealed print.
    const stamp = element('img');
    stamp.alt = '';
    stamp.src = item.kind === 'weapon' ? '/outfit/icons/crowbar_plain.webp' : '/assets/print/pack.svg';
    target.append(stamp);
  }
  const rank = equipmentRank(item);
  if (rank && !target.classList.contains('inventory-art') && !target.classList.contains('inventory-item-image'))
    target.append(gearMark(rank));
}

class InventoryPanel {
  private panel: HTMLDivElement | null = null;
  private backdrop: HTMLDivElement | null = null;
  private options: InventoryPanelOptions | null = null;
  private snapshot: InventoryPanelSnapshot | null = null;
  private filter: Filter = 'all';
  private finder?: HTMLInputElement;
  private sort: Sort = 'kept';
  private focusId: string | null = null;
  private lane: Lane = 'main';
  private picks = new Set<string>();
  private takes = new Set<string>();
  private memory = new Map<string, ViewMemory>();
  private lists: Partial<Record<Lane, ListElements>> = {};
  private room?: OutfitRoom;
  private gradePanel!: HTMLDivElement;
  private gradeSignature = '';
  private dangerPrompt?: HTMLElement;
  private detail!: HTMLElement;
  private detailActions!: HTMLElement;
  private detailHint!: HTMLElement;
  private weight!: HTMLElement;
  private closeShortcut!: HTMLElement;
  private physiology: HTMLElement | null = null;
  private physiologyValues: { fact: HTMLElement; value: HTMLSpanElement; comparison?: HTMLSpanElement }[] = [];
  private message!: HTMLElement;
  private primary!: HTMLButtonElement;
  private gearStrip!: HTMLElement;
  private readOnlyGear: HTMLButtonElement[] = [];
  private gearSignature = '';
  private filters = new Map<Filter, HTMLButtonElement>();
  private detailSignature = '';
  private signature = '';
  private localMessage = '';
  private busy = false;
  private suggestedGround = false;
  private revision = 0;
  private pendingScroll = new Map<Lane, number>();
  private previousFocus: HTMLElement | null = null;
  private discardTimer: ReturnType<typeof setTimeout> | null = null;
  private discardControl: HTMLButtonElement | null = null;
  private prepareView: 'pollution' | 'equipment' = 'pollution';
  private prepareViewport!: HTMLDivElement;
  private preparePollution!: HTMLDivElement;
  private prepareContext!: HTMLElement;
  private preparationLoad!: HTMLElement;
  private prepareBack!: HTMLButtonElement;
  private prepareHelp!: HTMLElement;
  private prepareVeil: VeilController | null = null;
  private prepareCanvas: HTMLCanvasElement | null = null;
  private prepareNarration: HTMLElement | null = null;
  private prepareFrame = 0;
  private prepareFrameTime = 0;
  private prepareActorSignature = '';
  private prepareMotionPreference: MediaQueryList | null = null;
  private preparationMotionChanged = (): void => { this.prepareVeil?.setMotion(!this.prepareMotionPreference?.matches); };
  private preparationVisibilityChanged = (): void => {
    cancelAnimationFrame(this.prepareFrame); this.prepareFrame = 0;
    this.prepareFrameTime = 0;
    this.updatePreparationPresentation(performance.now());
  };

  private selectedPreparationGrade(): Grade | null {
    const grade = this.snapshot?.departureGrades?.selected;
    return grade === 'low' || grade === 'medium' || grade === 'severe' ? grade : null;
  }

  private updatePreparationPresentation = (now: number): void => {
    this.prepareFrame = 0;
    if (!this.panel || this.options?.mode !== 'prepare') return;
    const paused = document.hidden || !document.hasFocus() || !!this.options.isPreparationPaused?.();
    const grade = this.selectedPreparationGrade();
    const delta = this.prepareFrameTime ? Math.min(100, Math.max(0, now - this.prepareFrameTime)) : 0;
    this.prepareFrameTime = now;
    // The turning keeper has a dedicated renderer. Retain the veil for
    // returning to the gate, without drawing its full-screen shader behind him.
    const atGate = this.prepareView === 'pollution';
    this.prepareVeil?.setVisible(atGate && !paused && grade !== null);
    this.prepareVeil?.setPhase(this.prepareView);
    if (grade) this.prepareVeil?.setGrade(grade);
    const region = atGate && this.options.getPreparationActorRegion?.();
    if (region) {
      this.prepareVeil?.setActor(region);
      const signature = `${region.x},${region.y},${region.width},${region.height}`;
      if (signature !== this.prepareActorSignature && this.backdrop) {
        this.prepareActorSignature = signature;
        this.backdrop.style.setProperty('--actor-cx', `${region.x + region.width / 2}px`);
        this.backdrop.style.setProperty('--actor-cy', `${region.y + region.height / 2}px`);
        this.backdrop.style.setProperty('--actor-rx', `${region.width / 2 + 22}px`);
        this.backdrop.style.setProperty('--actor-ry', `${region.height / 2 + 20}px`);
        this.backdrop.classList.add('has-actor-region');
      }
    }
    if (grade && this.options.preparationNarration && this.prepareNarration) {
      const text = this.options.preparationNarration.update(delta, { grade, visible: this.prepareView === 'pollution', paused });
      if (this.prepareNarration.textContent !== text) this.prepareNarration.textContent = text;
    }
    // Browser visibility/focus resumes through events. The remaining cheap
    // foreground observation also detects scene-owned pause changes; it never
    // advances the veil or narration while that owner reports a pause.
    if (!document.hidden && document.hasFocus()) this.prepareFrame = requestAnimationFrame(this.updatePreparationPresentation);
  };

  isOpen(): boolean { return this.panel !== null; }

  showMessage(message: string): void { this.localMessage = message; this.renderFooter(); }

  open(options: InventoryPanelOptions): void {
    if (this.panel) this.close();
    injectPanelStyles();
    this.options = options;
    this.filter = 'all'; this.sort = 'kept';
    this.focusId = null; this.lane = 'main'; this.pendingScroll.clear();
    this.prepareView = 'pollution';
    this.picks.clear(); this.takes.clear(); this.memory.clear(); this.filters.clear();
    this.signature = ''; this.detailSignature = ''; this.localMessage = ''; this.busy = false; this.suggestedGround = false;
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.revision++;
    this.create();
    document.addEventListener('keydown', this.onKeyDown, true);
    document.addEventListener('keyup', this.onKeyUp, true);
    document.addEventListener('pointerup', this.cancelDiscardHold, true);
    document.addEventListener('pointercancel', this.cancelDiscardHold, true);
    document.addEventListener('visibilitychange', this.cancelDiscardHold);
    window.addEventListener('blur', this.cancelDiscardHold);
    this.update();
    if (options.mode === 'prepare') {
      document.addEventListener('visibilitychange', this.preparationVisibilityChanged);
      window.addEventListener('blur', this.preparationVisibilityChanged);
      window.addEventListener('focus', this.preparationVisibilityChanged);
      this.prepareFrameTime = 0; this.prepareActorSignature = '';
      this.prepareFrame = requestAnimationFrame(this.updatePreparationPresentation);
    }
    if (options.mode === 'prepare') this.focusPreparePollution();
    else this.panel?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.panel) return;
    this.cancelDiscardHold();
    const grade = this.selectedPreparationGrade();
    if (grade) this.options?.preparationNarration?.update(0, { grade, visible: false, paused: false });
    cancelAnimationFrame(this.prepareFrame); this.prepareFrame = 0;
    document.removeEventListener('visibilitychange', this.preparationVisibilityChanged);
    window.removeEventListener('blur', this.preparationVisibilityChanged);
    window.removeEventListener('focus', this.preparationVisibilityChanged);
    this.prepareMotionPreference?.removeEventListener('change', this.preparationMotionChanged);
    this.prepareMotionPreference = null;
    this.room?.dispose(); this.room = undefined;
    this.refreshWords = undefined;
    this.prepareVeil?.dispose(); this.prepareVeil = null;
    this.dangerPrompt = undefined;
    this.prepareCanvas?.remove(); this.prepareCanvas = null; this.prepareNarration = null;
    const callback = this.options?.onClose;
    this.revision++;
    document.removeEventListener('keydown', this.onKeyDown, true);
    document.removeEventListener('keyup', this.onKeyUp, true);
    document.removeEventListener('pointerup', this.cancelDiscardHold, true);
    document.removeEventListener('pointercancel', this.cancelDiscardHold, true);
    document.removeEventListener('visibilitychange', this.cancelDiscardHold);
    window.removeEventListener('blur', this.cancelDiscardHold);
    this.panel.remove(); this.backdrop?.remove(); this.backdrop = null; this.panel = null; this.options = null; this.snapshot = null; this.lists = {};
    this.physiology = null; this.physiologyValues = [];
    this.picks.clear(); this.takes.clear(); this.busy = false;
    if (this.previousFocus?.isConnected) this.previousFocus.focus({ preventScroll: true });
    this.previousFocus = null;
    callback?.();
  }

  update(snapshot?: InventoryPanelSnapshot): void {
    if (!this.options || !this.panel) return;
    const next = snapshot ?? this.options.getSnapshot();
    const signature = JSON.stringify(next);
    this.snapshot = next;
    if (signature === this.signature) { this.renderFooter(); return; }
    this.dismissDanger();
    this.signature = signature;
    const eligible = new Set(next.items.filter(item => item.location === 'carried' && !this.isEquipped(item)).map(item => item.id));
    const nearby = new Set(next.items.filter(item => item.location === 'ground').map(item => item.id));
    for (const id of this.picks) if (!eligible.has(id)) this.picks.delete(id);
    for (const id of this.takes) if (!nearby.has(id)) this.takes.delete(id);
    if (this.exchange && !this.suggestedGround) {
      if (nearby.size === 1) this.takes.add([...nearby][0]!);
      this.suggestedGround = true;
    }
    this.render();
  }

  /** Called only after the scene commits; leaves list nodes, focus and scroll intact. */
  refreshPhysiology(): void {
    if (!this.panel || this.options?.mode !== 'rift' || !this.snapshot) return;
    if (this.options.getPhysiology) this.snapshot.physiology = this.options.getPhysiology();
    this.renderPhysiology();
    this.refreshWords?.();
  }

  private get exchange(): boolean { return this.options?.mode === 'rift' && !!this.snapshot?.items.some(item => item.location === 'ground'); }
  private get items(): readonly InventoryPanelItem[] { return this.snapshot?.items ?? []; }
  private item(id: string | null): InventoryPanelItem | undefined {
    return this.items.find(item => item.id === id)
      ?? this.snapshot?.fieldGear?.find(item => item.id === id)
      ?? this.snapshot?.discoveries?.find(item => item.id === id);
  }
  private isEquipped(item: InventoryPanelItem): boolean { return !!item.equippedLabel || !!this.snapshot?.fieldGear?.some(i => i.id === item.id) || !!this.snapshot?.equipment.some(slot => slot.itemId === item.id); }
  private memoryKey(lane = this.lane): string { return `${this.filter}:${this.sort}:${lane}`; }

  private create(): void {
    const embedded = this.options!.mode === 'catalog';
    const panel = element('div', `inventory-wrap ${embedded ? 'inventory-catalog' : 'game-panel'} is-${this.options!.mode}`); panel.id = 'inventory-panel'; panel.tabIndex = -1;
    panel.setAttribute('role', embedded ? 'region' : 'dialog'); if (!embedded) panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', this.options!.mode === 'prepare' ? '出发准备' : embedded ? '物件' : '背包');
    const header = element('header', 'inventory-header');
    header.append(element('h2', 'inventory-title', this.options!.mode === 'prepare' ? '裂隙彼端' : '背包'));
    header.hidden = embedded;
    this.prepareContext = element('span', 'inventory-context');
    this.preparationLoad = element('span', 'prepare-load');
    this.preparationLoad.setAttribute('role', 'status');
    header.append(this.prepareContext);
    this.weight = element('div', 'inventory-weight'); header.append(this.weight);
    const close = button('inventory-close', this.options!.mode === 'prepare' ? '返回净化点' : 'Esc 收起', () => this.close()); close.setAttribute('aria-label', this.options!.mode === 'prepare' ? '返回净化点' : '合上背包'); header.append(close);
    if (this.options!.mode === 'rift') {
      this.closeShortcut = element('kbd', '', 'Esc');
      close.replaceChildren(this.closeShortcut, element('span', '', '合上'));
      this.prepareContext.textContent = '世界仍在继续';
    }
    const filters = element('nav', 'inventory-filters'); filters.setAttribute('aria-label', '物件筛选');
    for (const [value, label] of [['all', '全部'], ['weapon', '武器'], ['apparel', '防具'], ['contaminant', '污染物']] as const) {
      const control = button('inventory-filter', label, () => this.changeFilter(value)); this.filters.set(value, control); filters.append(control);
    }
    if (this.options!.mode === 'catalog') {
      const control = button('inventory-filter', '已见物件', () => this.changeFilter('discovered'));
      this.filters.set('discovered', control); filters.append(control);
    }
    this.finder = undefined;
    if (this.options!.mode === 'catalog') {
      this.finder = findInput('筛选库存', () => {
        this.localMessage = '';
        this.pendingScroll.set('main', 0);
        this.render();
      });
      filters.append(this.finder);
    }
    const sort = element('select', 'inventory-sort'); sort.setAttribute('aria-label', '物件排序');
    for (const [value, label] of [['kept', '默认顺序'], ['name', '按名称'], ['weight', '按负重'], ['quality','按品质'], ['uses','按剩余次数']] as const) {
      if (value === 'uses' && this.options!.mode !== 'catalog') continue;
      const option = element('option', '', label); option.value = value; sort.append(option);
    }
    sort.addEventListener('change', () => { this.remember(); this.sort = sort.value as Sort; this.restore(); this.render(); }); filters.append(sort);
    this.gearStrip = element('div', 'inventory-field-gear');
    this.gearStrip.hidden = true;
    this.gearStrip.setAttribute('aria-label', '本趟已装配，只能检视');
    this.readOnlyGear = [];
    this.gearSignature = '';
    const body = element('div', 'inventory-body');
    this.lists.nearby = this.makeList('nearby', '附近');
    this.lists.main = this.makeList('main', '物件');
    this.detail = element('aside', 'inventory-detail'); this.detail.setAttribute('aria-label', '正在查看的物件');
    const detailColumn = element('div', 'inventory-detail-column');
    this.detail.tabIndex = 0;
    this.gradePanel = element('div', 'inventory-grade-choice');
    this.gradePanel.setAttribute('aria-label', '裂隙去向与污染程度');
    this.gradeSignature = '';
    this.detailHint = element('div', 'inventory-detail-hint');
    this.detailActions = element('div', 'inventory-actions');
    this.detailActions.setAttribute('aria-label', '当前物件操作');
    this.detail.addEventListener('scroll', this.updateDetailOverflow, { passive: true });
    this.detail.addEventListener('toggle', this.updateDetailOverflow, true);
    this.detail.addEventListener('change', this.updateDetailOverflow);
    if (this.options!.mode === 'rift') {
      this.detail.addEventListener('focusin', () => this.renderFooter());
      this.detail.addEventListener('focusout', () => this.renderFooter());
    }
    detailColumn.append(this.detail, this.detailHint, this.detailActions);
    body.append(this.lists.nearby.column, this.lists.main.column);
    const bottom = element('footer', 'inventory-bottom');
    this.message = element('div', 'inventory-message'); this.message.setAttribute('role', 'status'); this.message.setAttribute('aria-live', 'polite');
    const bottomRow = element('div', 'inventory-bottom-row');
    const help = element('span', 'inventory-key-help', embedded ? '↑↓ 查看 · Enter 操作' : this.options!.mode === 'prepare' ? '方向键选择　Tab 切换选项' : '↑↓ 查看 · Enter 操作 · Tab / Esc 合上');
    this.prepareHelp = help;
    this.primary = button('inventory-primary', '', () => this.primaryAction());
    if (this.options!.mode === 'prepare') {
      this.prepareBack = button('inventory-prepare-back', '返回污染选择', () => this.showPreparePollution());
      this.prepareBack.hidden = true;
      close.replaceChildren(element('kbd','','Esc'),element('span','','返回净化点'));
      bottomRow.append(close,this.prepareBack);
    }
    bottomRow.append(help, this.primary); bottom.append(this.message, bottomRow);
    if (this.options!.mode === 'prepare') {
      this.prepareViewport = element('div', 'inventory-prepare-viewport');
      this.preparePollution = element('div', 'inventory-prepare-pollution');
      this.prepareNarration = element('p', 'inventory-prepare-narration');
      this.prepareNarration.setAttribute('aria-live', 'polite');
      this.preparePollution.append(this.gradePanel, this.prepareNarration);
      this.prepareViewport.append(this.preparePollution);
      panel.append(header, this.prepareViewport, bottom);
      panel.dataset.prepareView = 'pollution';
    } else {
      panel.append(header, this.gradePanel);
      if (this.options!.mode === 'rift') {
        this.physiology = element('section', 'inventory-physiology');
        this.physiology.setAttribute('aria-label', '身体与视野');
        this.physiology.hidden = true;
        this.physiology.append(element('h3', 'inventory-physiology-title', '身体'));
        const facts = element('dl', 'inventory-physiology-facts');
        this.physiologyValues = [];
        for (const [key, label] of [
          ['assimilation', '总同化'], ['sight', '当前正前方视距'],
          ['patrol', '巡逻兵正面视距（示例）'], ['detection', '巡逻敌人的感知距离'],
        ] as const) {
          const fact = element('div', 'inventory-physiology-fact');
          fact.dataset.physiology = key;
          const value = element('span', 'inventory-physiology-value');
          const reading = element('dd');
          const comparison = key === 'patrol' ? element('span', 'inventory-physiology-comparison') : undefined;
          if (key === 'sight') fact.title = '当前视距已计入装备与临时效果。墙壁仍会遮挡视线。';
          if (key === 'patrol') {
            fact.title = '假设普通巡逻兵仍在原路上巡逻，正前方无遮挡。视野狭窄、离岗、追击或受道具影响时，距离会不同。听觉另计。';
          }
          if (key === 'detection') {
            fact.title = '同源时敌人更难察觉你，异源时更容易。响声仍会引起警觉。';
            reading.append(element('span', 'inventory-physiology-baseline', '未同化时的'));
          }
          reading.append(value);
          if (comparison) reading.append(comparison);
          fact.append(element('dt', '', label), reading); facts.append(fact);
          this.physiologyValues.push({ fact, value, comparison });
        }
        this.physiology.append(facts, element('p', 'inventory-sources'), element('p', 'inventory-affinity'), element('p', 'inventory-patrol-note',
          '按普通巡逻兵在岗、未追击且视线无遮挡时估算。响声仍会引起警觉。'));
        panel.append(this.physiology);
      }
      panel.append(this.gearStrip, filters, body, detailColumn, bottom);
    }
    panel.addEventListener('pointerdown', event => event.stopPropagation());
    panel.addEventListener('click', event => event.stopPropagation());
    panel.addEventListener('wheel', event => event.stopPropagation(), { passive: true });
    if (!embedded) { this.backdrop = element('div', 'game-panel-backdrop scene-menu-backdrop'); getDomUiRoot().append(this.backdrop); }
    if (this.options!.mode === 'prepare') {
      this.backdrop?.classList.add('inventory-prepare-backdrop');
      const canvas = element('canvas', 'inventory-prepare-veil');
      canvas.setAttribute('aria-hidden', 'true');
      getDomUiRoot().append(canvas); this.prepareCanvas = canvas;
      try {
        this.prepareVeil = mountVeil(canvas);
        this.prepareMotionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.prepareMotionPreference.addEventListener('change', this.preparationMotionChanged);
        this.preparationMotionChanged();
      }
      catch (error) { canvas.dataset.error = error instanceof Error ? error.message : String(error); canvas.hidden = true; }
    }
    (this.options!.mount ?? getDomUiRoot()).append(panel); this.panel = panel;
  }

  private makeList(lane: Lane, title: string): ListElements {
    const column = element('div', 'inventory-list-column');
    const heading = element('div', 'inventory-column-heading'); const label = element('span', '', title); const count = element('strong'); heading.append(label, count);
    const list = element('div', 'inventory-list'); list.dataset.lane = lane; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', title);
    const position = element('div', 'inventory-position');
    column.append(heading, list, position);
    list.addEventListener('scroll', () => this.renderPosition(lane), { passive: true });
    return { column, heading: label, count, list, position, rows: new Map(), ids: [] };
  }

  private visibleItems(lane: Lane): InventoryPanelItem[] {
    let list = this.filter === 'discovered' ? lane === 'main' ? [...this.snapshot?.discoveries ?? []] : [] : this.items.filter(item => {
      if (lane === 'nearby') return this.exchange && item.location === 'ground' && (this.filter === 'all' || item.kind === this.filter);
      if (item.location === 'ground') return false;
      if (this.options?.mode === 'rift' && this.isEquipped(item)) return false;
      if ((this.options?.mode === 'rift' || this.exchange) && item.location !== 'carried') return false;
      return this.filter === 'all' || item.kind === this.filter;
    });
    if (this.finder?.value) list = list.filter((i) => matchesItem(i, this.finder!.value));
    if (this.sort === 'quality') list.sort(byQuality);
    if (this.sort === 'uses') list.sort((a, b) => (a.usesRemaining ?? Infinity) - (b.usesRemaining ?? Infinity));
    if (this.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || (b.qualityRank ?? 0) - (a.qualityRank ?? 0) || a.id.localeCompare(b.id));
    if (this.sort === 'weight') list.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
    return list;
  }

  private render(): void {
    if (!this.panel || !this.snapshot) return;
    this.renderDepartureGrades();
    if (this.options?.mode === 'prepare') {
      this.room?.update(this.snapshot);
      this.renderFooter();
      return;
    }
    this.renderPhysiology();
    this.renderGear();
    this.panel.classList.toggle('is-exchange', this.exchange);
    this.lists.nearby!.column.hidden = !this.exchange;
    this.lists.nearby!.heading.textContent = '附近';
    this.lists.nearby!.list.setAttribute('aria-label', '附近物件');
    this.lists.main!.heading.textContent = this.options?.mode === 'rift' ? '本趟拾获' : this.filter === 'discovered' ? '发现过的物件（含已消耗和遗失的物件）' : '全部物件';
    for (const [filter, control] of this.filters) { control.classList.toggle('is-current', filter === this.filter); control.setAttribute('aria-pressed', String(filter === this.filter)); }

    const previousIds = this.lists[this.lane]?.ids ?? [];
    const oldIndex = Math.max(0, previousIds.indexOf(this.focusId ?? ''));
    this.renderList('nearby'); this.renderList('main');
    if (!this.exchange) this.lane = 'main';
    const active = this.lists[this.lane]!;
    const fitting = this.gearIndex >= 0;
    if (!active.ids.includes(this.focusId ?? '') && !fitting) {
      const other: Lane = this.lane === 'nearby' ? 'main' : 'nearby';
      if (!active.ids.length && this.lists[other]!.ids.length && this.exchange) this.lane = other;
      const current = this.lists[this.lane]!;
      this.focusId = current.ids[Math.min(oldIndex, current.ids.length - 1)] ??
        (this.filter === 'all' ? this.snapshot.fieldGear?.[0]?.id : null) ?? null;
    }
    for (const [lane, scroll] of this.pendingScroll) { this.lists[lane]!.list.scrollTop = scroll; this.renderPosition(lane); }
    this.pendingScroll.clear();
    this.renderSelection(); this.renderDetail(); this.renderFooter();
  }

  private get gearIndex(): number {
    return this.readOnlyGear.findIndex(button => button.dataset.gearId === this.focusId);
  }

  private renderGear(): void {
    const gear = this.snapshot?.fieldGear ?? [];
    const signature = JSON.stringify(gear.map(i => [i.id, i.equippedLabel, i.icon, i.quality, i.usesRemaining]));
    if (this.gearSignature === signature) return;
    this.gearSignature = signature;
    this.gearStrip.hidden = !gear.length;
    this.gearStrip.replaceChildren(element('span', '', '已装配'));
    this.readOnlyGear = gear.map(item => {
      const b = button('inventory-gear', '', () => this.select(item.id, this.lane, false));
      b.title = itemLabel(item, item.equippedLabel);
      b.dataset.gearId = item.id;
      b.setAttribute('aria-label', b.title);
      putIcon(b, item);
      this.gearStrip.append(b);
      return b;
    });
    this.gearStrip.append(element('small','', '负重 ' + formatWeight(this.snapshot?.equippedWeight ?? 0)));
  }

  private renderPhysiology(): void {
    if (!this.physiology) return;
    const body = this.snapshot?.physiology;
    this.physiology.hidden = !body;
    if (!body) return;
    const effect = body.effect;
    const affinity = this.physiology.querySelector<HTMLElement>('.inventory-affinity')!;
    const roster = this.physiology.querySelector<HTMLElement>('.inventory-sources')!;
    const lines = effect && body.composition ? sourceRows(body.composition, effect.primary)
      .map(r => (r.active ? '主源 ' : '') + r.name + ' ' + bodyPercent(r.points)).join('　') : '';
    if (roster.textContent !== lines) roster.textContent = lines;
    const effectLine = effect?.primary ? relationName(effect) + '　' + fieldEffectText(effect)
      : effect && lines ? '无主源，未受适应或排斥影响' : '';
    if (affinity.textContent !== effectLine) {
      affinity.textContent = effectLine;
      affinity.dataset.relation = effect?.relation;
    }
    const hint = this.physiology.querySelector<HTMLElement>('.inventory-patrol-note')!;
    if (hint.hidden !== !!effect?.primary) hint.hidden = !!effect?.primary;
    const percent = body.unprovokedPerceptionPercent;
    const values = [
      body.assimilation == null ? '' : bodyPercent(body.assimilation),
      body.forwardSight ?? '',
      body.patrolSight ?? '',
      !body.patrolSight && percent !== undefined ? bodyPercent(percent) : '',
    ];
    for (let index = 0; index < values.length; index++) {
      const text = values[index]!;
      const { fact, value, comparison } = this.physiologyValues[index]!;
      if (fact.hidden !== !text) fact.hidden = !text;
      if (value.textContent !== text) value.textContent = text;
      if (comparison) {
        const note = !text || percent === undefined || percent === 100 ? ''
          : '比未同化时' + (percent > 100 ? '远 ' : '短 ') + bodyPercent(Math.abs(100 - percent));
        if (comparison.textContent !== note) comparison.textContent = note;
      }
    }
  }

  private renderDepartureGrades(): void {
    const grades = this.snapshot?.departureGrades;
    this.gradePanel.hidden = this.options?.mode !== 'prepare';
    if (this.gradePanel.hidden) return;
    const worlds = grades?.destinations;
    const place = worlds ? sourceName(worlds.selected) + ' · ' : '';
    this.prepareContext.textContent = this.prepareView === 'equipment'
      ? place + (grades?.options.find(option => option.id === grades.selected)?.label ?? '原有出行条件')
      : worlds ? '去向与污染' : '选择污染程度';
    const physiology = this.snapshot?.physiology;
    if (physiology?.reading) {
      const affinity = physiology.effect?.primary ? ' · ' + relationName(physiology.effect) : '';
      const link = button('body-link', '总同化 ' + bodyPercent(physiology.reading.amount) + affinity, () => {
        if (this.busy) return;
        if (this.prepareView !== 'equipment') this.showPrepareEquipment();
        this.room?.showBody();
      });
      link.title = '查看同化来源和本趟风险';
      this.prepareContext.append(' · ', link);
    }
    if (this.prepareView === 'equipment') this.prepareContext.append(this.preparationLoad);
    const title = this.panel?.querySelector('.inventory-title');
    if (title) title.textContent = this.prepareView === 'equipment' ? '行装' : '裂隙彼端';
    const exit = this.panel?.querySelector<HTMLElement>('.inventory-close kbd');
    if (exit) exit.hidden = this.prepareView === 'equipment';
    if (!grades) {
      this.prepareHelp.textContent = this.prepareView === 'equipment' ? '方向键查看 · Enter 确认 · Tab 切换选项' : 'Tab 切换选项 · Esc 离开';
      this.gradePanel.replaceChildren(element('p', 'inventory-grade-legacy', '沿旧路出发 · 沿用原有出行条件'));
      return;
    }
    const grade = this.selectedPreparationGrade();
    const opening = physiology?.opening;
    const effect = physiology?.effect;
    const gearSight = opening ? this.snapshot?.forecast?.({ high: opening.pollution >= 75 }).sight : undefined;
    const estimate = grade && opening && physiology.reading
      ? metresText(effect ? forecastPrimarySight(grade, opening.pollution, effect, gearSight, opening.visionScale)
        : forecastSight(grade, opening.pollution, physiology.reading.amount, gearSight, opening.visionScale))
      : '';
    const signature = JSON.stringify([grades, estimate, effect, physiology?.firstContact]);
    if (signature === this.gradeSignature) return;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : undefined;
    this.gradeSignature = signature;
    this.gradePanel.replaceChildren();
    this.gradePanel.classList.toggle('has-destinations', !!worlds);
    const choices = element('div', 'inventory-grade-options');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', '选择本趟污染程度');
    for (const option of grades.options) {
      const control = button('inventory-grade-option', option.label, () => {
        if (this.busy) return;
        this.options?.onSelectDepartureGrade?.(option.id);
        this.update();
      });
      control.dataset.departureGrade = option.id;
      control.setAttribute('aria-pressed', String(option.id === grades.selected));
      choices.append(control);
    }
    this.gradePanel.dataset.severity = grades.selected;
    this.gradePanel.insertAdjacentHTML('afterbegin',riftPrint(grades.selected));
    this.gradePanel.append(choices);
    if (worlds && effect && grade) {
      const section = element('section', 'rift-destination');
      section.dataset.relation = effect.relation;
      const repairing = worlds.drawn && worlds.options.some(o => o.id !== worlds.drawn && o.enabled);
      const instruction = !worlds.drawn
        ? `可自选 ${worlds.remaining} / ${DIRECTED_VISITS} 次，之后随机前往一地`
        : repairing ? `随机去向为${sourceName(worlds.drawn)}，可先回同源地收集维修薪柴`
        : '随机去向已定。带回新物品或薪柴，恢复自选。';
      const caption = element('div', 'rift-route-caption');
      caption.append(element('span', '', '去向'), element('span', '', instruction));
      const destinations = element('div', 'rift-destination-options');
      destinations.setAttribute('role', 'group');
      destinations.setAttribute('aria-label', '选择目的地 · ' + instruction);
      for (const { id, enabled } of worlds.options) {
        const control = button('rift-world', sourceName(id), () => {
          if (this.busy) return;
          this.options?.onSelectDestination?.(id);
          this.update();
        });
        const selected = id === worlds.selected;
        control.setAttribute('aria-pressed', String(selected));
        control.dataset.destination = id;
        control.disabled = !enabled;
        control.tabIndex = selected ? 0 : -1;
        if (id === effect.primary) control.append(element('span', 'rift-home', '同源'));
        destinations.append(control);
      }
      const facts = element('div', 'rift-relation');
      facts.setAttribute('aria-live', 'polite');
      const info = effect.primary ? '主源 ' + sourceName(effect.primary) + ' ' + bodyPercent(effect.points)
        : physiology?.reading?.amount === 100 ? '同化已满。可回培养藏疗愈。'
        : physiology?.firstContact ? '首次在一趟内搜完两处，会留下当地同化。' : '满污后继续停留，会增加当地同化。';
      facts.append(element('strong', '', effect.primary ? relationName(effect) : physiology?.firstContact && physiology.reading?.amount !== 100 ? '首次接触' : '无主源'), element('span', '', info));
      if (effect.primary) facts.append(element('span', '', effect.friendly ? '污染物不再攻击你' : '移速 ' + factorChange(effect.speedFactor)));
      section.append(caption, destinations, facts);
      this.gradePanel.append(section);
    }
    const selected = grades.options.find(option => option.id === grades.selected);
    for (const control of choices.querySelectorAll<HTMLButtonElement>('button')) control.tabIndex = control.dataset.departureGrade === grades.selected ? 0 : -1;
    const facts = element('div', 'inventory-grade-facts');
    facts.setAttribute('aria-live', 'polite');
    const copy = grade ? PREPARATION_THREAT_COPY[grade] : null;
    if (copy) {
      const risk = element('div', 'inventory-grade-fact inventory-grade-danger');
      const horizon = element('div', 'inventory-grade-horizon');
      horizon.append(element('p', 'inventory-grade-risk', copy.risk));
      if (estimate) horizon.append(element('span', 'inventory-grade-sight', '预计视距 ' + estimate));
      const description = effect?.friendly ? '巡兵与巨兽会放过你。\n踏过污迹仍会加深污染。'
        : effect?.relation === 'foreign' && grade
        ? copy.facts.split('|')[0] + '\n巡兵索敌 ' + metresText(forecastPrimaryPatrolSight(grade, effect))
        : copy.facts.split('|').join('\n');
      risk.append(element('span', 'inventory-grade-fact-label', '环境'), horizon,
        element('p', 'inventory-grade-description', description));
      const preparation = element('div', 'inventory-grade-fact inventory-grade-response');
      const advice = effect?.lethal ? '敌人一击就可能致命。降低污染档位也无法消除排斥。'
        : effect?.friendly ? '换到其他裂隙，友好会变成排斥。'
        : effect?.relation === 'foreign' ? '污染增长更快，敌人更容易发现你，受击也更重。' : copy.response;
      preparation.append(element('span', 'inventory-grade-fact-label', '行前准备'), element('p', 'inventory-grade-preparation', advice));
      const resources = element('div', 'inventory-grade-fact inventory-grade-resources');
      resources.append(element('span', 'inventory-grade-fact-label', '深处资源'), element('p', 'inventory-grade-reward', copy.resources));
      facts.append(risk, preparation, resources);
    } else if (selected) {
      facts.append(element('p', 'inventory-grade-risk', selected.risk));
    }
    this.gradePanel.append(facts);
    if (focused?.departureGrade || focused?.destination)
      this.gradePanel.querySelector<HTMLElement>(focused.destination ? '[data-destination][aria-pressed=true]'
        : '[data-departure-grade][aria-pressed=true]')?.focus({ preventScroll: true });
  }

  private renderList(lane: Lane): void {
    const view = this.lists[lane]!;
    const items = this.visibleItems(lane), ids = items.map(item => item.id);
    view.list.setAttribute('aria-multiselectable', String(this.exchange));
    const keep = new Set(ids); const scroll = view.list.scrollTop;
    for (const [id, row] of view.rows) if (!keep.has(id)) { row.remove(); view.rows.delete(id); }
    view.list.querySelector('.inventory-empty')?.remove();
    for (const [index, item] of items.entries()) {
      let row = view.rows.get(item.id);
      if (!row) {
        row = button('inventory-item', '', () => { this.select(item.id, lane, false); if (this.exchange) { const current = this.item(item.id); if (current) this.togglePick(current); } });
        row.dataset.itemId = item.id; row.dataset.lane = lane; row.setAttribute('role', 'option'); row.tabIndex = -1;
        row.addEventListener('focus', () => { if (this.focusId !== item.id || this.lane !== lane) this.select(item.id, lane, false); });
        view.rows.set(item.id, row);
      }
      const itemSignature = JSON.stringify([this.exchange, item]);
      if (row.dataset.signature !== itemSignature) {
        row.dataset.signature = itemSignature;
        const icon = element('span', 'inventory-item-image'); putIcon(icon, item);
        const copy = element('span', 'inventory-item-copy');
        const caption = this.exchange ? [item.quality, item.stageLabel] : [
          item.quality, itemState(item), item.offering ? `${item.offering.current} / ${item.offering.need} 点` : itemRemainder(item),
        ];
        const name = this.exchange && item.baseName ? item.baseName : item.name;
        copy.append(element('span', 'inventory-item-name', name), element('span', 'inventory-item-caption', caption.filter(Boolean).join(' · ')));
        row.replaceChildren(icon, copy);
        if (this.options?.mode === 'rift') row.append(element('span', 'inventory-item-weight', formatWeight(item.weight)));
        // The option's accessible name carries the full affixed name, grade
        // and weight. The shortened visible caption would repeat them.
        for (const child of row.children) child.setAttribute('aria-hidden', 'true');
        row.setAttribute('aria-label', itemLabel(item, itemState(item)) + (this.options?.mode === 'rift' ? `，负重 ${formatWeight(item.weight)}` : ''));
      }
      // Do not re-append every keyed node: moving the focused node can lose
      // focus and browser scroll even when all instance IDs remain unchanged.
      if (view.list.children[index] !== row) view.list.insertBefore(row, view.list.children[index] ?? null);
    }
    if (!items.length) view.list.append(element('div', 'inventory-empty', lane === 'nearby' ? '附近没有这一类物件' : this.options?.mode === 'rift' && this.filter==='all' ? '本趟尚无拾获' : this.filter==='discovered' ? '还没有辨认过的物件' : '没有这一类物件'));
    view.ids = ids; view.list.scrollTop = scroll;
    this.renderPosition(lane);
  }

  private renderPosition(lane: Lane): void {
    const view = this.lists[lane]; if (!view) return;
    const count = view.ids.length;
    if (!count) { view.position.textContent = ''; return; }
    const top = view.list.scrollTop, bottom = top + view.list.clientHeight;
    // Multi-line names in a two-lane exchange can make each row a different height.
    const indexAt = (y: number) => {
      let lo=0, hi=count;
      while(lo<hi){
        const mid=(lo+hi)>>>1, row=view.rows.get(view.ids[mid]!)!;
        if(row.offsetTop+row.offsetHeight<=y)lo=mid+1;
        else hi=mid;
      }
      return Math.min(count,lo+1);
    };
    view.position.textContent = `${indexAt(top)}–${indexAt(Math.max(top,bottom-1))} / ${count}`;
  }

  private select(id: string, lane: Lane, focus: boolean): void {
    this.focusId = id; this.lane = lane; this.localMessage = '';
    if (focus && this.gearIndex >= 0) this.readOnlyGear[this.gearIndex]?.focus({preventScroll:true});
    else if (focus) {
      const view = this.lists[lane]!; const row = view.rows.get(id);
      row?.focus({ preventScroll: true });
      if (row) {
        const top = row.offsetParent === view.list ? row.offsetTop : row.offsetTop - view.list.offsetTop;
        if (top < view.list.scrollTop) view.list.scrollTop = top;
        else if (top + row.offsetHeight > view.list.scrollTop + view.list.clientHeight) view.list.scrollTop = top + row.offsetHeight - view.list.clientHeight;
      }
    }
    this.renderSelection(); this.renderDetail(); this.renderFooter();
  }

  private renderSelection(): void {
    for (const button of this.readOnlyGear) button.setAttribute('aria-pressed',String(button.dataset.gearId===this.focusId));
    for (const lane of ['main', 'nearby'] as const) for (const [id, row] of this.lists[lane]!.rows) {
      const looking = this.focusId === id && this.lane === lane;
      row.classList.toggle('is-looking', looking); row.classList.toggle('is-picked', this.picks.has(id) || this.takes.has(id));
      row.setAttribute('aria-selected', String(this.exchange ? this.picks.has(id) || this.takes.has(id) : looking));
      row.tabIndex = looking ? 0 : -1;
    }
  }

  private refreshWords?: () => void;

  private renderDetail(): void {
    const item = this.item(this.focusId);
    const signature = JSON.stringify([item, this.snapshot?.equipment, this.options?.mode, this.picks.has(item?.id ?? ''), this.takes.has(item?.id ?? '')]);
    if (signature === this.detailSignature) return;
    this.detailSignature = signature;
    this.refreshWords = undefined;
    this.cancelDiscardHold();
    const scroll = this.detail.dataset.itemId === item?.id ? this.detail.scrollTop : 0;
    this.detail.dataset.itemId = item?.id ?? '';
    const expanded = new Set([...this.detail.querySelectorAll<HTMLDetailsElement>('details[open]')].filter(node => node.dataset.itemId === item?.id).map(node => node.dataset.label));
    this.detail.replaceChildren();
    this.detailActions.replaceChildren();
    this.detail.classList.toggle('is-empty', !item);
    if (!item) {
      this.detail.append(element('h3','','物件记录'),element('p', '', this.exchange ? '选择附近的物件，查看拿取后的负重。' : '选中物件后，可以在这里查看它的用途。'));
      this.detailHint.textContent = '';
      return;
    }
    const art = element('div', `inventory-art${item.kind === 'weapon' ? ' is-weapon' : ''}`); putIcon(art, item);
    const rank = equipmentRank(item);
    const heading = element('h3', '', item.name);
    if (rank) heading.append(gearSeal(rank));
    const progress = item.offering && `${item.offering.current} / ${item.offering.need} 点`;
    const meta = [rank ? '' : item.quality, itemState(item), progress, this.options?.mode === 'rift' || rank ? `重 ${formatWeight(item.weight)}` : ''];
    this.detail.append(art, heading, element('div', 'inventory-detail-meta', meta.filter(Boolean).join(' · ')));
    if (item.usesRemaining !== undefined) {
      const remaining = element('div', 'inventory-stat inventory-detail-uses');
      const count = item.stats?.find(row => row.label.startsWith('剩余'))?.value ?? item.usesRemaining;
      remaining.append(element('span', '', item.kind === 'weapon' ? '耐久度' : item.useUnit === '趟' ? '剩余趟数' : '剩余次数'), element('strong', '', item.kind === 'weapon' ? `${item.usesRemaining} / ${item.maxDurability ?? '—'}` : String(count)));
      this.detail.append(remaining);
    }
    if (item.flaw && item.kitSlot !== 'lantern') this.detail.append(element('p', 'inventory-flaw', item.flaw));
    if (item.direct?.length && this.options?.mode === 'catalog')
      this.detail.append(
        directPicker(item, (mechanism) => void this.dispatch({ type: 'direct', itemId: item.id, mechanism })),
      );
    else if (item.directReason && this.options?.mode === 'catalog')
      this.detail.append(element('p', 'direct-locked', item.directReason));
    if (item.description) this.detail.append(element('p', '', item.description));
    const lines = (item.words ?? []).map(word => {
      const line = element('p', 'inventory-word', word.label + '　' + word.text);
      this.detail.append(line);
      return { line, word };
    });
    if (this.gearIndex >= 0 && this.options?.getFieldGear &&
      lines.some(({word}) => word.mechanism || (word.condition && word.condition !== 'always'))) {
      this.refreshWords = () => {
        const z = this.options?.getFieldGear?.();
        if (!z) return;
        for (const {line, word} of lines) {
          const text = wordLabel(word, z) + '　' + word.text;
          if (line.textContent !== text) line.textContent = text;
        }
      };
      this.refreshWords();
    }
    if (item.stats?.some(stat=>stat.comparison !== undefined)) this.detail.append(element('div','inventory-comparing','已装配　→　当前物件'));
    for (const stat of item.stats ?? []) {
      if (stat.comparison === undefined && ((stat.label === '品质' && item.quality?.includes(String(stat.value)))
        || (stat.label === '负重' && (rank || this.options?.mode === 'rift')) || (stat.label === '供奉进度' && item.offering)
        || (stat.label === '耐久上限' && item.usesRemaining !== undefined)
        || (stat.label.startsWith('剩余') && item.usesRemaining !== undefined))) continue;
      const line = element('div', 'inventory-stat'); line.append(element('span', '', stat.label), element('strong', '', stat.comparison !== undefined ? `${stat.comparison} → ${stat.value}` : String(stat.value))); this.detail.append(line);
    }
    if (item.kitSlot === 'lantern' && item.flaw) this.detail.append(element('p', 'inventory-flaw', '挂饰代价　' + item.flaw));
    const actions = this.detailActions;
    const action = (label: string, run: () => void, disabled = false) => { const control = button('inventory-action', label, run); control.disabled = disabled; actions.append(control); };
    if (this.options?.mode !== 'rift') {
      if (item.canOffer && this.options?.onOffering) action('前往供奉台', () => this.goToOffering());
      if (this.options?.mode === 'catalog' && !item.discovery && item.location === 'stash' && !this.isEquipped(item)) {
        const warning = element('div', 'discard-warning', itemLabel(item) + '。丢弃后无法找回，也没有返还。');
        actions.prepend(warning);
        actions.append(this.makeDiscardControl(item));
      }
      if (item.location === 'defense') this.detail.append(element('p', 'inventory-locked-note', '已放上供奉台。取下后仍保留供奉进度。'));
    } else if (this.exchange && !this.isEquipped(item)) {
      action(item.location === 'ground' ? (this.takes.has(item.id) ? '取消拿取' : '选为拿取') : (this.picks.has(item.id) ? '取消放下' : '选为放下'), () => this.togglePick(item), item.location !== 'ground' && (item.location !== 'carried' || this.isEquipped(item)));
    }
    if (item.preview) this.detail.append(element('p', 'inventory-preview', item.preview));
    if (this.options?.mode === 'rift' && this.isEquipped(item)) this.detail.append(element('p', 'inventory-locked-note', item.kitSlot === 'lantern' ? '提灯始终随身携带，出发前可以更换挂饰。' : '离开裂隙后才能更换行装。'));
    const comparison = this.snapshot?.compare?.(item.id);
    const explanations = [...(item.explanations ?? [])];
    if (comparison) explanations.unshift({ label: '试装对比', text: comparison });
    for (const explanation of explanations) {
      const disclosure = element('details', 'inventory-explanation');
      disclosure.dataset.itemId = item.id; disclosure.dataset.label = explanation.label;
      disclosure.open = expanded.has(explanation.label);
      disclosure.append(element('summary', '', explanation.label), element('p', '', explanation.text));
      this.detail.append(disclosure);
    }
    this.detail.scrollTop = scroll;
    this.updateDetailOverflow();
  }

  private updateDetailOverflow = (): void => {
    const hasMore = this.detail.scrollTop + this.detail.clientHeight < this.detail.scrollHeight - 1;
    this.detailHint.textContent = hasMore ? '向下滚动查看 ↓' : this.detail.scrollTop > 0 ? '↑ 向上查看' : '';
  };

  private makeDiscardControl(item: InventoryPanelItem): HTMLButtonElement {
    const control = button('inventory-action inventory-discard', '长按永久丢弃', () => {
      if (!this.busy) this.showMessage('按住此按钮或 Enter / Space，松开取消。');
    });
    control.dataset.discardId = item.id;
    control.setAttribute('aria-label', `长按永久丢弃 ${itemLabel(item)}，无法找回，没有返还`);
    control.style.setProperty('--discard-hold-duration', `${DISCARD_HOLD_MS}ms`);
    control.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.busy) return;
      event.preventDefault(); control.focus({ preventScroll: true }); this.startDiscardHold(control);
    });
    control.addEventListener('pointerleave', this.cancelDiscardHold);
    control.addEventListener('blur', this.cancelDiscardHold);
    return control;
  }

  private startDiscardHold(control: HTMLButtonElement): void {
    if (this.busy || this.discardTimer !== null || this.options?.mode === 'rift') return;
    const id = control.dataset.discardId, item = id ? this.item(id) : undefined;
    if (!item || item.location !== 'stash' || this.isEquipped(item)) return;
    this.discardControl = control;
    control.classList.add('is-holding');
    this.showMessage('松开即可取消丢弃。');
    const revision = this.revision;
    this.discardTimer = setTimeout(() => {
      const current = this.item(item.id);
      const valid = revision === this.revision && control.isConnected && document.activeElement === control
        && !document.hidden && current?.location === 'stash' && !this.isEquipped(current);
      this.cancelDiscardHold();
      if (valid) void this.dispatch({ type: 'discard', itemId: item.id });
    }, DISCARD_HOLD_MS);
  }

  private cancelDiscardHold = (): void => {
    if (this.discardTimer !== null) clearTimeout(this.discardTimer);
    this.discardTimer = null;
    if (this.discardControl) {
      this.discardControl.classList.remove('is-holding');
      this.discardControl = null;
      this.localMessage = ''; this.renderFooter();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (this.discardControl && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); event.stopImmediatePropagation(); this.cancelDiscardHold();
    }
  };

  private preview(): { result: number; added: number; removed: number } {
    const sum = (ids: Set<string>) => this.items.reduce((total, item) => total + (ids.has(item.id) ? item.weight : 0), 0);
    const added = sum(this.takes), removed = sum(this.picks);
    return { added, removed, result: (this.snapshot?.weight ?? 0) + added - removed };
  }

  private renderFooter(): void {
    if (!this.panel || !this.snapshot) return;
    if (this.options?.mode === 'prepare' && this.prepareView === 'equipment') {
      // Actual equipment only. Simulated cargo belongs to the full-kit page.
      const fit = this.room?.preview;
      const { weight, capacity } = fit ?? this.snapshot;
      const delta = weight - this.snapshot.weight;
      const suffix = fit?.trial && delta ? '（' + (delta > 0 ? '+' : '−') + formatWeight(Math.abs(delta)) + '）' : '';
      const label = fit?.trial ? '试装后负重 ' : '负重 ';
      const reading = label + formatWeight(weight) + ' / ' + formatWeight(capacity) + suffix;
      if (this.preparationLoad.textContent !== reading) this.preparationLoad.textContent = reading;
      this.preparationLoad.classList.toggle('is-over', weight > capacity);
    }
    const preview = this.preview(); const changed = this.exchange && (this.takes.size > 0 || this.picks.size > 0);
    this.weight.hidden = this.options?.mode !== 'rift';
    if (!this.weight.hidden) {
      this.weight.replaceChildren(document.createTextNode(this.exchange ? '当前负重' : '负重'),
        element('strong', '', `${formatWeight(this.snapshot.weight)} / ${formatWeight(this.snapshot.capacity)}`));
      this.closeShortcut.textContent = changed ? 'Tab' : 'Esc';
      this.closeShortcut.parentElement!.setAttribute('aria-keyshortcuts', changed ? 'Tab' : 'Escape Tab');
    }
    if (this.options?.mode === 'rift' && this.snapshot.survival) {
      this.weight.append(element('span', 'inventory-survival', bagSurvivalText(this.snapshot.survival)));
    }
    this.weight.classList.toggle('is-over', this.snapshot.weight > this.snapshot.capacity);
    this.lists.nearby!.count.textContent = this.exchange ? `准备拿取 ${formatWeight(preview.added)}` : '';
    this.lists.main!.count.textContent = this.exchange ? `准备放下 ${formatWeight(preview.removed)}` : '';
    this.primary.hidden = false; this.primary.disabled = this.busy;
    const inspectingGear = this.options?.mode === 'rift' && this.gearIndex >= 0;
    const reading = (inspectingGear || this.exchange) && !!this.detail.querySelector('summary:focus');
    if (this.options?.mode === 'rift') {
      const hasDetails = !!this.detail.querySelector('summary');
      const cancel = changed ? '　Esc 取消' : '';
      if (reading) this.prepareHelp.textContent = '↑ ↓ 选说明　Enter 展开或收起　← 返回' + cancel;
      else if (inspectingGear) this.prepareHelp.textContent =
        '← → 换件　' + (hasDetails ? 'Enter 查看说明' : '[ ] 筛选') + cancel;
      else if (this.exchange) {
        const arrows = !hasDetails ? '← → 换列' : this.lane === 'main' ? '← 换列　→ 说明' : '← 说明　→ 换列';
        this.prepareHelp.textContent = arrows + '　空格标记' + cancel;
      } else this.prepareHelp.textContent = '↑ ↓ 查看　[ ] 筛选　Tab 合上';
    }
    if (this.exchange) {
      const over = Math.max(0, preview.result - this.snapshot.capacity);
      this.primary.disabled ||= over > 0 || !this.takes.size;
      const submit = !this.primary.disabled && !inspectingGear && !reading;
      this.primary.textContent = `${submit ? 'Enter ' : ''}放下 ${this.picks.size} 件 · 拿取 ${this.takes.size} 件`;
      const outcome = preview.result === this.snapshot.weight ? '交换后负重不变'
        : `交换后负重 ${formatWeight(preview.result)} / ${formatWeight(this.snapshot.capacity)}`;
      const status = this.localMessage || this.snapshot.message || (!this.takes.size
        ? '先标记要拿取的物件，再选择要放下的收获。'
        : over ? `${outcome}，还需腾出 ${formatWeight(over)}` : outcome);
      this.message.classList.toggle('is-over', over > 0);
      // Keep the live region quiet when only moving between the list and its details.
      if (this.message.textContent !== status) this.message.textContent = status;
    } else if (this.options?.mode === 'prepare' && this.prepareView === 'pollution') {
      this.primary.dataset.prepareAction = 'next';
      this.primary.replaceChildren(element('span', '', '整理行装'), element('kbd', '', 'Enter'));
      this.primary.setAttribute('aria-label', '整理行装');
      this.message.textContent = this.departureCost();
    } else if (this.options?.mode === 'prepare' && this.options.onDepart) {
      const grades = this.snapshot.departureGrades;
      const grade = grades?.options.find(option => option.id === grades.selected)?.label;
      const fitting = this.room?.preview;
      const trying = !!fitting?.trial;
      const guidance = fitting?.trial && fitting.weight > fitting.capacity
        ? '试装后超重，请减轻负重或提高携行上限'
        : '';
      this.primary.dataset.prepareAction = 'depart';
      this.primary.replaceChildren(element('span', '', trying ? '按现有装配出发' : '踏入裂隙'), element('kbd', '', 'Shift + Enter'));
      this.primary.setAttribute('aria-label', `${grade ? `${grade} · ` : ''}${trying ? '按现有装配出发' : '踏入裂隙'}`); this.primary.disabled ||= this.snapshot.canDepart === false;
      this.message.textContent = [...new Set([this.snapshot.departReason, this.localMessage || this.snapshot.message].filter(Boolean))].join(' ') || guidance || this.departureCost();
    } else {
      const item = this.item(this.focusId);
      this.primary.textContent = this.options?.mode === 'rift' ? !item || this.isEquipped(item) ? '' : 'Enter　放在脚边' : item?.canOffer && this.options?.onOffering ? 'Enter 前往供奉台' : '仅供查看';
      this.primary.disabled ||= this.options?.mode === 'catalog' ? !(item?.canOffer && this.options.onOffering) : !item || item.location === 'defense' || (this.options?.mode === 'rift' && this.isEquipped(item)) || (this.options?.mode !== 'rift' && item.kind === 'weapon' && this.isEquipped(item)) || (this.options?.mode !== 'rift' && item.kind === 'contaminant' && item.toolSlots?.length === 0 && !(item.canOffer && this.options?.onOffering));
      this.primary.hidden = this.primary.disabled || this.options?.mode === 'catalog';
      this.message.textContent = this.localMessage || this.snapshot.message || (this.options?.mode === 'rift'
        ? '' : this.filter === 'discovered' ? '这里记录已经见过的物件，实际库存请查看「全部」。' : '到裂隙入口整理行装。尚未鉴定的物件需要先拿去供奉。');
    }
    this.panel.classList.toggle('is-busy', this.busy);
  }

  private togglePick(item: InventoryPanelItem): void {
    if (!this.exchange || this.busy) return;
    const target = item.location === 'ground' ? this.takes : this.picks;
    if (target === this.picks && (item.location !== 'carried' || this.isEquipped(item))) { this.localMessage = '本趟装备不能卸下'; this.renderFooter(); return; }
    if (target.has(item.id)) target.delete(item.id); else target.add(item.id);
    const fromAction = this.detailActions.contains(document.activeElement);
    this.localMessage = ''; this.renderSelection(); this.renderDetail(); this.renderFooter();
    if (fromAction) this.lists[this.lane]?.rows.get(item.id)?.focus({ preventScroll: true });
  }

  private primaryAction(): void {
    if (!this.options || !this.snapshot || this.busy) return;
    if (this.exchange) {
      if (this.takes.size && this.preview().result <= this.snapshot.capacity) void this.dispatch({ type: 'exchange', takeIds: [...this.takes], dropIds: [...this.picks] });
      return;
    }
    if (this.options.mode === 'prepare') {
      if (this.prepareView === 'pollution') this.showPrepareEquipment();
      else this.depart();
      return;
    }
    this.itemAction();
  }

  private itemAction(): void {
    const item = this.item(this.focusId); if (!item || !this.options || this.busy) return;
    if (this.exchange) { this.togglePick(item); return; }
    if (this.options.mode === 'rift') {
      if (item.location === 'carried' && !this.isEquipped(item)) void this.dispatch({ type: 'drop', itemIds: [item.id] });
    } else if (item.canOffer && this.options.onOffering) this.goToOffering();
  }

  private goToOffering(): void {
    if (!this.panel || this.busy || this.options?.mode === 'rift' || (this.options?.mode !== 'prepare' && !this.item(this.focusId)?.canOffer)) return;
    const navigate = this.options?.onOffering;
    if (!navigate) return;
    this.close();
    navigate();
  }

  private departureCost(): string {
    return this.snapshot?.physiology?.losesTreatment ? '出发后，本次定向疗愈机会将失效。' : '';
  }

  private depart(): void {
    if (this.exchange) { this.localMessage = '先完成交换，或按 Esc 保持原样'; this.renderFooter(); return; }
    if (this.options?.mode !== 'prepare' || this.prepareView !== 'equipment' || this.busy || this.snapshot?.canDepart === false || !this.panel || this.dangerPrompt) return;
    const effect = this.snapshot?.physiology?.effect;
    if (!effect?.lethal) { this.options.onDepart?.(); return; }
    // Turn the existing folio to the warning. Leave the actor and the draft in place.
    const dialog = this.dangerPrompt = element('section', 'fit-drawer rift-danger');
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'rift-danger-title');
    dialog.setAttribute('aria-describedby', 'rift-danger-info');
    const title = element('h2', '', sourceName(effect.worldId));
    title.id = 'rift-danger-title';
    const info = element('div', 'rift-danger-info');
    info.id = 'rift-danger-info';
    info.append(element('h3', '', '致命排斥'),
      element('p', '', '你很难逃开，挨上一击就可能丧命。'),
      element('p', 'rift-danger-remedy', '可先回培养藏，疗愈' + sourceName(effect.primary) + '的同化。'));
    if (this.departureCost()) info.append(element('p', 'rift-danger-remedy', this.departureCost()));
    const actions = element('div', 'fit-actions rift-danger-actions');
    const back = button('paper-tab fit-apply', '返回行装', () => this.dismissDanger());
    back.prepend(element('kbd', '', 'Esc'));
    const accept = button('risk-accepted', '仍然出发', () => {
      if (this.dangerPrompt !== dialog || this.busy || !this.panel || this.snapshot?.canDepart === false) return;
      this.dismissDanger();
      this.options?.onDepart?.();
    });
    actions.append(back, accept);
    dialog.append(element('span', 'rift-danger-source', '主源　' + sourceName(effect.primary)), title);
    dialog.insertAdjacentHTML('beforeend', riftPrint(this.selectedPreparationGrade() ?? 'medium'));
    dialog.append(info, actions, element('p', 'rift-danger-controls', '← → 选择　 Enter 确认'));
    for (const child of this.panel.children) if (child instanceof HTMLElement) child.inert = true;
    this.panel.append(dialog);
    back.focus({ preventScroll: true });
  }

  private dismissDanger(): void {
    if (!this.dangerPrompt) return;
    this.dangerPrompt.remove();
    if (this.panel) for (const child of this.panel.children) if (child instanceof HTMLElement) child.inert = false;
    this.dangerPrompt = undefined;
    this.primary.focus({ preventScroll: true });
  }

  private focusPreparePollution(): void {
    (this.gradePanel.querySelector<HTMLElement>('[data-departure-grade][aria-pressed=true]') ?? this.primary)?.focus({ preventScroll: true });
  }

  private showPrepareEquipment(): void {
    if (!this.panel || this.options?.mode !== 'prepare' || this.busy || !this.snapshot) return;
    this.prepareView = 'equipment'; this.panel.dataset.prepareView = 'equipment';
    this.room ??= new OutfitRoom({
      dispatch: action => void this.dispatch(action),
      offer: this.options.onOffering ? () => this.goToOffering() : undefined,
      trialChanged: () => { this.localMessage = ''; this.renderFooter(); },
    });
    this.prepareViewport.replaceChildren(this.room.root);
    this.prepareBack.hidden = false;
    this.prepareBack.replaceChildren(element('kbd','','Esc'),element('span','','返回污染选择'));
    this.prepareHelp.textContent = '拖动转身 · 方向键选择 · Enter 操作';
    this.localMessage = '';
    this.render();
    this.room.open();
  }

  private showPreparePollution(): void {
    if (!this.panel || this.options?.mode !== 'prepare' || this.busy) return;
    this.room?.hide();
    this.prepareView = 'pollution'; this.panel.dataset.prepareView = 'pollution';
    this.prepareViewport.replaceChildren(this.preparePollution);
    this.prepareBack.hidden = true;
    this.prepareHelp.textContent = '方向键选择　Tab 切换选项';
    this.localMessage = ''; this.renderDepartureGrades(); this.renderFooter(); this.focusPreparePollution();
  }

  private async dispatch(action: InventoryPanelAction): Promise<void> {
    if (!this.options || this.busy) return;
    const options = this.options, revision = this.revision;
    const focusBefore = document.activeElement;
    this.busy = true; this.localMessage = ''; this.renderFooter();
    try {
      const result = await options.onAction(action);
      if (!this.panel || revision !== this.revision) return;
      this.localMessage = result?.message ?? '';
      if (result?.ok !== false && action.type === 'exchange') {
        this.picks.clear(); this.takes.clear();
      }
      this.busy = false;
      this.update();
      if (this.options?.mode === 'prepare') { this.renderFooter(); return; }
      this.renderSelection(); this.renderDetail(); this.renderFooter();
      if (focusBefore instanceof HTMLElement && (!focusBefore.isConnected || (focusBefore instanceof HTMLButtonElement && focusBefore.disabled)) && this.focusId) this.lists[this.lane]?.rows.get(this.focusId)?.focus({ preventScroll: true });
    } catch {
      if (!this.panel || revision !== this.revision) return;
      this.busy = false; this.localMessage = '未能完成这次操作，物件状态请重新查看'; this.update(); this.renderFooter();
    }
  }

  private remember(): void {
    for (const lane of ['main', 'nearby'] as const) this.memory.set(this.memoryKey(lane), { focus: this.lane === lane ? this.focusId : null, scroll: this.lists[lane]?.list.scrollTop ?? 0 });
  }
  private restore(): void {
    const previous = this.memory.get(this.memoryKey()); this.focusId = previous?.focus ?? null;
    for (const lane of ['main', 'nearby'] as const) this.pendingScroll.set(lane, this.memory.get(this.memoryKey(lane))?.scroll ?? 0);
  }
  private changeFilter(filter: Filter): void {
    if (filter === this.filter) return;
    this.remember(); this.localMessage = ''; this.filter = filter; this.restore(); this.render();
  }

  /** The inward arrow changes lanes. The outward arrow opens the selected
   * item's explanations without marking it or confirming an exchange. */
  private readFieldDetails(event: KeyboardEvent, target: HTMLElement | null): boolean {
    const index = this.gearIndex;
    const origin = index >= 0 ? this.readOnlyGear[index]
      : this.exchange && this.focusId ? this.lists[this.lane]?.rows.get(this.focusId) : undefined;
    if (!origin) return false;
    const key = event.key;
    const activate = key === 'Enter' || key === ' ';
    const inside = this.detail.contains(target);
    if (inside) {
      if (target === this.detail && !activate && key !== 'ArrowLeft') return false;
      if (!activate && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) return false;
    } else {
      if (target !== origin && target !== this.panel) return false;
      if (index >= 0 ? !activate : key !== (this.lane === 'main' ? 'ArrowRight' : 'ArrowLeft')) return false;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat && (activate || !inside || key === 'ArrowLeft')) return true;
    if (key.startsWith('Page') || (event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown'))) {
      this.detail.scrollTop += (key.endsWith('Up') ? -1 : 1) * (key.startsWith('Page') ? this.detail.clientHeight - 20 : 42);
      return true;
    }
    const rows = [...this.detail.querySelectorAll('summary')];
    const current = rows.findIndex(row => row === target);
    if (!rows.length || (inside && key === 'ArrowLeft') || (key === 'ArrowUp' && current <= 0)) {
      origin.focus({ preventScroll: true });
    } else {
      const next = key === 'Home' ? 0 : key === 'End' ? rows.length - 1 :
        activate ? current : current + (key === 'ArrowUp' ? -1 : 1);
      const row = rows[Math.max(0, Math.min(rows.length - 1, next))]!;
      const details = row.closest('details')!;
      row.focus({ preventScroll: true });
      if (activate || !inside) details.open = current < 0 || !details.open;
      (details.offsetHeight > this.detail.clientHeight ? row : details).scrollIntoView({ block: 'nearest' });
    }
    return true;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.panel || !this.options) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const key = event.key.toLowerCase();
    if (this.dangerPrompt) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.repeat) return;
      const controls = [...this.dangerPrompt.querySelectorAll('button')];
      if (key === 'escape') this.dismissDanger();
      else if (['tab', 'arrowright', 'arrowleft', 'arrowup', 'arrowdown'].includes(key))
        controls.find(c => c !== target)?.focus({ preventScroll: true });
      else if (!event.shiftKey && (key === 'enter' || key === ' ')) controls.find(c => c === target)?.click();
      return;
    }
    const find = this.panel.querySelector<HTMLInputElement>('.gear-find');
    if (find && find.getClientRects().length) {
      if (target === find) {
        event.stopImmediatePropagation();
        if (event.isComposing) return;
        if (key === 'escape' && find.value) {
          event.preventDefault();
          find.value = '';
          find.dispatchEvent(new Event('input'));
        } else if (key === 'escape' || key === 'enter' || key === 'tab') {
          event.preventDefault();
          const focus =
            this.panel.querySelector<HTMLElement>('.fit-choice[aria-pressed="true"],.inventory-item.is-looking') ??
            this.panel.querySelector<HTMLElement>('.fit-choice');
          (focus ?? this.panel).focus({ preventScroll: true });
        }
        return;
      }
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        find.focus();
        find.select();
        return;
      }
    }
    if (this.options.mode === 'catalog' && directKey(event, this.panel, () =>
      this.lists.main?.rows.get(this.focusId ?? '')?.focus({ preventScroll: true }))) return;
    // A customizable select sends option keys through the document. Esc must
    // dismiss that picker alone, and its arrows must never move a bag cursor.
    if (
      target?.closest('.gear-choose') &&
      target instanceof HTMLButtonElement &&
      ['Enter', ' '].includes(event.key)
    ) {
      event.stopImmediatePropagation();
      return;
    }
    if (target instanceof HTMLSelectElement && !['escape', 'tab'].includes(key)) {
      event.stopImmediatePropagation();
      return;
    }
    if (target instanceof HTMLOptionElement ||
        (target instanceof HTMLSelectElement && CSS.supports('selector(:open)') && target.matches(':open'))) {
      event.stopImmediatePropagation();
      return;
    }
    if (this.discardControl && (event.shiftKey || !['Enter', ' '].includes(event.key))) this.cancelDiscardHold();
    if (!event.shiftKey && (event.key === 'Enter' || event.key === ' ') && target instanceof HTMLButtonElement && target.dataset.discardId) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) this.startDiscardHold(target);
      return;
    }
    if (this.options.mode === 'rift' && (key === '[' || key === ']')) {
      event.preventDefault();event.stopImmediatePropagation();
      const values = [...this.filters.keys()];
      this.changeFilter(values[(values.indexOf(this.filter) + (key===']'?1:-1) + values.length) % values.length]!);
      this.panel.focus({preventScroll:true});
      return;
    }
    if (this.options.mode === 'catalog' && ['escape', 'tab', '[', ']'].includes(key)) return;
    if (key === 'escape' || (key === 'tab' && this.options.mode === 'rift')) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) {
        if (this.options.mode === 'prepare' && this.prepareView === 'equipment') this.showPreparePollution();
        else if (key === 'escape' && this.exchange && (this.takes.size || this.picks.size)) {
          this.takes.clear(); this.picks.clear(); this.localMessage = '已取消交换，物件保持原样。';
          this.renderSelection(); this.renderDetail(); this.renderFooter();
          if (target && !target.isConnected && this.focusId)
            this.lists[this.lane]?.rows.get(this.focusId)?.focus({ preventScroll: true });
        } else this.close();
      }
      return;
    }
    if (this.options.mode === 'rift' && ['w', 'a', 's', 'd'].includes(key)) { this.close(); return; }
    if (this.options.mode === 'prepare' && this.prepareView === 'equipment' && key === 'v' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault(); event.stopImmediatePropagation();
      if(!this.busy)this.room?.key(event,target);
      return;
    }
    if ((target?.dataset.departureGrade || target?.dataset.destination) && ['ArrowUp', 'ArrowDown', 'ArrowLeft','ArrowRight','Home', 'End', ' ', 'Enter'].includes(event.key) && !event.shiftKey) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.repeat || this.busy) return;
      const buttons = [...this.gradePanel.querySelectorAll<HTMLButtonElement>(target.dataset.destination
        ? '[data-destination]:enabled' : '[data-departure-grade]')];
      const index = buttons.indexOf(target as HTMLButtonElement);
      if (event.key==='Enter') { this.showPrepareEquipment(); return; }
      if (['ArrowUp', 'ArrowDown','ArrowLeft','ArrowRight', 'Home', 'End'].includes(event.key)) {
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, index + (event.key === 'ArrowDown'|| event.key==='ArrowRight' ? 1 : -1)));
        const next = buttons[nextIndex];
        next?.focus({ preventScroll: true }); next?.click();
      } else target.click();
      return;
    }
    if (this.options.mode === 'prepare' && target?.matches('.body-link') && !event.shiftKey && ['Enter',' '].includes(event.key)) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat && !this.busy) target.click();
      return;
    }
    if (event.key === 'Enter' && event.shiftKey) { event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) this.depart(); return; }
    if (this.options.mode === 'prepare' && target === this.primary && ['Enter', ' '].includes(event.key)) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) this.primary.click();
      return;
    }
    if (this.options.mode === 'rift' && this.readFieldDetails(event, target)) return;
    if (target?.tagName === 'SUMMARY' && ['Enter', ' '].includes(event.key)) { event.stopImmediatePropagation(); return; }
    if (target instanceof HTMLSelectElement && ['ArrowUp', 'ArrowDown', 'Home', 'End', ' ', 'Enter'].includes(event.key)) { event.stopImmediatePropagation(); return; }
    if (event.key === 'Tab') {
      event.preventDefault(); event.stopImmediatePropagation();
      const focusable = [...this.panel.querySelectorAll<HTMLElement>('button:not(:disabled),select,summary')].filter(node => node.tabIndex >= 0 && node.getClientRects().length > 0);
      const at = focusable.indexOf(document.activeElement as HTMLElement), next = (at + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
      focusable[next]?.focus({ preventScroll: true }); return;
    }
    const handled = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', ' '].includes(event.key);
    if (handled) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (this.options.mode === 'prepare' && this.prepareView === 'equipment') {
        if (!this.busy) this.room?.key(event, target);
        return;
      }
      if (this.options.mode === 'prepare' && this.prepareView === 'pollution') {
        if (!event.repeat && ['Enter', ' '].includes(event.key) && target instanceof HTMLButtonElement) target.click();
        return;
      }
      if (event.shiftKey && ['ArrowUp','ArrowDown'].includes(event.key)) {
        this.detail.scrollTop += event.key === 'ArrowUp' ? -42 : 42;
        return;
      }
      if (target === this.detail && ['ArrowUp','ArrowDown','PageUp','PageDown'].includes(event.key)) {
        this.detail.scrollTop += (event.key.endsWith('Up') ? -1 : 1) * (event.key.startsWith('Page') ? this.detail.clientHeight - 20 : 42);
        return;
      }
      if (this.options.mode === 'rift' && this.readOnlyGear.length) {
        const index = this.gearIndex;
        const list = this.lists[this.lane]!.ids;
        const enter = event.key === 'ArrowUp' && (this.focusId === list[0] || !this.focusId);
        if (enter || (index >= 0 && (target?.dataset.gearId || target === this.panel) && event.key.startsWith('Arrow'))) {
          if (!enter && event.key === 'ArrowDown' && list.length) this.select(list[0]!,this.lane,true);
          else {
            const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
            const next = enter ? 0 : (index+delta+this.readOnlyGear.length)%this.readOnlyGear.length;
            this.select(this.readOnlyGear[next]!.dataset.gearId!,this.lane,true);
          }
          return;
        }
      }
      if (!this.exchange && ['ArrowLeft','ArrowRight'].includes(event.key)) {
        // Tab closes the report or pack. Keep filters, disclosures, sorting
        // and hold-to-discard reachable with a keyboard even on an empty list.
        const targets = [...this.panel.querySelectorAll<HTMLElement>(
          '.inventory-filter,.inventory-sort,.gear-find,.inventory-item.is-looking,.inventory-detail summary,.inventory-action:enabled'
        )].filter(node=>node.getClientRects().length>0);
        if (targets.length) {
          const step = event.key === 'ArrowLeft' ? -1 : 1;
          const index = target ? targets.indexOf(target) : -1;
          const start = index < 0 ? targets.findIndex(node=>node.classList.contains('is-looking')) : index;
          const next = targets[(Math.max(start,0)+step+targets.length)%targets.length];
          next?.focus({preventScroll:true});
          if (next && this.detail.contains(next)) next.scrollIntoView({ block:'nearest' });
        }
        return;
      }
      if (event.key === 'Enter') {
        if (event.repeat) return;
        if (target instanceof HTMLButtonElement && this.panel.contains(target) && !target.classList.contains('inventory-item')) target.click();
        else if (this.exchange) this.primaryAction(); else this.itemAction();
        return;
      }
      if (event.key === ' ') {
        if (!event.repeat) {
          if (target instanceof HTMLButtonElement && !target.classList.contains('inventory-item')) target.click();
          else { const item = this.item(this.focusId); if (item) this.togglePick(item); }
        }
        return;
      }
      if (this.exchange && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        const nextLane = event.key === 'ArrowLeft' ? 'nearby' : 'main';
        const id = this.lists[nextLane]!.ids[0]; if (id) this.select(id, nextLane, true); return;
      }
      const view = this.lists[this.lane]!; if (!view.ids.length) return;
      let index = Math.max(0, view.ids.indexOf(this.focusId ?? ''));
      if (event.key === 'ArrowUp') index--;
      if (event.key === 'ArrowDown') index++;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return;
      if (event.key === 'PageUp') index -= 6;
      if (event.key === 'PageDown') index += 6;
      if (event.key === 'Home') index = 0;
      if (event.key === 'End') index = view.ids.length - 1;
      const id = view.ids[Math.max(0, Math.min(view.ids.length - 1, index))]; if (id) this.select(id, this.lane, true);
      return;
    }
    // No accidental attacks/tool casts while operating a screen-space bag.
    // Movement/world continuation itself is owned by the scene adapter.
    if (['q', 'f', 'g', 'e', 'r', 'w', 'a', 's', 'd'].includes(key)) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
}
export const inventoryPanel = new InventoryPanel();
