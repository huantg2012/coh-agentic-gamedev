import assert from 'node:assert/strict';
import '../qa/check-assimilation-ai';
import './primary';
import { eventBus } from '@/core/event-bus';
import { GameEvent } from '@/types/events';
import { ChaosSystem } from '@/systems/chaos-system';
import { FieldEffects, validFieldState, validReport } from '@/systems/arsenal/events';
import type { FieldArsenal } from '@/systems/arsenal/field';
import { caseRun } from '@/systems/arsenal/cases';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { POLLUTION_GRADES, pollutionExposureBetween } from '@/generation/world-study/pollution-grade';
import { createHunt, validHunt } from '@/generation/world-study/field-pressure';
import { recap } from '@/ui/dom/gear-receipt';

const eq = (a: number, b: number) => assert(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const tick = (system: ChaosSystem, field: FieldEffects, dt: number) => {
  field.tick(dt, { x: 0, y: 0 });
  system.update(dt);
};
const visible = { id: 'test', hp: 75, slow: 0, immobile: false };
for (const grade of POLLUTION_GRADES) {
  const world = 'crystal-fibre',
    h = createHunt(world, grade),
    p = h.patrol;
  assert(h.version === 2 && validHunt(h, world, grade, p.patrols));
  assert(!validHunt({ ...h, version: 1 } as never, world, grade, p.patrols));
  for (const field of [
    { pairs: 31 },
    { cachePercent: 0 },
    { roadGroups: 1 },
    { returnPercent: 90 },
    { laneOffset: 0 },
    { chasePercent: 280 },
  ])
    assert(!validHunt({ ...h, encounters: { ...h.encounters, ...field } }, world, grade, p.patrols));
  for (const field of [{ chaseSight: 0 }, { searchMs: 0 }, { callLimit: 6 }])
    assert(!validHunt({ ...h, patrol: { ...h.patrol, ...field } }, world, grade, p.patrols));
  const def = createR100ProductionRecipe(world, 2, grade).gradeDefinition;
  const fixture = (opening = 0, leak = 0) => {
    let assimilation = 0;
    const f = Object.assign(new FieldEffects(), {
      store: { getAssembly: () => ({ penalties: { leak } }) },
      total: () => ({ values: { hide: 0, seal: 0 } }),
    });
    const c = new ChaosSystem({
      arsenal: f as unknown as FieldArsenal,
      pollutionGrade: grade,
      pollutionDefinition: def,
      startingValue: opening,
      chasePercent: h.encounters.chasePercent,
      assimilationMode: 'persistent-v1',
      getAssimilation: () => assimilation,
      setAssimilation: (a) => {
        assimilation = a;
      },
      isEnemyTargetingLure: (id) => id === 'ghost',
    });
    const step = (dt = 100) => tick(c, f, dt);
    return { c, f, step };
  };
  const { c, f, step } = fixture(0, 10);
  const base = def.chaosStartRate,
    natural = base * 1.1;
  eq(c.getRate(), natural);
  step();
  eq(f.report.pace!.leak, 0.01 * base);
  eventBus.emit(GameEvent.ENEMY_ALERT, { enemyId: 'ghost', alertLevel: 'chase' });
  eq(c.getRate(), natural);
  eq(f.report.pollution.detection ?? 0, 0);
  eventBus.emit(GameEvent.ENEMY_ALERT, { enemyId: 'a', alertLevel: 'alert' });
  eq(f.report.pollution.detection!, 3);
  eventBus.emit(GameEvent.ENEMY_ALERT, { enemyId: 'a', alertLevel: 'chase' });
  c.syncPursuit(['a', 'b']);
  step();
  eq(f.report.pollution.detection!, 3);
  eq(c.getRate(), (natural * h.encounters.chasePercent) / 100);
  c.setPaused(true);
  c.update(100);
  c.setPaused(false);
  eq(f.report.pace!.pursuitMs, 100);
  const saved = JSON.parse(JSON.stringify(c.exportRuntimeState())),
    savedField = JSON.parse(JSON.stringify(f.capture()));
  c.syncPursuit([]);
  eq(c.getRate(), natural);
  c.restoreRuntimeState(saved);
  f.restore(savedField);
  assert(c.isChased());
  eq(c.getRate(), (natural * h.encounters.chasePercent) / 100);
  c.syncPursuit([]);
  step();
  eq(f.report.pace!.pursuitMs, 100);
  c.addChaos('ground', 100);
  eq(f.report.pace!.firstFullMs!, 300);
  step();
  eq(f.totals.saturatedMs, 100);
  c.addChaos('purge', -16);
  step();
  eq(f.totals.saturatedMs, 100);
  c.addChaos('use', 20);
  step();
  eq(f.report.pace!.firstFullMs!, 300);
  eq(f.totals.saturatedMs, 200);
  assert(f.totals.assimilation > 0 && f.totals.truncated > 0);
  assert(validFieldState(f.capture()) && validFieldState(savedField));
  assert(recap(f.report, '').includes('污染首次达到上限'));
  assert(!validReport({ ...f.report, pace: { ...f.report.pace!, hunger: 5000 } }));
  assert(!validReport({ ...f.report, pace: { ...f.report.pace!, firstFullMs: undefined } }));
  assert(
    !validFieldState({
      ...f.capture(),
      report: { ...f.report, pace: { ...f.report.pace!, firstFullMs: f.state.clock - 1 } },
    }),
  );
  assert(validFieldState({ ...f.capture(), report: { ...f.report, pace: undefined } }), 'v8 pre-watch report');
  assert(
    !validFieldState({ ...f.capture(), report: { ...f.report, pace: { ...f.report.pace!, pursuitMs: 5000 } } }),
  );
  c.destroy();
  const edge = fixture(100 - base * 0.031);
  edge.step();
  eq(edge.f.report.pace!.firstFullMs!, 31);
  eq(edge.f.totals.saturatedMs, 69);
  edge.c.destroy();
  const full = fixture(100);
  full.step();
  eq(full.f.report.pace!.firstFullMs!, 0);
  eq(full.f.totals.saturatedMs, 100);
  full.c.destroy();
  const long = fixture(15);
  while (long.c.getValue() < 100 && long.f.state.clock < 420000) long.step(87);
  const first = long.f.report.pace!.firstFullMs!;
  eq(pollutionExposureBetween(def, 0, first / 1000), 85);
  long.c.destroy();
  for (const [spec, at] of [
    ['dagger', 94],
    ['dagger', 99],
    ['speargun bloodprice', 75],
    ['speargun bloodprice', 94],
  ] as const) {
    const plan = caseRun([spec], { steps: ['attack'] }).initialAttack;
    const a = fixture(at);
    const strike = a.f.hit(plan, plan.low, [visible], at, 0, plan.hit);
    a.c.addChaos('gear-hit', strike.due);
    eq(a.f.report.pace!.hunger, spec === 'dagger' && at === 94 ? 1 : 0);
    eq(a.f.report.pace!.sacrifice, spec.startsWith('speargun') && at === 75 ? 4 : 0);
    assert(validFieldState(a.f.capture()));
    a.c.destroy();
  }
  console.log(grade, '追击、逐笔实付、饱和、析污和恢复通过');
}
const old = new ChaosSystem();
eventBus.emit(GameEvent.ENEMY_ALERT, { enemyId: 'a', alertLevel: 'chase' });
old.syncPursuit([]);
assert(old.isChased());
old.destroy();
