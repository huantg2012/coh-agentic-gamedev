/** Shared record labels and chronology for all offline rift readers. */
import assert from 'node:assert/strict';
import { firstChases } from '../field-routes/first-chases.mjs';
import { decisions, loss, metGoal, offered, survived } from '../field-routes/metrics.mjs';

export function atlasRuns(environment) {
  function trip(r) {
    const chases = environment ? firstChases(r) : [];
    return {
      ...(environment
        ? {
            pursuits: [
              chases.length,
              chases.filter((c) => c.warningMs !== null).length,
              chases.filter((c) => c.warningMs !== null && c.warningMs < 750).length,
            ],
          }
        : {}),
      outcome: r.reason,
      home: survived(r),
      both: metGoal(r) && survived(r),
      fights: r.fights.length,
      choices: r.choices.length,
      enough: offered(r),
      decision: decisions(r),
      kills: r.totals.kills,
      loss: loss(r),
      poll: r.end.poll,
      fuel: r.settled,
      duration: r.end.ms - r.start.ms,
    };
  }
  // A waypoint records the player's state roughly once a second. Keep exact
  // event times and positions separate. In particular a search is recorded
  // by its resource id and has no exact player coordinates.
  function bookmarks(r, namedGoods = false) {
    const marks = [];
    const starts = environment ? firstChases(r) : [];
    // Only a first chase has a fifth field. A null means an unread group.
    // A number is the exact lead time in ms, independent of the displayed text.
    function add(at, label, position, group, warningMs) {
      assert(Number.isFinite(at) && at >= r.start.ms && at <= r.end.ms);
      if (position) assert(position.length === 2 && position.every(Number.isFinite));
      marks.push([
        at - r.start.ms,
        label,
        position ?? null,
        ...(environment && group !== undefined ? [group] : []),
        ...(warningMs !== undefined ? [warningMs] : []),
      ]);
    }
    for (const [i, c] of r.choices.entries()) {
      const more = environment ? ' · 第 ' + (c.g + 1) + ' 组 · ' + (c.lead / 1000).toFixed(1) + ' 秒' : '';
      add(c.last, '观察机会 ' + (i + 1) + more, c.atDecision, c.g);
    }
    for (const { group, ms, warningMs } of starts) {
      const reason =
        warningMs === null
          ? '此前无完整观察'
          : '观察完成后 ' + (warningMs < 1000 ? warningMs + ' 毫秒' : (warningMs / 1000).toFixed(2) + ' 秒');
      add(ms, '第 ' + (group + 1) + ' 组首次追击 · ' + reason, undefined, group, warningMs);
    }
    for (const f of r.fights) add(f.ms, '本轮首次命中');
    if (decisions(r)) add(r.decision.ms, '首战后可决定去留', r.decision.at);
    if (r.return) add(r.return.ms, '转身撤回', r.return.at);
    for (const [ms, e, value] of r.events) {
      if (e === '受伤') add(ms, '受伤 −' + value[0] + '，剩余 ' + value[1], value.slice(2, 4));
      if (namedGoods && e === '阶段') {
        if (value === 'cache') add(ms, '开始争夺薪柴');
        if (value === 'relic') add(ms, '前往争夺污染物');
      }
      if (namedGoods && e === '取到' && value === 'r100-contaminant-contested-1') add(ms, '取到争夺污染物');
      else if (e === '取到')
        add(
          ms,
          value === r.goal
            ? namedGoods
              ? '取到争夺薪柴'
              : '取到争夺目标'
            : value === 'r100-kindling-safe-1'
              ? namedGoods
                ? '取到安全薪柴'
                : '取到安全补给'
              : '取到额外物资',
        );
      if (e === '追击' && starts.some((start) => start.ms === ms)) continue;
      if (['追击', '脱身', '无通路'].includes(e)) add(ms, e === '追击' ? '遭到追击' : e);
    }
    return marks.sort((a, b) => a[0] - b[0]);
  }

  function trajectory(r, k) {
    const trace = [[0, ...r.start.at, r.start.hp, r.start.poll, ...(environment ? r.start.front : [])]];
    for (const [ms, event, point] of r.events)
      if (event === '位置') {
        trace.push([ms - r.start.ms, ...point.slice(0, 4), ...(environment ? point.slice(6) : [])]);
      }
    trace.push([
      r.end.ms - r.start.ms,
      ...r.end.at,
      r.end.hp,
      r.end.poll,
      ...(environment ? r.end.front : []),
    ]);
    assert(
      trace.length > 2 &&
        trace.every(
          (a, i) =>
            a.length === (environment ? 8 : 5) &&
            a.slice(0, environment ? 7 : 5).every(Number.isFinite) &&
            (!environment || ['open', 'deck', 'bridge', 'roof'].includes(a[7])) &&
            a[0] >= (trace[i - 1]?.[0] ?? 0),
        ),
      k,
    );

    return trace;
  }
  return { trip, bookmarks, trajectory };
}
