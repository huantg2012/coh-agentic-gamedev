// Hand-set elevations. Draw first in local U, V and H units, never from a mesh.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const dir = process.argv[2];
if (!dir) throw Error('Pass a folder for the Kilns drawings');
await mkdir(dir, { recursive: true });
const ink = '#342f2b',
  paper = '#f6f0e3',
  steel = '#4f4a45',
  worn = '#916546',
  bone = '#e8d6b4',
  rust = '#a7482a',
  gold = '#b67d46',
  soft = '#66584a',
  green = '#1c6662',
  brick = '#aa6247',
  shadow = '#302926',
  pale = '#b7ac94',
  tip = '#c6ab7b',
  teal = '#6b7d76',
  ash = '#7b7266';
const seq = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');
const both = (fn) => [-1, 1].map(fn).join('');
const group = (t, body) => '<g transform="' + t + '">' + body + '</g>';
const place = (x, y, s, body, d = -1) =>
  group('translate(' + x + ' ' + y + ') scale(' + s + ' ' + d * s + ')', body);
const translate = (x, y, body) => group('translate(' + x + ' ' + y + ')', body);
const rotate = (x, y, a, body) => group('rotate(' + a + ' ' + x + ' ' + y + ')', body);
const mirror = (body) => group('scale(-1 1)', body);
const fill = (f, c, w) =>
  'fill="' + f + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round"';
const rect = (x, y, w, h, f, c = ink, z = 0.08, r = 0) =>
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
  '" ' +
  fill(f, c, z) +
  '/>';
const dot = (x, y, r, f, c = ink, w = 0.08) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" ' + fill(f, c, w) + '/>';
const path = (d, f, c = ink, w = 0.08) => '<path d="' + d + '" ' + fill(f, c, w) + '/>';
const poly = (coords, f, c = ink, w = 0.08) =>
  path('M' + coords.map(([x, y]) => x + ' ' + y).join('L') + 'Z', f, c, w);
const line = (x, y, a, b, c = ink, w = 0.14, d = 'none') =>
  '<line x1="' +
  x +
  '" y1="' +
  y +
  '" x2="' +
  a +
  '" y2="' +
  b +
  '" stroke="' +
  c +
  '" stroke-width="' +
  w +
  '" stroke-dasharray="' +
  d +
  '"/>';
const text = (x, y, v, s = 24, c = ink, b = 400, align = 'start') =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" text-anchor="' +
  align +
  '" font-family="Hiragino Sans GB, PingFang SC, sans-serif" font-size="' +
  s +
  '" font-weight="' +
  b +
  '" fill="' +
  c +
  '">' +
  v +
  '</text>';
const rule = (x, y, w, h, n) =>
  group(
    'translate(' + x + ' ' + y + ') rotate(' + (h ? -90 : 0) + ')',
    line(0, 0, w, 0, soft, 1.3) +
      [0, w].map((u) => line(u, -8, u, 8, soft, 1.5) + line(u - 4, 5, u + 4, -5, ink, 2)).join('') +
      text(w / 2, -10, n, 20, ink, 600, 'middle'),
  );
const bolt = (x, y, r = 0.16) =>
  dot(x, y, r, tip, shadow, 0.065) +
  line(x - r * 0.35, y + r * 0.23, x + r * 0.45, y + r * 0.23, bone, r * 0.4);
const ring = (x, y, r, w, c = gold) =>
  dot(x, y, r - w / 2, 'none', ink, w + 0.14) + dot(x, y, r - w / 2, 'none', c, w);
