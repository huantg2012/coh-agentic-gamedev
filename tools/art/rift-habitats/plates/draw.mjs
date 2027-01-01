// Each sheet shares one scale for the three hand-drawn elevations.
// Only the two-dimensional plan is used for the horizontal section.
import sharp from 'sharp';
import { section } from './section.mjs';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { habitatPlan, habitatBlocks } from '../../../../src/generation/world-study/rift-habitats.ts';
import { riftMetres } from '../../../../src/config/rift-distance.ts';
const folder = process.argv[2];
if (!folder) throw Error('Specify a staging folder for the workshop plates');
await mkdir(folder, { recursive: true });

const sheets = [
  {
    alias: 'grove',
    site: 'grove',
    title: '鲸根分水闸',
    world: '失声潮林',
    accent: '#266961',
    side: 'left',
    high: 113,
    labels: ['入水口与测潮墩', '暗渠出水拱', '泄水管与裸根'],
    callouts: [
      ['测潮墩', [0, 2], '水尺高 48，旧滤管朝来水方向。'],
      ['暗渠拱脚', [-76, 42], '活根在左汊合拢，拱下净高不低于 46。'],
      ['折断的堤岸', [98, -54], '残岸高 18，能看见对岸，不能跨越。'],
    ],
    note: '暗渠能挡雨，也遮住了远处的视线。右汊沿着露天护岸，便于观察岸外。',
    dims: '暗渠口净宽 72   /   泄洪口净宽 64   /   晶刃顶高 113',
  },
  {
    alias: 'kilns',
    site: 'ridge',
    title: '回火环窑',
    world: '倒灰窑场',
    accent: '#9e4727',
    side: 'right',
    high: 142,
    labels: ['装料拱券与运炭轨', '窑壁崩口', '收紧铁箍与砖缝'],
    callouts: [
      ['装料拱券', [0, 91], '拱口净宽 64，直脚高 28，拱心高 60。'],
      ['封闭火膛', [0, 0], '炉心半径 24。环廊净宽 60，净高至少 48。'],
      ['侧墙坍口', [92, 0], '净宽 48，最低净高 42。可双向出入。'],
    ],
    note: '炉前的近路直抵侧墙缺口。沿炉背绕行更远，火膛能挡住拱门处的视线。',
    dims: '外径 208   /   环廊外径 168   /   窑口顶高约 142，飞砖另计',
  },
  {
    alias: 'soundings',
    site: 'inlet',
    title: '裂舷捕鲸船',
    world: '悬潮船墓',
    accent: '#883a46',
    side: 'right',
    high: 112,
    labels: ['破舷与断桅', '船首与系缆眼', '背舷逃口与盐壳'],
    callouts: [
      ['断艉口', [-112, -28], '艉口净宽 40。主豁口宽 80，与湿滩齐平。'],
      ['两道隔板', [-32, 20], '交错挡住视线。通道宽 48，膜下净高 48。'],
      ['背舷口', [80, -64], '船首侧开口宽 48。两端露天，中舱覆膜。'],
    ],
    note: '主豁口旁可从断艉撤出。深入中舱要连续绕过两道水密板，才能从船首背舷脱身。',
    dims: '舱板厚 16   /   中舱净宽 64   /   断桅顶高 82   /   船首顶高 112',
  },
];
const ink = '#20302f',
  faint = '#a7a997',
  paper = '#f4efe4',
  soft = '#59675e',
  aPath = '#016559',
  bPath = '#ad4622';
const label = (x, y, v, size = 23, c = ink, align = 'start', weight = '400') =>
  `<text x="${x}" y="${y}" font-family="Hiragino Sans GB, PingFang SC, sans-serif" font-size="${size}" fill="${c}" text-anchor="${align}" font-weight="${weight}">${v}</text>`;
