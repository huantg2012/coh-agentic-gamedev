const $ = (id) => document.getElementById(id);
const escape = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const unpack = async () => {
  const bytes = Uint8Array.from(atob($('records').textContent.trim()), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
};
let db;
try {
  db = await unpack();
} catch (e) {
  $('root').innerHTML = '<p>记录解压失败。请用支持本地解压的新版浏览器打开此文件。</p>';
  throw e;
}
const { records, groups, worlds, grades, routes, arms, seeds, labels } = db;
const byId = new Map(records.map((j) => [tripKey(j), j]));
const worldsCN = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const gradesCN = { low: '低污染', medium: '中污染', severe: '重污染' };
const routeCN = { attack: '常规', avoid: '避战', return: '早撤', linger: '久留' };

const toolCN = {
  none: '携带未用',
  original: '保留原能力',
  heal: '仅缝肉',
  purge: '仅析污',
  both: '双破封',
  interrupt: '移动打断再用',
};
const tactics = {
  sentry: '哨兵',
  cache: '资源点',
  crossing: '路口',
  return: '折返段',
  outpost: '支路',
  listener: '听觉追猎者',
};
const forms = { single: '单人', abreast: '并行', file: '前后', wedge: '三人' };
const kin = { human_remnant: '人形', mammal_remnant: '四足', insect_remnant: '多足' };
const phaseCN = {
  entry: '交控',
  sentry: '首战',
  safe: '安全点',
  tool: '用物',
  out: '去程',
  contest: '争夺战',
  cache: '争夺点',
  relic: '返程取物',
  deep: '深入',
  back: '撤离',
  linger: '等候满污',
  risk: '等到高污',
};
const poseCN = { idle: '未出手', windup: '蓄势', strike: '出击', recover: '收招' };
const stageCN = {
  entry: '交控',
  strike: '出手',
  decision: '首战后',
  cache: '靠近守卫',
  titan: '巨兽锁定',
  full: '满污',
  end: '结算',
};
const kindCN = {
  regular: '路线对照',
  weapon: '普通武器',
  backstep: '资源点后撤',
  flank: '换边接敌',
  build: '构筑',
  condition: '改变条件',
  outfit: '同衣',
  tools: '工具',
  recap: '满污后析污',
  live: '实时定图',
  natural: '自然出发',
};
const comparisonCN = {
  multi: '多覆盖一侧',
  core: '核心占位',
  reach: '距离',
  angle: '横向偏角',
  gap: '断地',
  beat: '出手先后',
  power: '击数',
  quiet: '命中声圈',
  tempo: '回收',
  force: '单击伤害',
};
const modeCN = { line: '直刺', fan: '扇扫', shot: '投射' };
const buildCN = ['基础', '仅换第一处', '仅换第二处', '合用'];
const trTitle = (j) => worldsCN[j.world] + ' · ' + gradesCN[j.grade] + ' · ' + j.requested;
const cat = (j) => j.options.tag?.split('-')[0] ?? 'regular';
const label = (id) => labels[id] ?? (id === 'contaminant' ? '未鉴定污染物' : id);
const shortId = (id) => id?.replace('ENM_INF_', '个体 ').replace('ENM_RWR_', '听者 ') ?? '—';
const fmt = (n, p = 2) => (Number.isFinite(n) ? String(round(n, p)) : '—');
const sec = (t) => (Number.isFinite(t) ? fmt(t / 1000) + ' 秒' : '—');
const signed = (v) => (Number.isFinite(v) ? (v > 0 ? '+' : '') + fmt(v) : '—');
const weight = (n, capacity) =>
  !Number.isFinite(n) ? '—' : fmt(n / 10) + (capacity ? '/' + fmt(capacity / 10) : '');
const distribution = (v, digits = 2) =>
  v.count === 1
    ? fmt(v.mid, digits) + '（1 趟）'
    : v.count
      ? fmt(v.mid, digits) + ' / ' + fmt(v.p90, digits)
      : '—';
const slot = (text, color = '') => `<span class="tag ${color}">${text}</span>`;
const count = (n, base) => `${n ?? 0}/${base}`;
const imgId = (j) => j.options.tag;
const reason = (j) =>
  survived(j)
    ? '<b class="good">撤出</b>'
    : j.reason === 'player_died'
      ? '<b class="bad">失陷</b>'
      : '<b class="warn">' +
        ({ stranded: '未抵出口', timeout: '超时', 'missed-exit': '未能离开' }[j.reason] ?? '未结算') +
        '</b>';
const site = (id) =>
  id?.startsWith('r100-')
    ? id
        .split('-')
        .slice(1)
        .map(
          (x) =>
            ({ kindling: '薪柴', contaminant: '污染物', safe: '安全', contested: '争夺', deep: '深处' })[x] ??
            x,
        )
        .join(' · ')
    : escape(id);
const affix = (r) =>
  [r?.prefix, r?.suffix]
    .filter(Boolean)
    .map((a) => `${label(a.id)} ${['', 'Ⅰ', 'Ⅱ', 'Ⅲ'][a.tier]}（${a.amount}）`)
    .concat(r?.mechanism ? [label(r.mechanism)] : [])
    .join('、');
const kitLine = ([id, r]) =>
  escape(label(id)) +
  (r?.version ? ` <small>${db.qualities[r.rank]}${affix(r) ? ' · ' + affix(r) : ''}</small>` : '');
const equip = (j) => j.kit.find(([id]) => arms.some((a) => a.id === id))?.[0];
const itemize = (v, fn) => v.map(fn).join(' · ') || '无';
const nameList = (list) => itemize(list, (x) => escape(label(x)));
const jobTitle = (j) => {
  const name = tripKey(j),
    tail = name.split('-').at(-1);
  switch (cat(j)) {
    case 'build':
    case 'condition':
      return (
        (cat(j) === 'condition' ? '加测 · ' : '') +
        (db.builds.find((b) => b.id === name.split('-')[1])?.name ?? '构筑') +
        ' · ' +
        buildCN[tail]
      );
    case 'recap':
      return '满污后析污';
    case 'outfit':
      return db.outfits.find((o) => o.id === tail)?.name ?? '同衣';
    case 'tools':
      return toolCN[tail];
    case 'weapon':
      return '普通' + label(equip(j));
    case 'backstep':
      return '后撤 · ' + label(equip(j));
    case 'flank':
      return '侧移 · ' + label(equip(j));
    case 'live':
    case 'natural':
      return kindCN[cat(j)] + ' · ' + routeCN[routeKey(j)];
    default:
      return routeCN[routeKey(j)];
  }
};
const href = (page, obj = {}) =>
  '#' +
  page +
  '?' +
  new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== undefined && v !== '')).toString();
const tripLink = (j, desc, t) =>
  j ? `<a class="link" href="${href('trips', { id: tripKey(j), t })}">${escape(desc ?? jobTitle(j))}</a>` : '—';
const panel = (title, content, extra = '') =>
  `<section class="panel ${extra}">${title ? `<h3>${title}</h3>` : ''}${content}</section>`;
const caption = (text) => `<p class="caption">${text}</p>`;
const kpis = (values) =>
  `<div class="metrics">${values.map(([k, v, t, c]) => `<div class="kpi"><small>${k}</small><strong class="${c ?? ''}">${v}</strong><small>${t ?? ''}</small></div>`).join('')}</div>`;