function cog(x, y, r, n, sector = 360) {
  let s = dot(0, 0, r * 0.96, 'none', steel, r * 0.16);
  if (sector < 360) s = '';
  s += seq(n + 1, (i) =>
    rotate(
      0,
      0,
      (sector * i) / n - 90,
      rect(-0.056 * r, 0, r * 0.112, r * 0.9, gold, shadow, 0.08) +
        rect(-0.062 * r, 0.78 * r, 0.124 * r, 0.23 * r, worn, shadow, 0.07),
    ),
  );
  for (let j = 0; j < sector; j += 5) {
    const p = (a) => [r * 0.85 * Math.cos((a * Math.PI) / 180), r * 0.85 * Math.sin((a * Math.PI) / 180)];
    s += line(...p(j), ...p(j + 5), gold, r * 0.17);
  }
  s += dot(0, 0, r * 0.29, steel) + ring(0, 0, r * 0.26, r * 0.076) + bolt(0, 0, r * 0.115);
  return translate(x, y, s);
}
function heading(name, number, caption, footer) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="2520" viewBox="0 0 2400 1680">' +
    '<defs><pattern id="hot" width="1.35" height="1.35" patternUnits="userSpaceOnUse"><rect width="1.35" height="1.35" fill="#e7d4ba"/><path d="M0 1.35L1.35 0" stroke="#977355" stroke-width=".05"/></pattern></defs>' +
    rect(0, 0, 2400, 1680, paper, 'none') +
    line(76, 52, 2324, 52, ink, 3) +
    text(76, 126, name, 56, ink, 700) +
    text(600, 122, caption, 28, rust, 600) +
    text(2324, 120, '倒灰窑场    /    CINDER RIDGE     ·     0' + number, 25, soft, 600, 'end') +
    line(76, 160, 2324, 160, ink, 2) +
    line(76, 1550, 2324, 1550, ink, 2) +
    text(76, 1612, footer, 24) +
    text(2324, 1612, '等比例正投影    /    1 米 ≈ 19.37 地图单位', 23, soft, 400, 'end')
  );
}
const caption = (x, y, i, detail, w) =>
  text(x, y, i, 28, rust, 700) + text(x + w, y, detail, 23, soft, 500, 'end');
const base = (x0, x1, y) => line(x0, y, x1, y, soft, 1.5);
const scalePerson = (x, y, f) =>
  place(
    x,
    y,
    f,
    path(
      'M-3 0L-3 .85 -1.5 1.2 -2.5 9 -2 14 -4.3 14.9 -3.5 21 -5 20 -5 18 -6 17 -6 20 -5 25 -4 27 -1 29 1 28 4 27 5 25 6.2 20.2 6.1 17 5.2 17.5 5 20 3.2 23 4 15 2.6 14 2.6 8 2 1.3 3 .8 3 0 1 0 .4 7 0 11 -.7 7 -1 0Z',
      teal,
      teal,
    ) +
      dot(0, 31.2, 2.3, teal, teal) +
      rect(-0.9, 28, 1.8, 2, teal, teal),
  );
const block = (x, y, w, h, j, k) =>
  rect(
    x,
    y,
    w,
    h,
    [brick, '#ae6c4f', '#a3573f', '#934b35', '#b87852'][(j * 31 + k * 7) % 5],
    shadow,
    0.063,
    0.07,
  ) + line(x + 0.12, y + h - 0.13, x + w - 0.14, y + h - 0.13, '#d49c74', 0.06);
function masonry(x, y, w, h, cols, rows) {
  let s = rect(x, y, w, h, shadow);
  for (let k = 0; k < rows; k++) {
    let a = 0,
      b = 0;
    for (let j = 0; j < cols + (k % 2); j++) {
      b = Math.min(w, ((j + 1 - (k % 2) * 0.5) * w) / cols);
      s += block(x + a + 0.02, y + (k * h) / rows + 0.03, b - a - 0.04, h / rows - 0.06, j, k);
      a = b;
    }
  }
  return s;
}
function plate(o) {
  const {
    key,
    scale: s,
    width: w,
    depth: d,
    height: h,
    name,
    position,
    summary,
    notes,
    front,
    side,
    back,
    top,
  } = o;
  const col = key === 'looseCover' ? 588 : 704;
  const unit = w * s,
    half = unit / 2,
    dw = d * s;
  let out = heading(name, key === 'looseCover' ? 3 : 2, position, summary);
  const x1 = col,
    x2 = col + half + (key === 'looseCover' ? 365 : 244) + dw / 2;
  const split = x1 + half + 115;
  out += line(split, 198, split, 1516, pale, 1.2) + line(76, 850, 2324, 850, pale, 1.2);
  for (const [k, x, y, b, t, view] of [
    [0, x1, 737, w, h, front],
    [1, x2, 737, d, h, side],
    [2, x1, 1423, w, h, back],
    [3, (split + 2324) / 2 + 10, 1218, w, d, top],
  ]) {
    const right = k % 2;
    const x0 = right ? split + 48 : 85,
      max = right ? 2315 : split - 48;
    out += caption(
      x0,
      k > 1 ? 911 : 221,
      ['01   正面', '02   右侧', '03   背面', '04   俯视'][k],
      notes[k],
      max - x0,
    );
    const f = k === 3 ? Math.min(s, (max - x0 - 100) / w) : s;
    const u = (b * f) / 2,
      v = k === 3 ? y + (f * t) / 2 : y;
    out +=
      line(x - u - 47, v - t * f, x + u + 20, v - t * f, pale, 1.3, '7 7') + base(x - u - 48, x + u + 20, v);
    out += place(x, y, f, view(), k === 3 ? 1 : -1);
    out += rule(x - u, v + 49, 2 * u, 0, b) + rule(x - u - 28, v, t * f, 1, t);
  }
  const f = key === 'looseCover' ? 12.4 : 8.5;
  out +=
    scalePerson(2250, 737, f) +
    place(2140 - (d * f) / 2, 737, f, side()) +
    base(2120 - d * f, 2320, 737) +
    text(2190, 786, '与人等比', 18, soft, 400, 'middle');
  return out + '</svg>';
}
const coal = (x, y, r, i) =>
  translate(
    x,
    y,
    group(
      'rotate(' + i * 17 + ') scale(' + r + ')',
      path('M-1 -.2L-.8 .53 .15 .74 .72 .52 1 -.12 .25 -.8 -.65 -.62 Z', '#211e20', ink, 0.02) +
        path('M-.94 -.2L-.8 .53 .15 .74 .27 .27Z', steel, shadow, 0.04) +
        path('M.27 .27L.15 .74 .72 .52 1 -.12Z', ash, shadow, 0.04) +
        line(-0.8, 0.53, -0.06, 0.7, pale, 0.055),
    ),
  );
