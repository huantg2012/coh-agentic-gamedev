/** The Vite test server resolves the same TS entry points and GLBs as play.
 * There is no save, scene, or harness animation loop running in this tab. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archive, digest, editions } from '../archive.mjs';

export async function checkDyePerformance({page, goto, ev}) {
  const dir = process.env.ARSENAL_PROOFS;
  const rounds = Number(process.env.OUTFIT_BENCH_ROUNDS || 24);
  assert(Number.isInteger(rounds) && rounds > 0 && rounds <= 100);
  const repeats = Number(process.env.OUTFIT_BENCH_REPEATS || 5);
  assert(Number.isInteger(repeats) && repeats > 0 && repeats <= 15 && repeats % 2 === 1);
  // Keep two independent loader keys and the same attack pose. Route both
  // to the requested grade so the only variable is the edited weapon GLB.
  const sample = process.env.OUTFIT_BENCH_SAMPLE;
  const item = sample && editions.find(e => e.id===sample && e.kind==='weapon');
  const hits = new Set();
  let comparison;
  if(sample){
    assert(item, '请指定在用分级武器的完整编号');
    const root = process.env.OUTFIT_PROOFS || join(tmpdir(),'coh-outfit-proof');
    const revision=process.env.OUTFIT_BENCH_REVISION;
    if(revision)assert(/^\d{2,}$/.test(revision),'请指定完整材质档案版本号');
    const baseline = readFileSync(revision?join(archive(sample,'surface',revision),'surface.glb'):'public/outfit/'+sample+'.glb');
    const candidate = readFileSync(join(root,sample,'surface.glb'));
    comparison = {id:sample, revision, baseline:digest(baseline), candidate:digest(candidate)};
    assert.notEqual(comparison.baseline,comparison.candidate,'两次加载的模型相同');
    for(const [id,body] of [[item.patternId,baseline],[sample,candidate]]){
      await page.route('**/outfit/'+id+'.glb',route=>{
        hits.add(id);
        return route.fulfill({contentType:'model/gltf-binary',body});
      });
    }
  }
  const grades = item ? [item.grade] : (process.env.OUTFIT_BENCH_GRADES || '4').split(',').map(Number);
  assert(grades.every(g => [1,2,3,4].includes(g)));
  const sets = item ? [{weapon:item.patternId}] : [
    { weapon:'crowbar',head:'head_steel',coat:'coat_canvas',hand:'hand_gauntlet' },
    { weapon:'long_spear',head:'head_brim',mask:'mask_range',coat:'coat_pilot',wrist:'wrist_dial',
      hand:'hand_leather',waist:'waist_pouch',leg:'leg_knee',foot:'foot_rain' },
    { weapon:'claw_hammer',coat:'coat_frame',wrist:'wrist_elbow',hand:'hand_mesh',waist:'waist_apron' },
    { weapon:'machete',head:'head_lamp',mask:'mask_filter',coat:'coat_shoulder',wrist:'wrist_spool',
      hand:'hand_rubber',waist:'waist_belt',leg:'leg_hide',foot:'foot_iron' },
  ];
  const reports = [];
  const failures = [];
  page.on('console', msg => { if (/未能装配|GL_INVALID|GL_OUT_OF_MEMORY/.test(msg.text())) failures.push(msg.text()); });
  await page.route('**/dye-bench', route => route.fulfill({ contentType:'text/html', body:'<!doctype html><link rel="icon" href="data:,"><body></body>' }));
  for (const parts of sets) {
    if (process.env.OUTFIT_BENCH_SET && parts.weapon !== process.env.OUTFIT_BENCH_SET) continue;
    for (const rank of grades) for (const mode of ['hands','outfit']) {
      hits.clear();
      await goto('dye-bench');
      const result = await ev(async ({parts,mode,rounds,rank,repeats}) => {
        const {measure} = await import('/tools/outfit/dye/comparison.ts');
        return measure(parts,mode,rounds,rank,repeats);
      }, {parts,mode,rounds,rank,repeats});
      const {photos, ...metrics} = result;
      if(item){
        assert.deepEqual(hits, new Set([item.patternId, sample]));
        metrics.comparison=comparison;
      }
      assert.deepEqual(failures, []);
      assert.equal(metrics.extraRequests.length, 0, JSON.stringify(metrics.extraRequests));
      for (const key of ['calls','triangles','programs','materials','textures','geometries']) {
        assert.ok(metrics.after[key] <= metrics.before[key], key+' '+JSON.stringify(metrics));
      }
      assert(metrics.before.calls > 0 && (item || metrics.before.triangles > metrics.after.triangles));
      reports.push(metrics);
      console.log(JSON.stringify(metrics));
      if (dir) for(const [key, photo] of Object.entries(photos))
        writeFileSync(join(dir, 'dye-bench-'+parts.weapon+'-'+mode+'-'+key+'.png'), Buffer.from(photo.split(',')[1], 'base64'));
    }
  }
  assert(reports.length);
  if (dir) writeFileSync(join(dir, 'dye-bench.json'), JSON.stringify(reports,null,2)+'\n');
  // Preserve the pooled percentiles and each paired observation. A single
  // scheduling pause must not decide a tail measurement for a whole kit.
  for (const {parts,mode,rank,before,after,pairedDelta} of reports) {
    for (const key of ['p50','p95']) {
      const msg = parts.weapon+' d'+rank+' '+mode+' '+key+' '+before[key]+' → '+after[key]+' ms';
      assert(pairedDelta[key] <= .1, msg + ', paired median +' + pairedDelta[key] + ' ms');
    }
  }
}
