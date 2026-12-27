import { projectItemForPlayer } from '../contaminant-catalog';
import { publicRelicId } from '../outfit/catalog';
import { EquipmentSignals } from './signals';
import type { UseGesture } from './reading';
import { type InventoryStore } from '../inventory-store';
import type { Vector2, Contaminant } from '@/types/game-types';
import type { BreachKind } from '@/types/inventory-types';
import { opening, type Passage } from './melee';
import { attackPlan, type AttackPlan } from './projection';
import { FieldEffects, finalSound, pct, round2 } from './events';
import { breachPlan, toolDebt } from './tools';
import { debts, weaponSpec, type Cost } from './catalog';

export type SoundLevel = 'suspicious' | 'alert';
export interface FieldBindings {
  p(): number;
  hp(): number;
  maxHealth(): number;
  heal(amount: number): number;
  change(source: string, amount: number): void;
  wardBonus(): number;
  chasing(): boolean;
  silenced(): boolean;
  position(): Readonly<Vector2>;
  noise(position: Readonly<Vector2>, radius: number, level: SoundLevel): void;
  shotBlocked(a: Readonly<Vector2>, b: Readonly<Vector2>): boolean;
  grounded(): boolean;
  rushTarget(): string | undefined;
  rush(node: string): boolean;
  growth(): number;
  message(text: string): void;
  changed(): void;
}
export class FieldArsenal extends FieldEffects {
  constructor(
    readonly store: InventoryStore,
    readonly live: FieldBindings,
  ) {
    super();
  }
  readonly signals = new EquipmentSignals();
  protected override flash(code: import('./signals').ChannelCue, text: string) {
    this.signals.action(this.state.clock, code, text);
  }
  total() {
    this.sync(this.store.getAssembly().effects);
    return this.store.getAttributes(this.live.p(), this.live.chasing(), this.state.fire);
  }
  get ward() {
    return Math.min(60, this.total().values.ward + this.live.wardBonus());
  }
  get weapon() {
    const key = this.store.getEquipment().weaponId;
    const i = key && this.store.getItem(key);
    return i && i.kind === 'weapon' && i.weapon.stage === 'tool' && i.weapon.usesRemaining ? i.weapon : undefined;
  }
  plan(lock = false, passage: Passage = opening): AttackPlan | undefined {
    const g = this.weapon;
    if (!g) return;
    const total = this.total(),
      growth = this.live.growth(),
      a: AttackPlan = attackPlan(g, total, growth, this.store.getRun()?.meleeVersion ? passage : undefined);
    if (lock)
      a.start = {
        condition: total.condition,
        weapon: structuredClone(g),
        growth,
        disabled: this.store.getEquipment().disabled?.includes(g.id) ?? false,
      };
    return a;
  }
  visual() {
    const g = this.weapon;
    return g ? weaponSpec(g) : undefined;
  }
  playNoise(pos: Readonly<Vector2>, radius: number, level: SoundLevel, name: string, penalty?: Cost) {
    if (radius <= 0) return;
    this.noise(level);
    this.signals.noise(this.state.clock, pos, radius, level, name, penalty);
    this.live.noise(pos, radius, level);
  }
  strikeSound(a: AttackPlan, part: 'swing' | 'hit' | 'kill', pos: Readonly<Vector2>) {
    const radius = finalSound(a[part], a.clang, this.live.silenced());
    if (a.clang) this.paid('clang', a.clang);
    this.playNoise(
      pos,
      radius,
      part === 'swing' ? 'suspicious' : 'alert',
      { swing: '挥击', hit: '命中', kill: '击倒' }[part],
      a.clang ? 'clang' : undefined,
    );
    return radius;
  }
  normalSearch(node: string) {
    const lock = this.lock(
      node,
      this.total(),
      this.store.getCarryWeight(),
      this.store.getCapacity(),
      this.live.silenced(),
    );
    this.playNoise(this.live.position(), lock.sound, 'suspicious', '翻找', lock.mutter ? 'mutter' : undefined);
    return lock.duration;
  }
  completeSearch(success: boolean) {
    this.finishSearch(this.total().effects, success);
  }
  private charge(charges: readonly Cost[], amount = 0) {
    const p = this.live.p(),
      ward = this.ward;
    const due = charges.reduce((n, id) => n + (id === 'sting' || id === 'blood' ? debts[id]!.value : 0), 0);
    const radius = Math.max(0, ...charges.map((id) => (id === 'pulse' || id === 'burst' ? debts[id]!.value : 0)));
    if (due) this.live.change('use', due);
    if (radius)
      this.playNoise(
        this.live.position(),
        radius + amount,
        charges.includes('burst') ? 'alert' : 'suspicious',
        amount ? '抢收' : '用物',
        charges.includes('burst') ? 'burst' : 'pulse',
      );
    return {
      full: p + due * pct(ward) <= 100 + 1e-9,
      payment: {
        ward,
        paid: due ? Math.max(0, this.live.p() - p) : undefined,
        sound: radius ? radius + amount : undefined,
      },
    };
  }
  /** The original ability owns its own debit. Its last charge may already have removed the item. */
  afterOriginal(item: Contaminant, dashing = false) {
    const debt = toolDebt(item);
    if (!debt) return;
    const use = { itemId: item.id, source: projectItemForPlayer(item).name, before: item.usesRemaining };
    if (dashing && debt === 'pulse') {
      this.state.landing = use;
      this.live.changed();
      return;
    }
    if (item.type === 'retrograde') this.breakTrail();
    this.payOriginal(debt, use);
  }
  land() {
    const use = this.state.landing;
    if (!use) return;
    delete this.state.landing;
    this.payOriginal('pulse', use);
  }
  private payOriginal(debt: Cost, use: { source: string; itemId: string; before: number }) {
    const charges = [debt],
      { full, payment } = this.charge(charges);
    this.use(this.total().effects, charges, full, undefined, 0, 0, { ...use, ...payment });
    this.live.changed();
  }
  mode(slot: number) {
    const eq = this.store.getEquipment(),
      id = eq.toolIds[slot],
      kind = id && eq.breach?.[id];
    if (!id || !kind) return;
    const item = this.store.getItem(id);
    if (item?.kind !== 'contaminant') return;
    const plan = breachPlan(item.contaminant, kind);
    if (plan)
      return {
        ...plan,
        id,
        model: publicRelicId(item.contaminant),
        before: item.contaminant.usesRemaining,
        source: projectItemForPlayer(item.contaminant).name,
      };
  }
  private returning?: { at: number; pose: UseGesture };
  gesture(): UseGesture | undefined {
    const c = this.state.cast;
    if (c) {
      const plan = this.mode(c.slot);
      if (!plan) return;
      const pollution = round2(plan.pollution * pct(this.ward));
      const noise = plan.sound + (c.kind === 'rush' ? this.total().penalties.mutter : 0);
      const cost = [
        noise && '声半径 ' + noise,
        pollution && '污染 +' + pollution + (pollution + this.live.p() >= 100 ? ' 满污' : ''),
      ]
        .filter(Boolean)
        .join(' · ');
      const effect =
        plan.kind === 'heal'
          ? Math.min(plan.amount, this.live.maxHealth() - this.live.hp())
          : plan.kind === 'purge'
            ? Math.min(plan.amount, this.live.p())
            : plan.amount;
      return {
        kind: c.kind,
        slot: c.slot,
        model: plan.model,
        progress: c.elapsed / c.time,
        elapsed: c.elapsed,
        duration: c.time,
        outcome: 'holding',
        release: 0,
        detail: plan.short + ' ' + round2(effect) + plan.entry.unit + '　' + cost,
      };
    }
    const end = this.returning;
    if (end) {
      const release = (this.state.clock - end.at) / 360;
      if (release >= 0 && release < 1) return { ...end.pose, release };
    }
  }
  private releaseItem(outcome: 'cancelled' | 'opened') {
    const pose = this.gesture();
    if (pose)
      this.returning = {
        at: this.state.clock,
        pose: { ...pose, outcome, progress: outcome === 'opened' ? 1 : pose.progress },
      };
  }
  private invalid(kind: BreachKind, amount: number, target?: string) {
    const s = this.state,
      b = this.live;
    if (b.hp() <= 0) return '已经失去行动能力';
    if (kind === 'heal' && b.hp() >= b.maxHealth()) return '生命已满';
    if (kind === 'purge' && b.p() <= 0) return '当前没有污染';
    if (kind === 'shield' && s.shield) return '已有代伤';
    if (kind === 'free' && (!b.grounded() || s.freeMs > 0)) return '脚下没有可解除的减速';
    if (kind === 'trace' && (s.traceMs > 0 || !this.canTrace(amount))) return '正在回迹，或足迹不足';
    if (kind === 'rush' && (!target || target !== b.rushTarget())) return '请靠近尚未翻找的目标';
    return '';
  }
  start(slot: number) {
    const plan = this.mode(slot);
    if (!plan || this.state.search || this.busy) return false;
    const { kind, id } = plan,
      target = kind === 'rush' ? this.live.rushTarget() : undefined;
    const reason = this.invalid(kind, plan.amount, target);
    if (reason) {
      this.live.message(reason);
      return false;
    }
    const time = plan.time + (kind === 'rush' ? this.total().penalties.stiff : 0);
    this.state.cast = { id, slot, kind, elapsed: 0, start: { ...this.live.position() }, time, target };
    this.live.changed();
    return true;
  }
  cancel(reason = '破封中断，物件保留') {
    if (!this.busy) return;
    this.note(reason, { itemId: this.state.cast!.id, source: this.mode(this.state.cast!.slot)?.source });
    this.releaseItem('cancelled');
    delete this.state.cast;
    this.totals.cancelled++;
    this.live.message(reason);
    this.live.changed();
  }
  channel(ms: number, moving: boolean) {
    const c = this.state.cast;
    if (!c) return;
    const plan = this.mode(c.slot);
    const pos = this.live.position(),
      moved = moving || Math.hypot(c.start.x - pos.x, c.start.y - pos.y) > 1;
    if (
      !plan ||
      plan.id !== c.id ||
      plan.kind !== c.kind ||
      (!plan.entry.mobile && moved) ||
      this.invalid(c.kind, plan.amount, c.target)
    ) {
      this.cancel();
      return;
    }
    if (c.elapsed + ms < c.time) {
      c.elapsed += ms;
      return;
    }
    const z = this.total(),
      key = 'open:' + this.store.getRun()!.id + ':' + (this.state.serial + 1);
    // The scene owns the frame transaction. A rush resolves one reserved, still legal pile.
    if (c.kind === 'rush' && !this.live.rush(c.target!)) {
      this.cancel();
      return;
    }
    this.releaseItem('opened');
    const result = this.store.consumeEquipmentUse(c.id, key, c.kind);
    if (!result.ok) {
      if (c.kind === 'rush') throw Error('抢收和破封耗用未能一起提交');
      this.cancel('未能记下破封，物件保留');
      return;
    }
    delete this.state.cast;
    const { kind, amount, charges } = plan;
    let restored = 0;
    if (kind === 'heal') restored = this.live.heal(amount);
    if (kind === 'purge') {
      const prev = this.live.p();
      this.live.change('purge', -amount);
      restored = prev - this.live.p();
    }
    const { full, payment } = this.charge(charges, kind === 'rush' ? z.penalties.mutter : 0);
    if (kind === 'rush') {
      if (z.penalties.stiff) this.paid('stiff', z.penalties.stiff);
      if (z.penalties.mutter) this.paid('mutter', z.penalties.mutter);
      this.totals.savedMs += Math.max(0, 1200 - c.time);
    }
    this.use(z.effects, charges, full, kind, amount, restored, {
      itemId: c.id,
      receipt: key,
      source: plan.source,
      before: plan.before,
      ...payment,
    });
    this.live.message(
      plan.short +
        ' · ' +
        round2(restored || amount) +
        plan.entry.unit +
        ' · ' +
        charges.map((id) => debts[id]!.name).join('、'),
    );
    this.live.changed();
  }
}
