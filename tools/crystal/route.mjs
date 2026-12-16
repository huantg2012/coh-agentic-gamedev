// Run with tsx --tsconfig tools/contam-preview/tsconfig.json tools/crystal/route.mjs <directory>
// Workshop plates for the same production seed as journey-smoke.mjs. All
// positions and obstacles come from the deployed layout, never the renderer.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { GAME_CONSTANTS } from '../../src/config/constants.ts';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { createR100ProductionMap } from '../../src/generation/world-study/r100-production-map.ts';
import { nativeBodyCollision } from '../../src/generation/world-study/native-body-collision.ts';
import { forestMargin } from '../../src/generation/world-study/crystal-space.ts';
import { crystalFloors } from '../../src/systems/rift-host-manifest.ts';
import { TileGrid } from '../../src/systems/tile-grid.ts';

const output = process.argv[2];
assert(output, 'Supply an output directory');
const kilns = process.argv.includes('--kilns');
const basin = process.argv.includes('--basin');
const seed = kilns ? 92 : 156;
const grade = process.argv[3] ?? 'low';
assert(['low', 'medium', 'severe'].includes(grade));
const { layout, native } = createR100ProductionMap(createR100ProductionRecipe(basin ? 'ruptured-film' : kilns ? 'cinder-ridge' : 'crystal-fibre', seed, grade));
const space = native.crystalSpace;
const { cols, rows, tileSize: t } = space;
const width = t * cols,
  height = t * rows;
const collision = nativeBodyCollision(native, layout);
const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
const spawn = layout.spawnPoint,
  exit = layout.extractionPoint.position;
const index = ({ x, y }) => Math.floor(y / t) * cols + Math.floor(x / t);
const point = (i) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const supported = Uint8Array.from(space.margin, (_, i) => +collision.supports(point(i), half, half));
const margin = 32;
const safe = (a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  if (collision.displacementFraction(a, half, half, dx, dy) !== 1) return false;
  const n = Math.ceil(distance(a, b) / t);
  for (let i = 0; i <= n; i++)
    if (forestMargin(space, a.x + (dx * i) / n, a.y + (dy * i) / n) < margin) return false;
  return true;
};

// Record parents on the physical grid. Each accepted edge sweeps the full
// collider. Simplification is allowed only after sweeping the longer segment.
function trace() {
  const start = index(spawn),
    goal = index(exit);
  const queue = [start],
    parent = new Int32Array(cols * rows).fill(-1);
  parent[start] = start;
  for (let k = 0; k < queue.length && parent[goal] < 0; k++) {
    const i = queue[k];
    const p = point(i);
    for (const offset of [1, -1, cols, -cols]) {
      const next = i + offset;
      if (!supported[next] || parent[next] !== -1 || space.margin[next] < margin) continue;
      const q = point(next);
      if (distance(p, q) > t || !safe(p, q)) continue;
      parent[next] = i;
      queue.push(next);
    }
  }
  assert(parent[goal] >= 0, 'Extraction is unreachable');
  const raw = [];
  for (let i = goal; i !== start; i = parent[i]) raw.push(point(i));
  raw.push(spawn);
  raw.reverse();
  raw[raw.length - 1] = exit;
  const route = [spawn];
  for (let i = 0; i < raw.length - 1;) {
    let j = raw.length - 1;
    while (j > i && !safe(raw[i], raw[j])) j--;
    assert(j > i);
    route.push(raw[j]);
    i = j;
  }
  return route;
}
const route = trace();
const length = route.reduce((sum, p, i) => sum + (i ? distance(route[i - 1], p) : 0), 0);
console.log('PASS', route.length - 1, 'sweeps', Math.round(length), 'world pixels', route);

// Encode runs of grid cells instead of emitting a rectangle per pixel.
function mask(test, fill, opacity = 1) {
  let d = '';
  for (let row = 0; row < rows; row++) {
    for (let x = 0; x < cols;) {
      const start = x;
      while (x < cols && test(row * cols + x)) x++;
      if (x === start) {
        x++;
        continue;
      }
      d += 'M' + start * t + ' ' + row * t + 'h' + (x - start) * t + 'v' + t + 'H' + start * t + 'Z';
    }
  }
  return '<path fill="' + fill + '" opacity="' + opacity + '" d="' + d + '"/>';
}
const gold = basin ? '#dea8ad' : kilns ? '#dfa886' : '#f3c586',
  cyan = '#a0ead9',
  ivory = '#dee8df',
  blue = '#90acbd',
  ink = '#091326',
  coral = '#ee947b';