const facts = (values) =>
  `<dl class="facts">${values.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const table = (headers, rows, active = -1, long = []) =>
  `<div class="scroll" role="region" aria-label="${escape(headers[0])}对照" tabindex="0"><table><thead><tr>${headers.map((h, i) => `<th scope="col"${long.includes(i) ? ' class="long"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row, i) => `<tr${i === active ? ' class="active"' : ''}>${row.map((cell, i) => `<td${long.includes(i) ? ' class="long"' : ''}>${cell ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const heading = (title, desc) => `<h2>${title}</h2><p>${desc}</p>`;
const select = (id, text, options, current, all) =>
  `<label>${text}<select id="${id}">${(all ? [['', all], ...options] : options).map(([v, t]) => `<option value="${escape(v)}"${String(v) === String(current) ? ' selected' : ''}>${escape(t)}</option>`).join('')}</select></label>`;
const pickWorld = (value, all) => select('world', '世界', Object.entries(worldsCN), value, all && '全部世界');
const pickGrade = (value, all) => select('grade', '污染档', Object.entries(gradesCN), value, all && '全部档位');
const pickSeed = (value) =>
  select(
    'seed',
    '请求种子',
    seeds.map((n) => [n, n]),
    value,
    '全部种子',
  );
const navOnChange = (ids, fn) => ids.forEach((id) => $(id)?.addEventListener('change', fn));
const csv = (rows, name) => {
  const text = rows
    .map((row) => row.map((c) => '"' + String(c ?? '').replaceAll('"', '""') + '"').join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};
$('help').onclick = () => $('method').showModal();
$('export').disabled = false;
$('export').onclick = () =>
  csv(
    [
      [
        '行程',
        '世界',
        '档位',
        '请求种子',
        '实际种子',
        '签名',
        '组别',
        '路线',
        '出发物件与词缀',
        '配置',
        '交控毫秒',
        '初始生命',
        '初始污染',
        '起步负重',
        '容量',
        '机会',
        '实战',
        '普通敌人命中',
        '只中核心',
        '挥空',
        '起手次数',
        '击倒',
        '首个决定毫秒',
        '首战秒',
        '首战后决策',
        '决策位置',
        '决策污染',
        '决策生命',
        '决策耐久',
        '决策负重',
        '自然含漏息',
        '发现',
        '命中含代价',
        '环境',
        '其他实付',
        '漏息',
        '饥渴',
        '献祭',
        '截去',
        '析污',
        '追击秒',
        '首个75至未满采样秒',
        '高污采样至首次满污秒',
        '首次满污秒',
        '满污暴露秒',
        '新增同化',
        '结束秒',
        '负重返程秒',
        '返程净污染',
        '受击失血',
        '地面失血',
        '其他失血',
        '累计失血',
        '治疗',
        '末生命',
        '末污染',
        '末负重',
        '起步耐久',
        '耐久支出',
        '结算前推算余耐久',
        '用物',
        '余次',
        '取齐两处',
        '带回薪柴',
        '归库物',
        '结局',
        '回到泵堂',
      ],
      ...records.map((j) => [
        tripKey(j),
        worldsCN[j.world],
        gradesCN[j.grade],
        j.requested,
        j.actual,
        j.hash,
        kindCN[cat(j)],
        jobTitle(j),
        JSON.stringify(j.kit),
        JSON.stringify(j.options),
        j.start.ms,
        j.start.hp,
        j.start.poll,
        weight(j.start.load),
        weight(j.start.cap),
        j.choices.length,
        j.fights.length,
        j.totals.hits,
        j.swings.filter(coreOnly).length,
        j.swings.filter((s) => Number.isFinite(s.contact) && !s.hit?.length && !coreOnly(s)).length,
        j.swings.length,
        j.totals.kills,
        j.choices[0]?.last,
        firstFight(j),
        decisions(j),
        j.decision?.at?.join('/'),
        j.decision?.poll,
        j.decision?.hp,
        j.decision?.wear,
        j.decision && weight(j.decision.load),
        j.paid.natural,
        j.paid.detection ?? 0,
        j.paid['gear-hit'] ?? 0,
        j.paid.ground ?? 0,
        otherPaid(j),
        j.pace.leak,
        j.pace.hunger,
        j.pace.sacrifice,
        j.totals.truncated,
        j.totals.purged,
        j.pace.pursuitMs / 1000,
        Number.isFinite(highSample(j)) ? highSample(j) / 1000 : null,
        remainingAtHigh(j),
        firstFull(j),
        j.totals.saturatedMs / 1000,
        j.totals.assimilation,
        j.end.ms / 1000,
        withdraw(j),
        paidInTransit(j),
        j.totals.lostHp,
        j.hazards?.groundLoss ?? 0,
        j.hazards?.otherLoss ?? 0,
        loss(j),
        j.totals.healed,
        j.end.hp,
        j.end.poll,
        weight(j.end.load),
        j.start.wear,
        j.totals.wear,
        j.start.wear - j.totals.wear,
        JSON.stringify(j.use),
        j.end.charges.join('/'),
        metGoal(j),
        j.settled,
        JSON.stringify(j.loot),
        j.reason,
        j.returned ?? false,
      ]),
    ],
    'COH-ARS-03-逐趟记录',
  );
const otherPaid = (j) =>
  Object.entries(j.paid).reduce(
    (n, [k, v]) => n + (['natural', 'ground', 'detection', 'gear-hit'].includes(k) ? 0 : v),
    0,
  );
const beforeAfter = (grade, key, ratio = false) => {
  const m = (entries) => {
    const a = entries.filter((v) => v.grade === grade);
    return ratio
      ? fmt((100 * a.reduce((s, v) => s + v[key], 0)) / a.length, 1) + '%'
      : a.filter((v) => v[key] > 0).length;
  };
  return m(db.baseline) + ' → ' + m(db.layouts);
};
const preferred = (options, value) => (options.includes(value) ? value : options[0]);
function groupsView(args) {
  const g =
    groups.find((x) => x.world === args.world && x.grade === args.grade) ??
    groups.find((x) => x.n) ??
    groups[0];
  const regular = records.filter((j) => cat(j) === 'regular');
  const main = regular.filter((j) => j.options.route === 'attack');
  const complete = groups.filter((g) => g.n === 10 && g.good >= 8 && g.decide >= 8).length;
  const passed = (x, n) =>
    `<span class="${n === 10 ? (x >= 8 ? 'good' : 'warn') : 'muted'}">${count(x, n)}</span>`;
  const summary = groups.map((x) => {
    const r = x.routes;
    return [
      `<a class="link" href="${href('groups', { world: x.world, grade: x.grade })}">${worldsCN[x.world]} · ${gradesCN[x.grade][0]}</a>`,
      choiceMin[x.grade] + ' 次',
      passed(x.good, x.n),
      fmt(r.attack.options.mid),
      fmt(r.attack.combat.mid),
      passed(x.decide, x.n),
      passed(x.leave, r.return.n),
      count(r.attack.both, x.n),
      count(r.avoid.both, r.avoid.n),
      count(r.attack.lost, x.n),
      distribution(x.firstFull),
      distribution(r.attack.home),
    ];
  });
  const scoped = regular.filter((j) => j.world === g.world && j.grade === g.grade);
  const active = (n, r) => scoped.find((j) => j.requested === n && j.options.route === r);
  const branch = (j, r) => {
    if (!j) return '—';
    const lost = !survived(j),
      suffix = ['attack', 'avoid', 'greedy'].includes(r) && !metGoal(j) ? ' · 未齐' : '';
    return tripLink(
      j,
      (lost ? (j.reason === 'player_died' ? '失陷' : '未结算') : fmt(j.end.hp) + ' 血') + suffix,
    );
  };
  const exceptions = (r, ids) => ids.map((n) => tripLink(active(n, r), String(n))).join('、') || '无';
  const q = g.choice;
  const matched = g.matched;
  const observed = routes.filter((k) => g.routes[k].n > 0);
  const info = observed.map((k) => {
    const r = g.routes[k];
    return [
      routeCN[k],
      count(r.success, r.n),
      r.lost,
      ['return', 'linger'].includes(k) ? '—' : r.both,
      fmt(r.combat.mid),
      distribution(r.elapsed),
      distribution(r.home),
      fmt(r.poll.mid),
      fmt(r.hp.mid),
      fmt(r.pursuit.mid),
      fmt(r.loot.mid),
      fmt(r.fuel.mid),
      r.full.count,
      distribution(r.full),
      r.high.count,
      distribution(r.high),
      fmt(r.exposed.mid),
      fmt(r.assimilation.mid, 3),
    ];
  });
  const goals = seeds.map((n) => {
    const j = active(n, 'attack');
    return [
      n,
      j?.actual ?? '—',
      j ? `<span class="${offered(j) ? 'good' : 'warn'}">${j.choices.length} / ${j.fights.length}</span>` : '—',
      j ? (decisions(j) ? j.decision.hp + ' 血 · ' + fmt(j.decision.poll) + ' 污' : '未满足') : '—',
      ...observed.map((k) => branch(active(n, k), k)),
    ];
  });
  $('root').innerHTML =
    heading(
      '打第一场以后，还能不能自己选路？',
      '三世界 × 三档污染，每组十张地图。机会、实际命中、取齐目标与最终归来分别计数。点击世界与档位，可追到具体种子。',
    ) +
    kpis([
      ['机会与再决策达标', count(complete, 9) + ' 组', '每项至少 8/10', complete === 9 ? 'good' : 'warn'],
      ['常规路线确有选择', count(main.filter(offered).length, main.length), '低 2 次 · 中 3 次 · 重 4 次'],
      ['有收获后再决定', count(main.filter(decisions).length, main.length), '首战、拾物、翻找、脱战'],
      ['全部实机样本', records.length + ' 趟', '含装备对照与实时出发', 'air'],
    ]) +
    panel(
      '九组实测',
      table(
        [
          '世界与档位',
          '目标',
          '机会达标',
          '机会中位',
          '实战中位',
          '可收手',
          '配对早撤',
          '常规取齐归来',
          '避战取齐归来',
          '常规失陷',
          '久留首次满污 秒',
          '常规返程 秒',
        ],
        summary,
        groups.indexOf(g),
      ) +
        caption(
          '常规各 10 趟。避战各 1 趟，早撤低中档各 1 趟、重档各 10 趟。久留每档只取一个世界。时长列中位数与第 90 百分位，单趟只列实测值。配对早撤要求同一种子的常规和早撤都完成首战、拾物和翻找，且决定时的状态相符。早撤还须成功归来。',
        ),
    ) +
    panel(
      worldsCN[g.world] + ' · ' + gradesCN[g.grade],
      facts([
        ['首击时刻', fmt(q.first.mid) + ' 秒'],
        ['首次交战', fmt(q.fight.mid) + ' 秒'],
        ['首次取薪柴', fmt(q.find.mid) + ' 秒'],
        ['首战后决定', fmt(q.ready.mid) + ' 秒'],
        ['当时生命', fmt(q.hp.mid)],
        ['当时污染', fmt(q.poll.mid)],
        ['当时同化', fmt(q.assim.mid, 3)],
        ['当时耐久', fmt(q.wear.mid)],
        ['当时负重', weight(q.load.mid, 160)],
      ]) +
        caption('上方为常规路线中位数。首次交战从起手计到该段末次命中。可收手的位置和状态可在逐趟页查看。') +
        table(
          [
            '路线',
            '归来',
            '失陷',
            '取齐归来',
            '实战',
            '总时长 秒',
            '返程 秒',
            '末污染',
            '末生命',
            '追击 秒',
            '归库件数',
            '薪柴',
            '满污趟数',
            '首次满污 秒',
            '采到高污再满趟数',
            '高污至满污 秒',
            '暴露 秒',
            '增同化',
          ],
          info,
        ) +
        caption(
          '双数值为中位数与第 90 百分位。高污时刻取首次满污前第一次采到污染达到 75 且未满的位置记录，约每秒采一次。跨过整个区间或未满污的不推算时长。失陷计零收益，无法撤出者不填返程用时。',
        ) +
        (matched.count
          ? `<div class="highlight gap"><h4>种子 2 · 同一份收获的代价</h4><p>两趟都取齐了薪柴并归来。常规减去避战的差值为总时长 ${signed(matched.spent.mid)} 秒，生命 ${signed(matched.hp.mid)}，污染 ${signed(matched.paid.mid)}，归库物 ${signed(matched.loot.mid)} 件，追击 ${signed(matched.pursuit.mid)} 秒。额外的物件不折算成薪柴。</p></div>`
          : caption('种子 2 缺少两趟都取齐且归来的对照，不计算同收获差值。')) +
        table(
          ['请求种子', '实际种子', '常规机会 / 实战', '首战后', ...observed.map((k) => routeCN[k])],
          goals,
        ) +
        caption(
          '常规机会未达标　' +
            exceptions('attack', g.short) +
            '　　没有独立决定　' +
            exceptions('attack', g.noChoice) +
            '　　已测但未能配对早撤　' +
            exceptions('return', g.noLeave),
        ) +
        caption(
          '横线表示未测或未发生。“未齐”指没有收下安全和第一处争夺薪柴。点击剩余生命或失陷字样查看行程、实际收获与逐次命中。',
        ),
    ) +
    panel(
      '改动前后的路线测量',
      table(
        [
          '污染档',
          '去程见到近邻双敌的地图 / 30',
          '同时处于两名以上敌人视距内',
          '入口处有可呼援同伴的地图 / 30',
          '有干地窗口的非安全点',
        ],
        grades.map((grade) => [
          gradesCN[grade],
          beforeAfter(grade, 'crowd'),
          beforeAfter(grade, 'near', true),
          beforeAfter(grade, 'escorts'),
          db.layouts.filter((v) => v.grade === grade).reduce((s, v) => s + v.windows, 0),
        ]),
      ) +
        caption(
          '两次测量都从入口站定 2 秒开始，再沿可容身的宽路每秒走 80 像素。只计算初始巡逻的无遮挡几何关系，不推演警觉、追击与攻击。干地窗口至少 2.4 秒。这些数字没有计入实战机会。',
        ),
    );
}

const ntag = (c, x) => `<span class="${c}">${x}</span>`;
const actionList = (j) =>
  j.events
    .filter((e) => e[1] !== '位置')
    .concat(
      j.choices.map((v, i) => [
        v.last,
        '决定 ' + (i + 1),
        `${tactics[v.duty]} · ${forms[v.form]} · ${v.range} 像素`,
      ]),
      j.tells
        .filter((x) => x[5] && x[4] < 170)
        .map(([t, id, , pose, d]) => [t, '敌方', `${shortId(id)} · ${poseCN[pose] ?? pose} · ${d} 像素`]),
      j.arrivals.map(([t, id, g, d]) => [t, '接近', `${shortId(id)} · 第 ${g + 1} 队 · ${d} 像素`]),
      j.decision ? [[j.decision.ms, '收手点', j.decision.calm ? '已脱战' : '未脱战']] : [],
      j.return ? [[j.return.ms, '返程', weight(j.return.load) + ' 重']] : [],
      Number.isFinite(highSample(j)) ? [[highSample(j), '高污', '首次采到污染达到 75 且未满']] : [],
      Number.isFinite(j.pace.firstFullMs) ? [[j.pace.firstFullMs, '满污', '第一次到达 100']] : [],
      j.atRecap && j.totals.purged ? [[j.atRecap.ms, '再次满污', '析污后再次到达 100']] : [],
      [
        [
          j.end.ms,
          '行程结束',
          j.reason === 'extract' ? '成功撤出' : j.reason === 'player_died' ? '失陷' : '未完成',
        ],
      ],
    )
    .sort((a, b) => a[0] - b[0]);
function eventText(type, data) {
  if (type === '阶段') return phaseCN[data] ?? escape(data);
  if (type === '取到') return site(data);
  if (!Array.isArray(data)) return escape(data);
  if (type === '受伤') return `失去 ${data[0]}，余 ${data[1]} 生命 · (${data[2]}, ${data[3]})`;
  if (type === '警觉' || type === '追上') return `${shortId(data[0])} · 第 ${data[1] + 1} 队 · ${data[2]} 像素`;
  return data.map((v) => (typeof v === 'string' ? escape(shortId(v)) : escape(v))).join('　');
}
const buttonTime = (t, txt = sec(t)) => `<button class="flat" data-t="${t}">${txt}</button>`;
const spot = (p, c, r = 5, t = '', shape = 'circle') => {
  const [x, y] = p;
  const mark =
    shape === 'circle'
      ? `<circle cx="${x}" cy="${y}" r="${r}"/>`
      : `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>`;
  return `<g fill="${c}" stroke="#0e1916" stroke-width="1.5">${mark}<title>${escape(t)}</title></g>`;
};
const line = (points, color, width = 2) =>
  `<polyline points="${points.map((q) => q.join(',')).join(' ')}" stroke="${color}" fill="none" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const textMark = ([x, y], txt, c, size = 13) =>
  `<text fill="${c}" font-weight="600" stroke="#0e1916" stroke-width="3" paint-order="stroke" font-size="${size}" x="${x}" y="${y}">${escape(txt)}</text>`;
const symbol = (c, t) => `<span style="--color:${c}">${t}</span>`;
const colors = ['#83d9bd', '#f3bf70', '#ff9d85', '#9ed0e0', '#efeadd'];
function trajectory(j) {
  const points = [
    [j.start.ms, ...j.start.at, j.start.hp, j.start.poll, j.start.load, 'entry'],
    ...j.events.filter((e) => e[1] === '位置').map((e) => [e[0], ...e[2]]),
    [j.end.ms, ...j.end.at, j.end.hp, j.end.poll, j.end.load, 'end'],
  ];
  const coordinates = points.map((v) => v.slice(1, 3));
  const marks = Object.entries(j.places).filter(
    ([id]) => j.collected.includes(id) || id === j.goal || id === 'r100-kindling-safe-1',
  );
  const all = [...coordinates, j.exit, ...marks.map((m) => m[1]), ...j.choices.map((c) => c.atDecision)];
  const range = [0, 1].map((i) => [Math.min(...all.map((q) => q[i])), Math.max(...all.map((q) => q[i]))]);
  const scale = Math.min(470 / (range[0][1] - range[0][0] || 1), 246 / (range[1][1] - range[1][0] || 1));
  const place = (v) =>
    v.map((n, i) => Math.round((n - (range[i][0] + range[i][1]) / 2) * scale + (i ? 145 : 265)));
  const loc = (v) => place(v.slice(1, 3));
  const toX = (t) => 30 + (480 * t) / j.end.ms;
  const toY = (n) => 131 - n * 1.13;
  const out = points.filter((v) => v[0] <= (j.return?.ms ?? Infinity));
  const row = points.map((x) => [toX(x[0]), toY(x[3])]),
    poll = points.map((x) => [toX(x[0]), toY(x[4])]);
  const rMap = `<svg class="route-map" viewBox="0 0 530 290" role="img" aria-label="本趟去程、目标与返程位置示意图">
     ${line(points.map(loc), colors[3], 3)}${line(out.map(loc), colors[0], 3)}
     ${marks.map(([id, v]) => spot(place(v), j.collected.includes(id) ? colors[1] : '#6f6855', 6, site(id), 'square')).join('')}
     ${j.choices
       .map((c, i) => {
         const p = place(c.atDecision);
         return (
           spot(p, colors[2], 5, '第 ' + (i + 1) + ' 次选择') +
           textMark([p[0] - 5, p[1] - 10], String(i + 1), colors[2], 14)
         );
       })
       .join('')}
     ${spot(place(j.exit), colors[3], 7, '出口', 'square')}${spot(place(j.start.at), colors[0], 7, '入口')}
     <circle id="here" r="8" fill="#fdf9dd" stroke="#10211b" stroke-width="3"/>
    </svg>`;
  const rPlot = `<svg class="plot" viewBox="0 0 530 159" role="img" aria-label="生命和污染随时间变化">
    ${[100, 75, 50, 25, 0]
      .map(
        (n) =>
          line(
            [
              [30, toY(n)],
              [510, toY(n)],
            ],
            n === 75 ? '#71623f' : '#2e483e',
            1,
          ) + textMark([3, toY(n) + 4], n, '#b1c1b8', 12),
      )
      .join('')}
    ${line(row, colors[0], 2.5)}${line(poll, colors[1], 2.5)}
    ${textMark([30, 150], '0 秒', '#b1c1b8', 12)}${textMark([448, 150], sec(j.end.ms), '#b1c1b8', 12)}
    <path id="cursor" d="M0 10V133" stroke="#f6efd7" stroke-dasharray="4 3"/>
    </svg>`;
  const lock = (t) => {
    const point = points.reduce((a, b) => (Math.abs(a[0] - t) <= Math.abs(b[0] - t) ? a : b));
    const [x, y] = loc(point);
    $('here').setAttribute('cx', x);
    $('here').setAttribute('cy', y);
    $('cursor').setAttribute('transform', `translate(${toX(t)} 0)`);
    $('reading').innerHTML =
      `<b>${sec(t)}</b>　最近采样 ${sec(point[0])}　${phaseCN[point[6]] ?? '结束'}　(${point[1]}, ${point[2]})　<span class="good">${point[3]} 生命</span>　<span class="warn">${point[4]} 污染</span>　${weight(point[5])} 重`;
    $('scrub').value = t;
    const events = [...document.querySelectorAll('.timeline li')];
    const near = events.filter((li) => Number(li.dataset.ms) <= t).at(-1);
    for (const e of events) e.classList.toggle('focus', e === near);
  };
  const init = (t) => {
    const jump = (ms) => {
      lock(Math.max(0, Math.min(j.end.ms, ms)));
      const li = document.querySelector('.timeline li.focus');
      if (li) li.parentNode.scrollTop = li.offsetTop - li.parentNode.offsetTop - 60;
    };
    $('scrub').oninput = (e) => jump(Number(e.target.value));
    const log = actionList(j);
    $('timeline').innerHTML = log
      .map(
        ([ms, type, data]) =>
          `<li data-ms="${ms}">${buttonTime(ms)}<b>${escape(type)}</b><span>${eventText(type, data)}</span></li>`,
      )
      .join('');
    for (const b of document.querySelectorAll('[data-t]'))
      b.onclick = () => {
        lock(Number(b.dataset.t));
        if (!b.closest('.timeline')) {
          jump(Number(b.dataset.t));
          $('track').scrollIntoView({ block: 'nearest' });
        }
      };
    jump(t);
  };
  const html = panel(
    '逐秒路线和行动',
    `<div class="split" id="track"><div>${rMap}
    <div class="key">${symbol(colors[0], '入口与去程')}${symbol(colors[3], '返程与出口')}${symbol(colors[1], '已取物')}${symbol(colors[2], '选择序号')}</div>
    ${rPlot}<div class="key">${symbol(colors[0], '生命')}${symbol(colors[1], '污染')}</div>
    <input id="scrub" aria-label="行程时间" type="range" min="0" max="${j.end.ms}" step="1">
    <p id="reading" class="caption"></p></div>
    <div><p class="caption">点时间回看当时位置。路线只连接每秒采样，不显示障碍和未访问的地面。</p><ul class="timeline" id="timeline"></ul></div></div>`,
  );
  return { html, init };
}
function snapshots(j) {
  const stages = [
    ['交控', j.start],
    ['首战后决定', j.decision],
    ['等待后', j.afterWait],
    ['破封前', j.atCap],
    ['用物后', j.afterTools],
    ['再次满污', j.atRecap],
    ['接近资源点', j.cache],
    ['争夺点后', j.second],
    ['开始返程', j.return],
    ['行程结束', j.end],
  ];
  return (
    table(
      ['阶段', '时刻', '生命', '污染', '同化', '耐久', '负重 / 容量', '薪柴', '余火', '工具余次', '坐标'],
      stages
        .filter(([, s]) => s)
        .map(([name, s]) => [
          name,
          buttonTime(s.ms),
          s.hp,
          s.poll,
          fmt(s.assim, 3),
          s === j.end ? j.start.wear - j.totals.wear : s.wear,
          weight(s.load, s.cap),
          s.fuel,
          s.fire,
          s.charges?.map((n) => n ?? '空').join(' / ') || '—',
          s.at.join(', '),
        ]),
    ) + caption('行程结束时的耐久按出发值减去本趟实耗计算。失陷会丢掉武器，不能把结算后装备栏的空值算作磨损。')
  );
}
function bill(j) {
  const p = j.pace,
    v = j.paid,
    t = j.totals;
  return panel(
    '实际污染和消耗',
    facts([
      ['自然含漏息', fmt(v.natural ?? 0)],
      ['被发现', fmt(v.detection ?? 0)],
      ['命中含代价', fmt(v['gear-hit'] ?? 0)],
      ['接触环境', fmt(v.ground ?? 0)],
      ['其他实付', fmt(otherPaid(j))],
      ['合计实付', fmt(t.paid)],
      ['其中漏息', fmt(p.leak)],
      ['其中饥渴', fmt(p.hunger)],
      ['其中献祭', fmt(p.sacrifice)],
      ['上限截去', fmt(t.truncated)],
      ['析污', fmt(t.purged)],
      ['追击', sec(p.pursuitMs)],
      ['首次采到高污', Number.isFinite(highSample(j)) ? buttonTime(highSample(j)) : '—'],
      ['距首次满污', remainingAtHigh(j) === null ? '—' : fmt(remainingAtHigh(j)) + ' 秒'],
      ['首次满污', p.firstFullMs === undefined ? '未满' : buttonTime(p.firstFullMs)],
      ['满污暴露', sec(t.saturatedMs)],
      ['新增同化', fmt(t.assimilation, 4)],
      ['敌袭扣血 / 挡下', fmt(t.lostHp) + ' / ' + fmt(t.blocked)],
      ['缝肉', fmt(t.healed)],
      ['地面失血', fmt(j.hazards?.groundLoss ?? 0)],
      ['其他环境失血', fmt(j.hazards?.otherLoss ?? 0)],
      ['累计失血', fmt(loss(j))],
      ['只击中核心', j.swings.filter(coreOnly).length + ' 击'],
    ]) +
      caption(
        `入场 15 ＋ 实付 ${fmt(t.paid)} − 析污 ${fmt(t.purged)} ＝ 末值 ${fmt(j.end.poll)}。其中三项装备额外污染已纳入来源合计。追击期间增长计入自然。`,
      ) +
      caption(
        '实记机制　' +
          (Object.entries(j.fx)
            .map(([id, n]) => label(id) + ' × ' + fmt(n))
            .join('，') || '未触发') +
          '　　消耗耐久 ' +
          t.wear +
          '，翻找 ' +
          t.searches +
          ' 次，取消 ' +
          t.cancelled +
          ' 次。',
      ),
  );
}
function encounters(j) {
  const ch = j.choices.map((c, i) => [
    buttonTime(c.last, '第 ' + (i + 1) + ' 次'),
    sec(c.last),
    tactics[c.duty],
    forms[c.form],
    kin[c.kind] ?? c.kind,
    c.distance + ' → ' + c.range,
    c.bearing + '°',
    sec(c.lead),
    c.ground,
    c.scene.back,
    c.clear ? '直通' : '需绕行',
    c.follow ? sec(c.follow[0]) : '—',
  ]);
  const swings = j.swings.map((s, i) => [
    buttonTime(s.ms, '第 ' + (i + 1) + ' 击'),
    sec(s.ms),
    sec(s.contact),
    s.roll,
    s.hit?.length
      ? s.hit.map(shortId).join('、')
      : coreOnly(s)
        ? slot('环境核心', 'warn')
        : s.contact
          ? '挥空'
          : '未接触',
    s.paid ?? 0,
    s.noise ?? '—',
    s.defeats ?? 0,
  ]);
  return (
    panel(
      '机会与实际交战',
      ch.length
        ? table(
            [
              '机会',
              '决定时刻',
              '位置',
              '队形',
              '首见',
              '距离变化',
              '偏角',
              '观察用时',
              '余量',
              '后退',
              '地面',
              '另队追击间隔',
            ],
            ch,
          ) +
            caption(
              '偏角和空间余量取自初见时刻。向后每隔 8 像素检查一次可通行地面，最多探到 160。只列 6.5 秒内另一支队伍开始追击的间隔。',
            )
        : '<p>本趟没有观察到独立决定。</p>',
    ) +
    panel(
      '每次起手',
      swings.length
        ? table(['动作', '起手', '接触', '基础抽值', '命中目标', '污染实付', '命中声圈', '击倒'], swings) +
            caption(
              '仅击中环境核心也扣 1 点耐久，不收逐敌命中污染。若同一击还击中敌人，只列敌人。挥空不扣耐久。逐敌收益、实际伤害与代价可在行动记录查看。',
            )
        : '<p>本趟未出手。</p>',
    )
  );
}
function photoCards(j) {
  return (db.photos[imgId(j)] ?? [])
    .map(
      ({ phase, ms }, i) =>
        `<figure><button aria-label="放大${stageCN[phase]}画面" data-photo="${imgId(j)}" data-i="${i}"><img loading="lazy" alt="${stageCN[phase]}" src="data:image/jpeg;base64,${db.photos[imgId(j)][i].jpeg}"></button><figcaption>${stageCN[phase]} · ${sec(ms)}</figcaption></figure>`,
    )
    .join('');
}
function tripDetail(j, t) {
  if (!j) {
    $('detail').innerHTML = panel('没有匹配行程', '<p>更改筛选条件即可切换样本。</p>');
    return;
  }
  const track = trajectory(j);
  const kit = j.kit
    .filter(([id]) => id !== 'contaminant' && !j.options.tools?.some(([key]) => key === id))
    .map(kitLine);
  const tools = (j.options.tools ?? []).map(
    ([id, mode], i) => `${i + 1} 号位　${label(id)} · ${mode ? toolCN[mode] : '原能力'}`,
  );
  const failure =
    cat(j) === 'regular' && routeKey(j) === 'attack' && !offered(j) ? slot('独立机会不足', 'warn') : '';
  const target = ['return', 'linger'].includes(routeKey(j))
    ? '以首战收手为目标'
    : metGoal(j)
      ? '已取齐两处薪柴'
      : '未取齐两处薪柴';
  $('detail').innerHTML =
    `<section class="panel"><div class="row"><h3>${jobTitle(j)} · ${trTitle(j)}</h3>${reason(j)}</div>
    <div class="tags gap">${slot(kindCN[cat(j)])}${slot('实际种子 ' + j.actual)}${slot('签名 ' + j.hash)}${slot(target, metGoal(j) ? 'good' : '')}${failure}</div>
    <p class="caption">${kit.join('，')}${tools.length ? '，' + tools.join('，') : ''}</p>
    ${kpis([
      [
        '机会 / 实战',
        j.choices.length + ' / ' + j.fights.length,
        '挥击 ' + j.totals.swings + ' · 命中 ' + j.totals.hits,
      ],
      ['行程', sec(j.end.ms), '返程 ' + (withdraw(j) === null ? '—' : fmt(withdraw(j)) + ' 秒')],
      ['末生命 / 污染', j.end.hp + ' / ' + fmt(j.end.poll, 1), '耐久消耗 ' + j.totals.wear],
      ['带回薪柴', j.settled ?? '—', '归库 ' + j.loot.length + ' 件'],
    ])}
    <p>实收物件　${itemize(j.loot, kitLine)}</p>
    ${caption('实际完成翻找　' + itemize(j.collected, site))}</section>` +
    track.html +
    panel(
      '关键时刻',
      snapshots(j) +
        caption(
          '负重按十分之一重换算，薪柴不计重。行程结束时采用结算前最后一次携行重量。退出后物件以归库记录为准。',
        ),
    ) +
    bill(j) +
    encounters(j) +
    (db.photos[imgId(j)] ? panel('现场画面', `<div class="gallery">${photoCards(j)}</div>`) : '') +
    panel('', `<details><summary>查看本趟原始记录</summary><pre id="raw"></pre></details>`);
  $('raw').textContent = JSON.stringify(j, null, 2);
  track.init(Number(t ?? j.decision?.ms ?? j.start.ms));
}
function tripsView(args) {
  const current = byId.get(args.id);
  const set = args.kind ?? (args.filter ? '' : current ? cat(current) : 'regular');
  const grade = args.grade ?? (args.filter ? '' : current?.grade) ?? '';
  const world = args.world ?? (args.filter ? '' : current?.world) ?? '';
  $('root').innerHTML =
    heading(
      '从第一次看见敌人，到最后一次撤离',
      '点击一趟行程，再拖动时间轴或选择事件。可单列失陷、未拿齐收获和常规机会不足的种子。',
    ) +
    `<div class="filter">${
      pickWorld(world, true) +
      pickGrade(grade, true) +
      pickSeed(args.seed) +
      select('kind', '样本组', Object.entries(kindCN), set, '全部样本') +
      select('route', '行动策略', Object.entries(routeCN), args.route, '全部路线') +
      select(
        'outcome',
        '结果',
        Object.entries({
          loss: '失陷或未结算',
          miss: '目标未齐',
          few: '常规机会不足',
          decide: '常规未能收手',
          full: '到过满污',
          safe: '成功归来',
        }),
        args.outcome,
        '全部结果',
      )
    }
    <button id="clear">清除筛选</button><small id="total"></small></div>
    <div class="trip-wrap"><aside class="trip-list" id="list" aria-label="匹配行程"></aside><div id="detail"></div></div>`;
  const params = () =>
    Object.fromEntries(['world', 'grade', 'seed', 'kind', 'route', 'outcome'].map((k) => [k, $(k).value]));
  $('clear').onclick = () => {
    for (const k of Object.keys(params())) $(k).value = '';
    filter();
  };
  function filter(id, t) {
    const p = params(),
      matches = records.filter(
        (j) =>
          (!p.world || j.world === p.world) &&
          (!p.grade || j.grade === p.grade) &&
          (!p.seed || String(j.requested) === p.seed) &&
          (!p.kind || p.kind === cat(j)) &&
          (!p.route || routeKey(j) === p.route) &&
          (!p.outcome ||
            {
              loss: !survived(j),
              miss: !metGoal(j) && !['linger', 'return'].includes(routeKey(j)),
              few: cat(j) === 'regular' && routeKey(j) === 'attack' && !offered(j),
              decide: cat(j) === 'regular' && routeKey(j) === 'attack' && !decisions(j),
              full: Number.isFinite(firstFull(j)),
              safe: survived(j),
            }[p.outcome]),
      );
    $('total').textContent = matches.length + ' 趟';
    $('list').innerHTML = matches
      .map(
        (j) =>
          `<button data-id="${tripKey(j)}">${jobTitle(j)}　${reason(j)}<small>${trTitle(j)}</small><small>${j.choices.length} 次选择 · ${j.fights.length} 场 · ${sec(j.end.ms)}</small></button>`,
      )
      .join('');
    const show = (j, ms) => {
      const k = j && tripKey(j);
      let marked;
      for (const b of $('list').children) {
        b.setAttribute('aria-pressed', String(b.dataset.id === k));
        if (b.dataset.id === k) marked = b;
      }
      if (marked) {
        const el = $('list');
        el.scrollTop = marked.offsetTop - el.offsetTop - el.clientHeight / 3;
        el.scrollLeft = marked.offsetLeft - el.offsetLeft - el.clientWidth / 4;
      }
      history.replaceState(null, '', href('trips', { ...p, filter: 1, id: k, t: ms }));
      tripDetail(j, ms);
    };
    $('list').onclick = (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      show(byId.get(b.dataset.id));
      if ($('detail').getBoundingClientRect().top < 0) $('detail').scrollIntoView();
    };
    show(matches.find((j) => tripKey(j) === id) ?? matches[0], t);
  }
  navOnChange(Object.keys(params()), () => filter());
  filter(args.id, args.t);
}

const armMap = new Map(arms.map((a) => [a.id, a]));
const direction = (deg) =>
  Math.abs(deg) < 1 ? '正前方' : (deg < 0 ? '左偏 ' : '右偏 ') + fmt(Math.abs(deg), 1) + '°';
const armSpan = (a) => `${a.reach} 像素 · ${a.width}${a.mode === 'fan' ? '°' : ' 宽'} · ${a.targets} 人`;
const armDetail = (a) =>
  `${a.low}–${a.high} 伤 · ${Math.round(a.contact)} 毫秒接触 · ${fmt(a.interval, 0)} 毫秒间隔`;
const tactic = {
  棍: '比较贴近后的出手间隔和两侧覆盖。面对并行队伍，等第二人靠近，或让第一人先追到队外。',
  矛: '比较直道上能否先接触，以及同一距离偏离中心线后还能不能刺中。退到路口让两人排成前后。',
  锤: '比较重击能否少付一次命中污染。来敌已压身时，先让过扑击，再用停顿收回慢起手的时间。',
  刀: '比较贴身时的出手时机和声圈。若第二人已在近处，安静单杀的优势会缩小，须留意反复命中的污染。',
  镰刀: '比较并肩目标是否都进入扇面。每多命中一人都要另付污染，单敌或接近满污时先考虑退出。',
  鱼叉: '比较开阔地上能提前多远出手。投射不能越过断地，近处核心还可能先吃掉一次投射。可横移换角度，或者保留退路边打边退。',
};
function frameSketch(v, a) {
  const { frame: f } = v,
    scale = 1.36,
    origin = [205, 222];
  const at = (d, b) => [
    origin[0] + scale * d * Math.sin((b * Math.PI) / 180),
    origin[1] - scale * d * Math.cos((b * Math.PI) / 180),
  ];
  const [x, y] = origin;
  // The tips of a straight thrust are also bounded by radial reach.
  // At <=16 px a non-projectile covers the forward half circle.
  const r = a.reach * scale,
    half = Math.min(r, (a.width * scale) / 2),
    close = 16 * scale;
  const sector = (radius, hi) => `A${radius} ${radius} 0 0 1 ${at(radius / scale, hi)}`;
  const far = a.mode === 'fan' ? a.width / 2 : (Math.asin(half / r) * 180) / Math.PI;
  const near = a.mode === 'fan' ? far : (Math.asin(Math.min(1, half / close)) * 180) / Math.PI;
  const wide = a.mode !== 'shot' && near < 90;
  const body = wide ? `M${at(16, -90)}${sector(close, -near)}` : `M${x - half} ${y}`;
  const finish = wide ? `L${at(16, near)}${sector(close, 90)}` : `L${x + half} ${y}`;
  const shape = `<path d="${body}L${at(a.reach, -far)}${sector(r, far)}${finish}Z"/>`;
  const visible = f.targets.filter((e) => e.view && Math.abs(e.angle) <= 44);
  const cores = f.cores.filter((c) => c.view && Math.abs(c.angle) <= 44);
  const screen = (e) => at(Math.min(153, e.d), e.angle);
  const occupied = [origin, ...[...visible, ...cores].map(screen)];
  const labelAt = ([u, v]) => {
    const side = u >= x ? 1 : -1;
    for (const dy of [0, -17, 17, -33, 33])
      for (const sign of [side, -side]) {
        const mid = [u + sign * 20, v + dy];
        if (
          mid[1] < 10 ||
          mid[1] > 229 ||
          occupied.some((p) => Math.abs(p[0] - mid[0]) < 18 && Math.abs(p[1] - mid[1]) < 15)
        )
          continue;
        occupied.push(mid);
        return [mid[0] - 7, mid[1] + 4];
      }
    return [u + 10, v + 4];
  };
  return `<svg class="frame" viewBox="0 0 410 255" role="img" aria-label="${a.name}朝正前方，黄色为武器覆盖，绿点为静止时可以接触的目标">
    <g stroke="#365047" stroke-width="1" fill="none">${[40, 80, 120].map((d) => `<path d="M${at(d, -84)}A${d * scale} ${d * scale} 0 0 1 ${at(d, 84)}" stroke-dasharray="4 4"/>`).join('')}</g>
    <g fill="#f3bf7033" stroke="#f3bf70">${shape}</g>
    ${line([[x, 14], origin], '#728d81', 1)}
    ${[40, 80, 120].map((d) => textMark([8, y - d * scale], d + ' 像素', '#97b0a4', 11)).join('')}
    ${cores.map((c) => spot(screen(c), colors[3], 5, '环境核心 · ' + c.d + ' 像素', 'square')).join('')}
    ${visible
      .map((e) => {
        const p = screen(e);
        const c = v.hits.includes(e.id) ? colors[0] : e.blocked ? '#a1a69f' : colors[2];
        const end = [
          p[0] + (e.speed[1] * Math.cos(f.heading) - e.speed[0] * Math.sin(f.heading)) * 0.22,
          p[1] - (e.speed[0] * Math.cos(f.heading) + e.speed[1] * Math.sin(f.heading)) * 0.22,
        ];
        return (
          line([p, end], c, 2) + spot(p, c, 7, shortId(e.id)) + textMark(labelAt(p), e.id.slice(-2), c, 12)
        );
      })
      .join('')}
    ${spot(origin, colors[4], 6, '玩家')}${textMark([x - 12, y + 22], '玩家', colors[4], 12)}
    </svg>`;
}
function rationale(axis, w, l, v) {
  const e = v.frame.targets.find((t) => t.id === v.primary);
  switch (axis) {
    case 'multi':
      return `${w.name}同时覆盖更多目标。${l.name}要调整站位或分次出手。`;
    case 'core':
      return `${l.name}会先打中更近的核心，用掉了本可命中敌人的位置。${w.name}此时仍可击中该敌人。`;
    case 'reach':
      return `目标距玩家 ${fmt(e.d)}，${w.name}够得着，${l.name}还差 ${fmt(e.d - l.reach)} 像素。`;
    case 'angle':
      return `${direction(e.angle)}的目标在${w.name}覆盖内。${l.name}需要再转身或拉近。`;
    case 'gap':
      return `断地挡住${l.name}的投射。${w.name}在这次近身判定中可接触。`;
    case 'power':
      return `目标剩 ${e.hp} 生命。固定此时血量，仅算基础伤害，${w.name}按低值需 ${Math.ceil(e.hp / w.low)} 击，${l.name}按高值也需 ${Math.ceil(e.hp / l.high)} 击。`;
    case 'quiet': {
      const q = v.crowd.find((t) => w.hit + 2 < t.d && t.d + 2 < l.hit);
      return `另一名敌人距首目标 ${fmt(q.d)}。${w.name}的命中声圈为 ${w.hit}，${l.name}为 ${l.hit}。是否惊动还取决于听觉和当时状态。`;
    }
    case 'beat':
      return `记录中，目标再过 ${Math.round(v.tell[0] - v.frame.ms)} 毫秒${v.tell[3] === 'strike' ? '出击' : '扑出'}。原地起手时，${w.name}的标称接触早于这个时刻，${l.name}更晚。扑出本身不造成伤害。`;
    case 'tempo':
      return `${w.name}早 ${fmt(l.contact - w.contact, 0)} 毫秒接触，攻击间隔短 ${fmt(l.interval - w.interval, 0)} 毫秒。`;
    case 'force':
      return `${w.name}的单次最低伤害 ${w.low} 高于${l.name}的最高伤害 ${l.high}。`;
  }
}
function encounterCard(v, a, positive) {
  if (!v) return panel('等待采样', '<p>这一格尚无足够记录。</p>');
  const j = byId.get(v.from),
    f = v.frame,
    e = f.targets.find((t) => t.id === v.primary);
  const signal = v.signal
    ? `${poseCN[v.signal[3]] ?? v.signal[3]} ${signed((v.signal[0] - f.ms) / 1000)} 秒`
    : (poseCN[e.threat] ?? '未见预兆');
  const pair = v.entry ? `${shortId(v.entry[1])} ${signed((v.entry[0] - f.ms) / 1000)} 秒` : '未进入近圈';
  const later = v.other ? `第 ${v.other[2] + 1} 队 +${fmt((v.other[0] - f.ms) / 1000)} 秒` : '之后未接近';
  const ground = f.targets.filter((t) => t.view && Math.abs(t.angle) <= 44);
  const rows = [{ id: a.id, hits: v.hits, cores: v.cores }, ...v.peers].map(({ id, hits, cores }, i) => {
    const w = armMap.get(id);
    return [
      ['本件', '同类', '异类'][i],
      w.name,
      modeCN[w.mode],
      w.reach,
      w.width + (w.mode === 'fan' ? '°' : ''),
      fmt(w.contact, 0),
      fmt(w.interval, 0),
      w.hit,
      hits.length,
      cores.length,
    ];
  });
  return panel(
    ntag(positive ? 'good' : 'bad', positive ? '有利截面' : '不利截面') +
      '　' +
      tactics[e.duty] +
      ' · ' +
      forms[e.form],
    `<p class="caption">${tripLink(j, `观察 ${label(equip(j))} 这趟的 ${sec(f.ms)}`, f.ms)}　${f.at.join(', ')}　${f.poll} 污染</p>` +
      frameSketch(v, a) +
      `<div class="key">${symbol(colors[1], '本件覆盖')}${symbol(colors[0], '可接触')}${symbol(colors[2], '未覆盖')}${symbol(colors[3], '环境核心')}</div>` +
      caption(
        ground
          .map(
            (t) =>
              `${shortId(t.id)}（${kin[t.kind] ?? t.kind}）距 ${fmt(t.d, 1)}，${direction(t.angle)}，${t.blocked ? '有遮挡' : t.gap ? '有断地' : '无遮挡'}`,
          )
          .join('。') + '。',
      ) +
      facts([
        ['侧路左 / 右', f.sides.join(' / ')],
        ['后退', f.back + ' 像素'],
        ['主目标动作', signal],
        ['同队另一人', pair],
        ['后续其他队', later],
      ]) +
      table(
        ['对照', '武器', '方式', '距离', '宽度', '起手 ms', '间隔 ms', '命中声圈', '敌人', '核心'],
        rows,
        0,
      ) +
      v.peers
        .map(({ id, axis }, i) => {
          const w = armMap.get(id);
          return `<p class="caption">${slot((i ? '异类' : '同类') + ' · ' + comparisonCN[axis])}　${rationale(axis, positive ? a : w, positive ? w : a, v)}</p>`;
        })
        .join(''),
  );
}
const scenarioRow = (j) => [
  tripLink(j, jobTitle(j)),
  reason(j),
  fmt(j.end.ms / 1000),
  j.choices.length,
  j.fights.length,
  j.totals.swings,
  j.totals.hits,
  j.totals.kills,
  j.end.hp,
  j.end.poll,
  fmt(j.totals.saturatedMs / 1000),
  fmt(j.totals.assimilation, 3),
  j.totals.wear,
  weight(j.end.load),
  j.loot.length,
];
const scenarioHead = [
  '行装',
  '结果',
  '总时长 秒',
  '机会',
  '实战',
  '出手',
  '命中',
  '击倒',
  '生命',
  '污染',
  '暴露 秒',
  '增同化',
  '耗耐久',
  '末负重',
  '归库件数',
];
function armsView(args) {
  const world = preferred(worlds, args.world),
    a = armMap.get(args.id) ?? arms[0];
  const work = records.filter((j) => cat(j) === 'weapon' && j.world === world),
    current = work.find((j) => equip(j) === a.id);
  const pair = db.examples.find((b) => b.id === a.id && b.world === world);
  const statsRows = worlds.map((w) => byId.get(`weapon-${w}-${a.id}`)).filter(Boolean);
  const fallback = worlds
    .filter((w) => byId.has('backstep-' + w + '-' + a.id))
    .map((w) => {
      const first = byId.get('weapon-' + w + '-' + a.id),
        back = byId.get('backstep-' + w + '-' + a.id);
      const health = (j) => (j ? j.end.hp : '—');
      const commit = (j) => j?.swings.filter((s) => s.phase === 'contest') ?? [];
      const strikes = (j) =>
        j ? commit(j).filter((s) => s.hit?.length).length + ' / ' + commit(j).length : '—';
      const span = (j) =>
        fmt(percentile(commit(j).map((s) => s.targets.find((e) => e.view && Math.abs(e.angle) <= 44)?.d)), 1);
      return [
        worldsCN[w],
        tripLink(first, '迎击'),
        tripLink(back, '后撤'),
        back ? sec(((back.backsteps ?? 0) / 30) * 1000) : '—',
        span(first) + ' → ' + span(back),
        strikes(first) + ' → ' + strikes(back),
        health(first) + ' → ' + health(back),
        fmt(first?.end.poll) + ' → ' + fmt(back?.end.poll),
        first ? reason(first) : '—',
        back ? reason(back) : '—',
      ];
    });
  const shoulders = worlds.flatMap((w) =>
    ['weapon', 'backstep', 'flank'].flatMap((k) => {
      const j = byId.get(k + '-' + w + '-' + a.id);
      if (!j) return [];
      const shifts = j.flank ? Math.hypot(...j.flank.from.map((v, i) => v - j.flank.to[i])) : undefined;
      const contest = j.swings.filter((s) => s.phase === 'contest');
      return [
        [
          worldsCN[w],
          tripLink(j, { weapon: '迎击', backstep: '后撤', flank: '侧移' }[k]),
          fmt(shifts, 0),
          contest.length,
          contest.filter(coreOnly).length,
          contest.filter((s) => s.contact && !s.hit?.length && !coreOnly(s)).length,
          contest.reduce((n, s) => n + (s.hit?.length ?? 0), 0),
          fmt(j.hazards?.groundLoss ?? 0),
          fmt(j.paid.ground ?? 0),
          sec(j.end.ms),
          j.end.hp,
          j.end.poll,
          j.settled,
          reason(j),
        ],
      ];
    }),
  );
  const [life, haste] = a.prefixes;
  const menu = arms.map((w) => [w.id, w.type + '　' + w.name]);
  const i = arms.indexOf(a),
    index = (i + 1) % arms.length;
  const actual = (j) => [
    tripLink(j, worldsCN[j.world]),
    reason(j),
    j.start.wear,
    j.start.wear - j.totals.wear,
    j.totals.swings,
    j.totals.hits,
    j.swings.filter((s) => s.hit?.length >= 2).length,
    j.totals.kills,
    j.end.hp,
    j.end.poll,
    fmt(j.totals.saturatedMs / 1000),
    fmt(j.pace.pursuitMs / 1000),
    j.settled,
    j.loot.length,
  ];
  $('root').innerHTML =
    heading(
      '同一个身位，换一件武器会怎样？',
      '每个世界固定一张中污染地图，30 件普通无词缀武器逐件实战。另抽取部分武器后撤和侧移，在实战截面上比较同类与异类。',
    ) +
    `<div class="filter">${pickWorld(world)}${select('arm', '武器', menu, a.id)}
     <a class="link" href="${href('arms', { world, id: arms[index].id })}">下一件 · ${arms[index].name} →</a></div>` +
    panel(
      a.name + '　' + slot(a.type) + ' ' + slot(modeCN[a.mode]) + ' ' + slot('异化 · ' + label(a.cost), 'warn'),
      `<p>${armSpan(a)}　｜　${armDetail(a)}　｜　命中声圈 ${a.hit}，击倒声圈 ${a.kill}</p><p>${tactic[a.type]}</p>` +
        (current
          ? caption(
              `${tripLink(current, '查看本件实战')}　${current.swings.length} 次起手，${current.totals.hits} 次命中。所选世界实际种子 ${current.actual}。`,
            )
          : ''),
    ) +
    `<div class="split">${encounterCard(pair?.good, a, true)}${encounterCard(pair?.bad, a, false)}</div>` +
    caption(
      '截面先把敌人和环境核心一起交给正式判定器，共享每击目标上限。只选记录了核心、接触点可见且覆盖不处于舍入边界的截面。图中距离画到 153 像素，短线标记速度方向。左、右、后按可直行距离测到 160 为止。预兆与接近都相对截面时刻，负数表示已经发生。接近取该个体首次进入 82 像素内，后续其他队只列截面后首次接近者。',
    ) +
    panel(
      '三世界实际出手',
      table(
        [
          '世界',
          '结局',
          '初始耐久',
          '结算前推算余耐久',
          '出手',
          '命中',
          '一次多人',
          '击倒',
          '生命',
          '污染',
          '暴露 秒',
          '追击 秒',
          '薪柴',
          '装备及物件',
        ],
        statsRows.map(actual),
        statsRows.indexOf(current),
      ) +
        caption(
          '实际回合中，脚本会根据武器距离走近，按攻击间隔起手，多目标武器会尝试对准两人之间。上方两个截面也可取自同图其他武器的行程。敌人持续移动，实际命中以这张表和逐趟页为准。',
        ),
    ) +
    (fallback.length
      ? panel(
          '换站位能不能保住这次收获？',
          table(
            [
              '世界',
              '迎击记录',
              '后撤记录',
              '按住后退',
              '起手距离中位',
              '接触 / 出手',
              '末生命',
              '末污染',
              '迎击',
              '后撤',
            ],
            fallback,
          ) +
            caption(
              '箭头从迎击指向边打边退。两趟持相同普通武器，首战策略相同。第二趟只在争夺点尝试后撤，身后 18 像素能走、地面安全时按后退，最多离开接战点 150 像素。起手距离取当时正面最近可见敌人。距离和出手只计资源点之战，生命和污染取行程终点。',
            ),
        )
      : '') +
    (shoulders.length > 3
      ? panel(
          '从侧面接近，能否少踩危险地面？',
          table(
            [
              '世界',
              '策略',
              '侧移距离',
              '出手',
              '只中核心',
              '挥空',
              '伤敌人次',
              '地面失血',
              '接触污染',
              '全程',
              '末生命',
              '末污染',
              '薪柴',
              '结果',
            ],
            shoulders,
          ) +
            caption(
              '侧移组在看见守卫后只换一次接敌角度。脚本按地面暴露和能否容身挑选一侧，尝试移动 38 至 78 像素，再转向迎击。若无合适位置就直接迎击。出手到伤敌人次只计争夺点，环境代价与结果统计整趟。只中核心仍消耗耐久。',
            ),
        )
      : '') +
    panel(
      '同品质前缀 · 装备表推算',
      `<p>两件都是优良Ⅰ档前缀，基础单击均为 ${life.low}–${life.high}。加固给 ${life.uses} 耐久，平衡给 ${haste.uses} 耐久，起手从 ${fmt(life.contact, 1)} 缩至 ${fmt(haste.contact, 1)} 毫秒，间隔从 ${fmt(life.interval, 1)} 缩至 ${fmt(haste.interval, 1)} 毫秒。</p>` +
        caption('以上是装备系统推算值，没有单独复跑这两条前缀。'),
    ) +
    panel(
      worldsCN[world] + ' · 普通武器明细',
      table(
        [
          '查看截面',
          '类型',
          '起手 ms',
          '间隔 ms',
          '方式',
          '距离',
          '宽度',
          '最多覆盖',
          '首战 秒',
          '同时多人',
          '失血',
          '自然',
          '命中污染',
          '饥渴',
          '结果',
          '行程',
        ],
        arms.map((w) => {
          const j = work.find((x) => equip(x) === w.id);
          return [
            `<a class="link" href="${href('arms', { world, id: w.id })}">${w.name}</a>`,
            w.type,
            fmt(w.contact, 0),
            w.interval,
            modeCN[w.mode],
            w.reach,
            w.width + (w.mode === 'fan' ? '°' : ''),
            w.targets,
            ...(j
              ? [
                  fmt(firstFight(j)),
                  j.swings.filter((s) => s.hit?.length >= 2).length,
                  fmt(loss(j)),
                  fmt(j.paid.natural),
                  fmt(j.paid['gear-hit'] ?? 0),
                  fmt(j.pace.hunger),
                  reason(j),
                  tripLink(j, '详情'),
                ]
              : Array(8).fill('—')),
          ];
        }),
        i,
      ),
    );
  navOnChange(['world', 'arm'], () => {
    location.hash = href('arms', { world: $('world').value, id: $('arm').value });
  });
}

const showFx = (j) =>
  Object.entries(j.fx)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => label(k) + ' × ' + fmt(n))
    .join('，') || '未触发';
const toolState = (s) => s?.charges?.map((v) => v ?? '空').join(' / ') || '—';
const stageFx = (j) => [
  tripLink(j),
  reason(j),
  j.totals.marked,
  j.totals.opened,
  j.totals.extra,
  j.totals.protected,
  j.totals.blocked,
  j.totals.fires,
  j.totals.spent,
  fmt(j.pace.sacrifice),
  j.totals.savedMs,
  showFx(j),
];
const setPanel = (title, items, note) => {
  const head = [
    '配置',
    '结果',
    '留伤',
    '触发',
    '额外伤害',
    '保护',
    '挡下',
    '得火',
    '耗火',
    '献祭实付',
    '省时 ms',
    '实记机制',
  ];
  return panel(
    title,
    `<p>${note}</p>` +
      table(scenarioHead, items.map(scenarioRow)) +
      table(head, items.map(stageFx), -1, [11]) +
      caption('机制计数取自行程回执。条件未成立的词缀保留未触发，实际效果请结合动作记录与余火去向看。') +
      `<details><summary>展开每件装备、品质与词缀</summary>${items.map((j) => `<p class="caption">${tripLink(j)}　${itemize(j.kit, kitLine)}</p>`).join('')}</details>`,
  );
};
function setsView(args) {
  const type = preferred(['outfit', 'build', 'tools', 'recap'], args.type);
  const w = type === 'outfit' ? preferred(worlds, args.world) : 'crystal-fibre',
    gr = 'medium';
  const builds = db.builds.filter((b) =>
    records.some(
      (j) =>
        j.options.tag?.startsWith('build-' + b.id + '-') ||
        j.options.tag?.startsWith('condition-' + b.id + '-'),
    ),
  );
  const b = builds.find((e) => e.id === args.build) ?? builds[0];
  const tabs = [
    ['outfit', '五套同衣'],
    ['build', '逐项构筑'],
    ['tools', '原能力与破封'],
    ['recap', '满污后析污'],
  ];
  const items = records.filter(
    (j) =>
      cat(j) === type &&
      (type === 'recap' ||
        (type === 'build' ? j.options.tag.startsWith('build-' + b.id + '-') : j.world === w && j.grade === gr)),
  );
  let inner;
  if (type === 'outfit') {
    inner =
      setPanel(
        worldsCN[w] + ' · ' + gradesCN[gr] + ' · 同一套弯刀与护具',
        items,
        '固定六件物品、同一品质和同一张地图。只换词缀，比较第一场、争夺点和归来的实收。反刺需要一次挡下至少 6 点。普通来击从低到重为 10、15、21 点，相同防具的基础抵挡依次为 3、4.5、6.3 点。',
      ) +
      panel(
        '各套用意',
        db.outfits.map((o) => `<p><b class="good">${o.name}</b>　${escape(o.text)}</p>`).join(''),
      );
  } else if (type === 'build') {
    const extra = records.filter((j) => j.options.tag?.startsWith('condition-' + b.id + '-'));
    inner =
      (items.length
        ? setPanel(
            b.name + ' · ' + b.branch,
            items,
            escape(b.ask) +
              ' 在晶化林床 ' +
              (b.id === 'risk' ? '重' : '中') +
              '污染用同一张地图测试基础、单换两处和合用。依照构筑表只替换相应物件。',
          )
        : caption(b.name + ' · 仅观察高污染合用条件，未做四组实战对照。')) +
      (extra.length ? setPanel('改变条件 · ' + trTitle(extra[0]), extra, db.conditions[b.id].note) : '') +
      panel(
        '实际所处的条件',
        table(
          [
            '配置',
            '开始负重',
            '首战后负重',
            '开始耐久',
            '首战 秒',
            '同时多人',
            '首次满污 秒',
            '初次决定污染',
            '接近守卫污染',
            '环境实付',
            '地面失血',
            '累计失血',
            '翻找',
            '用物',
            '末余火',
          ],
          [...items, ...extra].map((j) => [
            tripLink(j),
            weight(j.start.load, j.start.cap),
            weight(j.decision?.load, j.decision?.cap),
            j.start.wear,
            fmt(firstFight(j)),
            j.swings.filter((s) => s.hit?.length >= 2).length,
            fmt(firstFull(j)),
            j.decision?.poll,
            j.cache?.poll,
            fmt(j.paid.ground ?? 0),
            j.hazards?.groundLoss ?? 0,
            fmt(loss(j)),
            j.totals.searches,
            j.totals.tools,
            j.end.fire,
          ]),
        ) +
          caption(
            '有四组对照时沿用同一实战策略。没有预先扣生命、垫污染或把敌人摆到一起。构筑原题的理想条件可能没有出现。',
          ),
      );
  } else if (type === 'recap') {
    inner = panel(
      '满污后用掉盐封药瓶',
      '<p>中污染，基准撬棍加同样两件工具。在安全点取完薪柴，达到 100 后继续等五秒，再尝试析污。再次满污后至少再等两秒才返程。两段满污分别计时，已有同化照常保留。</p>' +
        table(
          [
            '记录',
            '初满 秒',
            '析污量',
            '用后污染',
            '用后峰值',
            '用后暴露 秒',
            '再满 秒',
            '再满时暴露 秒',
            '末暴露 秒',
            '增同化',
            '结局',
          ],
          items.map((j) => [
            tripLink(j, worldsCN[j.world]),
            fmt(firstFull(j)),
            fmt(j.totals.purged),
            j.afterTools?.poll,
            j.afterTools?.peak,
            fmt(j.afterTools?.full / 1000),
            fmt(j.atRecap?.ms / 1000),
            fmt(j.atRecap?.full / 1000),
            fmt(j.totals.saturatedMs / 1000),
            fmt(j.totals.assimilation, 3),
            reason(j),
          ]),
        ) +
        caption('初满和再满都从交控起算。暴露只累计实际满污时间。点击世界名查看用物前后同化、工具余次与负重。'),
    );
  } else {
    inner =
      panel(
        worldsCN[w] + ' · ' + gradesCN[gr] + ' · 同物不同用法',
        '<p>每趟都带一只 5 次的琥珀甲虫和一只 3 次的盐封药瓶，占用同样两个实物槽，合计起步 7 重。第一列余次对应甲虫，第二列对应药瓶。打断组在破封时移动，再尝试使用第一件。</p>' +
          table(
            [
              '选择',
              '首战后血 / 污',
              '首轮用物后血 / 污',
              '用物后余次',
              '返程余次',
              '成功用物',
              '取消',
              '缝肉',
              '析污',
              '末生命',
              '末污染',
              '暴露 秒',
              '总时长 秒',
              '结局',
            ],
            items.map((j) => {
              const pair = (s) => (s ? s.hp + ' / ' + s.poll : '—');
              return [
                tripLink(j),
                pair(j.decision),
                pair(j.afterTools),
                toolState(j.afterTools),
                toolState(j.return ?? j.beforeExit),
                j.totals.tools,
                j.totals.cancelled,
                j.totals.healed,
                fmt(j.totals.purged),
                j.end.hp,
                j.end.poll,
                fmt(j.totals.saturatedMs / 1000),
                fmt(j.end.ms / 1000),
                reason(j),
              ];
            }),
          ) +
          caption(
            '保留原能力时，药瓶在首战后尝试使用，甲虫在接近资源点守卫时尝试使用。未满足条件、来不及用和被打断的情况保留在各趟行动记录中。取消次数含取消翻找，须对照余次和逐条提示。',
          ),
      ) + panel('同组的交战与撤离', table(scenarioHead, items.map(scenarioRow)));
  }
  $('root').innerHTML =
    heading(
      '装备改变了哪一步？',
      '把真实触发、实付和最后带回的收获放在一起。点击行装名可核对该趟用物、动作和生命曲线。',
    ) +
    `<div class="filter">${select('type', '对照', tabs, type)}${
      type === 'build'
        ? select(
            'build',
            '构筑',
            builds.map((v) => [v.id, v.name]),
            b.id,
          )
        : type === 'outfit'
          ? pickWorld(w)
          : ''
    }</div>` +
    inner;
  navOnChange(['world', 'grade', 'type', 'build'], () => {
    location.hash = href('sets', {
      world: $('world')?.value ?? w,
      grade: $('grade')?.value ?? gr,
      type: $('type').value,
      build: $('build')?.value ?? b.id,
    });
  });
}
function shotsView(args) {
  const resumes = db.resumes.map(({ job, before, after, checkpoint }) => [
    { chase: '追击中', titan: '巨兽锁定', purge: '满污后析污' }[job.resumeAt],
    worldsCN[job.world],
    gradesCN[job.grade],
    job.seed,
    checkpoint.hash,
    sec(before.clock),
    fmt(after.clock - before.clock, 2),
    before.hp,
    fmt(before.p),
    fmt(after.p),
    before.pursuing.length,
    before.titan?.strikes.length ?? 0,
    fmt(before.assim, 4),
  ]);
  const selected = records.filter(
    (j) =>
      j.options.capture &&
      (!args.world || j.world === args.world) &&
      (!args.grade || args.grade === j.grade) &&
      (!args.type || args.type === cat(j)),
  );
  $('root').innerHTML =
    heading(
      '正式入口的实时行程',
      '从标题页经泵堂步行到门，按档位出发。自然组使用无参数首页，定图组指定世界和种子。两趟低档采用浏览器正常帧循环。结算截图保留当时的淡入状态，实付请点开完整行程。',
    ) +
    (resumes.length
      ? panel(
          '',
          '<details><summary>另查三次中途读档</summary>' +
            table(
              [
                '离开时刻',
                '世界',
                '污染档',
                '请求种子',
                '签名',
                '行程时刻',
                '恢复后前进 ms',
                '生命',
                '离开污染',
                '恢复污染',
                '追兵',
                '落点',
                '新增同化',
              ],
              resumes,
            ) +
            caption(
              '这三趟以固定步长推进到指定事件，刷新浏览器，在标题页继续。存档与载入的检查点逐项相符，再检查首帧正常推进时的追击计时和自然增长。它们不计入撤离率。',
            ) +
            '</details>',
        )
      : '') +
    `<div class="filter">${pickWorld(args.world, true)}${pickGrade(args.grade, true)}${select(
      'type',
      '出发方式',
      [
        ['live', '定图'],
        ['natural', '自然'],
      ],
      args.type,
      '全部方式',
    )}<small>${selected.length} 趟，点击画面放大</small></div>` +
    (selected.length
      ? selected
          .map((j) =>
            panel(
              kindCN[cat(j)] + '　' + trTitle(j),
              `<div class="row">${tripLink(j, jobTitle(j) + ' · 查看完整行程')}<div class="tags">${reason(j)}${slot('实际种子 ' + j.actual)}${slot(j.returned ? '已回泵堂' : '未确认')}</div></div>
      <div class="gallery">${photoCards(j)}</div>`,
            ),
          )
          .join('')
      : panel('暂无匹配样本', '<p>无参数出发不保证随机选中每个世界。</p>'));
  navOnChange(['world', 'grade', 'type'], () => {
    location.hash = href('shots', { world: $('world').value, grade: $('grade').value, type: $('type').value });
  });
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-photo]');
  if (!b) return;
  const j = byId.get(b.dataset.photo);
  const shot = db.photos[b.dataset.photo][b.dataset.i];
  $('photo').querySelector('img').src = 'data:image/jpeg;base64,' + shot.jpeg;
  $('photo').querySelector('p').textContent = trTitle(j) + ' · ' + stageCN[shot.phase] + ' · ' + sec(shot.ms);
  $('photo').showModal();
});
const views = { groups: groupsView, trips: tripsView, arms: armsView, sets: setsView, shots: shotsView };
function render() {
  const [requested, search] = location.hash.slice(1).split('?');
  const page = Object.hasOwn(views, requested) ? requested : 'groups';
  const args = Object.fromEntries(new URLSearchParams(search ?? ''));
  for (const a of document.querySelectorAll('nav a')) {
    if (a.dataset.page === page) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const previous = $('root').dataset.page;
  $('root').dataset.page = page;
  views[page](args);
  if (previous !== page || page === 'arms') window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);
render();
