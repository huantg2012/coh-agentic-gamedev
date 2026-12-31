/** Rebuild and verify the joint survey and expedition record used by
 * the report and the portable plate reader. No timers or local storage. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exitSamples } from '../../src/dev/map-workshop/archive.ts';
import { exitPlans } from './egress.mjs';
import { key, readPlateRows, recordedRequest, verifyExitTrip } from './exit-record.mjs';
import { checkPairedEntry, frozenWeather } from './environment-record.mjs';
import { tripKey, survived, offered, metGoal, sameDecision } from './metrics.mjs';
import { timeAfterObservation } from './first-chases.mjs';

export const labels = {
  fixed: '固定组',
  independent: '首组复测',
  replication: '第二组留样',
  egress: '第三组留样',
  extra: '补充图',
  holdout: '上版保留图',
};
export const stages = ['fixed', 'independent', 'replication', 'egress', 'extra', 'holdout'];
export const routes = ['attack', 'avoid', 'return'];
export const relicId = 'r100-contaminant-contested-1';
export const recovered = (r) => r.collected.includes(r.goal) && r.collected.includes(relicId);
export const carried = (r) => survived(r) && recovered(r);
export const fulfilled = (r) => carried(r) && offered(r);
export const ready = (r, threshold = 750) => {
  const left = timeAfterObservation(r);
  const choices = r.choices.filter((c) => left(c) >= threshold);
  return offered({ ...r, choices });
};
export function goods(r) {
  return {
    safe: r.collected.includes('r100-kindling-safe-1'),
    cache: r.collected.includes(r.goal),
    relic: r.collected.includes(relicId),
    fuel: metGoal(r) && survived(r),
    carried: carried(r),
    fulfilled: fulfilled(r),
    ready: ready(r),
  };
}

const qa = new URL('../../docs/qa/', import.meta.url);
const lines = (file) => readFileSync(new URL(file, qa), 'utf8').trim().split(/\r?\n/);
function indexRuns(file) {
  const rows = lines('artifacts/rift-environment/' + file + '.jsonl')
    .map(JSON.parse)
    .filter((r) => r.grade === 'severe');
  const index = new Map(rows.map((r) => [tripKey(r), r]));
  assert.equal(rows.length, 90, file);
  assert.equal(index.size, rows.length, file);
  return index;
}
function previous(group) {
  if (group === 'egress') return;
  const suffix = group === 'fixed' ? '' : '-' + group;
  const [header, ...rows] = lines('rift-space-r16' + suffix + '.csv');
  const names = header.split(',');
  const old = rows
    .map((r) => {
      const values = r.split(',');
      return Object.fromEntries(names.map((k, i) => [k, values[i]]));
    })
    .filter((r) => r.grade === 'severe');
  const maps = new Map(old.map((r) => [key(r), r]));
  assert.equal(maps.size, old.length, group);
  return maps;
}
export function plateGroup(group, play = true) {
  assert(exitSamples.includes(group));
  const maps = readPlateRows(new URL('rift-space-r16-exit-' + group + '.csv', qa));
  const prior = previous(group);
  const staticOnly = group === 'extra' || group === 'holdout';
  assert.equal(maps.size, staticOnly ? 9 : 30);
  if (prior) assert.deepEqual([...prior.keys()].sort(), [...maps.keys()].sort());
  const plans = staticOnly ? [] : exitPlans(group);
  if (!staticOnly) assert.deepEqual([...new Set(plans.map(key))].sort(), [...maps.keys()].sort());
  const hasRun = play && !staticOnly;
  const actual = hasRun && indexRuns('r16-exit-' + group);
  const before = hasRun && prior && indexRuns('r16-' + (group === 'fixed' ? 'runs' : group));
  return [...maps].map(([id, map]) => {
    const second = prior?.get(id);
    if (second) {
      assert.equal(second.identity, map.rule2_identity, id);
      assert.equal(+second.watch_rule, 2, id);
      assert.deepEqual(frozenWeather(second), map.weather, id);
      for (const k of [
        'effective_seed',
        'geometry_seed',
        'spawn_x',
        'spawn_y',
        'rooms',
        'cache',
        'decks',
        'archetype',
        'attempt',
      ])
        assert.equal(second[k], map[k], id + ' ' + k);
      assert.equal(second.fog_seen, map.rule2_fog_seen, id);
      assert.equal(second.fog_gap_ms, map.rule2_fog_gap_ms, id);
    }
    const changed = +map.changed_members > 0;
    assert.equal(changed, map.changed_groups !== '-', id);
    if (!changed) {
      assert.equal(map.changed_searches, '0', id);
      for (const k of ['reference_seen', 'reference_gap_ms', 'fog_seen', 'fog_gap_ms'])
        assert.equal(map[k], map['rule2_' + k], id);
    }
    const row = { group, id, map, changed };
    if (!hasRun) return row;
    const request = recordedRequest(map);
    const check = (route) => {
      const plan = plans.find((p) => key(p) === id && p.route === route);
      const name = id + '-' + route;
      const trip = actual.get(name);
      assert(plan && trip, name);
      verifyExitTrip(trip, plan, map, request);
      const priorTrip = before?.get(name);
      if (priorTrip) {
        assert.equal(priorTrip.hash, map.rule2_identity, name);
        assert.equal(priorTrip.actual, trip.actual, name);
        assert.deepEqual(priorTrip.kit, trip.kit, name);
        checkPairedEntry(trip, priorTrip, name);
      }
      return { trip, prior: priorTrip };
    };
    const runs = routes.map(check);
    for (const { trip } of runs.slice(1)) checkPairedEntry(trip, runs[0].trip, id);
    return { ...row, runs, paired: sameDecision(runs[0].trip, runs[2].trip) };
  });
}
export function exitLedger(play = true) {
  const rows = stages.flatMap((group) => plateGroup(group, play));
  for (const select of [(r) => r.id, (r) => r.map.identity, (r) => r.map.rule2_identity])
    assert.equal(new Set(rows.map(select)).size, 138);
  assert.equal(rows.filter((r) => r.runs).length, play ? 120 : 0);
  return rows;
}
