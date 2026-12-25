/** Audit the routes used by the actual workshop, including all inherited
 * items. With --dist, also compare what the built site serves, byte for byte. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { animated, digest, subjects, wearable } from '../outfit/archive.mjs';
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
const book = readFileSync('docs/art/outfit/index.html', 'utf8');
const entries = JSON.parse(book.split('<script type="application/json" id="data">')[1].split('</script>')[0]);
const folio = new Map(entries.map((row) => [row[0], row]));
for (const base of bases) {
  const entry = outfitModels.get(base.id),
    page = folio.get(base.id);
  assert.deepEqual([entry.name, entry.section], [base.name, category(base)]);
  assert.deepEqual(page.slice(1, 4), [base.name, category(base), isWeapon(base) ? '武器' : '防具']);
  if (!isWeapon(base) && base.legacy_name) {
    assert.equal(entry.archiveName, base.legacy_name);
    assert.ok(page[5].includes(base.legacy_name));
  }
}
if (checkDist) {
  compare('docs/art/outfit/index.html');
  const root = 'docs/qa/artifacts/arsenal';
  compare(root + '/index.html');
  compare(root + '/weapons.mp4');
  for (const base of bases.filter(isWeapon))
    for (const view of ['field', 'impact', 'miss']) compare(root + '/field/' + base.id + '-' + view + '.webp');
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
  for (const name of names)
    assert.ok(
      group.some((s) => s.stage === name),
      model + ' ' + name,
    );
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
