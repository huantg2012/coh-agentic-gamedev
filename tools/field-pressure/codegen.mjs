import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../../', import.meta.url);
function rows(file, strings, decimals = []) {
  const [header, ...lines] = readFileSync(new URL('data/rift-' + file + '.csv', root), 'utf8')
    .trim()
    .split(/\r?\n/);
  const keys = header.split(',');
  assert.equal(new Set(keys).size, keys.length);
  return lines.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, keys.length);
    return Object.fromEntries(
      keys.map((key, i) => {
        const value = cells[i];
        assert(value && value.trim() === value);
        if (strings.includes(key)) return [key, value];
        if (decimals.includes(key)) {
          assert(/^\d+\.\d{1,2}$/.test(value) && Number.isFinite(+value), key);
          return [key, +value];
        }
        assert(/^\d+$/.test(value) && Number.isSafeInteger(+value), key);
        return [key, +value];
      }),
    );
  });
}
const pressure = rows('field-pressure', ['grade']);
const encounters = rows('field-encounters', ['grade'], ['chaosStartRate', 'chaosEndRate']);
assert.deepEqual(encounters.map((r) => r.grade), pressure.map((r) => r.grade));
const curves = encounters.map(({ chaosStartRate, chaosEndRate, chaosRampStartSeconds, chaosRampEndSeconds,
  fieldSightPercent, paintCount, volumeCount }) => ({
  chaosStartRate, chaosEndRate, chaosRampStartSeconds, chaosRampEndSeconds,
  fieldSightPercent, paintCount, volumeCount,
}));
const layouts = encounters.map(({ grade, roadGroups, pairs, trios, cachePercent, returnPercent, cacheDepth, relicGap, entryGap, laneOffset, exitGap, chasePercent }) =>
  ({ grade, roadGroups, pairs, trios, cachePercent, returnPercent, cacheDepth, relicGap, entryGap, laneOffset, exitGap, chasePercent }));
const titans = rows('titans', ['world', 'kind', 'name', 'warning']);
assert.deepEqual(
  pressure.map((p) => p.grade),
  ['low', 'medium', 'severe'],
);
assert.deepEqual(
  titans.map((p) => p.world),
  ['crystal-fibre', 'cinder-ridge', 'ruptured-film'],
);
assert.deepEqual(
  titans.map((p) => p.kind),
  ['stag', 'kiln', 'whale'],
);
for (const [i, p] of pressure.entries()) {
  const e = layouts[i], c = curves[i];
  assert(p.chaseSight >= p.sight && p.chaseSight <= 240 && p.searchMs >= 1000 && p.searchMs <= 5000);
  assert(p.guardRange >= 64 && p.guardRange <= 180);
  assert(p.callLimit === (p.callPx ? 1 : 0));
  assert(e.pairs >= 1 && e.trios >= 0 && p.patrols >= 2 + 2 * e.pairs + 3 * e.trios);
  assert(e.roadGroups >= (i ? 4 : 2) && e.roadGroups < p.patrols - e.pairs - e.trios * 2);
  assert(e.cachePercent >= 30 && e.cachePercent <= 65 && e.entryGap > Math.max(216, p.callPx) && e.entryGap <= 320);
  assert(e.cacheDepth >= 400 && e.cacheDepth <= 1200 && (i ? e.relicGap >= 360 && e.relicGap <= 900 : e.relicGap === 0));
  assert(i ? e.returnPercent >= e.cachePercent + 18 && e.returnPercent <= 82 : e.returnPercent === 0);
  assert(e.laneOffset >= 32 && e.laneOffset <= 48 && e.laneOffset % 16 === 0);
  assert(e.exitGap >= 70 && e.exitGap <= 160 && e.chasePercent >= 100 && e.chasePercent <= 200);
  // Check concentration, not only headcount. Newer maps get larger at each grade.
  assert(c.fieldSightPercent >= 70 && c.fieldSightPercent <= 150);
  assert(c.paintCount >= 1 && c.paintCount <= 16 && c.volumeCount >= 1 && c.volumeCount <= 16);
  assert(c.chaosStartRate > 0 && c.chaosStartRate < c.chaosEndRate && c.chaosEndRate <= 2);
  assert(c.chaosRampEndSeconds > c.chaosRampStartSeconds && c.chaosRampStartSeconds > 0);
  if (i) {
    const last = curves[i - 1];
    assert(last.fieldSightPercent >= c.fieldSightPercent * 1.15);
    for (const key of ['paintCount','volumeCount']) {
      assert(last[key] / pressure[i - 1].area < c[key] / p.area);
    }
    assert(last.chaosStartRate < c.chaosStartRate && last.chaosEndRate < c.chaosEndRate);
    assert(last.chaosRampStartSeconds > c.chaosRampStartSeconds && last.chaosRampEndSeconds > c.chaosRampEndSeconds);
  }
  assert(p.health > 0 && p.health <= 75 && p.damage > 0 && p.chaseSpeed < 80);
  assert(p.patrols >= 3 && p.patrols <= 32 && p.overlap < p.armWidth);
  assert(
    p.windupPercent >= 100 && p.windupPercent <= 130 && p.cooldownPercent >= 75 && p.cooldownPercent <= 120,
  );
  for (const k of ['coreWidth', 'coreHeight', 'armWidth', 'armHeight', 'overlap', 'offset'])
    assert(p[k] > 0 && p[k] % 8 === 0);
  assert(p.sourcePercent >= 5 && p.sourcePercent <= 24 && p.roadStep >= 144 && p.roadStep <= 420);
  assert(
    p.interceptMs
      ? p.pounceWindupMs >= 300 &&
          p.pounceSpeed > 80 &&
          p.pounceMs > 300 &&
          p.cycleMs > p.pounceWindupMs + p.pounceMs + p.restMs
      : !p.pounceSpeed && !p.pounceMs,
  );
  if (i) {
    const last = pressure[i - 1];
    assert(last.area < p.area && last.patrols / last.area < p.patrols / p.area);
  }
}
for (const t of titans)
  assert(
    t.firstMs >= 10000 &&
      t.windupMs >= 2400 &&
      t.intervalMs > t.windupMs + 2 * t.spacingMs &&
      t.radius > t.inner,
  );
