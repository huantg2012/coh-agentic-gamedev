/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-patrol-changes.ts
 * Isolated editor fixtures. No map generation, browser or save data. */
import assert from 'node:assert/strict';
import { adjustWatch, patrolUnits, unitCentre, unitPanel } from '@/dev/map-workshop/watch-editor';
import type { EnemySpawnData } from '@/types/map-types';
import type { Field, Pin } from '@/dev/map-workshop/model';
import {
  applyPatrolLine,
  beforePatrol,
  changesPanel,
  drawPatrolChanges,
} from '@/dev/map-workshop/patrol-changes';

function patrol(group: number, id: string, col: number, row: number, prior = false): EnemySpawnData {
  const spawn = { col, row };
  return {
    id,
    type: 'infiltrator',
    spawn,
    facing: prior ? 180 : 0,
    patrol: { mode: 'pingpong', waypoints: [spawn, { col: col + (prior ? -4 : 4), row }] },
    watch: { group, duty: prior ? 'cache' : 'crossing', formation: group === 2 ? 'abreast' : 'single' },
  };
}
const before = [patrol(5, 'c', 16, 20, true), patrol(2, 'b', 7, 12, true), patrol(2, 'a', 7, 8, true)];
const after = [patrol(0, 'd', 3, 5), patrol(2, 'a', 13, 9), patrol(2, 'b', 13, 13), patrol(5, 'c', 32, 24)];
const unit = 8;
const pin = ({ id, spawn, patrol }: EnemySpawnData): Pin => ({
  id,
  name: '自选种类 ' + id,
  kind: 'patrol',
  x: unit * (spawn.col + 0.5),
  y: unit * (spawn.row + 0.5),
  end: { x: unit * (patrol.waypoints[1]!.col + 0.5), y: unit * (patrol.waypoints[1]!.row + 0.5) },
});
const pins: Pin[] = [
  { id: 'box', kind: 'cover', x: 55, y: 68, name: '掩体' },
  ...after.map(pin).reverse(),
  pin(patrol(6, 'added', 9, 5)),
];
const field = (replacedPatrols?: EnemySpawnData[]) =>
  ({
    unit,
    pins,
    heights: Float32Array.of(4, 7),
    weather: { sky: 'ash' },
    record: { patrols: after, meta: { replacedPatrols } },
  }) as unknown as Field;
const f = field(before);
const snapshot = structuredClone(f);
const original = field();
assert.equal(changesPanel(original, true), '');
assert.equal(changesPanel(field([]), true), '');
assert.equal(applyPatrolLine(original, 2, 'before'), original);
const closed = changesPanel(f, false);
assert.match(closed, /aria-expanded="false"/);
assert.doesNotMatch(closed, /data-watch-change/);
const html = changesPanel(f, true);
assert.match(html, /换岗对照 · 2 组/);
assert.match(html, /第 3 组.*2 人 · 新岗/);
assert.match(html, /第 6 组.*1 人 · 新岗/);
assert.match(html, /data-watch-change="2" data-path="after"[^>]*aria-pressed="true"/);
assert.equal(applyPatrolLine(f, 0, 'before'), f);
assert.equal(applyPatrolLine(f, 2, 'after'), f);

const changed = applyPatrolLine(f, 2, 'before');
assert.match(changesPanel(changed, true), /第 3 组.*2 人 · 原岗/);
assert.equal(changed.record, f.record);
assert.equal(changed.heights, f.heights);
assert.equal(changed.weather, f.weather);
assert.equal(changed.pins.length, f.pins.length);
for (const [i, p] of changed.pins.entries()) {
  const prior = before.find((v) => v.id === p.id && v.watch?.group === 2);
  if (prior) {
    assert.deepEqual(p, pin(prior));
    assert.equal(beforePatrol(changed, p), prior);
    assert.equal(beforePatrol(f, f.pins[i]!), undefined);
  } else assert.equal(p, f.pins[i]);
}
const both = applyPatrolLine(changed, 5, 'before');
assert.equal(changesPanel(both, true).match(/人 · 原岗/g)?.length, 2);
assert.deepEqual(applyPatrolLine(applyPatrolLine(both, 2, 'after'), 5, 'after'), f);
const manual = {
  ...changed,
  pins: changed.pins.map((p) =>
    p.id === 'a' ? { ...p, end: { x: p.end!.x, y: p.end!.y + unit } } : p,
  ),
};
assert.match(changesPanel(manual, true), /第 3 组.*手动/);
assert.equal(beforePatrol(manual, manual.pins.find((p) => p.id === 'a')!), undefined);
assert.deepEqual(applyPatrolLine(manual, 2, 'before'), changed);
assert.deepEqual(applyPatrolLine(manual, 2, 'after'), f);
const mixed = { ...f, pins: f.pins.map((p, i) => (p.id === 'a' ? changed.pins[i]! : p)) };
assert.match(changesPanel(mixed, true), /第 3 组.*手动/);
const missing = { ...manual, pins: manual.pins.filter((p) => p.id !== 'b') };
const panel = changesPanel(missing, true);
assert.match(panel, /第 3 组.*1\/2 人 · 缺员/);
assert.equal(panel.match(/data-watch-change="2"[^>]* disabled/g)?.length, 2);
assert.equal(applyPatrolLine(missing, 2, 'after'), missing);
assert.equal(applyPatrolLine(missing, 2, 'before'), missing);
assert.deepEqual(applyPatrolLine(missing, 5, 'before').pins.map((p) => p.id), missing.pins.map((p) => p.id));
const solo = { ...f, pins: f.pins.filter((p) => p.id !== 'c') };
assert.match(changesPanel(solo, true), /第 6 组.*0\/1 人 · 缺员/);
assert.equal(applyPatrolLine(solo, 5, 'before'), solo);
const assigned = {
  ...f,
  pins: f.pins.map((p) => (p.id === 'a' ? { ...p, name: '新种类' } : p)),
};
const reassigned = applyPatrolLine(assigned, 2, 'before');
const a = reassigned.pins.find((p) => p.id === 'a')!;
assert.equal(a.name, '新种类');
assert.equal(beforePatrol(reassigned, { ...a, x: a.x + 2 })?.watch?.duty, 'cache');
assert.equal(beforePatrol(reassigned, { ...a, x: a.x + unit }), undefined);
assert.deepEqual(applyPatrolLine(reassigned, 2, 'after'), assigned);
assert.deepEqual(f, snapshot);

