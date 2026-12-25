import type { BreachKind } from '@/types/inventory-types';
import { findInput, matchesItem, matchingMode } from './gear-find';
import { wishPicker } from './gear-controls';
import { fits, itemIn, projectFit, slotsOf } from '../outfit-preview';
import type {
  InventoryEquipmentSlot,
  InventoryPanelAction,
  InventoryPanelItem,
  InventoryPanelSnapshot,
} from './inventory-panel';
import { OutfitStage } from './outfit-stage';

type Item = InventoryPanelItem;
type Slot = InventoryEquipmentSlot;
const weight = (n: number) => (n / 10).toFixed(1);
const title = (slot: Slot) => (slot.id === 'weapon' ? '武器' : slot.id === 'charm' ? '挂饰' : slot.label);
const hints: Record<string, string> = {
  head:'头部装具影响警觉、视距和翻找。留意它带来的异响。',
  mask: '面具能隔绝污染或提高视距。查看整套行装，确认视距没有被别的装备抵消。',
  hand:'手套影响翻找和攻击，也能把上一次留下的裂伤变成收益。',
  wrist:'护腕能改变承伤、攻击与工具的配合。',
  waist:'腰带与挎包能增加携行上限。超过半载后，移动开始变慢。',
  leg:'腿部防具影响地面伤害和负重后的速度。',
  foot:'鞋靴能减轻地面影响，或让你在重载时走得更快。',
  coat: '防护服能替你承受一部分伤害。留意衣服的重量，给归途的收获留些余量。',
  weapon: '每趟带一把成熟武器。命中一人或多人都消耗 1 耐久，挥空不消耗。',
  charm: '在供奉台揭晓无裂隙能力的藏品后，就能系上提灯。挂饰的属性和异化同时生效。挂饰不占负重，原件留在库中。',
  active: '供奉完成后，可选原能力，或把一件污染物改作破封。破封成功消耗整件，出发后不能改选。',
  passive: '被动污染物随身生效。按趟消耗的物件在进入裂隙时扣除一次，整趟有效。',
};
const seals: Record<string, string> = {
  head:'M4 21L6 14Q7 6 17 5Q29 5 30 17L33 22H3ZM9 23Q10 31 20 31L26 23M18 5V21M12 23V28',
  wrist:'M6 6L30 10L27 31L9 27ZM7 11L29 15M9 22L27 26M13 18L18 15L23 19L17 22Z',
  hand:'M11 30L6 23L3 15Q5 12 8 16L11 19L9 8Q11 4 13 8L15 16L14 5Q16 1 18 5L19 15L20 5Q22 2 24 6L23 16L26 9Q29 7 29 11L27 23L24 30ZM11 26L25 26',
  waist:'M3 11Q16 5 33 11V24Q18 30 3 24ZM3 11Q18 18 33 11M12 13L24 13V25H12ZM17 19H25M6 19H9M28 19H31',
  leg:'M8 4H28L31 32H22L18 14L14 32H5ZM8 9H28M6 25H14M23 25H30M17 4V10',
  foot:'M15 4L29 6L27 19L29 28Q16 33 4 28L4 24L13 19ZM14 9L28 11M5 26H28M12 20L18 22M13 16L19 18',
  mask: 'M5 11 10 6 18 4 26 6 31 11 29 24 18 32 7 24Z M6 12 16 15 15 20 8 18Z M30 12 20 15 21 20 28 18Z M14 23 18 21 22 23 18 31Z M18 6V11',
  coat: 'M13 4 5 9 2 23 8 25 11 14 8 30 Q18 34 28 30 L25 14 28 25 34 23 31 9 23 4 18 11Z M13 4 16 3 20 3 23 4 M18 11V31 M10 21H26',
  weapon: 'M8 32 21 10 Q24 6 27 10 L30 13 Q31 5 26 4 Q21 2 17 9 L4 30 6 33Z M7 25 11 27 M10 20 14 22',
  charm:
    'M13 9 Q11 2 18 2 Q25 2 23 9 M9 10H27L30 15H6Z M8 15 10 28H26L28 15 M7 31H29 M12 15 24 28 M24 15 12 28',
  active: 'M18 3 27 10 30 22 19 33 7 22 10 10Z M18 3 16 13 7 22 M16 13 30 22 M16 13 19 33 M10 10 16 13 27 10',
  passive:
    'M2 18 Q18 -2 34 18 Q18 38 2 18Z M18 9 23 18 18 27 13 18Z M18 2V6 M18 30V34 M7 6 10 10 M26 10 29 6',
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
  private page: 'gear' | 'total' | 'wish' = 'gear';
  private choice?: { id: string; mode?: BreachKind };
  private conditions = { high: false, chase: false, cargo: 0, fire: 0 };
  private readonly grid = node('div', 'fit-grid');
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
    this.grid.scrollLeft = 0;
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
        if (this.grid.scrollWidth <= this.grid.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        this.grid.scrollLeft += e.deltaY;
      },
      { passive: false },
    );
    for (const [key, label] of [
      ['gear', '物件'],
      ['total', '整套效果'],
      ['wish', '寻物偏好'],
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
      else this.focusCandidate();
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
      const right = slot.id === 'charm' || /^\d+$/.test(slot.id);
      b.classList.toggle('fit-right', right);
      const index = right
        ? this.slots.indexOf(slot) - this.slots.findIndex((s) => s.id === 'charm')
        : this.slots.indexOf(slot);
      b.style.top = (right ? 75 + index * 80 : 78 + index * 51) + 'px';
      const icon = node('span', 'fit-mount');
      icon.append(item?.icon ? image(item) : socketMark(slot));
      b.classList.toggle('is-filled', !!item);
      if (item) b.dataset.rank = String(item.qualityRank ?? 0);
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
      const name = title(slot) + ' · ' + (item ? item.name : '未装配');
      b.setAttribute('aria-label', name);
      b.title = name;
      this.slotButtons.set(slot.id, b);
      this.sockets.append(b);
    }
  }

  private pickSlot(id: string) {
    const changed = this.active !== id;
    this.active = id;
    this.choice = undefined;
    this.page = 'gear';
    this.candidate = null;
    if (changed) {
      this.grid.scrollLeft = 0;
      this.finder.value = '';
    }
    this.stage?.slot(id);
    this.renderGrid();
    this.slotButtons.get(id)?.focus({ preventScroll: true });
    this.commands.trialChanged();
  }

  private renderGrid() {
    const slot = this.slot;
    for (const [id, b] of this.slotButtons) b.setAttribute('aria-pressed', String(id === slot.id));
    const all = slot.id === 'charm' ? (this.snapshot.charms ?? []) : this.snapshot.items;
    this.candidates = all.filter(
      (i) => i.canEquip && (i.location === 'stash' || i.location === 'carried') && fits(i, slot.id)&&matchesItem(i,this.finder.value),
    );
    this.candidates.sort(
      (a, b) =>
        (a.qualityRank ?? 0) - (b.qualityRank ?? 0) ||
        (b.usesRemaining ?? 0) - (a.usesRemaining ?? 0) ||
        a.name.localeCompare(b.name, 'zh-CN'),
    );
    const hasCandidate = this.candidates.some((i) => i.id === this.candidate);
    if (!hasCandidate)
      this.candidate = this.finder.value.trim() ? (this.candidates[0]?.id ?? null) : (slot.itemId ?? null);
    this.index = this.candidates.findIndex((i) => i.id === this.candidate);
    const tool = /^\d+$/.test(slot.id);
    const label = tool ? (isPassive(slot) ? '被动污染物' : '主动污染物') : title(slot);
    this.heading.querySelector('h3')!.textContent = label;
    this.heading.querySelector('span')!.textContent = tool && !isPassive(slot) ? slot.label : '';
    this.heading.querySelector('small')!.textContent =
      (this.finder.value ? '匹配 ' : slot.id === 'charm' ? '已解锁 ' : '可装配 ') + this.candidates.length;
    this.controls = this.candidates.map((item, index) => {
      const b = button('fit-choice', '', () => this.select(index));
      b.dataset.rank = String(item.qualityRank ?? 0);
      b.dataset.fitId = item.id;
      b.setAttribute('aria-label', item.name + (slot.itemId === item.id ? ' · 已装配' : ' · 试装'));
      b.title = [item.name, item.quality, countLabel(item), item.equippedLabel].filter(Boolean).join(' · ');
      b.append(item.icon ? image(item) : symbol(seal(slot)));
      b.classList.toggle('is-worn', slot.itemId === item.id);
      b.append(node('em', 'fit-state'));
      b.addEventListener('dblclick', () => {
        if (this.preview?.trial) this.apply();
      });
      return b;
    });
    const scroll = this.grid.scrollLeft;
    this.grid.replaceChildren(...this.controls);
    this.grid.hidden = !this.controls.length || this.page !== 'gear';
    this.grid.scrollLeft = scroll;
    this.renderLook();
    this.revealSelection();
  }

  private revealSelection() {
    const target = this.controls[this.index];
    if (!target) return;
    if (target.offsetLeft < this.grid.scrollLeft) this.grid.scrollLeft = target.offsetLeft;
    else if (target.offsetLeft + target.offsetWidth > this.grid.scrollLeft + this.grid.clientWidth)
      this.grid.scrollLeft = target.offsetLeft + target.offsetWidth - this.grid.clientWidth;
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
      b.querySelector('em')!.textContent =
        slot.itemId === item.id
          ? '已装配'
          : i === this.index
            ? '试装中'
            : (item.equippedLabel?.replace('工具 ', '') ?? '');
    });
    this.controls.forEach((b, i) => b.setAttribute('aria-pressed', String(i === this.index)));
    this.renderFacts();
  }

  private comparison(item?: Item) {
    const base = projectFit(this.snapshot, this.slot, undefined, undefined, this.conditions);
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
    row('整套行装', '当前', trial ? '试装' : '已装配', 0, true);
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
      group.append(
        node(
          'p',
          'fit-note',
          '时间单位为毫秒。声响按半径显示。步速按平地计入装备、污染和负重。击数对应低、中、重污染下单敌，接触污染按基础值 5 计算。',
        ),
      );
      return group;
    }
    const percent = (label: string, a: number, b: number) => row(label, a + '%', b + '%', b - a);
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
      passive.append(node('span', '', `视距　${fit.sight >= 0 ? '+' : ''}${fit.sight}%`));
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
    this.renderLook();
    this.facts.scrollTop = scroll;
    this.commands.trialChanged();
  }
  private conditionsTable() {
    const { cargo, fire } = this.conditions;
    const scenarios = [
      { name: '出发', keys: {} },
      { name: '带货', keys: { cargo, fire } },
      { name: '追击', keys: { cargo, fire, chase: true } },
      { name: '高污', keys: { cargo, fire, high: true } },
    ];
    const sim = scenarios.map((c) => projectFit(this.snapshot, this.slot, this.selected, this.mode, c.keys).total!);
    const table = node('table', 'fit-scenarios');
    const heading = table.createTHead().insertRow();
    const label = this.preview?.trial ? '试装后' : '已装配';
    table.setAttribute('aria-label', label + '的四种状态');
    for (const text of [label, ...scenarios.map((s) => s.name)]) heading.append(node('th', '', text));
    const body = table.createTBody();
    for (const [name, title, part] of [
      ['负重', '实重', 0],
      ['平地步速', '步速'],
      ['常规伤害', '伤害'],
      ['触及 / 间隔', '间隔', 1],
      ['命中满员污染', '命中污'],
      ['承伤减免', '减伤'],
      ['污染抗性', '抗污'],
      ['翻找 / 声', '翻找', 0],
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
    switcher(keys.high ? '污染 75' : '污染 0', keys.high, () => (keys.high = !keys.high));
    switcher(keys.chase ? '被追击' : '未追击', keys.chase, () => (keys.chase = !keys.chase));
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
        '点带货量每次加 1 重，满载后归零。追击和污染 75 各按带货量计算。间隔和翻找用毫秒，污染按打满人数计。',
      ),
    );
    this.facts.append(node('h4', 'fit-sub', '机制　' + total.modes.filter((m) => m.on).length + ' / 3'));
    const actual = this.preview?.trial ? this.snapshot.forecast?.(keys) : total;
    if (!total.modes.length) this.facts.append(node('p', 'fit-note', '当前没有机制后缀。数值属性和异化照常生效。'));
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
        card.append(toggle);
      } else card.append(node('span', '', '装配后可切换'));
      card.append(node('p', m.on ? '' : 'fit-note', (m.on ? '' : '已停用 · ') + m.detail));
      if (saved && this.snapshot.forecast) {
        const next = this.snapshot.forecast({ ...keys, flip: m.id });
        const impact = Object.entries(next.rows).flatMap(([k, v]) => {
          const old = actual?.rows[k];
          return old && old.value !== v.value ? [k + ' ' + old.value + ' → ' + v.value] : [];
        });
        if (impact.length || next.conflicts.length)
          card.append(
            node(
              'p',
              'fit-note',
              (m.on ? '停用后' : '开启后') + '（当前装配）　' + [...next.conflicts, ...impact].join('，'),
            ),
          );
      }
      this.facts.append(card);
    }
    for (const n of total.notes) if (!n.warn) this.facts.append(node('p', 'fit-note', n.text));
    const room = total.free;
    const threshold = total.light
      ? '尚可带 ' + weight(Math.max(0, Math.floor(total.capacity / 2) - total.weight)) + ' 重保持轻装。'
      : '减去 ' + weight(total.weight - Math.floor(total.capacity / 2)) + ' 重可恢复轻装。';
    this.facts.append(
      node('h4', 'fit-sub', '模拟返程　' + (total.full ? '重载' : total.light ? '轻装' : '半载以上')),
      node(
        'p',
        'fit-note',
        '可再带 ' +
          weight(room) +
          ' 重。' +
          threshold +
          (total.full ? '减去 ' + weight(total.weight - Math.floor(total.capacity * 0.75)) + ' 重会退出重载。' : ''),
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
    if (item.originalPassive) this.facts.append(node('p', 'fit-note', '原能力需要被动位。破封会失去被动加成。'));
    if (chosen) {
      this.facts.append(
        node('p', '', chosen.label + '　' + chosen.info),
        node('p', 'fit-cost', chosen.cost),
        node('p', 'fit-note', '剩余 ' + countLabel(item) + '，破封会耗尽全部余次。出发后不能改选。'),
      );
    }
  }

  private renderFacts() {
    const { slot, selected: item, worn } = this;
    const trial = this.preview?.trial;
    this.facts.replaceChildren();
    this.actions.replaceChildren();
    this.drawer.dataset.slot = slot.id;
    this.drawer.classList.toggle('is-trial', !!trial);
    this.nav.hidden = !this.snapshot.forecast;
    this.finder.hidden = this.page !== 'gear';
    for (const b of this.nav.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.dataset.section === this.page));
    this.grid.hidden = !this.controls.length || this.page !== 'gear';
    const total = this.preview?.total;
    if (this.page === 'wish' && this.snapshot.discoveryProgress) {
      const d = this.snapshot.discoveryProgress;
      this.facts.append(
        node('p', '', '武器与防具分别计数。连续三件没遇到指定类别，下一件同类装备必定符合偏好。'),
        node('p', 'fit-note', '只计算自然揭晓，教学和补发不算。偏好不改变掉落机会和品质。'),
      );
      for (const kind of ['weapon', 'apparel'] as const)
        this.facts.append(wishPicker(d, kind, this.commands.dispatch));
      this.actions.append(
        node('span', 'fit-instead', '已见基础物品 ' + d.seen.length + ' 件'),
        button('fit-remove', '返回试装', () => {
          this.page = 'gear';
          this.renderFacts();
        }),
      );
      this.facts.scrollTop = 0;
      return;
    }
    if (this.page === 'total' && total) this.summary();
    if (item) {
      if (this.page === 'gear') {
        const hero = node('div', 'fit-identity');
        hero.append(node('h4', '', item.name));
        const quality = item.discovery ? '已解锁' : item.quality;
        if (quality) hero.append(node('span', 'fit-grade', quality));
        this.facts.append(hero);
        if (item.kind === 'weapon' || item.kind === 'apparel') {
          const desc = item.description ?? '';
          this.facts.append(
            node(
              'p',
              'fit-note',
              [item.kind === 'weapon' && '耐久 ' + countLabel(item), weight(item.weight) + ' 重', desc]
                .filter(Boolean)
                .join('　'),
            ),
          );
          if (item.flaw) this.facts.append(node('p', 'fit-cost', item.flaw));
          for (const line of item.explanations ?? [])
            if (line.label !== item.flaw) this.facts.append(node('p', 'fit-word', line.label + '　' + line.text));
          const stats = node('dl', 'fit-specific');
          for (const stat of item.stats ?? []) {
            if (['耐久上限', '首次接触 / 间隔'].includes(stat.label)) continue;
            stats.append(node('dt', '', stat.label), node('dd', '', String(stat.value)));
          }
          if (stats.children.length) this.facts.append(stats);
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
        for (const n of total?.notes ?? []) this.facts.append(node('p', n.warn ? 'fit-cost' : 'fit-note', n.text));
        this.facts.append(this.comparison(item));
      }
      if (trial) {
        const apply = button('fit-apply', '', () => this.apply());
        apply.append(
          node('kbd', '', 'Enter'),
          node(
            'span',
            '',
            slot.itemId === item.id
              ? '改用法'
              : item.equippedLabel
                ? '移至此处'
                : item.discovery
                  ? '系上挂饰'
                  : '装配',
          ),
        );
        apply.disabled = !!total?.error;
        if (worn) apply.title = '替换 ' + worn.name;
        this.actions.append(
          apply,
          button('fit-cancel', '取消试装', () => this.pickSlot(slot.id)),
        );
      } else {
        const here = total?.modes.find((m) => m.id === item.id);
        if (here)
          this.actions.append(
            button('fit-remove', here.on ? '停用机制' : '开启机制', () =>
              this.commands.dispatch({ type: 'mechanism', itemId: item.id, on: !here.on }),
            ),
          );
        this.actions.append(
          node(
            'span',
            'fit-instead',
            slot.id === 'weapon' ? '出发时需携带武器' : slot.id === 'charm' ? '挂饰可随时取下' : '卸下后放回库中',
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
          : '暂无可装配的物件';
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
    else if (item.apparelSlot) this.commands.dispatch({ type: 'wear', slot: item.apparelSlot, itemId: item.id });
    else if (id === 'weapon') this.commands.dispatch({ type: 'equipWeapon', itemId: item.id });
    else this.commands.dispatch({ type: 'equipTool', slotId: id, itemId: item.id,mode:this.mode });
  }
  private remove() {
    const id = this.active,
      slot = this.worn?.apparelSlot;
    this.candidate = null;
    this.choice = undefined;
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
