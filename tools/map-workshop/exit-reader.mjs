// Inlined into exit.html. No external libraries, imports or player storage.
const $ = (id) => document.getElementById(id);
const fill = (id, s) => {
  $(id).textContent = s;
};
const worlds = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const weather = { snow: '飘雪', rain: '雨幕', ash: '飞灰', clear: '无降水' };
const inside = { roof: '屋内', open: '露天', deck: '桥面', bridge: '桥下' };
const names = ['沿路直达', '实战进攻', '实战避战', '实战早撤'];
const seconds = (ms, digits = 1) => (ms / 1000).toFixed(digits) + ' 秒';
const bytes = (encoded) => Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
const count = (rows, pass) => rows.filter(pass).length;
const meets = ({ seen, ticks }) => seen >= 6 && ticks <= 85;
const filters = {
  '': ['所有地图', () => true],
  moved: ['两套巡逻有变化', (r) => r.moved.length],
  gap: ['参考视距空段超过 8.5 秒', (r) => r.now[1].ticks > 85],
  short: ['参考视距未见齐 6 人', (r) => r.now[1].seen < 6],
  fog: ['开局雾中可见少于 4 人', (r) => r.now[0].seen < 4],
  untested: ['仅有直达测量', (r) => !r.trips],
  observe: ['进攻观察未达标', (r) => r.trips && !r.trips[0].enough],
  brief: ['观察达标但反应余量不足', (r) => r.trips?.[0].enough && !r.trips[0].ready],
  lost: ['进攻失陷', (r) => r.trips && !r.trips[0].home],
  laden: ['进攻带回两种争夺物资', (r) => r.trips?.[0].carried],
  abandon: ['拿到争夺薪柴却错过污染物', (r) => r.trips?.[0].cache && !r.trips[0].relic],
  paired: ['首战后可选早撤并生还', (r) => r.paired && r.trips[2].home],
};
function node(tag, label, style = '') {
  const e = document.createElement(tag);
  e.textContent = label;
  e.className = style;
  return e;
}
function button(id, label, action, selected) {
  const b = node('button', label);
  b.onclick = action;
  $(id).append(b);
  if (selected !== undefined) b.setAttribute('aria-pressed', String(selected));
  return b;
}
let rows,
  labels,
  routes,
  chosen,
  tour,
  trip,
  clock,
  reference,
  prior,
  terrain,
  guards,
  events,
  local = false;
const direct = () => (prior ? chosen.plate.before : chosen.plate.current);
const result = () => (prior ? chosen.then : chosen.now)[reference];
const visible = () => (reference ? direct().wide : direct().front);
const request = () =>
  new URLSearchParams({ world: chosen.world, grade: 'severe', seed: String(chosen.seed), revision: '16' });
const origin = () =>
  location.protocol !== 'file:'
    ? location.origin
    : $('port').value === '3000'
      ? 'http://localhost:3000'
      : 'http://127.0.0.1:' + $('port').value;
