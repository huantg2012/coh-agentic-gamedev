import type { Notices } from './signals';
import type { Vector2 } from '@/types/game-types';
import type { BreachKind } from '@/types/inventory-types';
import { FieldEffects, finalSound, round2, searchPlan, type Victim } from './events';
import type { FieldArsenal } from './field';
import type { AttackPlan } from './projection';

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
  targets: { id: string; low: number; high: number; hp: number; lethal: boolean }[];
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
}

/** Read only the visible projection. Each probe owns a temporary effect ledger,
 * so it cannot consume the actual random roll, marks, fire, protection or wear. */
function predict(f: FieldArsenal, { plan: a, victims }: TargetReading): AimHint | undefined {
  if (!victims.length) return;
  const sound = finalSound(a.hit, a.clang, f.live.silenced());
  const probe = (base: number) => {
    const mock = new FieldEffects();
    mock.state.fire = f.state.fire;
    mock.state.shield = f.state.shield;
    mock.state.search = f.state.search;
    mock.state.enemies = f.state.enemies.map((e) => ({ ...e }));
    return mock.hit(a, base, victims, f.live.p(), f.ward, sound);
  };
  const low = probe(a.low),
    high = probe(a.high);
  const targets = low.blows.map((v, i) => ({
    id: v.id,
    low: v.damage,
    high: high.blows[i]!.damage,
    hp: victims[i]!.hp,
    lethal: v.damage >= victims[i]!.hp,
  }));
  const saturated = f.live.p() + low.due >= 100 - 1e-8;
  const offer =
    a.effects.strike?.id === 'bloodprice' && f.live.p() >= 75 ? (low.sacrificed ? ' · 献祭' : ' · 未献祭') : '';
  const extra = low.spent ? ' · 耗火' : offer;
  return {
    targets,
    warn: saturated,
    detail: `预计命中 ×${targets.length}　污染 +${round2(low.paid)}${saturated ? ' 满污' : ''}　命中声 ${sound}${extra}`,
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
  if (preview && hunger) preview.detail += ' · 饥渴';
  const costs = [mutter && '低语', stiff && '僵指'].filter(Boolean);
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
        ? `${round2(lock.duration / 1000)} 秒　声半径 ${lock.sound}${lock.reserved ? '　预留 1 余火' : ''}${costs.length ? '　' + costs.join(' · ') : ''}`
        : undefined,
  };
}
export type LineTest = (p: Readonly<Vector2>) => boolean;
