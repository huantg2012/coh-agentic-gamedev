/** One action reads the old state. Only the complete outcome may change wounds,
 * spend/gain fire, or pay a cost. Nothing here dispatches another action. */
import type { ChannelCue } from './signals';
import type { BreachKind } from '@/types/inventory-types';
import type { Vector2 } from '@/types/game-types';
import type { ActiveEffects, AttackPlan, GearTotal, Condition } from './projection';
import { mechanics, debts, type Cost } from './catalog';
import { breachEffect, seconds, soundRange } from './wording';
import { breachOf } from './tools';

const counters = () => ({
  swings: 0,
  contacts: 0,
  hits: 0,
  damage: 0,
  wear: 0,
  kills: 0,
  marked: 0,
  opened: 0,
  extra: 0,
  clipped: 0,
  fires: 0,
  spent: 0,
  overflow: 0,
  protected: 0,
  blocked: 0,
  healed: 0,
  purged: 0,
  tools: 0,
  openedTools: 0,
  saturatedMs: 0,
  assimilation: 0,
  expired: 0,
  unusedShield: 0,
  guarded: 0,
  fireBlocked: 0,
  lostHp: 0,
  oversupply: 0,
  converted: 0,
  freedMs: 0,
  tracedMs: 0,
  rushed: 0,
  searches: 0,
  cancelled: 0,
  savedMs: 0,
  noise: 0,
  alerts: 0,
  paid: 0,
  truncated: 0,
});
export interface ActionReadout {
  serial: number;
  at: number;
  line: string;
  source?: string;
  receipt?: string;
  itemId?: string;
  targets?: string[];
  before?: number;
  raw?: number;
  paid?: number;
  clipped?: number;
  ward?: number;
  sound?: number;
  fire?: number;
  remaining?: number;
  defeats?: number;
}
export interface GearReport {
  sequence: number;
  actions: ActionReadout[];
  totals: ReturnType<typeof counters>;
  pollution: Record<string, number>;
  mechanisms: Record<string, number>;
  use: Partial<Record<BreachKind, number>>;
  costs: Partial<Record<Cost, number>>;
  /** Rate penalties at entry, before weapon wear or a passive expires. */
  initialCosts?: { drag: number; veil: number; leak: number };
  hazards?: { groundLoss: number; groundGuard: number; otherLoss: number; otherGuard: number };
  /** Subtotals of actual natural and strike payments, never extra debits. */
  pace?: { firstFullMs?: number; pursuitMs: number; leak: number; hunger: number; sacrifice: number };
  log: string[];
}
interface TargetState {
  id: string;
  wound: boolean;
  slow: number;
  left: number;
  engaged: boolean;
}
interface TracePoint extends Vector2 {
  at: number;
  split?: true;
}
export interface SearchLock {
  node: string;
  condition: Condition;
  silenced: boolean;
  duration: number;
  sound: number;
  full: boolean;
  reserved: boolean;
  mutter: number;
}
export interface Channel {
  id: string;
  kind: BreachKind;
  slot: number;
  elapsed: number;
  time: number;
  target?: string;
  start: Vector2;
}
export interface FieldState {
  version: 8;
  clock: number;
  serial: number;
  fire: number;
  shield: number;
  protectionMs: number;
  freeMs: number;
  traceMs: number;
  landing?: { source: string; itemId: string; before: number };
  breakNext?: true;
  trail: TracePoint[];
  trace: TracePoint[];
  enemies: TargetState[];
  search?: SearchLock;
  cast?: Channel;
  report: GearReport;
}
const finite = (v: number, max = Number.MAX_SAFE_INTEGER) => Number.isFinite(v) && v >= 0 && v <= max;
const validPoint = (v: Vector2) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y);
export function validReport(r: GearReport): boolean {
  return (
    !!r?.totals &&
    (r.pace === undefined ||
      (!!r.pace &&
        (r.pace.firstFullMs === undefined ? r.totals.saturatedMs === 0 : finite(r.pace.firstFullMs)) &&
        [r.pace.pursuitMs, r.pace.leak, r.pace.hunger, r.pace.sacrifice].every((n) => finite(n)) &&
        r.pace.leak <= (r.pollution?.natural ?? 0) + 1e-6 &&
        r.pace.hunger + r.pace.sacrifice <= (r.pollution?.['gear-hit'] ?? 0) + 1e-6)) &&
    (r.initialCosts === undefined ||
      (!!r.initialCosts &&
        [r.initialCosts.drag, r.initialCosts.veil, r.initialCosts.leak].every((n) => finite(n, 300)))) &&
    (r.hazards === undefined ||
      (!!r.hazards &&
        [r.hazards.groundLoss, r.hazards.groundGuard, r.hazards.otherLoss, r.hazards.otherGuard].every((n) =>
          finite(n),
        ))) &&
    Number.isSafeInteger(r.sequence) &&
    r.sequence >= 0 &&
    Array.isArray(r.actions) &&
    r.actions.length === Math.min(r.sequence, 64) &&
    r.actions.every(
      (v, i) =>
        v &&
        v.serial === r.sequence - i &&
        finite(v.at) &&
        (i === 0 || r.actions[i - 1]!.at >= v.at) &&
        typeof v.line === 'string' &&
        v.line.length <= 256 &&
        [v.itemId, v.source, v.receipt].every((t) => t === undefined || (typeof t === 'string' && t.length <= 512)) &&
        [v.before, v.raw, v.paid, v.clipped, v.ward, v.sound, v.fire, v.remaining, v.defeats].every(
          (n) => n === undefined || finite(n),
        ) &&
        (v.targets === undefined ||
          (Array.isArray(v.targets) &&
            v.targets.length <= 3 &&
            v.targets.every((t) => typeof t === 'string' && t.length <= 512))),
    ) &&
    Object.keys(counters()).every((k) => finite(r.totals[k as keyof GearReport['totals']])) &&
    [r.pollution, r.mechanisms, r.costs, r.use].every(
      (t) => !!t && typeof t === 'object' && !Array.isArray(t) && Object.values(t).every((n) => finite(n)),
    ) &&
    Object.keys(r.mechanisms).every((k) => !!mechanics[k]) &&
    Object.keys(r.costs).every((k) => !!debts[k]) &&
    Object.keys(r.use).every((k) => !!breachOf(k as BreachKind)) &&
    Array.isArray(r.log) &&
    r.log.length === Math.min(r.sequence, 24) &&
    r.log.every((v, i) => v === r.actions[i]?.line)
  );
}
export function validFieldState(value: unknown): value is FieldState {
  const s = value as FieldState;
  if (
    s?.version !== 8 ||
    !finite(s.clock) ||
    !Number.isSafeInteger(s.serial) ||
    s.serial < 0 ||
    !Number.isInteger(s.fire) ||
    !finite(s.fire, 2) ||
    (s.breakNext !== undefined && s.breakNext !== true) ||
    !finite(s.shield, 18) ||
    !finite(s.protectionMs, 12000) ||
    !finite(s.freeMs, 4000) ||
    !finite(s.traceMs, 8000) ||
    Boolean(s.shield) !== Boolean(s.protectionMs) ||
    !validReport(s.report) ||
    (s.report.pace !== undefined &&
      (s.report.pace.firstFullMs ?? 0) + s.report.totals.saturatedMs > s.clock + 1e-3) ||
    (s.report.pace?.pursuitMs ?? 0) > s.clock + 1e-6 ||
    s.serial !== s.report.totals.openedTools ||
    (s.report.actions[0]?.at ?? 0) > s.clock
  )
    return false;
  if (
    s.landing !== undefined &&
    (!s.landing ||
      typeof s.landing.source !== 'string' ||
      !s.landing.source ||
      typeof s.landing.itemId !== 'string' ||
      !s.landing.itemId ||
      !Number.isSafeInteger(s.landing.before) ||
      s.landing.before < 1)
  )
    return false;
  if (
    ![s.trail, s.trace].every(
      (xs) =>
        Array.isArray(xs) &&
        xs.length <= 202 &&
        xs.every(
          (v, i) =>
            validPoint(v) &&
            finite(v.at, s.clock) &&
            (i === 0 || v.at >= xs[i - 1]!.at) &&
            (v.split === undefined || v.split === true),
        ),
    )
  )
    return false;
  if (
    !Array.isArray(s.enemies) ||
    s.enemies.length > 4096 ||
    !s.enemies.every(
      (v) =>
        !!v &&
        typeof v.id === 'string' &&
        !!v.id &&
        typeof v.wound === 'boolean' &&
        typeof v.engaged === 'boolean' &&
        finite(v.slow, 30) &&
        finite(v.left, 1500) &&
        Boolean(v.slow) === Boolean(v.left),
    ) ||
    new Set(s.enemies.map((v) => v.id)).size !== s.enemies.length
  )
    return false;
  const { search: x, cast: c } = s;
  if (
    x !== undefined &&
    (!x ||
      typeof x.node !== 'string' ||
      !x.node ||
      !finite(x.duration, 4000) ||
      x.duration < 600 ||
      !finite(x.sound, 500) ||
      !finite(x.mutter, 300) ||
      typeof x.full !== 'boolean' ||
      typeof x.reserved !== 'boolean' ||
      (x.reserved && !s.fire))
  )
    return false;
  if (
    c !== undefined &&
    (x ||
      !c ||
      typeof c.id !== 'string' ||
      !c.id ||
      !breachOf(c.kind) ||
      !Number.isInteger(c.slot) ||
      !finite(c.slot, 2) ||
      !finite(c.time, 4000) ||
      c.time < 1 ||
      !finite(c.elapsed, c.time) ||
      c.elapsed >= c.time ||
      !validPoint(c.start) ||
      (c.kind === 'rush') !== (typeof c.target === 'string' && !!c.target))
  )
    return false;
  return true;
}