function links() {
  const q = request();
  const previous = $('previous');
  previous.href = 'index.html' + (chosen.group === 'egress' ? '' : '#' + q);
  previous.textContent = chosen.group === 'egress' ? '第二套图集 · 无同图' : '第二套巡逻图集';
  if (!trip) {
    q.set('frame', String(clock / 100));
    q.set('analysis', 'pace');
    q.set('itinerary', 'exit');
  }
  q.set('archive', 'exit' + chosen.group + '-' + chosen.hash);
  $('open').href = origin() + '/map-workshop.html?' + q;
  fill('open', trip ? '在工坊中查看底图' : prior ? '到第三套同刻复核' : '到工坊看这一刻');
  const at = request();
  if (tour) at.set('route', routes[tour - 1]);
  else {
    if (prior) at.set('before', '1');
    if (reference) at.set('reference', '1');
  }
  at.set('ms', String(clock));
  if ($('group').value === '') at.set('all', '1');
  for (const name of ['focus', 'world', 'seed']) if ($(name).value) at.set('show' + name, $(name).value);
  history.replaceState(null, '', '#' + at);
}
function restore() {
  const q = new URLSearchParams(location.hash.slice(1));
  const r = rows.find(
    (r) =>
      r.world === q.get('world') &&
      String(r.seed) === q.get('seed') &&
      (!q.has('grade') || q.get('grade') === 'severe'),
  );
  const msg = [];
  chosen = r || rows.find((t) => t.world === 'ruptured-film' && t.seed === 156);
  if (!r && q.size) msg.push('本册未收录所请求的地图。已显示破膜盆地 156 号示例。');
  $('group').value = r && q.has('all') ? '' : chosen.group;
  for (const key of ['focus', 'world', 'seed']) {
    $(key).value = r ? q.get('show' + key) || '' : '';
    if (!keep(chosen)) $(key).value = '';
  }
  tour = r ? routes.indexOf(q.get('route')) + 1 : 0;
  if (tour && !r.trips) {
    tour = 0;
    msg.push('本图没有实战记录，已切换至直达测量。');
  }
  prior = !!(r?.then && q.get('before') === '1' && !tour);
  reference = Number(!!r && q.get('reference') === '1' && !tour);
  choose(chosen, r ? Number(q.get('ms')) : 0);
  if (r && q.has('ms') && String(clock) !== q.get('ms')) msg.push('原时刻不在记录内，已回到起点。');
  if (!r && q.size) history.replaceState(null, '', '#' + q);
  fill('notice', msg.join(' '));
}
function keep(r) {
  return (
    (!$('world').value || $('world').value === r.world) &&
    (!$('group').value || $('group').value === r.group) &&
    String(r.seed).includes($('seed').value.trim()) &&
    filters[$('focus').value][1](r)
  );
}
function filter() {
  const found = rows.filter(keep),
    live = found.filter((r) => r.trips);
  if (found.length && !found.includes(chosen)) {
    choose(found[0]);
    return;
  }
  const ok = count(found, (r) => meets(r.now[1]));
  fill(
    'totals',
    found.length
      ? '参考视距达标 ' +
          ok +
          ' / ' +
          found.length +
          ' 张。' +
          (live.length
            ? '进攻观察达标 ' + count(live, (r) => r.trips[0].enough) + ' / ' + live.length + ' 张。'
            : '仅有直达测量。')
      : '没有匹配的地图。请调整条件或重置。',
  );
  for (const selector of ['article', 'section', '#open', '#previous', '#copy'])
    document.querySelector(selector).hidden = !found.length;
  $('cases').replaceChildren();
  for (const r of found) {
    const b = button('cases', '', () => choose(r));
    b.dataset.hash = r.hash;
    b.setAttribute('aria-current', String(chosen === r));
    const label = node('span', worlds[r.world] + ' ' + r.seed);
    const attack = r.trips?.[0];
    label.append(
      node(
        'small',
        [labels[r.group], r.moved.length ? '换岗' : '', attack ? attack.choices + ' 次观察' : '仅测量']
          .filter(Boolean)
          .join(' · '),
      ),
    );
    const fog = r.now[0];
    if (!meets(r.now[1])) label.append(node('small', '参考视距未达标', 'warn'));
    b.append(label, node('b', '雾中 ' + fog.seen + ' 人'));
  }
  const cur = $('cases').querySelector('[aria-current=true]');
  if (cur)
    $('cases').scrollTop =
      cur.offsetTop - $('cases').offsetTop - $('cases').clientHeight / 2 + cur.offsetHeight / 2;
}
function choose(r, ms = 0) {
  fill('notice', '');
  if (chosen !== r) prior = false;
  chosen = r;
  if (!r.trips) tour = 0;
  const { plate: p } = r;
  terrain = document.createElement('canvas');
  terrain.width = p.cols;
  terrain.height = p.rows;
  const context = terrain.getContext('2d');
  const shade = context.createImageData(p.cols, p.rows);
  const height = bytes(p.terrain);
  const base = { 'crystal-fibre': [28, 63, 60], 'cinder-ridge': [87, 59, 48], 'ruptured-film': [43, 61, 75] }[
    r.world
  ];
  height.forEach((z, i) => {
    const light = 0.76 + z * 0.031 + Math.max(-0.2, Math.min(0.27, ((height[i - 1] || z) - z) * 0.09));
    shade.data.set(
      [...(z === 0 ? [10, 22, 25] : z === 1 ? [77, 83, 79] : base.map((x) => x * light)), 255],
      i * 4,
    );
  });
  context.putImageData(shade, 0, 0);
  fill('title', worlds[r.world] + ' · ' + r.seed);
  fill(
    'meta',
    labels[r.group] +
      ' · ' +
      weather[r.weather.sky] +
      ' · ' +
      p.name +
      ' · ' +
      r.hash +
      (r.actual === r.seed ? '' : ' · 实际种子 ' + r.actual),
  );
  filter();
  show(ms);
}

