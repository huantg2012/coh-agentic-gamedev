/** Rephotograph a published version with the current game camera. This step
 * may append an acceptance plate. It cannot publish or edit geometry. */
import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { archive, digest, subjects, save } from './archive.mjs';

export const nearGroups = new Set(['weapon', 'wrist', 'hand', 'coat']);
export function nearSelection(item, keys) {
  if (!nearGroups.has(item.group)) return false;
  return keys.some(k => k === item.id || (item.grade
    ? k === 'dye:near' || k === 'dye:' + item.group || k === 'dye:' + item.patternId
    : k === 'near' || k === item.group));
}
const latest = new Map();
for (const folder of readdirSync('docs/art/workshop')) {
  const match = /^outfit-([a-z0-9_]+)-review-([0-9]+)$/.exec(folder);
  if (match && Number(match[2]) > Number(latest.get(match[1]) ?? 0))
    latest.set(match[1], match[2]);
}
const read = (id, stage, v, f) => readFileSync(join(archive(id, stage, v), f));
const record = (id, stage, v) => JSON.parse(read(id, stage, v, 'record.json'));
export function upstream(id, v) {
  if (!v) {
    const review = latest.get(id);
    assert(review, id + ' 缺少成品');
    // A later camera pass can refer to a re-sculpt, which in turn can
    // still use the original concept sheets. Follow both links separately.
    v = record(id, 'review', review).nearSource?.review ?? review;
  }
  const bytes = read(id, 'review', v, 'review.glb');
  const h = digest(bytes);
  assert.equal(h, digest(read(id, 'surface', v, 'surface.glb')), id + ' 须使用已完成的材质模型');
  assert.equal(h, digest(readFileSync('public/outfit/' + id + '.glb')), id + ' 游戏模型与归档不符');
  const source = { review: v, model: h };
  const body = record(id, 'body', v);
  const steps = ['concept', 'views', 'body', 'rig', 'animation', 'surface', 'review'];
  let previous = '';
  for (const s of steps) {
    const r = body.sourceArt?.[s]
      ? JSON.parse(readFileSync(join('docs/art/workshop', body.sourceArt[s].dir, 'record.json')))
      : record(id, s, v);
    assert.equal(r.model, 'outfit/' + id);
    assert.equal(r.stage, s);
    assert(r.date >= previous && r.files?.length, id + ' 缺少前序工坊记录 ' + s);
    previous = r.date;
  }
  for (const s of ['rig', 'animation']) source[s] = digest(read(id, s, v, s + '.glb'));
  return { source, bytes };
}
const camera = () =>
  digest(
    Buffer.concat(
      [
        'tools/outfit/studio.ts',
        'src/arsenal/sequence.ts',
        'src/systems/arsenal/melee.ts',
        'src/systems/crystal/melee-rig.ts',
        'src/generated/strike-clocks.ts',
        'data/arsenal-actions.csv',
        'src/systems/arsenal/motion.ts',
        'src/systems/arsenal/articulation.ts',
        'src/systems/arsenal/choreography.ts',
        'src/systems/crystal/equipment.ts',
        'src/systems/outfit/glove-bind.ts',
        'src/systems/outfit/field-kit.ts',
        'src/systems/crystal/gear-hand.ts',
        'public/crystal/arms.glb',
        'public/crystal/lantern.glb',
      ].map((k) => readFileSync(k)),
    ),
  );
/** Replay the workshop camera without creating a revision or touching the game
 * directory. A code refactor may preserve every pixel while changing its source
 * digest, so verify the photographed model, animation and actual plate. */
