import type { Belonging } from '@/systems/arsenal/manifest';
import { breach, qualities } from '@/generated/arsenal-data';
import { injuryText, round2, type GearReport } from '@/systems/arsenal/events';
import { mechanics, debts, type Cost } from '@/systems/arsenal/catalog';
import { breachEffect, seconds, soundRange } from '@/systems/arsenal/wording';
import { bodyPercent } from '@/ui/assimilation-readout';
import { printText } from './print-text';

const time = (ms: number) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
const row = (key: string, value: string, rank?: number) =>
  `<div class="gear-fact"><b>${printText(key)}${rank ? ' ' + gradeSealHtml(rank) : ''}</b><span>${printText(value)}</span></div>`;
const summary = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('　');
const fmt = (n: number) => (n > 0 && n < 0.005 ? '不足 0.01' : String(round2(n)));

// Earlier runs persisted formatted lines. Recognize the old event templates
// only, never transform the source name, the manifest, or the saved action.
function eventText(line: string, savedSound?: number) {
  if (/^命中 \d+ 人 · \d/.test(line)) {
    return line
      .replace(/(\d) 破伤(?= \/ | · 污染 \+)/g, '$1 撕开裂伤')
      .replace(/(\d) 留伤(?= \/ | · 污染 \+)/g, '$1 留下裂伤')
      .replace(/(\d) 受限(?= \/ | · 污染 \+)/g, '$1 行动受限')
      .replace(/（截去 (\d+(?:\.\d+)?)）/, '（已达上限，未增加 $1）')
      .replace(/ · 耗火(?= · |$)/, ' · 余火 −1')
      .replace(/ · 饥渴 \+(\d+) 基础污染/, ' · 饥渴另计 +$1 基础污染');
  }
  if (/^(?:(?:来击|敌人攻击) \d+(?:\.\d+)?|危险地面|环境来击|环境伤害) · 挡下 /.test(line))
    return line.replace(/^来击 /, '敌人攻击 ').replace(/^环境来击 · /, '环境伤害 · ')
      .replace(/ · 挡下 0(?= · )/, '')
      .replace(/ · (?:失血 |生命 −)(\d+(?:\.\d+)?)$/, (_, lost) => ' · ' + injuryText(Number(lost)));
  if (line === '翻找中断 · 退还预留的余火') return '翻找中断 · 未消耗余火';
  if (line === '破封中断，物件保留') return '破封中断，物品没有消耗';
  if (line === '未能记下破封，物件保留') return '破封未能保存，物品没有消耗';
  if (line.startsWith('代伤到期 · '))
    return line.replace(/^代伤到期 · (\d+(?:\.\d+)?) 点作废$/, '代伤失效，剩余 $1 点未用');

  // These checkpoints stored tiles rounded to two decimals. The original
  // display scale was always 32 units per tile, including in finer worlds.
  const oldSound = / · 声音传出 (\d+(?:\.\d{1,2})?) 格(?:（含低语增加的 (\d+(?:\.\d{1,2})?) 格）)?(?= · |$)/;
  if (oldSound.test(line)) {
    const fromTiles = (tiles: string) => Math.round(Number(tiles) * 32);
    return line.replace(oldSound, (_, radius, extra) => ' · 声音传出 ' + soundRange(savedSound ?? fromTiles(radius)) +
      (extra ? '（含低语增加的 ' + soundRange(fromTiles(extra)) + '）' : ''));
  }
  const parts = line.split(' · ');
  const search = /^翻找 (\d+(?:\.\d+)?) 毫秒$/.exec(parts[0]!);
  if (search) {
    parts[0] = '翻找用时 ' + seconds(Number(search[1]));
  } else {
    const at = /^余 \d+ (?:次全耗|→ \d+)$/.test(parts[0]!) ? 1 : 0;
    const effect = parts[at];
    if (effect === '原能力') parts[at] = '使用原能力';
    else {
      const old = /^(\S+) (\d+(?:\.\d+)?)([^\d.\s]+)$/.exec(effect ?? '');
      const entry = old && breach.find(b => b.name === old[1] && b.unit === old[3]);
      if (!entry) return line;
      parts[at] = entry.name + ' · ' + breachEffect(entry.kind, Number(old[2]));
    }
    if (at) parts[0] = parts[0]!.replace(/^余 (\d+) 次全耗$/, '用完剩余 $1 次').replace(/^余 /, '剩余次数 ');
  }
  return parts.map(part => {
    const sound = /^声半径 (?:(\d+) → )?(\d+)$/.exec(part);
    if (sound) {
      const radius = Number(sound[2]), extra = radius - Number(sound[1] ?? radius);
      return (radius ? '声音传出 ' + soundRange(radius) : '无声') +
        (extra > 0 ? '（含低语增加的 ' + soundRange(extra) + '）' : '');
    }
    if (part === '未达拾火条件') return '声音太响，未能拾火';
    return part.replace(/^包扎 (\d+)$/, '包扎 · 代伤 +$1').replace(/^浪费 (\d+(?:\.\d+)?)$/, '多余 $1 点未生效');
  }).join(' · ');
}

