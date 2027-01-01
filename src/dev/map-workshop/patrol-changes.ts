import type { TileCoord, Vector2 } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import { duties, type Field, type Pin } from './model';
import { patrolStartConflicts } from './patrol-starts';

type Side = 'before' | 'after';
type Team = { group: number; before: EnemySpawnData[]; after: EnemySpawnData[] };
const original = (f: Field) => f.record.meta.replacedPatrols ?? [];
const sides: readonly Side[] = ['before', 'after'];
const names = { before: '原岗', after: '新岗', manual: '手动', missing: '缺员' };

// Group and stable member IDs come from the generator. Draft pins may be
// reordered, deleted, retyped or supplemented with unrelated patrols.
function teams(f: Field): Team[] {
  const old = original(f);
  const groups = new Set(old.map((p) => p.watch?.group));
  const list: Team[] = [];
  for (const group of groups) {
    if (group === undefined) continue;
    const before = old.filter((p) => p.watch?.group === group);
    const after = f.record.patrols.filter((p) => p.watch?.group === group);
    if (
      before.length === after.length &&
      before.every((p) => after.some((q) => p.id === q.id)) &&
      [...before, ...after].every((p) => p.patrol.waypoints[1])
    )
      list.push({ group, before, after });
  }
  return list.sort((a, b) => a.group - b.group);
}

// Match draftPatrols' actual grid coordinates, including imported off-centre pins.
function follows(f: Field, p: Pin, post: EnemySpawnData) {
  const onTile = (v: Vector2, t: TileCoord) =>
    Math.floor(v.x / f.unit) === t.col && Math.floor(v.y / f.unit) === t.row;
  const end = post.patrol.waypoints[1];
  return p.kind === 'patrol' && !!p.end && !!end && onTile(p, post.spawn) && onTile(p.end, end);
}

/** Use this source only for the original duty, facing and patrol rule.
 * Keep the species selected on the live pin. */
export function beforePatrol(f: Field, pin: Pin): EnemySpawnData | undefined {
  const old = original(f).find((e) => e.id === pin.id);
  if (!old || !follows(f, pin, old)) return;
  const current = f.record.patrols.find((e) => e.id === pin.id);
  if (current && current.watch?.group === old.watch?.group && !follows(f, pin, current)) return old;
}

function status(f: Field, team: Team): { state: keyof typeof names; count: number } {
  const pins = f.pins.filter((p) => p.kind === 'patrol' && team.after.some((post) => post.id === p.id));
  const count = pins.length;
  if (count !== team.after.length) return { state: 'missing', count };
  for (const side of ['after', 'before'] as const)
    if (team[side].every((post) => pins.some((p) => p.id === post.id && follows(f, p, post))))
      return { state: side, count };
  return { state: 'manual', count };
}

const centre = (t: TileCoord, unit: number) => ({ x: (t.col + 0.5) * unit, y: (t.row + 0.5) * unit });

/** Keep a blocked variant distinct from an unchanged one. A comparison
 * must never label the current formation as a rejected alternative. */
export function patrolLineOption(f: Field, group: number, source: Side): Field | undefined {
  const team = teams(f).find((t) => t.group === group);
  if (!team || !sides.includes(source)) return f;
  const current = status(f, team).state;
  if (current === 'missing' || current === source) return f;
  const pins = f.pins.map((p) => {
    const post = team[source].find((e) => e.id === p.id);
    if (!post || p.kind !== 'patrol' || follows(f, p, post)) return p;
    return { ...p, ...centre(post.spawn, f.unit), end: centre(post.patrol.waypoints[1]!, f.unit) };
  });
  const conflicts = patrolStartConflicts(f, pins);
  if (team[source].some((p) => conflicts.has(p.id))) return;
  return { ...f, pins };
}

export function applyPatrolLine(f: Field, group: number, source: Side): Field {
  return patrolLineOption(f, group, source) ?? f;
}