function stat(label, value, ok) {
  const box = node('div', '');
  box.append(node('small', label), node('b', value, ok === false ? 'warn' : ''));
  $('metrics').append(box);
}
function walk() {
  const p = chosen.plate;
  const data = direct(),
    { seen, first, ticks } = result();
  guards = p.current.guards.map((g) => {
    const entry = data.guards.find((a) => a.id === g.id) || g;
    return { group: g.group + 1, path: new DataView(bytes(entry.path).buffer) };
  });
  for (const [i, label] of ['开局雾中', '参考视距'].entries())
    button(
      'mode',
      label,
      () => {
        reference = i;
        show(clock);
      },
      reference === i,
    );
  if (chosen.then)
    button(
      'mode',
      prior ? '查看第三套' : '对照第二套',
      () => {
        prior = !prior;
        show(clock);
      },
      prior,
    );
  fill('reading', (prior ? '第二套' : '第三套') + ' · ' + chosen.metres[reference].toFixed(1) + ' 米');
  const list = visible().slice(0, -1);
  const at = list.findIndex((frame) => frame.length);
  stat('看见的守卫', seen + ' 人', !reference || seen >= 6);
  stat('最长空段', seconds(ticks * 100), !reference || ticks <= 85);
  stat('首次看见', at === -1 ? '无' : seconds(100 * at));
  stat('直达用时（含停留）', seconds(100 * list.length));
  fill(
    'facts',
    reference
      ? '只在参考视距下判断布岗是否达标。全程至少看见 6 人，连续无人可见不超过 8.5 秒。' +
          (meets(result()) ? '本图达标。' : '本图未达标。')
      : '按开局雾中辨认范围计算，守卫需在前方且无遮挡。看见一人不代表已完成一次观察。',
  );
  const brief = ({ seen, ticks }) => seen + ' 人，最长空段 ' + seconds(ticks * 100);
  fill(
    'compare',
    chosen.then
      ? '调整第 ' +
          chosen.moved.join('、') +
          ' 组。' +
          (prior ? '第三套为 ' : '第二套为 ') +
          brief((prior ? chosen.now : chosen.then)[reference]) +
          '。'
      : '两套巡逻相同。' +
          (reference ? '开局雾中为 ' : '参考视距为 ') +
          brief(chosen.now[1 - reference]) +
          '。',
  );
  fill('legend', '白箭头为玩家，扇面表示朝向与距离上限。亮橙为看见的守卫，暗灰为其余守卫。① 安全薪柴　② 争夺薪柴　③ 争夺污染物。');
  fill(
    'hint',
    '按固定速度直达出口，前 2 秒原地观察。时间条每格 0.1 秒，青色是看得到人的时段，金框是最长空段。终点仅供定位。',
  );
  fill('heading', '沿路可见时段');
  fill('key', '点击定位');
  fill(
    'guide',
    '路线推演只让守卫按原定路线往返，不含追击。工坊可复查第三套巡逻的同一时刻。实战数据来自另一趟正式出发。',
  );
  const marks = [];
  if (ticks)
    marks.push(
      [first * 100, '最长空段开始 · ' + seconds(100 * ticks)],
      [(first + ticks) * 100, '最长空段结束'],
    );
  const seenBefore = new Set();
  for (const [i, visible] of list.entries()) {
    const add = visible.filter((j) => !seenBefore.has(j));
    add.forEach((j) => seenBefore.add(j));
    if (add.length)
      marks.push([
        i * 100,
        '首次看见 ' +
          add.length +
          ' 人 · 第 ' +
          [...new Set(add.map((j) => guards[j].group))].join('、') +
          ' 组',
      ]);
  }
  return marks;
}
const goods = (t) =>
  [t.safe && '安全薪柴', t.cache && '争夺薪柴', t.relic && '争夺污染物'].filter(Boolean).join('、') || '无';