const tile = (x, y, w, h, i) =>
  rect(x + 0.013, y, w - 0.026, h, [bone, '#dfc9a8', '#d1b38d'][i % 3], ink, 0.066, 0.103) +
  line(x + 0.15, y + h - 0.13, x + w - 0.16, y + h - 0.13, paper, 0.08) +
  (i % 3 === 0
    ? path('M' + (x + 0.54 * w) + ' ' + y + 'l.21 .41 -.29 .1 .22 ' + (h - 0.51), 'none', worn, 0.05)
    : '');
const tiles = (x, y, w, h, n) => seq(n, (i) => tile(x + (w / n) * i, y, w / n, h, i));
function skid(w) {
  return (
    rect(-w / 2, 0.42, w, 1.36, worn) +
    rect(-w / 2, 0.79, w, 0.68, steel) +
    both((a) => rect(a * (w / 2 - 3) - 2, 0, 4, 0.62, steel)) +
    seq(11, (i) => bolt(((i - 5) * w) / 11, 1.13, 0.126))
  );
}
function pivot(back = false) {
  return (
    path('M-1.97 2.5Q-.83 5 -.89 8.8L.89 8.8 Q.84 4.4 1.97 2.5Z', worn) +
    rect(-1.95, 1.46, 3.9, 1.3, brick) +
    both((a) => bolt(a * 1.3, 2, 0.21)) +
    dot(0, 8.5, 1.68, steel) +
    ring(0, 8.5, 1.56, 0.38) +
    bolt(0, 8.5, 0.65) +
    (back ? '' : ring(0, 10.74, 0.81, 0.26, worn))
  );
}
function bin(tip, back) {
  const h = tip ? (back ? 17 : 11) : 18;
  let s = '';
  if (tip && !back)
    s +=
      path('M-8.9 15.73L-7.3 10 7.3 10 8.9 15.73Z', worn) +
      tiles(-8.9, 15.73, 17.8, 1.27, 6) +
      both((a) => line(a * 8.31, 16.12, a * 8.32, 11, bone, 0.81));
  const t = tip ? 11.02 : 18;
  if (!tip || !back)
    s += seq(23, (i) =>
      coal(
        ((i % 9) - 4) * 1.38,
        t - 1.41 + Math.sin(i * 1.946) * 0.61 + Math.sin((i % 9) * 0.39) * 1.95,
        1.31 + (i % 3) * 0.11,
        i,
      ),
    );
  if (!tip) s += coal(1.23, 21.35, 0.69, 8) + coal(-1, 20.74, 0.32, 2) + coal(3.6, 20.92, 0.33, 3);
  s +=
    poly(
      [
        [-8.8, h - 1.08],
        [-5.8, 3.52],
        [5.8, 3.52],
        [8.8, h - 1.08],
      ],
      shadow,
    ) +
    seq(6, (i) => {
      const row = (i, wide, h) => [(i - 3) * wide, h];
      const outline = [
        row(i, 2.87, h - 1.14),
        row(i + 0.04, 1.9, 3.95),
        row(i + 0.96, 1.9, 3.95),
        row(i + 1, 2.87, h - 1.14),
      ];
      return (
        poly(outline, steel) +
        line(...outline[0], ...outline[1], worn, 0.26) +
        line(...outline[0], ...outline[1], tip ? '#bb774b' : gold, 0.075)
      );
    });
  s +=
    rect(-6.2, 3.37, 12.4, 0.71, worn) +
    rect(-8.8, h - 1.62, 17.6, 0.55, worn) +
    tiles(-8.91, h - 1.23, 17.82, 1.23, 6);
  return s;
}
function bins(back = false) {
  let s =
    skid(48) +
    rect(-22.93, 1.8, 45.86, 1.02, steel) +
    both((a) => translate(a * 10, 0, bin(a === -1, back))) +
    rect(21.58, 8.43, 1.69, 6.02, worn) +
    seq(8, (i) => rect(21.58, 8.33 + i * 0.86, 1.69, 0.47, gold)) +
    rect(-3.66, 8.07, 7.32, 0.86, worn);
  for (const x of [-20.1, 0, 20.1]) s += translate(x, 0, pivot(back));
  return back ? mirror(s) : s;
}
function endBin() {
  return (
    skid(16) +
    path('M-5.94 16.88L-3.21 3.42 3.21 3.42 5.94 16.88Z', steel) +
    seq(5, (i) => line((i - 2) * 1.52, 3.68, (i - 2) * 2.86, 16.77, worn, 0.33)) +
    tiles(-6.12, 16.75, 12.24, 1.25, 4) +
    seq(11, (i) => coal(((i % 5) - 2) * 1.49, 18 + Math.sin(i) * 0.8, 1.09 + (i % 3) * 0.13, i)) +
    coal(-1.12, 21.33, 0.71, 2) +
    coal(1.04, 20.69, 0.43, 4) +
    path('M-7 1.8L-1.5 9.61 1.5 9.61 7 1.8Z', worn) +
    path('M-4.4 2.6L0 8 4.4 2.6Z', steel) +
    rect(-7, 1.62, 14, 1.07, worn) +
    both((a) => bolt(a * 6.2, 2.12, 0.25)) +
    cog(0, 8.5, 6.04, 10, 180) +
    rect(-1.39, 7.37, 2.8, 1, steel) +
    bolt(0, 8.5, 0.94)
  );
}
function binPlan() {
  return (
    rect(-24, -8, 48, 16, worn) +
    rect(-23.1, -7.2, 46.2, 14.4, steel) +
    rect(-22, -0.7, 44, 1.4, gold) +
    both((a) =>
      translate(
        a * 10,
        0,
        rect(-8.86, a === -1 ? -3.96 : -6.04, 17.72, a === -1 ? 11.33 : 12.08, shadow) +
          seq(30, (i) =>
            coal(((i % 8) - 3.45) * 1.61, Math.floor(i / 8) * 2.05 - 3.3 + (a === -1 ? 1.53 : 0), 1.51, i),
          ) +
          both(
            (b) =>
              tiles(-8.86, b * (a === -1 ? 5.22 : 5.51) - 0.53 + (a === -1 ? 1.63 : 0), 17.72, 1.06, 6) +
              translate(
                8.33 * b,
                a === -1 ? 1.63 : 0,
                rotate(0, 0, 90, tiles(a === -1 ? -4.68 : -4.98, -0.53, a === -1 ? 9.36 : 9.96, 1.06, 4)),
              ),
          ),
      ),
    ) +
    seq(3, (i) =>
      translate(
        (i - 1) * 20.1,
        0,
        rect(-1.09, -7.8, 2.18, 15.6, steel) +
          rect(-1.34, -1.63, 2.68, 3.26, gold) +
          both((a) => bolt(0, a * 6.45, 0.36)),
      ),
    ) +
    rect(21.66, -6, 1.67, 12, worn) +
    seq(11, (i) => rect(21.66, -5.97 + i * 1.15, 1.67, 0.48, gold))
  );
}
const scoop = plate({
  key: 'supply',
  scale: 21.8,
  width: 48,
  depth: 16,
  height: 22,
  name: '窑砖炭槽',
  position: '运炭线    /    双翻斗与端部棘轮',
  summary: '左斗向前倾卸，右斗由端部扇齿锁住。三对轴座将重量压回两根滑橇。最高处的炭屑止于 22，绕行两端。',
  notes: [
    '前唇高 11 与 18    /    轴心高 8.5',
    '扇齿半径 6',
    '左斗的后唇高 17',
    '前方在下    /    两斗独立翻转',
  ],
  front: () => bins(),
  side: endBin,
  back: () => bins(true),
  top: binPlan,
});
const brace = (x, y, a, b, w) =>
  line(x, y, a, b, shadow, w + 0.15) +
  line(x, y, a, b, worn, w) +
  line(x, y, a, b, steel, w * 0.6) +
  bolt(x, y, w * 0.18) +
  bolt(a, b, w * 0.18);