/** The receipt can outlive the item and is also rendered without a DOM. */
export function gradeSealHtml(rank?: number) {
  const label = rank && qualities[rank - 1]?.display_name;
  return label ? `<span class="gear-seal">${printText(label)}</span>` : '';
}

export function kitList(items: readonly Belonging[]) {
  const groups = [
    ['lost', '遗失'], ['broken', '损坏'], ['spent', '耗尽'], ['left', '留在原地'], ['kept', '带回原物'],
  ] as const;
  return groups.map(([state, title]) => {
    const list = items.filter(item =>
      (item.state === 'spent' && item.qualityRank ? 'broken' : item.state) === state);
    if (!list.length) return '';
    const names = list.map(item => {
      const left = item.remaining
        ? `<small>${item.qualityRank ? '耐久 ' : '余 '}${item.remaining}</small>` : '';
      return `<li><span>${printText(item.name)}</span>${gradeSealHtml(item.qualityRank)}${left}</li>`;
    });
    return `<section class="kit-list" data-state="${state}"><h3>${title} ${list.length}</h3><ul>${names.join('')}</ul></section>`;
  }).join('');
}
export function recap(report: GearReport, cargo: string, belongings: readonly Belonging[] = []) {
  const t = report.totals;
  // A broken weapon is already gone from inventory. Match its receipt by
  // physical ID, and stamp only the first row of a continuous attack.
  const ranks = new Map(belongings.map(item => [item.id, item.qualityRank]));
  const actions = report.actions
    .map((r, index) => {
      const desc = summary(
        eventText(r.line, r.sound),
        r.clipped !== undefined && r.clipped > 0 && '额外伤害超出上限 ' + fmt(r.clipped),
        r.remaining !== undefined && (r.remaining > 0 ? '剩余耐久 ' + r.remaining : '武器已损毁'),
      );
      const stamp = r.source && r.itemId && r.itemId !== report.actions[index - 1]?.itemId
        ? ranks.get(r.itemId) : undefined;
      return row(time(r.at) + (r.source ? '　' + r.source : ''), desc, stamp);
    })
    .join('');
  const sourceNames: Record<string, string> = {
    natural: '自然增长',
    detection: '被发现',
    ground: '危险地面',
    volume_field: '空气',
    'gear-hit': '命中',
    use: '使用污染物',
    defense_side_effect: '供奉影响',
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
          '命中 ' + t.contacts + ' 次',
          '伤敌 ' + t.hits + ' 人次',
          t.wear ? '耐久 −' + t.wear : '未消耗耐久',
        ),
      ),
    t.hits > 0 &&
      row('普通敌人', summary('伤害 ' + fmt(t.damage), '击倒 ' + t.kills, '造成裂伤 ' + t.marked, '撕开裂伤 ' + t.opened)),
    t.guarded + t.lostHp + t.protected > 0 &&
      row(
        '敌人攻击',
        summary(
          t.guarded > 0 && '防具抵挡 ' + fmt(t.guarded),
          t.protected > t.fireBlocked && '代伤抵挡 ' + fmt(t.protected - t.fireBlocked),
          t.fireBlocked > 0 && '护身抵挡 ' + fmt(t.fireBlocked),
          injuryText(t.lostHp),
        ),
      ),
    t.expired + t.unusedShield > 0 &&
      row('未用完的代伤', summary('过期 ' + fmt(t.expired), '抵挡攻击或离开时剩余 ' + fmt(t.unusedShield))),
    h &&
      h.groundLoss + h.groundGuard > 0 &&
      row('危险地面', summary(h.groundGuard > 0 && '防具抵挡 ' + fmt(h.groundGuard), injuryText(h.groundLoss))),
    h &&
      h.otherLoss + h.otherGuard > 0 &&
      row('其他环境伤害', summary(h.otherGuard > 0 && '防具抵挡 ' + fmt(h.otherGuard), injuryText(h.otherLoss))),
    row('污染来源', bySource || '本趟没有增加污染'),
    report.pace && (report.pace.leak + report.pace.hunger + report.pace.sacrifice > 0) &&
      row('其中装备带来的污染', summary(
        report.pace.leak > 0 && '漏息 +' + fmt(report.pace.leak),
        report.pace.hunger > 0 && '饥渴 +' + fmt(report.pace.hunger),
        report.pace.sacrifice > 0 && '献祭 +' + fmt(report.pace.sacrifice),
      )),
    report.pace && row('追击与污染', summary(
      '被追 ' + fmt(report.pace.pursuitMs / 1000) + ' 秒',
      report.pace.firstFullMs === undefined ? '污染未满' : '污染首次达到上限 ' + time(report.pace.firstFullMs),
    )),
    row(
      '污染满后',
      summary(
        '累计 ' + fmt(t.saturatedMs / 1000) + ' 秒',
        '满污停留增加同化 ' + bodyPercent(t.assimilation),
        t.truncated > 0 && '超出上限的污染 ' + fmt(t.truncated),
      ),
    ),
    t.tools > 0 &&
      row(
        '使用污染物',
        summary(
          '原能力 ' + (t.tools - t.openedTools) + ' 次',
          '破封 ' + t.openedTools + ' 件',
          t.healed > 0 && '缝肉恢复 ' + fmt(t.healed) + ' 点生命',
          t.purged > 0 && '析污清除 ' + fmt(t.purged) + ' 点污染',
        ),
      ),
    t.oversupply + t.converted > 0 &&
      row('多余的恢复量', summary('包扎转为代伤 ' + fmt(t.converted), '未生效 ' + fmt(t.oversupply))),
    t.freedMs + t.tracedMs > 0 &&
      row('持续时间', summary('脱缚 ' + fmt(t.freedMs / 1000) + ' 秒', '回迹 ' + fmt(t.tracedMs / 1000) + ' 秒')),
    t.searches + t.rushed + t.cancelled > 0 &&
      row(
        '翻找与破封',
        summary('翻找 ' + t.searches + ' 次', '抢收 ' + t.rushed + ' 次', '中断 ' + t.cancelled + ' 次'),
      ),
    t.noise > 0 &&
      row(
        '装备声响',
        summary('可能引起怀疑 ' + (t.noise - t.alerts) + ' 次', '可能引来搜查 ' + t.alerts + ' 次', '按发声次数统计'),
      ),
    start &&
      start.drag + start.veil + start.leak > 0 &&
      row(
        '出发时的异化',
        summary(
          start.drag > 0 && '拖步 · 移速 −' + start.drag + '%',
          start.veil > 0 && '蒙眼 · 视距 −' + start.veil + '%',
          start.leak > 0 && '漏息 · 污染自然增长速度 +' + start.leak + '%',
        ),
      ),
    !!uses && row('异化触发次数', uses),
    !!triggers && row('特殊效果触发次数', triggers),
    t.fires + t.overflow > 0 && row('余火', summary('取得 ' + t.fires, '消耗 ' + t.spent, '存满后损失 ' + t.overflow)),
  ]
    .filter(Boolean)
    .join('');
  const views = [
    ['物品去向', cargo || row('带回物品', '没有带回物品')],
    ['装备表现', lines],
    [
      '行动记录',
      actions
        ? (report.sequence > report.actions.length ? row('最近 64 次', '最近的行动排在前面') : '') + actions
        : row('行动', '暂无记录'),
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