const outcome = (t) => (!t.home ? '未撤离' : t.carried ? '带回两种争夺物资' : '已撤离');
function expedition() {
  const t = trip;
  fill('reading', outcome(t));
  $('reading').className = t.home ? '' : 'warn';
  stat('完整观察', t.choices + ' 次', t.enough);
  stat('累计失血', t.loss + ' 点');
  stat('离场生命', t.hp + ' 点', t.home);
  stat('离场污染', t.poll.toFixed(1));
  const [chases, observed, short] = t.pursuits;
  fill(
    'facts',
    (goods(t) === '无' ? '未取到标记物资' : '取到' + goods(t)) +
      '。' +
      (t.home ? '' : '本趟未能带回。') +
      '共 ' +
      chases +
      ' 组发起追击，其中 ' +
      observed +
      ' 组被提前看清，' +
      short +
      ' 组在看清后不到 0.75 秒就开始追击。',
  );
  fill(
    'compare',
    t.prior
      ? '第二套同走法记录了 ' +
          t.prior.choices +
          ' 次观察，' +
          outcome(t.prior) +
          '。' +
          (chosen.moved.length ? '岗位有变化。' : '岗位相同，出发时刻的微小差异也会影响结果。')
      : '本组没有第二套巡逻的实战对照。',
  );
  fill('heading', '实战记录');
  fill('key', seconds(t.duration));
  fill(
    'legend',
    '白点为玩家，虚线连接实测位置，数字标出三处物资。青色为完整观察，橙色为初次追击，红色为受伤。',
  );
  fill(
    'hint',
    '① 安全薪柴　② 争夺薪柴　③ 争夺污染物。位置与状态约每秒记录一次，优先使用事件自带坐标。空档显示此前最近的记录，不推算敌人位置。',
  );
  fill(
    'guide',
    '重污染要求至少 4 次观察，且敌情有变化。' +
      (t.enough ? '本趟达标。' : '本趟未达标。') +
      '只算看清后还剩 0.75 秒的观察，' +
      (t.ready ? '仍达标。' : '未达标。') +
      (chosen.paired ? '进攻和早撤在首战后有相同的去留条件。' : '进攻和早撤没有复现相同的去留条件。'),
  );
  return t.marks;
}
function show(ms = 0) {
  $('tabs').replaceChildren();
  $('metrics').replaceChildren();
  $('mode').replaceChildren();
  $('reading').className = '';
  for (const [i, label] of names.entries()) {
    const b = button(
      'tabs',
      label,
      () => {
        tour = i;
        prior = false;
        show();
      },
      tour === i,
    );
    b.dataset.tour = i;
    if (i && !chosen.trips) {
      b.disabled = true;
      b.title = '本图没有实战记录';
      b.style.opacity = '.45';
    }
  }
  trip = tour ? chosen.trips[tour - 1] : null;
  const stop = trip ? trip.duration : 100 * (chosen.plate.road.length - 1);
  const marks = trip ? expedition() : walk();
  events = [[0, '出发'], ...marks, [stop, trip ? outcome(trip) : '抵达出口']].sort((a, b) => a[0] - b[0]);
  $('events').replaceChildren();
  for (const [at, text] of events) {
    const b = button('events', '', () => seek(at));
    b.dataset.ms = at;
    b.append(node('time', (at / 1000).toFixed(trip ? 3 : 1) + 's'), node('span', text));
  }
  $('time').max = stop;
  $('time').step = trip ? 1 : 100;
  seek(Number.isInteger(ms) && ms >= 0 && ms <= stop && (trip || ms % 100 === 0) ? ms : 0);
}
function seek(at) {
  const limit = Number($('time').max);
  clock = Math.min(limit, Math.max(0, at));
  $('time').value = clock;
  const here = events.filter((e) => e[0] === clock);
  for (const b of $('events').children)
    b.setAttribute('aria-current', String(Number(b.dataset.ms) === clock));
  if (here.length) {
    const e = $('events').querySelector('[aria-current=true]');
    const box = $('events');
    box.scrollTop = e.offsetTop - box.offsetTop - (box.clientHeight - e.offsetHeight) / 2;
  }
  fill('clock', seconds(clock, trip ? 3 : 1) + ' / ' + seconds(limit));
  if (trip) {
    const [mark, , , hp, poll, sky, range, place] = point();
    fill('place', here.map((e) => e[1]).join(' · ') || '行程中');
    fill(
      'detail',
      seconds(mark, 3) +
        ' 采样 · 生命 ' +
        hp +
        ' · 污染 ' +
        poll.toFixed(1) +
        ' · ' +
        inside[place] +
        ' · ' +
        weather[chosen.weather.sky] +
        ' ' +
        Math.round(sky) +
        ' · 脚步听距 ' +
        range.toFixed(1) +
        '%',
    );
  } else {
    const seen = visible()[clock / 100],
      groups = [...new Set(seen.map((j) => guards[j].group))];
    fill('place', clock === limit ? '抵达出口' : clock < 2000 ? '原地观察' : '直达撤离');
    fill(
      'detail',
      (seen.length ? '前方可见 ' + seen.length + ' 人 · 第 ' + groups.join('、') + ' 组' : '前方无人可见') +
        (clock === limit ? ' · 本帧不计入成绩' : ''),
    );
  }
  links();
  draw();
}
function point() {
  return trip.trace.findLast((t) => t[0] <= clock);
}