const sealing = [
  [8.5, 16, 1.43, 12],
  [7.48, 17.61, 1.38, 11],
  [6.21, 19.17, 1.43, 10],
];
function valve(face) {
  const front = face === 0,
    back = face === 2;
  let s =
    masonry(-11.66, 0.87, 23.32, 6.72, 4, 4) +
    rect(-12, 0, 24, 1.01, steel) +
    rect(-12, 7.37, 24, 1.37, worn) +
    rect(-10.75, 8.74, 21.5, 0.77, steel) +
    rect(-10.11, 9.51, 20.22, 0.53, worn);
  s += both(
    (a) =>
      rect(a * 7.53 - 0.58, 0, 1.16, 8.74, steel) +
      brace(a * 11.4, 0.71, a * 7.52, 7.83, 1.05) +
      rect(a * 7.53 - 0.91, 7.29, 1.82, 1.46, steel) +
      bolt(a * 7.53, 7.9, 0.39) +
      bolt(a * 7.53, 0.6, 0.26),
  );
  s +=
    path('M-10.08 9.86L-7.79 15.67 7.79 15.67 10.08 9.86Z', steel) +
    seq(6, (i) => {
      const f = Math.cos(((i + 0.5) * Math.PI) / 6);
      return brace(f * 10, 10.16, f * 7.97, 15.33, 0.43);
    });
  s += rect(-8.68, 15.22, 17.36, 0.79, worn);
  for (const [r, y, h, n] of sealing) {
    s += rect(-r, y - 0.19, 2 * r, 0.24, shadow);
    for (let j = 0; j < n; j++) {
      const u = (i) => -r * Math.cos((i * Math.PI) / n);
      s += tile(u(j), y, u(j + 1) - u(j), h, j + face);
    }
  }
  s += seq(12, (i) => coal(((i % 6) - 2.5) * 1.24, 20.55 + 0.91 * Math.sin((i % 6) * 0.6), 1.47, i + face));
  if (front || back)
    s += both((a) => rect(a * 9.83 - 0.92, 9.2, 1.84, 1.62, worn) + ring(a * 9.83, 12.07, 1.62, 0.49));
  if (front)
    s +=
      rect(-1.13, 7.48, 2.26, 3.35, steel) +
      brace(0, 9.56, 3.8, 12.04, 0.81) +
      line(1.43, 10.5, 3.91, 12.15, rust, 0.93) +
      bolt(0, 9.56, 0.53);
  if (!front && !back)
    s +=
      rect(-11.86, 7.48, 2.11, 3.35, steel) +
      brace(-11.43, 9.56, -11.43, 12.18, 0.77) +
      rect(-11.96, 11, 1.09, 1.38, rust) +
      rect(-0.81, 9.72, 1.62, 1.17, steel) +
      rect(-0.29, 10.74, 0.58, 2.95, gold);
  if (back) s += both((a) => rect(a * 4 - 0.47, 8.82, 0.94, 2.42, worn) + bolt(a * 4, 10.58, 0.32));
  return s;
}
function valvePlan() {
  return (
    rect(-12, -12, 24, 24, worn) +
    rect(-11.62, -11.62, 23.24, 23.24, brick) +
    seq(4, (i) =>
      rotate(0, 0, i * 90, rect(-10.9, 10.73, 21.8, 1.27, steel) + both((a) => bolt(a * 7.5, 11.37, 0.35))),
    ) +
    rect(-10.76, -10.76, 21.52, 21.52, steel) +
    dot(0, 0, 10.03, shadow) +
    seq(12, (i) => rotate(0, 0, i * 30 + 15, brace(0, 8.04, 0, 10, 0.46))) +
    both((a) => rect(a * 9.8 - 1.65, -0.38, 3.3, 0.76, gold)) +
    dot(0, 0, 8.65, worn) +
    sealing
      .map(
        ([r, y, h, n], i) =>
          dot(0, 0, r, bone) +
          seq(2 * n, (j) =>
            rotate(
              0,
              0,
              (j * 180) / n + i * 9,
              line(0, r - 2, 0, r, worn, 0.08) + line(0.17, r, 0.01, r - 0.31, worn, 0.05),
            ),
          ),
      )
      .join('') +
    dot(0, 0, 4.56, shadow) +
    seq(19, (i) =>
      coal(Math.cos(i * 2.48) * Math.sqrt(i) * 0.86, Math.sin(i * 2.48) * Math.sqrt(i) * 0.86, 1.33, i),
    ) +
    rect(-1.13, 9.59, 2.26, 2.25, steel) +
    rect(0, 11.08, 4, 0.82, rust) +
    bolt(0, 11.5, 0.38)
  );
}
const damper = plate({
  key: 'looseCover',
  scale: 20.5,
  width: 24,
  depth: 24,
  height: 23,
  name: '封火风阀',
  position: '逆风道    /    三层瓷封与焦塞',
  summary: '斜撑把压盖的力传给四角砖脚。吊耳用于起盖。红色插销代表封炉，结焦高点压在眼高以下，四边均可绕过。',
  notes: ['红色插销    /    铁箍角撑', '吊耳外径 3.2', '后方是双止挡', '锥罩含十二道筋    /    前方在下'],
  front: () => valve(0),
  back: () => valve(2),
  side: () => valve(1),
  top: valvePlan,
});
const rise = (u) => Math.min(46, ((144 - Math.abs(u)) * 46) / 96);
function incline() {
  let s = path('M48 0L144 0 48 46Z', shadow);
  for (let k = 0; k < 12; k++) {
    let x = 48;
    while (x < 142) {
      const y = k * 3.75 + 0.1,
        b = Math.min(x + (x === 48 && k % 2 ? 3.4 : 7.3), 144 - ((y + 1.97) * 96) / 46);
      if (b < x + 0.4) break;
      const h = (u) => Math.min(y + 3.57, rise(u) - 1.95);
      s += poly(
        [
          [x, y],
          [b, y],
          [b, h(b)],
          [x, h(x)],
        ],
        [brick, '#b0674b', '#8f4b36', '#b76d50'][Math.floor(x + 3 * k) % 4],
        shadow,
        0.1,
      );
      x = b + 0.14;
    }
  }
  s +=
    brace(50.21, 1.74, 50.21, 42.67, 3.87) +
    brace(51, 2, 65, 19, 2.1) +
    brace(51, 40.61, 64, 1.28, 2.61) +
    brace(93, 22, 117, 1.14, 2.09);
  s += path('M48 42L136 0 144 0 48 46Z', steel) + line(48, 45.8, 144, 0, gold, 0.5);
  for (let k = 0; k < 10; k++) {
    const a = 48 + k * 8.8,
      b = a + 8.8;
    s +=
      line(a, rise(a) + (k % 2 ? 0 : 5.2), b, rise(b) + (k % 2 ? 5.2 : 0), steel, 1.03) +
      bolt(a, rise(a) - 2.25, 0.48);
  }
  return (
    s +
    line(48, 51.2, 136, rise(136) + 5.2, steel, 1.38) +
    line(48, 51.2, 48, 46, worn, 1.75) +
    line(136, rise(136) + 5.2, 136, rise(136), worn, 1.75)
  );
}
function winch() {
  return (
    rect(-15, -13.9, 30, 27.8, shadow, ink, 0.14, 4.5) +
    rect(8, -10, 9.5, 20, steel, ink, 0.15, 3) +
    seq(15, (i) => line(10 + i * 0.42, -9.1, 11.6 + i * 0.42, 9.1, pale, 0.17)) +
    cog(0, 0, 12.77, 8) +
    ring(0, 0, 13.4, 1.66, worn) +
    ring(0, 0, 12.91, 0.55, gold) +
    ring(0, 0, 4.56, 0.48) +
    bolt(0, 0, 1.34) +
    seq(8, (i) => rotate(0, 0, 22.5 + i * 45, bolt(0, 12.58, 0.33))) +
    rect(-14.68, -14.52, 31.31, 2.57, worn) +
    seq(6, (i) => bolt(i * 5.32 - 12.33, -13.23, 0.52))
  );
}
function vents(back = false) {
  let s =
    rect(58.2, 5, 35.18, 14.6, shadow) +
    seq(6, (i) => line(58.52, 6.5 + i * 2.25, 93.2, 6.5 + i * 2.25, steel, 1.31)) +
    brace(58.5, 5.25, 93.3, 5.25, 1.6);
  for (let i = 0; i < 4; i++) {
    const x = 61 + i * 8,
      h = rise(x) - 5.22,
      edge = h + 5;
    s += brace(x - 2.4, 7.24, x - 2.4, h, 1.2);
    if (!back)
      s +=
        poly(
          [
            [x + 4.7, 9.18],
            [x - 0.74, 12.4],
            [x - 3.4, h],
            [x + 2, edge],
            [x + 1, h],
            [x + 3.8, 14],
            [x + 5.73, 10.96],
          ],
          i === 2 ? '#c6a780' : bone,
          worn,
          0.25,
        ) +
        line(x + 1, h, x + 4.76, 10.3, worn, 0.31) +
        line(x - 3.34, h, x + 2, edge, tip, 0.61) +
        bolt(x + 1, 11.9, 0.48);
    else s += brace(x + 3.6, 7, x + 2, h, 1.61);
  }
  return s;
}
function pennant(x, w) {
  return translate(
    x,
    rise(x),
    line(0, 0, 0, 18.54, steel, 1.18) +
      rect(-1.1, 0, 2.2, 4.4, worn) +
      dot(0, 18.55, 0.77, gold) +
      poly(
        [
          [0, 17.4],
          [w * 0.33, 16 - w * 0.16],
          [w * 0.68, 17 - w * 0.34],
          [w, 15.1 - w * 0.48],
          [w * 0.83, 15.2 - w * 0.45],
          [w * 0.93, 11.51 - w * 0.46],
          [w * 0.64, 13.83 - w * 0.32],
          [w * 0.32, 11.72 - w * 0.16],
          [0, 13.5],
        ],
        rust,
      ) +
      line(0, 17.2, 0.33 * w, 15.9 - w * 0.16, gold, 0.21),
  );
}
function viaduct(back = false) {
  let s =
    incline() +
    mirror(incline()) +
    rect(-48, 41, 96, 4.94, steel) +
    rect(-48, 44.2, 96, 1.8, worn) +
    both((a) => rect(a * 30 - 18, 46, 36, 1.4, worn)) +
    seq(8, (i) => rect(-43.3 + 12 * i, 41, 2.61, 4.47, worn) + bolt(-42 + 12 * i, 43.53, 0.57));
  if (back)
    s +=
      rect(-86.6, 4, 26, 21.7, steel, ink, 0.1, 1) +
      seq(7, (i) => brace(-85, 6.25 + i * 2.87, -62, 6.25 + i * 2.87, 1.26));
  else s += translate(-73, 14.55, winch());
  s += vents(back) + pennant(-90, 22) + pennant(69, 19);
  return back ? mirror(s) : s;
}
function elevatedPlan() {
  return (
    rect(-144, -32, 288, 64, worn) +
    seq(72, (i) =>
      seq(10, (k) =>
        rect(
          -144 + i * 4,
          -29.6 + k * 5.92,
          4,
          5.92,
          [brick, '#b17251', '#ad6245', '#944e34'][(i * 3 + k) % 4],
          ink,
          0.14,
        ),
      ),
    ) +
    both(
      (a) =>
        line(-144, a * 11.8, 144, a * 11.8, ink, 2.57) +
        line(-144, a * 11.8, 144, a * 11.8, pale, 1.02) +
        line(-143, a * 26.22, 143, a * 26.22, steel, 1.82) +
        seq(24, (i) => rect(-141 + i * 12, 11.8 * a - 2.55, 1.04, 5.1, steel)) +
        line(48 * a, -31.58, 48 * a, 31.58, gold, 0.62),
    ) +
    seq(4, (i) =>
      poly(
        [
          [57.6 + i * 8, 27.6],
          [63 + i * 8, 26.5],
          [66.7 + i * 8, 31.5],
          [60 + i * 8, 30.63],
        ],
        bone,
      ),
    ) +
    rect(-86, 29, 26, 2.96, gold) +
    line(-90, -25, -67, -25, rust, 1.75) +
    line(69, 25, 88, 25, rust, 1.75) +
    both((a) => line(-144, a * 22, 144, a * 22, paper, 0.53, '1.74 1.74')) +
    line(0, -36, 0, 35, green, 0.75, '2 1.2') +
    poly(
      [
        [-1.5, -36],
        [0, -39],
        [1.5, -36],
      ],
      green,
    ) +
    poly(
      [
        [-1.5, 33],
        [0, 35],
        [1.5, 33],
      ],
      green,
    )
  );
}
function endView() {
  return (
    rect(-32, 0, 64, 41, worn) +
    rect(-29.7, 0, 59.4, 46, brick) +
    seq(24, (i) => line(-29.5, i * 1.87, 29.5, i * 1.87, shadow, 0.32)) +
    both(
      (a) =>
        rect(11.8 * a - 1.24, 0, 2.48, 46, steel) +
        rect(11.8 * a - 0.41, 0, 0.82, 46, pale) +
        rect(26.2 * a - 0.88, 0, 1.76, 51.2, steel) +
        rect(26.22 * a - 0.73, 51.2, 1.46, a === 1 ? 4.3 : 0, gold),
    )
  );
}
function causeway() {
  let s = heading(
    '运炭高架',
    1,
    '运炭线    /    绞轮、西坡与东岸陶风鳞',
    '运炭车沿双轨越过窑场。桥下通道横穿两座桥台。两端桥台都落在整条承重边上，绞轮和风鳞收在坡边内。',
  );
  const f = 5.42,
    x = 895,
    u = x - f * 144;
  s +=
    line(1770, 192, 1770, 1512, pale, 1.34) +
    caption(85, 216, '01   正面', '净空 96 × 41    /    低幡沿坡放倒', 1636) +
    caption(85, 654, '03   背面', '西岸背部检修口    /    东岸开百叶', 1636) +
    caption(85, 1092, '04   俯视', '虚线内为通行带    /    桥下横穿', 1636);
  for (const [i, y] of [
    [0, 544],
    [1, 981],
  ]) {
    s += base(u - 26, u + 288 * f + 26, y) + place(x, y, f, viaduct(!!i));
    if (i === 0)
      s +=
        rule(x - 48 * f, y + 49, 96 * f, 0, 96) +
        rule(x - 43 * f, y, 41 * f, 1, 41) +
        scalePerson(x + 23 * f, y, f) +
        scalePerson(x - 110 * f, y - rise(110) * f, f);
    else s += rule(u, y + 46, f * 96, 0, 96) + rule(u - 19, y, 46 * f, 1, 46);
  }
  s +=
    place(x, 1300, f, elevatedPlan(), 1) +
    rule(u, 1523, 288 * f, 0, 288) +
    rule(u - 24, 1300 + f * 32, 64 * f, 1, 64) +
    rule(u + f * 288 + 41, 1300 + f * 22, 44 * f, 1, 44);
  s +=
    caption(1815, 216, '02   右侧', '沿坡看向桥面', 502) +
    place(2066, 544, f, endView()) +
    rule(2066 - f * 32, 594, f * 64, 0, 64) +
    rule(2066 - f * 32 - 27, 544, 46 * f, 1, 46);
  s +=
    caption(1815, 654, 'A   卷轮', '局部放大    /    八辐', 502) +
    place(2066, 842, 10.44, winch()) +
    rule(2066 - 13.4 * 10.44, 1032, 26.8 * 10.44, 0, 'Ø 26.8');
  s +=
    caption(1815, 1092, 'B   陶风鳞', '局部放大    /    错层', 502) +
    place(2066 - 75 * 10.3, 1520, 10.3, vents()) +
    rule(2066 - 14 * 10.3, 1523, 24 * 10.3, 0, '3 × 8');
  return s + '</svg>';
}
for (const [key, src] of Object.entries({ crossing: causeway(), supply: scoop, looseCover: damper })) {
  await sharp(Buffer.from(src))
    .png()
    .toFile(join(dir, key + '-views.png'));
}
