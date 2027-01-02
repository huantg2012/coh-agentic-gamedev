// Independent shop sheets. Coordinates below are in workbench U, V, H units.
// No meshes, asset exports or rendering code enter these drawings.
import sharp from 'sharp';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2];
if (!out) throw Error('Pass a workshop staging directory');
await mkdir(out, { recursive: true });

const ink = '#243330',
  pale = '#F4EFE4',
  soft = '#66726D',
  red = '#893D43',
  dim = '#919488',
  gold = '#d5a474',
  dark = '#2E302E',
  bone = '#ddc59d';
const wood = 'url(#oak)',
  bronze = 'url(#alloy)',
  rosin = 'url(#hemp)',
  iron = 'url(#iron)',
  hide = 'url(#skin)',
  tusk = 'url(#ivory)';
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const g = (s, t) => '<g transform="' + s + '">' + t + '</g>';
const tr = (x, y, sx, sy, t) => g('translate(' + x + ' ' + y + ') scale(' + sx + ' ' + sy + ')', t);
const stroke = (c, w) => ' stroke="' + c + '" stroke-width="' + w + '"';
const path = (d, c = 'none', k = ink, w = 0.12) =>
  '<path d="' + d + '" fill="' + c + '"' + stroke(k, w) + '/>';
const box = (x, y, w, h, c, k = ink, l = 0.11, r = 0) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="' +
  r +
  '" fill="' +
  c +
  '"' +
  stroke(k, l) +
  '/>';
const circle = (x, y, r, c, k = ink, l = 0.11) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + stroke(k, l) + '/>';
const ln = (x, y, u, v, c = dim, w = 1, dash = 'none') =>
  '<path d="M' +
  x +
  ' ' +
  y +
  'L' +
  u +
  ' ' +
  v +
  '" fill="none" stroke-dasharray="' +
  dash +
  '"' +
  stroke(c, w) +
  '/>';
const label = (x, y, s, sz = 22, c = ink, align = 'start', weight = 400) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" font-size="' +
  sz +
  '" fill="' +
  c +
  '" font-weight="' +
  weight +
  '" text-anchor="' +
  align +
  '">' +
  s +
  '</text>';
const grad = (id, list, vertical = false) =>
  '<linearGradient id="' +
  id +
  '" x1="0" y1="0" x2="' +
  +!vertical +
  '" y2="' +
  +vertical +
  '">' +
  repeat(list.length, (i) => '<stop offset="' + i / (list.length - 1) + '" stop-color="' + list[i] + '"/>') +
  '</linearGradient>';
const defs =
  grad('oak', ['#50352a', '#624941', '#927058', '#49635e', '#475550', '#85563b'], true) +
  grad('alloy', ['#70422f', '#9f6c4b', '#5d8780', '#a8794d', '#724532'], true) +
  grad('hemp', ['#664231', '#be9063', '#dac6a5', '#b08454', '#63412c'], true) +
  grad('iron', ['#2e292b', '#7e4e37', '#58362d', '#312a2c'], true) +
  grad('skin', ['#4b2426', '#883339', '#c35c55', '#893c40', '#552131']) +
  grad('ivory', ['#80604b', '#bea182', '#e8d2b6', '#caa380', '#87624c']) +
  grad('sinew', ['#612935', '#8e3745', '#bd6359', '#722634'], true);
const header = (name, i, term) =>
  box(0, 0, 2520, 1720, pale, pale) +
  ln(66, 40, 2454, 40, ink, 3) +
  label(66, 114, name, 53, ink, 'start', 700) +
  label(525, 109, '悬潮船墓   /   ' + term, 28, red) +
  label(2454, 106, 'COH     03   /   ' + i + '      ·      破膜盆地     造型定尺', 23, soft, 'end', 600) +
  ln(66, 149, 2454, 149, ink, 2);
const foot = (s) =>
  ln(66, 1610, 2454, 1610, ink, 2) +
  label(66, 1666, s, 23, soft) +
  label(2454, 1666, '地图单位      1 米 ≈ 19.37      /      守灯人眼高 31.375', 23, ink, 'end');
const section = (x, y, n, title, meta = '') =>
  label(x, y, '0' + n + '    ' + title, 30, red, 'start', 650) + label(x + 254, y, meta, 23, soft);
const dimH = (x, y, w, t) =>
  tr(
    x,
    y,
    1,
    1,
    ln(0, 0, w, 0, soft, 1.5) +
      [0, w].map((i) => ln(i, -8, i, 8, soft, 1.5) + ln(i - 4, 4, i + 4, -4, ink, 2)).join('') +
      label(w / 2, -10, t, 22, ink, 'middle', 600),
  );
const dimV = (x, y, h, t) => g('translate(' + x + ' ' + y + ') rotate(-90)', dimH(0, 0, h, t));
const ribCrest = (d, w) =>
  path(d, 'none', '#423b37', w * 1.22) +
  path(d, 'none', '#aa8560', w) +
  path(d, 'none', bone, w * 0.77) +
  path(d, 'none', '#eee2c1', w * 0.28);
const rope = (d, w) =>
  path(d, 'none', '#42332d', w * 1.21) +
  path(d, 'none', rosin, w) +
  path(d, 'none', '#604638', w * 0.84).replace(
    '/>',
    ' stroke-dasharray="' + w * 0.16 + ' ' + w * 0.7 + '" />',
  );