const text = (x, y, str, size, color = ivory, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${str}</text>`;
const line = (x, y, X, Y, color = blue, opacity = 0.45, w = 1) =>
  `<path d="M${x} ${y}L${X} ${Y}" fill="none" stroke="${color}" opacity="${opacity}" stroke-width="${w}"/>`;
const ring = (p, r, color, fill = ink, w = 3) =>
  `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="${color}" stroke-width="${w}"/>`;
const glyph = (p, d, color, fill = ink) =>
  `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="3.5" transform="translate(${p.x},${p.y})"/>`;
const marks = {
  spawn: (p) => ring(p, 21, gold) + ring(p, 8, gold, gold),
  exit: (p) => glyph(p, 'M0 -27L23 0L0 27L-23 0Z', gold) + glyph(p, 'M0 -10L8 0L0 10L-8 0Z', gold, gold),
  fuel: (p) => ring(p, 10, gold) + ring(p, 2, gold, gold),
  find: (p) => glyph(p, 'M-10 -10H10V10H-10Z', cyan) + ring(p, 2, cyan, cyan),
  beast: (p) => glyph(p, 'M0 -16L15 11H-15Z', coral, '#582d39'),
  hollow: (p) => ring(p, 14, '#607ba0', '#050a16'),
  host: (p) => ring(p, 15, coral, 'url(#hatch)', 2),
  bend: (p) => ring(p, 8, cyan, ink, 4),
};
const terrain = [
  mask((i) => space.margin[i] >= 0, '#1b2940'),
  mask((i) => supported[i], '#283e54'),
  mask((i) => supported[i] && space.margin[i] >= 32, '#2d4a59'),
  mask((i) => supported[i] && space.margin[i] >= 86, '#365c64'),
  mask((i) => supported[i] && space.margin[i] >= 145, '#39636a'),
  mask((i) => !supported[i] && space.margin[i] > 0, 'url(#stone)'),
].join('');
const grid = new TileGrid(native.hostTileMap);
const unit = GAME_CONSTANTS.TILE_SIZE;
let regions = '';
for (const pin of layout.contaminationPins.paintFloors) {
  for (const { col, row } of crystalFloors(pin.floorCol, pin.floorRow, grid)) {
    regions += `<rect x="${col * unit}" y="${row * unit}" width="${unit}" height="${unit}" fill="url(#hatch)"/>`;
  }
}
for (const a of layout.contaminationPins.corridorAabbs) {
  regions += `<rect x="${a.minCol * unit}" y="${a.minRow * unit}" width="${(a.maxCol - a.minCol + 1) * unit}" height="${(a.maxRow - a.minRow + 1) * unit}" fill="url(#hatch)" stroke="${coral}" stroke-dasharray="9 5" stroke-width="2"/>`;
}
let overlay = '';
for (const n of layout.kindlingNodes) overlay += marks.fuel(n.position);
for (const n of layout.contaminantNodes) overlay += marks.find(n.position);
for (const e of layout.enemySpawns)
  overlay += marks.beast({ x: (e.spawn.col + 0.5) * t, y: (e.spawn.row + 0.5) * t });
let path = '';
const coords = route.map((p) => p.x + ',' + p.y).join(' ');
path += `<polyline points="${coords}" fill="none" stroke="${ink}" stroke-width="22" stroke-linejoin="round"/><polyline points="${coords}" fill="none" stroke="${cyan}" stroke-width="8" stroke-linejoin="round"/>`;
for (const [i, p] of route.entries()) {
  if (!i) continue;
  const from = route[i - 1],
    dir = (Math.atan2(p.y - from.y, p.x - from.x) * 180) / Math.PI;
  if (i < route.length - 1) path += marks.bend(p);
  for (let j = 100; j < distance(p, from) - 36; j += 128) {
    path += `<path d="M-10 -11L4 0L-10 11" transform="translate(${from.x} ${from.y}) rotate(${dir}) translate(${j} 0)" fill="none" stroke="${cyan}" stroke-linecap="round" stroke-width="6"/>`;
  }
}
await mkdir(output, { recursive: true });
for (const tracing of [false, true]) {
  const w = width + 565,
    h = height + 337;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="PingFang SC,Microsoft YaHei,sans-serif"><defs>
    <pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#7c484a"/><path d="M0 14L14 0" stroke="${coral}" stroke-width="2"/></pattern>
    <pattern id="stone" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="#121e34"/><circle cx="4" cy="4" r="1.3" fill="#4e6477"/></pattern>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M0 64V0H64" fill="none" stroke="#aeccd5" opacity=".22"/></pattern>
  </defs><rect width="${w}" height="${h}" fill="${ink}"/>`;
  svg += text(66, 66, basin ? '破 膜 盆 地　 ／　 悬 潮 船 墓' : kilns ? '余 烬 脊　 ／　 倒 灰 窑 场' : '晶 化 林 床　 ／　 失 声 的 潮 林', 25, gold);
  svg += text(64, 146, tracing ? '04　出生至撤离 · 碰撞寻路校验' : basin ? '02　贝床分区与物件投放' : kilns ? '02　窑场分区与物件投放' : '02　林床分区与物件投放', 53);
  svg += text(w - 68, 76, native.gradeDefinition.label + '　　 种子  ' + seed, 31, gold, 'end');
  svg += text(w - 68, 137, width + ' × ' + height + '　世界像素', 25, blue, 'end');
  svg +=
    '<g transform="translate(64 200)"><rect width="' +
    width +
    '" height="' +
    height +
    '" fill="#101c30"/>' +
    terrain;
  svg += `<rect width="${width}" height="${height}" fill="url(#grid)" stroke="#485c77"/>`;
  for (const hollow of space.hollows) {
    const d = hollow.edges.map(([x, y, X, Y]) => 'M' + x + ' ' + y + 'L' + X + ' ' + Y).join('');
    svg += `<path d="${d}" stroke="#7893b1" stroke-width="3" fill="none"/>`;
    svg += ring({ x: hollow.x, y: hollow.z }, 14, '#637f9e', '#050b1b', 2);
  }
  svg += tracing ? path : regions + overlay;
  svg += marks.spawn(spawn) + marks.exit(exit) + '</g>';
  const x = width + 145;
  svg += text(x - 20, 236, tracing ? '碰撞记录' : '生成结果', 33, gold);
  svg += line(x - 20, 264, w - 66, 264);
  const legend = tracing
    ? [
        ['spawn', '出生点'],
        ['exit', '撤离点'],
        ['bend', '转折点'],
        ['hollow', '空间空洞'],
      ]
    : [
        ['spawn', '出生点'],
        ['exit', '撤离点'],
        ['fuel', '薪柴堆', layout.kindlingNodes.length],
        ['find', '污染物堆', layout.contaminantNodes.length],
        ['beast', '敌人出生点', layout.enemySpawns.length],
        ['host', '占漆与占空部署区'],
        ['hollow', '空间空洞', space.hollows.length],
      ];
  for (const [i, [k, label, count]] of legend.entries()) {
    const y = 338 + i * 91;
    svg += marks[k]({ x, y }) + text(x + 55, y + 10, label, 28);
    if (count) svg += text(w - 72, y + 10, String(count), 29, gold, 'end');
  }
  if (tracing) {
    svg += line(x - 20, 681, w - 66, 681);
    const body = half * 2;
    const values = [
      ['碰撞体', body + ' × ' + body],
      ['网格间距', t + ' px'],
      ['路径长度', Math.round(length) + ' px'],
      ['通过检测', route.length - 1 + ' 段'],
    ];
    for (const [i, [name, v]] of values.entries())
      svg += text(x - 20, 758 + i * 73, name, 27, blue) + text(w - 72, 758 + i * 73, v, 28, gold, 'end');
  }
  svg += line(x - 20, 998, w - 66, 998);
  const notes = tracing
    ? ['青线沿可通行地面绕开阻挡。', '每段都按角色实际宽度扫过，', '沿途采样避开林缘高压区。']
    : ['青灰色地面可供角色站立。', '接近林缘时颜色逐渐变深，', '斜纹标出环境生物部署区。'];
  for (const [i, n] of notes.entries()) svg += text(x - 20, 1066 + i * 58, basin || kilns ? n.replace('林缘','外缘') : n, 25, blue);
  svg += line(64, h - 92, w - 68, h - 92);
  svg += text(
    64,
    h - 37,
    tracing
      ? '本图验证静态地形的连通性。路线由程序计算，不代表真人实走，也未评估途中遭遇的风险。'
      : '标记采用本次出发的初始位置。敌人会移动，污染体的接触范围会随时间变化。',
    24,
    blue,
  );
  svg +=
    line(w - 345, h - 47, w - 217, h - 47, gold, 1, 4) +
    line(w - 345, h - 55, w - 345, h - 39, gold, 1, 3) +
    line(w - 217, h - 55, w - 217, h - 39, gold, 1, 3);
  svg += text(w - 68, h - 37, '128 px', 26, gold, 'end') + '</svg>';
  await sharp(Buffer.from(svg))
    .png()
    .toFile(output + '/' + (tracing ? 'route' : 'plan') + '.png');
}
