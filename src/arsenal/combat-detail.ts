import { inRotation, styles } from '@/systems/arsenal/melee';
import { seriesRows } from '@/systems/arsenal/describe';
import { singleTarget } from '@/systems/arsenal/benchmark';
import type { AttackPlan, GearTotal } from '@/systems/arsenal/projection';
import type { WeaponBase } from '@/systems/arsenal/catalog';
import { facts, heading, fmt, note } from './presentation';

function hitArea(a: AttackPlan) {
  const r = 74,
    theta = (a.width * Math.PI) / 360,
    w = (r * a.width) / 2 / a.reach;
  const path =
    a.mode === 'fan'
      ? `M0 0L${-Math.sin(theta) * r} ${-Math.cos(theta) * r}A74 74 0 ${theta > Math.PI / 2 ? 1 : 0} 1 ${Math.sin(theta) * r} ${-Math.cos(theta) * r}Z`
      : `M${-w} 0V-${r}H${w}V0Z`;
  return `<div class="reach"><svg viewBox="-88 -80 176 94" role="img" aria-label="正前方有效范围示意">
    <g fill="none" stroke="#649f9f" stroke-opacity=".44" stroke-dasharray="2 4">
      ${[25, 50, 74].map((v) => `<path d="M${-v} 0a${v} ${v} 0 0 1 ${v * 2} 0"/>`).join('')}<path d="M0 -74V0m-78 0H78"/></g>
    <path d="${path}" fill="#77e5cd33" stroke="#7cdbc0"/><circle r="4.1" fill="#f9d391"/></svg>
    <div><b>${a.targets} 个目标</b>${a.reach} 距离<br>${a.mode === 'fan' ? a.width + '° 扇面' : a.width + ' 宽直道'}</div></div>`;
}

export function combatDetail(b: WeaponBase, plan: AttackPlan, series: readonly AttackPlan[], stats: GearTotal, durability: string) {
  let html =
    (inRotation(b) ? '' : note('这件武器暂时退出正式裂隙，图谱保留原有档案。')) +
    heading(plan.combo ? '三击共用范围' : '出手与覆盖') +
    hitArea(plan) +
    facts([
      ['首次接触', Math.round(plan.contact) + ' 毫秒'],
      [plan.combo ? '单击收势' : '整次间隔', Math.round(plan.interval) + ' 毫秒'],
      ...seriesRows(series),
      ['挥空 / 击中 / 击倒声半径', [plan.swing, plan.hit, plan.kill].join(' / ')],
      ['耐久上限', durability],
    ]);
  if (plan.combo) html += note(styles[b.id]!.role + '。接触时刻从首次出手起算。');
  const samples = singleTarget(series, stats.values.ward, stats.condition.pollution);
  html +=
    heading('单敌击倒试算') +
    '<table><thead><tr><th>敌人生命</th><th>击数</th><th>平均秒</th><th>命中污染</th></tr></thead><tbody>' +
    samples
      .map(
        (row) =>
          '<tr><th>' +
          row.health +
          '</th><td>' +
          row.range +
          '</td><td>' +
          fmt(row.expectedMs / 1000) +
          '</td><td>+' +
          fmt(row.expectedCost) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>';
  html += note('固定当前属性，对一名无伤敌人连续命中。列出最少至最多击数。时间算至致命一击，污染取平均实付值。');
  html +=
    '<details><summary>各次击倒概率</summary>' +
    samples
      .map((r) =>
        note(r.health + ' 生命　' + r.outcomes.map((o) => o.hits + ' 击 ' + fmt(o.probability * 100) + '%').join('　')),
      )
      .join('') +
    '</details>';
  html +=
    note(b.grip + '。' + b.attack + '。') +
    `<details><summary>命中与挥空</summary>${note('命中时，' + b.on_hit + '。') + note('挥空时，' + b.on_miss + '。') + note(b.lamp + '。')}</details>`;
  return html;
}
