import assert from 'node:assert/strict';
import { bases, catalog, statPool, mechanismPool, legalRoll, affixes, gearOf } from '../../src/systems/arsenal/catalog';
import { records, get } from '../../src/arsenal/graph';
import { relations } from '../../src/arsenal/relations';
import { choose, grade, empty, project, clash, toggleTier, linkOf, fromGear } from '../../src/arsenal/fitting';
import { examples, compare } from '../../src/arsenal/pairings';
import type { GearRank } from '../../src/types/inventory-types';

export function checkStudy() {
  let pairs = 0,
    collisions = 0,
    exchange = 0,
    blocked = 0,
    samples = 0,
    receipts = 0;
  for (const n of records) {
    if (n.kind === 'base') continue;
    const groups = relations(n);
    assert.ok(groups.size > 0);
    for (const [label, entries] of groups) {
      assert.ok(entries.length);
      assert.ok(entries.every((e) => e.label === label && get(e.key)));
    }
    const actual = [...groups.values()].flat().map((e) => e.key);
    const want = [...n.children, ...n.links.map((e) => e.key)];
    assert.deepEqual(actual.sort(), (want.length ? want : [n.parent]).sort(), n.name);
  }
  for (const b of bases) {
    const n = get('base:' + b.id);
    const options = examples(b);
    const pre = statPool(b, 'P'),
      post = statPool(b, 'S'),
      mech = mechanismPool(b);
    const keys = [...pre, ...post, ...mech].map((w) => linkOf(w.id)).sort();
    // Keep testing the saved rolls and comparison maths for retired
    // items, while requiring their graph entries to be absent.
    const retired = b.id === 'flail' || b.id === 'baton';
    assert.equal(!n, retired, b.id);
    if (!retired) assert.deepEqual(
      n.links
        .filter((x) => ['affix', 'mechanism'].includes(get(x.key).kind))
        .map((x) => x.key)
        .sort(),
      keys,
    );
    if (!retired) assert.deepEqual(
      n.links
        .filter((x) => x.label === '关联构筑')
        .map((x) => get(x.key).id)
        .sort(),
      options
        .filter((x) => x.exact)
        .map((x) => x.id)
        .sort(),
    );
    assert.ok(options.length);
    const plain = project(b, empty());
    const first = compare(options[0]!, plain.g);
    assert.ok(first.after);
    for (const x of options) {
      const { after, before, message } = compare(x, plain.g);
      if (!after) {
        assert.match(message!, /负重/);
        blocked++;
      } else {
        assert.equal(after.items.length, before.items.length);
        for (const [j, item] of after.items.entries()) {
          if (j === x.index) assert.equal(gearOf(item)!.definitionId, b.id);
          else assert.deepEqual(item, before.items[j]);
        }
      }
      exchange++;
      if (x.sample) {
        const trial = project(b, fromGear(x.sample));
        const sample = compare(x, trial.g);
        assert.deepEqual(trial.g.roll, x.sample.roll);
        if (x.exact) {
          assert.ok(sample.after);
          assert.deepEqual(sample.before.metrics, sample.after.metrics);
          assert.deepEqual(sample.before.timeline, sample.after.timeline);
          samples++;
        }
      }
    }
    for (const w of [...pre, ...post, ...mech]) {
      const s = empty();
      choose(b, s, w.id);
      assert.equal(s.rank, 1);
      assert.equal(!!s.pre !== !!s.post, true);
      const primary = project(b, s);
      assert.ok(legalRoll(b, primary.g.roll!));
      assert.deepEqual(primary.z.fixed, plain.z.fixed);
      assert.deepEqual(primary.stats.penalties, plain.stats.penalties);
      if (primary.gate) {
        assert.equal(primary.stats.inactive.length, 1);
        s.active = true;
        assert.equal(project(b, s).stats.inactive.length, 0);
      }
      choose(b, s, w.id);
      assert.equal(s.rank, 0);
      assert.deepEqual(project(b, s).g.roll, plain.g.roll);
      choose(b, s, w.id);
      for (const q of [2, 3, 1, 0] as GearRank[]) {
        grade(b, s, q);
        assert.equal(s.rank, q);
        const final = project(b, s);
        assert.ok(legalRoll(b, final.g.roll!));
        if (q === 1) assert.equal(s.pre || s.post, w.id);
        if (q > 1) {
          toggleTier(b, s, 'pre');
          if (affixes[s.post]) toggleTier(b, s, 'post');
          const toggled = project(b, s).g.roll!;
          assert.ok(legalRoll(b, toggled));
          assert.equal(toggled.prefix!.tier, q === 3 && !('type' in b) ? 3 : q - 1);
          if (toggled.suffix) assert.equal(toggled.suffix.tier, q - 1);
        }
      }
      receipts++;
    }
    for (const prefix of pre) {
      const legal = new Set([...statPool(b, 'S', prefix), ...mech].map((x) => x.id as string));
      for (const end of [...post, ...mech]) {
        const a = empty(),
          z = empty();
        choose(b, a, prefix.id);
        choose(b, z, end.id);
        assert.equal(!!clash(b, a, end.id), !legal.has(end.id));
        assert.equal(!!clash(b, z, prefix.id), !legal.has(end.id));
        choose(b, a, end.id);
        choose(b, z, prefix.id);
        if (!legal.has(end.id)) {
          assert.equal(a.rank, 1);
          assert.equal(z.rank, 1);
          assert.equal(a.post, '');
          assert.equal(z.pre, '');
          collisions++;
          continue;
        }
        assert.deepEqual([a.pre, a.post, a.rank], [prefix.id, end.id, 2]);
        assert.deepEqual([z.pre, z.post, z.rank], [prefix.id, end.id, 2]);
        assert.deepEqual(project(b, a).g.roll, project(b, z).g.roll);
        assert.ok(legalRoll(b, project(b, a).g.roll!));
        assert.ok(legalRoll(b, project(b, z).g.roll!));
        grade(b, a, 1);
        grade(b, z, 1);
        assert.equal(a.post, end.id);
        assert.equal(z.pre, prefix.id);
        pairs++;
      }
    }
  }
  const mask = catalog.mask_watch!,
    original = examples(mask).find((x) => x.id === 'risk')!,
    f = empty();
  choose(mask, f, 'a_always_guard');
  choose(mask, f, 'feed');
  const combined = project(mask, f);
  assert.equal(combined.stats.values.guard, 4);
  assert.deepEqual(
    [combined.stats.values.ward, combined.stats.values.sight, combined.stats.penalties.stiff],
    [3, 14, 120],
  );
  const outcome = compare(original, project(mask, empty()).g);
  assert.deepEqual(
    outcome.before.timeline.map((t) => [t.hp, t.fire]),
    [
      [16, 1],
      [3, 0],
    ],
  );
  assert.deepEqual(
    outcome.after?.timeline.map((t) => [t.hp, t.fire]),
    [
      [16, 0],
      [0, 0],
    ],
  );
  choose(mask, f, 'hood');
  const trade = project(mask, f).stats.values;
  assert.deepEqual([trade.sight, trade.quiet, trade.soft], [5, 18, 20]);
  assert.equal(pairs, 14408);
  console.log(
    '图谱试配',
    receipts,
    '个候选逐一切换预览档位，',
    pairs,
    '种前后缀组合双向选择，',
    collisions,
    '处同属性冲突',
  );
  console.log('图谱换装', exchange, '种同部位替换，沾染超重', blocked, '种，', samples, '件原构筑实物复现回放');
}