export async function checkPlate(id, version, image, exact = false) {
  if (version === 'latest') version = latest.get(id);
  assert(/^\d{2,}$/.test(version), '请指定已归档的近景版本');
  const meta = record(id, 'review', version);
  assert.equal(meta.model, 'outfit/' + id);
  assert.equal(meta.stage, 'review');
  const item = subjects.find(i => i.id === id);
  const embedded = item.grade && item.group !== 'weapon' && !meta.nearSource;
  const stage = embedded ? 'animation' : 'review';
  assert(record(id,stage,version).files.some(e => e.file === 'first-person.webp'), id + ' 缺少近景归档');
  if (embedded) upstream(id, version);
  else {
    const { camera: original, ...previous } = meta.nearSource;
    assert(original && original.length === 64);
    assert.deepEqual(upstream(id, previous.review).source, previous, id + ' 近景的成品、绑定或动作版本不匹配');
  }
  const reference = read(id, stage, version, 'first-person.webp');
  if (image.equals(reference)) return true;
  assert(!exact, id + ' 复拍图片文件与归档不同');
  // Geometry, rig, animation and published images always require byte identity.
  // A fresh GPU raster may differ at an edge by a pixel. Lossy WebP spreads it
  // to neighbouring blocks. Compare each of the six shots separately, using the
  // largest channel delta at each pixel so local problems cannot average away.
  const decode = (data) => sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = await Promise.all([decode(reference), decode(image)]);
  const { width, height, channels } = a.info;
  assert.deepEqual([width, height, channels], [b.info.width, b.info.height, 4], id + ' 近景尺寸不同');
  assert(width % 3 === 0 && height % 2 === 0);
  const frames = Array.from({ length: 6 }, () => ({ sum: 0, peak: 0, hot: 0 }));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (width * y + x) * 4;
      let d = 0;
      for (let j = i; j < i + 4; j++) d = Math.max(d, Math.abs(a.data[j] - b.data[j]));
      if (!d) continue;
      const frame = frames[Math.floor((2 * y) / height) * 3 + Math.floor((3 * x) / width)];
      frame.sum += d * d;
      frame.peak = Math.max(d, frame.peak);
      if (d > 16) frame.hot++;
    }
  }
  const pixels = (width * height) / 6;
  for (const [i, frame] of frames.entries()) {
    if (!frame.peak) continue;
    const rms = Math.sqrt(frame.sum / pixels);
    console.log(
      id,
      '第',
      i + 1,
      '格 · 均方根差',
      rms.toFixed(4),
      '峰值',
      frame.peak,
      '超过 16 级',
      frame.hot,
      '像素',
    );
    assert(rms <= 1 && frame.peak <= 32 && frame.hot <= pixels / 100000, id + ' 近景变化，请复查镜头或动作');
  }
  return false;
}
export function proof(dir, item, image) {
  const { source } = upstream(item.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'first-person.webp'), image);
  writeFileSync(join(dir, 'near.json'), JSON.stringify({ source, camera: camera(), image: digest(image) }, null, 2));
}
export function accept(out, keys, v) {
  const items = subjects.filter(i => nearSelection(i,keys));
  assert(items.length && Number(v) > 1, '缺少验收件和新版本号');
  for (const item of items) {
    const { id, name } = item,
      dir = join(out, id);
    const image = readFileSync(join(dir, 'first-person.webp'));
    const { source, bytes } = upstream(id);
    assert.deepEqual(
      JSON.parse(readFileSync(join(dir, 'near.json'))),
      { source, camera: camera(), image: digest(image) },
      id + ' 近景复核后输入发生变化',
    );
    // A surface release can already carry the four studio poses. The live
    // six-pose plate supersedes them in this camera-only record.
    const files = record(id, 'review', source.review).files.filter(f => f.file !== 'first-person.webp').map((f) => [
      f.file,
      f.name,
      read(id, 'review', source.review, f.file),
    ]);
    assert.equal(digest(files.find(([f]) => f === 'review.glb')[2]), digest(bytes));
    save(
      item,
      'review',
      '实战近景复核',
      (item.group === 'weapon'
        ? '持握、起手、实际接触、挥空、连续出手和回收。'
        : '搭配撬棍核对双手握持、腕部转动及袖口。') +
        '沿用第 ' + source.review + ' 版造型、骨架、全身动作和材质。仅追加第一人称摄像机复核，原件和历史评审不变。',
      [...files, ['first-person.webp', name + ' · 第一人称动作对照', image]],
      v,
      undefined,
      { ...source, camera: camera() },
    );
    console.log(id, '实战近景归档', v);
  }
}