export function changesPanel(f: Field, open: boolean): string {
  const list = teams(f);
  const policy = {
    1: '第一套巡逻。重新生成时会复核两岸的来路和直达撤离。',
    2: '第二套巡逻。已核对两岸来路，重新生成时会再查直达撤离。',
    3: '第三套巡逻。换岗时核对两岸来路和两组守卫同时离开直达路线的风险。',
  };
  const rule = f.grade === 'severe' && f.record.watchRule
    ? '<p class="note" id="watch-rule">重污染 · ' + policy[f.record.watchRule] + '</p>' : '';
  if (!list.length) return rule;
  const toggle = rule + `<button type="button" id="toggle-changes" aria-expanded="${open}" aria-pressed="${open}"
    aria-controls="patrol-changes">换岗对照 · ${list.length} 组 ${open ? '▴' : '▾'}</button>`;
  if (!open) return toggle + '<div id="patrol-changes" hidden></div>';
  const rows = list.map((team) => {
    const n = team.group + 1;
    const { state, count } = status(f, team);
    const missing = state === 'missing';
    const size = missing ? count + '/' + team.after.length : String(count);
    const blocked: string[] = [];
    const buttons = sides.map((side) => {
      const duty = duties[team[side][0]!.watch!.duty];
      const label = names[side] + ' · ' + duty;
      const occupied = !missing && side !== state && !patrolLineOption(f, team.group, side);
      if (occupied) blocked.push(names[side]);
      return `<button type="button" data-watch-change="${team.group}" data-path="${side}"
        aria-label="第 ${n} 组 · ${label}" aria-pressed="${side === state}"${missing || occupied ? ' disabled' : ''}>${label}</button>`;
    });
    return `<div class="change-group">
      <div class="row"><strong>第 ${n} 组</strong><small>${size} 人 · ${names[state]}</small></div>
      <div class="tools">${buttons.join('')}</div>
      ${blocked.length ? '<small class="warning">' + blocked.join('、') + '的起点已被其他守卫占用，请先错开起点。</small>' : ''}
      ${missing ? '<small>有成员已移除，无法整组换岗。</small>' :
        `<button type="button" data-watch-probe="${team.group}" aria-expanded="false"
          aria-controls="watch-probe-${team.group}">对比沿途观察</button>
        <div hidden class="watch-probe" id="watch-probe-${team.group}"></div>`}
    </div>`;
  });
  return toggle + `<div id="patrol-changes">
    <p class="change-key"><span class="before">虚线 · 原岗</span>　<span class="after">实线 · 新岗</span></p>
    <p>点击岗位可切换整组巡逻线，保留当前种类。</p>${rows.join('')}
  </div>`;
}

/** The caller supplies the existing world transform only when the tool is open. */
export function drawPatrolChanges(g: CanvasRenderingContext2D, f: Field, scale: number): void {
  const list = teams(f);
  if (!list.length || !(scale > 0)) return;
  const labels: { x: number; y: number; text: string; color: string }[] = [];
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const team of list) {
    // Paint the dashed path last so a shared stretch still shows both sources.
    for (const side of ['after', 'before'] as const) {
      const old = side === 'before';
      const color = old ? '#f7cb83' : '#77e2d2';
      const posts = team[side];
      let x = 0,
        y = 0;
      g.setLineDash(old ? [5 / scale, 5 / scale] : []);
      g.beginPath();
      for (const post of posts) {
        const a = centre(post.spawn, f.unit);
        const b = centre(post.patrol.waypoints[1]!, f.unit);
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        x += (a.x + b.x) / (2 * posts.length);
        y += (a.y + b.y) / (2 * posts.length);
      }
      g.strokeStyle = '#0b1919cb';
      g.lineWidth = 4 / scale;
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = 1.9 / scale;
      g.stroke();
      // One small label per formation, never a panel covering the terrain.
      const offset = (old ? -14 : 14) / scale;
      y += offset;
      while (labels.some((l) => Math.abs(l.x - x) < 36 / scale && Math.abs(l.y - y) < 15 / scale))
        y += offset;
      labels.push({ x, y, text: (old ? '原' : '新') + (team.group + 1) + '组', color });
    }
  }
  g.setLineDash([]);
  g.font = '600 ' + 12 / scale + 'px "PingFang SC",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.strokeStyle = '#0b1919';
  g.lineWidth = 3 / scale;
  for (const label of labels) {
    g.strokeText(label.text, label.x, label.y);
    g.fillStyle = label.color;
    g.fillText(label.text, label.x, label.y);
  }
  g.restore();
}
