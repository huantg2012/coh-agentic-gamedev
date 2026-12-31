// Keep the evidence that feeds the published metrics. Drop debug probes,
// per-frame tracking and screenshots. Death is a valid outcome, never a retry.
export function compactTrip(row, districts) {
  const fields = ['world', 'grade', 'requested', 'actual', 'hash', 'options', 'gradeRules', 'kit',
    'goal', 'collected', 'fights', 'decision', 'reason', 'settled', 'saved', 'returned', 'hazards', 'pace', 'loot'];
  const result = Object.fromEntries(fields.map(k => [k, row[k]]));
  if (districts) Object.assign(result, { space: row.space, paid: row.paid, wall: row.wall });
  const pick = (o, keys) => o && Object.fromEntries(keys.split(' ').map(k => [k, o[k]]));
  result.start = pick(row.start, 'ms at hp poll assim wear load forwardMetres');
  result.return = pick(row.return, 'ms at hp poll load fuel');
  result.end = pick(row.end, 'ms at hp poll load fuel wear kills assim');
  if(districts && row.space?.climate){
    result.start.front=row.start.front;
    result.end.front=row.end.front;
  }
  result.totals = pick(row.totals, 'swings hits kills damage lostHp paid cancelled wear saturatedMs assimilation');
  result.choices = row.choices.map(c => pick(c, 'first last g form kind duty ground at atDecision distance range bearing lead minVisibility'));
  result.arrivals = row.arrivals;
  result.swings = row.swings.map(({ms, contact, hit}) => ({ms, contact, hit}));
  // A player may draw several patrols and take damage without landing
  // a hit. Preserve those contacts separately from attack-based fights.
  result.events = row.events.filter(([, e]) =>
    ['取到', '重新靠近出口', '追击', '脱身', '追上', '受伤'].includes(e)
    || (districts && ['绕开', '无通路', '阶段'].includes(e))
    // One-second waypoints power the player trace in the district atlas.
    // Older archives retain their original cap-only sampling policy.
    || (e === '位置' && (districts || row.pace.firstFullMs)));
  return result;
}