function canvas(id) {
  const c = $(id),
    w = c.clientWidth,
    h = c.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  c.width = w * d;
  c.height = h * d;
  const ctx = c.getContext('2d');
  ctx.scale(d, d);
  return { ctx, w, h };
}
function timeline() {
  const { ctx, w, h } = canvas('strip');
  const pos = (ms) => (w * ms) / Number($('time').max);
  ctx.fillStyle = '#253a3e';
  ctx.fillRect(0, 0, w, h);
  if (trip) {
    for (const [time, name, , , warning] of trip.marks) {
      const color = name.startsWith('受伤')
        ? '#ff8c74'
        : warning !== undefined
          ? '#efbd80'
          : name.startsWith('观察机会')
            ? '#84edd2'
            : '';
      if (!color) continue;
      const y = name.startsWith('观察机会') ? 0 : warning !== undefined ? 9 : 18;
      ctx.fillStyle = color;
      ctx.fillRect(pos(time) - 1, y, 3, 10);
    }
  } else {
    const { first, ticks } = result();
    visible()
      .slice(0, -1)
      .forEach((seen, i) => {
        if (!seen.length) return;
        ctx.fillStyle = '#7bdbc3';
        ctx.fillRect(pos(100 * i), h - 5 * Math.min(seen.length + 1, 5), pos(100) + 0.4, h);
      });
    if (ticks) {
      ctx.strokeStyle = '#ecc786';
      ctx.strokeRect(pos(100 * first) + 0.5, 0.5, Math.max(0.5, pos(100 * ticks) - 1), h - 1);
    }
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(Math.min(w - 2, Math.max(0, pos(clock) - 1)), 0, 2, h);
}
function draw() {
  if (!$('map').clientWidth || !terrain) return;
  timeline();
  const { ctx, w, h } = canvas('map');
  const p = chosen.plate,
    i = clock / 100;
  const mark = trip?.marks.find((e) => e[0] === clock && e[2]);
  const [x, y, angle] = trip ? mark?.[2] || point().slice(1, 3) : p.road[i];
  const W = p.cols * p.unit,
    H = p.rows * p.unit;
  const scale = Math.min((w - 20) / W, (h - 20) / H) * (local ? 2.45 : 1);
  const X = (v) => w / 2 + (v - (local ? x : W / 2)) * scale,
    Y = (v) => h / 2 + (v - (local ? y : H / 2)) * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(terrain, X(0), Y(0), W * scale, H * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 12px system-ui';
  function rect(x, y, a, b, tint, line) {
    const area = [X(x - a / 2), Y(y - b / 2), a * scale, b * scale];
    ctx.fillStyle = tint;
    ctx.fillRect(...area);
    if (line) {
      ctx.strokeStyle = line;
      ctx.strokeRect(...area);
    }
  }
  for (const [a, b, u, v, kind] of p.buildings) {
    if (kind === 'roof') rect(a, b, u, v, '#1121229a', '#f3d6ad');
    else rect(a, b, u, v, '#d2c2a5');
  }
  const [a, b, dx, dy] = p.bridge;
  rect(a, b, dx * 2, dy * 2, '#122329', '#f0c683');
  for (let t = -0.85; t < 1; t += 0.18)
    rect(
      a + (dx > dy ? dx * t : 0),
      b + (dy > dx ? dy * t : 0),
      dx > dy ? 2 : dx * 2,
      dy > dx ? 2 : dy * 2,
      '#ebc68780',
    );
  const route = trip ? trip.trace.map((t) => t.slice(1, 3)) : p.road;
  function line(track, color, width) {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    for (const [u, v] of track) ctx.lineTo(X(u), Y(v));
    ctx.stroke();
  }
  const walked = trip ? trip.trace.filter((t) => t[0] <= clock).length : i + 1;
  if (trip) ctx.setLineDash([4, 4]);
  line(route, '#081113cf', 4.5);
  line(route, '#94aaa7', 2);
  line(route.slice(0, walked), '#9df7e0', 2.5);
  ctx.setLineDash([]);
  function circle(u, v, r, fill, stroke) {
    ctx.beginPath();
    ctx.arc(X(u), Y(v), r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function label(u, v, title, color) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0c1719';
    ctx.fillStyle = color;
    ctx.strokeText(title, u, v);
    ctx.fillText(title, u, v);
  }
  for (const [u, v, role] of p.points)
    if (role === 'arrival' || role === 'exit') {
      const leave = role === 'exit',
        color = leave ? '#a3f1df' : '#ffdc92';
      circle(u, v, 4, color, '#0c161b');
      label(X(u), Y(v) + (Y(v) < 30 ? 19 : -16), leave ? '撤离' : '出生', color);
    }
  for (const [j, [u, v]] of p.targets.entries()) {
    circle(u, v, 9, '#142729', j === 2 ? '#e1c1f6' : '#f2c684');
    label(X(u), Y(v) + 0.5, String(j + 1), j === 2 ? '#e1c1f6' : '#f2c684');
  }
  if (!trip) {
    const cone = Math.acos(0.714);
    ctx.beginPath();
    ctx.moveTo(X(x), Y(y));
    ctx.arc(X(x), Y(y), scale * p.radii[reference], angle - cone, angle + cone);
    ctx.closePath();
    ctx.fillStyle = '#b7ffda33';
    ctx.fill();
    ctx.strokeStyle = '#99f1d0bb';
    ctx.lineWidth = 1;
    ctx.stroke();
    const seen = visible()[i];
    const drawGuard = (g, lit) => {
      const gx = g.path.getUint16(4 * i, true) / 10,
        gy = g.path.getUint16(4 * i + 2, true) / 10;
      circle(
        gx,
        gy,
        lit ? 4.6 : local ? 3.4 : 2.85,
        lit ? '#ffaa61' : '#81918f',
        lit ? '#ffedbf' : '#192427',
      );
      if (lit && local) label(X(gx), Y(gy) - 12, '组' + g.group, '#ffe2b0');
    };
    guards.forEach((g, j) => {
      if (!seen.includes(j)) drawGuard(g, false);
    });
    for (const j of seen) drawGuard(guards[j], true);
    ctx.save();
    ctx.translate(X(x), Y(y));
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-6, -5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#09171a';
    ctx.lineWidth = 1.7;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else circle(x, y, 6, '#fff', '#071b19');
}
async function boot() {
  const stream = new Blob([bytes($('evidence').textContent)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  ({ rows, labels, routes } = await new Response(stream).json());
  for (const [id, values] of [
    ['group', labels],
    ['world', worlds],
  ])
    for (const [k, v] of Object.entries(values)) $(id).add(new Option(v, k));
  for (const [key, [label]] of Object.entries(filters)) $('focus').add(new Option(label, key));
  document.querySelector('main').hidden = false;
  $('serve').hidden = location.protocol !== 'file:';
  $('port').onchange = () => {
    const n = Number($('port').value);
    $('port').value = Number.isInteger(n) && n > 0 && n <= 65535 ? String(n) : '3000';
    links();
  };
  $('reset').onclick = () => {
    history.replaceState(null, '', '#');
    restore();
  };
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      fill('notice', '已复制当前地图、路线与时刻的链接。离线链接需要同一份本地图集。');
    } catch {
      fill('notice', '请直接复制浏览器中的地址。');
    }
  };
  for (const id of ['group', 'world', 'focus', 'seed'])
    $(id).oninput = () => {
      fill('notice', '');
      filter();
      if (!$('open').hidden) links();
    };
  $('time').oninput = () => seek(Number($('time').value));
  $('strip').onclick = (e) => {
    const unit = trip ? 1 : 100;
    seek(unit * Math.round(((e.offsetX / $('strip').clientWidth) * Number($('time').max)) / unit));
  };
  $('back').onclick = () => seek(clock - (trip ? 1000 : 100));
  $('next').onclick = () => seek(clock + (trip ? 1000 : 100));
  $('zoom').onclick = () => {
    local = !local;
    $('zoom').setAttribute('aria-pressed', String(local));
    fill('zoom', local ? '查看全图' : '跟随放大');
    draw();
  };
  addEventListener('hashchange', restore);
  restore();
  new ResizeObserver(draw).observe($('map'));
}
boot().catch((error) => {
  fill('notice', '图集读取失败，请用支持 gzip 解压的新版浏览器打开。');
  console.error(error);
});
