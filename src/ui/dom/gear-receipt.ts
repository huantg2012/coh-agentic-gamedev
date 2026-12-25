import type { Belonging } from '@/systems/arsenal/manifest';
import { round2, type GearReport } from '@/systems/arsenal/events';
import { mechanics, debts, type Cost } from '@/systems/arsenal/catalog';
import { printText } from './print-text';

const time = (ms: number) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
const row = (key: string, value: string) =>
  `<div class="gear-fact"><b>${printText(key)}</b><span>${printText(value)}</span></div>`;
const summary = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('　');
const fmt = (n: number) => (n > 0 && n < 0.005 ? '不足 0.01' : String(round2(n)));

export function kitList(items: readonly Belonging[]) {
  const states = { spent: '耗尽', lost: '遗失', left: '留在原地', kept: '随身带回' } as const;
  return (Object.keys(states) as (keyof typeof states)[])
    .map((state) => {
      const list = items.filter((r) => r.state === state);
      if (!list.length) return '';
      const names = list.map((item) => item.name + (item.remaining ? '（余 ' + item.remaining + '）' : ''));
      return row(states[state] + ' ' + list.length, names.join('、'));
    })
    .join('');
}
export function recap(report: GearReport, cargo: string) {
  const t = report.totals;
  const actions = report.actions
    .map((r) => {
      const desc = summary(
        r.line,
        r.clipped !== undefined && r.clipped > 0 && '增伤截去 ' + fmt(r.clipped),
        r.remaining !== undefined && (r.remaining > 0 ? '余 ' + r.remaining : '已损毁'),
      );
      return row(time(r.at) + (r.source ? '　' + r.source : ''), desc);
    })
    .join('');
  const sourceNames: Record<string, string> = {
    natural: '自然',
    detection: '被发现',
    ground: '地面',
    volume_field: '空气',
    'gear-hit': '命中',
    use: '用物',
    defense_side_effect: '守御',
    combat: '交战',
  };
  const bySource = Object.entries(report.pollution)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => (sourceNames[id] ?? '其他') + ' +' + fmt(v))
    .join('　');
  const triggers = Object.entries(report.mechanisms)
    .map(([k, n]) => mechanics[k]!.name + ' ×' + n)
    .join('　');
  const uses = Object.entries(report.costs)
    .map(([k, n]) => {
      const d = debts[k as Cost]!;
      return d.name + ' ×' + round2(n / d.value);
    })
    .join('　');
  const h = report.hazards,
    start = report.initialCosts;
  const lines = [
    t.swings > 0 &&
      row(
        '武器',
        summary(
          '出手 ' + t.swings + ' 次',
          '接触 ' + t.contacts + ' 次',
          '伤敌 ' + t.hits + ' 人次',
          '耐久 −' + t.wear,
        ),
      ),
    t.hits > 0 &&
      row('普通敌人', summary('伤害 ' + fmt(t.damage), '击倒 ' + t.kills, '留伤 ' + t.marked, '破伤 ' + t.opened)),
    t.guarded + t.lostHp + t.protected > 0 &&
      row(
        '普通来击',
        summary(
          '防具抵挡 ' + fmt(t.guarded),
          '代伤抵挡 ' + fmt(t.protected - t.fireBlocked),
          '护身抵挡 ' + fmt(t.fireBlocked),
          '失血 ' + fmt(t.lostHp),
        ),
      ),
    t.expired + t.unusedShield > 0 &&
      row('代伤作废', summary('到期 ' + fmt(t.expired), '用后或离场剩余 ' + fmt(t.unusedShield))),
    h &&
      h.groundLoss + h.groundGuard > 0 &&
      row('危险地面', summary('防具抵挡 ' + fmt(h.groundGuard), '失血 ' + fmt(h.groundLoss))),
    h &&
      h.otherLoss + h.otherGuard > 0 &&
      row('其他环境来击', summary('防具抵挡 ' + fmt(h.otherGuard), '失血 ' + fmt(h.otherLoss))),
    row('污染实增', bySource || '没有正向增量'),
    report.pace && (report.pace.leak + report.pace.hunger + report.pace.sacrifice > 0) &&
      row('其中装备代价', summary(
        report.pace.leak > 0 && '漏息 +' + fmt(report.pace.leak),
        report.pace.hunger > 0 && '饥渴 +' + fmt(report.pace.hunger),
        report.pace.sacrifice > 0 && '献祭 +' + fmt(report.pace.sacrifice),
      )),
    report.pace && row('追击与满污', summary(
      '被追 ' + fmt(report.pace.pursuitMs / 1000) + ' 秒',
      report.pace.firstFullMs === undefined ? '未满污' : '首次满污 ' + time(report.pace.firstFullMs),
    )),
    row(
      '满污',
      summary(
        '累计 ' + fmt(t.saturatedMs / 1000) + ' 秒',
        '新增同化 ' + fmt(t.assimilation),
        t.truncated > 0 && '封顶截去 ' + fmt(t.truncated),
      ),
    ),
    t.tools > 0 &&
      row(
        '主动用物',
        summary(
          '原能力 ' + (t.tools - t.openedTools) + ' 次',
          '破封 ' + t.openedTools + ' 件',
          '缝肉 +' + fmt(t.healed),
          '析污 −' + fmt(t.purged),
        ),
      ),
    t.oversupply + t.converted > 0 &&
      row('恢复溢出', summary('包扎 ' + fmt(t.converted), '浪费 ' + fmt(t.oversupply))),
    t.freedMs + t.tracedMs > 0 &&
      row('维持时间', summary('脱缚 ' + fmt(t.freedMs / 1000) + ' 秒', '回迹 ' + fmt(t.tracedMs / 1000) + ' 秒')),
    t.searches + t.rushed + t.cancelled > 0 &&
      row(
        '翻找与用物',
        summary('翻找 ' + t.searches + ' 次', '抢收 ' + t.rushed + ' 次', '中断 ' + t.cancelled + ' 次'),
      ),
    t.noise > 0 &&
      row(
        '装备发声',
        summary('疑声 ' + (t.noise - t.alerts) + ' 次', '警声 ' + t.alerts + ' 次', '仅计发声，未计听者'),
      ),
    start &&
      start.drag + start.veil + start.leak > 0 &&
      row(
        '出发时的异化',
        summary(
          start.drag > 0 && '拖步 · 移速 −' + start.drag + '%',
          start.veil > 0 && '蒙眼 · 视距 −' + start.veil + ' 点',
          start.leak > 0 && '漏息 · 自然污染 +' + start.leak + '%',
        ),
      ),
    !!uses && row('事件代价', uses),
    !!triggers && row('机制触发', triggers),
    t.fires + t.overflow > 0 && row('余火', summary('取得 ' + t.fires, '消耗 ' + t.spent, '溢出 ' + t.overflow)),
  ]
    .filter(Boolean)
    .join('');
  const views = [
    ['实物去向', cargo || row('携归', '没有物件')],
    ['装备表现', lines],
    [
      '行动记录',
      actions
        ? (report.sequence > report.actions.length ? row('最近 64 次', '按时间倒序排列') : '') + actions
        : row('行动', '未出手或使用物件'),
    ],
  ];
  return `<nav class="receipt-tabs" aria-label="本趟报告">${views.map(([label], i) => `<button type="button" data-receipt="${i}" aria-pressed="${!i}"><kbd>${i + 1}</kbd> ${label}</button>`).join('')}</nav>
  <div class="scroll-area result-manifest gear-manifest"><div>${views.map(([, body], i) => `<div data-receipt-page="${i}" ${i ? 'hidden' : ''}>${body}</div>`).join('')}</div></div>`;
}
export function bindRecap(root: HTMLElement) {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-receipt]'));
  const area = root.querySelector<HTMLElement>('.gear-manifest');
  if (!area) return () => {};
  const pages = Array.from(area.querySelectorAll<HTMLElement>('[data-receipt-page]'));
  const pick = (i: number) => {
    tabs.forEach((b, k) => {
      b.setAttribute('aria-pressed', String(i === k));
      pages[k]!.hidden = i !== k;
    });
    area.scrollTop = 0;
    area.dispatchEvent(new Event('scroll'));
  };
  const key = (e: KeyboardEvent) => {
    if (!e.altKey && !e.ctrlKey && !e.metaKey && /^[123]$/.test(e.key)) {
      e.preventDefault();
      pick(Number(e.key) - 1);
    }
  };
  tabs.forEach((b, i) => b.addEventListener('click', () => pick(i)));
  document.addEventListener('keydown', key);
  return () => document.removeEventListener('keydown', key);
}
