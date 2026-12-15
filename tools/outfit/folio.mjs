/** Build an offline contact book directly from the *published* workshop records.
 * Review images, turnarounds and animations stay at their canonical paths. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { rows, subjects, archive, digest, readDrawings } from './archive.mjs';
import { bones } from './keeper.mjs';

const byId = (path, key = 'id') => new Map(rows(path).map(v => [v[key], v]));
const apparel = byId('apparel'), weapons = byId('weapons'), qualities = byId('weapon-qualities');
const catalog = byId('contaminant-items','item_id'), skills = byId('contaminant-abilities','family_id');
const legacy = byId('contaminants');
const ranks = new Map([...qualities.values()].map(q => [q.quality_rank, q.display_name]));
const labels = {mask:'面罩', coat:'防护服', bar:'撬棍', sealed:'未鉴定外壳', legacy:'旧藏'};
const book = 'docs/art/outfit/index.html';
const path = 'docs/art/workshop';
// In-progress designs must not silently replace the drawings of a published GLB.
const published = new Map();
for (const file of readdirSync(path)) {
  const m = /^outfit-([a-z_0-9]+)-review-(\d+)$/.exec(file);
  if (!m) continue;
  const [, id, rev] = m;
  if (Number(rev) > Number(published.get(id) ?? 0)) published.set(id, rev);
}

function describe({id, name, group, detail}) {
  const type = labels[group];
  if (apparel.has(id)) {
    const d = apparel.get(id);
    const stats = [
      ['抗污',d.pollution_resistance,'%'], ['减伤',d.guard_percent,'%'],
      ['视距',d.sight_percent,'%'], ['容量',Number(d.capacity_tenths)/10,''],
    ].filter(([,n]) => Number(n)).map(([label,n,unit]) => label + ' +' + n + unit);
    return [type, ranks.get(d.rank), stats.join('　') + '　重量 ' + Number(d.weight_tenths)/10, detail];
  }
  if (weapons.has(id)) {
    const d = weapons.get(id), q = qualities.get(d.quality_id);
    const fx = {standard:'琥珀火星',light:'冰蓝拖光',resistant:'绿青晶屑'}[d.variant_id];
    const speed = Number(d.attack_speed_multiplier) > 1 ? '　攻速 ×' + d.attack_speed_multiplier : '';
    const resistance = Number(d.pollution_resistance) ? '　抗污 +' + d.pollution_resistance + '%' : '';
    return [type, q.display_name + ' · ' + fx, '伤害 ' + q.damage_min + '–' + q.damage_max + '　耐久 ' + q.max_uses + speed + resistance + '　重量 ' + Number(d.weight_tenths)/10, detail];
  }
  if (catalog.has(id)) {
    const item = catalog.get(id), skill = skills.get(item.family_id);
    if (item.item_class === 'inert') return ['藏品','提灯挂饰','揭晓后解锁挂饰，原件留在库中。',detail];
    const passive = skill.slot === 'passive';
    const tag = (passive ? '被动' : '主动') + ' · ' + skill.display_role;
    return [item.item_class === 'weak' ? '弱效污染物' : '核心污染物', tag, item.short_effect, detail];
  }
  if (group === 'sealed') return [type,'供奉前','同一种外壳可以藏着不同物件。供奉成熟后，内物才会显露。',detail];
  const d = legacy.get(id);
  assert.equal(d.display_name_tool, name);
  return [type, d.tool_type === 'passive' ? '被动' : '主动', d.summary_tool, detail];
}

function model(file) {
  const data = readFileSync(file);
  assert.equal(data.readUInt32LE(0),0x46546c67,file);
  assert.equal(data.readUInt32LE(8),data.length,file);
  const gltf = JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  assert(gltf.meshes?.length,file);
  return gltf;
}

let count = 0;
const entries = subjects.map(item => {
  const {id, name, group} = item;
  const fit = group === 'mask' || group === 'coat';
  const rev = published.get(id);
  assert(rev,id+' 缺少成品');
  const body = JSON.parse(readFileSync(join(archive(id,'body',rev),'record.json'),'utf8'));
  const art = body.sourceArt;
  // The first series predates explicit links. All drawings were revision 01.
  if (art) assert.deepEqual(readDrawings(id,art.concept.dir,art.views.dir),art,id+' 设计稿发生变动');
  else assert.equal(rev,'01',id+' 素模未记录设计稿来源');
  const from = (s,f) => join(art?.[s] ? join(path,art[s].dir) : archive(id,s,rev), f);
  const files = (s,f) => readFileSync(from(s,f));
  const sequence = ['concept','views','body',...(fit ? ['rig','animation'] : []),'surface','review'];
  const versions = Object.fromEntries([...sequence].sort().map(s => [s,art?.[s] ?
    art[s].files.map(f=>art[s].dir+'/'+f) : rev]));
  let previous = '';
  for (const step of sequence) {
    const r = JSON.parse(files(step,'record.json'));
    assert.equal(r.model,'outfit/'+id);
    assert.equal(r.stage,step);
    assert(r.date >= previous,id+' 工序时间错误 '+step);
    previous = r.date;
    for (const {file} of r.files) {
      if (file.endsWith('.glb')) {
        const g = model(from(step,file));
        if (fit && step !== 'body') assert.deepEqual(g.skins[0].joints.map(j => g.nodes[j].name), bones);
        if (step === 'animation') assert.equal(g.animations.length,4);
      } else assert(files(step,file).length > 0);
    }
    count++;
  }
  const live = digest(readFileSync('public/outfit/'+id+'.glb'));
  for (const step of ['surface','review']) assert.equal(digest(files(step,step+'.glb')),live,id);
  assert.equal(digest(files('review','icon.webp')),digest(readFileSync('public/outfit/icons/'+id+'.webp')),id);
  return [id,name,...describe(item),versions];
});
assert.equal(new Set(entries.map(e=>e[0])).size,entries.length);
const text = readFileSync(book,'utf8');
const rowsText = entries.map(e=>JSON.stringify(e).replaceAll('<','\\u003c')).join(',\n');
const marker = /(<script type="application\/json" id="data">)[\s\S]*?(<\/script>)/;
assert(marker.test(text));
const built = text.replace(marker,(_,start,end) => start+'[\n'+rowsText+'\n]'+end);
if (built !== text) writeFileSync(book,built);
console.log('核对完成 · '+entries.length+' 个模型 · '+count+' 道工序 · '+book);
