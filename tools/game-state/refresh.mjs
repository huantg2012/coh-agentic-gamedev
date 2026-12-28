// Only a change to numbers in an existing CSV can be applied automatically.
// The last successful map records the schema and both generated files. This
// also recognizes a second tuning pass, including undo back to the Git value.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { generateAssimilation } from '../csv-codegen/assimilation.mjs';
import { generateAssimilationFamily } from '../csv-codegen/assimilation-family.mjs';

const mirrors=[
  ['src/generated/assimilation-data.ts',generateAssimilation],
  ['src/generated/assimilation-family-data.ts',generateAssimilationFamily],
];

export function tuningStamp(read=readFileSync) {
  const schema=read('data/assimilation.csv','utf8').trim().split(/\r?\n/)
    .map(row=>row.replace(/,[-+\d.eE]+$/,','));
  const digest=createHash('sha256').update(JSON.stringify(schema));
  for(const [path] of mirrors)digest.update(read(path));
  return digest.digest('hex');
}

export function refreshTuning(lastStamp) {
  const stale=mirrors.filter(([,generate])=>{
    try { generate(true);return false; }
    catch (err) { if(!/stale/i.test(err.message))throw err;return true; }
  });
  if (!stale.length) return;
  if (!lastStamp || lastStamp!==tuningStamp())
    throw Error('同化表结构或生成文件已有其他变动。核对原数据与本地改动后，运行 npm run state:sync。');
  for(const [,generate] of stale)generate();
}