const knot = (x, y, r) =>
  circle(x, y, r, gold, '#665047', r * 0.33) +
  circle(x - r * 0.19, y + r * 0.21, r * 0.32, '#f0d698', 'none');
const nails = (x, y, dx, dy, count, r) => repeat(count, (i) => knot(x + i * dx, y + dy * i, r));
const salt = (x, y, r) =>
  tr(
    x,
    y,
    r,
    r,
    path(
      'M0 0Q-1 .64 -1 1.1Q-1.25 1.5 -1.05 1.8Q-.5 2.25 0 2Q.43 2.24 .63 1.94Q1.2 1.74 .95 1.46Q1 .8 0 0',
      tusk,
      '#796352',
    ) +
      path('M0 0L-.8 1.74M0 0L.68 1.85M0 0L.14 1.91M0 0L-.3 1.9', 'none', '#695347', 0.09) +
      path('M-.86 1.65Q.1 2 .78 1.6', 'none', '#fff0d0', 0.15),
  );
const colony = (x, y, r) =>
  tr(
    x,
    y,
    r,
    r,
    repeat(8, (i) =>
      g(
        'translate(' +
          i * 0.85 +
          ' ' +
          (0.11 + 0.22 * (1 + Math.sin(i * 4))) +
          ') rotate(' +
          (17 - 39 * Math.sin(i * 4)) +
          ')',
        salt(0, 0, 0.6 + 0.45 * Math.sin(i * 5 + 0.9)),
      ),
    ) +
      repeat(8, (i) =>
        circle(i * 0.83 + 0.65, 0.37 + 0.27 * Math.cos(i * 7), 0.29 + 0.09 * Math.sin(i), dark, bone, 0.15),
      ),
  );
