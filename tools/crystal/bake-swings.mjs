// Derive the combat trace from the dressed first-person skeleton. Combat
// never needs to import Three, load a GLB, or read back a rendered frame.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3, MathUtils } from 'three';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { WEAPON_ATTACK_PROFILES } from '@/generated/weapon-data';
import { Hands, groveFieldOfView, groveAspect } from '@/systems/crystal/equipment';
import { readModels } from './read-models.mjs';

const [header, ...rows] = readFileSync('data/crystal-swings.csv', 'utf8').trim().split(/\r?\n/);
assert.equal(header, 'id,name,next,windup_ms,active_ms,hold_ms,buffer_ms,half_width_deg');
const base = WEAPON_ATTACK_PROFILES.crowbar;
const duration = base.windupMs + base.activeMs + base.recoveryMs;
const [speedHeader, ...speedRows] = readFileSync('data/crystal-attack-speed.csv', 'utf8')
  .trim()
  .split(/\r?\n/);
assert.equal(speedHeader, 'base_interval_ms,min_multiplier,max_multiplier');
assert.equal(speedRows.length, 1);
const speedFields = speedRows[0].split(',').map(Number);
assert(speedFields.length === 3 && speedFields.every((n) => Number.isFinite(n) && n > 0));
const [baseIntervalMs, minMultiplier, maxMultiplier] = speedFields;
assert(Number.isInteger(baseIntervalMs) && minMultiplier <= 1 && maxMultiplier >= 1);
// The tail may be cancelled when equipment changes. The residual cooldown
// must still fit a plain idle snapshot, even at the slowest permitted rate.
const slowestRate = (base.minIntervalMs * minMultiplier) / baseIntervalMs;
assert((base.minIntervalMs - duration) / slowestRate <= base.minIntervalMs);
const speed = { baseIntervalMs, minMultiplier, maxMultiplier };
const frame = createPresentationFrame();
const p = frame.player.attack;
frame.player.weaponDefinitionId = 'crowbar_plain';
const hands = new Hands(await readModels(['arms', 'lantern']));
const contact = hands.scene.getObjectByName('GripContact');
const probe = new Vector3();
const lens = Math.tan(MathUtils.degToRad(groveFieldOfView) * 0.5) * groveAspect;
const records = {};
for (const row of rows) {
  const [id, name, next, ...fields] = row.split(',');
  assert(/^[a-z]+$/.test(id) && name && next && !records[id]);
  const [windupMs, activeMs, holdMs, bufferMs, halfWidthDeg] = fields.map(Number);
  assert(fields.length === 5 && fields.every((n) => n !== '' && Number.isInteger(+n) && +n >= 0));
  const recoveryMs = duration - windupMs - activeMs;
  assert(windupMs > 0 && activeMs > 0 && recoveryMs > 0 && holdMs > 0);
  assert(duration + holdMs * base.targetLimit < base.minIntervalMs);
  assert(bufferMs < base.minIntervalMs - windupMs - activeMs && halfWidthDeg < base.arcDeg / 2);
  Object.assign(p, {
    stroke: { id, joinMs: 0, tailMs: 0 },
    phase: 'active',
    windupMs,
    activeMs,
    recoveryMs,
    contactHoldMs: holdMs,
  });
  const degrees = [],
    height = [];
  // 32 equal intervals across the ACTUAL active window, including both edges.
  for (let i = 0; i <= 32; i++) {
    p.elapsedMs = windupMs + (activeMs * i) / 32;
    frame.elapsedMs = p.elapsedMs;
    hands.sample(frame, 0, 0);
    contact.getWorldPosition(probe).project(hands.eye);
    degrees.push(+MathUtils.radToDeg(Math.atan(probe.x * lens)).toFixed(4));
    height.push(+probe.y.toFixed(5));
  }
  const travel = halfWidthDeg ? height : degrees;
  const direction = Math.sign(travel.at(-1) - travel[0]);
  assert(
    travel[0] * travel.at(-1) < 0 && travel.every((x, i) => !i || (x - travel[i - 1]) * direction > 0),
    id + ' trace must pass the reticle once',
  );
  const j = travel.findIndex((v) => v * direction >= 0);
  const mid = (j - 1 - travel[j - 1] / (travel[j] - travel[j - 1])) / 32;
  if (halfWidthDeg) assert(Math.max(...degrees.map(Math.abs)) < halfWidthDeg / 2);
  else assert(Math.abs(height[j - 1]) < 0.09 || Math.abs(height[j]) < 0.09);
  console.log(
    name,
    'centre',
    (((windupMs + activeMs * mid) * baseIntervalMs) / base.minIntervalMs).toFixed(1) + 'ms @ 1x',
    'range',
    travel[0],
    travel.at(-1),
  );
  records[id] = {
    name,
    next,
    windupMs,
    activeMs,
    recoveryMs,
    holdMs,
    bufferMs,
    halfWidthDeg,
    degrees,
    height,
  };
}
assert.deepEqual(Object.keys(records), ['forehand', 'backhand', 'drop', 'sweep']);
let cursor = 'forehand';
for (let i = 0; i < rows.length; i++) {
  cursor = records[cursor].next;
  assert.equal(cursor === 'forehand', i === rows.length - 1);
}
const path = 'src/generated/crystal-swings.ts';
const source =
  '// Generated from data/crystal-{swings,attack-speed}.csv and the hand rig by tools/crystal/bake-swings.mjs.\n' +
  'export const CRYSTAL_ATTACK_SPEED = ' +
  JSON.stringify(speed) +
  ' as const;\n' +
  'export const CRYSTAL_SWINGS = {\n' +
  Object.entries(records)
    .map(([id, data]) => '  ' + id + ': ' + JSON.stringify(data) + ',')
    .join('\n') +
  '\n} as const;\nexport type StrokeId = keyof typeof CRYSTAL_SWINGS;\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(path, 'utf8'), source);
else writeFileSync(path, source);
