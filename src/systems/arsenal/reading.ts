import type { Notices } from './signals';
import type { Vector2 } from '@/types/game-types';
import type { BreachKind } from '@/types/inventory-types';
import { FieldEffects, finalSound, round2, searchPlan, type Victim } from './events';
import type { FieldArsenal } from './field';
import type { AttackPlan } from './projection';
import { noiseRisk, seconds } from './wording';

export interface UseGesture {
  kind: BreachKind;
  model: string;
  slot: number;
  progress: number; // Last completed fraction of valid simulation time.
  elapsed: number;
  duration: number;
  outcome: 'holding' | 'cancelled' | 'opened';
  release: number; // 0..1 after completion, never schedules an effect
  detail: string;
}
export interface AimHint {
  targets: { id: string; low: number; high: number; hp: number; lethal: boolean; alertRadius: number }[];
  intercept?: { position: Vector2; enemy: string; alertRadius: number };
  detail: string;
  warn: boolean;
}
export interface InstrumentFrame {
  notices?: Notices;
  coverage?: Pick<AttackPlan, 'width' | 'mode' | 'targets' | 'reach'>;
  use?: UseGesture;
  trace: { x: number; y: number; split?: true; at: number }[];
  traceMs: number;
  fire?: number;
  reserved: boolean;
  search?: string;
  aim?: AimHint;
}
export interface TargetReading {
  victims: Victim[];
  plan: AttackPlan;
  firstContact?: string;
  intercept?: { position: Vector2; enemy: string };
}

/** Read only the visible projection. Each probe owns a temporary effect ledger,
 * so it cannot consume the actual random roll, marks, fire, protection or wear. */
function predict(f: FieldArsenal, { plan: a, victims, firstContact, intercept }: TargetReading): AimHint | undefined {
  if (!victims.length && !intercept) return;
  const sound = finalSound(a.hit, a.clang, f.live.silenced());
  const core = intercept && { ...intercept, alertRadius: firstContact?.startsWith('core:') ? sound : 0 };
  if (!victims.length)
    return {
      targets: [], intercept: core, warn: true,
      detail: `只能击中核心　耐久 −1　${noiseRisk(sound)}`,
    };
  const kill = finalSound(a.kill, a.clang, f.live.silenced());
  const probe = (base: number) => {
    const mock = new FieldEffects();
    mock.state.fire = f.state.fire;
    mock.state.shield = f.state.shield;
    mock.state.search = f.state.search;
    mock.state.enemies = f.state.enemies.map((e) => ({ ...e }));
    return mock.hit(a, base, victims, f.live.p(), f.ward, sound, undefined, undefined, undefined, f.pollutionFactor);
  };
  const low = probe(a.low),
    high = probe(a.high);
  const targets = low.blows.map((v, i) => ({
    id: v.id,
    low: v.damage,
    high: high.blows[i]!.damage,
    hp: victims[i]!.hp,
    lethal: v.damage >= victims[i]!.hp,
    // A strike makes a single contact noise, plus one per possible kill.
    alertRadius: Math.max(firstContact === 'body:' + v.id ? sound : 0, high.blows[i]!.damage >= victims[i]!.hp ? kill : 0),
  }));
  const saturated = f.live.p() + low.due >= 100 - 1e-8;
  const offer =
    a.effects.strike?.id === 'bloodprice' && f.live.p() >= 75 ? (low.sacrificed ? ' · 献祭' : ' · 未献祭') : '';
  const extra = low.spent ? ' · 余火 −1' : offer;
  return {
    targets,
    intercept: core,
    warn: saturated,
    detail: `预计命中 ${targets.length} 个敌人　污染 +${round2(low.paid)}${saturated ? '（已达上限）' : ''}${extra}　${noiseRisk(sound)}`,
  };
}
export function instruments(f: FieldArsenal, nearPile: boolean, aim?: TargetReading): InstrumentFrame {
  const s = f.state,
    kit = f.store.getAssembly(),
    fx = kit.effects;
  const { hunger, stiff, mutter } = kit.penalties;
  const lock =
    s.search ??
    (nearPile
      ? searchPlan(f.total(), f.store.getCarryWeight(), f.store.getCapacity(), f.live.silenced(), f.available)
      : null);
  // A nearby pile merely offers E. Only an actual interaction suppresses
  // the weapon forecast, otherwise a patrol can hide it by approaching loot.
  const ready = aim && !s.search && !s.cast;
  const preview = ready ? predict(f, aim) : undefined;
  const pursuit = f.live.chasing() ? '有敌人在追你　' : '';
  if (preview?.targets.length && hunger) preview.detail += ' · 饥渴';
  const costs = [mutter && '低语使声音传得更远', stiff && '僵指使翻找变慢'].filter(Boolean);
  return {
    use: f.gesture(),
    trace: s.trace,
    traceMs: s.traceMs,
    notices: f.signals.read(s.clock),
    coverage: ready ? aim.plan : undefined,
    fire: fx.source || fx.sink ? s.fire : undefined,
    reserved: !!s.search?.reserved,
    aim: preview,
    search:
      lock && !s.cast
        ? `${pursuit}翻找需 ${seconds(lock.duration)}　${noiseRisk(lock.sound)}${lock.reserved ? '　成功后消耗 1 余火' : ''}${costs.length ? '　' + costs.join(' · ') : ''}`
        : undefined,
  };
}
export type LineTest = (p: Readonly<Vector2>) => boolean;
