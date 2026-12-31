/** Distinct ledgers for the first independent pass, its retest, and a new
 * replication cohort. A retest deliberately revisits the same requests.
 * Never let those results overwrite the original negative finding. */
import assert from 'node:assert/strict';

const groups = new Map([
  ['--independent', { prefix: 'r16-independent' }],
  ['--replication', { replication: true, prefix: 'r16-replication' }],
  ['--first-independent', { prefix: 'r16-first-independent', archived: true }],
]);

export function severeSeries(args) {
  const flags = args.filter((arg) => groups.has(arg));
  assert(flags.length <= 1, 'Run each severe series in a separate directory');
  return flags.length ? { flag: flags[0], ...groups.get(flags[0]) } : undefined;
}