export interface Victim {
  id: string;
  hp: number;
  slow: number;
  immobile: boolean;
}
export interface Blow {
  id: string;
  damage: number;
  bonus: number;
  wound: boolean;
  mark: boolean;
  held: boolean;
}
export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const injuryText = (lost: number) =>
  lost <= 0 ? '未受伤' : lost < .005 ? '损失不足 0.01 点生命' : '生命 −' + round2(lost);
export const pct = (n: number) => 1 - n / 100;
export function finalSound(radius: number, extra: number, silenced: boolean) {
  return silenced ? extra : radius;
}
export function searchPlan(z: GearTotal, weight: number, capacity: number, silenced: boolean, available: number) {
  const { focus, soft } = z.values,
    { stiff, mutter } = z.penalties,
    fast = z.effects.sink;
  const reserved = fast?.id === 'haste' && available >= fast.a;
  return {
    sound: (silenced ? 0 : Math.round(96 * pct(soft))) + mutter,
    full: weight * 4 > capacity * 3,
    mutter,
    reserved,
    duration: Math.max(600, 1200 - focus + stiff - (reserved ? fast.b : 0)),
  };
}
export class FieldEffects {
  state: FieldState = {
    version: 8,
    clock: 0,
    serial: 0,
    fire: 0,
    shield: 0,
    protectionMs: 0,
    freeMs: 0,
    traceMs: 0,
    trail: [],
    trace: [],
    enemies: [],
    report: {
      sequence: 0,
      actions: [],
      totals: counters(),
      pollution: {},
      mechanisms: {},
      costs: {},
      use: {},
      log: [],
    },
  };
  /** Pure simulations intentionally have no HUD. */
  protected flash(_code: ChannelCue, _text: string) {}
  get report() {
    return this.state.report;
  }
  get totals() {
    return this.report.totals;
  }
  get available() {
    return this.state.fire - Number(!!this.state.search?.reserved);
  }
  get busy() {
    return !!this.state.cast;
  }
  capture() {
    return structuredClone(this.state);
  }
  restore(value: unknown) {
    if (!validFieldState(value)) throw Error('装备行程记录不一致');
    this.state = structuredClone(value);
  }
  note(text: string, info: Omit<ActionReadout, 'serial' | 'line' | 'at'> = {}) {
    const line = text.slice(0, 256);
    this.report.actions.unshift({ ...info, line, serial: ++this.report.sequence, at: this.state.clock });
    if (this.report.actions.length > 64) this.report.actions.pop();
    this.report.log.unshift(line);
    this.report.log.length = Math.min(24, this.report.log.length);
  }
  private trigger(id: string, n = 1) {
    this.report.mechanisms[id] = (this.report.mechanisms[id] ?? 0) + n;
  }
  paid(id: Cost, value = 1) {
    this.report.costs[id] = (this.report.costs[id] ?? 0) + value;
  }
  saturation(ms: number, delta: number) {
    this.totals.saturatedMs += ms;
    this.totals.assimilation += delta;
  }
  pollution(key: string, due: number, applied: number) {
    applied = Math.min(due, Math.max(0, applied));
    this.report.pollution[key] = (this.report.pollution[key] ?? 0) + applied;
    this.totals.paid += applied;
    if (due - applied > 1e-9) this.totals.truncated += due - applied;
  }
  noise(level: 'suspicious' | 'alert') {
    this.totals.noise++;
    if (level === 'alert') this.totals.alerts++;
  }
  tick(ms: number, pos: Vector2) {
    const s = this.state;
    this.totals.freedMs += Math.min(ms, s.freeMs);
    this.totals.tracedMs += Math.min(ms, s.traceMs);
    s.clock += ms;
    s.protectionMs = Math.max(0, s.protectionMs - ms);
    if (!s.protectionMs && s.shield) {
      this.totals.expired += s.shield;
      this.note('代伤失效，剩余 ' + s.shield + ' 点未用');
      this.flash('ward', '代伤失效，剩余 ' + s.shield + ' 点未用');
      s.shield = 0;
    }
    s.freeMs = Math.max(0, s.freeMs - ms);
    s.traceMs = Math.max(0, s.traceMs - ms);
    if (!s.traceMs) s.trace.length = 0;
    for (const e of s.enemies) {
      e.left = Math.max(0, e.left - ms);
      if (!e.left) e.slow = 0;
    }
    while (s.trail.length && s.trail[0]!.at < s.clock - 18000) s.trail.shift();
    const prev = s.trail[s.trail.length - 1];
    if (!prev || s.clock - prev.at >= 100 || s.breakNext) {
      const point: TracePoint = { x: pos.x, y: pos.y, at: s.clock };
      if (!prev || s.breakNext || Math.hypot(prev.x - pos.x, prev.y - pos.y) > 48) point.split = true;
      delete s.breakNext;
      s.trail.push(point);
      if (s.trail.length > 202) s.trail.shift();
    }
  }
  breakTrail() {
    this.state.breakNext = true;
  }
  canTrace(seconds: number) {
    const { trail, clock } = this.state;
    return trail.some((p, i) => {
      const prev = trail[i - 1];
      return !!prev && !p.split && prev.at >= clock - seconds * 1000 && Math.hypot(prev.x - p.x, prev.y - p.y) > 0.1;
    });
  }
  settlement() {
    const report = structuredClone(this.report);
    report.totals.unusedShield += this.state.shield;
    if (this.state.cast || this.state.search) report.totals.cancelled++;
    return report;
  }
  target(id: string) {
    return this.state.enemies.find((v) => v.id === id);
  }
  private ensure(id: string) {
    const old = this.target(id);
    if (old) return old;
    const row: TargetState = { id, wound: false, slow: 0, left: 0, engaged: false };
    this.state.enemies.push(row);
    return row;
  }
  forget(id: string) {
    this.state.enemies = this.state.enemies.filter((e) => e.id !== id);
  }
  patrol(id: string, engaged: boolean, reset: boolean) {
    const t = this.target(id);
    if (!t) return;
    if (engaged) t.engaged = true;
    if (reset && t.engaged) {
      t.wound = false;
      t.engaged = false;
    }
    if (!t.wound && !t.left) this.forget(id);
  }
  sync(f: ActiveEffects) {
    if (!f.source && !f.sink) this.state.fire = 0;
  }
  private gain(f: ActiveEffects, qualifies: boolean, breached = false) {
    if (!(f.source || f.sink) || (!qualifies && !breached)) return;
    if (qualifies && f.source) this.trigger(f.source.id);
    if (this.state.fire >= 2) {
      this.totals.overflow++;
      return;
    }
    this.state.fire++;
    this.totals.fires++;
  }
  private spend(f: ActiveEffects) {
    if (!f.sink || this.available < 1) throw Error('余火余额不符');
    this.state.fire--;
    this.totals.spent++;
    this.trigger(f.sink.id);
  }
  private cover(amount: number) {
    if (!amount || this.state.shield) return false;
    this.state.shield = amount;
    this.state.protectionMs = 12000;
    return true;
  }

