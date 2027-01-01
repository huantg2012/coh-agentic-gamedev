/** Verify the archived journeys even if the shell running this command
 * is also set up to capture new games. No server, browser or writes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { severeSeries } from './severe-series.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const filters = process.argv.slice(2);
const series = severeSeries(filters);
assert(!filters.length || (filters.length === 1 && series));
const env = { ...process.env, DISTRICT_DIR: 'docs/qa/artifacts/rift-environment' };
for (const k of ['GRADE', 'JOBS', 'CAPTURE_DIR']) delete env[k];
function verify(script, ...args) {
  const file = script.includes('/') ? 'tools/' + script : 'tools/field-routes/' + script;
  execFileSync(process.execPath, ['--import', 'tsx', file + '.mjs', ...args], {
    cwd: root,
    stdio: 'inherit',
    env,
  });
}

function runs(...args) {
  const prefix = severeSeries(args)?.prefix ?? 'r16';
  env.DISTRICT_MAPS = 'docs/qa/rift-space-' + prefix + '.csv';
  verify('grade-report', '--environment', ...args);
  verify('district-timings', '--environment', ...args);
  if (args.length) verify('independent-control', ...args);
  verify('environment-tables', '--check', ...args);
}

if (series) runs(series.flag);
else {
  runs();
  verify('district-controls', '--environment');
  verify('district-tables', '--environment', '--check');
  verify('weather-control');
  verify('watch-iterations');
  verify('watch-iterations', '--replay');
  verify('watch-iterations', '--stations');
  verify('branch-records');
  verify('check-entry');
  verify('cache-contact', '--check');
  verify('sighting-repeat', '--check');
  verify('sighting-repeat', '--all', '--check');
  verify('map-workshop/check-surface-recovery', '--archive');
  verify('map-workshop/check-surface-recovery', '--archive', '--hearing');
  for (const flag of ['--first-independent', '--independent', '--replication']) runs(flag);
  verify('field-pressure/verify-generation-ledger');
  verify('map-workshop/browser-cost-report', '--check');
  verify('map-workshop/check-cold-resume', '--check');
  verify('map-workshop/atlas', '--environment', '--check');
}
