/** Preserve the 15th revision's three samples. The two severe series
 * have separate run lists and denominators in the reader. */
export function workshopCohort(legacy: boolean) {
  const base = legacy ? 'rift-space-r15' : 'rift-space-r16';
  const files = [base, base + '-extra', base + '-holdout'];
  if (!legacy) files.push(base + '-independent', base + '-replication');
  return { files, count: legacy ? 144 : 204 };
}