  /** Call only once after a valid wear debit. Targets are ordinary enemies in stable order.
   * A core may share the attack, but never the list that powers these effects. */
  hit(
    a: AttackPlan,
    base: number,
    victims: readonly Victim[],
    p: number,
    ward: number,
    hitRadius: number,
    receipt?: string,
    remaining?: number,
    source?: string,
    pollutionFactor = 1,
  ) {
    const fire = this.available,
      clipped = this.totals.clipped,
      kills = this.totals.kills;
    const f = a.effects,
      n = victims.length,
      divide = n >= 2 && f.split?.id === 'divide',
      // Quote the entire swing before the last durability point is lost.
      // Sacrifice, thirst and the receipt must see the same payable amount.
      r = pct(ward) * pollutionFactor;
    const saved = n > 0 && f.sink?.id === 'save' && this.available > 0;
    const floor = Math.max(1, 5 - (divide ? f.split!.a : 0) - (saved ? f.sink!.b : 0));
    let cost = n * (floor * pct(a.clean) + a.hunger);
    let spent = saved,
      sacrificed = false,
      opened = false,
      clotted = false;
    const blows: Blow[] = [];
    if (divide) this.trigger('divide');
    if (a.hunger && n) this.paid('hunger', n * a.hunger);
    if (f.shape && n) this.trigger(f.shape.id);
    for (const [index, v] of victims.entries()) {
      const old = this.ensure(v.id),
        slow = Math.max(old.slow, v.slow);
      const wound = old.wound,
        held = v.immobile || slow > 0;
      let bonus = Math.max(0, a.shapeDamage);
      const add = (amount: number) => {
        this.totals.clipped += Math.max(0, amount + bonus - 12);
        bonus = Math.min(12, bonus + amount);
      };
      if (wound) {
        opened = true;
        old.wound = false;
        this.totals.opened++;
        if (f.wound?.id === 'clot' && !clotted && this.cover(f.wound.a)) {
          clotted = true;
          this.trigger('clot');
        } else if (f.wound?.id === 'rend') {
          add(f.wound.a);
          this.trigger('rend');
        } else add(6);
      }
      if (held && f.strike?.id === 'pin') {
        const x = f.strike;
        const amount = v.immobile ? x.a : Math.min(x.a, Math.floor((slow + 1e-6) / x.b) * x.c);
        if (amount) {
          add(amount);
          this.trigger(x.id);
        }
      }
      if (!index) {
        const fire = f.sink,
          blood = f.strike;
        if (fire?.id === 'thrust' && this.available >= fire.a && bonus + fire.b <= 12) {
          bonus += fire.b;
          spent = true;
        }
        if (
          blood?.id === 'bloodprice' &&
          p >= 75 &&
          bonus + blood.a <= 12 &&
          p + (cost + blood.b) * r <= 100 + 1e-9
        ) {
          bonus += blood.a;
          cost += blood.b;
          sacrificed = true;
          this.trigger(blood.id);
        }
      }
      const damage = Math.max(1, base + Math.min(0, a.shapeDamage) + bonus),
        alive = damage < v.hp;
      const mark =
        !wound &&
        alive &&
        ((f.mark?.id === 'cut' && n >= 2) ||
          (f.mark?.id === 'nick' && hitRadius <= 96) ||
          (f.mark?.id === 'stagger' && held));
      if (mark) {
        old.wound = true;
        this.trigger(f.mark!.id);
        this.totals.marked++;
      }
      if (alive && a.slow) {
        old.slow = Math.max(old.slow, a.slow);
        old.left = 1500;
      }
      if (!alive) {
        this.forget(v.id);
        this.totals.kills++;
      }
      this.totals.damage += Math.min(damage, v.hp);
      this.totals.extra += bonus;
      blows.push({ id: v.id, damage, bonus, wound, mark, held });
    }
    const due = cost * r,
      paid = Math.min(Math.max(0, 100 - p), due);
    if (this.report.pace) {
      // Base, then hunger, then the all-or-nothing blood price. At the
      // ceiling a nominal penalty can cost less or even nothing.
      const extra = Math.max(0, paid - n * floor * pct(a.clean) * r);
      this.report.pace.hunger += Math.min(extra, n * a.hunger * r);
      if (sacrificed) this.report.pace.sacrifice += Math.max(0, extra - n * a.hunger * r);
    }
    if (spent) this.spend(f);
    else if (n > 0) {
      const id = f.source?.id;
      this.gain(
        f,
        (id === 'reap' && n >= 2) ||
          (id === 'echo' && a.clang > 0) ||
          (id === 'extract' && opened) ||
          (id === 'feed' && (sacrificed || a.hunger > 0) && due <= paid + 1e-9),
      );
    }
    this.totals.hits += n;
    this.totals.wear++;
    this.totals.contacts++;
    const line = n
      ? '命中 ' +
        n +
        ' 人 · ' +
        blows.map((b) => b.damage + (b.wound ? ' 撕开裂伤' : b.mark ? ' 留下裂伤' : b.held ? ' 行动受限' : '')).join(' / ') +
        ' · 污染 +' +
        round2(paid) +
        (due - paid > 1e-7 ? '（已达上限，未增加 ' + round2(due - paid) + '）' : '') +
        (sacrificed ? ' · 献祭' : '') +
        (spent ? ' · 余火 −1' : '') +
        (this.totals.kills > kills ? ' · 击倒 ' + (this.totals.kills - kills) : '')
      : '击中核心';
    if (n)
      this.flash(
        'strike',
        '命中 ×' +
          n +
          '　污染 +' +
          round2(paid) +
          (a.hunger ? ' · 饥渴' : '') +
          (sacrificed ? ' · 献祭' : '') +
          (spent ? ' · 余火 −1' : '') +
          (remaining === 0 ? ' · 已损毁' : ''),
      );
    else this.flash('strike', '击中核心　耐久 −1' + (remaining === 0 ? ' · 已损毁' : ''));
    this.note(line + (a.hunger && n ? ' · 饥渴另计 +' + a.hunger * n + ' 基础污染' : '') + ' · 耐久 −1', {
      source,
      itemId: a.id,
      targets: victims.map((v) => v.id),
      receipt,
      remaining,
      before: p,
      ward,
      fire,
      raw: base,
      paid,
      clipped: this.totals.clipped - clipped,
      sound: hitRadius,
      defeats: this.totals.kills - kills,
    });
    return { blows, cost, due, paid, sacrificed, spent, clotted };
  }
  hazard(raw: number, amount: number, hp: number, ground: boolean) {
    const h = (this.report.hazards ??= { groundLoss: 0, groundGuard: 0, otherLoss: 0, otherGuard: 0 });
    const lost = Math.min(hp, amount),
      blocked = Math.max(0, raw - amount);
    if (ground) {
      h.groundLoss += lost;
      h.groundGuard += blocked;
    } else {
      h.otherLoss += lost;
      h.otherGuard += blocked;
    }
    const line = (ground ? '危险地面' : '环境伤害') +
      (round2(blocked) > 0 ? ' · 挡下 ' + round2(blocked) : '') + ' · ' + injuryText(lost);
    this.note(line, { raw, before: hp });
    this.flash(ground ? 'ground' : 'hurt', line);
  }
  /** Giants have no target to mark or counter. Their blows are attacks in
   * the receipt, but only armor applies to them, as before. */
  titanStrike(raw: number, amount: number, hp: number) {
    const lost = Math.min(hp, amount), blocked = round2(Math.max(0, raw - amount));
    this.totals.guarded += blocked;
    this.totals.blocked += blocked;
    this.totals.lostHp += lost;
    const line = '巨兽袭击 ' + raw + (blocked ? ' · 挡下 ' + blocked : '') + ' · ' + injuryText(lost);
    this.note(line, { raw, before: hp });
    this.flash('hurt', line);
  }
  hurt(f: ActiveEffects, id: string, raw: number, afterArmor: number, hp: number) {
    const shield = Math.min(this.state.shield, afterArmor);
    this.totals.unusedShield += Math.max(0, this.state.shield - shield);
    this.state.shield = this.state.protectionMs = 0;
    let loss = round2(afterArmor - shield);
    const blocked = round2(raw - loss),
      spent = f.sink?.id === 'cover' && loss > 0 && this.available >= f.sink.a;
    this.totals.guarded += Math.max(0, raw - afterArmor);
    this.totals.protected += shield;
    this.totals.blocked += blocked;
    if (spent) {
      const n = Math.min(f.sink!.b, loss);
      this.totals.fireBlocked += n;
      this.totals.protected += n;
      loss = round2(Math.max(0, loss - f.sink!.b));
      this.spend(f);
    }
    if (hp > loss && blocked >= 6) {
      if (f.mark?.id === 'retort' && !this.target(id)?.wound) {
        const t = this.ensure(id);
        t.wound = t.engaged = true;
        this.trigger('retort');
        this.totals.marked++;
      }
      if (!spent) this.gain(f, f.source?.id === 'brace');
    }
    const lost = Math.min(hp, loss), absorbed = round2(raw - loss);
    this.totals.lostHp += lost;
    this.flash(
      shield || spent ? 'ward' : 'hurt',
      (shield ? '代伤 ' + round2(shield) + '　' : '') +
        (spent ? '护身　' : '') +
        (absorbed > 0 ? '共挡下 ' + absorbed + '　' : '') +
        injuryText(lost),
    );
    this.note(
      '敌人攻击 ' +
        raw +
        (absorbed > 0 ? ' · 挡下 ' + absorbed : '') +
        (shield ? '（代伤 ' + round2(shield) + '）' : '') +
        (spent ? ' · 护身' : '') +
        ' · ' + injuryText(lost),
      { targets: [id], raw, before: hp },
    );
    return loss;
  }
  lock(node: string, z: GearTotal, weight: number, capacity: number, silenced: boolean) {
    if (this.state.search || this.busy) throw Error('翻找或破封正在进行');
    const lock = {
      node,
      condition: { ...z.condition, weight, capacity, fire: this.available },
      silenced,
      ...searchPlan(z, weight, capacity, silenced, this.available),
    };
    this.state.search = lock;
    if (lock.mutter) this.paid('mutter', lock.mutter);
    if (z.penalties.stiff) this.paid('stiff', z.penalties.stiff);
    return lock;
  }
  finishSearch(f: ActiveEffects, success: boolean) {
    const lock = this.state.search;
    if (!lock) return;
    delete this.state.search;
    if (!success) {
      this.totals.cancelled++;
      this.note('翻找中断' + (lock.reserved ? ' · 未消耗余火' : ''), { sound: lock.sound });
      return;
    }
    this.totals.searches++;
    this.totals.savedMs += Math.max(0, 1200 - lock.duration);
    const source = f.source?.id;
    if (lock.reserved) this.spend(f);
    else
      this.gain(
        f,
        (source === 'harvest' && lock.sound <= 64) ||
          (source === 'supply' && lock.full) ||
          (source === 'echo' && lock.mutter > 0),
      );
    if (lock.reserved || this.state.fire > lock.condition.fire)
      this.flash('fire', lock.reserved ? '快取 · 消耗 1 余火' : (f.source?.name ?? '翻找') + ' · 余火 +1');
    this.note(
      '翻找用时 ' +
        seconds(lock.duration) +
        (lock.sound ? ' · 声音传出 ' + soundRange(lock.sound) : ' · 无声') +
        (lock.mutter ? '（含低语增加的 ' + soundRange(lock.mutter) + '）' : '') +
        (lock.reserved ? ' · 快取' : source === 'harvest' && lock.sound > 64 ? ' · 声音太响，未能拾火' : ''),
      { sound: lock.sound },
    );
  }
  /** amount is the frozen whole-shell dose. restored is the actual HP/P delta. */
  use(
    f: ActiveEffects,
    charges: readonly Cost[],
    paidInFull: boolean,
    kind?: BreachKind,
    amount = 0,
    restored = 0,
    info: Omit<ActionReadout, 'serial' | 'line' | 'at'> = {},
  ) {
    this.totals.tools++;
    for (const id of charges) this.paid(id, debts[id]!.value);
    let excess = 0,
      extra = 0;
    if (kind) {
      this.state.serial++;
      this.totals.openedTools++;
      this.report.use[kind] = (this.report.use[kind] ?? 0) + 1;
      if (kind === 'heal') this.totals.healed += restored;
      if (kind === 'purge') this.totals.purged += restored;
      if (kind === 'rush') this.totals.rushed++;
      if (kind === 'shield') this.cover(amount);
      if (kind === 'free') this.state.freeMs = amount * 1000;
      if (kind === 'trace') {
        this.state.traceMs = 8000;
        this.state.trace = this.state.trail.filter((p) => p.at >= this.state.clock - amount * 1000);
      }
      if (kind === 'heal' || kind === 'purge') {
        excess = Math.max(0, amount - restored);
        if (f.salve && this.cover(Math.min(f.salve.a, Math.floor(excess + 1e-9)))) {
          this.trigger('overflow');
          extra = this.state.shield;
          this.totals.converted += extra;
        }
        this.totals.oversupply += excess - extra;
      }
    }
    const qualifies =
      (f.source?.id === 'echo' && charges.some((k) => k === 'burst' || k === 'pulse')) ||
      (f.source?.id === 'feed' && paidInFull && charges.some((k) => k === 'sting' || k === 'blood'));
    this.gain(f, qualifies, !!kind);
    const amountText = kind === 'heal' || kind === 'purge' ? round2(restored) : amount;
    const effect = kind ? breachOf(kind).name + ' · ' + breachEffect(kind, amountText) : '使用原能力';
    const lost = round2(excess - extra);
    if (info.paid !== undefined || extra || lost > 0)
      this.flash(
        'tool',
        [
          info.paid !== undefined && charges.map((k) => debts[k]!.name).join('、') + ' · 污染 +' + round2(info.paid),
          extra && '包扎 · 代伤 +' + extra,
          lost > 0 && '多余 ' + lost + ' 点未生效',
        ]
          .filter(Boolean)
          .join('　'),
      );
    this.note(
      (info.before !== undefined
        ? (kind ? '用完剩余 ' + info.before + ' 次' : '剩余次数 ' + info.before + ' → ' + (info.before - 1)) + ' · '
        : '') +
        effect +
        (extra ? ' · 包扎 · 代伤 +' + extra : '') +
        (lost > 0 ? ' · 多余 ' + lost + ' 点未生效' : '') +
        ' · ' +
        charges.map((k) => debts[k]!.name).join('、') +
        (info.paid !== undefined ? ' · 污染 +' + round2(info.paid) : '') +
        (info.sound ? ' · 声音传出 ' + soundRange(info.sound) : ''),
      info,
    );
  }
}
