import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const ink = '#212f2f',
  weather = '#807458',
  paper = '#efe9d6',
  jade = '#17645c',
  rust = '#a14124';
const brass = 'url(#brass)',
  bark = 'url(#bark)',
  linen = 'url(#linen)',
  iron = 'url(#iron)',
  rawhide = 'url(#rawhide)';
let output = '',
  weight = 0.13;
const add = (s) => (output += s);
function line(x, y, X, Y, color = ink, w = weight, dash = '') {
  add(
    `<path d="M${x},${y}L${X},${Y}" stroke="${color}" stroke-width="${w}" fill="none" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`,
  );
}
const style = (c, s, w) => `fill="${c}" stroke="${s}" stroke-width="${w}"`;
function rect(x, y, w, h, c, s = ink, sw = weight, r = 0) {
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${style(c, s, sw)}/>`);
}
function disk(x, y, r, c, s = ink, sw = weight) {
  add(`<circle cx="${x}" cy="${y}" r="${r}" ${style(c, s, sw)}/>`);
}
function shape(d, c = 'none', s = ink, w = weight) {
  add(`<path d="${d}" ${style(c, s, w)}/>`);
}
function loop(n, draw, r = 1) {
  for (let i = 0; i < n; i++) {
    let a = (i * 2 * Math.PI) / n;
    draw(Math.cos(a) * r, Math.sin(a) * r, (a * 180) / Math.PI, i);
  }
}
function move(x, y, draw, angle = 0, sx = 1, sy = 1) {
  add(`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${sx} ${sy})">`);
  draw();
  add('</g>');
}
function bolt(x, y, r = 0.18) {
  disk(x, y, r, brass, ink, r * 0.45);
  line(x - r * 0.35, y + r * 0.35, x + r * 0.3, y + r * 0.45, paper, r * 0.3);
}
function label(x, y, v, size = 24, c = ink, anchor = 'start', bold = 400) {
  add(
    `<text font-family="Hiragino Sans GB, PingFang SC, sans-serif" x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="${bold}">${v}</text>`,
  );
}
function arrow(x, y, len, v, vertical = false) {
  move(
    x,
    y,
    () => {
      const l = len / 2;
      line(-l, 0, l, 0, jade, 1.75);
      for (const f of [-1, 1]) {
        line(f * l, -12, f * l, 12, jade, 1.5);
        shape(`M${f * l},0l${-16 * f},-4v8Z`, jade, jade, 0);
      }
      rect(-v.length * 8 - 8, -16, v.length * 16 + 16, 32, paper, 'none', 0);
      label(0, 9, v, 23, jade, 'middle', 600);
    },
    vertical ? -90 : 0,
  );
}
function human(x, y, k) {
  move(
    x,
    y,
    () => {
      shape(
        'M-4 0 L-3.7 8 -4 16 -5.8 15 -6 16 -5.5 25 -2 28 -2.2 31 Q-2.1 34 0 34 Q2.6 34 2 30 L1.8 28 5.2 26 6.2 16 5 14 4 17 3.8 9 4.4 0 1.7 0 0 15 -1.4 0Z',
        '#879185',
        'none',
      );
      line(-7, 31.375, 7, 31.375, rust, 0.28);
    },
    0,
    k,
    -k,
  );
}
function cell(x, y, index, title, msg) {
  rect(x, y - 31, 55, 43, jade, 'none');
  label(x + 27, y, index, 25, paper, 'middle', 600);
  label(x + 77, y, title, 28, ink, 'start', 600);
  label(x + 197, y, msg, 23, weather);
}
function view(x, y, k, w, h, draw, caption = '', axis = '', plan = false) {
  line(x - w * k * 0.5 - 30, y, x + w * k * 0.5 + 30, y, '#857f69', 2);
  line(x, y - h * k - 24, x, y + 24, '#b79778', 1.4, '10 8');
  if (caption) arrow(x, y + 49, k * w, caption);
  if (axis) arrow(x - (w * k) / 2 - 54, y - (h * k) / 2, k * h, axis, true);
  weight = k < 10 ? 0.28 : 0.09;
  move(x, plan ? y - (h * k) / 2 : y, draw, 0, k, plan ? k : -k);
  weight = 0.13;
}
function gradient(id, ...swatches) {
  add(`<linearGradient id="${id}">`);
  swatches.forEach((s, i) => add(`<stop offset="${i / (swatches.length - 1)}" stop-color="${s}"/>`));
  add('</linearGradient>');
}
async function sheet(filename, no, name, description, subtitle, left, body) {
  const folder = process.argv[2];
  if (!folder) throw new Error('传入图纸输出目录');
  await mkdir(folder, { recursive: true });
  output = '';
  add(
    '<svg xmlns="http://www.w3.org/2000/svg" width="2580" height="1830" stroke-linecap="round" stroke-linejoin="round"><defs>',
  );
  gradient('brass', '#815333', '#edbf75', '#977245', '#685941', '#af8553');
  gradient('bark', '#64452e', '#bf925d', '#97673e', '#533726');
  gradient('linen', '#ac9673', '#ede2bd', '#f6eac6', '#a4896c');
  gradient('iron', '#353633', '#a2a18c', '#68675d', '#525350', '#383c3c');
  gradient('rawhide', '#4f3326', '#865937', '#68432b', '#382920');
  add('</defs>');
  rect(0, 0, 2580, 1830, paper, 'none');
  for (let i = 0; i < 100; i++) line(i * 26, 35, i * 26, 1795, '#e8e2ce', 1);
  for (let i = 0; i < 70; i++) line(35, i * 26, 2545, i * 26, '#e8e2ce', 1);
  rect(34, 34, 2512, 1762, 'none', ink, 2.5);
  rect(34, 34, 241, 129, jade, 'none');
  label(154, 117, `G  ${no}`, 51, paper, 'middle', 600);
  label(316, 116, name, 52, ink, 'start', 600);
  label(805, 112, description, 30, jade);
  label(2488, 112, '失声潮林   /   晶化林床    ·    水务遗存', 30, weather, 'end', 600);
  line(34, 163, 2546, 163, ink, 2);
  line(34, 1690, 2546, 1690, ink, 2);
  label(82, 1757, subtitle, 28, ink, 'start', 600);
  label(
    2490,
    1756,
    '图示单位   19.37 ≈ 1 m       /       正面朝 +V       /       俯视下方为 +V',
    24,
    jade,
    'end',
  );
  line(left, 163, left, 1690, weather, 1.5);
  body();
  await sharp(Buffer.from(output + '</svg>'))
    .png()
    .toFile(join(folder, filename + '-views.png'));
}

export {
  ink,
  weather,
  paper,
  jade,
  rust,
  brass,
  bark,
  linen,
  iron,
  rawhide,
  add,
  line,
  rect,
  disk,
  shape,
  loop,
  move,
  bolt,
  label,
  arrow,
  human,
  cell,
  view,
  sheet,
};
