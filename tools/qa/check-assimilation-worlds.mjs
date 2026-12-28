// Offline arithmetic checks for the design note. No game startup or save access.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const page = read('docs/design-notes/assimilation-worlds.html');
const script = page.match(/<script id="rules">([\s\S]*?)<\/script>/);
assert.ok(script, '试算页缺少计算规则');
const { measure, choices, sample } = runInNewContext(script[1] + '\n({measure, choices, sample})');
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' ≠ ' + b);
const add = a => a.reduce((total, v) => total + v, 0);
const count = (rows, condition) => rows.filter(condition).length;
const median = xs => {
  xs.sort((a,b) => a-b);
  return (xs[Math.floor((xs.length-1)/2)] + xs[Math.floor(xs.length/2)]) / 2;
};

// Each integer composition and each possible destination. The grade is irrelevant to matching.
let cases = 0;
for (let i = 0; i <= 100; i++) {
  for (let j = 0; j <= 100-i; j++) {
    for (let k = 0; k <= 100-i-j; k++) {
      const body = [i,j,k];
      for (let w = 0; w < 3; w++) {
        const m = measure(body, w, w, 100, 0);
        assert.equal(m.H, body[w]);
        assert.equal(m.E, i+j+k-body[w]);
        close(m.vision, .55+.0035*m.H);
        close(m.perception, 1-.006*m.H);
        close(m.rate, 1+(i+j+k-body[w])/200);
        assert.equal(m.end, 100);
        cases++;
      }
    }
  }
}
assert.equal(cases, 530553);
for (const grade of [0,1,2]) {
  const m = measure([.4,12.5,7.5], 0, grade, 0, 0);
  close(m.H, .4);
  close(m.E, 20);
  close(m.vision, 1);
  close(m.rate, 1.1);
}
for (const [body,trip,broken,ids] of [
  [[0,0,0],'none',false,'keep'],
  [[6,0,0],'first',false,'keep,accept,broad'],
  [[0,10,0],'one',false,'keep,heal,broad'],
  [[10,20,0],'two',true,'keep,accept'],
  [[50,50,0],'two',false,'keep,heal,heal,broad'],
  [[100,0,0],'none',true,'keep'],
]) {
  assert.equal(choices(body,0,trip,broken).map(x => x.id).join(),ids);
}
for (const body of [[.4,0,0],[15,0,0],[10,2.8,3],[20,20,20],[99.9,0,0],[30,60,10]]) {
  for (const trip of ['one','two']) {
    for (const action of choices(body,1,trip,false)) {
      const { id, a, target } = action;
      assert.ok(a.every(n => n>=0) && add(a)<=100+1e-9);
      const total = add(body);
      body.forEach((n,i) => {
        if (id==='broad') close(a[i], n*Math.max(0,1-15/total));
        else if (id==='heal' && i===target) close(a[i],Math.max(0,n-(trip==='one'?3:6)));
        else if (id==='accept' && i===1) close(a[i],n+Math.min(6,100-total));
        else close(a[i],n);
      });
    }
  }
}
console.log('来源判定通过', cases, '组。小数、疗愈、满额和免伤归返通过。');

// Sensitivity only. Keep paid actions fixed and do not infer survival, path or chase changes.
const rows = read('docs/qa/artifacts/keeper-field/grade-runs.jsonl').trim().split(/\r?\n/).map(JSON.parse);
assert.equal(rows.length,270);
function secondSite(r) {
  const sites = new Set();
  let chased = false;
  for (const [time,kind,id] of r.events) {
    if (kind==='追击') chased = true;
    if (kind==='脱身') chased = false;
    if (kind==='取到') sites.add(id);
    if (sites.size===2) return {chased, remaining:(r.end.ms-time)/1000};
  }
}
for (const r of rows) {
  close(15+r.totals.paid,r.end.poll,.005);
  assert.equal(r.totals.saturatedMs,0);
  assert.ok(r.totals.paid>0 && r.pace.pursuitMs>0);
  assert.ok(r.collected.length>=1);
  assert.equal(Boolean(secondSite(r)),new Set(r.collected).size>=2);
}
assert.equal(count(rows,r => secondSite(r) && r.settled>0 && r.reason==='extract'),167);
assert.equal(Math.max(...rows.map(r=>r.settled)),3);
assert.equal(count(rows,r=>r.options.route==='avoid' && r.totals.hits===0),90);
assert.equal(count(rows,r=>r.options.route==='return' && r.settled===1),90);
const levels = [0,12,30,54,60,100];
const expected = [
  ['low',    [27,29,0,30,9.65,9],    ['0/0','0/0','0/0','0/0','0/0','0/0'],5.26],
  ['medium', [30,30,0,44,17.75,22],  ['1/0','2/0','4/0','17/0','19/0','29/2'],9.05],
  ['severe', [27,30,0,38,21.07,28],  ['15/0','21/0','23/1','34/5','37/8','53/21'],12.56],
];
for (const [index,[grade,entry,pressure,medianCost]] of expected.entries()) {
  const group = rows.filter(r => r.grade===grade);
  assert.equal(group.length,90);
  const events = group.map(secondSite).filter(Boolean);
  const routes = ['attack','avoid','return'].map(route=>group.filter(r=>r.options.route===route));
  const actualEntry = [
    ...routes.map(route => count(route,secondSite)), count(events,x=>x.chased),
    +median(events.map(x=>x.remaining)).toFixed(2),count(group,r=>r.totals.cancelled>0),
  ];
  assert.deepEqual(actualEntry,entry);
  const end = (r,E) => measure([0,E,0],0,index,15,r.totals.paid).end;
  const actual = levels.map(E=>[75,100].map(p=>count(group,r=>end(r,E)>=p)).join('/'));
  assert.deepEqual(actual,pressure);
  close(median(group.map(r=>end(r,60)-end(r,0))), medianCost,.005);
  if (grade==='severe') {
    assert.equal(count(group,r=>r.end.hp<100),89);
    assert.deepEqual(routes.map(route=>count(route,r=>end(r,60)>=75)),[28,4,5]);
  }
  console.log(grade,'第二处与中断',actualEntry,'按异源点数',levels.join(','),'试算 75/100',actual);
}
const trip = rows.find(r => r.world==='ruptured-film' && r.grade==='severe' &&
  r.requested===49 && r.options.route==='attack');
close(sample,trip.totals.paid,.00005);
const compare = mode => choices([60,0,30],0,mode,false).map(x =>
  measure(x.a,2,2,15,trip.totals.paid));
const result = compare('two');
assert.deepEqual(Array.from(result,m=>[m.end,m.sight,m.patrol].map(n=>+n.toFixed(2))),[
  [100,5.96,4.38],[100,5.96,4.38],[98.16,6.02,4.38],[100,5.77,4.57],[96.85,5.91,4.54],
]);
close(compare('one')[1].end,99.14,.005);
console.log('270 趟历史路线和破膜盆地种子 49 的对照结果通过。');
