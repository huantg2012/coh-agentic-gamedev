import { fits, itemIn, projectFit, slotsOf } from '../outfit-preview';
import type { InventoryEquipmentSlot, InventoryPanelAction, InventoryPanelItem, InventoryPanelSnapshot } from './inventory-panel';
import { OutfitStage } from './outfit-stage';
import { ensureOutfitStyles } from './outfit-styles';

type Item = InventoryPanelItem;
type Slot = InventoryEquipmentSlot;
const weight = (n: number) => (n / 10).toFixed(1);
const title = (slot: Slot) => slot.id === 'weapon' ? '撬棍' : slot.label;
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
  charm: 'M13 9 Q11 2 18 2 Q25 2 23 9 M9 10H27L30 15H6Z M8 15 10 28H26L28 15 M7 31H29 M12 15 24 28 M24 15 12 28',
  active: 'M18 3 27 10 30 22 19 33 7 22 10 10Z M18 3 16 13 7 22 M16 13 30 22 M16 13 19 33 M10 10 16 13 27 10',
  passive: 'M2 18 Q18 -2 34 18 Q18 38 2 18Z M18 9 23 18 18 27 13 18Z M18 2V6 M18 30V34 M7 6 10 10 M26 10 29 6',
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
function rose() {
  const ring = node('div', 'fit-rose');
  ring.setAttribute('aria-hidden', 'true');
  const ticks = Array.from({ length: 96 }, (_, i) =>
    '<path d="M180 1v' + (i % 12 === 0 ? 19 : i % 4 === 0 ? 10 : 4) + '" transform="rotate(' + i * 3.75 + ' 180 180)"/>').join('');
  ring.innerHTML = '<svg viewBox="0 0 360 360" fill="none" stroke="currentColor" stroke-width=".65">' +
    '<circle cx="180" cy="180" r="177"/><circle cx="180" cy="180" r="165"/><circle cx="180" cy="180" r="145" stroke-dasharray="3 8"/>' +
    '<path d="M0 180H360M180 0V360M54 54l252 252M54 306 306 54" opacity=".45"/>' + ticks +
    '<path d="M57 180l110-13L180 57l13 110 110 13-110 13-13 110-13-110Z" opacity=".65"/></svg>';
  return ring;
}
function isPassive(slot: Slot) { return slot.label === '被动'; }
function seal(slot: Slot) { return /^\d+$/.test(slot.id) ? (isPassive(slot) ? 'passive' : 'active') : slot.id; }
function countLabel(item: Item) {
  return item.usesRemaining === undefined ? '' : item.maxDurability ? item.usesRemaining + ' / ' + item.maxDurability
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
  private readonly status = node('div', 'fit-status');
  private readonly trialTag = node('span', 'fit-trial');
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
    ensureOutfitStyles();
    this.sockets.setAttribute('aria-label', '本趟行装部位');
    this.grid.setAttribute('aria-label', '可装配的物件');
    this.facts.setAttribute('aria-live', 'polite');
    this.trialTag.textContent = '试装中';
    this.trialTag.hidden = true;
    const knobs = node('div', 'fit-knobs');
    const turn = button('fit-turn', '转身', () => this.stage?.turn());
    const zoom = button('fit-zoom', '近看', () => { zoom.textContent = this.stage?.zoom() ? '全身' : '近看'; });
    turn.title = '转至另一面，也可以直接拖动角色';
    zoom.title = '拉近镜头查看当前部位';
    knobs.append(turn, zoom);
    this.body.append(rose(), this.display, this.trialTag, this.sockets, knobs, this.status);
    this.drawer.append(this.heading, this.grid, this.facts, this.actions);
    this.root.append(this.body, this.drawer);
    try { this.stage = new OutfitStage(this.display); }
    catch { this.display.dataset.unavailable = 'true'; knobs.hidden = true; }
  }

  private get slot() { return this.slots.find(s => s.id === this.active)!; }
  private get selected() { return this.candidates[this.index]; }
  private get worn() { return itemIn(this.snapshot, this.slot); }

  update(snapshot: InventoryPanelSnapshot) {
    const first = !this.snapshot;
    const focus = this.root.contains(document.activeElement);
    const wasSlot = (document.activeElement as HTMLElement | null)?.dataset.slotId;
    this.snapshot = snapshot;
    this.slots = slotsOf(snapshot);
    if (first || !this.slot) {
      this.active = snapshot.equipment.find(p => p.id === 'mask' && p.itemId)?.id ?? 'weapon';
      this.stage?.slot(this.active, false);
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
    const tools = this.slots.filter(s => /^\d+$/.test(s.id)).length;
    for (const [i, slot] of this.slots.entries()) {
      const item = itemIn(this.snapshot, slot);
      const b = button('fit-slot', '', () => this.pickSlot(slot.id));
      b.dataset.slotId = slot.id;
      b.classList.add(i < 4 ? 'fit-left' : 'fit-right');
      const offset = i < 4 ? i : i - 4 + (4 - tools) / 2;
      b.style.top = (13 + offset * 96) + 'px';
      b.disabled = !!slot.locked;
      const icon = node('span', 'fit-mount');
      icon.append(item ? image(item) : symbol(seal(slot)));
      b.classList.toggle('is-filled', !!item);
      if (item) b.dataset.rank = String(item.qualityRank ?? 0);
      b.append(icon, node('span', 'fit-label', title(slot)));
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
    if (changed) this.grid.scrollTop = 0;
    this.stage?.slot(id);
    this.renderGrid();
    this.slotButtons.get(id)?.focus({ preventScroll: true });
    this.commands.trialChanged();
  }

  private renderGrid() {
    const slot = this.slot;
    for (const [id, b] of this.slotButtons) b.setAttribute('aria-pressed', String(id === slot.id));
    const all = slot.id === 'charm' ? this.snapshot.charms ?? [] : this.snapshot.items;
    this.candidates = all.filter(i => i.canEquip && (i.location === 'stash' || i.location === 'carried') && fits(i, slot.id));
    this.candidates.sort((a, b) => (b.qualityRank ?? 0) - (a.qualityRank ?? 0) ||
      (b.usesRemaining ?? 0) - (a.usesRemaining ?? 0) || a.name.localeCompare(b.name, 'zh-CN'));
    const hasCandidate = this.candidates.some(i => i.id === this.candidate);
    if (!hasCandidate) this.candidate = slot.itemId ?? null;
    this.index = this.candidates.findIndex(i => i.id === this.candidate);
    const tool = /^\d+$/.test(slot.id);
    const label = tool ? (isPassive(slot) ? '被动污染物' : '主动污染物') : title(slot);
    this.heading.replaceChildren(symbol(seal(slot)), node('h3', '', label),
      node('span', '', tool && !isPassive(slot) ? slot.label : ''));
    this.heading.append(node('small', '', (slot.id === 'charm' ? '已解锁 ' : '可装配 ') + this.candidates.length));
    this.controls = this.candidates.map((item, index) => {
      const b = button('fit-choice', '', () => this.select(index));
      b.dataset.rank = String(item.qualityRank ?? 0);
      b.dataset.fitId = item.id;
      b.setAttribute('aria-label', item.name + (slot.itemId === item.id ? ' · 已装配' : ' · 试装'));
      b.title = [item.name, item.quality, countLabel(item), item.equippedLabel].filter(Boolean).join(' · ');
      b.append(image(item));
      if (slot.itemId === item.id) b.classList.add('is-worn');
      else if (item.equippedLabel) b.append(node('em', '', item.equippedLabel.replace('工具 ', '')));
      b.addEventListener('dblclick', () => { if (this.preview?.trial) this.apply(); });
      return b;
    });
    const scroll = this.grid.scrollTop;
    this.grid.replaceChildren(...this.controls);
    // Keep a physical rack when a new keeper owns a single piece.
    for (let i = this.controls.length; i < 12; i++) {
      const empty = node('span', 'fit-space');
      empty.setAttribute('aria-hidden', 'true');
      this.grid.append(empty);
    }
    this.grid.scrollTop = scroll;
    this.renderLook();
    this.revealSelection();
  }

  private revealSelection() {
    const target = this.controls[this.index];
    if (!target) return;
    if (target.offsetTop < this.grid.scrollTop) this.grid.scrollTop = target.offsetTop;
    else if (target.offsetTop + target.offsetHeight > this.grid.scrollTop + this.grid.clientHeight)
      this.grid.scrollTop = target.offsetTop + target.offsetHeight - this.grid.clientHeight;
  }
  private select(index: number) {
    const item = this.candidates[index];
    if (!item) return;
    this.candidate = item.id;
    this.index = index;
    this.stage?.slot(this.active, this.active === 'weapon');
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
    const fit = this.preview = projectFit(this.snapshot, slot, chosen);
    this.stage?.set(fit.look);
    this.trialTag.hidden = !fit.trial;
    this.controls.forEach((b, i) => b.setAttribute('aria-pressed', String(i === this.index)));
    const base = projectFit(this.snapshot, slot);
    const values = (s: typeof fit) => [s.resistancePercent, s.guardPercent, s.sight, Math.round(100 * s.burdenSpeedFactor)];
    const prev = values(base), next = values(fit);
    this.status.replaceChildren();
    for (const [i, label] of ['抗污', '减伤', '视距', '移速'].entries()) {
      const from = prev[i]!, value = next[i]!;
      const row = node('div', '');
      const num = node('b', value > from ? 'is-up' : value < from ? 'is-down' : '',
        (i === 2 && value ? '+' : '') + value + '%');
      if (from !== value) {
        row.title = '已装配 ' + from + '% · 试装 ' + value + '%';
        num.prepend(node('small', '', from + ' → '));
      }
      row.append(node('span', '', label), num);
      this.status.append(row);
    }
    this.renderFacts();
  }

  private renderFacts() {
    this.facts.scrollTop = 0;
    this.facts.replaceChildren();
    this.actions.replaceChildren();
    const { slot, selected: item, worn } = this;
    const trial = this.preview?.trial;
    if (item) {
      const hero = node('div', 'fit-identity');
      hero.dataset.rank = String(item.qualityRank ?? 0);
      const info = node('div', '');
      info.append(node('h4', '', item.name));
      const quality = item.discovery ? '已解锁' : item.quality;
      info.append(node('span', '', [quality, item.kind === 'weapon' ? '耐久 ' + countLabel(item) :
        item.discovery ? '不占负重' : countLabel(item), !item.discovery && '重量 ' + weight(item.weight)].filter(Boolean).join('　')));
      hero.append(image(item), info);
      if (!trial) hero.append(node('em', '', '已装配'));
      this.facts.append(hero);
      const stats = node('div', 'fit-numbers');
      for (const stat of item.stats ?? []) {
        if (['品质', '部位', '余次', '剩余趟数'].includes(stat.label)) continue;
        const line = node('div', '');
        line.append(node('span', '', stat.label));
        if (stat.comparison != null && stat.comparison !== stat.value)
          line.append(node('del', '', stat.comparison + ' → '));
        line.append(node('b', '', String(stat.value)));
        stats.append(line);
      }
      if (stats.childElementCount) this.facts.append(stats);
      const detail = item.kind === 'weapon' ? '有效命中消耗 1 点耐久，同次挥击只扣一次。空挥不消耗。' :
        item.discovery ? '原件留在库中。挂饰随提灯摇曳，无裂隙能力，失陷后仍可佩挂。' : item.description;
      this.facts.append(node('p', '', detail));
      if (item.useUnit === '趟') this.facts.append(node('p', 'fit-note', '踏入裂隙时消耗 1 趟，本趟持续生效。'));
      else if (item.useUnit === '次' && !isPassive(slot)) this.facts.append(node('p', 'fit-note', '在裂隙中按 ' + slot.label.replace('工具 ', '') + ' 发动。'));
      if (trial) {
        const previous = worn ? '替换 ' + worn.name : item.equippedLabel ? '移自 ' + item.equippedLabel : '试装 · 尚未保存';
        this.actions.append(button('fit-cancel', '取消', () => this.pickSlot(slot.id)), node('span', 'fit-instead', previous));
        const apply = button('fit-apply', item.equippedLabel ? '移至此处' : item.discovery ? '系上挂饰' : '装配', () => this.apply());
        this.actions.append(apply);
      } else if (slot.id !== 'weapon') {
        this.actions.append(node('span', 'fit-instead', slot.id === 'charm' ? '可随时取下' : '卸下后放回库中'),
          button('fit-remove', '卸下', () => this.remove()));
      } else this.actions.append(node('span', 'fit-instead', '出发时需携带一把撬棍'));
    } else {
      const empty = node('div', 'fit-empty');
      const tip = this.controls.length ? '选择上方物件试装' : slot.id === 'charm' ? '暂未解锁挂饰' : '暂无可装配的物件';
      empty.append(symbol(seal(slot)), node('h4', '', tip), node('p', '', hints[seal(slot)]));
      this.facts.append(empty);
      if (!this.controls.length && slot.id !== 'charm') {
        const waiting = this.snapshot.items.find(i => i.canOffer && (fits(i, slot.id) ||
          (/^\d+$/.test(slot.id) && i.kind === 'contaminant')));
        if (waiting && this.commands.offer) this.actions.append(button('fit-remove', '前往供奉台', this.commands.offer));
        else this.actions.append(node('span', 'fit-instead', '裂隙拾取或击杀获得，带回后需先供奉。'));
      }
    }
  }
  private apply() {
    const { selected: item, active: id } = this;
    if (!item || !this.preview?.trial) return;
    if (id === 'charm') this.commands.dispatch({ type: 'hang', itemId: item.id });
    else if (id === 'coat' || id === 'mask') this.commands.dispatch({ type: 'wear', slot: id, itemId: item.id });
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
  hide() { this.stage?.visible(false); }
  key(event: KeyboardEvent, target: HTMLElement | null) {
    if (['Enter', ' '].includes(event.key)) {
      if (event.repeat) return;
      if (target?.dataset.fitId && this.preview?.trial && this.selected?.id === target.dataset.fitId) this.apply();
      else if (target?.dataset.slotId === this.active && this.controls.length) this.select(Math.max(this.index, 0));
      else if (target instanceof HTMLButtonElement) target.click();
      return;
    }
    if (target?.dataset.slotId) {
      const i = this.slots.findIndex(slot => slot.id === target.dataset.slotId);
      const delta = event.key === 'ArrowLeft' ? -4 : event.key === 'ArrowRight' ? 4 : event.key === 'ArrowUp' ? -1 : 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? this.slots.length - 1 : i + delta;
      this.pickSlot(this.slots[Math.min(this.slots.length - 1, Math.max(0, next))]!.id);
      return;
    }
    const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : ['ArrowUp', 'PageUp'].includes(event.key) ? -6 : 6;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? this.controls.length - 1 : this.index + delta;
    this.select(Math.min(this.controls.length - 1, Math.max(0, next)));
  }
  dispose() { this.stage?.dispose(); this.root.remove(); }
}
