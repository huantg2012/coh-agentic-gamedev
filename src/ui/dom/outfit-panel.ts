import type { BreachKind } from '@/types/inventory-types';
import { byQuality, findInput, matchesItem, matchingMode } from './gear-find';
import { equipmentRank, gearMark, gearSeal, itemLabel, itemRemainder } from './gear-grade';
import { wishPicker } from './gear-controls';
import { fits, itemIn, projectFit, slotsOf } from '../outfit-preview';
import { fitNumber, type Projection } from '../arsenal-fitting';
import { fitHighlights, tradeSummary, tradeWarnings } from '../fit-highlights';
import { wordLabel } from '../gear-word';
import { bodyPercent } from '../assimilation-readout';
import type {
  InventoryEquipmentSlot,
  InventoryPanelAction,
  InventoryPanelItem,
  InventoryPanelSnapshot,
} from './inventory-panel';
import { OutfitStage } from './outfit-stage';
import { seals } from '../keeper-kit';
import { renderBodyReport } from './body-report';
import { isPollutionGrade } from '@/generation/world-study/pollution-grade';
import { forecastPrimarySight, forecastSight } from '@/systems/rift-sight';
import { metresText } from '@/config/rift-distance';

type Item = InventoryPanelItem;
type Slot = InventoryEquipmentSlot;
const weight = (n: number) => (n / 10).toFixed(1);
const title = (slot: Slot) => (slot.id === 'weapon' ? '武器' : slot.id === 'charm' ? '挂饰' : slot.label);
const hints: Record<string, string> = {
  head:'头具可能改变视野和翻找速度。戴上前，留意它会不会发出声响。',
  mask: '有些面具能挡住一部分污染，有些能让你看得更远。',
  hand:'有些手套方便翻找，有些能让你对已有裂伤的敌人造成更多伤害。',
  wrist:'护腕可以减轻伤害，有些还能增强武器或工具的效果。',
  waist:'腰带和挎包能让你多带些东西。负重超过一半后，脚步会变慢。',
  leg:'有的护腿能减轻地面伤害，有的让你负重时也能走得快些。',
  foot:'合脚的靴子能让你穿过险地或背着重物时少受拖累。',
  coat: '防护服能替你承受一部分伤害。留意衣服的重量，给归途的收获留些余量。',
  weapon: '出发前选一把武器。每次击中敌人消耗 1 点耐久，击中多人也只扣一次，挥空不扣。',
  charm: '供奉后发现的挂饰可以系在提灯上，不占负重。即使丢掉原件，挂饰也能保留。',
  active: '选一件供奉完成的污染物。出发前可改为破封使用，成功后会耗尽整件物品。',
  passive: '被动污染物随身生效。按趟消耗的物件在进入裂隙时扣除一次，整趟有效。',
};
function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function button(cls: string, label: string, click: () => void) {
  const b = node('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
}
function image(item: Item) {
  const img = node('img', 'fit-image');
  if (item.icon) img.src = item.icon;
  img.alt = '';
  img.draggable = false;
  return img;
}
function symbol(id: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', seals[id] ?? seals.active!);
  svg.append(path);
  return svg;
}
function socketMark(slot: Slot) {
  const kind = seal(slot);
  if (!['charm', 'active', 'passive'].includes(kind)) return symbol(kind);
  const sign = node('span', 'fit-tether');
  sign.innerHTML = `<svg viewBox="0 0 52 56" aria-hidden="true">
    <path d="M16 10L14 2 40 3 38 12M17 14L16 8H37L36 14M9 12H43L47 21 46 43 41 49 11 48 6 43 6 19Z M9 41L13 46H39L43 41"/>
    ${kind === 'passive' ? '<path d="M13 30Q26 12 40 30Q26 48 13 30ZM27 25A5 5 0 1 1 26.8 25Z"/>' : kind === 'charm' ? '<path d="M21 14L20 22 27 27 34 22 33 14M27 27L21 34 27 43 33 34Z"/>' : ''}
    </svg>`;
  if (kind === 'active') sign.append(node('b', '', slot.label.replace('工具 ', '')));
  return sign;
}

function isPassive(slot: Slot) {
  return slot.label === '被动';
}
function seal(slot: Slot) {
  return /^\d+$/.test(slot.id) ? (isPassive(slot) ? 'passive' : 'active') : slot.id;
}
function countLabel(item: Item) {
  return item.usesRemaining === undefined
    ? ''
    : item.maxDurability
      ? item.usesRemaining + ' / ' + item.maxDurability
      : item.usesRemaining + (item.useUnit ?? '次');
}

interface RoomActions {
  dispatch: (action: InventoryPanelAction) => void;
  offer?: () => void;
  trialChanged: () => void;
}

/** The inventory panel owns saving, departure and focus trapping. This view
 * owns only a candidate and a camera, never a second set of equipped items. */
export class OutfitRoom {
  readonly root = node('div', 'fit-room');
  private readonly body = node('section', 'fit-body');
  private readonly display = node('div', 'fit-display');
  private readonly sockets = node('nav', 'fit-sockets');
  private readonly leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private readonly play = button('fit-play', '试挥', () => {
    this.stage?.strike();
    this.zoom.innerHTML = '<kbd>V</kbd>近看';
    this.zoom.setAttribute('aria-pressed', 'false');
  });
  private readonly zoom = button('fit-zoom', '', () => this.toggleZoom());
  private anchorKey = '';
  private readonly drawer = node('section', 'fit-drawer');
  private readonly heading = node('header', 'fit-heading');
  private readonly nav = node('nav', 'fit-nav');
  private page: 'gear' | 'total' | 'wish' | 'body' = 'gear';
  private choice?: { id: string; mode?: BreachKind };
  private conditions = { high: false, chase: false, cargo: 0, fire: 0 };
  private readonly grid = node('div', 'fit-grid');
  private readonly tray = node('div', 'fit-tray');
  private readonly facts = node('div', 'fit-facts');
  private readonly actions = node('div', 'fit-actions');
  private readonly stage?: OutfitStage;
  private snapshot!: InventoryPanelSnapshot;
  private slots: Slot[] = [];
  private candidates: Item[] = [];
  private active = '';
  private readonly finder = findInput('筛选可装配物件', () => {
    this.choice = undefined;
    this.candidate = null;
    this.tray.scrollLeft = 0;
    this.renderGrid();
    this.commands.trialChanged();
  });
  private candidate: string | null = null;
  private index = -1;
  private slotButtons = new Map<string, HTMLButtonElement>();
  private controls: HTMLButtonElement[] = [];
  preview?: ReturnType<typeof projectFit>;

  constructor(private commands: RoomActions) {
    this.sockets.setAttribute('aria-label', '本趟行装部位');
    this.grid.setAttribute('aria-label', '可装配的物件');
    this.grid.setAttribute('role', 'group');
    this.facts.setAttribute('aria-live', 'polite');
    const knobs = node('div', 'fit-knobs');
    const turn = button('fit-turn', '转身', () => this.stage?.turn());
    turn.title = '转至另一面，也可以直接拖动角色';
    this.zoom.title = '拉近镜头查看当前部位';
    this.zoom.setAttribute('aria-keyshortcuts', 'V');
    this.zoom.innerHTML = '<kbd>V</kbd>近看';
    this.play.title = '演示命中与挥空，不扣耐久';
    knobs.append(turn, this.zoom, this.play);
    this.leader.setAttribute('aria-hidden', 'true');
    this.leader.setAttribute('viewBox', '0 0 480 566');
    this.leader.innerHTML =
      '<path fill="none" stroke="#bdc9c6" stroke-width=".9"/><circle r="2.6" fill="#d2dad3"/>';
    this.body.append(this.display, this.leader, this.sockets, knobs);
    this.grid.addEventListener(
      'wheel',
      (e) => {
        if (this.tray.scrollWidth <= this.tray.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        this.tray.scrollLeft += e.deltaY;
      },
      { passive: false },
    );
    for (const [key, label] of [
      ['gear', '物件'],
      ['total', '整套效果'],
      ['wish', '寻物偏好'],
      ['body', '同化'],
    ] as const) {
      const b = button('fit-section', label, () => {
        this.page = key;
        this.renderFacts();
      });
      b.dataset.section = key;
      this.nav.append(b);
    }
    this.heading.append(node('h3', ''), node('span', ''), this.finder, node('small', ''));
    this.drawer.append(this.heading, this.nav, this.grid, this.facts, this.actions);
    this.root.append(this.body, this.drawer);
    try {
      this.stage = new OutfitStage(this.display, this.locate);
    } catch {
      this.display.dataset.unavailable = 'true';
      knobs.hidden = true;
    }
  }

  private toggleZoom() {
    if (!this.stage || this.display.dataset.unavailable) return;
    const close = this.stage.zoom();
    this.zoom.innerHTML = '<kbd>V</kbd>' + (close ? '全身' : '近看');
    this.zoom.setAttribute('aria-pressed', String(close));
  }

  private locate = (x: number, y: number) => {
    const button = this.slotButtons.get(this.active);
    if (!button || !this.root.isConnected) return;
    const right = button.classList.contains('fit-right');
    const left = this.sockets.offsetLeft + button.offsetLeft + (right ? -7 : button.offsetWidth + 7);
    const top = this.sockets.offsetTop + button.offsetTop + button.offsetHeight / 2;
    const projected = Math.round(this.display.offsetLeft + x);
    const endX = right ? Math.max(60, Math.min(left - 23, projected)) : Math.min(430, Math.max(left + 23, projected));
    const endY = Math.min(527, Math.max(69, Math.round(this.display.offsetTop + y)));
    const key = [left, top, endX, endY].join(',');
    if (key === this.anchorKey) return;
    this.anchorKey = key;
    const bend = (right ? -1 : 1) * Math.min(32, Math.abs(top - endY), Math.abs(endX - left) * 0.37);
    const mid = left + (endX - left - bend) * 0.54;
    this.leader
      .querySelector('path')!
      .setAttribute('d', `M${left} ${top}H${mid}L${mid + bend} ${endY}H${endX}`);
    const end = this.leader.querySelector('circle')!;
    end.setAttribute('cx', String(endX));
    end.setAttribute('cy', String(endY));
  };

  private get slot() {
    return this.slots.find((s) => s.id === this.active)!;
  }
  private get selected() {
    return this.candidates[this.index];
  }
  private get worn() {
    return itemIn(this.snapshot, this.slot);
  }

  update(snapshot: InventoryPanelSnapshot) {
    const first = !this.snapshot;
    const focus = this.root.contains(document.activeElement);
    const wasSlot = (document.activeElement as HTMLElement | null)?.dataset.slotId;
    const effect = (document.activeElement as HTMLElement | null)?.dataset.effect;
    const scroll = this.facts.scrollTop;
    this.snapshot = snapshot;
    this.slots = slotsOf(snapshot);
    if (first || !this.slot) {
      this.active = 'weapon';
      this.stage?.slot(this.active);
    }
    this.renderSlots();
    this.renderGrid();
    if (focus) {
      if (wasSlot) this.slotButtons.get(wasSlot)?.focus({ preventScroll: true });
      else if (this.page === 'gear') this.focusCandidate();
      else {
        const toggle = [...this.facts.querySelectorAll<HTMLButtonElement>('[data-effect]')]
          .find(b => b.dataset.effect === effect);
        if (toggle) this.facts.scrollTop = scroll;
        (toggle ?? this.nav.querySelector<HTMLButtonElement>('[aria-pressed=true]'))?.focus({ preventScroll: true });
      }
    }
  }

  private renderSlots() {
    this.sockets.replaceChildren();
    this.slotButtons.clear();
    for (const slot of this.slots) {
      const item = itemIn(this.snapshot, slot);
      const b = button('fit-slot', '', () => this.pickSlot(slot.id));
      b.dataset.slotId = slot.id;
      b.disabled = !!slot.locked;
      const right = slot.id === 'lantern' || slot.id === 'charm' || /^\d+$/.test(slot.id);
      b.classList.toggle('fit-right', right);
      const index = right
        ? this.slots.indexOf(slot) - this.slots.findIndex((s) => s.id === 'lantern' || s.id === 'charm')
        : this.slots.indexOf(slot);
      b.style.top = (right ? 74 + index * 73 : 78 + index * 51) + 'px';
      const icon = node('span', 'fit-mount');
      icon.append(item?.icon ? image(item) : socketMark(slot));
      b.classList.toggle('is-filled', !!item);
      const rank = item && equipmentRank(item);
      if (rank) icon.append(gearMark(rank));
      const active = seal(slot) === 'active';
      b.append(
        icon,
        node(
          'span',
          'fit-label',
          active
            ? (item?.modes?.find((m) => m.kind === item.activeMode)?.title.replace('简易', '') ?? '主动')
            : title(slot),
        ),
      );
      if (active && item) b.append(node('kbd', '', slot.label.replace('工具 ', '')));
      const name = item ? itemLabel(item, title(slot) + '已装配') : title(slot) + '未装配';
      b.setAttribute('aria-label', name);
      b.title = name;
      this.slotButtons.set(slot.id, b);
      this.sockets.append(b);
    }
  }

  private pickSlot(id: string) {
    this.active = id;
    this.choice = undefined;
    this.page = 'gear';
    this.candidate = null;
    // Selecting the worn slot also cancels a filtered preview. Keeping the
    // query would immediately select its first match or breach mode again.
    this.tray.scrollLeft = 0;
    this.finder.value = '';
    this.stage?.slot(id);
    this.renderGrid();
    this.slotButtons.get(id)?.focus({ preventScroll: true });
    this.commands.trialChanged();
  }

  private renderGrid() {
    const slot = this.slot;
    for (const [id, b] of this.slotButtons) b.setAttribute('aria-pressed', String(id === slot.id));
    const all = slot.id === 'charm' ? (this.snapshot.charms ?? []) : [...(this.snapshot.kit ?? []), ...this.snapshot.items];
    this.candidates = all.filter(
      (i) => i.canEquip && (i.location === 'stash' || i.location === 'carried') && fits(i, slot.id)&&matchesItem(i,this.finder.value),
    );
    this.candidates.sort((a, b) =>
      Number(b.id === slot.itemId) - Number(a.id === slot.itemId) || byQuality(a, b));
    const hasCandidate = this.candidates.some((i) => i.id === this.candidate);
    if (!hasCandidate)
      this.candidate = this.finder.value.trim() ? (this.candidates[0]?.id ?? null) : (slot.itemId ?? null);
    this.index = this.candidates.findIndex((i) => i.id === this.candidate);
    this.heading.querySelector('small')!.textContent =
      slot.id === 'lantern' ? '随身携带' :
        (this.finder.value ? '匹配 ' : slot.id === 'charm' ? '已解锁 ' : '共 ') + this.candidates.length + ' 件';
    this.controls = this.candidates.map((item, index) => {
      const b = button('fit-choice', '', () => this.select(index));
      b.dataset.fitId = item.id;
      b.append(item.icon ? image(item) : symbol(seal(slot)));
      const rank = equipmentRank(item);
      if (rank) b.append(gearMark(rank));
      b.classList.toggle('is-worn', slot.itemId === item.id);
      b.append(node('em', 'fit-state'));
      b.addEventListener('dblclick', () => {
        if (this.preview?.trial) this.apply();
      });
      return b;
    });
    // Keep the worn item outside the scrolling tray. It stays available
    // for comparison even at the far end of a large collection.
    const pinned = this.controls[0]?.classList.contains('is-worn') ? 1 : 0;
    const scroll = this.tray.scrollLeft;
    this.tray.replaceChildren(...this.controls.slice(pinned));
    this.grid.replaceChildren(...this.controls.slice(0, pinned), this.tray);
    this.grid.hidden = !this.controls.length || this.page !== 'gear';
    this.tray.scrollLeft = scroll;
    this.renderLook();
    this.revealSelection();
  }

  private revealSelection() {
    const target = this.controls[this.index];
    if (!target) return;
    if (target.parentElement !== this.tray) this.tray.scrollLeft = 0;
    else if (target.offsetLeft < this.tray.scrollLeft) this.tray.scrollLeft = target.offsetLeft;
    else if (target.offsetLeft + target.offsetWidth > this.tray.scrollLeft + this.tray.clientWidth)
      this.tray.scrollLeft = target.offsetLeft + target.offsetWidth - this.tray.clientWidth;
  }

  private select(index: number) {
    const item = this.candidates[index];
    if (!item) return;
    if (this.candidate !== item.id) this.choice = undefined;
    this.page = 'gear';
    this.candidate = item.id;
    this.index = index;
    if (this.active === 'weapon') this.stage?.slot(this.active);
    this.renderLook();
    this.commands.trialChanged();
    this.focusCandidate();
    this.revealSelection();
  }
  private focusCandidate() {
    (this.controls[this.index] ?? this.slotButtons.get(this.active))?.focus({ preventScroll: true });
  }
  private get mode() {
    const i = this.selected;
    if (!i || isPassive(this.slot) || !i.modes?.length) return;
    return this.choice?.id === i.id
      ? this.choice.mode
      : (matchingMode(i, this.finder.value) ?? i.activeMode ?? (i.originalPassive ? i.modes[0]?.kind : undefined));
  }
  private renderLook() {
    const { slot, selected: chosen } = this;
    const fit = (this.preview = projectFit(this.snapshot, slot, chosen, this.mode, this.conditions));
    for (const [id, b] of this.slotButtons) b.classList.toggle('fit-link', !!fit.total?.linked.has(id));
    this.play.disabled = !fit.total?.attack;
    this.stage?.set(fit.look, fit.total?.attack);
    this.controls.forEach((b, i) => {
      const item = this.candidates[i]!;
      const state =
        slot.itemId === item.id
          ? '已装配'
          : i === this.index
            ? '试装中'
            : (item.equippedLabel?.replace('工具 ', '') ?? '');
      b.querySelector('em')!.textContent = state;
      b.title = itemLabel(item, state || '可试装');
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(i === this.index));
    });
    this.renderFacts();
  }

  private sightText(bonus: number, pollution?: number) {
    const grade = this.snapshot.departureGrades?.selected;
    const body = this.snapshot.physiology;
    if (!isPollutionGrade(grade) || !body?.reading || !body.opening) return;
    const at = pollution ?? (this.conditions.high ? 75 : body.opening.pollution);
    return metresText(body.effect
      ? forecastPrimarySight(grade, at, body.effect, bonus, body.opening.visionScale)
      : forecastSight(grade, at, body.reading.amount, bonus, body.opening.visionScale));
  }

  private comparison(item?: Item, base = projectFit(this.snapshot, this.slot, undefined, undefined, this.conditions)) {
    const fit = this.preview!;
    const trial = fit.trial;
    const group = node('div', 'fit-comparison');
    const row = (label: string, before: string, after: string, change = 0, header = false) => {
      const r = node('div', header ? 'fit-row fit-key-row' : 'fit-row');
      const arrow = node('i', '');
      if (trial && !header)
        arrow.innerHTML =
          '<svg viewBox="0 0 37 16" aria-hidden="true"><path fill="currentColor" d="M1 9L26 7 22 2 36 8 22 14 26 10Z"/></svg>';
      r.append(
        node('span', '', label),
        node('b', '', trial ? before : ''),
        arrow,
        node('b', change > 0 ? 'is-up' : change < 0 ? 'is-down' : '', after),
      );
      group.append(r);
    };
    const before = this.sightText(base.sight, base.total?.pollution);
    const after = this.sightText(fit.sight, fit.total?.pollution);
    const label = this.conditions.chase ? (this.conditions.high ? '污染 75 · 被追击时视距' : '被追击时视距')
      : this.conditions.high ? '污染 75 时视距' : '预计视距';
    if (this.page === 'gear' && item && (equipmentRank(item) || (trial && item.kitSlot)) && fit.total && base.total) {
      group.classList.add('fit-highlights');
      const worn = this.worn;
      const baseline = worn ? (equipmentRank(worn) ? '在身 · ' + worn.quality : '在身') : '空手';
      const { high, chase, cargo, fire } = this.conditions;
      const simulation = [high && '污染 75', chase && '被追击', cargo && '带货 ' + weight(cargo),
        fire && fit.total.condition.fire && '余火 ' + fire].filter(Boolean);
      if (simulation.length) group.append(node('p', 'fit-note', '模拟　' + simulation.join(' · ')));
      const blocked = fit.total.conflicts.length > 0;
      const changes = blocked ? [] : fitHighlights(base.total, fit.total, item.kind === 'weapon', trial, { label, before, after });
      // Equal readings and conflicting effects omit the comparison row.
      // The selected weapon's remaining durability is still known.
      if (item.kind === 'weapon' && !changes.some(x => x.label === '耐久'))
        group.append(node('p', 'fit-note', itemRemainder(item)));
      if (blocked) return group;
      if (!changes.length) {
        group.append(node('p', 'fit-note', '当前条件下，整套主要数值不变。'));
        return group;
      }
      row('整套行装', baseline, trial ? '试装' : '已装配', 0, true);
      for (const x of changes) row(x.label, x.before, x.after, x.change);
      return group;
    }
    row('整套行装', '当前', trial ? '试装' : '已装配', 0, true);
    if (before && after) {
      row(label, before, after, before === after ? 0 : fit.sight - base.sight);
    }
    if (fit.total && base.total) {
      const before = base.total.rows,
        after = fit.total.rows;
      const keys = Array.from(new Set([...Object.keys(after), ...Object.keys(before)]));
      for (const key of keys) {
        const a = before[key],
          b = after[key];
        if (this.page !== 'total' && a?.value === b?.value && key !== '负重' && key !== '平地步速') continue;
        row(key, a?.value ?? '—', b?.value ?? '—', b && a ? b.score - a.score : 0);
      }
      if (this.page === 'total')
        group.append(node('p', 'fit-note', '击倒一名敌人需要几次命中，依次按低、中、重污染估算。步速已计入行装、污染和负重。'));
      return group;
    }
    const percent = (label: string, a: number, b: number) => row(label, fitNumber(a) + '%', fitNumber(b) + '%', b - a);
    const speed = (s: typeof fit) => Math.round(100 * s.burdenSpeedFactor);
    const gear = (s: typeof fit) => weight(s.weight) + ' / ' + Number(weight(s.capacity));
    const mask = this.slot.id === 'mask',
      coat = this.slot.id === 'coat';
    if (this.slot.id === 'weapon' && item) {
      for (const stat of item.stats ?? []) {
        if (stat.label !== '攻速' && stat.label !== '伤害') continue;
        const a = String(stat.comparison ?? stat.value),
          b = String(stat.value);
        row(stat.label, a, b, parseFloat(b.replace('×', '')) - parseFloat(a.replace('×', '')));
      }
    }
    percent('污染抗性', base.resistancePercent, fit.resistancePercent);
    if (mask || fit.sight !== base.sight) percent('视距加成', base.sight, fit.sight);
    if (coat || fit.guardPercent !== base.guardPercent)
      percent('承伤减免', base.guardPercent, fit.guardPercent);
    if (speed(base) !== speed(fit)) percent('移动速度', speed(base), speed(fit));
    row('负重', gear(base), gear(fit), fit.capacity - fit.weight - (base.capacity - base.weight));
    const passive = node('div', 'fit-passive');
    if (!coat && fit.guardPercent === base.guardPercent)
      passive.append(node('span', '', `减伤　${fit.guardPercent}%`));
    if (!mask && fit.sight === base.sight)
      passive.append(node('span', '', `视距加成　${fit.sight >= 0 ? '+' : ''}${fitNumber(fit.sight)}%`));
    if (speed(base) === speed(fit)) passive.append(node('span', '', `移速　${speed(fit)}%`));
    if (item && !item.discovery)
      passive.append(
        node(
          'span',
          '',
          `${item.kind === 'apparel' ? title(this.slot) : '物件'}重量　${weight(item.weight)}`,
        ),
      );
    group.append(passive);
    return group;
  }

  private runForecast() {
    const scroll = this.facts.scrollTop;
    const selected = [...this.facts.querySelectorAll('button.fit-option')].findIndex(b => b === document.activeElement);
    this.renderLook();
    this.facts.scrollTop = scroll;
    if (selected >= 0)
      this.facts.querySelectorAll<HTMLButtonElement>('button.fit-option')[selected]?.focus({ preventScroll: true });
    this.commands.trialChanged();
  }
  private conditionsTable() {
    const { cargo, fire } = this.conditions;
    const scenarios = [
      { name: '出发', keys: {} },
      { name: '带货', keys: { cargo, fire } },
      { name: '被追击', keys: { cargo, fire, chase: true } },
      { name: '污染 75', keys: { cargo, fire, high: true } },
    ];
    const sim = scenarios.map((c) => projectFit(this.snapshot, this.slot, this.selected, this.mode, c.keys).total!);
    const table = node('table', 'fit-scenarios');
    const heading = table.createTHead().insertRow();
    const label = this.preview?.trial ? '试装后' : '已装配';
    table.setAttribute('aria-label', label + '的四种状态');
    for (const text of [label, ...scenarios.map((s) => s.name)]) heading.append(node('th', '', text));
    const body = table.createTBody();
    for (const [name, title, part] of [
      ['负重', '负重', 0],
      ['平地步速', '步速'],
      ['常规伤害', '伤害'],
      ['三击伤害', '首击伤害', 0],
      ['单击用时', '用时'],
      ['首击最多增加的污染', '首击污染'],
      ['承伤减免', '减伤'],
      ['污染抗性', '抗污'],
      ['翻找耗时', '翻找'],
    ] as const) {
      if (!sim[0]!.rows[name]) continue;
      const row = body.insertRow();
      row.append(node('th', '', title));
      for (const state of sim) {
        const result = state.rows[name]!,
          diff = result.score - sim[0]!.rows[name]!.score;
        const value = part === undefined ? result.value : result.value.split(' / ')[part]!;
        const cell = row.insertCell();
        cell.textContent = value;
        cell.title = name + '　' + result.value;
        if (name === '负重' && state.room < 0) cell.className = 'is-down';
        else if (name !== '负重' && diff) cell.className = diff > 0 ? 'is-up' : 'is-down';
      }
      if (name === '负重') {
        const ranges = sim.map(state => this.sightText(state.sight, state.pollution));
        if (ranges.every(range => range !== undefined)) {
          const sight = body.insertRow();
          sight.append(node('th', '', '视距'));
          for (const range of ranges) sight.insertCell().textContent = range;
        }
      }
    }
    return table;
  }

  private summary() {
    const total = this.preview!.total!;
    const controls = node('div', 'fit-options');
    const keys = this.conditions;
    const switcher = (text: string, on: boolean, update: () => void) => {
      const b = button('fit-option', text, () => {
        update();
        this.runForecast();
      });
      b.setAttribute('aria-pressed', String(on));
      controls.append(b);
    };
    switcher('污染 ' + fitNumber(total.pollution), keys.high, () => (keys.high = !keys.high));
    switcher(keys.chase ? '被追击' : '未被追击', keys.chase, () => (keys.chase = !keys.chase));
    if (total.modes.some((m) => m.on && /取火|用火/.test(m.name)))
      switcher('余火 ' + keys.fire, !!keys.fire, () => (keys.fire = (keys.fire + 1) % 3));
    switcher(keys.cargo ? '带货 ' + weight(keys.cargo) : '带货 0', !!keys.cargo, () => {
      const room = Math.max(0, total.capacity - total.own);
      keys.cargo = keys.cargo >= room ? 0 : Math.min(room, keys.cargo + 10);
    });
    switcher('满载', !!keys.cargo && keys.cargo === total.capacity - total.own, () => {
      keys.cargo = keys.cargo === total.capacity - total.own ? 0 : Math.max(0, total.capacity - total.own);
    });
    this.facts.append(controls);
    for (const issue of total.notes.filter((n) => n.warn)) this.facts.append(node('p', 'fit-cost', issue.text));
    this.facts.append(
      this.conditionsTable(),
      node(
        'p',
        'fit-note',
        '点「带货」可逐次增加负重，满载后再点一次就能清空。被追击和污染达到 75 时，也按这份负重估算。',
      ),
    );
    this.facts.append(node('h4', 'fit-sub', '特殊效果　' + total.modes.filter((m) => m.on).length + ' / 3'));
    const actual = this.preview?.trial ? this.snapshot.forecast?.(keys) : total;
    if (!total.modes.length) this.facts.append(node('p', 'fit-note', '这套行装没有可开关的特殊效果。装备属性和异化仍然生效。'));
    for (const m of total.modes) {
      const card = node('div', 'fit-effect');
      const slot = this.slots.find((x) => x.id === m.slot)!;
      const saved = actual?.modes.find((k) => k.id === m.id);
      card.append(node('b', '', title(slot) + '　' + m.name));
      if (saved) {
        const toggle = button('fit-option', m.on ? '停用' : '开启', () =>
          this.commands.dispatch({ type: 'mechanism', itemId: m.id, on: !m.on }),
        );
        toggle.setAttribute('aria-label', (m.on ? '停用' : '开启') + m.name);
        toggle.dataset.effect = m.id;
        card.append(toggle);
      } else card.append(node('span', '', '装配后可切换'));
      card.append(node('p', m.on ? '' : 'fit-note', (m.on ? '' : '已停用 · ') + m.detail));
      if (saved && this.snapshot.forecast) {
        const next = this.snapshot.forecast({ ...keys, flip: m.id });
        const impact = Object.entries(next.rows).flatMap(([k, v]) => {
          const old = actual?.rows[k];
          return old && old.value !== v.value ? [k + ' ' + old.value + ' → ' + v.value] : [];
        });
        if (actual && !next.error && !next.conflicts.length && next.own <= next.capacity) {
          const before = this.sightText(actual.sight, actual.pollution);
          const after = this.sightText(next.sight, next.pollution);
          if (before && after && before !== after) impact.unshift('视距 ' + before + ' → ' + after);
        }
        if (impact.length || next.conflicts.length)
          card.append(
            node(
              'p',
              'fit-note',
              (m.on ? '停用后' : '开启后') + '（已穿戴的行装）　' + [...next.conflicts, ...impact].join('，'),
            ),
          );
      }
      this.facts.append(card);
    }
    for (const n of total.notes) if (!n.warn) this.facts.append(node('p', 'fit-note', n.text));
    const room = total.free;
    const threshold = total.light
      ? '负重不超过 ' + weight(Math.floor(total.capacity / 2)) + ' 就是轻装。'
      : '再减去 ' + weight(total.weight - Math.floor(total.capacity / 2)) + ' 就能恢复轻装。';
    this.facts.append(
      node('h4', 'fit-sub', '模拟返程　' + (total.full ? '重载' : total.light ? '轻装' : '半载以上')),
      node(
        'p',
        'fit-note',
        (room ? '剩余负重空间 ' + weight(room) + '。' : '已满载。') +
          threshold +
          (total.full ? '负重降到 ' + weight(Math.floor(total.capacity * 0.75)) + ' 就能脱离重载。' : ''),
      ),
    );
    this.facts.append(this.comparison(this.selected));
    for (const [label, list] of [
      ['生效属性与来源', total.summary],
      ['全身异化', total.costs],
    ] as const) {
      if (!list.length) continue;
      this.facts.append(node('h4', 'fit-sub', label));
      for (const text of list) this.facts.append(node('p', 'fit-note', text));
    }
  }
  private selectUse(item: Item) {
    const options = item.modes;
    const chosen = options?.find((m) => m.kind === this.mode);
    if (!options?.length || isPassive(this.slot)) return;
    const box = node('div', 'fit-options');
    const add = (text: string, mode?: BreachKind) => {
      const b = button('fit-option', text, () => {
        this.choice = { id: item.id, mode };
        this.runForecast();
      });
      b.setAttribute('aria-pressed', String(this.mode === mode));
      box.append(b);
    };
    if (!item.originalPassive) add('原能力');
    for (const option of options) add(option.title, option.kind);
    this.facts.append(box);
    if (item.originalPassive) this.facts.append(node('p', 'fit-note', '想保留原来的效果，请放入被动栏。破封后就会失去被动加成。'));
    if (chosen) {
      this.facts.append(
        node('p', '', chosen.label + '　' + chosen.info),
        node('p', 'fit-cost', chosen.cost),
        node('p', 'fit-note', '剩余 ' + countLabel(item) + '。破封会一次用完，出发后不能改选。'),
      );
    }
  }

  showBody() {
    this.page = 'body';
    this.renderFacts();
    this.nav.querySelector<HTMLButtonElement>('[data-section=body]')?.focus({ preventScroll: true });
  }

  private pieceDetails(item: Item, total?: Projection) {
    // A worn garment has no trial column. Use the starter clothing only
    // to decide which totals this garment changes, never as shown values.
    const initial = !this.preview?.trial && item.apparelSlot
      ? this.snapshot.kit?.find(i => i.kitSlot === item.apparelSlot) : undefined;
    const base = projectFit(this.snapshot, this.slot, initial, undefined, this.conditions);
    for (const n of total?.notes ?? []) if (n.block) this.facts.append(node('p', 'fit-cost', n.text));
    this.facts.append(this.comparison(item, base));
    if (item.flaw) this.facts.append(node('p', 'fit-cost', item.flaw));
    const trade = !total?.conflicts.length && total?.trade;
    const ownTrade = trade && item.words?.some(w => w.mechanism === trade.effect.id);
    const summary = total && trade && (ownTrade || !base.total?.trade?.paid)
      ? tradeSummary(total, this.preview?.trial ? base.total : undefined) : undefined;
    if (summary) this.facts.append(node('p', 'fit-word', summary.text));
    const warnings: string[] = [];
    for (const n of total?.notes ?? []) {
      if (!n.warn || n.block) continue;
      const unchanged = base.total?.notes.some(old => old.text === n.text);
      const requirement = trade && n.text.startsWith(trade.name);
      if (unchanged && (requirement ? !ownTrade : item.kind !== 'weapon')) continue;
      warnings.push(n.text);
    }
    if (total) for (const text of tradeWarnings(total, warnings)) this.facts.append(node('p', 'fit-cost', text));
    const more = node('details', 'fit-more');
    more.append(node('summary', '', '单件详情与异化应对'));
    if (item.description) more.append(node('p', 'fit-note', item.description));
    for (const word of item.words ?? []) {
      const label = total ? wordLabel(word, {condition: total.condition, exchange: total.trade}) : word.label;
      const isTrade = trade && word.mechanism === trade.effect.id;
      const [lead, ...rest] = word.text.split('。');
      const concise = !isTrade && rest.some(Boolean);
      const copy = concise ? lead + '。' : word.text;
      const repeated = word.condition === 'always' && word.text === summary?.coveredWord;
      (isTrade || repeated ? more : this.facts).append(node('p', word.disabled ? 'fit-note' : 'fit-word', label + '　' + copy));
      if (concise) more.append(node('p', 'fit-note', label + '　' + rest.join('。')));
    }
    const stats = node('dl', 'fit-specific');
    for (const stat of item.stats ?? []) {
      if (['耐久上限', '首次接触 / 间隔'].includes(stat.label)) continue;
      stats.append(node('dt', '', stat.label), node('dd', '', String(stat.value)));
    }
    if (stats.children.length) more.append(stats);
    for (const line of item.explanations ?? [])
      more.append(node('p', 'fit-note', line.label + '　' + line.text));
    if (more.children.length > 1) this.facts.append(more);
  }

  private renderFacts() {
    const { slot, selected: item, worn } = this;
    const trial = this.preview?.trial;
    this.facts.replaceChildren();
    this.actions.replaceChildren();
    this.drawer.dataset.slot = slot.id;
    this.drawer.classList.toggle('is-trial', !!trial);
    this.nav.hidden = !this.snapshot.forecast;
    this.finder.hidden = this.page !== 'gear' || slot.id === 'lantern';
    this.heading.querySelector('small')!.hidden = this.page !== 'gear';
    const tool = /^\d+$/.test(slot.id);
    const part = tool ? (isPassive(slot) ? '被动污染物' : '主动污染物') : title(slot);
    const pages = { gear:part, wish:'寻物偏好', total:'整套行装', body:'同化' };
    this.heading.querySelector('h3')!.textContent = pages[this.page];
    this.heading.querySelector('span')!.textContent = this.page === 'gear' && tool && !isPassive(slot) ? slot.label : '';
    for (const b of this.nav.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.dataset.section === this.page));
    this.grid.hidden = !this.controls.length || this.page !== 'gear';
    const total = this.preview?.total;
    const bodyTab = this.nav.querySelector<HTMLButtonElement>('[data-section=body]')!;
    bodyTab.hidden = !this.snapshot.physiology?.reading;
    if (this.page === 'body' && this.snapshot.physiology?.reading) {
      const full = projectFit(this.snapshot, this.slot, item, this.mode, { high: true });
      const entry = projectFit(this.snapshot, this.slot, item, this.mode);
      renderBodyReport(this.facts, this.snapshot, full, entry);
      const { cycles, after } = this.snapshot.physiology.reading;
      const note = cycles ? '培养藏 · 广谱疗愈后 ' + bodyPercent(after) + '，清除需 ' + cycles + ' 次'
        : '只有身处裂隙，才会增加当地同化。';
      this.actions.append(node('span', 'fit-instead', note),
        button('fit-remove', '返回试装', () => { this.page = 'gear'; this.renderFacts(); this.focusCandidate(); }));
      this.facts.scrollTop = 0;
      return;
    }
    if (this.page === 'wish' && this.snapshot.discoveryProgress) {
      const d = this.snapshot.discoveryProgress;
      this.facts.append(
        node('p', '', '武器和防具分开统计。可以先选类别，集齐某一类后，还能从中指定一件。'),
        node('p', 'fit-note', '只计算在裂隙中找到的装备，教学和补发的装备除外。偏好不会提高掉落概率或品质。'),
      );
      for (const kind of ['weapon', 'apparel'] as const)
        this.facts.append(wishPicker(d, kind, this.commands.dispatch));
      this.actions.append(
        node('span', 'fit-instead', '已发现装备 ' + d.seen.length + ' 件'),
        button('fit-remove', '返回试装', () => {
          this.page = 'gear';
          this.renderFacts();
        }),
      );
      this.facts.scrollTop = 0;
      return;
    }
    // A rejected change leaves the original loadout in the fitting copy.
    // Keep the use picker available on either page without showing stale totals.
    if (this.page === 'total' && total && !total.error) this.summary();
    if (item) {
      if (total?.error) {
        this.facts.append(node('h4', 'fit-sub', item.name + ' · 暂时无法估算'), node('p', 'fit-cost', total.error));
        this.selectUse(item);
      } else if (this.page === 'gear') {
        const hero = node('div', 'fit-identity');
        hero.append(node('h4', '', item.name));
        const rank = equipmentRank(item);
        if (rank) hero.append(gearSeal(rank), node('span', 'fit-weight', '重 ' + weight(item.weight)));
        else if (item.discovery || item.quality)
          hero.append(node('span', 'fit-grade', item.discovery ? '已解锁' : item.quality));
        this.facts.append(hero);
        if (item.kitSlot) {
          const lamp = item.kitSlot === 'lantern';
          this.facts.append(node('p', '', item.description),
            node('p', 'fit-note', lamp ? '提灯始终随身携带，不占负重。' :
              '初始衣物不占负重，没有额外属性。卸下防具后会自动换回。'));
          if (lamp) {
            const charm = this.snapshot.charms?.find(i => i.id === this.snapshot.lanternCharm);
            this.facts.append(node('p', 'fit-word', '挂饰　' + (charm?.name ?? '未系挂饰')));
          }
        } else if (item.kind === 'weapon' || item.kind === 'apparel') {
          this.pieceDetails(item, total);
        } else if (item.discovery) {
          this.facts.append(
            node('p', '', item.trait ?? ''),
            node('p', 'fit-cost', item.flaw),
            node('p', 'fit-note', item.description),
          );
        } else {
          this.selectUse(item);
          if (!this.mode) {
            const original =
              item.originalPassive || isPassive(slot)
                ? '整趟被动'
                : '按 ' + slot.label.replace('工具 ', '') + ' 发动';
            this.facts.append(
              node('p', '', item.explanations?.[0]?.text ?? item.description),
              node('p', 'fit-note', original + '　' + countLabel(item)),
            );
            if (item.trait) this.facts.append(node('p', 'fit-cost', item.trait));
          }
        }
        if (item.kitSlot || item.kind === 'contaminant' || item.discovery) {
          for (const n of total?.notes ?? []) if (!item.kitSlot || n.warn) this.facts.append(node('p', n.warn ? 'fit-cost' : 'fit-note', n.text));
          this.facts.append(this.comparison(item));
        }
      }
      if (trial) {
        const apply = button('fit-apply', '', () => this.apply());
        apply.append(
          node('kbd', '', 'Enter'),
          node(
            'span',
            '',
            item.kitSlot ? '换回原装' : slot.itemId === item.id
              ? '改用法'
              : item.equippedLabel
                ? '移至此处'
                : item.discovery
                  ? '系上挂饰'
                  : '装配',
          ),
        );
        apply.disabled = !!total?.error;
        if (worn) apply.title = '替换 ' + itemLabel(worn);
        this.actions.append(
          apply,
          button('fit-cancel', '取消试装', () => this.pickSlot(slot.id)),
        );
      } else if (item.kitSlot) {
        if (item.kitSlot === 'lantern') {
          this.actions.append(button('fit-remove', '查看挂饰', () => this.pickSlot('charm')));
        } else {
          const waiting = this.snapshot.items.some(i => i.canOffer && fits(i, slot.id));
          this.actions.append(node('span', 'fit-instead', waiting ? '有同部位的防具等待供奉。' :
            this.candidates.length > 1 ? '选中其他防具即可试穿。' : '找到新防具后，先在供奉台完成供奉。'));
          if (waiting && this.commands.offer) this.actions.append(button('fit-remove', '前往供奉台', this.commands.offer));
        }
      } else {
        const here = total?.modes.find((m) => m.id === item.id);
        if (here)
          this.actions.append(
            button('fit-remove', here.on ? '停用效果' : '启用效果', () =>
              this.commands.dispatch({ type: 'mechanism', itemId: item.id, on: !here.on }),
            ),
          );
        this.actions.append(
          node(
            'span',
            'fit-instead',
            slot.id === 'weapon' ? '撤离失败会遗失随身装备' : slot.id === 'charm' ? '挂饰可随时取下' : item.apparelSlot ? '卸下后自动换回初始衣物' : '卸下后放回库中',
          ),
          button('fit-remove', '卸下', () => this.remove()),
        );
      }
    } else if(this.page==='gear') {
      const empty = node('div', 'fit-empty');
      if (this.finder.value && !this.controls.length) {
        empty.append(
          socketMark(slot),
          node('h4', '', '没有匹配的物件'),
          node('p', '', '可按名称、部位、属性、条件或代价检索。'),
        );
        this.facts.append(empty);
        this.actions.append(
          button('fit-remove', '清除筛选', () => {
            this.finder.value = '';
            this.finder.dispatchEvent(new Event('input'));
            this.finder.focus();
          }),
        );
        return;
      }
      const tip = this.controls.length
        ? '选择物件试装'
        : slot.id === 'charm'
          ? '暂未解锁挂饰'
          : slot.id === 'weapon' ? '仓库里还没有武器' : isPassive(slot) ? '还没有能随身生效的污染物' : '还没有能主动使用的污染物';
      empty.append(socketMark(slot), node('h4', '', tip), node('p', '', hints[seal(slot)]));
      this.facts.append(empty, this.comparison());
      if (!this.controls.length && slot.id !== 'charm') {
        const waiting = this.snapshot.items.find(
          (i) => i.canOffer && (fits(i, slot.id) || (/^\d+$/.test(slot.id) && i.kind === 'contaminant')),
        );
        if (waiting && this.commands.offer)
          this.actions.append(button('fit-remove', '前往供奉台', this.commands.offer));
        else this.actions.append(node('span', 'fit-instead', '带回物件后，先在供奉台完成供奉。'));
      }
    }
    this.facts.scrollTop = 0;
  }

  private apply() {
    const { selected: item, active: id } = this;
    if (!item || !this.preview?.trial || this.preview.total?.error) return;
    if (id === 'charm') this.commands.dispatch({ type: 'hang', itemId: item.id });
    else if (item.apparelSlot) this.commands.dispatch({ type: 'wear', slot: item.apparelSlot, itemId: item.kitSlot ? null : item.id });
    else if (id === 'weapon') this.commands.dispatch({ type: 'equipWeapon', itemId: item.id });
    else this.commands.dispatch({ type: 'equipTool', slotId: id, itemId: item.id,mode:this.mode });
  }
  private remove() {
    const id = this.active,
      slot = this.worn?.apparelSlot;
    if (this.worn?.kitSlot) return;
    this.candidate = null;
    this.choice = undefined;
    this.finder.value = '';
    if (id === 'charm') this.commands.dispatch({ type: 'hang', itemId: null });
    else if (slot) this.commands.dispatch({ type: 'wear', slot, itemId: null });
    else if (id === 'weapon') this.commands.dispatch({type:'equipWeapon',itemId:null});
    else this.commands.dispatch({ type: 'unequipTool', slotId: id });
  }
  open(id?: string) {
    this.stage?.visible(true);
    if (id) this.pickSlot(id);
    this.slotButtons.get(this.active)?.focus({ preventScroll: true });
  }
  hide() {
    this.stage?.visible(false);
  }
  key(event: KeyboardEvent, target: HTMLElement | null) {
    if (this.page === 'body') {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        const steps = [...this.facts.querySelectorAll<HTMLButtonElement>('.fit-option')];
        const at = steps.findIndex(step => step.getAttribute('aria-pressed') === 'true');
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1 :
          Math.max(0, Math.min(steps.length - 1, at + (event.key === 'ArrowLeft' ? -1 : 1)));
        steps[index]?.focus({ preventScroll:true });
        steps[index]?.click();
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        this.facts.scrollTop += event.key === 'ArrowDown' ? 46 : -46;
        return;
      }
    }
    if (
      (event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) ||
      (this.page !== 'gear' && event.key.startsWith('Page'))
    ) {
      this.facts.scrollTop +=
        (event.key.endsWith('Up') ? -1 : 1) * (event.key.startsWith('Page') ? this.facts.clientHeight : 46);
      return;
    }
    if (['Enter', ' '].includes(event.key)) {
      if (event.repeat) return;
      if (target?.dataset.fitId && this.preview?.trial && this.selected?.id === target.dataset.fitId)
        this.apply();
      else if (target?.dataset.slotId === this.active && this.controls.length)
        this.select(Math.max(this.index, 0));
      else if (target instanceof HTMLButtonElement) target.click();
      return;
    }
    if (event.key.toLowerCase() === 'v') {
      if (!event.repeat) this.toggleZoom();
      return;
    }
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      const list = this.slots.filter((s) => !s.locked);
      if (!list.length) return;
      const i = list.findIndex((s) => s.id === this.active);
      this.pickSlot(list[(i + (event.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length]!.id);
      return;
    }
    const count = this.controls.length;
    if (!count) return;
    const delta =
      event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'PageUp' ? -4 : 4;
    const start = this.index < 0 ? (delta > 0 ? -1 : 0) : this.index;
    this.select(
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? count - 1
          : (((start + delta) % count) + count) % count,
    );
  }
  dispose() {
    this.stage?.dispose();
    this.root.remove();
  }
}
