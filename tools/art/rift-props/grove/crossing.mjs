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

function wheel() {
  disk(0, 0, 15, ink, ink, 0.55);
  disk(0, 0, 14.5, brass);
  disk(0, 0, 12.6, '#413933', ink, 0.6);
  loop(6, (_, __, a) =>
    move(
      0,
      0,
      () => {
        rect(0, -1, 13, 2, '#ad754b', ink, 0.42);
        line(4, -0.55, 12.5, -0.55, '#68432b', 0.28);
        bolt(11.5, 0, 0.38);
      },
      a + 12,
    ),
  );
  loop(30, (x, y) => bolt(x, y, 0.31), 13.65);
  disk(0, 0, 4.4, brass, ink, 0.5);
  loop(8, (x, y) => bolt(x, y, 0.42), 3.5);
  shape('M-4 -14 L-2 0 H2 L4 -14Z', rawhide, ink, 0.48);
  rect(-5.2, -15, 10.4, 2, brass, ink, 0.45);
  for (const f of [-1, 1]) bolt(f * 3.8, -14, 0.55);
  disk(0, 0, 2.65, iron, ink, 0.46);
  bolt(0, 0, 1.6);
}
function siphon() {
  for (const k of [52, 61]) {
    const p = `M-58 39V${k - 6}q0 6 6 6h104q6 0 6 -6V39`;
    for (const [c, w] of [
      [ink, 4.9],
      ['#54716b', 4.1],
      ['#aa6c42', 3],
      ['#c39b6e', 1.1],
    ])
      shape(p, 'none', c, w);
    for (let i = -48; i <= 48; i += 16) {
      rect(i - 1, k - 2.8, 2, 5.6, brass, ink, 0.35, 0.3);
      bolt(i, k, 0.45);
    }
  }
  for (const u of [-58, 58]) {
    rect(u - 3.8, 42, 7.6, 2, brass, ink, 0.38);
    rect(u - 3, 39, 6, 3, iron, ink, 0.38);
  }
}
function braid() {
  for (let i = -48; i < 48; i += 16) {
    for (const [s, c] of [
      [1, '#bea67d'],
      [-1, '#e0cfab'],
    ]) {
      const p = `M${i} 55 q8 ${s * 10} 16 0`;
      shape(p, 'none', ink, 3.5);
      shape(p, 'none', c, 2.9);
      shape(p, 'none', '#75634f', 0.52);
      shape(`M${i} 55q9 ${s * 7.8} 16 0`, 'none', '#725144', 0.33);
    }
  }
  for (let i = -48; i <= 48; i += 16) {
    rect(i - 0.95, 46, 1.9, 14, iron, ink, 0.4);
    rect(i - 2, 46, 4, 2, brass, ink, 0.36);
    rect(i - 1.4, 53.5, 2.8, 3, brass, ink, 0.3);
    bolt(i, 55, 0.65);
    bolt(i, 59.7, 1.37);
  }
}
function bank() {
  for (let i = 0; i < 8; i++) {
    const a = 53 + i * 3.25,
      b = 63 + i * 2;
    const p = `M${a} 1C${a + 5} 14 ${b + 14} 18 ${b} ${40 - i * 0.68}`;
    shape(p, 'none', ink, 5);
    shape(p, 'none', i % 2 ? '#c4ae89' : '#a89479', 4.25);
    shape(p, 'none', '#655041', 0.7);
    line(a, 3, a + 6, 10, '#e2d4ae', 0.45);
  }
  for (const [u, v, h] of [
    [77, 16, 24],
    [82, 24, 18],
    [86, 12, 21],
    [90, 17, 15],
  ]) {
    shape(`M${u} 0l${v * 0.4} ${h * 0.74}L${u + v} ${h}l-2 -6L${u + 5} 0Z`, jade, ink, 0.53);
    line(u + 1.5, 0, u + v, h, '#88b699', 0.65);
  }
  for (let i = 0; i < 11; i++) rect(70 + i * 3, 0, 4, 1.5 + Math.sin(i) * 1, iron, ink, 0.55, 0.55);
}
function face(back) {
  if (!back) siphon();
  for (const f of [-1, 1])
    move(
      0,
      0,
      () => {
        shape('M48 0H144L48 46Z', '#605c4e', ink, 0.65);
        for (let j = 0; j < 7; j++) {
          let u = 48;
          for (let i = 0; u < 144 - (j + 1) * 12.5; i++) {
            const r = Math.min(144 - (j + 1) * 12.5 - u, 7 + ((i + j * 4.5) % 8));
            if (r > 1)
              rect(
                u,
                j * 6,
                r,
                5.9,
                ['#948971', '#817760', '#a89c80', '#585e56'][(i + 3 * j) % 4],
                ink,
                0.34,
                0.4,
              );
            u += r;
          }
        }
        for (let u = 48; u < 144; u += 8)
          move(u, ((144 - u) * 46) / 96, () => rect(0, -1, 8.82, 3.4, '#a69571', ink, 0.46, 0.45), -25.6);
      },
      0,
      f,
      1,
    );
  rect(-48, 41, 96, 3, iron, ink, 0.45);
  for (let i = -48; i < 48; i += 8) {
    rect(i, 44, 8, 2, '#9e957e', ink, 0.37, 0.3);
    bolt(i + 4, 42.5, 0.47);
  }
  if (back) {
    braid();
    siphon();
    for (const f of [-1, 1]) {
      const u = f * 58;
      shape(`M${u} 40V12`, 'none', ink, 5);
      shape(`M${u} 40V12`, 'none', '#975f3c', 4);
      for (const h of [21, 35]) rect(u - 3, h, 6, 1.8, brass);
      disk(u, 10, 6, brass, ink, 0.48);
      disk(u, 10, 4, ink);
      loop(10, (x, y) => bolt(u + x, 10 + y, 0.38), 5);
      for (let i = 0; i < 5; i++) line(u - 3.8, 8 + i, u + 3.8, 8 + i, weather, 0.45);
    }
  } else {
    braid();
    move(-78, 15, wheel);
    rect(-61.5, 2, 7, 36, linen, ink, 0.45);
    rect(-56.7, 2, 2.2, 36, rust);
    for (let i = 0; i < 18; i++) line(-61, 3 + i * 2, -59.8 + (i % 3 ? 0 : 2.45), 3 + i * 2, ink, 0.59);
    bank();
  }
}
function plan() {
  rect(-144, -32, 288, 64, '#aca187', ink, 0.55);
  for (let i = -144; i < 144; i += 12) {
    for (let j = -24; j < 24; j += 12)
      rect(i, j, 12, 12, (i + j) % 24 ? '#a79e89' : '#989786', ink, 0.41, 0.55);
    rect(i, -32, 12, 5.2, '#877861', ink, 0.44, 0.38);
    rect(i, 26.8, 12, 5.2, '#877861', ink, 0.44, 0.38);
  }
  rect(-60, -30, 120, 4, brass, ink, 0.46);
  for (let i = -48; i <= 48; i += 16) {
    rect(i - 1, -31, 2, 6, brass, ink, 0.42);
    disk(i, 28, 1.7, brass, ink, 0.35);
    if (i < 48) shape(`M${i} 28q8 4 16 0q-8 -4 -16 0`, linen, ink, 0.42);
  }
  for (const f of [-1, 1]) {
    line(f * 48, -32, f * 48, 32, ink, 0.5, '1.5 2');
    line(f * 128, -3, f * 66, -3, ink, 0.44);
    shape(`M${f * 66} -3l${f * 5} -2v4Z`, ink);
    line(-144, f * 22, 144, f * 22, jade, 0.55, '2 1.4');
  }
  rect(-93, 27, 30, 3, brass, ink, 0.4);
  rect(-82, 29, 8, 3, iron, ink, 0.42);
  rect(-61, 30, 7, 2, linen, ink, 0.3);
  for (let u = 60; u < 84; u += 3) shape(`M${u} 32l10 -7`, 'none', u % 2 ? '#503b33' : paper, 1.7);
  line(0, -22, 0, 22, jade, 0.9);
}
async function draw() {
  const x = 946,
    k = 5.55;
  await sheet(
    'crossing',
    '01',
    '盘根桥',
    '坡道承重，桥下保留贯通的旧水道',
    '桥面标高 46，底梁标高 41。两岸砌体直抵水道边界，根须和水管只沿桥侧生长。',
    1854,
    () => {
      for (const y of [671, 1173]) line(34, y, 2546, y, weather, 1.5);
      cell(80, 222, '01', '迎水面', '左岸飞轮与搪瓷水尺，右岸根楔');
      view(x, 594, k, 288, 64, () => face(false), '桥长 288');
      human(x, 594, k);
      arrow(x + 27 * k, 594 - 20.5 * k, 41 * k, '净高 41', true);
      cell(80, 726, '03', '背水面', '双管分流，铜箍固定在管节处');
      view(x, 1096, k, 288, 64, () => face(true));
      arrow(x, 1141, k * 96, '净跨 96');
      cell(80, 1235, '04', '顶视图', '绿线之间保留 44 宽的路面');
      view(x, 1607, k, 288, 64, plan, '96       /       96       /       96', '宽 64', true);
      cell(1895, 222, '02', '右侧面', '沿坡向上看');
      view(
        2204,
        594,
        k,
        64,
        64,
        () => {
          for (let i = 0; i < 10; i++) {
            rect(-32, i * 4.6, 64, 4.6, i % 2 ? '#a39980' : '#958873', ink, 0.36);
            for (let j = i % 2 ? 1 : 2; j < 6; j++)
              line(
                -34 + j * 10 + (i % 2 ? 6 : 1),
                i * 4.6,
                -34 + j * 10 + (i % 2 ? 6 : 1),
                i * 4.6 + 4.6,
                ink,
                0.25,
              );
          }
          for (const f of [-1, 1]) rect(f * 28 - 2.5, 0, 5, 48, iron, ink, 0.45);
          rect(-29, 46, 2, 14, iron, ink, 0.35);
          bolt(-28, 60, 1.45);
          rect(26, 46, 4, 15, iron, ink, 0.35);
          for (const y of [52, 61]) disk(28, y, 2.8, brass, ink, 0.42);
        },
        '全宽 64',
      );
      arrow(1950, 594 - k * 23, k * 46, '桥面 46', true);
      cell(1895, 726, 'A', '轮毂', '局部放大   /   外径 30');
      move(2200, 948, wheel, 0, 11, -11);
      cell(1895, 1235, 'B', '通行', '桥下能同时看见两边出口');
      for (const [j, t, c] of [
        [0, '下层水道', ink],
        [1, '上层石路', jade],
      ]) {
        const y = 1307 + j * 156;
        label(1900, y, t, 26, c, 'start', 600);
        label(1900, y + 53, j ? '两端各有 96 长的坡道。' : '96 宽，41 高，地面贯通。', 26);
        label(1900, y + 96, j ? '中间 44 宽的走带不设立柱。' : '水尺和轮轴均嵌在实心左岸。', 26);
      }
      label(1900, 1640, '图中人为高 34 的参照，红线标出视高。', 22, weather);
    },
  );
}

await draw();
