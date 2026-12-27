import { catalog, isWeapon } from '@/systems/arsenal/catalog';
import type { FieldFeedback } from '@/systems/crystal/field-focus';
import { battleStyles } from './battle-hud-styles';

/** All positions are in the same logical 960 × 640 space as the field reticle. */
export interface BattleTarget {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
}
export interface BattleFrame {
  time: number;
  locked?: BattleTarget;
  count?: number;
  notice?: string;
  reduceMotion?: boolean;
  hidden?: boolean;
}
type Hit = Extract<FieldFeedback, { kind: 'hit' }>;
type BattleResult = FieldFeedback & { x?: number; y?: number };

interface Burst {
  node: HTMLElement;
  x: number;
  y: number;
  born: number;
  duration: number;
}
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const text = (el: HTMLElement, value: string) => {
  if (el.textContent !== value) el.textContent = value;
};
const toggle = (el: HTMLElement, show: boolean) => {
  if (el.hidden === show) el.hidden = !show;
};
function action(event: Hit) {
  if (event.source === 'tool') return '道具';
  const base = event.base && catalog[event.base];
  if (base && isWeapon(base)) {
    if (base.type === '刀') return '斩击';
    if (base.type === '矛') return '刺击';
    if (base.type === '锤' || base.type === '棍') return '打击';
  }
  return '命中';
}

// Damage is the total paid to this enemy. Effects only qualify that number.
export function battleHitLabel(event: Hit) {
  const mark = event.core ? '核心' : event.thrust ? '灼击' : event.wound ? '撕开裂伤' :
    event.sacrificed ? '献祭' : event.mark ? '造成裂伤' : event.held ? '行动受限' : '';
  // Keep a finishing blow within the same space as a normal damage caption.
  if (event.killed && mark.length > 2) return mark + ' · 击杀';
  return [action(event), mark, event.killed ? '击杀' : ''].filter(Boolean).join(' · ');
}

// Once contact has happened the numeral belongs to the screen, not the
// moving enemy. Keep the weapon, the sight and consecutive totals readable.
function placement(event: BattleResult, live: Burst[]) {
  const { kind } = event;
  const x = event.x ?? 480, y = event.y ?? 320;
  const incoming = kind === 'incoming', miss = kind === 'miss';
  const side = x > 812 || (x < 480 && x >= 148) ? -1 : 1;
  const px = incoming ? 106 : miss ? 480 : clamp(x + side * 91, 72, 888);
  const py = incoming ? 460 : miss ? 265 : clamp(y - 38, 274, 424);
  // Alternate left and right first. Only crowded contacts need a second row.
  for (const dx of [0, -182, 119, -301, 238, -420]) {
    for (const dy of [0, -76, 76]) {
      const left = px + dx * side, top = py + dy;
      if (left < 68 || left > 892 || top < 172 || top > 470) continue;
      if (Math.abs(left - 480) < 90 && top > 268 && top < 421) continue;
      if (live.every(b => Math.abs(b.x - left) >= 115 || Math.abs(b.y - top) >= 72))
        return { x: left, y: top };
    }
  }
  return { x: px, y: py };
}

export class BattleHud {
  readonly root = document.createElement('div');
  private readonly target: HTMLElement;
  private readonly name: HTMLElement;
  private readonly hp: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly lag: HTMLElement;
  private readonly lock: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly action: HTMLElement;
  private readonly mode: HTMLElement;
  private readonly swap: HTMLElement;
  private readonly message: HTMLElement;
  private readonly live: Burst[] = [];
  private id = '';
  private health = 1;
  private trailing = 1;
  private displayed = 1;
  private hitAt = 0;
  private lockAt = 0;
  private now = 0;
  private reduced = false;

  constructor() {
    this.root.className = 'battle-hud';
    this.root.hidden = true;
    this.root.innerHTML = `
      <style>${battleStyles}</style>
      <div class="battle-heading">
        <div class="battle-target" hidden>
          <div class="battle-id"><b class="battle-name"></b><span class="battle-hp"></span></div>
          <div class="battle-health"><i class="battle-lag"></i><i class="battle-fill"></i></div>
        </div>
        <div class="battle-hint" hidden>
          <span class="battle-action"><kbd>C</kbd> / 中键　<span></span></span>
          <span class="battle-swap"><kbd>Tab</kbd> 切换</span>
          <span class="battle-notice" role="status"></span>
        </div>
      </div>
      <div class="battle-lock" hidden aria-hidden="true">
        <svg viewBox="-48 -24 96 48" fill="none">
          ${[1, -1].map(sign => `<g transform="scale(${sign} 1)">
            <path d="M26 -20 Q38 0 26 20 M32 -15 Q40 0 32 15" stroke="currentColor" stroke-width="1.2"/>
            <path d="M23 0 L33 -4 L40 0 L33 4 Z M29 0 L33 2 L36 0 L33 -2 Z" fill-rule="evenodd" fill="currentColor"/>
            <path d="M42 0 L44 -2 L46 0 L44 2 Z" fill="currentColor"/>
          </g>`).join('')}
        </svg>
      </div>`;
    const get = (selector: string) => this.root.querySelector<HTMLElement>(selector)!;
    this.target = get('.battle-target');
    this.name = get('.battle-name');
    this.hp = get('.battle-hp');
    this.fill = get('.battle-fill');
    this.lag = get('.battle-lag');
    this.lock = get('.battle-lock');
    this.hint = get('.battle-hint');
    this.action = get('.battle-action');
    this.mode = get('.battle-action span');
    this.swap = get('.battle-swap');
    this.message = get('.battle-notice');
  }

