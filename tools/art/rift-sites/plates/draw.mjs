// Orthographic setting-out drawings. X is to the right of the elevation,
// Y above datum. No 3D imports. The master is drawn BEFORE the sculpture.
import sharp from 'sharp';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { room } from './rooms.mjs';
import { bridge } from './bridges.mjs';
import { cradle } from './cradles.mjs';

const plot = process.argv[2];
if (!plot) throw Error('Pass an output directory for the nine drawing sheets');
await mkdir(plot, { recursive: true });
const sites = [
  ['grove', '晶化林床', '结晶根窟', '盘根桥', '编根补给筐', 57, 18, 96, 96, '#9cd8c6'],
  ['kilns', '余烬脊', '装料棚', '运炭高架', '窑砖炭槽', 64, 22, 112, 110, '#f9ac73'],
  ['soundings', '破膜盆地', '残存货舱', '断舷栈桥', '系缆补给架', 50, 16, 112, 80, '#e2a8ac'],
];
for (const [index, [id, region, ...spec]] of sites.entries()) {
  for (const [item, kind] of ['shelter', 'crossing', 'supply'].entries()) {
    const [, , , height, sill, len, crown, focus] = spec;
    const base = '#10232e',
      chalk = '#ebeee3',
      dim = '#b2ccd1',
      ink = '#1e3946',
      dark = '#0a1a22',
      cut = '#254754',
      accent = '#f0ce8b';
    let svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2250" viewBox="0 0 2000 1500"><defs>' +
      '<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#27404a" stroke-width=".75"/></pattern>' +
      '<pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" fill="none" stroke="#82b3bd" stroke-width="1"/></pattern>' +
      '</defs><rect width="100%" height="100%" fill="' +
      base +
      '"/><rect x="42" y="147" width="1916" height="1194" fill="url(#grid)"/>';
    const out = (x) => {
      svg += x;
    };
    const line = (x, y, a, b, c = chalk, w = 1.3, d = '') =>
      out(
        '<path d="M' +
          x +
          ' ' +
          y +
          'L' +
          a +
          ' ' +
          b +
          '" fill="none" stroke="' +
          c +
          '" stroke-width="' +
          w +
          '" stroke-dasharray="' +
          (d || 'none') +
          '"/>',
      );
    const label = (x, y, s, sz = 21, c = chalk, anchor = 'start', weight = 400) =>
      out(
        '<text x="' +
          x +
          '" y="' +
          y +
          '" font-family="Hiragino Sans GB, sans-serif" font-size="' +
          sz +
          '" font-weight="' +
          weight +
          '" fill="' +
          c +
          '" text-anchor="' +
          anchor +
          '">' +
          s +
          '</text>',
      );
    const header = (x, y, n, s) => {
      label(x, y, '0' + n, 22, focus, 'start', 700);
      label(x + 48, y, s, 23, dim);
    };
    const xdim = (x1, x2, y, s, off = 0) => {
      for (const x of [x1, x2]) {
        line(x, y - 8, x, y + 8 + off, dim, 0.85);
        line(x - 5, y + 5, x + 5, y - 5, accent, 1.65);
      }
      line(x1, y, x2, y, dim, 1);
      label((x1 + x2) / 2, y - 7, s, 19, accent, 'middle');
    };
    const ydim = (x, y1, y2, s, offset = 0) => {
      for (const y of [y1, y2]) {
        line(x - 7, y, x + 7 + offset, y, dim, 0.85);
        line(x - 5, y + 5, x + 5, y - 5, accent, 1.65);
      }
      line(x, y1, x, y2, dim, 1);
      out('<g transform="translate(' + (x - 8) + ' ' + (y1 + y2) / 2 + ') rotate(-90)">');
      label(0, 0, s, 19, accent, 'middle');
      out('</g>');
    };
    function view(cx, baseY, k, draw) {
      const X = (u) => cx + u * k,
        Y = (h) => baseY - h * k;
      const l = (x, h, a, b, c = chalk, w = 1.5, d = '') => line(X(x), Y(h), X(a), Y(b), c, w, d);
      const edge = (stroke, width, fill) =>
        ' stroke="' +
        stroke +
        '" stroke-width="' +
        width +
        '" stroke-linecap="round" stroke-linejoin="round" fill="' +
        fill +
        '"';
      const poly = (ps, fill = ink, c = chalk, w = 1.65) =>
        out(
          '<polygon points="' +
            ps.map(([u, h]) => X(u) + ',' + Y(h)).join(' ') +
            '"' +
            edge(c, w, fill) +
            '/>',
        );
      const rect = (x, y, w, h, fill = ink, c = chalk, sw = 1.5) =>
        poly(
          [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
          fill,
          c,
          sw,
        );
      const chain = (ps, c = chalk, w = 1.7, d = '') =>
        out(
          '<polyline points="' +
            ps.map(([u, h]) => X(u) + ',' + Y(h)).join(' ') +
            '" stroke-dasharray="' +
            (d || 'none') +
            '"' +
            edge(c, w, 'none') +
            '/>',
        );
      const circle = (x, y, r, fill = ink, c = chalk, w = 1.5) =>
        out('<circle cx="' + X(x) + '" cy="' + Y(y) + '" r="' + k * r + '"' + edge(c, w, fill) + '/>');
      const curve = (a, b, f, n = 36) =>
        Array.from({ length: n + 1 }, (_, i) => [a + (i * (b - a)) / n, f(a + (i * (b - a)) / n)]);
      function cable(ps, r = 1, c = focus) {
        chain(ps, c, k * 2 * r + 2);
        chain(ps, ink, k * 2 * r);
        chain(ps, c, 1);
      }
      const ar = (x, y, r, min, max, n = 20) =>
        Array.from({ length: n + 1 }, (_, i) => [
          x + r * Math.cos(min + ((max - min) * i) / n),
          y + r * Math.sin(min + ((max - min) * i) / n),
        ]);
      function wheel(x, h, r, n, inside = 0.22) {
        circle(x, h, r, dark, focus, 2);
        circle(x, h, r * 0.855, dark, focus);
        for (let i = 0; i < n; i++) {
          const a = ((2 * i + 1) * Math.PI) / n,
            dx = Math.cos(a) * r,
            dy = Math.sin(a) * r;
          l(x, h, x + dx * 0.85, h + dy * 0.85, focus, Math.max(2, k * r * 0.075));
          circle(x + dx * 0.929, h + dy * 0.929, r * 0.023, focus, focus, 1);
        }
        circle(x, h, r * inside, ink, focus, 2);
        circle(x, h, r * 0.1, focus, focus);
      }
      function spar(x, y, a, b, r, c = chalk) {
        const scale = r / Math.hypot(a - x, b - y),
          dx = (b - y) * scale,
          dy = (x - a) * scale;
        poly(
          [
            [x + dx, y + dy],
            [a + dx, b + dy],
            [a - dx, b - dy],
            [x - dx, y - dy],
          ],
          ink,
          c,
          1.35,
        );
        l(x, y, a, b, c, 0.85);
      }
      const ground = (r) => {
        l(-r - 2, 0, r + 2, 0, dim, 2.5);
        for (let x = -r + 2; x < r; x += 14 / k) l(x, 0, x - 6 / k, -6 / k, dim, 1);
      };
      draw({ k, X, Y, l, chain, circle, rect, curve, ar, cable, spar, wheel, poly, ground });
    }
    label(66, 72, spec[item], 44, chalk, 'start', 700);
    label(
      68,
      116,
      region + '  /  ' + ['双开口建筑', '立体通路', '低掩体'][item] + '   ·   正投影定尺图',
      23,
      focus,
    );
    label(
      1930,
      66,
      'COH    /    ' + ['GROVE', 'KILNS', 'SOUNDINGS'][index] + '    ·    ' + ('0' + (index * 3 + item + 1)),
      27,
      focus,
      'end',
      700,
    );
    label(1930, 114, '图内各视图同尺度   ·   标准件   /   地图单位   ·   1 米 ≈ 19.37 单位', 20, dim, 'end');
    line(60, 145, 1940, 145, focus, 2);
    line(60, 1342, 1940, 1342, dim, 1);
    const notes = [room, bridge, cradle][item]({
      id,
      index,
      height,
      sill,
      len,
      crown,
      focus,
      base,
      chalk,
      dim,
      ink,
      dark,
      cut,
      accent,
      view,
      header,
      xdim,
      ydim,
      line,
      label,
    });
    notes.forEach((s, i) => {
      label(68, 1395 + 46 * i, ['定位', '构造'][i], 21, focus, 'start', 700);
      label(152, 1395 + 46 * i, s, 22, dim);
    });
    out('</svg>');
    await sharp(Buffer.from(svg))
      .png()
      .toFile(path.join(plot, id + '-' + kind + '-plate.png'));
  }
}
