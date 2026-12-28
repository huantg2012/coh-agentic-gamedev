// Recompute the conditional comparisons in the design review. No game or save access.
// --refresh replaces just the compact data block of the standalone page.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = new URL('../../docs/qa/artifacts/keeper-field/grade-runs.jsonl', import.meta.url);
const page = new URL('../../docs/design-notes/assimilation-pressure.html', import.meta.url);
const raw = readFileSync(source, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
assert.equal(raw.length, 270);
const ledger = raw.map(r => {
  assert.equal(r.totals.saturatedMs, 0);
  assert.ok(Math.abs(15 + r.totals.paid - r.end.poll) <= .005);
  assert.ok(r.swings.every(s => !s.hit.length || s.contact <= r.decision.ms));
  // Early snapshots retain two decimals. The final cost is available in full precision.
  const original = snapshot => snapshot ? Math.round((snapshot.poll - 15) * 100) / 100 : null;
  return [r.grade, r.options.route, original(r.decision), original(r.return), r.totals.paid];
});
const html = readFileSync(page,'utf8');
const block = /(<script id="ledger" type="application\/json">)([\s\S]*?)(<\/script>)/;
const model = html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const { analyze, project, radius, patrol } = runInNewContext(model+'\n({ analyze, project, radius, patrol })');
const hard = ledger.filter(([grade, route]) => grade === 'severe' && route === 'attack');
const stages = result => Array.from(result.stages, x=>[x.n,x.high,x.full]);
const a = analyze(ledger,0,60,70,6);
const b = analyze(hard,0,60,70,6);
assert.deepEqual(stages(a), [[270,0,0],[267,29,0],[270,56,8]]);
assert.deepEqual(stages(b), [[30,0,0],[28,23,0],[30,28,8]]);
assert.equal(a.late,8);
assert.equal(b.late,8);
assert.equal(a.avoided,3);
assert.equal(a.fixed,264);
assert.equal(a.cured,1);
assert.equal(analyze(ledger,0,60,70,3).cured,0);
assert.equal(analyze(ledger,0,60,70,9).cured,58);
assert.equal(analyze(ledger,0,60,70,12).cured,104);
assert.equal(analyze(hard,0,60,40,6).stages[2].full,21);
assert.equal(analyze(hard,0,0,40,6).stages[2].full,2);
assert.equal(analyze(ledger,0,100,70,6).stages[0].high,0);
assert.equal(analyze(ledger,0,100,70,6).stages[2].full,23);
const mixed = analyze(ledger,20,40,70,6);
assert.equal(mixed.further,270);
assert.equal(mixed.gain.toFixed(2),'0.10');
assert.equal(mixed.extra.toFixed(2),'5.95');
assert.ok(radius('severe',0,100)<patrol('severe',0));
assert.ok(radius('severe',6,100)>patrol('severe',6));
const early = raw.filter(r=>project(r.totals.paid,60,15)===100);
const seconds = early.reduce((s,r)=>s+(r.end.ms-r.return.ms)/1000,0);
assert.ok(seconds<60);
const example = raw.find(r=>r.grade==='severe' && r.world==='ruptured-film' &&
  r.options.route==='attack' && r.requested===49);
assert.equal(project(example.totals.paid,54,15).toFixed(2),'98.16');
assert.equal(project(example.totals.paid,60,13).toFixed(2),'98.12');
if (process.argv.includes('--refresh')) {
  const data = '[\n'+ledger.map(row=>JSON.stringify(row)).join(',\n')+'\n]';
  writeFileSync(page,html.replace(block,(_,open,old,close)=>open+'\n'+data+'\n'+close));
}
assert.deepEqual(JSON.parse(readFileSync(page,'utf8').match(block)[2]),ledger);
console.log('270 趟记录一致。三个阶段的样本量、达到 75 和满污的趟数',stages(a));
console.log('重档接战',stages(b),'8 趟满污行程从返程到结束合计',seconds.toFixed(3),'秒。');
console.log('终点污染更低的趟数，修复',a.fixed,'定向',a.cured,'相同',ledger.length-a.fixed-a.cured);
console.log('三地各 20 点时，终点理论视距优于未同化的行程',mixed.further,'趟。');
