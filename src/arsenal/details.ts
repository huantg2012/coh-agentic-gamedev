import { breach, qualities } from '@/generated/arsenal-data';
import { CATALOG_ITEMS, CATALOG_ABILITIES } from '@/generated/contaminant-catalog-data';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import type { BreachKind } from '@/types/inventory-types';
import {
  catalog,
  affixes,
  statDefs,
  mechanics,
  debts,
  charms,
  isWeapon,
  armorSlot,
  groups,
  gates,
  valueOf,
  gearOf,
} from '@/systems/arsenal/catalog';
import { breachEffect, seconds } from '@/systems/arsenal/wording';
import { price, amountText, statText } from '@/systems/arsenal/describe';
import { breachOf, doseFor, useOf } from '@/systems/arsenal/tools';
import { caseRun, experiments, outfits, example, variants, encounters, metricNames } from '@/systems/arsenal/cases';
import { counts, root, get, type Entry } from './graph';
import { mark, reference } from './ornament';

import { plain, note, heading, facts, fmt, metricValue, viewers, type Showcase } from './presentation';
import { itemSheet } from './study';

const word = (key: string, text?: string) => `<button data-to="${key}" class="word">${text ?? get(key).name}</button>`;
const cost = (key: keyof typeof debts, text = '') =>
  `<div class="warning">${mark('cost')}<div>${word('cost:' + key, price(debts[key]!.id))}${text ? note(text) : ''}</div></div>`;

const tier = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
const stages = ['弱效', '一阶', '二阶', '三阶'];
const select = (id: string, label: string, html: string) =>
  `<label class="row">${label}<select data-input="${id}" id="${id}">${html}</select></label>`;
const option = (id: string, name: string, selected: string) =>
  `<option value="${id}"${id === selected ? ' selected' : ''}>${name}</option>`;
