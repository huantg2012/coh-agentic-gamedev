/** Frozen in the generation recipe. Rule 1 checks stations on the finished
 * map, rule 2 adds both approaches, rule 3 also protects the direct exit. */
export type WatchRule = 1 | 2 | 3;

export function validWatchRule(rule: unknown, grade: string | undefined): rule is WatchRule {
  return rule === 1 || (grade === 'severe' && (rule === 2 || rule === 3));
}
