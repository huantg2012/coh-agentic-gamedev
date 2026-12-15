// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/haven/plan.mjs <new output folder>
// As in tools/qa/check-keeper-haven.mjs, set PLAYWRIGHT_MODULE and CHROME_PATH for external installs.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { LAST_LIGHT_DATA as level } from '../../src/generated/tide-layout.ts';
import { routeTrace } from './motion.ts';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');

const output = process.argv[2];
assert(output, 'Supply a new output directory to preserve workshop revisions');
const width = 1600,
  height = 1000,
  scale = 40;
const project = ([x, z]) => [895 + scale * x, 586 + scale * z];
const top = ([x, , z]) => project([x, z]);
const paper = '#efe4c7',
  ink = '#10252e',
  gold = '#e4b375',
  sea = '#9cc7c5',
  line = '#557476';
const floor = { main: '#d3b98c', upper: '#78aea4', 'west-ramp': '#cc8865' };
const outline = '#254043';
const round = (x) => +x.toFixed(2);
const points = (ps) => ps.map((p) => p.map(round).join(',')).join(' ');
const g = (x, y, s, turn = 0) =>
  `<g transform="translate(${round(x)} ${round(y)}) rotate(${round(turn)})">${s}</g>`;
const rect = (x, y, w, h, fill, stroke = 'none', sw = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const circle = (x, y, r, fill, stroke = 'none', sw = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const path = (ps, stroke, sw = 1, dash = '') =>
  `<polyline points="${points(ps)}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${dash || 'none'}"/>`;
const poly = (ps, fill, stroke = 'none', sw = 1) =>
  `<polygon points="${points(ps)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const label = (x, y, str, size = 22, fill = paper, anchor = 'start', style = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" class="${style}">${str}</text>`;
const array = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const radial = (n, draw) => array(n, (i) => g(0, 0, draw(i), (i * 360) / n));
const midpoint = (a, b, t = 0.5) => a.map((v, i) => v * (1 - t) + b[i] * t);
const linear = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const coords = Object.fromEntries(Object.entries(level.contours).map(([id, ps]) => [id, ps.map(top)]));
function area(ps) {
  const twice = ps.reduce((sum, [x, z], i) => {
    const [u, v] = ps[(i + 1) % ps.length];
    return sum + x * v - u * z;
  }, 0);
  return (Math.abs(twice) * 0.5) / (scale * scale);
}
const { samples, stops } = routeTrace;
const feet = samples.map((p) => project([p.x, p.z])),
  distance = [0];
for (let i = 1; i < feet.length; i++) distance.push(distance.at(-1) + linear(feet[i], feet[i - 1]) / scale);
const length = distance.at(-1),
  high = level.contours.upper[0][1];
const [a, b, c, d] = coords['west-ramp'];

function rose(r) {
  const bezel = gold;
  return (
    circle(0, 0, r, 'none', bezel, 2) +
    circle(0, 0, r * 0.82, 'none', bezel, 1.4) +
    radial(64, (i) =>
      path(
        [
          [0, -r],
          [0, -r * (i % 4 ? 0.947 : 0.88)],
        ],
        bezel,
        i % 8 ? 0.9 : 2,
      ),
    ) +
    radial(16, (i) => {
      const size = i % 4 === 0 ? 0.72 : i % 2 === 0 ? 0.49 : 0.34;
      return (
        poly(
          [
            [0, 0],
            [-r * 0.092, -r * 0.196],
            [0, -r * size],
          ],
          bezel,
        ) +
        poly(
          [
            [0, 0],
            [r * 0.092, -r * 0.196],
            [0, -r * size],
          ],
          ink,
          bezel,
          1.2,
        )
      );
    }) +
    circle(0, 0, r * 0.083, gold, ink, 2)
  );
}

function sheet(route) {
  const grid = `<defs>
  <linearGradient id="ocean" x2=".4" y2="1"><stop stop-color="#1e3d45"/><stop offset="1" stop-color="#0c212c"/></linearGradient>
  <pattern id="grid" width="40" height="40" x="15" y="26" patternUnits="userSpaceOnUse">
   <path d="M40 0H0V40" stroke="#83b7b5" stroke-opacity=".17" fill="none"/>
  </pattern>
  <pattern id="tiles" width="40" height="48" x="15" y="26" patternUnits="userSpaceOnUse">
   <path d="M0 0H40M0 24H40M20 24V48M0 0V24" stroke="#334842" stroke-width="1.3" fill="none" opacity=".26"/>
  </pattern>
  <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse">
   <path d="M0 7L7 0" stroke="${ink}" stroke-width="1.2" opacity=".6"/>
  </pattern>
 </defs>`;
  const cross =
    path(
      [
        [-5, 0],
        [5, 0],
      ],
      line,
    ) +
    path(
      [
        [0, -5],
        [0, 5],
      ],
      line,
    );
  const survey = array(6, (i) => array(4, (j) => g(...project([(i - 2) * 5, (j - 2) * 5]), cross)));
  const title = route ? '步行动线' : '整关总平面';
  return (
    grid +
    rect(0, 0, width, height, 'url(#ocean)') +
    rect(367, 29, 1204, 942, 'url(#grid)') +
    survey +
    rect(28, 28, 1544, 944, 'none', gold, 1.6) +
    rect(19, 19, 1562, 962, 'none', line) +
    rect(29, 29, 337, 942, ink) +
    path(
      [
        [366, 28],
        [366, 972],
      ],
      gold,
      1.2,
    ) +
    label(56, 79, 'C O H    /    净 化 点', 22, gold, 'start', 'engrave') +
    label(55, 153, title, 52, paper, 'start', 'title') +
    path(
      [
        [56, 183],
        [334, 183],
      ],
      line,
    ) +
    label(56, 222, route ? '04    动线与碰撞' : '02    空间与分区', 24, gold, 'start', 'engrave') +
    label(57, 939, '坐标单位   m', 18, sea) +
    label(336, 939, 'X →   Z ↓', 18, sea, 'end', 'engrave')
  );
}

function scaleMark() {
  const ruler =
    array(5, (i) => rect(i * 40, 0, 40, 8, i % 2 ? ink : paper, paper)) +
    [0, 1, 5].map((i) => label(i * 40, 34, i === 5 ? '5 m' : i, 17, paper, 'middle', 'engrave')).join('');
  return g(428, 894, ruler) + g(495, 791, rose(47) + label(0, -61, 'N', 24, gold, 'middle', 'engrave'));
}

// The architectural underlay is deliberately separate from the measured walking polygons.
function northworks() {
  const pier = (x, z, w, depth) =>
    g(
      ...project([x, z]),
      rect(-w / 2, -depth / 2, w, depth, '#4a6467', sea, 2) +
        rect(-w / 2 + 6, -depth / 2 + 6, w - 12, depth - 12, 'url(#hatch)', ink, 2) +
        circle(0, -depth * 0.23, 8, ink, sea) +
        circle(0, depth * 0.23, 8, ink, sea),
    );
  function truss(p, q, w, bays) {
    const l = linear(p, q);
    return g(
      ...p,
      rect(0, -w / 2, l, w, '#19313a', sea, 1.8) +
        array(bays, (i) =>
          path(
            [
              [(i * l) / bays, -w / 2],
              [((i + 0.5) * l) / bays, w / 2],
              [((i + 1) * l) / bays, -w / 2],
            ],
            line,
            1.7,
          ),
        ) +
        path(
          [
            [0, 0],
            [l, 0],
          ],
          gold,
          1.2,
        ),
      (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI,
    );
  }
  const span =
    truss(project([-11, -8.8]), project([-10.15, -8.94]), 42, 2) +
    truss(project([-3.68, -9.98]), project([-2.35, -10.2]), 42, 3) +
    truss(project([-2.35, -10.2]), project([6.05, -10.2]), 56, 12) +
    truss(project([6.05, -10.2]), project([15, -9.36]), 28, 10);
  const wheel = g(
    ...project([1.85, -10.2]),
    rect(-143, -21, 286, 42, '#98633e', gold, 2) +
      array(40, (i) => rect(-139 + i * 7, -19, 4, 38, ink)) +
      rect(-19, -34, 38, 68, ink, gold, 2) +
      rect(-13, -20, 26, 40, gold, ink, 2),
  );
  const spill = [-0.25, 3.95]
    .map((x) =>
      g(
        ...project([x, -8.85]),
        rect(-65, -15, 130, 31, '#4e6968', sea, 2) +
          array(x > 0 ? 4 : 16, (i) =>
            path(
              [
                [-54 + i * 6.7, 13],
                [-54 + i * 6.7, 26 + ((i * 17) % 21)],
              ],
              sea,
              i % 2 ? 1 : 2.25,
            ),
          ) +
          array(3, (i) =>
            path(
              [
                [-56 + i * 4, 42 + i * 8],
                [-22, 49 + i * 8],
                [29, 47 + i * 8],
                [54 - i * 4, 43 + i * 8],
              ],
              line,
              1.5,
            ),
          ),
      ),
    )
    .join('');
  const roof =
    path(
      [
        [15, -9.36],
        [15, -5.21],
        [15, -2.18],
        [16.14, 0.92],
      ].map(project),
      sea,
      2,
      '7 5',
    ) +
    path(
      [
        [15, -5.21],
        [8.27, -5.21],
      ].map(project),
      line,
      4,
      '7 5',
    ) +
    path(
      [
        [15, -2.18],
        [13.11, -1.83],
      ].map(project),
      line,
      4,
      '7 5',
    ) +
    circle(...project([9.09, -5.21]), 7, ink, gold);
  const shop = g(
    ...project([11.45, -7.77]),
    rect(-131, -54, 262, 108, '#506568', sea, 2) +
      array(21, (i) =>
        path(
          [
            [-128 + i * 12.8, -52],
            [-128 + i * 12.8, 54],
          ],
          ink,
          1.5,
        ),
      ) +
      rect(-135, -3, 270, 6, ink, sea) +
      rect(-135, 54, 270, 19, '#35454c', sea) +
      circle(82, -22, 15, ink, sea, 2) +
      array(18, (i) =>
        path(
          [
            [-126 + i * 15, 56],
            [-126 + i * 15, 70],
          ],
          ink,
          2,
        ),
      ),
  );
  return (
    roof +
    shop +
    span +
    wheel +
    spill +
    pier(-11, -8.8, 60, 84) +
    pier(-2.35, -10.2, 57, 145) +
    pier(6.05, -10.2, 57, 145) +
    pier(1.85, -8.7, 46, 53)
  );
}
function stair() {
  const t = midpoint(a, d),
    u = midpoint(b, c);
  const mid = midpoint(t, u);
  return (
    poly([a, b, c, d], floor['west-ramp'], outline, 3) +
    array(17, (i) => path([midpoint(a, b, i / 16), midpoint(d, c, i / 16)], ink, 1.4)) +
    path([midpoint(a, d, 0.045), midpoint(b, c, 0.045)], paper, 3) +
    path([midpoint(a, d, 0.955), midpoint(b, c, 0.955)], paper, 3) +
    g(
      ...mid,
      path(
        [
          [0, 54],
          [0, -58],
        ],
        paper,
        3,
      ) +
        poly(
          [
            [-7, -49],
            [0, -67],
            [7, -49],
          ],
          paper,
        ),
      (Math.atan2(u[0] - t[0], t[1] - u[1]) * 180) / Math.PI,
    )
  );
}
function architecture(route) {
  const contours = coords.main;
  const coast = [84, 66, 49, 34, 19]
    .map((w, i) => poly(contours, 'none', i % 2 ? '#173a44' : '#31565c', w))
    .join('');
  const floorPlan = ['main', 'upper']
    .map((k) => {
      const p = coords[k];
      return (
        poly(p, floor[k], ink, 10) +
        poly(p, 'url(#tiles)', paper, 4) +
        poly(p, 'none', outline, 1.5) +
        p.map(([x, y]) => rect(x - 3, y - 3, 6, 6, ink, paper)).join('')
      );
    })
    .join('');
  const plaza = g(
    ...project([3.14, 0.98]),
    circle(0, 0, 2.28 * scale, '#aa9d82', ink, 3) +
      circle(0, 0, 2 * scale, 'none', ink, 2) +
      radial(8, () =>
        path(
          [
            [0, -14],
            [0, -80],
          ],
          ink,
          3,
        ),
      ) +
      '<path d="M0 0L-80 0A80 80 0 0 1 0 -80Z" fill="url(#hatch)" stroke="#10252e"/>' +
      circle(0, 0, 14, line, ink, 3),
  );
  const cut = poly(level.riftCut.map(project), '#27494e', '#82dacf', 2.2);
  const drawing = northworks() + floorPlan + stair() + plaza + cut;
  return `<g opacity=".45">${coast}</g><g opacity="${route ? 0.67 : 1}">${drawing}</g>`;
}

// Recorded obstacle yaw turns about +Y, the opposite sign to SVG's screen rotation.
function symbol(o) {
  const [l, b, r, f] = o.bounds.map((v) => v * scale),
    w = r - l,
    h = f - b;
  const housing =
    o.kind === 'circle'
      ? circle(0, 0, r, ink, paper, 2)
      : rect(l, b, w, h, ink, paper, 2) + rect(l + 4, b + 4, w - 8, h - 8, 'url(#hatch)', line, 1.6);
  const tank = (radius) =>
    circle(0, 0, radius, '#39535b', gold, 1.4) +
    radial(8, () =>
      path(
        [
          [0, -radius * 0.7],
          [0, -radius],
        ],
        paper,
        1.4,
      ),
    ) +
    circle(0, 0, radius * 0.63, ink, sea, 1.4) +
    circle(0, 0, radius * 0.22, gold);
  let art = '';
  switch (o.id) {
    case 'core':
      art = tank(49) + [-1, 1].map((s) => g(s * 47, 41, tank(10))).join('');
      break;
    case 'growth':
      art =
        radial(12, () =>
          path(
            [
              [0, 0],
              [0, -r],
            ],
            sea,
            1.8,
          ),
        ) +
        circle(0, 0, r * 0.7, 'none', gold, 2) +
        circle(0, 0, r * 0.21, ink, gold, 2);
      break;
    case 'purifier':
      art = g(-25, 0, tank(21)) + g(25, 0, tank(21)) + rect(-9, -3, 18, 6, gold);
      break;
    case 'offering':
      art = g(0, -2, tank(15)) + rect(-28, 11, 56, 5, sea);
      break;
    case 'storage':
    case 'rest':
      art =
        array(3, (i) => rect(l + 6, b + 6 + ((h - 12) * i) / 3, w - 12, (h - 12) / 3 - 2, '#a17e56')) +
        [-1, 1].map((s) => rect(s * w * 0.31 - 3, b + 4, 6, h - 8, ink, gold)).join('');
      break;
    default:
      art =
        path(
          [
            [l * 0.65, b * 0.65],
            [r * 0.65, f * 0.65],
          ],
          gold,
          2,
        ) +
        path(
          [
            [l * 0.65, f * 0.65],
            [r * 0.65, b * 0.65],
          ],
          gold,
          2,
        );
  }
  return g(...top(o.position), housing + art, (-o.yaw * 180) / Math.PI);
}
function mark(str, loc, end, align = 'end') {
  const [x, y] = end,
    p = project(loc);
  const q = align === 'middle' ? [x, y + (p[1] > y ? 15 : -28)] : [x + (align === 'end' ? 10 : -10), y - 6];
  const bend = align === 'middle' ? [x, (p[1] + q[1]) * 0.5] : [midpoint(p, q, 0.4)[0], q[1]];
  return (
    path([p, bend, q], ink, 4) +
    path([p, bend, q], paper, 1.7) +
    circle(...p, 4, paper, ink, 2) +
    label(x, y, str, 23, paper, align, 'caption')
  );
}
function labels(route) {
  const device = Object.fromEntries(level.obstacles.map(({ id, position: [x, , z] }) => [id, [x, z]]));
  const framing =
    mark('西跨断拱', [-10.22, -8.94], [621, 89], 'middle') +
    mark('北闸 · 排水泵轮', [1.85, -10.2], [969, 89], 'middle') +
    mark('起重架', [11.4, -9.73], [1351, 89], 'middle');
  const stations =
    mark('净化器', device.purifier, [617, 711]) +
    mark('供奉', device.offering, [617, 438]) +
    mark('储藏工坊', device.storage, [1365, 285], 'middle') +
    mark('蜕变温室', device.growth, [1013, 331]) +
    mark('泵堂核心', device.core, [1407, 912], 'middle') +
    mark('裂隙', [1.72, 5.23], [776, 898]) +
    mark('炉边长椅', device.rest, [1215, 901], 'start');
  return (
    framing +
    stations +
    (route
      ? ''
      : mark('泵井检修盖', [3.14, 0.98], [849, 550]) +
        mark('石阶', [7.48, -2.47], [1327, 534], 'start') +
        mark('火盆', device.furnace, [1230, 707], 'start') +
        label(752, 309, '内  湾', 22, sea, 'middle', 'engrave') +
        label(1365, 615, '主层  ±0.00', 21, ink, 'middle', 'engrave'))
  );
}
function elevation() {
  // Reference section of the north gate, dimensioned at the same relative scale.
  const wheel =
    circle(0, 0, 78, ink, gold, 3) +
    circle(0, 0, 70, 'none', gold, 2) +
    radial(7, () =>
      poly(
        [
          [-2, -12],
          [-6, -69],
          [6, -69],
          [2, -12],
        ],
        line,
        gold,
        1,
      ),
    ) +
    circle(0, 0, 34, 'none', gold, 3) +
    circle(0, 0, 12, ink, gold, 3) +
    circle(0, 0, 6, gold);
  const frame =
    rect(85, -100, 12, 112, ink, sea, 2) +
    rect(-35, -101, 140, 8, ink, sea, 2) +
    path(
      [
        [32, -93],
        [86, -41],
      ],
      sea,
      3,
    ) +
    rect(81, -98, 6, 110, ink, sea);
  const sides = [-1, 1]
    .map(
      (s) =>
        rect(s * 92 - 13, 0, 26, 160, ink, sea, 2) +
        rect(s * 92 - 10, 6, 20, 151, 'url(#hatch)', line) +
        `<path d="M${s * 46 - 30} 104 a30 22 0 0 1 60 0" fill="${ink}" stroke="${sea}" stroke-width="2"/>` +
        array(s < 0 ? 7 : 2, (j) =>
          path(
            [
              [s * 46 - 22 + j * 7, 102],
              [s * 46 - 21 + j * 7, 146 + (j % 3) * 4],
            ],
            line,
            2,
          ),
        ),
    )
    .join('');
  return g(
    196,
    712,
    frame +
      wheel +
      rect(-86, 72, 172, 85, ink, sea, 2) +
      sides +
      rect(-95, -6, 190, 12, line, sea) +
      rect(-9, 24, 18, 58, ink, sea, 3) +
      path(
        [
          [11, -4],
          [0, 49],
        ],
        gold,
        5,
      ) +
      path(
        [
          [-134, 158],
          [134, 158],
        ],
        sea,
        2,
      ) +
      path(
        [
          [-131, 2],
          [131, 2],
        ],
        gold,
        1,
        '6 4',
      ) +
      label(0, 186, '北闸立面   /   轮径 7.1 m', 18, sea, 'middle'),
  );
}
function dimensions() {
  const rows = [
    ['main', '主层广场'],
    ['upper', '上层回廊'],
    ['west-ramp', '连接石阶'],
  ]
    .map(([id, name], i) => {
      const y = 296 + 58 * i;
      return (
        rect(56, y - 19, 22, 22, floor[id], paper) +
        label(91, y, name, 21) +
        label(336, y, area(coords[id]).toFixed(1) + ' m²', 22, sea, 'end', 'engrave')
      );
    })
    .join('');
  const dims =
    label(56, 465, '各层按水平投影计算面积', 18, sea) +
    path(
      [
        [56, 494],
        [334, 494],
      ],
      line,
    ) +
    label(56, 534, '层差  ' + high.toFixed(2) + ' m', 20, gold) +
    label(335, 534, '梯宽  ' + (linear(a, d) / scale).toFixed(2) + ' m', 20, gold, 'end');
  const x = coords.main.map((p) => p[0]);
  const left = Math.min(...x),
    right = Math.max(...x),
    middle = (left + right) / 2;
  const dimension =
    path(
      [
        [left, 946],
        [right, 946],
      ],
      sea,
    ) +
    path(
      [
        [left, 881],
        [left, 952],
      ],
      line,
    ) +
    path(
      [
        [right, 868],
        [right, 952],
      ],
      line,
    ) +
    path(
      [
        [left - 7, 953],
        [left + 7, 939],
      ],
      sea,
      2,
    ) +
    path(
      [
        [right - 7, 953],
        [right + 7, 939],
      ],
      sea,
      2,
    ) +
    rect(middle - 51, 932, 102, 27, ink) +
    label(middle, 952, ((right - left) / scale).toFixed(2) + ' m', 19, sea, 'middle', 'engrave');
  return rows + dims + elevation() + dimension;
}

const tint = '#f8a74d',
  returning = '#87f4e2';
function tag(p, i) {
  const color = i < 5 ? tint : returning;
  return circle(...p, 18, ink, color, 3) + label(p[0], p[1] + 7, i + 1, 21, paper, 'middle', 'digit');
}
function routeDiagram() {
  // Where the feet retrace their steps exactly, an outer band preserves the outbound leg.
  const turn = stops[4].index;
  const outbound = feet.slice(0, turn + 1),
    inbound = feet.slice(turn);
  const diameter = 2 * level.footRadius * scale;
  let track =
    path(feet, paper, diameter) +
    path(feet, ink, diameter - 2) +
    path(outbound, tint, 9) +
    path(inbound, returning, 5);
  function arrow(i) {
    const [x, y] = feet[i],
      [u, v] = feet[i + 1];
    return g(
      x,
      y,
      poly(
        [
          [-8, -8],
          [11, 0],
          [-8, 8],
          [-4, 0],
        ],
        i < turn ? tint : returning,
        ink,
        1.8,
      ),
      (Math.atan2(v - y, u - x) * 180) / Math.PI,
    );
  }
  const taken = [];
  for (let j = 1; j < stops.length; j++) {
    const from = stops[j - 1].index,
      to = stops[j].index;
    const n = Math.max(1, Math.round((to - from) / 57));
    for (let k = 0; k < n; k++) {
      const middle = from + Math.floor(((k + 0.5) * (to - from)) / n);
      const free = [0, 11, -11, 17, -17]
        .map((delta) => middle + delta)
        .find((i) => i > from + 9 && i < to - 9 && taken.every((j) => linear(feet[i], feet[j]) > 27));
      if (free !== undefined) {
        track += arrow(free);
        taken.push(free);
      }
    }
  }
  return (
    track +
    stops.map(({ index }, i) => tag(feet[index], i)).join('') +
    label(
      1092,
      954,
      '白边表示脚底碰撞范围   /   直径 ' + (level.footRadius * 2).toFixed(2) + ' m',
      20,
      sea,
      'middle',
    )
  );
}
function itinerary() {
  const name = Object.fromEntries(level.stations.map((o) => [o.key, o.name]));
  const stoplist = stops
    .map(({ key, index }, i) => {
      const y = 285 + 49 * i;
      const title = key === 'rest' ? (i ? '回到炉边' : '炉边出发') : name[key];
      return (
        tag([76, y - 7], i) +
        label(110, y, title, 22) +
        label(335, y, distance[index].toFixed(1) + ' m', 21, sea, 'end', 'engrave')
      );
    })
    .join('');
  const profile = samples.map(({ y }, i) => [58 + (274 * distance[i]) / length, 843 - 34 * y]);
  const plot =
    path(
      [
        [56, 843],
        [336, 843],
      ],
      line,
    ) +
    path(
      [
        [56, 843 - high * 34],
        [336, 843 - high * 34],
      ],
      line,
      1,
      '5 4',
    ) +
    path(profile, returning, 3.5) +
    stops.map(({ index }) => circle(...profile[index], 4, gold, ink)).join('');
  return (
    stoplist +
    path(
      [
        [57, 660],
        [334, 660],
      ],
      line,
    ) +
    label(57, 702, '累计水平距离与标高', 21, gold) +
    label(55, 746, '+' + high.toFixed(2) + ' m', 18, sea) +
    plot +
    label(57, 886, '去程', 19, tint) +
    path(
      [
        [111, 879],
        [170, 879],
      ],
      tint,
      5,
    ) +
    label(207, 886, '回程', 19, returning) +
    path(
      [
        [262, 879],
        [331, 879],
      ],
      returning,
      5,
    )
  );
}
function draw(route) {
  return `<!doctype html><meta charset="utf-8"><style>
 body{margin:0;background:${ink};font-family:"PingFang SC","Noto Sans CJK SC",sans-serif}
 .title{font-family:"Songti SC","Songti TC",serif;font-weight:700}
 .engrave,.digit{font-family:Georgia,"PingFang SC",serif;font-variant-numeric:tabular-nums}
 .digit{font-weight:700}
 .caption{font-weight:600;paint-order:stroke;stroke:${ink};stroke-width:6px;stroke-linejoin:round}
 </style><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" stroke-linecap="round" stroke-linejoin="round">
 ${sheet(route)}${architecture(route)}${level.obstacles.map(symbol).join('')}${scaleMark()}
 ${labels(route)}${route ? itinerary() + routeDiagram() : dimensions()}
 </svg>`;
}
assert.deepEqual(
  stops.map((s) => s.key),
  ['rest', 'rift', 'purifier', 'offering', 'storage', 'growth', 'core', 'rest'],
);
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
  for (const [stage, key] of [
    ['layout', 'plan'],
    ['routes', 'route'],
  ]) {
    const dir = output + '/' + stage;
    await mkdir(output, { recursive: true });
    await mkdir(dir);
    await page.setContent(draw(stage === 'routes'));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: dir + '/' + key + '.png' });
  }
} finally {
  await browser.close();
}
