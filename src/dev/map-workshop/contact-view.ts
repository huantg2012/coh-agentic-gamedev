import { metresText } from '@/config/rift-distance';
import { approachRange, type Contact } from './trial-contacts';
import type { Walkthrough } from './walkthrough';
import { patrolUnits } from './watch-editor';
import type { Field } from './model';

type Point = { index: number; ms: number; seat: number; ordinal: number };
type VisitGroup = { group: number; read?: Point; pursuit?: Point; near: Point[] };
export const contactColour = { read: '#84f1cd', pursuit: '#ff926b', near: '#e5bdff' };
const precision = (ms: number) => (ms / 1000).toFixed(2) + ' 秒';

export function firstContacts(frames: readonly { ms: number; contacts?: readonly Contact[] }[]) {
  const groups = new Map<number, VisitGroup>();
  frames.forEach(({ ms, contacts }, index) => {
    for (const [ordinal, { kind, group, seat }] of (contacts ?? []).entries()) {
      const row: VisitGroup = groups.get(group) ?? { group, near: [] };
      groups.set(group, row);
      const point = { index, ms, seat, ordinal };
      if (kind === 'near') {
        if (!row.near.some((p) => p.seat === seat)) row.near.push(point);
      } else row[kind] ??= point;
    }
  });
  return [...groups.values()];
}
function timing(row: VisitGroup, cropped: boolean) {
  const { read, pursuit } = row;
  if (cropped && (!read || !pursuit)) return '记录已截短，时间不足以比较。';
  if (!read) return pursuit ? '开始追击前没有看清。' : '靠近时没有完整观察。';
  if (!pursuit) return '看清后未见这组追击。';
  const dt = pursuit.ms - read.ms;
  const span = Math.abs(dt) < 100 ? Math.round(Math.abs(dt)) + ' 毫秒' : precision(Math.abs(dt));
  return !dt
    ? '看清和追击在同一帧。'
    : dt < 0
      ? '追击后 ' + span + ' 才看清。'
      : '看清后 ' + span + ' 开始追击。';
}
export function contactsPanel(w: Walkthrough, field: Field) {
  const rows = firstContacts(w.frames);
  if (!rows.length) return '';
  const teams = patrolUnits(field);
  function item(row: VisitGroup) {
    const team = teams.find((t) => t.group === row.group);
    const nav = (p: Point | undefined, what: string) =>
      p
        ? '<button type="button" data-walk-moment="' +
          p.index +
          '" data-walk-contact="' +
          p.ordinal +
          '" aria-pressed="' +
          (p.index === w.index && p.ordinal === w.selected) +
          '">' +
          what +
          ' ' +
          precision(p.ms) +
          '</button>'
        : '';
    const dt = row.near[1] && row.near[1].ms - row.near[0]!.ms;
    const jump = team?.complete
      ? '<button type="button" data-contact-unit="' + row.group + '">调整这组</button>'
      : '';
    return (
      '<section><div><b>第 ' +
      (row.group + 1) +
      ' 组' +
      (team ? ' · ' + team.duty : '') +
      '</b>' +
      jump +
      '</div>' +
      '<p>' +
      timing(row, w.cropped) +
      (dt === undefined ? '' : '<br>两人首次靠近相隔 ' + precision(dt) + '。') +
      '</p>' +
      '<div class="walk-jumps">' +
      nav(row.read, '看清') +
      nav(row.pursuit, '追击') +
      row.near.map((p) => nav(p, p.seat + 1 + ' 号靠近')).join('') +
      '</div></section>'
    );
  }
  return (
    '<div id="walk-contacts"><h4>巡逻接触 · ' +
    rows.length +
    ' 组</h4>' +
    '<p>点时间定位。圆点是玩家，菱形是当时的守卫，虚线只连接两人的位置。</p>' +
    rows.map(item).join('') +
    '<details><summary>怎样记录接触</summary><p>用试玩画面里的朝向与透光率，记录正前方看清同组守卫满 0.4 秒的时刻。允许短暂中断，两次看见相隔超过 125 毫秒就重新计时。追击从该组首名守卫开始追你算起，忽略诱饵。靠近取每名守卫与玩家的水平距离首次不超过 ' +
    metresText(approachRange) +
    ' 的时刻，可能隔着墙或桥面。交战中仍会记录，看清次数不能直接当作独立行动机会。</p></details></div>'
  );
}
