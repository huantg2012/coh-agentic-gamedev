/** Pure calculations shared between the offline report and the reader. */
export const round = (x, places = 2) => (Number.isFinite(x) ? Number(x.toFixed(places)) : null);
export function percentile(values, q = 0.5) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  if (q === 0.5 && a.length % 2 === 0) return (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
  return a[Math.max(0, Math.ceil(a.length * q) - 1)];
}
export const stats = (values) => ({
  count: values.filter(Number.isFinite).length,
  mid: round(percentile(values)),
  p90: round(percentile(values, 0.9)),
});
export const routeKey = (j) => j.options.route;
export const tripKey = (j) => j.options.tag ?? [j.world, j.grade, j.requested, j.options.route].join('-');
export const survived = (j) => j?.reason === 'extract' && !!j.saved && !!j.returned;
// A valid hit sound and no body targets means a real core-only contact.
// Empty air has neither a contact sound nor a debit. Mixed strikes count
// in body hits, never as evidence of a wasted attack.
export const coreOnly = (s) => Number.isFinite(s.contact) && Number.isFinite(s.noise) && s.hit?.length === 0;
export const loss = (j) => j.totals.lostHp + (j.hazards?.groundLoss ?? 0) + (j.hazards?.otherLoss ?? 0);
export const metGoal = (j) => !!j?.collected.includes('r100-kindling-safe-1') && j.collected.includes(j.goal);
export const choiceMin = { low: 2, medium: 3, severe: 4 };
export const decisions = (j) => {
  const d = j?.decision;
  return !!(d?.calm && d.fuel > 0 && d.hits && d.kills > 0 && d.gain.length && d.searches > 0 && d.hp > 0);
};
export function different(j) {
  const variety = (f) => new Set(j.choices.map(f)).size > 1;
  return variety((c) => c.form) || variety((c) => c.kind) || variety((c) => c.ground >= 80);
}
export const offered = (j) =>
  !!j && j.choices.length >= choiceMin[j.grade] && (j.grade === 'low' || different(j));
export const phaseAt = (j, name) => j.events.find((e) => e[1] === '阶段' && e[2] === name)?.[0];
export const withdraw = (j) => (survived(j) && j.return ? (j.end.ms - j.return.ms) / 1000 : null);
export const paidInTransit = (j) => (survived(j) && j.return ? j.end.poll - j.return.poll : null);
export const firstFull = (j) => (Number.isFinite(j.pace?.firstFullMs) ? j.pace.firstFullMs / 1000 : null);
// The first cap is an exact game clock. Earlier positions are sampled
// about once a second, with two-decimal pollution. Do not interpolate
// over a strike or a discovery which can cross both thresholds at once.
export const highSample = (j) =>
  j.events.find(
    ([ms, type, row]) =>
      type === '位置' && row[3] >= 75 && row[3] < 100 && ms < (j.pace.firstFullMs ?? Infinity),
  )?.[0];
