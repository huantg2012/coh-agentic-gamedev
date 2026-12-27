/** Re-evaluate the published examples using the game's actual candidate pools and rules.
 * Expected results are independent fixtures. Changing a rule should make a difference visible. */
import assert from 'node:assert/strict';
import { caseRun, encounters, example, experiments, outfits } from '../../src/systems/arsenal/cases';
import { catalog, mechanics, mechanismPool, statPool } from '../../src/systems/arsenal/catalog';
import { validReport } from '../../src/systems/arsenal/events';

const expected = [
  [0, 0, 0, 2],
  [0, 0, 0, 1],
  [0, 0, 0, 1],
  [65.14, 70.6, 65.14, 78.6],
  [13, 13, 13, 19],
  [800, 800, 800, 740.74],
  [58.39, 56.56, 58.39, 62.9],
  [44, 44, 44, 50],
  [0, 0, 0, 1],
  [1200, 1200, 1200, 900],
  [20, 12, 14, 8],
  [55.9, 55.9, 55.9, 63.9],
  [0, 0, 0, 3],
  [65.94, 68.07, 65.94, 72.16],
  [79, 79, 79, 87],
  [0, 0, 0, 1],
  [29, 35, 39, 35],
];
const cleared = [
  [212, 216, 216, 0, 216],
  [212, 216, 184, 216, 216],
  [212, 184, 216, 0, 184],
];
const alternatives = [
  [1976, 463, 39, 7, 9],
  [1792, 450, 48, 21, 5],
  [1292, 310, 25, 4, 9],
  [229, 68, 16, 3, 7],
];
export function checkExamples() {
  assert.equal(experiments.length, 17);
  const touched = new Set<string>();
  for (const [index, b] of experiments.entries()) {
    for (const kind of ['regular', 'adverse'] as const) {
      const score = Array.from({ length: kind === 'regular' ? 6 : 4 }, (_, j) => {
        const { specs, scenario } = example(b, j);
        const r = caseRun(specs, kind === 'regular' ? scenario : { ...scenario, ...b.bad });
        assert.ok(validReport(r.report), b.id);
        assert.ok(r.startWeight <= r.capacity && r.p <= 100 && r.p >= 0);
        for (const id of Object.keys(r.report.mechanisms)) touched.add(id);
        return r.metrics[b.goal]!;
      });
      if (kind === 'regular')
        assert.deepEqual(
          score.slice(0, 4).map((x) => Number(x.toFixed(2))),
          expected[index],
          b.id,
        );
      const delta = score[3]! - score[2]! - score[1]! + score[0]!;
      assert.equal(Math.abs(delta) > 0.00001, kind === 'regular', b.id + ' / ' + kind);
    }
  }
  assert.equal(outfits.length, 5);
  assert.equal(encounters.length, 3);
  for (const [i, scene] of encounters.entries()) {
    for (const [j, kit] of outfits.entries()) {
      let pass = 0;
      for (let n = 0; n < 216; n++) {
        const rolls = [1, 6, 36].map((d) => ((Math.floor(n / d) % 6) + 0.5) / 6);
        const r = caseRun(kit.settings, scene.settings, rolls);
        if (r.totals.kills >= scene.settings.points.length - 1) pass++;
        assert.ok(validReport(r.report));
      }
      assert.equal(pass, cleared[i]![j], scene.name + ' / ' + kit.name);
    }
  }
  console.log('17 组构筑各 6 种穿法与不利对照通过，5 套同装 × 3 场景 × 216 种伤害组合通过');
}

type Route = { pass: boolean; metrics: number[] };
type Row = { heat: boolean; routes: Route[] };
function better(a: number[], b: number[]) {
  let up = false;
  for (let i = 0; i < a.length; i++) {
    const delta = a[i]! - b[i]!;
    if (delta < -0.00001) return false;
    if (delta > 0.00001) up = true;
  }
  return up;
}
function frontier(rows: Row[], index: number) {
  const valid = rows.flatMap((row) => {
    const scope = index === encounters.length ? row.routes : [row.routes[index]!];
    return scope.every((r) => r.pass) ? [{ heat: row.heat, metrics: scope.flatMap((r) => r.metrics) }] : [];
  });
  const free = (arr: typeof valid) => arr.filter((r) => !r.heat).length;
  const top = valid.filter((a) => !valid.some((b) => better(b.metrics, a.metrics)));
  const unique = new Set(top.map((row) => row.metrics.map((v) => v.toFixed(4)).join('/')));
  return [valid.length, free(valid), top.length, free(top), unique.size];
}
export function checkAlternatives() {
  const template = outfits[0]!.settings,
    rows: Row[] = [];
  const options = template.slice(0, 4).map((spec) => {
    const b = catalog[spec.split(' ')[0]!]!;
    return [
      spec,
      ...statPool(b, 'P')
        .filter((v) => v.stat === 'slow')
        .map((w) => b.id + ' ' + w.id),
      ...mechanismPool(b).map((m) => b.id + ' ' + m.id),
    ];
  });
  function visit(parts: string[], groups: string[]) {
    if (parts.length < 4) {
      for (const next of options[parts.length]!) {
        const effect = mechanics[next.split(' ')[1]!];
        if (effect && (groups.length >= 3 || groups.includes(effect.group))) continue;
        visit([...parts, next], effect ? [...groups, effect.group] : groups);
      }
      return;
    }
    rows.push({
      heat: groups.includes('source') || groups.includes('sink'),
      routes: encounters.map((scene) => {
        const r = caseRun([...parts, ...template.slice(4)], scene.settings);
        return {
          pass: r.totals.kills >= scene.settings.points.length - 1,
          metrics: [-r.p, -r.clock, r.metrics.hp!, r.metrics.speed!],
        };
      }),
    });
  }
  visit([], []);
  assert.equal(rows.length, 7292);
  const result = alternatives.map((_, i) => frontier(rows, i));
  assert.deepEqual(result, alternatives);
  console.log('7,292 种组合全部复算。三场均过关 229 种，其中 16 种没有被另一套全面压过。');
}