function tabs(key: string, labels: readonly string[], index: number, cls = '') {
  return `<div class="tabs ${cls}">${labels.map((name, i) => `<button data-change="${key}" data-i="${i}" aria-pressed="${i === index}">${name}</button>`).join('')}</div>`;
}
function see(keys: string[]) {
  return `<div class="jump">${keys.map((key) => reference(key)).join('')}</div>`;
}
const breachHint = {
  heal: '站定后缝合伤口。生命已满时无法使用。',
  purge: '站定后清除一部分污染。同化不会减轻。',
  shield: '抵挡下一次普通敌人攻击的一部分伤害，12 秒后失效。',
  free: '只有被地面拖慢时才能使用。暂时免受地面减速，仍会受到地面伤害。',
  trace: '显示最近走过的路，持续 8 秒。',
  rush: '靠近可翻找的物品再使用。只缩短本次翻找时间，僵指仍会拖慢动作。',
};
const sourceTips: Record<string, string> = {
  loot: '标记后，游戏会分别记录连续几次没找到指定类别和指定装备。换目标会重新计数。',
  rank: '侵染的数值词缀为Ⅰ档，深染为Ⅰ或Ⅱ档，尽染为Ⅱ或Ⅲ档。尽染防具的前缀固定为Ⅲ档。四档都保留异化。',
  offer: '自然掉落且带词缀的装备可在积累供奉点前定向一次。侵染替换唯一词缀，深染与尽染只换后缀，前缀强度不变。完成供奉后才能装配。',
  carry: '负重不超过一半时满足轻载，超过四分之三时满足重载。调整容量会同时改变这两道界线。',
  combat: '攻击范围取决于出手时面对的方向和当时的属性。选中一把武器，可分段查看命中和挥空动作。',
  fire: '先选一条取火机制，再安排用火的时机。每份余火还会减轻 10% 的负重减速。',
  p: '污染降到 75 以下时，高污染词缀会暂时失效。使用缝肉也会增加污染，记得给回程留出余量。',
};
const eventTitles: Record<string, string> = {
  wind: '攻击起手',
  kit: '整装',
  hit: '命中后',
  hurt: '承受攻击',
  contact: '接触时',
  search: '翻找',
  use: '使用成功后',
  move: '移动',
  kill: '击倒',
  search_begin: '开始翻找',
  search_end: '翻找完成',
  after: '结算后',
};
export function detailPane(host: HTMLElement, onModelChange?: () => void) {
  const sheet = itemSheet(host, onModelChange);
  let n = get(root),
    show: Showcase = { id: '', name: '' };
  const fresh = () => ({
    variant: 3,
    scene: 0,
    damage: 0,
    charge: 0,
    grade: 2,
  });
  let s = fresh();
  function buildDetail() {
    const x = experiments.find((e) => e.id === n.id),
      kit = outfits.find((e) => e.id === n.id),
      scene = encounters[s.scene]!;
    const args: { specs: readonly string[]; scenario: Parameters<typeof caseRun>[1] } = x
      ? example(x, s.variant)
      : { specs: kit!.settings, scenario: scene.settings };
    const rng = Array(64).fill([0, 0.5, 0.99999][s.damage]);
    const result = caseRun(args.specs, args.scenario, rng),
      { initialAttack: a, metrics, names } = result;
    const gear = plain();
    gear.charm = args.scenario.charm ?? null;
    for (const item of result.items) {
      const b = catalog[gearOf(item)!.definitionId]!;
      gear[isWeapon(b) ? 'weapon' : armorSlot(b)] = b.id;
    }
    for (const [i, [key]] of (args.scenario.tools ?? []).entries()) gear.tools[i] = String(key);
    show = { id: a.base, name: n.name, wear: gear, plan: a, slot: 'weapon' };
    let html = note(n.desc) + viewers(show);
    if (x)
      html +=
        tabs('variant', variants, s.variant, 'six') +
        note(s.variant === 4 ? x.fail : s.variant === 5 ? x.alt : x.lesson);
    else
      html +=
        tabs(
          'scene',
          encounters.map((c) => c.name),
          s.scene,
        ) + note(scene.text);
    html += heading('同一情境下的结果') + tabs('damage', ['伤害下限', '中间值', '伤害上限'], s.damage);
    const preferred = x?.goal ?? 'kills',
      compare = ['kills', 'hp', 'speed'].includes(preferred) ? preferred : 'damage';
    const columns = Array.from(
      new Set([preferred, compare === 'hp' ? 'kills' : 'hp', compare === 'kills' ? 'damage' : 'kills']),
    );
    if (columns.length < 3) columns.push('speed');
    const rows = (x ? variants : outfits.map((e) => e.name))
      .map((name, i) => {
        const params = x ? example(x, i) : { specs: outfits[i]!.settings, scenario: scene.settings };
        const run = caseRun(params.specs, params.scenario, rng);
        const action = x ? `data-change="variant" data-i="${i}"` : `data-to="build:${outfits[i]!.id}"`;
        return `<tr class="${(x ? s.variant === i : kit === outfits[i]) ? 'now' : ''}"><th><button ${action}>${name}</button></th>${columns.map((k) => `<td>${metricValue(k, run.metrics[k]!)}</td>`).join('')}</tr>`;
      })
      .join('');
    html += `<table><thead><tr><th>组合</th>${columns.map((k) => `<th>${metricNames[k]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
    html += note('所有搭配都按所选的伤害档位计算。');
    html +=
      heading('穿戴与用法') +
      result.items
        .map((item, i) => reference('base:' + gearOf(item)!.definitionId, names[i], x && i < 2 ? ['甲', '乙'][i] : ''))
        .join('');
    if (gear.charm) html += reference('charm:' + gear.charm, undefined, '灯饰');
    for (const [id, mode] of args.scenario.tools ?? [])
      html += reference('relic:' + id, undefined, typeof mode === 'number' ? breach[mode]!.name : '原能力');
    html += facts([
      ['初始负重', fmt(result.startWeight / 10) + ' / ' + fmt(result.capacity / 10)],
      ['最终污染', fmt(result.p)],
      ['总用时', fmt(result.clock / 1000) + ' 秒'],
      ...Object.entries(metrics)
        .filter(([k]) => !columns.includes(k))
        .map(([k, v]) => [metricNames[k]!, metricValue(k, v)]),
    ]);
    html +=
      heading('逐步回放') +
      `<ol class="steps">${result.timeline.map((t) => `<li><strong>${t.step}</strong> ${t.text}<small>生命 ${fmt(t.hp)} · 污染 ${fmt(t.p)} · 余火 ${t.fire} · 代伤 ${t.shield}</small></li>`).join('')}</ol>`;
    return html + heading('本组合的异化') + result.initial.costs.map((c) => cost(c.id, c.name)).join('');
  }
  function direct() {
    const id = n.id;
    if (n.kind === 'root') {
      return (
        `<div class="folio"><strong>守灯人的行装</strong><p>每件装备都伴随异化。先选一把趁手的武器，再看哪些词缀能与它配合。</p>
        <button class="gold" data-to="base:trident">查看三叉戟 ${mark('right')}</button></div>` +
        heading('从这里开始') +
        reference('weapon', '武器与出手动作', counts.weapon + ' 把') +
        reference('armor', '防具与穿戴部位', '8 处') +
        reference('base:mask_watch', '用护目镜试配词缀', '查看搭配') +
        reference('breach', '回血与清理污染', '6 种用法') +
        heading('试一套搭配') +
        reference('build:pierce', '长矛穿阵', '分击 · 划伤') +
        reference('build:hush', '弯刀潜行', '消声 · 暗伤') +
        reference('build:barb', '倒钩留敌', '缓速 · 钉牢') +
        reference('build', '全部构筑', '22 组')
      );
    }
    if (n.kind === 'build') return buildDetail();
    let html = note(n.desc);
    if (n.kind === 'section' || n.kind === 'group') {
      if (n.kind === 'section' && n.section)
        html = `<div class="total">${counts[n.section]} <small>项</small></div>` + html;
      if (n.key === 'build')
        html +=
          heading('验证联动') +
          see(experiments.map((e) => 'build:' + e.id)) +
          heading('同装换缀') +
          see(outfits.map((e) => 'build:' + e.id));
      else if (n.children.length)
        html +=
          heading(n.kind === 'section' ? '浏览目录' : '全部条目') +
          n.children
            .map((key) => {
              const v = get(key),
                b = v.kind === 'base' ? catalog[v.id] : undefined;
              return reference(
                key,
                undefined,
                b ? debts[b.cost]!.name : v.children.length ? String(v.children.length) : undefined,
              );
            })
            .join('');
    }
    if (n.kind === 'stat') {
      const d = statDefs[id]!;
      html += facts([
        ['生效范围', d.where],
        ['上限', amountText(d.id, d.cap)],
        ['每档增量', amountText(d.id, d.per)],
      ]);
    }
    if (n.kind === 'affix') {
      const d = affixes[id]!;
      html += facts([
        ['位置', get(n.parent).name],
        ['触发', gates[d.when]],
        ['抽取权重', d.weight],
        ...[1, 2, 3].map((t) => [tier[t] + ' 档', statText(d.stat, valueOf(d, t))]),
      ]);
      html += note('同一件装备不能两次增加同一属性，也不能用词缀直接抵消本件的异化。');
    }
    if (n.kind === 'mechanism') {
      const d = mechanics[id]!;
      html += facts([
        ['机制组', groups[d.group]],
        [
          '触发时机',
          eventTitles[d.event] ?? ({ success: '成功后', walk: '行走时' } as Record<string, string>)[d.event]!,
        ],
      ]);
      html += note('每组只能开启一条，每趟最多三条。停用机制时，本件的固定代价仍然生效。');
      html += reference(n.parent, '不能同时启用的效果');
    }
    if (n.kind === 'cost') {
      const d = debts[id]!;
      html =
        cost(d.id, d.hint + '。') +
        facts([
          ['触发时机', d.on],
          ['本件不会出现的词缀', statDefs[d.ban]?.name ?? '无对应词缀'],
        ]) +
        heading('应对') +
        note(d.response + '。');
    }
    if (n.kind === 'guide') {
      if (sourceTips[id]) html += note(sourceTips[id]!);
      if (id === 'rank')
        html += facts(
          qualities.map((q, i) => [q.display_name, Math.min(2, i) + ' 条词缀 · 武器基础耐久 ' + q.max_uses]),
        ) + note('首次保障的侵染撬棍与补发的沾染撬棍均无词缀。供奉、疗愈和定向改造都不改变受染档位。');
    }
    if (n.kind === 'breach') {
      const d = breachOf(id as BreachKind);
      const candidates = Object.values(CATALOG_ITEMS).filter(
        (r) => r.enabled && r.familyId && useOf(r.familyId)?.open === d.name,
      );
      const item = candidates.find((x) => x.grade === s.grade) ?? candidates[0];
      const value = doseFor(d.kind, d.kind, s.grade, 1, 1);
      if (item) {
        const wear = plain();
        wear.tools[0] = item.id;
        wear.weapon = 'crowbar';
        show = {
          id: item.id,
          name: item.name + ' · ' + d.name,
          wear,
          slot: 'tool',
          use: { kind: d.kind, ms: d.kind === 'rush' ? 1200 - value : d.time, name: d.name },
        };
      }
      html =
        viewers(show) +
        note(breachHint[d.kind]) +
        tabs('grade', stages, s.grade) +
        facts([
          ['从未使用时', breachEffect(d.kind, value)],
          ['基础用时', seconds(d.kind === 'rush' ? 1200 - value : d.time)],
          ['允许移动', d.mobile ? '是' : '否'],
        ]);
      html +=
        cost(d.debt, d.hint + '。') +
        (d.extra !== '-' ? cost(d.extra) : '') +
        note('供奉完成后，可在基地让有能力的污染物改作破封。破封成功会消耗整件污染物，原能力不再生效。');
    }
    if (n.kind === 'family') {
      const d = CATALOG_ABILITIES[id as keyof typeof CATALOG_ABILITIES]!,
        u = useOf(id)!;
      html += note(d.stackContract) + cost(u.debt, u.hint + '。') + heading('同种能力') + see(n.children);
    }
    if (n.kind === 'charm') {
      const d = charms[id]!,
        wear = plain();
      wear.charm = id;
      show = { ...show, wear, slot: 'charm' };
      html =
        viewers(show) +
        note(statText(d.stat, d.value)) +
        cost(d.debt, n.desc + '。') +
        note('解锁后可从藏品中选择一件挂上提灯。');
    }
    if (n.kind === 'shell')
      html = viewers(show) + html + note('发现时只显示外壳和实际重量。供奉完成后揭晓物件，外观不能预测里面的能力。');
    if (n.kind === 'relic' || n.kind === 'legacy') {
      const d = CATALOG_ITEMS[id],
        old = CONTAMINANT_DATA[id as keyof typeof CONTAMINANT_DATA];
      const u = d?.familyId ? useOf(d.familyId) : undefined;
      const specialty = n.links.find((r) => r.label === '破封专长')!;
      const special = get(specialty.key).id as BreachKind;
      const grade = d?.grade ?? 1,
        max = d?.baseUses ?? old?.toolUses ?? 1;
      const left = Math.min(max, s.charge || max),
        slot = d?.slot ?? old?.toolType;
      const wear = plain();
      wear.tools[0] = show.id;
      wear.weapon = 'crowbar';
      const mode = breachOf(special);
      show = {
        ...show,
        wear,
        slot: 'tool',
        use: {
          kind: special,
          ms: special === 'rush' ? 1200 - doseFor(special, special, grade, left, max) : mode.time,
          name: mode.name,
        },
      };
      html =
        viewers(show) +
        heading('保留原能力') +
        html +
        facts([
          ['类型', slot === 'passive' ? '被动' : '主动'],
          ['可用次数', max],
          ...(d
            ? [
                ['品阶', stages[grade]!],
                ['重量', d.weight / 10],
              ]
            : []),
        ]) +
        cost(u?.debt ?? (slot === 'passive' ? 'stiff' : 'sting'), u?.hint ?? '') +
        heading('改作一次破封');
      if (max > 1)
        html += select(
          'charge',
          '剩余次数',
          Array.from({ length: max }, (_, i) => option(String(i + 1), i + 1 + ' / ' + max, String(left))).join(''),
        );
      for (const b of breach) {
        const value = doseFor(b.kind, special, grade, left, max);
        if (value)
          html += reference('breach:' + b.kind, (special === b.kind ? '专长 · ' : '简易 · ') + b.name, breachEffect(b.kind, value));
      }
      html += note('破封只承担所选用途的代价，完成后失去整件物品。');
    }
    return html;
  }

  function paint(reset = false) {
    const scroll = host.scrollTop;
    const name = n.key === root ? '三叉戟' : n.name;
    show = { id: n.key === root ? 'trident' : (n.image ?? ''), name };
    const parent = n.parent ? get(n.parent).name : '总览';
    const eyebrow = n.kind === 'root' ? '图谱索引' : parent;
    const title = n.kind === 'root' ? '' : `<h2>${n.name}</h2>`;
    let html = `<div class="eyebrow">${mark(n.section || 'all')} ${eyebrow}</div>` + title + direct();
    const labels = new Set(n.links.map((r) => r.label));
    for (const label of labels) {
      const list = n.links.filter((r) => r.label === label);
      const chips = list
        .map((r) => {
          const target = get(r.key);
          const duplicate =
            target.kind === 'affix' && list.some((other) => other.key !== r.key && get(other.key).name === target.name);
          return word(r.key, duplicate ? get(target.parent).name.slice(0, 2) + ' · ' + target.name : target.name);
        })
        .join('');
      html += heading(label + ' · ' + list.length) + `<div class="chips">${chips}</div>`;
    }
    html += `<button class="copy" data-action="copy">${mark('share')} 复制条目链接</button>`;
    host.innerHTML = html;
    host.scrollTop = reset ? 0 : scroll;
  }
  host.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!btn) return;
    const { change, i, action } = btn.dataset;
    if (action === 'copy') {
      void navigator.clipboard?.writeText(location.href).then(
        () => {
          btn.textContent = '已复制链接';
        },
        () => {
          btn.textContent = location.href;
        },
      );
    }
    if (!change || n.kind === 'base') return;
    if (['scene', 'damage', 'variant', 'grade'].includes(change)) s[change as 'scene'] = Number(i);
    paint();
    host.querySelector<HTMLElement>(`[data-change="${change}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
  });
  host.addEventListener('change', (e) => {
    const field = e.target;
    if (n.kind === 'base' || !(field instanceof HTMLSelectElement)) return;
    const { id, value } = field;
    if (id === 'charge') s.charge = Number(value);
    paint();
    host.querySelector<HTMLElement>('#' + id)?.focus({ preventScroll: true });
  });
  return {
    open(next: Entry, related?: Entry) {
      const { scene, damage } = s;
      s = fresh();
      if (next.kind === 'build' && n.kind === 'build') {
        s.scene = scene;
        s.damage = damage;
      }
      n = next;
      if (n.kind === 'base') sheet.open(n, related);
      else paint(true);
    },
    current: () => (n.kind === 'base' ? sheet.current() : show),
  };
}
