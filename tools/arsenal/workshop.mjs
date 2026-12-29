/** Audit the routes used by the actual workshop, including all inherited
 * items. With --dist, also compare what the built site serves, byte for byte. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { animated, archive, digest, readDrawings, subjects, wearable } from '../outfit/archive.mjs';
import { bones } from '../outfit/keeper.mjs';
import { verifyStored } from '../outfit/dye/candidate.mjs';
import { bases, category, isWeapon } from '../../src/systems/arsenal/catalog.ts';
import { outfitModels, outfitAsset, outfitIcon } from '../../src/systems/outfit/catalog.ts';
import { workflow } from '../../src/dev/showroom/workflow.ts';

const root = 'docs/art/workshop';
const checkDist = process.argv.includes('--dist');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const published = new Set(checkDist ? json('dist/showroom-models.json').map((x) => x.path) : []);
const rows = checkDist ? json('dist/showroom-workshop.json') : [];
const releases = new Map();
const catalogSet = new Set(subjects.map((x) => x.id));
assert.equal(catalogSet.size, subjects.length);
assert.deepEqual(new Set(outfitModels.keys()), catalogSet);
for (const base of bases) {
  const entry = outfitModels.get(base.id);
  assert.deepEqual([entry.name, entry.section], [base.name, category(base)]);
  if (!isWeapon(base) && base.legacy_name) assert.equal(entry.archiveName, base.legacy_name);
}
for (const [folder, suffix] of [
  ['public/outfit', '.glb'],
  ['public/outfit/icons', '.webp'],
]) {
  const actual = new Set(
    readdirSync(folder)
      .filter((f) => f.endsWith(suffix))
      .map((f) => f.slice(0, -suffix.length)),
  );
  assert.deepEqual(actual, catalogSet, folder + ' 中出现没有工坊档案的物件，或成品不全');
}
const steps = new Map();
for (const f of readdirSync(root, { withFileTypes: true })) {
  if (!f.isDirectory() || !existsSync(join(root, f.name, 'record.json'))) continue;
  const meta = json(join(root, f.name, 'record.json'));
  if (!meta.model?.startsWith('outfit/')) continue;
  const group = steps.get(meta.model) ?? [];
  group.push({ ...meta, id: f.name });
  steps.set(meta.model, group);
  if (checkDist) {
    const row = rows.find((r) => r.id === f.name);
    assert.equal(row?.model, meta.model);
    assert.equal(row?.stage, meta.stage);
    for (const { file } of meta.files) compare(join(root, f.name, file));
  }
}
function compare(path, source = path) {
  assert.equal(digest(readFileSync('dist/' + path)), digest(readFileSync(source)), path);
}

// Only numbered reviews publish a model. Later drafts and uploaded drawings
// must not change which files back the current in-game equipment.
function checkEdition(item, group, sequence) {
  const { id } = item;
  const records = new Map(group.map((record) => [join(root, record.id), record]));
  for(const row of group){
    if(row.stage==='surface' && row.inspection)verifyStored(item,row.id.split('-').at(-1));
  }
  const review = group
    .filter((r) => r.stage === 'review')
    .map((r) => /^outfit-[a-z_0-9]+-review-(\d+)$/.exec(r.id)?.[1])
    .filter(Boolean)
    .sort((a, b) => Number(b) - Number(a))[0];
  assert(review, id + ' 缺少成品');
  const near = records.get(archive(id, 'review', review)).nearSource;
  const version = near?.review ?? review;
  const body = records.get(archive(id, 'body', version));
  assert(body, id + ' 缺少对应的素模');
  const art = body.sourceArt;
  if (art) assert.deepEqual(readDrawings(id, art.concept.dir, art.views.dir), art, id + ' 设计稿发生变动');
  else assert.equal(version, '01', id + ' 素模未记录设计稿来源');
  const dir = (stage) => art?.[stage] ? join(root, art[stage].dir) : archive(id, stage, stage === 'review' ? review : version);
  const bytes = (stage, file) => readFileSync(join(dir(stage), file));
  if (near) {
    assert(Number(version) < Number(review), id);
    assert.equal(digest(bytes('review', 'review.glb')), near.model, id);
    assert.equal(digest(bytes('animation', 'animation.glb')), near.animation, id);
    assert.equal(digest(bytes('rig', 'rig.glb')), near.rig, id);
    for (const file of ['review.glb', 'review.webp', 'icon.webp'])
      assert.equal(digest(readFileSync(join(archive(id, 'review', version), file))), digest(bytes('review', file)), id);
    assert(bytes('review', 'first-person.webp').length > 0, id);
  } else if (item.grade && ['weapon', 'coat', 'wrist', 'hand'].includes(item.group)) {
    assert(bytes('animation', 'first-person.webp').length > 0, id);
  }
  let previous = '';
  for (const stage of sequence) {
    const record = records.get(dir(stage));
    assert.equal(record?.stage, stage, dir(stage));
    assert(record.date >= previous, id + ' 工序时间错误 ' + stage);
    previous = record.date;
    for (const { file } of record.files) {
      const data = bytes(stage, file);
      const path = join(dir(stage), file);
      assert(data.length > 0, path);
      if (!file.endsWith('.glb')) continue;
      assert.equal(data.readUInt32LE(0), 0x46546c67, path);
      assert.equal(data.readUInt32LE(8), data.length, path);
      const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
      assert(gltf.meshes?.length, path);
      if ((wearable(item) && stage !== 'body') || stage === 'rig' || stage === 'animation')
        assert.deepEqual(gltf.skins[0].joints.map((j) => gltf.nodes[j].name), bones, path);
      if (stage === 'animation') assert.equal(gltf.animations.length, 4, path);
    }
  }
  const live = digest(readFileSync('public/' + outfitAsset(id)));
  for (const stage of ['surface', 'review']) assert.equal(digest(bytes(stage, stage + '.glb')), live, id);
  assert.equal(digest(bytes('review', 'icon.webp')), digest(readFileSync('public' + outfitIcon(id))), id);
}

for (const item of subjects) {
  const { id } = item,
    model = 'outfit/' + id,
    entry = outfitModels.get(id);
  assert.equal(entry.workshopKind, wearable(item) ? 'apparel' : item.kind === 'weapon' ? 'weapon' : undefined, model);
  const group = steps.get(model);
  assert.ok(group?.length, model);
  const route = workflow(
    { id: model, group: '装备', animated: !!entry.workshopKind, workshopKind: entry.workshopKind },
    group,
  );
  const names = route.sequence.map((s) => s[0]);
  assert.deepEqual(
    names,
    ['concept', 'views', 'body', ...(animated(item) ? ['rig', 'animation'] : []), 'surface', 'review'],
    model,
  );
  checkEdition(item, group, names);
  if (item.kind === 'weapon') {
    assert.equal(route.name, '手持武器');
    assert.ok(
      group.some(
        (r) =>
          (r.stage === 'review' || r.stage === 'animation') && r.files.some((f) => f.file === 'first-person.webp'),
      ),
      model,
    );
  }
  if (checkDist) {
    assert.ok(published.has(outfitAsset(id)), model);
    compare(outfitAsset(id), 'public/' + outfitAsset(id));
    compare(outfitIcon(id).slice(1), 'public' + outfitIcon(id));
  }
  releases.set(id, group.length);
}
console.log(
  '工坊界面与归档一致 · ' +
    releases.size +
    ' 件行装 · ' +
    Array.from(releases.values()).reduce((a, b) => a + b, 0) +
    ' 条历史记录' +
    (checkDist ? ' · 正式包全部素材一致' : ''),
);
