/** Independent processes keep global inventory, storage and clock fixtures separate. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../..', import.meta.url));
function run(...args) {
  execFileSync(process.execPath, args, { cwd, stdio: 'inherit',
    env: { ...process.env, TSX_TSCONFIG_PATH: 'tools/contam-preview/tsconfig.json' } });
}
for (const csv of ['assimilation', 'assimilation-family']) run('tools/csv-codegen/' + csv + '.mjs', '--check');
for (const name of ['progress', 'persistence', 'sources', 'impact', 'runtime', 'checkpoint']) {
  run('--import', 'tsx', 'tools/qa/check-assimilation-' + name + '.ts');
}
// The standalone joint check publishes images and a machine-dependent timing.
// A normal regression run must leave the archived evidence unchanged.
const out = mkdtempSync(join(tmpdir(), 'coh-primary-joint-'));
try {
  process.env.COH_JOINT_CHECK_DIR = out;
  run('--import', 'tsx', 'tools/qa/check-assimilation-joint-runtime.ts');
} finally {
  delete process.env.COH_JOINT_CHECK_DIR;
  rmSync(out, { recursive: true, force: true });
}
for (const test of ['field-routes/pace', 'field-routes/check-sight', 'qa/check-body-presenter', 'qa/check-assimilation-balance'])
  run('--import', 'tsx', 'tools/' + test + '.ts');
run('tools/qa/check-assimilation-worlds.mjs');
run('tools/qa/check-assimilation-comparison.mjs');
