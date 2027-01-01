/** Run the workshop, navigation, combat and visual placement tests in
 * independent processes. Never start a browser or use the player's profile. */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const steps = [
  ['check-generation-standby.ts'],
  ['check-body-navigation.ts'],
  ['check-patrol-corners.ts'],
  ['../field-pressure/check-patrol-sweep.ts'],
  ['../field-pressure/check-supply-navigation.mjs'],
  ['check-surface-navigation.ts'],
  ['check-surface-combat.ts', 'phaser'],
  ['check-bridge-sight.ts'],
  ['check-crossing-probe.ts'],
  ['../field-pressure/check-exit-watch.ts'],
  ['check-surface-recovery-step.ts', 'css'],
  ['check-drape.ts'],
  ['check-site-wear.ts'],
  ['check-climate.ts'],
  ['check-weather-view.ts'],
  ['check-canopy.ts'],
  ['check-preview-field.mjs'],
  ['check-weather-audio.ts', 'phaser'],
  ['check-effects.mjs'],
  ['check-structures.ts'],
  ['check.ts'],
  ['check-facility-route.ts'],
  ['check-patrol-preview.ts'],
  ['check-patrol-changes.ts'],
  ['check-trial-contacts.ts'],
  ['check-search-review.mjs'],
  ['check-alternate-arrival.ts'],
  ['check-patrol-intervals.ts'],
  ['check-rehearsal.ts'],
  ['check-trial.ts'],
  ['check-early-draft.ts'],
];
for (const [file, profile] of steps) {
  console.log('\n▶ ' + file);
  const args = ['--import', 'tsx'];
  const env = { ...process.env };
  if (profile) env.TSX_TSCONFIG_PATH = 'tools/contam-preview/tsconfig.json';
  if (profile === 'css') args.push('--import', './tools/recovery/register-css.mjs');
  args.push('tools/map-workshop/' + file);
  const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log('\n地图工坊与裂隙空间检查通过，共 ' + steps.length + ' 组。');