export function remainingAtHigh(j) {
  const high = highSample(j);
  return Number.isFinite(high) && Number.isFinite(j.pace.firstFullMs)
    ? (j.pace.firstFullMs - high) / 1000
    : null;
}
export const firstSearch = (j) => j.events.find((e) => e[1] === '取到' && e[2] === 'r100-kindling-safe-1')?.[0];
export const fromAttack = (j) => j.swings[0]?.ms;
export const firstContact = (j) => j.fights[0]?.ms;
export const firstFight = (j) => {
  const a = j.fights[0];
  return a ? (a.last - fromAttack(j)) / 1000 : null;
};
// Separate entries may differ by the frame on which the game hands over
// control. Check that a branch really starts at the same place, carrying
// the same loot, with the same injury and weapon wear.
export function sameDecision(a, b) {
  if (!decisions(a) || !decisions(b)) return false;
  return sameState(a.decision, b.decision);
}
export function sameState(x, y) {
  if (!x || !y) return false;
  return (
    ['wear', 'hp', 'load', 'fuel', 'assim', 'hits', 'kills', 'searches'].every((k) => x[k] === y[k]) &&
    JSON.stringify(x.gain) === JSON.stringify(y.gain) &&
    Math.abs(x.poll - y.poll) <= 0.15 &&
    Math.abs(x.ms - y.ms) <= 100 &&
    Math.hypot(x.at[0] - y.at[0], x.at[1] - y.at[1]) <= 5
  );
}
export const arrival = (j, group, after = 0) => j.arrivals?.find((a) => a[0] >= after && a[2] === group);
export function perRoute(rows) {
  const count = (f) => rows.filter(f).length;
  const distribution = (f) => stats(rows.map(f));
  const exits = rows.filter(survived);
  return {
    n: rows.length,
    success: exits.length,
    lost: count((j) => j.reason === 'player_died'),
    goal: count(metGoal),
    both: exits.filter(metGoal).length,
    full: distribution(firstFull),
    high: distribution(remainingAtHigh),
    cost: distribution(paidInTransit),
    home: distribution(withdraw),
    elapsed: distribution((j) => j.end.ms / 1000),
    hp: distribution((j) => j.end.hp),
    poll: distribution((j) => j.end.poll),
    load: distribution((j) => j.end.load),
    gross: distribution((j) => j.totals.paid),
    broken: count((j) => j.totals.cancelled > 0),
    wear: distribution((j) => j.totals.wear),
    hits: distribution((j) => j.totals.hits),
    combat: distribution((j) => j.fights.length),
    options: distribution((j) => j.choices.length),
    fuel: distribution((j) => (survived(j) ? j.settled : 0)),
    loot: distribution((j) => (survived(j) ? j.loot.length : 0)),
    pursuit: distribution((j) => j.pace.pursuitMs / 1000),
    exposed: distribution((j) => j.totals.saturatedMs / 1000),
    assimilation: distribution((j) => j.totals.assimilation),
    goalFailures: rows.filter((j) => !metGoal(j)).map((j) => j.requested),
    failed: rows.filter((j) => !survived(j)).map((j) => j.requested),
  };
}
export function groupReport(world, grade, rows) {
  const all = rows.filter((j) => !j.options.tag && j.world === world && j.grade === grade);
  const cases = (key) => all.filter((j) => routeKey(j) === key);
  const main = cases('attack'),
    avoid = cases('avoid'),
    home = cases('return');
  const match = (rows, j) => rows.find((v) => v.requested === j.requested);
  const targets = main.filter(
    (j) => survived(j) && metGoal(j) && survived(match(avoid, j)) && metGoal(match(avoid, j)),
  );
  const delta = (f) => stats(targets.map((j) => f(j) - f(match(avoid, j))));
  const decision = main.filter(decisions);
  const paired = main.filter((j) => sameDecision(j, match(home, j)) && survived(match(home, j)));
  return {
    world,
    grade,
    n: main.length,
    good: main.filter(offered).length,
    varied: main.filter(different).length,
    alternative: main.filter((j) => offered(j) || offered(match(avoid, j))).length,
    short: main.filter((j) => !offered(j)).map((j) => j.requested),
    decide: decision.length,
    leave: paired.length,
    noChoice: main.filter((j) => !decisions(j)).map((j) => j.requested),
    noLeave: main.filter((j) => match(home, j) && !paired.includes(j)).map((j) => j.requested),
    choice: {
      encounter: stats(main.map((j) => j.choices[0]?.first / 1000)),
      first: stats(main.map((j) => firstContact(j) / 1000)),
      fight: stats(main.map(firstFight)),
      find: stats(decision.map((j) => firstSearch(j) / 1000)),
      ready: stats(decision.map((j) => j.decision.ms / 1000)),
      poll: stats(decision.map((j) => j.decision.poll)),
      hp: stats(decision.map((j) => j.decision.hp)),
      load: stats(decision.map((j) => j.decision.load)),
      wear: stats(decision.map((j) => j.decision.wear)),
      assim: stats(decision.map((j) => j.decision.assim)),
    },
    routes: Object.fromEntries(
      ['attack', 'avoid', 'greedy', 'return', 'linger'].map((k) => [k, perRoute(cases(k))]),
    ),
    matched: {
      count: targets.length,
      spent: delta((j) => j.end.ms / 1000),
      paid: delta((j) => j.end.poll),
      hp: delta((j) => j.end.hp),
      loot: delta((j) => j.loot.length),
      pursuit: delta((j) => j.pace.pursuitMs / 1000),
    },
    firstFull: stats(cases('linger').map(firstFull)),
  };
}
