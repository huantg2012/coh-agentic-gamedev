import type { Vector2 } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import { center, cell, duties, inside, type Field, type Pin } from './model';
import { beforePatrol } from './patrol-changes';
import type { Inspection } from './terrain';

const shifts = { north: [0, -1], west: [-1, 0], east: [1, 0], south: [0, 1] } as const;
const actions = [...Object.keys(shifts), 'turn', 'reverse', 'restore'];
type Member = Pin & { end: Vector2 };

// The recipe owns the order and membership. In particular a newly drawn
// line never takes the place of a deleted guard, even on the same tile.
export function patrolUnits(f: Field) {
  const byGroup = new Map<number, EnemySpawnData[]>();
  for (const e of f.record.patrols) {
    if (!e.watch || !e.patrol.waypoints[1]) continue;
    const g = e.watch.group;
    const members = byGroup.get(g) ?? [];
    members.push(e);
    byGroup.set(g, members);
  }
  const live = new Map(
    f.pins.filter((p): p is Member => p.kind === 'patrol' && !!p.end).map((p) => [p.id, p]),
  );
  return [...byGroup]
    .sort(([a], [b]) => a - b)
    .map(([group, posts]) => {
      const members = posts.map((e) => live.get(e.id)).filter((p): p is Member => !!p);
      const complete = members.length === posts.length;
      const coord = ({ col, row }: { col: number; row: number }) => center(f, row * f.cols + col);
      const base = posts.map((p) => ({ start: coord(p.spawn), end: coord(p.patrol.waypoints[1]!) }));
      const changed =
        complete &&
        members.some(
          (p, i) => cell(f, p) !== cell(f, base[i]!.start) || cell(f, p.end) !== cell(f, base[i]!.end),
        );
      const roles = members.map(
        (p) => beforePatrol(f, p)?.watch ?? posts.find((post) => post.id === p.id)!.watch!,
      );
      const duty = [...new Set(roles.map((w) => duties[w.duty]))].join('、') || duties[posts[0]!.watch!.duty];
      return { group, base, members, complete, changed, duty };
    });
}
type Unit = ReturnType<typeof patrolUnits>[number];
export function unitCentre(team: Unit) {
  const points = team.members.flatMap((p) => [p, p.end]);
  const middle = (axis: 'x' | 'y') => {
    const values = points.map((p) => p[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return points.length ? { x: middle('x'), y: middle('y') } : undefined;
}

export function adjustWatch(
  f: Field,
  team: Unit,
  action: string,
  check?: Pick<Inspection, 'leg'>,
): { field: Field; error?: string } {
  const reject = (error: string) => ({ field: f, error });
  if (!team.complete || !team.members.every((p) => f.pins.includes(p)))
    return reject('成员不齐，请先撤销删除或选择其他组。');
  if (!actions.includes(action)) return reject('无法识别这项巡逻调整。');
  if (action === 'restore' && !team.changed) return { field: f };
  // Imported pins may be off centre. Transform the tile seats used in
  // draftPatrols to preserve the formation and its exact walking distances.
  const seat = (p: Vector2) => center(f, cell(f, p));
  const anchor = seat(team.members[0]!);
  const move = (v: Vector2) => {
    const p = seat(v);
    if (action === 'turn') return { x: anchor.x - (p.y - anchor.y), y: anchor.y + p.x - anchor.x };
    if (action === 'reverse') return p;
    const [dx, dy] = shifts[action as keyof typeof shifts];
    return { x: p.x + dx * f.unit, y: p.y + dy * f.unit };
  };
  const updates = new Map<string, Member>();
  for (const [i, p] of team.members.entries()) {
    const ref = team.base[i]!;
    const a = action === 'restore' ? ref.start : move(action === 'reverse' ? p.end : p);
    const b = action === 'restore' ? ref.end : move(action === 'reverse' ? p : p.end);
    if (!inside(f, a) || !inside(f, b)) return reject('有巡逻端点会越界，整组保留原位。');
    if (check && !check.leg(a, b)) return reject('有成员的巡逻线无法通行，整组保留原位。');
    updates.set(p.id, { ...p, x: a.x, y: a.y, end: { ...b } });
  }
  const pins = f.pins.map((p) => updates.get(p.id) ?? p);
  if (
    check &&
    pins.some(
      (p) =>
        updates.has(p.id) && pins.some((q) => q !== p && q.kind === 'patrol' && cell(f, q) === cell(f, p)),
    )
  )
    return reject('有成员会与其他守卫在同一格出发，整组保留原位。');
  return { field: { ...f, pins } };
}

export function unitPanel(f: Field, group?: number) {
  const units = patrolUnits(f);
  if (!units.length) return '';
  const team = units.find((t) => t.group === group);
  const head =
    '<button type="button" id="edit-group" aria-expanded="' +
    !!team +
    '">' +
    (team ? '收起整组调整' : '整组调整巡逻') +
    '</button>';
  if (!team) return head;
  const n = team.group + 1;
  const options = units
    .map(
      (t) =>
        '<option value="' +
        t.group +
        '"' +
        (team === t ? ' selected' : '') +
        '>第 ' +
        (t.group + 1) +
        ' 组 · ' +
        t.duty +
        ' · ' +
        (t.complete ? t.members.length + ' 人' : '缺员') +
        (t.changed ? ' · 已改' : '') +
        '</option>',
    )
    .join('');
  const control = (key: string, label: string, aria = label) =>
    '<button type="button" data-unit="' +
    key +
    '" aria-label="' +
    aria +
    '"' +
    (!team.complete || (key === 'restore' && !team.changed) ? ' disabled' : '') +
    '>' +
    label +
    '</button>';
  return (
    head +
    '<div id="unit-controls"><div class="row"><select id="unit-id" aria-label="巡逻组">' +
    options +
    '</select><button type="button" id="find-unit"' +
    (!team.members.length ? ' disabled' : '') +
    '>定位</button></div>' +
    (team.complete
      ? '<p>实线为当前路线，虚线为生成时的路线。每次平移一格，顺转以首名守卫的起点为轴。</p>'
      : '<p>成员已移除，请先撤销删除或选择其他组。</p>') +
    '<div class="unit-shift">' +
    control('west', '←', '整组左移') +
    control('north', '↑', '整组上移') +
    control('south', '↓', '整组下移') +
    control('east', '→', '整组右移') +
    '</div>' +
    '<div class="tools">' +
    control('turn', '顺转 90°') +
    control('reverse', '交换起终点') +
    '</div>' +
    control('restore', '恢复本组生成路线') +
    (team.complete && f.surface
      ? '<button type="button" data-unit-probe="' +
        team.group +
        '" aria-expanded="false" aria-controls="unit-probe">比较第 ' +
        n +
        ' 组沿途观察</button><div class="watch-probe" id="unit-probe" hidden></div>'
      : '') +
    '</div>'
  );
}

export function drawUnit(g: CanvasRenderingContext2D, f: Field, group: number, s: number) {
  const team = patrolUnits(f).find((t) => t.group === group);
  if (!team || s <= 0) return;
  g.save();
  const line = (a: Vector2, b: Vector2) => {
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  };
  if (team.changed) {
    g.strokeStyle = '#ffcb89';
    g.lineWidth = 2 / s;
    g.setLineDash([5 / s, 4 / s]);
    for (const { start, end } of team.base) line(start, end);
  }
  g.setLineDash([]);
  for (const [i, p] of team.members.entries()) {
    g.strokeStyle = '#102221';
    g.lineWidth = 5 / s;
    line(p, p.end);
    g.strokeStyle = '#9bffe0';
    g.lineWidth = 2.5 / s;
    line(p, p.end);
    g.beginPath();
    g.arc(p.x, p.y, (i ? 11 : 14) / s, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(p.end.x, p.end.y, 4 / s, 0, Math.PI * 2);
    g.fillStyle = '#112221';
    g.fill();
    g.stroke();
  }
  g.restore();
}
