import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const path = resolve(root, 'src/generated/arsenal-data.ts');
const slots = {
  头部: 'head',
  面部: 'mask',
  躯干: 'coat',
  手腕: 'wrist',
  手部: 'hand',
  腰部: 'waist',
  腿部: 'leg',
  脚部: 'foot',
};
const table = (name) => {
  const [h, ...lines] = readFileSync(resolve(root, 'data', name + '.csv'), 'utf8')
    .trimEnd()
    .split(/\r?\n/);
  const keys = h.replace(/^\uFEFF/, '').split(',');
  const rows = lines.map((l) => {
    const values = [];
    let field = '',
      quoted = false;
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '"') {
        if (quoted && l[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = !quoted;
      } else if (l[i] === ',' && !quoted) {
        values.push(field);
        field = '';
      } else field += l[i];
    }
    assert(!quoted, name + ' unclosed quote');
    values.push(field);
    assert.equal(values.length, keys.length, name + ' columns: ' + l);
    return Object.fromEntries(keys.map((k, i) => [k, /^-?\d+$/.test(values[i]) ? Number(values[i]) : values[i]]));
  });
  assert.equal(rows.length, new Set(rows.map((x) => x[keys[0]])).size, name + ' duplicate key');
  return rows;
};

export function generateArsenal(check = false) {
  const source = (k) => table('arsenal-' + k);
  const stats = source('stats'),
    costs = source('costs'),
    // The original display_name is part of the serialized weapon signature
    // of old combat checkpoints. Only the live gear catalog changes labels.
    qualities = table('weapon-qualities').map(({ display_name, dye_name, ...row }) => ({
      ...row, display_name: dye_name, legacy_name: display_name,
    })),
    noise = source('noise');
  assert.deepEqual(qualities.map(q => q.id), ['ordinary', 'good', 'fine', 'excellent']);
  assert(qualities.every((q, i) => q.quality_rank === i + 1 && q.display_name && q.legacy_name));
  assert.equal(new Set(qualities.flatMap(q => [q.display_name, q.legacy_name])).size, 8);
  const power = source('power').map((row) =>
    qualities.map((q) => {
      const range = row[q.id].split('-').map(Number);
      assert(range.length === 2 && range[0] > 4 && range[1] >= range[0]);
      return range;
    }),
  );
  const weapons = source('weapon-bases'),
    armor = source('armor-bases'),
    effects = source('effects');
  const combos = source('combos');
  assert.equal(new Set(combos.map(c => c.id)).size, combos.length);
  for (const c of combos) {
    const b = weapons.find(x => x.id === c.id);
    assert(b && b.mode !== 'shot' && c.role && c.pace >= 50 && c.pace <= 150, c.id);
    // Reach and width are owned by the weapon, including during a return or finisher.
    assert.deepEqual(Object.keys(c), ['id', 'pace', 'return_power', 'finish_power', 'role']);
    for (const power of [c.return_power, c.finish_power]) assert(power >= 70 && power <= 175, c.id);
  }
  const keys = new Set(stats.map((t) => t.id)),
    debts = new Set(costs.map((t) => t.id));
  const wp = source('weapon-affixes'),
    ap = source('armor-affixes');
  const uses = source('tool-modes'),
    breach = source('consumables'),
    charms = source('charms');
  const bases = weapons.concat(armor);
  const families = new Set(weapons.map((x) => x.type));
  for (const xs of [bases, [...wp, ...ap, ...effects]]) assert.equal(xs.length, new Set(xs.map((x) => x.id)).size);
  assert.equal(new Set(bases.map((x) => x.name)).size, bases.length);
  for (const b of bases) {
    assert(b.id.match(/^[a-z][a-z_]+$/) && b.weight_tenths >= 1 && b.shape && b.warning && debts.has(b.cost), b.id);
    if (b.type) {
      assert(
        ['line', 'fan', 'shot'].includes(b.mode) &&
          b.width > 0 &&
          b.reach > 0 &&
          b.interval_ms > 0 &&
          ['even', 'heavy', 'fast'].includes(b.tempo) &&
          [1, 2, 3].includes(b.targets) &&
          noise[b.sound - 1] &&
          power[b.power - 1],
        b.id,
      );
      assert(b.grip && b.attack && b.lamp && b.on_hit && b.on_miss, b.id);
    } else assert(slots[b.slot] && b.id.startsWith(slots[b.slot] + '_') && b.wear, b.id);
    for (const suffix of b.type ? [''] : ['', '2']) {
      const k = b['stat' + suffix],
        v = b['value' + suffix];
      assert(k === '-' ? v === 0 : keys.has(k) && v > 0 && costs.find((c) => c.id === b.cost).ban !== k, b.id);
    }
  }
  const fits = (scope, pool) => ['*', '-'].includes(scope) || scope.split('/').every((x) => pool.has(x));
  const regions = new Set(Object.keys(slots));
  for (const w of [...wp, ...ap]) {
    assert(keys.has(w.stat) && w.weight > 0 && fits(w.scope, wp.includes(w) ? families : regions), w.id);
    assert(
      w.side === 'P'
        ? w.when === 'always'
        : w.side === 'S' && ['light', 'full', 'high', 'chase', 'calm'].includes(w.when),
      w.id,
    );
    if (w.side === 'S') assert(!['light', 'carry', 'life', 'ward'].includes(w.stat));
  }
  const ops = {
    shape: 'shape',
    trade: 'trade',
    mark: 'mark',
    wound: 'cash',
    strike: 'pay bonus',
    split: 'discount',
    salve: 'cover',
    source: 'gain',
    sink: 'spend reserve',
  };
  for (const f of effects) {
    assert(
      ops[f.group]?.split(' ').includes(f.op) &&
        fits(f.weapons, families) &&
        fits(f.armor, regions) &&
        fits(f.ban, keys),
      f.id,
    );
    assert(['-', 'n_gt1', 'n_lt3'].includes(f.requires) && [f.a, f.b, f.c].every(Number.isFinite) && f.text, f.id);
    if (f.op === 'trade') assert(f.stat.split('/').every((x) => keys.has(x)));
  }
  for (const c of charms) assert(keys.has(c.stat) && debts.has(c.debt) && c.value > 0, c.id);
  for (const t of uses) assert(debts.has(t.debt) && breach.some((x) => x.name === t.open), t.family);
  for (const x of breach) assert(debts.has(x.debt) && (x.extra === '-' || debts.has(x.extra)) && x.time >= 0);
  const old = Object.fromEntries(table('weapons').map((x) => [x.id, Number(x.attack_speed_multiplier)]));
  const actions = source('actions');
  assert.deepEqual(
    actions.map((a) => a.id),
    weapons.map((w) => w.id),
    'Each weapon needs a motion profile',
  );
  for (const [i, a] of actions.entries()) {
    const mode = {
      sweep: 'fan',
      rise: 'fan',
      hook: 'fan',
      chain: 'fan',
      drop: 'line',
      thrust: 'line',
      cast: 'shot',
      rail: 'shot',
    }[a.track];
    assert(
      [a.edge_x, a.edge_y, a.hand_y, a.draw_in, a.rest_pitch].every(
        (v) => Number.isInteger(v) && Math.abs(v) < 5000,
      ) &&
        a.edge_y > 0 &&
        a.draw_in >= 0 &&
        a.rest_pitch >= 0,
      'Missing hand or striking point ' + a.id,
    );
    assert(['axial', 'crook', 'side'].includes(a.mount), 'Missing grip mount ' + a.id);
    const angles = [a.carry_pitch, a.carry_roll, a.roll_turn, a.wind_roll, a.wind_pitch];
    const offsets = [a.actor_scale, a.wind_side, a.wind_drop];
    assert(
      angles.every((v) => Number.isInteger(v) && Math.abs(v) <= 3142) &&
        offsets.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000) &&
        a.actor_scale > 0,
      'Invalid weapon pose ' + a.id,
    );
    assert(weapons[i].mode === mode && a.arc > 0 && a.reach > 0 && a.grip > 0 && a.hold >= 0 && a.follow > 0, a.id);
  }
  const cases = (key, fields) =>
    source(key).map((c) =>
      Object.fromEntries(Object.entries(c).map(([k, v]) => [k, fields.includes(k) ? JSON.parse(v) : v])),
    );
  const builds = cases('builds', ['pairs', 'fixed', 'steps', 'bad', 'plan', 'scene']);
  const routes = cases('routes', ['settings']);
  assert(builds.length >= 17 && routes.length >= 8);
  const data = {
    slots,
    weapons,
    combos,
    actions,
    builds,
    routes,
    armor,
    wp,
    ap,
    effects,
    stats,
    costs,
    power,
    qualities,
    noise,
    uses,
    breach,
    charms,
    oldSpeed: old,
  };
  const lines = ['// Generated from data/arsenal-*.csv and the legacy weapon tables. Do not edit.'];
  for (const [k, v] of Object.entries(data)) {
    const str = Array.isArray(v)
      ? '[\n  ' + v.map((x) => JSON.stringify(x)).join(',\n  ') + '\n]'
      : JSON.stringify(v);
    lines.push('export const ' + k + ' = ' + str + ' as const;');
  }
  const result = lines.join('\n') + '\n';
  if (check) assert(readFileSync(path, 'utf8') === result, 'Run npm run generate:arsenal');
  else writeFileSync(path, result);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  generateArsenal(process.argv.includes('--check'));
