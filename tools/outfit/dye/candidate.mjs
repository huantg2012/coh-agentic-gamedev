/** Offline acceptance of one graded weapon. Keep all evidence with the existing
 * body/surface revisions. A surface can be promoted from a fresh checkout. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { archive, digest, readDrawings, save } from '../archive.mjs';
import { briefs } from './briefs.mjs';

const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const stamp = (value) => digest(JSON.stringify(value));
const fields = ['outline', 'structure', 'transition', 'surface', 'preserve'];
const required = {
  body: ['body.glb', 'form.webp'],
  rig: ['rig.glb'],
  animation: ['animation.glb', 'worn.webp', 'first-person.webp'],
  surface: ['surface.glb', 'detail.webp', 'grades.webp', 'review.webp', 'icon.webp'],
};
const liveFile = (id) => 'public/outfit/' + id + '.glb';
function finishSource(id, version) {
  assert(/^\d{2,}$/.test(version));
  return digest(readFileSync(join(archive(id, 'surface', version), 'surface.glb')));
}

export function direction(id) {
  const brief = briefs[id];
  assert(brief && fields.every((key) => brief[key]?.trim()), id + ' 先按原画和三视图编写五项造型要求');
  return brief;
}
export function verifyEvidence(id, study, get) {
  const captures = JSON.parse(get('captures.json'));
  assert.deepEqual(captures.meshes, study.meshes, id + ' 请重拍持握、转面与图标');
  for (const f of ['review.webp', 'icon.webp', 'worn.webp', 'first-person.webp'])
    assert.equal(captures.hashes[f], digest(get(f)), id + ' 照片与实物不一致 ' + f);
  const proof = JSON.parse(get('evidence.json'));
  const previous = study.brief?.finishFrom;
  if (previous) {
    assert.equal(proof.reference, finishSource(id, previous), '对照试样有变动，请重拍');
    assert.equal(proof.finish, digest(get('finish.webp')), '材质对照图有变动，请重拍');
    if (study.brief.series) {
      assert.equal(proof.finish, proof.detail, id + ' 同版对照图不一致');
      assert.equal(proof.series?.[Number(id.at(-1)) - 1], proof.surface, id + ' 四档图引用错误');
    }
  }
  assert.deepEqual(proof.sourceArt, study.sourceArt, id + ' 画稿变动，请重拍');
  for (const name of ['form', 'detail', 'grades', 'body', 'surface']) {
    const ext = ['body', 'surface'].includes(name) ? '.glb' : '.webp';
    assert.equal(proof[name], digest(get(name + ext)), name + ' 与摄影底稿不符');
  }
  assert.equal(proof.baseline, digest(readFileSync(liveFile(id))), id + ' 对比使用的正式版已更换');
}

// Match the precise files inspected, including the pictures seen by the
// independent reviewer. Never count a photographer's success as art approval.
function provenance(item, study, get) {
  const media = Object.fromEntries(
    Object.values(required)
      .flat()
      .map((f) => [f, digest(get(f))]),
  );
  for (const [stage, hash] of Object.entries(study.meshes))
    assert.equal(media[stage + '.glb'], hash, item.id + ' 请重新检查 ' + stage);
  const brief = direction(item.id);
  if (brief.finishFrom) media['finish.webp'] = digest(get('finish.webp'));
  return {
    id: item.id,
    sourceArt: study.sourceArt,
    brief,
    ...(brief.finishFrom && { reference: finishSource(item.id, brief.finishFrom) }),
    media,
    baseline: digest(readFileSync(liveFile(item.id))),
  };
}

export function checkReview(report, key) {
  assert.equal(report.fingerprint, key, '实物、设计或验收照片发生变化，须重新进行独立评审');
  assert(report.reviewer?.trim() && report.decision === 'pass', '独立评审没有通过');
  for (const field of fields)
    assert(typeof report[field] === 'string' && report[field].trim(), '缺少独立观察记录 ' + field);
}

// Recheck the archived files, even on a clean checkout with no working proofs.
// Do not compare old studies to the latest live GLB or a later art direction.
export function verifyStored(item, revision) {
  const { id } = item;
  const surface = archive(id, 'surface', revision);
  const row = json(join(surface, 'record.json'));
  assert(row.model === 'outfit/' + id && row.stage === 'surface' && row.inspection, id + ' 试样缺少检查记录');
  const { record, review, budget, geometry } = row.inspection;
  assert.equal(record.id, id);
  checkReview(review, stamp(record));
  const body = json(join(archive(id, 'body', revision), 'record.json'));
  assert.deepEqual(record.brief, body.brief);
  assert.deepEqual(record.sourceArt, body.sourceArt);
  assert.deepEqual(readDrawings(id, body.sourceArt.concept.dir, body.sourceArt.views.dir), body.sourceArt);
  for (const [step, files] of Object.entries(required)) {
    for (const file of files) {
      const bytes = readFileSync(join(archive(id, step, revision), file));
      assert.equal(digest(bytes), record.media[file], id + ' 归档实物或照片变动 ' + file);
      if (file === 'surface.glb') assert.equal(bytes.length, budget.bytes);
    }
  }
  for (const file of ['form.webp', 'first-person.webp'])
    assert.equal(digest(readFileSync(join(surface, file))), record.media[file]);
  if (record.brief.finishFrom) {
    const comparison = record.brief.series ? 'detail.webp' : 'finish.webp';
    assert.equal(digest(readFileSync(join(surface, comparison))), record.media['finish.webp']);
    assert.equal(finishSource(id, record.brief.finishFrom), record.reference);
    assert.equal(budget.finish.ref, record.brief.finishFrom);
    assert(budget.bytes <= budget.finish.limit);
  }
  assert(geometry.measurements.length && geometry.measurements.every((m) => m.current.ok), id + ' 缺少实物检查');
  for (const key of ['vertices', 'triangles', 'draws', 'bytes', 'images'])
    assert(budget[key] <= budget.limit[key], id + ' 超出同档预算 ' + key);
  return row;
}

function motion(item, out) {
  const programs = ['check-grips'];
  if (['棍', '矛', '刀'].includes(item.type)) programs.push('club-contact');
  for (const name of programs) {
    execFileSync(process.execPath, ['--import', 'tsx', 'tools/arsenal/' + name + '.mjs', item.patternId], {
      stdio: 'inherit',
      env: { ...process.env, OUTFIT_PROOFS: out, ARSENAL_DYE: String(item.grade), OUTFIT_GRIP_PROOF: '1' },
    });
  }
  return programs;
}

async function inspect(item, get) {
  const { inspectWeapon, tests } = await import('./inspect.mjs');
  const { id } = item;
  if (briefs[id]?.materialOnly) {
    const ref = briefs[id].finishFrom;
    const measurements = ['body', 'rig', 'animation'].map((stage) => {
      const file = stage + '.glb';
      const actual = digest(get(file));
      const prior = digest(readFileSync(join(archive(id, stage, ref), file)));
      assert.equal(actual, prior, id + ' 材质修订改变了 ' + stage);
      return { name: stage, current: { ok: actual === prior, digest: actual }, prior: { digest: prior } };
    });
    return { reference: ref, measurements };
  }
  assert(tests[id]?.length, id + ' 缺少独立于建模器的检查位置');
  const result = inspectWeapon(id, get('surface.glb'), readFileSync(liveFile(id)), { tests: tests[id] });
  assert.deepEqual(result.errors, [], id + ' ' + result.errors.join('、'));
  return { tests: stamp(tests[id]), measurements: result.measurements };
}

export async function audit(item, study, dir, get, out) {
  verifyEvidence(item.id, study, get);
  const record = provenance(item, study, get);
  const geometry = await inspect(item, get);
  execFileSync(process.execPath, ['--import', 'tsx', 'tools/outfit/dye/check.mjs', '--proof', item.id], {
    stdio: 'inherit',
    env: { ...process.env, OUTFIT_PROOFS: out },
  });
  const checks = study.brief.materialOnly
    ? ['body', 'rig', 'animation'].map((s) => s + ':identical')
    : motion(item, out);
  const budget = JSON.parse(get('budget.json'));
  assert(budget.bake?.high && budget.bake.low, item.id + ' 缺少高模烘焙记录');
  const report = { record, geometry, checks, budget };
  writeFileSync(join(dir, 'inspection.json'), JSON.stringify(report, null, 2));
  console.log(item.id, '独立评审指纹', stamp(record));
}

export async function archiveSample(item, study, dir, get, revision) {
  verifyEvidence(item.id, study, get);
  const report = json(join(dir, 'inspection.json'));
  assert.deepEqual(report.record, provenance(item, study, get), '请重新运行 audit');
  assert.deepEqual(report.geometry, JSON.parse(JSON.stringify(await inspect(item, get))), '独立检查已更新');
  const review = json(join(dir, 'independent.json'));
  checkReview(review, stamp(report.record));
  const { id, name } = item;
  for (const stage of ['body', 'rig', 'animation'])
    for (const file of required[stage])
      assert.equal(
        digest(readFileSync(join(archive(id, stage, revision), file))),
        report.record.media[file],
        file + ' 留档不一致',
      );
  save(
    item,
    'surface',
    study.brief.finishFrom ? '材质试样' : '造型试样',
    direction(id).surface +
      (study.brief.series
        ? ' 侧光对照左为上版，右为本版。'
        : ' 本版仅供验收。切换到“当前模型”可与游戏正式版比较。'),
    [
      ['surface.glb', name + ' · 可旋转试样', get('surface.glb')],
      ...(study.brief.finishFrom && !study.brief.series
        ? [['finish.webp', '同造型 · 与 ' + study.brief.finishFrom + ' 版材质对照', get('finish.webp')]]
        : []),
      ['detail.webp', '正式版与试样 · 侧光近看', get('detail.webp')],
      ['form.webp', '结构设计与素模', get('form.webp')],
      ['grades.webp', '同款四档', get('grades.webp')],
      ['first-person.webp', '第一人称持握与出手', get('first-person.webp')],
      ['review.webp', '试样转面', get('review.webp')],
      ['icon.webp', '物品图', get('icon.webp')],
    ],
    revision,
    undefined,
    undefined,
    undefined,
    { inspection: { ...report, review } },
  );
}

// Check for stale sources before either an individual or a series release.
// This is read-only. A technical check cannot supply a producer's opinion.
export async function checkRelease(item, sourceArt, revision) {
  const { id } = item;
  assert(/^\d{2,}$/.test(revision), '请指定试样版本号');
  const surface = archive(id, 'surface', revision);
  const row = verifyStored(item, revision);
  const reviews = [
    ...row.reviews,
    ...readdirSync(surface)
      .filter((f) => /^review-[a-f0-9-]+\.json$/.test(f))
      .map((f) => json(join(surface, f))),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const draft = row.inspection;
  const get = (f) => {
    const stage =
      f === 'finish.webp' ? 'surface' : Object.keys(required).find((step) => required[step].includes(f));
    assert(stage);
    return readFileSync(
      join(archive(id, stage, revision), f === 'finish.webp' && draft.record.brief.series ? 'detail.webp' : f),
    );
  };
  const record = provenance(item, { sourceArt, meshes: {} }, get);
  assert.deepEqual(draft.record, record, '归档、画稿或当前版本已变动，请重新制样');
  assert.deepEqual(draft.geometry, JSON.parse(JSON.stringify(await inspect(item, get))), '请按新标准重新验收');
  const existing = readdirSync('docs/art/workshop').filter((s) => s.startsWith('outfit-' + id + '-review-'));
  assert(
    existing.every((s) => !(Number(s.split('-').at(-1)) >= Number(revision))),
    '已有更新的正式记录',
  );
  assert(!existsSync(join(archive(id, 'review', revision), 'record.json')));
  return { get, decision: reviews.at(-1), record };
}

// Only the producer's recorded decision on this exact revision can publish.
// A new camera-only review cannot replace geometry (see archive.save).
export async function promote(item, sourceArt, revision) {
  const { id, name } = item;
  const { get, decision } = await checkRelease(item, sourceArt, revision);
  assert.equal(decision?.status, '已通过', id + ' 请先在工坊审核这一版材质试样');
  save(
    item,
    'review',
    '整体验收',
    '已按本版材质试样发布，评审记录保存在对应的材质阶段。',
    [
      ['review.glb', name + ' · 成品', get('surface.glb')],
      ['review.webp', '正面、侧后、细节', get('review.webp')],
      ['icon.webp', '物品格预览', get('icon.webp')],
      ['first-person.webp', '第一人称动作', get('first-person.webp')],
    ],
    revision,
    undefined,
    undefined,
    undefined,
    { artStudy: true },
  );
  copyFileSync(join(archive(id, 'review', revision), 'review.glb'), liveFile(id));
  copyFileSync(join(archive(id, 'review', revision), 'icon.webp'), 'public/outfit/icons/' + id + '.webp');
}