const code =
  '// Generated from data/rift-field-pressure.csv, rift-field-encounters.csv and rift-titans.csv\n' +
  'export const FIELD_PRESSURE = ' +
  JSON.stringify(pressure, null, 2) +
  ' as const;\n' +
  'export const FIELD_ENCOUNTERS = ' + JSON.stringify(layouts, null, 2) + ' as const;\n' +
  'export const FIELD_CURVES = ' +
  JSON.stringify(Object.fromEntries(layouts.map(({ grade }, i) => [grade, curves[i]])), null, 2) +
  ' as const;\n' +
  'export const RIFT_TITANS = ' +
  JSON.stringify(titans, null, 2) +
  ' as const;\n';
const target = new URL('src/generated/rift-field-pressure.ts', root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), code);
else writeFileSync(target, code);

const lod = rows('creature-lod', ['kind', 'mode']);
assert.deepEqual(
  lod.map((p) => p.kind),
  ['human', 'animal', 'paint', 'volume', 'titan'],
);
for (const p of lod) {
  assert(p.mode === 'screen' || p.mode === 'distance');
  assert(0 < p.distantExitPct && p.distantExitPct < p.distantEnterPct && p.distantEnterPct < p.exitPct);
  assert(p.exitPct < p.enterPct && p.enterPct <= 100);
  assert(p.maxLevel === 1 || p.maxLevel === 2);
  assert(p.delayMs > 0 && p.recoverMs >= 0 && p.openingMs >= 0 && p.meleeRange >= 0);
  assert(p.distance > 0 && p.returnPct > 0 && p.returnPct < 100);
}
const config = Object.fromEntries(lod.map(({ kind, ...p }) => [kind, p]));
const lodCode =
  '// Generated from data/rift-creature-lod.csv\nexport const CREATURE_LOD = ' +
  JSON.stringify(config, null, 2) +
  ' as const;\n';
const lodTarget = new URL('src/generated/rift-creature-lod.ts', root);
if (process.argv.includes('--check')) assert.equal(readFileSync(lodTarget, 'utf8'), lodCode);
else writeFileSync(lodTarget, lodCode);
