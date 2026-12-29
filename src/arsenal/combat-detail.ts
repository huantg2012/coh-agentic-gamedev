import { inRotation, styles } from '@/systems/arsenal/melee';
import { distance, seconds, soundRange } from '@/systems/arsenal/wording';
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
    <div><b>最多 ${a.targets} 个目标</b>距离 ${distance(a.reach)}<br>${a.mode === 'fan' ? a.width + '° 扇面' : '宽度 ' + distance(a.width)}</div></div>`;
}

export function combatDetail(b: WeaponBase, plan: AttackPlan, series: readonly AttackPlan[], stats: GearTotal, durability: string) {
  let html =
    (inRotation(b) ? '' : note('目前在裂隙中找不到这件武器，仍可在这里查看。')) +
    heading(plan.combo ? '三击的攻击范围' : '攻击范围') +
    hitArea(plan) +
    facts([
      ...(series.length > 1 ? [] : [['出手到命中', seconds(plan.contact)]]),
      ['单击用时', seconds(plan.interval)],
      ...seriesRows(series),
      ['挥动声传出', soundRange(plan.swing)],
      ['命中声传出', soundRange(plan.hit)],
      ['击倒声传出', soundRange(plan.kill)],
      ['耐久上限', durability],
    ]);
  if (plan.combo) html += note(styles[b.id]!.role + '。三次命中时间从首次出手算起。');
  const samples = singleTarget(series, stats.values.ward, stats.condition.pollution);
  html +=
    heading('击倒一个敌人需要多久') +
    '<table><thead><tr><th>敌人生命</th><th>击数</th><th>平均耗时（秒）</th><th>平均污染</th></tr></thead><tbody>' +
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
  html += note('按当前属性连续攻击一名满血敌人，每击都命中。表中列出击倒所需的最少和最多击数，以及到最后一击为止的平均耗时和新增污染。');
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
