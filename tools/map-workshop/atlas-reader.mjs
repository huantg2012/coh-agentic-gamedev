// Inlined in the portable atlas. Use text nodes for record values and labels.
const $ = (id) => document.getElementById(id);
const worlds = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const grades = { low: '低污染', medium: '中污染', severe: '重污染' };
const cohorts = { fixed: '固定实战', extra: '开发补充', holdout: '未参与调参' };
for (const [value, label] of Object.entries(worlds)) $('world').add(new Option(label, value));
const chaseMarks = {
  unread: (m) => m[4] === null,
  late: (m) => Number.isFinite(m[4]) && m[4] < 750,
};
const checks = {
  failed: (r) => r.compare?.some((t) => !t.home),
  goal: (r) => r.compare?.slice(0, 2).some((t) => !t.both),
  lack: (r) => r.compare && !r.compare[0].enough,
  gained: (r) => r.compare?.[0].prior && r.compare[0].enough && !r.compare[0].prior.enough,
  regressed: (r) => r.compare?.[0].prior && !r.compare[0].enough && r.compare[0].prior.enough,
  unread: (r) => r.compare?.[0].marks.some(chaseMarks.unread),
  late: (r) => r.compare?.[0].marks.some(chaseMarks.late),
  noDecision: (r) => r.compare && !r.compare[0].decision,
  early: (r) => r.paired && r.compare[2].home && !r.compare[0].home,
  split: (r) => r.compare && r.compare[0].both !== r.compare[1].both,
  inside: (r) => r.compare?.some((t) => t.indoorsMs > 0),
  upper: (r) => r.compare?.some((t) => t.topMs > 0),
  under: (r) => r.compare?.some((t) => t.belowMs > 0),
  retry: (r) => r.retry >= 4,
  slow: (r) => r.compare?.some((t) => t.time[0] > 5000),
  corrected: (r) => !!r.gaps?.[1],
  wait: (r) => r.arrival && r.arrival.delayed + r.arrival.noGap > 0,
  overlap: (r) => r.samples.some((p) => p.some((s) => s.overlaps > 0)),
  brief: (r) => r.samples.some((p) => p.some((s) => s.brief > 0)),
  masked: (r) => r.samples.some((p) => p.some((s) => s.masked > 0)),
  sheltered: (r) => r.compare?.some((t) => t.shelteredMs > 0),
  vantage: (r) => r.space.gain > 0,
  ease: (r) => r.samples.some(([a, b]) => a.exposed - b.exposed >= 2000),
  risk: (r) => r.samples.some(([a, b]) => b.exposed - a.exposed >= 2000),
};
const cell = (tag, text, cls = '') =>
  Object.assign(document.createElement(tag), { textContent: text, className: cls });
const seconds = (ms) => (ms / 1000).toFixed(1);
const nums = (n) => n.toLocaleString('zh-CN');
const pools = [[], [], []];
const extraSeries = { independent: '首组复测', replication: '第二组留样' };
const indexOfPool = (r) => (r.cohort === 'replication' ? 2 : r.cohort === 'independent' ? 1 : 0);
const routes = ['attack', 'avoid', 'return'];
const sky = { clear: '无降水', snow: '飘雪', ash: '飞灰', rain: '雨幕' };
const place = { open: '露天', roof: '屋内', bridge: '桥下', deck: '桥面' };
let rows = [],
  chosen,
  mode = 0,
  path = 1,
  terrain;