function person(x, y, s) {
  const body =
    'M-2 0L.5 0L.6 1.7L-1.4 13L.5 17L2 12L3 1.5L5 0H7L5 2L4.8 15L2.3 20L2.5 26L5.1 19L6.3 19L4 29L2 30L1.6 31L2.4 34Q0 36 -2 34L-2.1 32L-1 30L-3.2 28L-4 18L-2.7 12L-3.2 2L-4.5 .7Z';
  return tr(
    x,
    y,
    s,
    -s,
    path(body, '#5f726e', 'none') +
      ln(-4, 31.375, 10, 31.375, red, 0.18) +
      circle(1.72, 31.375, 0.65, red, pale, 0.14),
  );
}
function gear(n, inner, outer, fill) {
  return path(
    'M' +
      Array.from({ length: n * 4 }, (_, i) => {
        const a = (i * 2 * Math.PI) / (4 * n);
        const r = i % 4 === 1 || i % 4 === 2 ? outer : inner;
        return Math.cos(a) * r + ' ' + Math.sin(a) * r;
      }).join('L') +
      'Z',
    fill,
    ink,
    0.11,
  );
}
const turn = (n, f, off = 0) => repeat(n, (i) => g('rotate(' + ((i * 360) / n + off) + ')', f(i)));
function wheel() {
  return (
    circle(0, 0, 15.3, 'none', '#3f2925', 4.15) +
    turn(40, () => box(14.6, -0.54, 2.98, 1.08, '#6f4036', '#2f2625', 0.17)) +
    turn(
      8,
      () =>
        box(1, -0.86, 13.6, 1.72, bronze, ink, 0.2) +
        ln(2, 0.19, 14, 0.19, gold, 0.18) +
        box(11.35, -1.19, 1.5, 2.38, iron, '#463831', 0.15) +
        knot(11.85, 0, 0.4),
    ) +
    circle(0, 0, 14.88, 'none', dark, 2.91) +
    circle(0, 0, 14.88, 'none', '#6b897a', 2.14) +
    circle(0, 0, 15.87, 'none', gold, 0.46) +
    circle(0, 0, 13.87, 'none', '#d2a571', 0.28) +
    turn(24, () => knot(14.88, 0, 0.31)) +
    circle(0, 0, 4.5, bronze, ink, 0.5) +
    circle(0, 0, 3.21, iron) +
    circle(0, 0, 2.14, bronze) +
    turn(8, () => knot(3.86, 0, 0.32)) +
    knot(0, 0, 1.04)
  );
}
function anchor() {
  let z = circle(0, 32, 3.29, 'none', dark, 1.37) + circle(0, 32, 3.34, 'none', '#ad8053', 0.39);
  z +=
    path('M-1.36 29.66L-1.99 .71L0 -1.34L1.99 .71L1.36 29.66Z', iron, ink, 0.38) +
    ln(-0.71, 28, -1.07, 1, '#a07552', 0.5);
  z += box(-10.38, 23.31, 20.76, 2.96, wood, ink, 0.29, 0.51) + box(-2.6, 22.89, 5.2, 3.8, bronze, ink, 0.3);
  for (const k of [-1, 1]) {
    z += tr(
      0,
      0,
      k,
      1,
      box(8.81, 23.12, 1.05, 3.29, bronze) +
        knot(6.51, 24.89, 0.44) +
        path('M0 -.99Q12 1.13 15.1 12.51L11.71 12.69Q8.91 5.21 0 2.79Z', iron, ink, 0.34) +
        path('M17 10.98L14.11 18.69L8 10.42L12.71 11.16Z', bronze, ink, 0.26) +
        path('M13 11L14.1 18.4L16.92 10.98Z', strapColor) +
        path('M.61 1Q8.91 4 13.62 12.31', 'none', gold, 0.38) +
        knot(13.32, 12.41, 0.49),
    );
  }
  return z + box(-2, 18.3, 4, 1.34, bronze) + box(-2.17, 4.64, 4.34, 1.39, bronze) + knot(0, 1.3, 0.79);
}
const strapColor = '#674b40';
function chain(a, b, count, sag) {
  const [x, y] = a,
    [u, v] = b;
  return repeat(count + 1, (i) => {
    const t = i / count;
    const slope = (Math.atan2(v - y - sag * Math.PI * Math.cos(t * Math.PI), u - x) * 180) / Math.PI;
    return g(
      'translate(' +
        (x + (u - x) * t) +
        ' ' +
        (y + (v - y) * t - sag * Math.sin(t * Math.PI)) +
        ') rotate(' +
        slope +
        ')',
      box(
        -1.62,
        i % 2 ? -0.41 : -0.89,
        3.24,
        i % 2 ? 0.82 : 1.78,
        i % 2 ? iron : 'transparent',
        dark,
        0.63,
        0.89,
      ) + ln(-0.91, 0.66, 0.72, 0.66, gold, 0.22),
    );
  });
}
function prow(back = false) {
  let z = path('M-129 24.9 Q-113 7 -86 4Q-67 3 -56 1.9L-54 44Q-94 21 -129 24.9Z', wood, ink, 0.39);
  for (let i = 0; i < 6; i++) {
    const ta = i / 6;
    z += path(
      'M-126 23.89 Q-110 ' + (5 + 16 * ta) + ' -56 ' + (4 + 39 * ta),
      'none',
      i % 2 ? ink : '#ab8463',
      0.36,
    );
  }
  z += path('M-128 24.91Q-92 22 -55 47L-53 43Q-91 21 -126 22Z', bronze, ink, 0.31);
  z +=
    path('M-127 24Q-109 3 -55 2.3', 'none', dark, 2.21) + path('M-127 24Q-109 3 -55 2.3', 'none', gold, 0.54);
  z += path('M-128 25L-109 24L-119 19L-122 15Z', bronze, ink, 0.36) + knot(-121.1, 22.01, 1.07);
  if (back) {
    for (let i = 0; i < 3; i++)
      z += tr(
        -94 + 14.31 * i,
        15 + 5 * i,
        1,
        1,
        circle(0, 0, 4.96, bronze) + circle(0, 0, 3.39, dark) + turn(8, () => knot(4.12, 0, 0.28)),
      );
  } else {
    z += chain([-115, 18], [-81.12, 37.1], 19, 10.31) + chain([-81.12, 37.1], [-60.2, 37.11], 10, 4.21);
    z += g('translate(-72.3 6.34) rotate(16)', anchor());
    for (const [u, v] of [
      [-115, 18],
      [-60.2, 37.11],
    ])
      z += tr(
        u,
        v,
        1,
        1,
        circle(0, 0, 2.31, bronze) + circle(0, 0, 1.24, iron) + turn(6, () => knot(1.88, 0, 0.23)),
      );
  }
  return z;
}
function prowSheet() {
  const s = 19;
  return (
    header('断舷栈桥', 'A.2', '船首侧舷   /   拆船锚座修订') +
    section(66, 211, 1, '左舷挂锚', '侧看船首上翘，链条穿过锚环后回扣舷边') +
    tr(2613, 1181, s, -s, prow()) +
    dimH(2613 - 129 * s, 1242, 76 * s, '76   舷墙局部') +
    section(1711, 211, 2, '旧锻锚', '拆出观察') +
    tr(2075, 1098, 21, -21, anchor()) +
    dimH(2075 - 357, 1211, 714, '34   两爪外宽') +
    ln(66, 1304, 2454, 1304) +
    section(
      66,
      1364,
      3,
      '锚链受力',
      '舷首链眼  U −115  H 18      /      锚冠  U −72.3  H 6.34      /      后链眼  U −60.2  H 37.11',
    ) +
    label(
      66,
      1447,
      '锚柄向船首倾斜 16°。下方弯臂抱住旧舷，横档被卡在双层舷板外。两段链条各有下垂的余量。',
      30,
      ink,
    ) +
    label(
      66,
      1518,
      '正面能看到掌爪与锚环。背面留下三道斜排舷窗，凸出的铜包边收在两侧通行带以外。',
      27,
      soft,
    ) +
    foot('原画中的回收轮与另两地轮架重形。拆下回收轮，保留悬海捕鲸船上卡死的锚具。')
  );
}
const rise = (x) => Math.min(46, ((144 - Math.abs(x)) * 46) / 96);
const posts = [-130, -106, -82, -56, -40, -12, 14, 41, 55, 78, 104, 130];
function bridge(back = false) {
  let body = '';
  for (const k of [-1, 1]) {
    let side = path('M48 0 H144 L48 46Z', '#2c322f');
    for (let i = 0; i < 15; i++) {
      const x = 48 + i * 6.4,
        a = rise(x),
        b = rise(x + 6.4);
      side += path(
        'M' + x + ' 0 L' + x + ' ' + a + ' L' + (x + 6.4) + ' ' + b + 'V0Z',
        ['#546a61', '#5d5442', '#37534e', '#4e6059', '#3d5350'][i % 5],
        ink,
        0.26,
      );
      side += repeat(5, (j) => {
        let z = x + 0.54 + j * 1.14;
        return path(
          'M' + z + ' 0 Q' + (z + 1.5) + ' ' + b * 0.58 + ' ' + z + ' ' + b,
          'none',
          j % 2 ? '#37453e' : '#967754',
          0.13,
        );
      });
      if (b > 6) side += knot(x + 2.8, b - 5, 0.54) + knot(x + 3.2, 2.65, 0.37);
    }
    side += path('M48 0H144L128 6L111 3L98 8L81 4L66 10L48 6Z', '#443b34aa', 'none');
    side += box(48, 0, 6, 46, iron) + box(48.42, 0.3, 4.84, 43, wood) + nails(50.9, 5, 0, 7, 6, 0.56);
    side += path('M48 46 H48L144 0H136L48 42Z', wood, ink, 0.3);
    side += ln(49, 45.5, 143, 0.4, '#b38a65', 0.4);
    for (let x = 48; x < 137; x += 8) side += knot(x + 2, rise(x + 2) - 1.6, 0.33);
    side += repeat(9, (i) => colony(49 + 8.44 * i, 0.4, 0.82 + 0.62 * Math.sin(i * 3.48)));
    body += tr(0, 0, k, 1, side);
  }
  body += box(-48, 41, 96, 5, wood, ink, 0.3) + ln(-48, 44.8, 48, 44.8, gold, 0.3);
  for (let i = 0; i < 8; i++)
    body +=
      box(-48 + 12 * i, 41.46, 11.91, 2.74, i % 2 ? '#5e4f44' : '#394644', ink, 0.21) +
      knot(-42 + 12 * i, 42.8, 0.5);
  for (const [i, x] of posts.entries()) {
    const h = rise(x) + 6.9,
      nx = posts[i + 1];
    if (nx)
      body += rope(
        'M' +
          x +
          ' ' +
          h +
          ' Q' +
          (x + nx) / 2 +
          ' ' +
          ((h + rise(nx) + 6.9) / 2 - 2.62) +
          ' ' +
          nx +
          ' ' +
          (rise(nx) + 6.9),
        0.69,
      );
    body +=
      box(x - 0.94, h - 9, 1.88, 8.73, iron) +
      circle(x, h, 1.08, bronze, ink, 0.29) +
      circle(x, h, 0.48, dark) +
      knot(x, h - 3.52, 0.38);
  }
  body += prow(back);
  body +=
    path(
      'M12 49L34 62.4Q47 54 61 54L81 42L105 28L120 9L93 9L67 24L51 37L45 43L38 46L29 44L31 48L23 45Z',
      'url(#sinew)',
      red,
      0.37,
    ) +
    ribCrest('M42 46L34 62', 1.8) +
    rope('M13 52L34 62 Q46 56 62 54', 0.44);
  body += path(
    'M52 46Q62 45 64 53L74 49L86 44Q84 34 98 16L112 11Q94 18 89 17Q75 23 70 30Q60 32 52 46Z',
    'url(#sinew)',
    red,
    0.52,
  );
  body += path(
    'M53 45Q72 37 85 43M55 44L72 38L81 29L91 19M76 47Q83 37 87 30M77 36L90 28',
    'none',
    '#e98a78',
    0.4,
  );
  for (let i = 0; i < 3; i++) {
    const x = 76 + 12 * i,
      h = 57 - 6 * i;
    body += tr(
      x,
      2,
      1,
      (h - 2) / 53,
      ribCrest('M0 0Q5 22 -4 42Q-7 53 -17 52', 3.4) +
        path('M-1 1Q4 20 -5 42Q-8 50 -15 50', 'none', '#947150', 0.33) +
        box(-2.25, 9.1, 6.25, 4.8, bronze) +
        nails(-1.14, 11.3, 1.96, 0, 3, 0.39) +
        colony(-3, -1, 0.97),
    );
  }
  return tr(0, 0, back ? -1 : 1, 1, body);
}
function bridgeEnd() {
  let z = box(-32, 0, 64, 46, '#323830');
  for (let j = 0; j < 24; j++) {
    const v = (46 * j) / 24;
    z +=
      box(-32, v, 64, 1.84, j % 2 ? '#6c5b4b' : '#485850', ink, 0.11) + nails(-18, v + 0.8, 12, 0, 4, 0.17);
  }
  for (const k of [-1, 1])
    z += tr(
      0,
      0,
      k,
      1,
      box(9.2, 0, 2.2, 46, bronze) +
        box(24, 0, 7, 46, wood) +
        box(26, 39, 4.4, 14, tusk) +
        circle(28, 52.8, 1.2, iron) +
        box(29, 14, 2.6, 18, iron),
    );
  z += box(-29, 18, 4, 39, tusk) + box(-26, 45, 1.9, 17, wood) + box(-32, 4, 5, 6, bronze);
  return z;
}
function bridgeTop() {
  let z = box(-144, -32, 288, 64, wood);
  for (let i = 0; i < 36; i++) {
    const x = -144 + 8 * i;
    z += box(x, -32, 7.93, 64, ['#59483b', '#785d48', '#867059', '#976e54'][i % 4], ink, 0.26);
    z += repeat(5, (j) =>
      path('M' + (x + 0.6 + j * 1.44) + ' -32q2 26 -.15 64', 'none', j % 2 ? '#604634' : '#b48c5f', 0.12),
    );
  }
  for (const k of [-1, 1]) {
    z += tr(
      0,
      0,
      1,
      k,
      box(-144, 9, 288, 2.1, bronze, '#523831', 0.25) +
        box(-144, 22, 288, 10, '#27433b88', 'none') +
        nails(-140, 10, 8, 0, 36, 0.33) +
        path('M-128 24Q-89 31 -56 25', 'none', '#30524b', 3.4) +
        box(-138, 26, 276, 2.4, '#27433b', ink, 0.22) +
        posts.map((x) => knot(x, 27.2, 1.15)).join(''),
    );
  }
  z += path('M12 -24L86 -24L120 -31L74 -30Z', 'url(#sinew)', ink, 0.3);
  for (const i of [0, 1, 2]) z += ribCrest('M' + (60 + 12 * i) + ' -27L' + (76 + 12 * i) + ' -28', 2.7);
  return z + ln(-140, 0, 140, 0, pale, 0.38, '3 2');
}

