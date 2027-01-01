import type { Field } from './model';
import { adjustWatch, patrolUnits } from './watch-editor';
import { patrolLineOption } from './patrol-changes';
import { inspect, type Inspection } from './terrain';
import { rehearse, routeName, type RouteKind } from './rehearsal';
import { focusTick, previewLabel, previewPatrols } from './patrol-preview';
import { intervalHint } from './patrol-intervals';

// Run on demand. Each changed formation needs its own inspection. Rehearsal
// caches the tracks by inspection, so sharing one would compare a line with itself.
export function compareWatches(f: Field, checked: Inspection, group: number, edited = false) {
  const variation = (name: string, field: Field | undefined) => ({
    name,
    field,
    check: field === f ? checked : field && inspect(field),
  });
  const unit = edited && patrolUnits(f).find((t) => t.group === group);
  const initial = unit ? adjustWatch(f, unit, 'restore', checked) : undefined;
  if (initial?.error) return '<p>无法对照生成时的路线。' + initial.error + '</p>';
  const variations = initial
    ? [variation('生成时', initial.field)]
    : (['before', 'after'] as const).map((side) =>
        variation(side === 'before' ? '原岗' : '新岗', patrolLineOption(f, group, side)),
      );
  if (variations.every((v) => v.field !== f)) variations.push({ name: '当前草案', field: f, check: checked });
  const seconds = (ms: number) => (ms / 1000).toFixed(2) + ' 秒';
  function row(route: RouteKind) {
    let tick: number | undefined;
    const lines = variations.map(({ name, field, check }) => {
      if (!field || !check || check.patrolConflicts.size)
        return '<li>' + name + ' · 有守卫在同一格出发，无法推演</li>';
      const book = rehearse(field, check, route, '');
      const record = book && previewPatrols(book.baseline, book).find((v) => v.group === group);
      if (!book || !record) return '<li>' + name + ' · 无法通行或站位无效</li>';
      const time = (n?: number) => (n === undefined ? '未发生' : seconds(book.baseline.samples[n]!.elapsed));
      const first = Math.min(record.sight ?? Infinity, record.hearing ?? Infinity);
      const interval = record.interval;
      const fog = book.direct?.result.openingSight;
      const whole = fog ? '<br>全程前方可见 ' + fog.seen + ' 人，最长空段 ' + seconds(fog.gapMs) : '';
      if (field === f) tick = focusTick(record);
      const gap = interval
        ? intervalHint(interval) === '范围重叠'
          ? '与其他组同时感知'
          : '脱离上一组后的空档 ' + seconds(interval.quietMs)
        : '';
      return (
        '<li><b>' +
        name +
        ' · ' +
        previewLabel(record) +
        '</b><br>看清 ' +
        time(record.ready) +
        '　感知 ' +
        time(Number.isFinite(first) ? first : undefined) +
        (gap ? '<br>' + gap : '') +
        whole +
        '</li>'
      );
    });
    const jump = Number.isFinite(tick)
      ? '<button type="button" data-watch-jump="' +
        group +
        '" data-watch-route="' +
        route +
        '" data-moment="' +
        tick +
        '">在' +
        routeName[route] +
        '查看当前岗</button>'
      : '';
    return '<strong>' + routeName[route] + '</strong><ul>' + lines.join('') + '</ul>' + jump;
  }
  return (
    '<p>只切换这一组，其他守卫和天气沿用当前草案。下方按未警戒状态测算，自出发起计时。</p>' +
    row('main') +
    row('detour') +
    (f.record.revision >= 16
      ? row('exit') +
        '<small>直达时先在原地观察两秒。全程统计使用开局雾中视距，包含其他组，瞥见也计入。</small>'
      : '')
  );
}