// The old and new overlays are fixed references, even after editing a line.
// Assert both world-space endpoints and screen-size labels without a browser.
for (const scale of [0.5, 2]) {
  const lines: number[][] = [];
  const labels: string[] = [];
  const dash: number[][] = [];
  let depth = 0;
  const ctx = {
    font: '',
    save() { depth++; },
    restore() { depth--; },
    beginPath() {},
    moveTo(x: number, y: number) { lines.push([x, y]); },
    lineTo(x: number, y: number) { lines[lines.length - 1]!.push(x, y); },
    setLineDash(v: number[]) { dash.push(v); },
    stroke() {},
    strokeText() {},
    fillText(text: string) { labels.push(text); },
  };
  drawPatrolChanges(ctx as unknown as CanvasRenderingContext2D, original, scale);
  assert.equal(lines.length, 0);
  drawPatrolChanges(ctx as unknown as CanvasRenderingContext2D, manual, scale);
  assert.equal(depth, 0);
  assert.equal(lines.length, 6);
  assert(lines.some(([a, b, c, d]) => a === 60 && b === 68 && c === 28 && d === 68));
  assert(lines.some(([a, b, c, d]) => a === 108 && b === 76 && c === 140 && d === 76));
  assert.deepEqual(labels.sort(), ['原3组', '原6组', '新3组', '新6组'].sort());
  assert(ctx.font.includes(12 / scale + 'px'));
  assert(dash.some(([n]) => n === 5 / scale));
}
// Group edits use the original member order, even if the draft stores
// pins in another order. A failed action is atomic and needs no undo.
{
  const field: Field = { ...f, cols: 48, rows: 40 };
  const pick = (x: Field) => patrolUnits(x).find((t) => t.group === 2)!;
  const open = { leg: () => true };
  const move = (x: Field, what: string) => adjustWatch(x, pick(x), what, open).field;
  const members = (x: Field) => pick(x).members.map(p => [p.x, p.y, p.end.x, p.end.y]);
  assert.deepEqual(patrolUnits(field).map((t) => t.group), [0, 2, 5]);
  assert.equal(pick(field).duty, '路口');
  assert.doesNotMatch(unitPanel(field, 2), /data-unit-probe/);
  assert.match(unitPanel({ ...field, surface: {} as Field['surface'] }, 2), /data-unit-probe/);
  assert.equal(pick(applyPatrolLine(field, 2, 'before')).duty, '争夺点');
  assert.deepEqual(unitCentre(pick(field)), { x: 124, y: 92 });
  assert.deepEqual(members(move(field, 'north')), [[108, 68, 140, 68], [108, 100, 140, 100]]);
  assert.deepEqual(members(move(field, 'turn')), [[108, 76, 108, 108], [76, 76, 76, 108]]);
  assert.deepEqual(members(move(field, 'reverse')), [[140, 76, 108, 76], [140, 108, 108, 108]]);
  const west = move(field, 'west');
  assert(pick(west).changed);
  assert.deepEqual(move(west, 'east'), field);
  assert.deepEqual(move(move(west, 'reverse'), 'restore'), field);
  assert.deepEqual(move(move(move(move(field, 'turn'), 'turn'), 'turn'), 'turn'), field);
  for (const p of west.pins) {
    const prior = field.pins.find((a) => a.id === p.id)!;
    assert.equal(p.name, prior.name);
    if (!['a','b'].includes(p.id)) assert.equal(p, prior);
  }
  assert.equal(west.weather, field.weather);
  assert.equal(west.record, field.record);
  const missing = { ...field, pins: field.pins.filter((p) => p.id !== 'a') };
  assert.equal(move(missing, 'turn'), missing);
  assert.match(unitPanel(missing, 2), /成员已移除/);
  const outside = { ...field, cols: 18 };
  assert.equal(move(outside, 'east'), outside);
  const overlap = { ...field, pins: [...field.pins, pin(patrol(9, 'extra', 14, 13))] };
  assert.equal(move(overlap, 'east'), overlap);
  const occupied = { ...west, pins: [...west.pins, pin(patrol(9, 'new', 13, 13))] };
  assert.equal(move(occupied, 'restore'), occupied);
  assert.equal(adjustWatch(west, pick(field), 'north', open).field, west);
  assert.equal(adjustWatch(field, pick(field), 'east', { leg: (p) => p.y < 90 }).field, field);
  assert.equal(move(field, 'toString'), field);
  const off = { ...field, pins: field.pins.map(p => p.id === 'a' ? { ...p, x:p.x+2.25, y:p.y-.25 } : p) };
  assert.deepEqual(members(move(off, 'turn')), members(move(field, 'turn')));
  assert.deepEqual(f, snapshot);
}
console.log('换岗工具已核对多组、手动改线、缺员、往返复原、标注与草案隔离。');
