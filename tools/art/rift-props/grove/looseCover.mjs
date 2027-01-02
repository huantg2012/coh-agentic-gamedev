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

function roots(reverse) {
  for (let j = 0; j < 6; j++) {
    const dx = j * 0.5;
    const d = `M${-4.5 + dx * 3} .32 C${-3.3 + dx * 3} 2 ${-4 + dx} 1.7 ${-3 + dx} 4 Q${-2.3 + dx} 5 ${-2 + dx} 6 Q${1 + dx} 7 ${3.5 + dx} ${7.6 + dx * 1.1}`;
    shape(d, 'none', ink, 1.06);
    shape(d, 'none', j % 3 ? '#cfb994' : '#938372', 0.91);
    shape(d, 'none', '#806b50', 0.12);
  }
  if (!reverse)
    for (let j = 0; j < 3; j++) {
      shape(
        `M${1.5 + j * 0.4} 6.25Q5 ${7 + j * 0.84} ${8 - j * 0.25} ${7.9 + j * 1.67}L6.5 ${6.64 + j * 1.29}Z`,
        jade,
      );
      line(2.1, 6.21, 7.81 - j * 0.25, 7.73 + j * 1.67, '#b6dbbb', 0.095);
    }
}
function gauge() {
  rect(-11.86, 4.2, 1.56, 10.8, linen);
  rect(-10.92, 4.25, 0.55, 10.74, rust, ink, 0.04);
  for (let i = 0; i < 18; i++)
    line(-11.8, 4.52 + i * 0.58, i % 3 ? -11.5 : -11.03, 4.52 + i * 0.58, ink, 0.11);
}
function yoke() {
  shape(
    'M-10.8 15.5V18.9L-10.17 19.5H10.17L10.8 18.9V15.5H8.4Q8.2 17.42 6.58 17.42H-6.58Q-8.2 17.42 -8.4 15.5Z',
    iron,
    ink,
    0.14,
  );
  for (const f of [-1, 1]) {
    rect(f * 8.82 - 1.86, 19.5, 3.72, 0.41, rawhide);
    disk(f * 8.82, 21.38, 1.62, brass);
    disk(f * 8.82, 21.38, 0.88, paper);
    bolt(f * 9.54, 17.26, 0.5);
  }
  rect(-1, 12, 2, 8.3, rawhide);
  for (let i = 0; i < 5; i++) line(-1.04, 12.94 + i * 0.91, 1.04, 13.42 + i * 0.91, brass, 0.34);
  for (const h of [12, 17.3]) rect(-2.07, h, 4.14, h === 12 ? 0.76 : 2.38, brass, ink, 0.12, 0.14);
  rect(-1.39, 19.68, 2.78, 0.75, rawhide);
}
function face(reverse) {
  for (const f of [-1, 1]) {
    rect(f * 10.14 - 1.86, 0, 3.72, 15.5, '#848270', ink, 0.14, 0.38);
    rect(f * 10.1 - 1.9, 0, 3.8, 4.8, iron, ink, 0.14, 0.37);
    rect(f * 9.12 - 0.89, 0.3, 1.78, 15.4, iron, ink, 0.13, 0.24);
    rect(f * 9.12 - 0.36, 0.44, 0.72, 15.17, '#46736a');
    for (let y = 2; y < 15; y += 5) bolt(f * 9.12, y, 0.35);
  }
  if (!reverse) gauge();
  yoke();
  rect(-8.17, 0, 16.34, 12, ink);
  rect(-8.17, 1.24, 16.34, 4.59, bark);
  shape('M-8.17 7L-5 7.33L-4 7.22L-2 7.74L-1 7.31L3 8.1L5.8 8.9L8.17 9.1V12H-8.17Z', bark);
  for (let i = 0; i < 6; i++) {
    shape(`M-8 ${1.65 + i * 0.66}q4 .39 9 .11t7 -.17`, 'none', '#644932', 0.07);
    shape(`M-8 ${7.72 + i * 0.69}q4 .24 9 ${1.21 - i * 0.21}t7 .49`, 'none', '#654534', 0.07);
  }
  for (const v of [7.25, -7.25]) for (const h of [3.65, 10.2]) bolt(v, h, 0.33);
  roots(reverse);
}
function side() {
  rect(-4.54, 0.41, 6.02, 11.6, bark);
  rect(-4.45, 0.52, 2.25, 15.48, iron);
  rect(-4.79, 15.45, 3.27, 4.05, brass, ink, 0.13, 0.22);
  rect(-4.04, 19.55, 1.76, 3.45, iron, ink, 0.12, 0.52);
  rect(-5.02, 17.28, 3.74, 2.36, brass);
  rect(-4.52, 19.68, 2.74, 0.75, rawhide);
  rect(-7.5, 0, 19.5, 4.6, '#797969', ink, 0.14, 0.34);
  for (let j = 0; j < 4; j++) rect(-6 + j * 4, 4.62, 3.98, 10.98 - 2.25 * j, '#8f8672', ink, 0.12, 0.21);
  rect(-5.36, 4.6, 3.89, 10.99, iron, ink, 0.14, 0.16);
  for (let h = 5.5; h < 15; h += 3.9) bolt(-3.35, h, 0.37);
  for (let j = 0; j < 4; j++) line(12 - j * 4, 0, 11.1 - j * 4, 4.4, weather, 0.045);
  for (let i = 0; i < 4; i++)
    shape(`M-11.8 ${0.16 + i * 0.57} Q-8 ${i * 0.7} -5.2 6.63`, 'none', '#baa079', 0.55);
}
function top() {
  for (const f of [-1, 1]) {
    rect(f * 10.1 - 1.9, -12, 3.8, 19.5, '#807d70', ink, 0.11, 0.28);
    for (let j = 0; j < 4; j++) rect(f * 10.1 - 1.86, -9 + j * 4, 3.72, 3.93, iron, ink, 0.1, 0.16);
  }
  rect(-8.1, -1.48, 16.2, 6.01, bark);
  for (let j = 0; j < 6; j++) {
    const p = `M${j * 1.82 - 6} -10.5Q${j * 0.82 - 3.8} -3 ${j - 3.5} 1T${j * 2 - 4.6} 11.76`;
    shape(p, 'none', ink, 1.31);
    shape(p, 'none', j % 2 ? '#beac8b' : '#e2d0ac', 1.09);
    shape(p, 'none', '#8f7857', 0.13);
  }
  for (let j = 0; j < 3; j++) shape(`M2 ${7 + j * 0.82}L7.4 ${5 + j * 0.64}l-3 2Z`, jade);
  rect(-10.8, 1.5, 21.6, 3.15, iron, ink, 0.12, 0.27);
  for (const f of [-1, 1]) {
    rect(f * 8.82 - 1.62, 2.41, 3.24, 1.35, brass, ink, 0.12, 0.31);
    for (const d of [-1, 1]) bolt(f * 8.82 + d, 4.2, 0.24);
  }
  rect(-2.07, 1.18, 4.14, 3.78, brass);
  rect(-1.38, 1.74, 2.76, 2.67, rawhide);
}
const k = 22;
await sheet(
  'looseCover',
  '03',
  '夹根闸箱',
  '铜螺杆压住木闸，鲸根从板缝撑开缺口',
  '横梁两端保留起吊环。老根从背面穿入，在下游分叉。站立时视线可以越过横梁。',
  1290,
  () => {
    line(34, 926, 2546, 926, weather, 1.5);
    cell(80, 234, '01', '正面', '左柱嵌入搪瓷水尺，右侧破口吐出晶刃');
    cell(1340, 234, '02', '右侧面', '石槽向后逐级降低，前端露出木闸');
    cell(80, 996, '03', '背面', '鲸根从旧渠拱进两道闸板之间');
    cell(1340, 996, '04', '俯视图', '吊环轴线朝水流方向，抬梁横跨石槽');
    view(665, 810, k, 24, 23, () => face(false), '座宽 24', '高 23');
    view(1758, 810, k, 24, 23, side, '全深 24');
    view(665, 1575, k, 24, 23, () => move(0, 0, () => face(true), 0, -1, 1), '座宽 24');
    view(1930, 1575, k, 24, 24, top, '24 × 24', '深 24', true);
    human(2325, 810, 13);
    line(2080, 810, 2470, 810, ink, 1.5);
    rect(2095, 810 - 23 * 13, 129, 23 * 13, 'none', jade, 2);
    label(2288, 867, '比例示意    /    顶高 23，对照人高 34', 22, jade, 'middle');
  },
);
