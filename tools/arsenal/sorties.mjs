/** Refresh the field stills from one complete, verified 30-weapon run.
 * Film timings stay attached to the original cut. Never read or write a GLB. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { rows } from '../outfit/archive.mjs';

const dir = process.argv[2];
assert(dir, '请指定 check:arsenal:browser -- weapons 输出的 ARSENAL_PROOFS 目录');
const root = 'docs/qa/artifacts/arsenal';
const path = join(root, 'index.html');
const doc = readFileSync(path, 'utf8');
const tag = /(<script id="entries" type="application\/json">)([\s\S]+?)(<\/script>)/;
const clips = JSON.parse(doc.match(tag)[2]);
const weapons = rows('arsenal-weapon-bases');
const armor = rows('arsenal-armor-bases');
const clothing = new Map(armor.map((a) => [a.id, a]));
const slots = Array.from(new Set(armor.map((a) => a.slot)));
const used = new Set();
assert.deepEqual(
  clips.map((x) => [x.id, x.name, x.kind]),
  weapons.map((w) => [w.id, w.name, w.type]),
  '片段和当前武器表不一致，请先检查演示影片',
);
const shots = [];
for (const [i, clip] of clips.entries()) {
  const { id } = clip;
  const data = JSON.parse(readFileSync(join(dir, 'sortie-' + id + '.json'), 'utf8'));
  const { hit, miss, line, interval, wear } = data;
  assert.deepEqual([data.id, data.name, data.type, hit.id, miss.id], [id, clip.name, clip.kind, id, id]);
  assert.equal(clip.i, i);
  assert.equal(clip.interval, Number(weapons[i].interval_ms), id + ' 的基础动作已变化');
  assert.equal(hit.seq, 1);
  assert.equal(miss.landed, false);
  assert.equal(wear, 1);
  assert.ok(
    hit.at >= hit.target && hit.at - hit.target <= 101 && hit.at < interval && miss.at > 0 && miss.at < interval,
    id,
  );
  assert.match(miss.message, /挥空 · 未扣耐久/);
  assert.match(line, /^命中 .+ · 污染 \+.* · 耐久 −1$/);
  const kit = data.armor.map((a) => clothing.get(a));
  assert.deepEqual(
    kit.map((a) => a.slot),
    slots,
    id,
  );
  kit.forEach((a) => used.add(a.id));
  Object.assign(clip, {
    hitTime: Math.round(hit.at),
    hitTarget: Math.round(hit.target),
    liveInterval: Math.round(interval),
    missTime: Math.round(miss.at),
    line,
    dressed: kit.map((a) => a.name),
  });
  for (const k of ['field', 'impact', 'miss']) {
    const file = join(dir, k + '-' + id + '.png');
    const { width, height } = await sharp(file).metadata();
    assert.ok(width >= 1000 && height >= 700, file);
    shots.push([
      join(root, 'field', id + '-' + k + '.webp'),
      await sharp(file).webp({ quality: 91, smartSubsample: true }).toBuffer(),
    ]);
  }
}
assert.equal(used.size, armor.length);
const encoded = JSON.stringify(clips, null, 2)
  .replaceAll('<', '\\u003c')
  .split('\n')
  .map((line) => '    ' + line)
  .join('\n');
for (const [file, bytes] of shots) writeFileSync(file, bytes);
writeFileSync(
  path,
  doc.replace(tag, (_, start, body, end) => start + '\n' + encoded + '\n  ' + end),
);
console.log(clips.length, '场，', shots.length, '张实战截帧，', used.size, '件防具');