function bridgeSheet() {
  const s = 5.6;
  return (
    header('断舷栈桥', 'A', '倾锚残舷  /  双坡通道') +
    section(66, 211, 1, '长边正投影', '倾锚侧  ·  破膜向上抽离，鲸肋缺口朝向跨中') +
    tr(922, 572, s, -s, bridge()) +
    dimH(922 - 48 * s, 612, 96 * s, '96   连续净宽') +
    dimV(892, 572, 41 * s, '41') +
    person(972, 572, s) +
    dimV(1792, 572, 46 * s, '46') +
    section(1852, 211, 2, '坡口侧投影', '沿桥轴向') +
    tr(2152, 572, s, -s, bridgeEnd()) +
    dimH(2152 - 22 * s, 612, 44 * s, '44   通行中线') +
    ln(66, 647, 2454, 647) +
    section(66, 707, 3, '长边背投影', '舷窗侧  ·  铜箍收束根部，潮线以下附着海蛎') +
    tr(922, 1060, s, -s, bridge(true)) +
    dimH(922 - 144 * s, 1111, 96 * s, '96   坡长') +
    dimH(922 + 48 * s, 1111, 96 * s, '96   坡长') +
    dimV(1792, 1060, 46 * s, '46') +
    section(1852, 707, 5, '锻锚局部', '放大 × 1.6') +
    tr(2152, 1047, s * 1.6, -s * 1.6, anchor()) +
    dimH(2152 - 17 * s * 1.6, 1111, 34 * s * 1.6, '锚爪外宽 34') +
    ln(66, 1144, 2454, 1144) +
    section(66, 1201, 4, '俯视', '沿铜条从任一端上桥  ·  两条边带各占 10') +
    tr(922, 1395, s, -s, bridgeTop()) +
    dimH(922 - 144 * s, 1600, 288 * s, '288') +
    dimV(1792, 1395 + 32 * s, 64 * s, '64') +
    label(1852, 1265, '三层受力', 29, ink, 'start', 650) +
    [
      '船板横排，铜条嵌平木面。',
      '铆接铁鞋抵住坡根，桥孔内缘收直。',
      '系缆柱两两垂索，留出中央通行带。',
      '',
      '船锚锚冠   U −72.3   H 6.34',
      '右坡肋根位置   U 76 / 88 / 100',
    ]
      .map((t, i) => label(1852, 1332 + i * 43, t, 24, i < 3 ? soft : red))
      .join('') +
    foot('桥孔下缘 H 41   /   桥面 H 46   /   两侧护饰与当地桥面的高差小于 20')
  );
}
function float() {
  const body = path(
    'M0 3.04Q-4.4 3.56 -3.08 8.27Q-2.6 10.7 -.52 12.18L.37 12.18Q3.39 9.7 3.23 6.61Q3.34 3.31 0 3.04Z',
    hide,
  );
  return (
    body +
    path('M-.85 4Q-1.1 6.4 -.7 8.4Q-.86 9.2 -.12 11.4', 'none', '#d18c7d', 0.11) +
    repeat(4, (i) =>
      path(
        'M.04 12.1Q' + (-4.7 + 3.2 * i) + ' 9.6 ' + (-2.6 + 1.72 * i) + ' 5.2L0 3.24',
        'none',
        '#61282c',
        0.08,
      ),
    ) +
    [-1, 1]
      .map((k) =>
        tr(
          0,
          0,
          k,
          1,
          rope('M0 3.07Q-3.5 4.13 -2.82 7.94Q-2.41 10.61 -.19 12.2', 0.23) +
            rope('M0 12.2Q.66 10.2 .41 9.78L-2.81 7.81L-.14 5.28L-1 3.48', 0.16) +
            knot(-2.81, 7.81, 0.2),
        ),
      )
      .join('') +
    rope('M0 12.23Q-.84 12.96 .09 13.33Q1.06 13.31 .29 12.16', 0.37) +
    box(-0.64, 11.86, 1.28, 0.64, rosin) +
    knot(0, 9.6, 0.2) +
    knot(0, 5.28, 0.2)
  );
}
function bobbin() {
  return (
    box(-20.63, 8.16, 17.51, 1.48, iron) +
    box(-17.8, 3.81, 13.6, 10.2, iron) +
    repeat(11, (i) =>
      tr(
        -16.46 + i * 1.01,
        4.44,
        1,
        1,
        path('M0 0L.57 8.9Q1.17 9.3 1.69 8.9L1.12 0Z', rosin, '#634531', 0.13) +
          repeat(11, (j) =>
            ln(0.16 + j * 0.05, 0.73 * j + 0.55, 1 + j * 0.05, 0.73 * j + 0.89, '#544131', 0.065),
          ),
      ),
    ) +
    [-1, 1]
      .map((k) =>
        tr(
          -11,
          0,
          k,
          1,
          box(5.74, 3.72, 0.7, 10.37, bronze) +
            path('M6.34 3.28 L6.8 9.06 L7.48 9.02L7.94 3.19Z', bronze) +
            circle(7, 8.91, 1.32, bronze) +
            circle(7, 8.91, 0.82, iron) +
            knot(7, 8.91, 0.53) +
            knot(7.07, 4.44, 0.32),
        ),
      )
      .join('')
  );
}
function tooth() {
  return (
    path('M20.3 1Q18.6 6 20.8 10.9Q20.8 14.85 16.89 14.08Q19.74 18 22.23 13.61Q24.44 9.65 23.73 .12Z', tusk) +
    path(
      'M21.1 1.25Q19.96 6.12 21.3 10.62Q21.21 15.69 18.48 14.66M23.3 1.55Q23 15.44 19.7 15.26',
      'none',
      '#9c795c',
      0.11,
    ) +
    path('M19.83 4.72L23.76 4.38L23.7 5.84L19.96 6.37Z', bronze) +
    nails(20.72, 5.37, 1.99, -0.33, 2, 0.23) +
    colony(20.44, 0.31, 0.48)
  );
}
function trough(back) {
  let z = box(-22, 1.23, 44, 2.47, wood) + box(-21, 3.7, 43.2, 0.22, bronze);
  z += bobbin();
  for (let i = 0; i < 3; i++) z += tr(0.7 + i * 7.6, 0, 1, 1, float());
  z += box(-21, 1.22, 42, 2.58, wood) + nails(-20, 2.13, 4, 0, 11, 0.18);
  for (let i of [-20, -14, -6, 5, 18])
    z += box(i - 0.54, 1.09, 1.09, 2.76, bronze) + nails(i, 1.64, 0, 1.54, 2, 0.18);
  for (let k of [-1, 1]) z += tr(0, 0, k, 1, tooth());
  if (!back)
    z +=
      rope('M-7.66 5.16Q10.5 4.66 20.45 5.42', 0.34) +
      ribCrest('M-5.69 2.78V4.39Q-5.67 5.77 -4.77 5.78H-2Q-.96 5.6 -.97 4.47V2.76', 0.58) +
      nails(-5.69, 2.78, 4.72, 0, 2, 0.29);
  else
    z +=
      box(-5.73, 7.7, 26.68, 0.71, bronze) +
      repeat(3, (i) => tr(0.7 + i * 7.6, 0, 1, 1, rope('M-2.33 3.33L1.17 7.95L2.46 3.32', 0.23)));
  return tr(0, 0, back ? -1 : 1, 1, z + colony(-18, 0.34, 0.58) + colony(16, 0.28, 0.52));
}
function troughEnd() {
  return (
    box(-7.62, 0.33, 15.24, 3.12, wood) +
    box(-6, 3.63, 12, 9.28, wood) +
    tr(0, 8.92, 0.31, 0.31, wheel()) +
    [-1, 1]
      .map((k) =>
        tr(
          0,
          0,
          k,
          1,
          path('M3.41 .16Q6.89 9.43 1.14 14.98Q6.3 17.1 7.4 8Q7.99 4.4 7.63 .12Z', tusk) +
            path('M5 1.23Q6.71 10.5 2.56 14.99', 'none', '#937253') +
            box(4.11, 4.56, 3.8, 1.64, bronze) +
            knot(6, 5.38, 0.29) +
            colony(3.51, 0.2, 0.59),
        ),
      )
      .join('') +
    circle(0, 8.92, 1.47, bronze) +
    knot(0, 8.92, 0.77)
  );
}
function troughTop() {
  let z =
    box(-22, -7.3, 44, 14.6, wood) +
    repeat(13, (i) => ln(-20 + i * 3.24, -6.8, -20 + i * 3.24, 6.8, ink, 0.08));
  for (let k of [-1, 1])
    z += tr(
      0,
      0,
      k,
      1,
      box(20, -7.27, 3.3, 14.54, iron) +
        [-1, 1]
          .map((j) =>
            tr(
              0,
              0,
              1,
              j,
              ribCrest('M22 .8Q23 7 20.68 6.13Q19 3.63 17.8 2.46', 2.64) + knot(21.6, 5.66, 0.46),
            ),
          )
          .join(''),
    );
  z += tr(0, -8.92, 1, 1, bobbin());
  for (let i = 0; i < 3; i++)
    z += tr(
      0.7 + 7.6 * i,
      0,
      1,
      1,
      circle(0, 0, 3.4, hide) +
        turn(6, () => rope('M.44 0Q2.5 1.07 3.39 0', 0.25)) +
        circle(0, 0, 0.69, rosin) +
        circle(0, 0, 0.36, iron),
    );
  return z + rope('M-8 -2.8Q-6 -7.66 -3 -7.32L21 -6.02', 0.36) + box(-5.97, -7.84, 5.24, 0.62, bronze);
}

