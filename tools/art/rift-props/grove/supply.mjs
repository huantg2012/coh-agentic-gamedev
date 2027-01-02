import {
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
} from './ink.mjs';

function jar(index = 0) {
  shape('M-4.5 1Q-6.65 4 -6.25 9 Q-6.15 13.9 -2.6 15 V17H2.6V15 Q6.15 13.9 6.25 9 Q6.65 4 4.5 1Z', linen);
  shape('M-5.99 11Q0 10.7 5.99 11L5.56 12.46Q0 12.2 -5.56 12.46Z', rust, ink, 0.05);
  for (let i = -4; i <= 4; i++)
    shape(`M${i * 1.25} 10.56Q${i * 0.96} 14.5 ${i * 0.48} 14.87`, 'none', weather, 0.037);
  shape('M-2.7 15.17Q-3.26 17.95 -2.45 18H2.45Q3.26 17.95 2.7 15.17Z', rawhide);
  for (let i = -2; i < 3; i++) line(i * 1.12, 15.1, i * 0.96, 17.9, ink, 0.08);
  for (let i = 0; i < 2; i++) rect(-2.9, 14.76 + i * 0.335, 5.8, 0.34, bark, ink, 0.065, 0.13);
  const x = index * 1.7;
  shape(`M${x} 15q2.8 -2.6 2.1 -1.3T${x} 15L${x - 3} 8`, 'none', '#493924', 0.3);
  disk(x, 15, 0.43, bark);
}
function loopStrap() {
  shape(
    'M-1.9 9.5V14.9Q-1.9 17.45 0 17.45Q1.9 17.45 1.9 14.9V9.5H1.35V14.7Q1.35 16.86 0 16.86Q-1.35 16.86 -1.35 14.7V9.5Z',
    rawhide,
  );
}
function weave(r) {
  const vessel = `M${1 - r} .2 Q${-r - 0.14} 2 ${0.4 - r} 10.5H${r - 0.4}Q${r + 0.14} 2 ${r - 1} .2Z`;
  shape(vessel, rawhide);
  for (let j = 0; j < 14; j++) {
    const H = 0.55 + j * 0.7,
      edge = r - 0.5 - 0.56 * Math.max(0, 1 - H * 0.31);
    let x = -edge;
    for (let i = 0; x < edge - 0.01; i++) {
      const w = Math.min(edge - x, i === 0 && j % 2 ? 2 : 4.2);
      const path = `M${x} ${H - 0.2}q${w * 0.54} .59 ${w} 0`;
      shape(path, 'none', ink, 0.74);
      shape(path, 'none', (i + j) % 3 ? '#a37a4d' : '#876242', 0.57);
      shape(path, 'none', '#d0ac72', 0.07);
      x += w;
    }
  }
  const n = r > 10 ? 5 : 2;
  for (let i = -n; i <= n; i++) {
    const X = (i * (r - 0.9)) / n;
    rect(X - 0.31, 0.23, 0.62, 10.29, rawhide, ink, 0.08, 0.2);
    for (const h of [1, 9.1]) bolt(X, h, 0.135);
  }
  rect(0.27 - r, 9.88, r * 2 - 0.54, 0.98, brass, ink, 0.11, 0.3);
  for (let i = -n * 2; i <= n * 2; i++) bolt((i * (r - 0.9)) / (n * 2), 10.34, 0.16);
}
function basket(back) {
  rect(-22.75, 0, 45.5, 0.7, rawhide, ink, 0.12, 0.23);
  for (const f of [-1, 1]) move(f * 21.8, 0, loopStrap);
  for (let i = -1; i <= 1; i++) move(i * 13, 0, () => jar(back ? -i : i));
  weave(24);
  for (const f of [-1, 1]) {
    move(f * 21.6, 0, () => {
      rect(-0.92, 0.3, 1.84, 10.95, rawhide, ink, 0.12, 0.28);
      rect(-1.24, 8.13, 2.48, 1.95, 'none', '#d1a665', 0.27, 0.13);
      for (const h of [1.5, 7.36, 10.65]) bolt(0, h, 0.26);
    });
  }
  if (!back) crystals(-18.8);
}
function crystals(x) {
  for (const j of [1, 2, 3]) {
    shape(`M${x + j * 0.44} 4l${j * 0.46} 3.35l${j * 0.76} 2.1l-.28 -2.25Z`, jade);
    line(x + j * 0.44, 4, x + j * 1.66, 9.45, '#b4d8be', 0.057);
  }
}
function end() {
  jar(0);
  weave(8);
  rect(-1.05, 0.12, 2.1, 16.95, rawhide, ink, 0.13, 0.37);
  rect(-1.3, 7.85, 2.6, 2, 'none', '#d6a06c', 0.26, 0.1);
  for (const h of [1, 3, 5, 10.84, 13]) bolt(0, h, 0.25);
  line(-1.27, 8.88, 0.29, 8.88, brass, 0.22);
}
function top() {
  for (const [r, c, w] of [
    [8, rawhide, 0.1],
    [7.62, brass, 0.12],
    [6.96, ink, 0.1],
  ])
    rect(-16 - r, -r, 32 + r * 2, r * 2, c, ink, w, r);
  for (let j = -1; j <= 1; j++)
    move(j * 13, 0, () => {
      for (const [r, c] of [
        [6.3, linen],
        [5.8, rust],
        [5.32, linen],
        [3.03, bark],
        [2.72, rawhide],
      ])
        disk(0, 0, r, c);
      loop(6, (x, y) => line(0.3 * x, 0.3 * y, x, y, ink, 0.08), 2.7);
      line(-1.4, -6.14, 1.4, 6.14, '#6c5134', 0.34);
      disk(j * 0.9, 2.7, 0.4, bark);
    });
  for (const f of [-1, 1]) {
    rect(f * 21.7 - 2.2, -1, 4.4, 2, rawhide);
    for (let i = -4; i <= 4; i++) bolt(4 * i, f * 7.26, 0.14);
  }
}
const k = 22;
await sheet(
  'supply',
  '02',
  '编根补给筐',
  '三罐封存，左右两人各抬一端',
  '红带标出陶罐的肩部。短提环避开罐口，筐外没有遮挡取物的长柄。',
  1290,
  () => {
    line(34, 926, 2546, 926, weather, 1.5);
    cell(80, 234, '01', '正面', '左端受潮，玻晶从编根的破口长出');
    cell(1340, 234, '02', '右侧面', '双皮带扣住根条，提起时托住筐底');
    cell(80, 996, '03', '背面', '铜包口和深色肋条从两边保护陶罐');
    cell(1340, 996, '04', '俯视图', '三罐中心相距 13，封绳朝外');
    view(675, 794, k, 48, 18, () => basket(false), '筐长 48', '高 18');
    view(1700, 794, k, 16, 18, end, '宽 16');
    view(675, 1540, k, 48, 18, () => basket(true), '筐长 48');
    view(1930, 1540, k, 48, 16, top, '48 × 16', '宽 16', true);
    human(2273, 794, 13);
    line(2050, 794, 2410, 794, ink, 1.5);
    rect(2055, 794 - 18 * 13, 110, 18 * 13, 'none', jade, 2);
    label(2235, 866, '比例示意     /     筐高 18，对照人高 34', 23, jade, 'middle');
  },
);
