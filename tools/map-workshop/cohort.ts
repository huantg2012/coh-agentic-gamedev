/** Preserve the 15th revision's three samples. The extra severe cohort
 * has no preceding live trips and is reported separately in the reader. */
export function workshopCohort(legacy: boolean) {
  const base = legacy ? 'rift-space-r15' : 'rift-space-r16';
  const files = [base, base + '-extra', base + '-holdout'];
  if (!legacy) files.push(base + '-independent');
  return { files, count: legacy ? 144 : 174 };
}
