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
const title = (slot: Slot) => (slot.id === 'weapon' ? '撬棍' : slot.label);
const hints: Record<string, string> = {
  mask: '面罩可以过滤污染。守望镜面和退潮螺面还能让你在雾中看得更远。',
  coat: '防护服能替你承受一部分伤害。留意衣服的重量，给归途的收获留些余量。',
  weapon: '至少带上一把已成熟的撬棍。轻型出手更快，抗污型能降低侵蚀。',
  charm: '在供奉台揭晓无裂隙能力的藏品后，就能用它装饰提灯。挂饰不占负重，原件留在库中。',
  active: '供奉完成后，带有主动能力的污染物可以挂在腰间。在裂隙中按对应键使用。',
  passive: '被动污染物随身生效。按趟消耗的物件在进入裂隙时扣除一次，整趟有效。',
};
const seals: Record<string, string> = {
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
  private readonly zoom = button('fit-zoom', '', () => this.toggleZoom());
  private anchorKey = '';
  private readonly drawer = node('section', 'fit-drawer');
  private readonly heading = node('header', 'fit-heading');
  private readonly grid = node('div', 'fit-grid');
  private readonly facts = node('div', 'fit-facts');
  private readonly actions = node('div', 'fit-actions');
  private readonly stage?: OutfitStage;
  private snapshot!: InventoryPanelSnapshot;
  private slots: Slot[] = [];
  private candidates: Item[] = [];
  private active = '';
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
    knobs.append(turn, this.zoom);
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
    this.drawer.append(this.heading, this.grid, this.facts, this.actions);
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
    const left = this.sockets.offsetLeft + button.offsetLeft + button.offsetWidth + 9;
    const top = this.sockets.offsetTop + button.offsetTop + button.offsetHeight / 2;
    const endX = Math.min(452, Math.max(left + 30, Math.round(this.display.offsetLeft + x)));
    const endY = Math.min(527, Math.max(69, Math.round(this.display.offsetTop + y)));
    const key = [left, top, endX, endY].join(',');
    if (key === this.anchorKey) return;
    this.anchorKey = key;
    const bend = Math.min(32, Math.abs(top - endY), (endX - left) * 0.37);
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
      this.active = snapshot.equipment.find((p) => p.id === 'mask' && p.itemId)?.id ?? 'weapon';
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
      const icon = node('span', 'fit-mount');
      icon.append(item?.icon ? image(item) : socketMark(slot));
      b.classList.toggle('is-filled', !!item);
      if (item) b.dataset.rank = String(item.qualityRank ?? 0);
      const active = seal(slot) === 'active';
      b.append(icon, node('span', 'fit-label', active ? '主动' : title(slot)));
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
    this.candidate = null;
    if (changed) this.grid.scrollLeft = 0;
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
      (i) => i.canEquip && (i.location === 'stash' || i.location === 'carried') && fits(i, slot.id),
    );
    this.candidates.sort(
      (a, b) =>
        (a.qualityRank ?? 0) - (b.qualityRank ?? 0) ||
        (b.usesRemaining ?? 0) - (a.usesRemaining ?? 0) ||
        a.name.localeCompare(b.name, 'zh-CN'),
    );
    const hasCandidate = this.candidates.some((i) => i.id === this.candidate);
    if (!hasCandidate) this.candidate = slot.itemId ?? null;
    this.index = this.candidates.findIndex((i) => i.id === this.candidate);
    const tool = /^\d+$/.test(slot.id);
    const label = tool ? (isPassive(slot) ? '被动污染物' : '主动污染物') : title(slot);
    this.heading.replaceChildren(
      node('h3', '', label),
      node('span', '', tool && !isPassive(slot) ? slot.label : ''),
    );
    this.heading.append(
      node('small', '', (slot.id === 'charm' ? '已解锁 ' : '可装配 ') + this.candidates.length),
    );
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
    this.grid.hidden = !this.controls.length;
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
  private renderLook() {
    const { slot, selected: chosen } = this;
    const fit = (this.preview = projectFit(this.snapshot, slot, chosen));
    this.stage?.set(fit.look);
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
    const base = projectFit(this.snapshot, this.slot);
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

  private renderFacts() {
    const { slot, selected: item, worn } = this;
    const trial = this.preview?.trial;
    this.facts.replaceChildren();
    this.actions.replaceChildren();
    this.drawer.dataset.slot = slot.id;
    this.drawer.classList.toggle('is-trial', !!trial);
    if (item) {
      const hero = node('div', 'fit-identity');
      hero.append(node('h4', '', item.name));
      const quality = item.discovery ? '已解锁' : item.quality;
      if (quality) hero.append(node('span', 'fit-grade', quality));
      this.facts.append(hero);
      const brief = node('p', 'fit-description');
      if (item.kind === 'weapon') {
        const kind = item.stats?.find((p) => p.label === '构造')?.value;
        brief.textContent = [kind && `${kind}构造`, '耐久 ' + countLabel(item), '命中消耗 1 点，空挥不耗']
          .filter(Boolean)
          .join('　');
      } else if (item.kind === 'apparel') {
        brief.textContent = item.description?.replace('穿戴后整趟生效，归来可继续穿戴。', '') ?? '';
      } else {
        brief.textContent = item.description ?? '';
      }
      this.facts.append(brief);
      if (item.discovery)
        this.facts.append(
          node('p', 'fit-note', '挂饰不占负重，不提供裂隙能力。原件留在库中，失陷后仍可佩挂。'),
        );
      else if (item.kind === 'contaminant') {
        const unit =
          item.useUnit === '趟'
            ? '踏入裂隙时消耗一趟，整趟有效。'
            : isPassive(slot)
              ? '自动生效。'
              : '按 ' + slot.label.replace('工具 ', '') + ' 发动。';
        this.facts.append(node('p', 'fit-note', [countLabel(item), unit].filter(Boolean).join('　')));
        const stats = node('dl', 'fit-specific');
        for (const stat of item.stats ?? []) {
          if (['品质', '部位', '余次', '剩余趟数', '负重'].includes(stat.label)) continue;
          stats.append(node('dt', '', stat.label), node('dd', '', String(stat.value)));
        }
        if (stats.children.length) this.facts.append(stats);
      }
      this.facts.append(this.comparison(item));
      if (trial) {
        const apply = button('fit-apply', '', () => this.apply());
        apply.append(
          node('kbd', '', 'Enter'),
          node('span', '', item.equippedLabel ? '移至此处' : item.discovery ? '系上挂饰' : '装配'),
        );
        const cancel = button('fit-cancel', '取消试装', () => this.pickSlot(slot.id));
        this.actions.append(apply);
        if (item.equippedLabel)
          this.actions.append(node('span', 'fit-instead', '移自 ' + item.equippedLabel));
        else if (worn) apply.title = '替换 ' + worn.name;
        this.actions.append(cancel);
      } else if (slot.id !== 'weapon') {
        this.actions.append(
          node('span', 'fit-instead', slot.id === 'charm' ? '挂饰可随时取下' : '卸下后放回库中'),
          button('fit-remove', '卸下', () => this.remove()),
        );
      } else this.actions.append(node('span', 'fit-instead', '出发时需携带一把撬棍'));
    } else {
      const empty = node('div', 'fit-empty');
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
    if (!item || !this.preview?.trial) return;
    if (id === 'charm') this.commands.dispatch({ type: 'hang', itemId: item.id });
    else if (id === 'coat' || id === 'mask')
      this.commands.dispatch({ type: 'wear', slot: id, itemId: item.id });
    else if (id === 'weapon') this.commands.dispatch({ type: 'equipWeapon', itemId: item.id });
    else this.commands.dispatch({ type: 'equipTool', slotId: id, itemId: item.id });
  }
  private remove() {
    const id = this.active;
    this.candidate = null;
    if (id === 'charm') this.commands.dispatch({ type: 'hang', itemId: null });
    else if (id === 'coat' || id === 'mask') this.commands.dispatch({ type: 'wear', slot: id, itemId: null });
    else if (id !== 'weapon') this.commands.dispatch({ type: 'unequipTool', slotId: id });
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
