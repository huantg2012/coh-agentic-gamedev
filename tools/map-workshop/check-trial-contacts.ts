import assert from 'node:assert/strict';
import { visitedContacts, type Contact } from '@/dev/map-workshop/trial-contacts';
import { firstContacts } from '@/dev/map-workshop/contact-view';
import { appendVisit, newVisit } from '@/dev/map-workshop/walkthrough';

const watch = { group: 1, formation: 'abreast', duty: 'cache' } as const;
const posts = ['a', 'b'].map((id) => ({ id, watch }));
const observe = visitedContacts(posts);
const player = { position: { x: 0, y: 0 }, facing: -Math.PI };
const guard = (id: string, x: number) => ({
  id,
  position: { x, y: 0.1, layer: 1 },
  hp: 1,
  state: 'patrol',
  visibility: 0.02,
});
const a = guard('a', -185),
  b = guard('b', -160);
const frame = (elapsedMs: number, enemies: Parameters<typeof observe>[0]['enemies'], ended = false) =>
  observe({ elapsedMs, enemies, ended, player });
assert.equal(frame(0, [a]), undefined);
assert.equal(frame(100, [a]), undefined);
assert.equal(frame(200, [b]), undefined);
assert.equal(frame(300, [b]), undefined);
const read = frame(400, [b]);
assert.deepEqual(read, [{ kind: 'read', group: 1, seat: 1, x: -160, y: 0.1, layer: 1 }]);
b.position.x = -32;
assert.equal(read![0]!.x, -160);
assert.equal(frame(400, [b]), undefined);
assert.equal(frame(399, [b]), undefined);
a.state = 'chase';
assert.equal(frame(500, [{ ...a, targetingLure: true }]), undefined);
assert.equal(frame(600, [{ ...a, hp: 0 }]), undefined);
assert.equal(frame(700, [{ ...a, id: 'unassigned' }]), undefined);
const chase = frame(800, [a, b])!;
assert.deepEqual(
  chase.map((c) => [c.kind, c.seat]),
  [
    ['pursuit', 0],
    ['near', 1],
  ],
);
assert.equal(frame(900, [a, b]), undefined);
a.position.x = -20;
const close = frame(1000, [b, a])!;
assert.deepEqual(
  close.map((c) => [c.kind, c.seat]),
  [['near', 0]],
);
assert.equal(frame(1100, [a, b]), undefined);
const visit = newVisit();
const point = (ms: number, contacts?: Contact[]) => ({
  ms,
  x: 0,
  y: 0,
  hp: 100,
  pollution: 15,
  engaged: 0,
  fuel: 0,
  remaining: 0,
  layer: 0,
  contacts,
});
appendVisit(visit, point(400));
appendVisit(visit, point(400, read));
appendVisit(visit, point(600, [{ ...chase[0]!, group: -1 }]));
appendVisit(visit, point(601, [{ ...chase[0]!, x: NaN }]));
appendVisit(visit, point(800, chase));
appendVisit(visit, point(1000, close));
assert.equal(visit.samples.length, 3);
const rows = firstContacts(visit.samples);
assert.equal(rows.length, 1);
assert.equal(rows[0]!.read!.ms, 400);
assert.equal(rows[0]!.pursuit!.ms, 800);
assert.deepEqual(
  rows[0]!.near.map((p) => [p.index, p.seat]),
  [
    [1, 1],
    [2, 0],
  ],
);
// Match the 125 ms tolerance between qualifying samples in field-routes/observe.mjs.
// A single invisible frame at high refresh need not end the observation.
for (const gap of [100, 125, 126]) {
  const follow = visitedContacts(posts);
  const sample = (elapsedMs: number, visibility = 0.02) =>
    follow({ elapsedMs, player, ended: false, enemies: [{ ...guard('a', -120), visibility }] });
  for (const t of [0, 50, 100, 150]) assert.equal(sample(t), undefined);
  assert.equal(sample(200, 0.019), undefined);
  for (const t of [150 + gap, 300, 350]) assert.equal(sample(t), undefined);
  const at400 = sample(400);
  if (gap <= 125) assert.equal(at400?.[0]?.kind, 'read');
  else {
    assert.equal(at400, undefined);
    for (const t of [500, 600, 675]) assert.equal(sample(t), undefined);
    assert.equal(sample(676)?.[0]?.kind, 'read');
  }
}
const disconnected = visitedContacts(posts);
for (let t = 0; t <= 1000; t += 100) {
  const actor = guard('a', -120);
  if (t === 200) actor.visibility = 0.019;
  if (t === 500) actor.position.x = 120;
  if (t === 800) actor.position.x = -206;
  assert.equal(disconnected({ elapsedMs: t, player, ended: false, enemies: [actor] }), undefined);
}
assert.equal(disconnected({ elapsedMs: 1100, player, ended: true, enemies: [a, b] }), undefined);
console.log('核对看清、诱饵、近身、帧复用和试玩轨迹上的对应位置。');