function capstan(front) {
  let z =
    box(-12, 0.06, 24, 3.19, wood) +
    box(-12, 0.31, 24, 0.34, iron) +
    box(-12, 2.47, 24, 0.68, bronze) +
    nails(-11.35, 2.81, 2.06, 0, 12, 0.15);
  for (const i of [-11, -6, 6, 11]) z += box(i - 0.42, 0.16, 0.84, 2.88, bronze) + knot(i, 1.56, 0.21);
  let drum =
    box(-7, 3.12, 14, 15.05, wood) +
    box(-9.7, 3.26, 19.4, 1.73, iron) +
    nails(-8.87, 3.97, 1.77, 0, 11, 0.25);
  drum += repeat(10, (i) => {
    let r = 8.67 - 0.99 * Math.sin((i / 9) * Math.PI);
    return tr(
      0,
      5.44 + i * 1.1,
      1,
      1,
      path('M' + -r + ' 0q' + r + ' -.59 ' + 2 * r + ' .21', 'none', '#3C2921', 1.32) +
        path('M' + -r + ' 0q' + r + ' -.59 ' + 2 * r + ' .21', 'none', '#ad7847', 0.96) +
        repeat(24, (j) => {
          const x = Math.cos(j * 0.13 + 0.08) * r;
          const y = -0.22 + (0.32 * x * x) / (r * r);
          return (
            ln(x - 0.31, y + 0.35, x + 0.17, y - 0.44, '#4e372e', 0.19) +
            ln(x - 0.14, y + 0.31, x + 0.39, y - 0.41, '#e6c588', 0.11)
          );
        }),
    );
  });
  drum +=
    box(-10.16, 16.12, 20.32, 3.29, bronze) +
    box(-10.18, 18.95, 20.36, 0.5, wood) +
    box(-10.18, 16.06, 20.36, 0.4, iron) +
    nails(-9.33, 18.53, 1.7, 0, 12, 0.21);
  for (const i of [-8.98, 0, 8.98])
    drum += box(i - 1.13, 16.51, 2.26, 2.1, gold) + box(i - 0.94, 16.67, 1.88, 1.81, dark);
  drum +=
    box(-5.74, 19.41, 11.48, 1.03, iron) +
    repeat(11, (i) => box(-6.12 + i * 1.14, 19.47, 0.88, 1.22, iron)) +
    box(-3.22, 20.47, 6.44, 0.91, bronze) +
    box(-1.71, 21.43, 3.42, 1.44, bronze) +
    box(-1.46, 22.74, 2.92, 0.24, iron);
  z += tr(-0.75, 0, 1, 1, drum);
  z +=
    path('M8.21 3.33L9.53 9.69L7.51 15.91L9.17 16.11L11.63 10.44L11.46 3.34Z', iron) +
    circle(10.2, 9.99, 1.52, iron) +
    circle(10.2, 9.99, 1.11, bronze) +
    knot(10.2, 9.99, 0.54) +
    box(8.59, 3.27, 3.24, 2.11, bronze) +
    knot(10.3, 4.22, 0.45);
  if (front === 1)
    z +=
      rope('M-3.2 5.49Q-.62 5.53 4.28 2.25H9', 0.93) +
      box(4.31, 1.44, 1.05, 2.16, iron) +
      box(7.81, 1.44, 1.05, 2.16, iron);
  if (front === 0)
    z +=
      box(-5.06, 4.74, 8.98, 1.31, iron) +
      path('M-3.35 5.4L-2 11.45L-3.4 15.78H1.48L.13 11.44L1.13 5.4Z', iron) +
      circle(-1.1, 10.1, 1.32, bronze) +
      knot(-1.1, 10.1, 0.71);
  return tr(0, 0, front === -1 ? -1 : 1, 1, z + colony(-10.63, 0.02, 0.68) + colony(6.04, 0.12, 0.46));
}
function capstanTop() {
  let z =
    box(-12, -12, 24, 24, wood) +
    repeat(8, (i) => ln(i * 3 - 12, -12, i * 3 - 12, 12, ink, 0.11)) +
    turn(4, () => box(-12, -12, 24, 1.19, iron) + nails(-11.38, -11.36, 2.07, 0, 12, 0.17));
  z +=
    box(8.33, -4.6, 3.31, 8.62, iron) +
    box(8.46, -1.16, 3.51, 1.87, bronze) +
    nails(10.13, -3.9, 0, 7.29, 2, 0.37);
  z += tr(
    -0.75,
    0.65,
    1,
    1,
    circle(0, 0, 10.2, bronze) +
      circle(0, 0, 9.72, wood) +
      turn(24, () => path('M6.21 -.47L9.68 -1.22L9.68 1.22L6.21 .47Z', bronze) + knot(8.44, 0, 0.22)) +
      turn(6, () => box(8.43, -1.16, 1.74, 2.32, bronze) + box(8.62, -0.89, 1.36, 1.78, dark)) +
      gear(24, 5.39, 6.18, iron) +
      circle(0, 0, 4.53, bronze) +
      turn(16, () => knot(4.08, 0, 0.19)) +
      circle(0, 0, 3.28, iron) +
      circle(0, 0, 2.84, bronze) +
      circle(0, 0, 1.72, bronze) +
      circle(0, 0, 1.42, iron),
  );
  return (
    z +
    rope('M-5.6 -6.78Q-.72 -11.78 9.86 -11.43', 0.98) +
    box(4.34, -11.95, 1.11, 2.21, iron) +
    box(7.88, -11.95, 1.11, 2.21, iron)
  );
}
function objectSheet(cover) {
  const s = cover ? 20 : 22;
  const height = cover ? 23 : 16,
    length = cover ? 24 : 48,
    depth = cover ? 24 : 16;
  const front = cover ? capstan(1) : trough(false),
    back = cover ? capstan(-1) : trough(true),
    end = cover ? capstan(0) : troughEnd(),
    top = cover ? capstanTop() : troughTop();
  const w = (s * length) / 2,
    u = (s * depth) / 2,
    h = height * s;
  let z = cover
    ? header('止锚绞盘', 'C', '岸边锚座  /  矮掩体')
    : header('系缆补给架', 'B', '投线索具  /  取补给');
  z +=
    section(
      66,
      211,
      1,
      '正面',
      cover ? '止逆爪在右，缆尾压入铁鼻' : '系缆侧  ·  左侧横轴放线，右侧三枚鲸皮漂囊',
    ) +
    tr(cover ? 687 : 622, 749, s, -s, front) +
    dimH((cover ? 687 : 622) - w, 808, 2 * w, length) +
    dimV((cover ? 687 : 622) + w + 62, 749, h, height) +
    section(1380, 211, 2, '右侧', cover ? '铁爪从根座顶住盘檐' : '骨叉让出放线轮') +
    tr(1762, 749, s, -s, end) +
    dimH(1762 - u, 808, 2 * u, depth) +
    ln(66, 856, 2454, 856) +
    section(66, 921, 3, '背面', cover ? '脱落的手杠露出六个杠孔' : '横档限制漂囊向后滚落') +
    tr(cover ? 687 : 622, 1471, s, -s, back) +
    dimH((cover ? 687 : 622) - w, 1542, 2 * w, length) +
    dimV((cover ? 687 : 622) + w + 62, 1471, h, height) +
    section(1380, 921, 4, '俯视', cover ? '棘轮偏心避让右侧止逆爪' : '骨钩向内卷曲，缆绳不拖地') +
    tr(cover ? 1762 : 1815, 1250, s, -s, top) +
    dimH((cover ? 1762 : 1815) - w, 1542, 2 * w, length) +
    dimV((cover ? 1762 : 1815) + w + 62, 1250 + u, 2 * u, depth);
  z +=
    label(2277, 289, '视线对照', 22, soft, 'middle', 550) +
    person(2255, 750, 11.4) +
    box(2327, 750 - height * 11.4, 83, height * 11.4, '#CFBFA7', ink, 1.4) +
    label(2368, 734, height, 23, ink, 'middle') +
    ln(2187, 750, 2449, 750, soft, 1.5) +
    ln(2214, 750 - 31.375 * 11.4, 2449, 750 - 31.375 * 11.4, red, 1.4, '7 5');
  if (cover)
    z +=
      label(2181, 1103, '盘冠定尺', 25, red) +
      label(2181, 1166, '外缘直径 20.4', 23, soft) +
      label(2181, 1213, '棘轮直径 12.36', 23, soft) +
      label(2181, 1260, '棘齿数 24', 23, soft) +
      label(2181, 1307, '手杠孔 6', 23, soft);
  return (
    z +
    foot(
      cover
        ? '锚座实占 24 × 24    /    最高点 H 23    /    缆绳绕鼓十圈，内收后再展开'
        : '架脚实占 48 × 16    /    最高点 H 16    /    取物侧不设横杆，绳索在导缆孔内向右折返',
    )
  );
}

for (const [name, svg] of [
  ['crossing', bridgeSheet()],
  ['prow', prowSheet()],
  ['supply', objectSheet(false)],
  ['looseCover', objectSheet(true)],
]) {
  const doc =
    '<svg xmlns="http://www.w3.org/2000/svg" width="3780" height="2580" viewBox="0 0 2520 1720" font-family="Hiragino Sans GB,PingFang SC,sans-serif" stroke-linecap="round" stroke-linejoin="round"><defs>' +
    defs +
    '</defs>' +
    svg +
    '</svg>';
  await sharp(Buffer.from(doc))
    .png()
    .toFile(join(out, name === 'prow' ? 'crossing-prow.png' : name + '-views.png'));
}