  show(event: BattleResult) {
    const { kind } = event;
    const heavy = kind === 'hit' && event.beat === 2;
    const killed = kind === 'hit' && event.killed;
    const node = document.createElement('div');
    node.className = 'battle-result';
    node.dataset.kind = kind;
    if (kind === 'hit') {
      node.dataset.target = event.enemyId;
      if (heavy) node.dataset.heavy = '';
      if (killed) node.dataset.killed = '';
      if (event.source === 'tool') node.dataset.tool = '';
    }
    if (kind !== 'incoming' && event.beat !== undefined) node.dataset.beat = String(event.beat + 1);
    const value = document.createElement('b');
    value.className = 'battle-value';
    value.textContent = kind === 'miss' ? 'MISS' :
      (kind === 'incoming' ? '−' : '') + String(Math.round(event.damage * 100) / 100);
    node.append(value);
    if (kind !== 'miss') {
      const type = document.createElement('span');
      type.className = 'battle-type';
      type.textContent = kind === 'incoming' ? '受击' : battleHitLabel(event);
      node.append(type);
    }
    if (this.live.length >= 10) this.live.shift()!.node.remove();
    const { x, y } = placement(event, this.live);
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    this.root.append(node);
    toggle(this.root, true);
    this.live.push({ node, x, y, born: this.now, duration: kind === 'miss' ? 625 : heavy || killed ? 1010 : 850 });
  }

  private focus(target: BattleTarget) {
    const fresh = target.id !== this.id;
    const hp = clamp(target.hp / Math.max(1, target.maxHp), 0, 1);
    if (fresh) {
      this.id = target.id;
      this.target.dataset.target = target.id;
      this.lockAt = this.now;
    }
    // A second hit can land before the previous trail finishes shrinking.
    // Start from the visible edge so the lost health never flashes back.
    if (fresh || hp > this.health || this.reduced) this.trailing = hp;
    else if (hp < this.health) {
      this.trailing = this.displayed;
      this.hitAt = this.now;
    }
    this.health = hp;
    const settle = this.reduced ? 1 : 1 + .34 * Math.max(0, 1 - (this.now - this.lockAt) / 155) ** 2;
    this.lock.style.transform = `translate(${Math.round(target.x)}px,${Math.round(target.y)}px) scale(${settle})`;
    text(this.name, target.name);
    text(this.hp, Math.ceil(target.hp) + ' / ' + Math.ceil(target.maxHp));
    const delay = clamp((this.now - this.hitAt - 110) / 320, 0, 1);
    this.displayed = hp + (this.trailing - hp) * (1 - delay) ** 2;
    this.fill.style.transform = 'scaleX(' + hp + ')';
    this.lag.style.transform = 'scaleX(' + this.displayed + ')';
  }

  update(frame: BattleFrame) {
    const { time, locked, count = 0, notice } = frame;
    if (time < this.now || frame.hidden) this.clear();
    this.now = time;
    this.reduced = !!frame.reduceMotion;
    const hint = !!notice || !!locked || count > 0;
    toggle(this.root, !frame.hidden && (hint || this.live.length > 0));
    toggle(this.target, !!locked);
    toggle(this.lock, !!locked);
    toggle(this.hint, hint);
    if (locked) this.focus(locked);
    else this.id = '';
    if (hint) {
      toggle(this.action, !notice);
      toggle(this.swap, !notice && !!locked && count > 1);
      text(this.mode, locked ? '解锁' : '锁定目标');
      text(this.message, notice ?? '');
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const { node, born, duration } = this.live[i]!;
      const age = time - born;
      if (age >= duration) {
        node.remove();
        this.live.splice(i, 1);
        continue;
      }
      node.style.opacity = String(clamp((duration - age) / 200, 0, 1));
      const lift = this.reduced ? 0 : 24 * (1 - (1 - age / duration) ** 2);
      const scale = this.reduced ? 1 : 1 + .17 * Math.max(0, 1 - age / 134) ** 2;
      node.style.transform = `translateY(${-lift}px) scale(${scale})`;
    }
  }

  private clear() {
    this.id = '';
    for (const burst of this.live) burst.node.remove();
    this.live.length = 0;
  }
  destroy() {
    this.clear();
    this.root.remove();
  }
}