const line = (x, y, a, b, c = faint, w = 1, dash = '') =>
  `<line x1="${x}" x2="${a}" y1="${y}" y2="${b}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash || 'none'}"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
function dimension(x0, y0, x1, y1, v) {
  const len = Math.hypot(x1 - x0, y1 - y0),
    rot = x0 === x1 ? -90 : 0;
  return `<g transform="translate(${x0} ${y0}) rotate(${rot})">${line(0, 0, len, 0, soft, 1.6)}${[0, len].map((x) => line(x, -10, x, 10, soft, 1.5) + line(x - 5, 5, x + 5, -5, ink, 2)).join('')}${label(len / 2, -10, v, 22, ink, 'middle', 'bold')}</g>`;
}
function format(o, i, floor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="2520" viewBox="0 0 2400 1680">
  <defs>
  <pattern id="wet" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#c8d9d6"/><path d="M-4 4L4-4M0 16L16 0M12 20L20 12" stroke="#829d98" stroke-width="1.45"/></pattern>
  <pattern id="net" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M0 40V0H40" stroke="#c1bead" stroke-width="1" fill="none"/></pattern>
  </defs>
  <rect width="100%" height="100%" fill="${paper}"/>
  ${line(76, 54, 2324, 54, ink, 3)}${label(76, 127, o.title, 56, ink, 'start', 'bold')}
  ${label(618, 121, o.world + '    /    ' + (floor ? '通路与遮蔽' : '等比例正投影'), 30, o.accent)}
  ${label(2324, 118, 'COH    /    RIFT     0' + (i + 1) + '         ' + (floor ? '02     PLAN' : '01     ELEVATIONS'), 24, soft, 'end', 'bold')}
  ${line(76, 160, 2324, 160, soft, 2)}
  ${line(76, 1564, 2324, 1564, ink, 2)}
  ${label(76, 1623, o.dims, 25, ink)}${label(2324, 1623, '尺寸用地图单位   ·   1 米 ≈ 19.37 单位   /   ' + (o.alias === 'grove' ? '05' : '04'), 23, soft, 'end')}`;
}
function cut(site, cx, cy, s, large) {
  const plan = habitatPlan(site);
  const parts = habitatBlocks({ x: 0, y: 0, turn: 0, site }, 'drawing');
  const x = (u) => cx + s * u,
    y = (v) => cy + s * v;
  const rect = (b, fill) =>
    `<rect x="${x(b.x - b.sizeX / 2)}" y="${y(b.y - b.sizeY / 2)}" width="${s * b.sizeX + 0.4}" height="${s * b.sizeY + 0.4}" fill="${fill}"/>`;
  let svg = '';
  if (large) {
    svg += `<rect x="${x(-plan.width / 2)}" y="${y(-plan.depth / 2)}" width="${plan.width * s}" height="${plan.depth * s}" fill="url(#net)" stroke="#b4ae98" stroke-dasharray="6 5" />`;
    svg += dimension(
      x(-plan.width / 2),
      y(-plan.depth / 2) - (site === 'ridge' ? 50 : 145),
      x(plan.width / 2),
      y(-plan.depth / 2) - (site === 'ridge' ? 50 : 145),
      plan.width + '   /   ' + riftMetres(plan.width).toFixed(1) + ' m',
    );
    svg += dimension(
      x(-plan.width / 2) - 167,
      y(plan.depth / 2),
      x(-plan.width / 2) - 167,
      y(-plan.depth / 2),
      plan.depth + '   /   ' + riftMetres(plan.depth).toFixed(1) + ' m',
    );
  }
  for (const b of parts.filter((b) => b.bottom)) svg += rect(b, 'url(#wet)');
  if (!large) svg += `<g transform="translate(${cx} ${cy}) scale(${s})">${section(site)}</g>`;
  else
    for (const b of parts.filter((b) => !b.bottom))
      svg += rect(b, b.kind === 'cover' ? '#ba924e' : '#31403e');
  if (large && site === 'ridge') {
    for (const k of [-1, 1]) svg += line(x(k * 10), y(104), x(k * 10), y(29), '#897f69', s);
  }
  for (const [i, { points }] of [...plan.paths.entries()].reverse()) {
    const poly = points.map(([u, v]) => [x(u), y(v)].join(',')).join(' '),
      c = i ? bPath : aPath;
    for (const [color, width] of [
      [paper, 4.3],
      [c, 2.3],
    ]) {
      svg += `<polyline points="${poly}" stroke="${color}" stroke-width="${width * s}" stroke-linejoin="round" stroke-linecap="round" fill="none" />`;
    }
    const arrows = points.slice(1).map(([u, v], n) => ({ u, v, prev: points[n] }));
    for (const [
      j,
      {
        u,
        v,
        prev: [a, b],
      },
    ] of arrows.entries()) {
      if (j === 0 || (j !== arrows.length - 1 && (!large || j % 2 === 0))) continue;
      const r = (Math.atan2(v - b, u - a) * 180) / Math.PI,
        t = j === arrows.length - 1 ? 1 : 0.6;
      svg += `<g transform="translate(${x(a + t * (u - a))} ${y(b + t * (v - b))}) rotate(${r}) scale(${s})"><path d="M3 0L-6-4.7L-4.5 0L-6 4.7Z" fill="${c}"/></g>`;
    }
  }
  const [u, v] = plan.paths[0].points[0];
  svg += dot(x(u), y(v), s * 4, ink) + dot(x(u), y(v), s * 2, paper);
  if (large) svg += label(x(u), y(v) + 51, '主入口', 23, ink, 'middle', 'bold');
  return svg;
}
for (const [i, o] of sheets.entries()) {
  if (process.argv[3] && process.argv[3] !== o.alias) continue;
  const { elevation } = await import('./' + o.alias + '.mjs');
  const plan = habitatPlan(o.site),
    s = 3.78;
  let svg = format(o, i, false);
  svg += line(1200, 204, 1200, 1525) + line(75, 852, 2324, 852);
  for (const [j, face] of ['front', o.side, 'back', 'plan'].entries()) {
    const cx = j % 2 ? 1770 : 632,
      cy = j < 2 ? 742 : 1428;
    const span = face === o.side ? plan.depth : plan.width;
    svg += label(
      cx - 527,
      cy - 526,
      '0' + (j + 1) + '    ' + ['正面', o.side === 'left' ? '左侧' : '右侧', '背面', '水平剖面'][j],
      28,
      o.accent,
      'start',
      'bold',
    );
    svg += label(cx + 530, cy - 526, o.labels[j] ?? '眼高截面与通行方向', 24, soft, 'end');
    if (face === 'plan') {
      svg += cut(o.site, cx, cy - 228, 2.12, false);
      svg += label(cx, cy + 86, '向上为背面   /   深色为实墙，赭色为低挡，斜纹为覆顶', 22, soft, 'middle');
      continue;
    }
    const sc = o.site === 'ridge' ? 3.15 : s;
    const left = cx - (sc * span) / 2,
      right = cx + (sc * span) / 2;
    svg += line(cx - 523, cy, cx + 523, cy, ink, 2) + line(cx, cy + 8, cx, cy - 481, faint, 1, '9 6');
    svg += line(cx - 514, cy - sc * o.high, cx + 505, cy - sc * o.high, faint, 1, '10 8');
    svg += line(left, cy + 10, left, cy + 68) + line(right, cy + 10, right, cy + 68);
    svg +=
      dimension(left, cy + 57, right, cy + 57, span) +
      dimension(cx - 498, cy, cx - 498, cy - sc * o.high, o.high);
    svg += `<g transform="translate(${cx} ${cy}) scale(${sc})">${elevation(face)}</g>`;
  }
  const save = async (key, str) =>
    sharp(Buffer.from(str + '</svg>'))
      .png({ palette: true, colours: 256, effort: 5 })
      .toFile(join(folder, o.alias + '-' + key + '.png'));
  await save('views', svg);
  svg = format(o, i, true);
  const X = 860,
    Y = 838,
    K = 5;
  svg += cut(o.site, X, Y, K, true) + line(1585, 219, 1585, 1506);
  const hx = 1650;
  svg += label(hx, 264, '通行网格     /     每格 8 单位', 27, o.accent, 'start', 'bold');
  svg += label(hx, 323, '从正面进入，图上方是背面。', 25, soft);
  const seg = (text, limit) => {
    const a = [];
    for (let k = 0; k < text.length; k += limit) a.push(text.slice(k, k + limit));
    return a;
  };
  for (const [j, [name, [u, v], desc]] of o.callouts.entries()) {
    const h = 439 + j * 170;
    for (const [x, y] of [
      [X + u * K, Y + v * K],
      [hx + 18, h - 10],
    ]) {
      svg +=
        dot(x, y, 24, ink) + dot(x, y, 20, paper) + label(x, y + 8, String(j + 1), 23, ink, 'middle', 'bold');
    }
    svg += label(hx + 65, h, name, 31, ink, 'start', 'bold');
    for (const [k, ln] of seg(desc, 24).entries()) svg += label(hx, h + 54 + 40 * k, ln, 25, soft);
  }
  svg += line(hx, 902, 2319, 902);
  for (const [j, { name }] of plan.paths.entries()) {
    const y = 989 + j * 75,
      c = j ? bPath : aPath;
    svg += line(hx, y - 11, hx + 80, y - 11, c, 9) + label(hx + 113, y, name, 30, c, 'start', 'bold');
  }
  for (const [j, ln] of seg(o.note, 23).entries()) svg += label(hx, 1150 + j * 44, ln, 27, ink);
  for (const [j, [name, c]] of [
    ['挡人也挡视线', '#31403e'],
    ['低挡，可越顶观察', '#ba924e'],
    ['顶部遮雨', 'url(#wet)'],
  ].entries()) {
    const y = 1350 + j * 62;
    svg +=
      `<rect x="${hx}" y="${y - 23}" width="54" height="28" fill="${c}"/>` +
      label(hx + 79, y, name, 24, soft);
  }
  await save('dimensions', svg);
}