const defaultPick = (r) => r.world === 'ruptured-film' && r.grade === 'severe' && r.seed === 156;
const current = () => chosen.compare?.[mode];
function buttons(id, index) {
  [...$(id).children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
}
function table(id, lines) {
  $(id).replaceChildren(
    ...lines.map((line) => {
      const tr = document.createElement('tr');
      for (const t of line) tr.append(cell('td', t));
      return tr;
    }),
  );
}
// A pool change replaces the source for every list and counter, including
// the denominator after a form reset. Never offer a combined sample.
function selectPool(index, options = new URLSearchParams()) {
  rows = pools[index];
  const independent = index !== 0;
  buttons('pools', index);
  $('world').value = $('seed').value = $('focus').value = '';
  for (const [id, labels, label] of [
    ['grade', grades, '全部档位'],
    ['cohort', cohorts, '全部样本'],
  ]) {
    const field = $(id);
    field.disabled = independent;
    if (independent) {
      field.replaceChildren(
        id === 'grade'
          ? new Option('重污染', 'severe')
          : new Option(extraSeries[rows[0].cohort], rows[0].cohort),
      );
    } else {
      field.replaceChildren(new Option(label, ''));
      for (const [value, text] of Object.entries(labels)) field.add(new Option(text, value));
    }
  }
  const count = rows.filter((r) => r.compare?.[0].prior).length;
  const origin =
    index === 1 ? '首组已用于调整巡逻，以下为同请求复测。' : '这组留样在巡逻规则冻结后才首次生成。';
  $('scopeNote').textContent = independent
    ? origin + '共 90 趟实战，' + count + ' 张同图的进攻可与第 15 版配对。'
    : '固定实战 90 张，补充与保留样本各 27 张。两组重污染复测另计。';
  $('sampleNote').textContent = independent
    ? '每个世界 10 张重污染地图，每张各跑三趟。'
    : '90 张固定地图每张各跑三趟。';
  $('extraNote').hidden = independent;
  updateStamp();
  const match = (r) => ['world', 'grade'].every((k) => !options.has(k) || r[k] === options.get(k));
  const exact = rows.find((r) => match(r) && String(r.seed) === options.get('seed'));
  chosen = exact || rows.find(defaultPick) || rows[0];
  const focus = options.get('focus');
  if (exact?.weather && ['wait', 'overlap', 'brief', 'unread', 'late'].includes(focus) && checks[focus](exact))
    $('focus').value = focus;
  if (options.has('seed') && !exact) {
    const group = rows.find((r) => match(r) && r.seed === 156) || rows.find(match);
    chosen = group || chosen;
    $('stamp').className = 'warn';
    $('stamp').textContent = group
      ? '未收录请求的种子。以下为本组符合其余条件的示例。'
      : '未收录请求的地图。以下为示例地图。';
  }
  filter();
  // Preserve an unlisted request across a refresh. The fallback map must
  // not silently become the requested sample just by opening this link.
  if (options.has('seed') && !exact) history.replaceState(null, '', '#' + options);
  if (exact?.compare && options.get('mark')) seek(Number(options.get('mark')));
}
function updateStamp() {
  $('stamp').className = '';
  const n = rows.flatMap((r) => r.compare ?? []).length;
  $('stamp').textContent = rows.length + ' 张图　/　' + rows.length * 6 + ' 条路线估算　/　' + n + ' 趟实战';
}
function restore() {
  const options = new URLSearchParams(location.hash.slice(1) || location.search);
  mode = Math.max(0, routes.indexOf(options.get('route')));
  path = options.get('itinerary') === 'main' ? 0 : 1;
  // Workshop links carry world, grade and seed only. Independent request
  // seeds are checked for disjointness at build time.
  const index = pools.findIndex((pool) => pool.some((r) => String(r.seed) === options.get('seed')));
  selectPool(Math.max(0, index), options);
}
function filter() {
  const key = $('focus').value;
  const match = (r) =>
    ['world', 'grade', 'cohort'].every((k) => !$(k).value || $(k).value === r[k]) &&
    String(r.seed).includes($('seed').value.trim()) &&
    (!key || checks[key](r));
  const found = rows.filter(match);
  const trips = found.flatMap((r) => r.compare ?? []);
  const count = (f) => trips.filter(f).length;
  $('summary').replaceChildren(
    cell('b', '符合 ' + found.length + ' 张'),
    cell('span', '沿线估算 ' + nums(found.length * 6) + ' 次'),
  );
  if (trips.length)
    $('summary').append(
      cell('b', '实战 ' + trips.length + ' 趟'),
      cell('span', '撤离 ' + count((t) => t.home)),
      cell('span', '入室 ' + count((t) => t.indoorsMs > 0)),
      cell('span', '上桥 ' + count((t) => t.topMs > 0)),
      cell('span', '桥下 ' + count((t) => t.belowMs > 0)),
    );
  const observed = found.filter((r) => r.compare);
  const matches = observed.filter((r) => r.paired);
  const ratio = (predicate) => observed.filter(predicate).length + '/' + observed.length;
  $('decisions').hidden = !observed.length;
  $('decisions').replaceChildren();
  if (observed.length)
    $('decisions').append(
      cell('b', '有实战记录的地图'),
      cell('span', '强攻观察达标 ' + ratio((r) => r.compare[0].enough)),
      cell('span', '首战后可决定去留 ' + ratio((r) => r.compare[0].decision)),
      cell(
        'span',
        '取齐并带回　强攻 ' + ratio((r) => r.compare[0].both) + '　绕行 ' + ratio((r) => r.compare[1].both),
      ),
      cell(
        'span',
        matches.length
          ? '配对早撤成功 ' + matches.filter((r) => r.compare[2].home).length + '/' + matches.length
          : '无可配对的早撤',
      ),
    );
  const separate = rows !== pools[0];
  const attacks = observed.map((r) => r.compare[0]).filter((t) => (separate ? t.prior : t.weatherOnly));
  $('contrast').hidden = !attacks.length;
  $('contrast').replaceChildren();
  if (attacks.length) {
    const enough = (f) => attacks.filter((t) => f(t).enough).length + '/' + attacks.length;
    $('contrast').append(
      cell('b', separate ? extraSeries[rows[0].cohort] + '同图 · 强攻观察达标' : '固定重污染 · 强攻观察达标'),
      cell('span', '修订 15　' + enough((t) => t.prior)),
      ...(separate ? [] : [cell('span', '16 预览（只换天气）　' + enough((t) => t.weatherOnly))]),
      cell('span', '16 原测　' + enough((t) => t)),
      ...(separate
        ? []
        : [cell('span', '合计换岗 ' + attacks.reduce((n, t) => n + t.changedTeams, 0) + ' 组')]),
    );
  }
  $('count').textContent = found.length + ' / ' + rows.length;
  $('empty').hidden = !!found.length;
  $('empty').textContent = '没有符合条件的地图。可以重置筛选，再选择其他样本。';
  $('sheet').hidden = !found.length;
  if (!found.length) return $('cases').replaceChildren();
  $('cases').replaceChildren(
    ...found.map((r) => {
      const b = document.createElement('button');
      b.dataset.id = r.id;
      const a = cell('span', worlds[r.world]),
        c = cell('span', '');
      a.append(cell('small', grades[r.grade]));
      const n = r.compare?.filter((t) => t.home).length;
      c.append(
        cell('b', '#' + r.seed),
        cell('small', r.compare ? n + '/3 撤离' : cohorts[r.cohort], n < 3 ? 'warn' : ''),
      );
      b.append(a, c);
      b.onclick = () => choose(r, true);
      return b;
    }),
  );
  choose(found.includes(chosen) ? chosen : found[0], false);
}
function choose(r, manual) {
  if (manual && $('stamp').className) updateStamp();
  chosen = r;
  for (const b of $('cases').children) {
    const active = b.dataset.id === r.id;
    b.setAttribute('aria-pressed', String(active));
    if (active && !manual) {
      const list = $('cases');
      const dx = b.getBoundingClientRect().left - list.getBoundingClientRect().left;
      const dy = b.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollLeft += dx - list.clientWidth / 2 + b.offsetWidth / 2;
      list.scrollTop += dy - list.clientHeight / 2 + b.offsetHeight / 2;
    }
  }
  $('title').textContent = worlds[r.world] + ' · ' + grades[r.grade] + '  #' + r.seed;
  const sample = extraSeries[r.cohort] ?? cohorts[r.cohort];
  $('sub').textContent =
    sample +
    '　底图 ' +
    r.id +
    '　重试 ' +
    r.retry +
    ' 次' +
    (r.rerolled ? '　原图未留出翻找空档，重试后地形已变化。' : '');
  $('deck').textContent = r.plan.name;
  const s = r.space;
  const values = [
    ['房屋', s.rooms + ' 间'],
    ['屋内非安全物资', s.stock + ' 处'],
    ['桥上独有视野', s.area.toFixed(1) + ' ㎡'],
    ['支路与短线重合', s.shared + ' %'],
  ];
  $('lineage').replaceChildren(
    ...values.map(([label, value]) => {
      const div = cell('div', '');
      div.append(cell('small', label), cell('b', value));
      return div;
    }),
  );
  $('site').textContent =
    '站在桥心，相比桥下，桥上能额外看见 ' +
    s.gain +
    ' 个巡逻起点，也会看不到原本能看见的 ' +
    s.lost +
    ' 个。同图使用早期选址规则时，桥上能额外看见 ' +
    s.priorGain +
    ' 个，屋内有 ' +
    s.priorStock +
    ' 处非安全物资。';
  const w = r.weather;
  $('climate').hidden = !w;
  if (w)
    $('climate').textContent =
      sky[w.sky] +
      ' · 每轮 ' +
      w.period +
      ' 秒 · 强度 ' +
      (w.intensity - w.swing) +
      '–' +
      (w.intensity + w.swing) +
      '。室外脚步听距最低为常态的 ' +
      (100 - ((w.intensity + w.swing) * w.mask) / 100).toFixed(1) +
      '%。';
  $('offline').hidden = !!r.compare;
  for (const id of ['live', 'timeline', 'trail']) $(id).hidden = !r.compare;
  const focus = $('focus').value;
  if (
    ['ease', 'risk', 'masked', 'overlap', 'brief'].includes(focus) &&
    !checks[focus]({ samples: [r.samples[path]] })
  )
    path = r.samples.findIndex((sample) => checks[focus]({ samples: [sample] }));
  if (r.compare && ['failed', 'goal', 'inside', 'upper', 'under', 'slow', 'sheltered'].includes(focus)) {
    mode = r.compare.findIndex((t) => checks[focus]({ compare: [t] }));
  } else if (['lack', 'noDecision', 'gained', 'regressed', 'unread', 'late'].includes(focus)) mode = 0;
  else if (focus === 'early') mode = 2;
  else if (focus === 'split') mode = r.compare[0].both ? 0 : 1;
  terrain = colours(r.plan);
  showPath();
  showTrip();
  if (Object.hasOwn(chaseMarks, focus)) seek(1 + current().marks.findIndex(chaseMarks[focus]));
}
function showPath() {
  buttons('paths', path);
  const s = chosen.samples[path];
  table(
    'times',
    s.map((t, i) => [
      ['原路线', '经桥上', '经桥下'][i],
      t.length.toFixed(1),
      seconds(t.time),
      seconds(t.free),
      seconds(t.exposed),
    ]),
  );
  const delta = (n, a, b) => (Math.abs(n) < 50 ? '相近' : (n > 0 ? a : b) + seconds(Math.abs(n)) + ' 秒');
  $('finding').textContent =
    '走桥面时，总用时' +
    delta(s[1].time - s[0].time, '多', '少') +
    '，暴露时间' +
    delta(s[1].exposed - s[0].exposed, '增加', '减少') +
    '。从桥下通过时，暴露时间' +
    delta(s[2].exposed - s[0].exposed, '增加', '减少') +
    '。';
  const q = new URLSearchParams({ world: chosen.world, grade: chosen.grade, seed: String(chosen.seed) });
  remember();
  const origin =
    location.protocol === 'file:'
      ? $('port').value === '3000'
        ? 'http://localhost:3000'
        : 'http://127.0.0.1:' + $('port').value
      : location.origin;
  $('sound').hidden = !chosen.weather;
  if (chosen.weather) {
    $('sound').textContent =
      '原路、桥上、桥下依次进入听距 ' +
      s.map((q) => seconds(q.heard)).join(' / ') +
      ' 秒。天气掩声 ' +
      s.map((q) => seconds(q.masked)).join(' / ') +
      ' 秒。';
  }
  q.set('revision', chosen.weather ? '16' : '15');
  if (chosen.weather) {
    const crossing = $('crossing');
    const heavy = chosen.grade === 'severe';
    crossing.href = 'exit.html' + (heavy ? '#' + q : '');
    crossing.textContent = (heavy ? '本图' : '重污染') + ' · 直达与搜撤 ↗';
    q.set('archive', chosen.cohort + '-' + chosen.id);
  }
  q.set('analysis', 'pace');
  q.set('itinerary', path ? 'detour' : 'main');
  $('open').href = origin + '/map-workshop.html?' + q;
  $('risks').hidden = !chosen.weather;
  if (chosen.weather) {
    // Open the comparison itself, including routes without an alert event.
    for (const [i, way] of ['over', 'under'].entries()) {
      const target = new URL($('open').href);
      target.searchParams.set('way', way);
      const title = $('times').children[i + 1].firstElementChild;
      const link = cell('a', title.textContent + ' ↗');
      link.title = '在地图工坊对比' + title.textContent + '和原路线';
      link.href = target.href;
      link.target = '_blank';
      link.rel = 'noopener';
      link.dataset.way = way;
      title.replaceChildren(link);
    }
    const links = s.map((sample, i) => {
      const name = ['原路线', '经桥上', '经桥下'][i];
      const row = document.createElement('tr');
      row.append(cell('td', name), cell('td', sample.forward), cell('td', sample.ahead));
      for (const [contact, n, label] of [
        ['overlap', sample.overlaps, '范围重叠'],
        ['brief', sample.brief, '间隔短'],
      ]) {
        const td = cell('td', '0');
        if (n > 0) {
          const target = new URL($('open').href);
          target.searchParams.set('way', ['ground', 'over', 'under'][i]);
          target.searchParams.set('contact', contact);
          const link = cell('a', n + ' ↗');
          link.title = name + ' · ' + label + '共 ' + n + ' 组，定位首次接触';
          link.setAttribute('aria-label', link.title);
          link.href = target.href;
          link.target = '_blank';
          link.rel = 'noopener';
          link.dataset.contact = contact;
          td.replaceChildren(link);
        }
        row.append(td);
      }
      return row;
    });
    $('riskRows').replaceChildren(...links);
  }
  $('searchChecks').hidden = !chosen.weather;
  if (chosen.weather) {
    q.delete('itinerary');
    q.set('analysis', 'stations');
    const { noGap, delayed, station, wait } = chosen.arrival;
    const byWait = $('focus').value === 'wait';
    if (byWait) q.set('station', station);
    $('stations').textContent = byWait ? '定位等候最久处 ↗' : '核对翻找站位 ↗';
    $('stations').href = origin + '/map-workshop.html?' + q;
    const [total, blocked, retimed, moved, missed, turned, exposed] = chosen.gaps;
    const repairs = [];
    if (retimed) repairs.push('改时 ' + retimed + ' 处');
    if (moved) repairs.push('换站位 ' + moved + ' 处');
    if (turned) repairs.push('调整 ' + turned + ' 组的折返点');
    $('gapFacts').textContent =
      '复核 ' +
      total +
      ' 处翻找站位。' +
      (blocked
        ? '复核发现 ' +
          blocked +
          ' 处问题。' +
          (exposed ? '原时段被看见 ' + exposed + ' 处。' : '') +
          (missed ? '无法选中目标 ' + missed + ' 处。' : '') +
          (repairs.length ? repairs.join('，') + '。' : '')
        : '原有空档均可用。');
    $('gapFacts').textContent +=
      ' 从出生点步行抵达后，' +
      (noGap ? '有 ' + noGap + ' 处在 60 秒内未找到空档。' : '最长还要等约 ' + seconds(wait) + ' 秒。') +
      (delayed ? (noGap ? '另有 ' : '有 ') + delayed + ' 处要等至少 2.4 秒。' : '') +
      '按未警戒巡逻估算。';
    if (byWait) {
      const a = chosen.arrival;
      $('gapFacts').textContent +=
        ' 前往这处站位需 ' +
        seconds(a.arrival) +
        ' 秒，途中暴露 ' +
        seconds(a.exposed) +
        ' 秒，脚步进入听距 ' +
        seconds(a.heard) +
        ' 秒。可看清 ' +
        a.forward +
        ' 组，其中 ' +
        a.ahead +
        ' 组能在对方感知前看清。';
      const n = a.nearby;
      $('gapFacts').textContent += n
        ? ' 附近站位 (' +
          n.x +
          ', ' +
          n.y +
          ') 可于 ' +
          seconds(n.arrival) +
          ' 秒抵达，' +
          seconds(n.start) +
          ' 秒开始翻找。在工坊点「找更早能翻找的附近站位」可比较来路。'
        : ' 附近未找到能更早开始翻找的站位。';
    }
  }
  draw();
}
function remember() {
  const q = new URLSearchParams({
    world: chosen.world,
    grade: chosen.grade,
    seed: String(chosen.seed),
    itinerary: path ? 'detour' : 'main',
  });
  const focus = $('focus').value;
  if (
    (['wait', 'overlap', 'brief'].includes(focus) || (Object.hasOwn(chaseMarks, focus) && mode === 0)) &&
    checks[focus](chosen)
  )
    q.set('focus', focus);
  if (current()) {
    q.set('route', routes[mode]);
    if ($('moment').value) q.set('mark', $('moment').value);
  }
  history.replaceState(null, '', '#' + q);
}
function seek(value) {
  const t = current();
  if (!t) return;
  const mark = t.marks[Number(value) - 1];
  $('moment').value = mark ? String(value) : '';
  if (mark) {
    const gap = (i) => Math.abs(t.trace[i][0] - mark[0]);
    $('cursor').value = String(t.trace.reduce((best, _, i) => (gap(i) < gap(best) ? i : best), 0));
  }
  remember();
  draw();
}
function showTrip() {
  const t = current();
  if (t) {
    buttons('modes', mode);
    const preview = t.weatherOnly;
    $('runLabel').textContent = t.prior ? '同一请求种子' : '本次实战';
    $('prior').hidden = !t.prior;
    $('preview').hidden = $('weatherNote').hidden = !preview;
    $('weatherNote').textContent = preview
      ? '16 预览只换天气，保留修订 15 的巡逻岗。16 原测在同一天气下换岗 ' +
        t.changedTeams +
        ' 组。这里的轨迹、事件和用时来自第二套巡逻，点击「直达与搜撤」查阅后续实测。'
      : '';
    const columns = [t.prior, preview, t].filter(Boolean);
    const row = (key, f) => [key, ...columns.map(f)];
    const status = (x) => (x.home ? '已撤离' : x.outcome === 'player_died' ? '阵亡' : '未完成');
    table('runs', [
      row('结果', status),
      ...(mode === 2 ? [] : [row('两处物资带回', (x) => (x.both ? '是' : '否'))]),
      row('观察机会', (x) => x.choices + ' 次'),
      ...(t.pursuits
        ? [
            row('追击前已看清', (x) =>
              x.pursuits[0] ? x.pursuits[1] + ' / ' + x.pursuits[0] + ' 组' : '无追击',
            ),
            row('看清后不足 0.75 秒', (x) => x.pursuits[2] + ' 组'),
          ]
        : []),
      ...(preview || (indexOfPool(chosen) > 0 && mode === 0)
        ? [row('观察达标', (x) => (x.enough ? '是' : '否'))]
        : []),
      row('命中轮次 / 击杀', (x) => x.fights + ' / ' + x.kills),
      row('损失生命', (x) => x.loss),
      row('终点污染', (x) => x.poll.toFixed(1)),
      row('结算薪柴', (x) => x.fuel ?? '未结算'),
      row('行程用时', (x) => seconds(x.duration) + ' 秒'),
    ]);
    for (const c of $('runs').rows[0].cells) {
      if (c.cellIndex) c.className = c.textContent === '已撤离' ? 'ok' : 'warn';
    }
    const msg =
      mode === 0
        ? t.enough
          ? '观察次数和差异达到本档要求。'
          : '本档观察机会不足。'
        : mode === 1
          ? '绕行脚本尝试避战，仍可能受伤。'
          : chosen.paired
            ? '这趟与强攻首战后的状态足够接近，可以配对。'
            : '这趟与强攻没有可配对的相同回撤起点。';
    $('runNote').textContent =
      msg +
      ' 本版实际走了 ' +
      t.metres.toFixed(1) +
      ' 米。' +
      (t.pursuits ? ' 每组只计首次追击。看清后不足 0.75 秒就被追击的组另列，仍算完整观察。' : '');
    const stay = (v) => (v > 0 && v < 100 ? '不足 0.1 秒' : seconds(v) + ' 秒');
    $('contact').textContent =
      '本版在桥面 ' + stay(t.topMs) + '，桥下 ' + stay(t.belowMs) + '，屋檐内 ' + stay(t.indoorsMs) + '。';
    $('preparation').textContent =
      '本趟地图准备 ' + seconds(t.time[1]) + ' 秒，其中生成线程用时 ' + seconds(t.time[0]) + ' 秒。';
    if (chosen.weather)
      $('contact').textContent +=
        ' 行进 ' +
        seconds(t.movingMs) +
        ' 秒，其中天气缩短听距 ' +
        seconds(t.maskedMs) +
        ' 秒。在檐下或桥下避雨雪 ' +
        stay(t.shelteredMs) +
        '。';
    $('cursor').max = String(t.trace.length - 1);
    $('cursor').value = $('cursor').max;
    $('moment').replaceChildren(
      new Option('按事件定位 · ' + t.marks.length + ' 处', ''),
      ...t.marks.map(([ms, label], i) => new Option(seconds(ms) + ' 秒　' + label, String(i + 1))),
    );
  }
  remember();
  draw();
}
function colours(p) {
  const c = document.createElement('canvas');
  c.width = p.cols;
  c.height = p.rows;
  const ctx = c.getContext('2d'),
    source = atob(p.terrain);
  const cache = Array.from({ length: 27 }, (_, i) =>
    i === 1 ? '#182b30' : 'hsl(' + (181 - i * 0.8) + ' 24% ' + (14 + 1.95 * i) + '%)',
  );
  for (let i = 0; i < source.length; i++) {
    const k = source.charCodeAt(i);
    if (!k) continue;
    ctx.fillStyle = cache[k];
    ctx.fillRect(i % p.cols, Math.floor(i / p.cols), 1, 1);
  }
  return c;
}
function draw() {
  const map = $('map'),
    w = map.clientWidth,
    h = map.clientHeight;
  if (!chosen || !w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    ctx = map.getContext('2d');
  map.width = w * dpr;
  map.height = h * dpr;
  ctx.scale(dpr, dpr);
  const p = chosen.plan,
    width = p.cols * p.unit,
    height = p.rows * p.unit;
  const scale = Math.min((w - 20) / width, (h - 20) / height),
    x0 = (w - width * scale) / 2,
    y0 = (h - height * scale) / 2;
  const X = (x) => x0 + x * scale,
    Y = (y) => y0 + y * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(terrain, x0, y0, width * scale, height * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [x, y, u, v, type] of p.buildings) {
    const isRoof = type === 'roof';
    ctx.fillStyle = isRoof ? '#15272770' : '#e0d4af';
    const b = [X(x - u / 2), Y(y - v / 2), u * scale, v * scale];
    ctx.fillRect(...b);
    if (isRoof) {
      ctx.strokeStyle = '#e0d4af';
      ctx.strokeRect(...b);
    }
  }
  const [mx, my, dx, dy] = p.bridge;
  ctx.fillStyle = '#192529';
  ctx.strokeStyle = '#edcb90';
  const bridge = [X(mx - dx), Y(my - dy), 2 * dx * scale, 2 * dy * scale];
  ctx.fillRect(...bridge);
  ctx.strokeRect(...bridge);
  for (let i = -0.85; i < 1; i += 0.15) {
    ctx.beginPath();
    ctx.moveTo(X(mx + dx * (dx > dy ? i : -1)), Y(my + dy * (dx > dy ? -1 : i)));
    ctx.lineTo(X(mx + dx * (dx > dy ? i : 1)), Y(my + dy * (dx > dy ? 1 : i)));
    ctx.stroke();
  }
  function stroke(line, colour, weight, dash = []) {
    if (!line.length) return;
    ctx.beginPath();
    for (const [x, y] of line) ctx.lineTo(X(x), Y(y));
    ctx.setLineDash(dash);
    ctx.lineWidth = weight + 2;
    ctx.strokeStyle = '#09131aac';
    ctx.stroke();
    ctx.lineWidth = weight;
    ctx.strokeStyle = colour;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const lines = [
    () => stroke(p.main, '#80e5d5', path ? 1.6 : 2.6),
    () => stroke(p.branch, '#c1beff', path ? 2.6 : 1.6, [5, 4]),
  ];
  lines[1 - path]();
  lines[path]();
  function dot(x, y, size, colour) {
    ctx.beginPath();
    ctx.arc(X(x), Y(y), size, 0, 2 * Math.PI);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#0c171a';
    ctx.stroke();
  }
  for (const [x, y] of p.sites) dot(x, y, 2.4, '#f9e5ae');
  const t = current();
  if (t) {
    const i = Math.min(+$('cursor').value, t.trace.length - 1),
      [ms, x, y, hp, poll] = t.trace[i];
    stroke(
      t.trace.slice(0, i + 1).map((a) => a.slice(1, 3)),
      '#ffcd79',
      2.7,
    );
    dot(x, y, 6, '#ffb15e');
    const selected = Number($('moment').value) - 1;
    const mark = t.marks[selected];
    const prev = selected >= 0 ? selected - 1 : t.marks.findLastIndex((m) => m[0] <= ms);
    const next = selected >= 0 ? selected + 1 : t.marks.findIndex((m) => m[0] > ms);
    $('earlier').disabled = prev < 0;
    $('later').disabled = next < 0 || next >= t.marks.length;
    $('earlier').onclick = () => seek(prev + 1);
    $('later').onclick = () => seek(next + 1);
    const pos = mark?.[2];
    $('sourcePoint').textContent = !mark
      ? '选择观察、受伤或取物事件，定位到最近的轨迹采样。'
      : pos
        ? '白圈是事件位置，金点是最近的轨迹采样。'
        : '这次事件只记录了时间。金点是最近的轨迹采样。';
    if (chosen.weather && Number.isInteger(mark?.[3])) {
      const number = mark[3] + 1;
      const target = new URL($('open').href);
      target.searchParams.set('patrol', String(number));
      const label = path ? '深入支路' : '补给短线';
      const a = cell('a', '在工坊沿' + label + '查第 ' + number + ' 组 ↗');
      a.href = target.href;
      a.title = '按未警戒巡逻重新推演，不回放实战时钟';
      a.target = '_blank';
      a.rel = 'noopener';
      $('sourcePoint').append(' ', a);
    }
    if (pos) {
      ctx.beginPath();
      ctx.arc(X(pos[0]), Y(pos[1]), 10, 0, 2 * Math.PI);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    $('time').textContent =
      ['强攻', '绕行', '提前回撤'][mode] + '　' + seconds(ms) + ' / ' + seconds(t.duration) + ' 秒';
    $('condition').textContent = '生命 ' + hp + '　污染 ' + poll.toFixed(1);
    $('front').hidden = !chosen.weather;
    if (chosen.weather) {
      const [intensity, range, site] = t.trace[i].slice(5);
      $('front').textContent =
        sky[chosen.weather.sky] +
        ' ' +
        Math.round(intensity) +
        ' · ' +
        place[site] +
        ' · 脚步听距 ' +
        range.toFixed(1) +
        '%';
    }
  }
  const boxes = [];
  ctx.font = '600 12px system-ui, sans-serif';
  for (const [x, y, role, name] of p.points) {
    const text = ({ arrival: '出生 · ', exit: '撤离 · ' }[role] || '') + name;
    const colour = role === 'exit' ? '#98ffea' : role === 'arrival' ? '#ffe29e' : '#f4edcf';
    dot(x, y, 4, colour);
    const len = ctx.measureText(text).width,
      l = Math.max(4, Math.min(w - len - 5, X(x) - len / 2));
    let top = Y(y) - 10;
    for (const offset of [-10, 21, -28, 39, -46, 57]) {
      const v = Y(y) + offset;
      if (v >= 14 && v < h - 3 && !boxes.some(([a, b, c]) => Math.abs(v - c) < 16 && a < l + len && b > l)) {
        top = v;
        break;
      }
    }
    boxes.push([l - 4, l + len + 4, top]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0b171a';
    ctx.strokeText(text, l, top);
    ctx.fillStyle = colour;
    ctx.fillText(text, l, top);
  }
}
async function init() {
  const bytes = Uint8Array.from(atob($('evidence').textContent.trim()), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data = await new Response(stream).json();
  for (const r of data) pools[indexOfPool(r)].push(r);
  if (pools[1].length) {
    cohorts.holdout = '上版保留组';
    $('scope').hidden = false;
    $('current').textContent = '16 原测';
    [...$('pools').children].forEach((button, i) => {
      button.onclick = () => {
        if (rows !== pools[i]) selectPool(i);
      };
    });
  }
  $('port').hidden = location.protocol !== 'file:';
  $('port').onchange = showPath;
  $('filters').oninput = filter;
  $('filters').onsubmit = (e) => e.preventDefault();
  $('filters').onreset = () => setTimeout(filter, 0);
  $('moment').onchange = () => seek(+$('moment').value);
  $('cursor').oninput = () => {
    if ($('moment').value) {
      $('moment').value = '';
      remember();
    }
    draw();
  };
  [...$('modes').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        mode = i;
        showTrip();
      }),
  );
  [...$('paths').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        path = i;
        showPath();
      }),
  );
  new ResizeObserver(draw).observe($('map'));
  window.addEventListener('hashchange', restore);
  restore();
}
init().catch((e) => {
  $('stamp').textContent = '读取失败';
  $('empty').hidden = false;
  $('empty').textContent = '请使用支持 gzip 解压缩的现代浏览器打开本页。' + e.message;
});
