import {
  at,
  bank,
  box,
  cut,
  gradient,
  ink,
  keeper,
  oval,
  paper,
  path,
  pick,
  poly,
  r,
  reeds,
  repeat,
  water,
  wire,
} from './press.mjs';

const pine = '#225459',
  jade = '#77b5a3',
  night = '#102b31';
function forest(y, h, color) {
  return (
    repeat(106, () => {
      const x = r(-100, 1920),
        height = h * r(0.14, 1);
      return at(
        x,
        y,
        height / 220,
        path(
          'M-76 0L-32 -65 -51 -53 -24 -100 -39 -94 -11 -141 -18 -140 -6 -171 4 -220 15 -139 10 -147 25 -111 14 -113 48 -60 35 -69 73 0Z',
          color,
        ),
        r(-10, 10),
      );
    }) + box(-110, y - 14, 2160, 240, color)
  );
}

function span(count) {
  return (
    repeat(count, (i) =>
      at(
        i * 326,
        0,
        1,
        path('M-8 -26H334V41H315Q166 -32 11 42H-8Z', night) +
          path('M0 -7H326V349H287V193C287 -8 40 7 40 193V349H0Z', pine) +
          path('M0 0H326V163H298C283 -19 42 -26 31 183L29 345H0Z', night) +
          repeat(25, (j) =>
            at(
              164,
              172,
              1,
              path('M-8 -135L-11 -163H9L8 -135Z', pick([night, '#184249', '#275257'])),
              (j - 12) * 7.2,
            ),
          ) +
          box(-14, -17, 38, 379, night) +
          box(11, 4, 9, 335, pine) +
          repeat(4, (j) => box(-20, 52 + 76 * j, 51, 10, ink) + box(-18, 52 + 76 * j, 46, 2, '#4b7872')) +
          box(-20, -33, 350, 9, ink) +
          wire('M0 -34V-57H326V-32', night, 4) +
          repeat(17, (j) => box(19 * j, -57, 3, 27, night)) +
          wire('M0 -23Q73 51 136 -21Q236 28 326 -28 M28 -60L304 -23', ink, 2) +
          repeat(28, () => {
            const u = r(0, 326);
            return cut(u, -21, r(-8, 2), r(9, 65), r(1, 5), night);
          }) +
          repeat(6, () => {
            const u = r(0, 320);
            return wire(`M${u} -24q-12 24 -6 ${r(34, 91)}`, night, 1.5);
          }),
      ),
    ) +
    box(count * 326 - 18, -33, 48, 324, night) +
    box(count * 326 - 22, -32, 60, 10, ink) +
    wire(`M${count * 326 + 61} 87q-29 8 -39 -108l12 115`, ink, 3)
  );
}

// Spines trace the same twists as the grain in the trunk.
function thorn(knots, base, light) {
  const pts = [];
  for (let i = 1; i < knots.length; i++) {
    const a = knots[Math.max(0, i - 2)],
      b = knots[i - 1],
      c = knots[i],
      d = knots[Math.min(i + 1, knots.length - 1)];
    for (let j = 0; j < 24; j++) {
      const t = j / 24;
      pts.push(
        b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] -
                a[k] +
                t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (-a[k] + 3 * v - 3 * c[k] + d[k]))),
        ),
      );
    }
  }
  const edge = (i, s) => {
    const [x, y, w] = pts[i],
      [u, v] = pts[Math.max(0, i - 1)],
      [a, b] = pts[Math.min(pts.length - 1, i + 1)];
    const n = (s * w) / Math.hypot(a - u, b - v);
    return [x + (b - v) * n, y - (a - u) * n];
  };
  const trunk = poly([...pts.map((p, i) => edge(i, -1)), ...pts.map((p, i) => edge(i, 1)).reverse()], base);
  const bark = repeat(54, () => {
    const i = Math.floor(r(0, pts.length - 9)),
      len = Math.floor(r(8, pts.length - i)),
      off = r(-1, 0.99),
      w = r(0.007, 0.088);
    const side = (sign) =>
      Array.from({ length: len }, (_, j) =>
        edge(
          i + j,
          off + Math.sin((Math.PI * j) / len) * sign * w + Math.sin(j * 0.08) * 0.06 + r(-0.016, 0.016),
        ),
      );
    return poly([...side(-1), ...side(1).reverse()], pick([light, light, base, ink]), r(0.26, 0.84));
  });
  return (
    trunk +
    bark +
    repeat(knots.length * 2, () => {
      const s = pick([-1, 1]),
        i = Math.floor(r(0, pts.length - 9)),
        a = edge(i, s * 0.8),
        b = edge(i + 6, s * 0.94),
        end = edge(i + 6, r(1.38, 3.65) * s);
      return (
        poly([a, end, b, edge(i + 8, s * 0.7)], base) + poly([a, end, edge(i + 2, s * 0.84)], light, 0.56)
      );
    })
  );
}
function crystal(x, y, s, angle) {
  return at(
    x,
    y,
    s,
    path('M-37 7L-22 -195 -6 -247 28 -203 41 -5Z', ink) +
      path('M-25 -9L-20 -195 -4 -230 -6 -188 -14 -19Z', jade) +
      path('M-6 -188L-4 -230 25 -202Z', '#478d83') +
      path('M-4 -184L25 -201 32 -53 4 -28Z', '#154349') +
      cut(-4, -227, -6, 175, 3, paper) +
      repeat(8, () => cut(r(2, 22), r(-165, -66), 3, r(12, 84), r(0.7, 3), jade, r(0.08, 0.5))),
    angle,
  );
}
export async function draw() {
  const sky =
    gradient('sky', '#204650', '#719d9a', '#e0debf') +
    box(0, 0, 1920, 709, 'url(#sky)') +
    oval(723, 393, 242, 242, paper) +
    repeat(450, () => {
      const x = r(0, 1920),
        y = r(0, 526);
      return cut(x, y, r(32, 570), r(-77, -9), r(1, 24), pick([paper, '#aac7ae', '#406f71']), r(0.06, 0.34));
    }) +
    forest(605, 298, '#628988') +
    forest(643, 242, '#426e70');
  const bridge = at(-247, 262, 1.16, span(3), 6) + at(1196, 392, 0.86, span(4), 6);
  const channel =
    bank(
      [
        [0, 519],
        [637, 604],
        [831, 636],
        [1331, 608],
        [1920, 457],
      ],
      '#356769',
      18,
      370,
    ) +
    gradient('river', '#699c95', '#28565b', '#0b262d') +
    water(632, 'url(#river)', [pine, night, jade], 893) +
    repeat(120, () => cut(r(230, 790), r(636, 720), r(1, 136), 0.5, r(1, 7), pine, 0.72)) +
    repeat(315, () => {
      const off = r() ** 1.5;
      const x = pick([478, 852, 1178]) + off * r(-61, 45);
      return cut(x - 39, 634 + off * 124, r(24, 104), r(-1, 2), r(1, 7), night, (1 - off) * 0.86);
    }) +
    repeat(104, () => cut(r(749, 1209), r(574, 648), r(30, 158), r(-5, 1), r(1, 9), jade, r(0.12, 0.46)));
  const boughs =
    thorn(
      [
        [1930, 902, 186],
        [1598, 682, 110],
        [1692, 402, 103],
        [1533, 219, 72],
        [1686, -98, 52],
      ],
      night,
      pine,
    ) +
    thorn(
      [
        [1510, 266, 66],
        [1237, 318, 34],
        [1076, 239, 11],
        [935, 244, 0],
      ],
      night,
      pine,
    ) +
    repeat(39, () => {
      const x = r(1109, 1427);
      return wire(`M${x} ${306 - ((x - 1315) / 28) ** 2} q-10 38 -2 ${r(60, 265)}`, night, r(0.6, 3.6));
    }) +
    thorn(
      [
        [1378, 851, 115],
        [1487, 664, 64],
        [1428, 488, 66],
        [1631, 307, 80],
        [1764, 163, 90],
        [1630, -65, 58],
      ],
      ink,
      '#285052',
    ) +
    thorn(
      [
        [1546, 401, 47],
        [1393, 224, 35],
        [1299, 51, 23],
        [1097, 103, 16],
        [857, 22, 0],
      ],
      ink,
      pine,
    ) +
    thorn(
      [
        [1435, 460, 33],
        [1281, 447, 16],
        [1200, 382, 0],
      ],
      ink,
      pine,
    ) +
    thorn(
      [
        [-45, 788, 140],
        [193, 571, 83],
        [83, 343, 75],
        [244, 137, 55],
        [202, -116, 83],
      ],
      ink,
      pine,
    ) +
    thorn(
      [
        [90, 414, 51],
        [259, 296, 27],
        [309, 161, 20],
        [525, 77, 18],
        [604, -18, 0],
      ],
      ink,
      pine,
    );
  const fore =
    bank(
      [
        [-20, 610],
        [243, 671],
        [543, 876],
        [771, 863],
        [928, 800],
        [1029, 787],
        [1230, 784],
        [1413, 688],
        [1645, 529],
        [1980, 408],
      ],
      night,
      12,
      412,
    ) +
    repeat(37, () => {
      const x = pick([r(0, 450), r(1370, 1980)]);
      return crystal(x, x < 580 ? 690 + x * 0.4 : 755 - (x - 1390) * 0.27, r(0.15, 1.03), r(-42, 41));
    }) +
    crystal(337, 789, 1.17, 15) +
    crystal(1557, 724, 1.14, -26) +
    bank(
      [
        [-30, 675],
        [293, 763],
        [524, 919],
        [769, 906],
        [985, 799],
        [1060, 793],
        [1185, 794],
        [1415, 743],
        [1690, 690],
        [1960, 579],
      ],
      ink,
      9,
      232,
    ) +
    repeat(38, () => {
      const x = pick([r(15, 593), r(1260, 1950)]);
      return reeds(x, x < 598 ? 723 + x * 0.36 : 792 - (x - 1260) * 0.24, r(30, 96), ink, 14);
    }) +
    reeds(1002, 803, 42, ink, 12) +
    reeds(1204, 799, 66, ink, 13);
  const margins =
    path(
      'M-333 -10H-23L84 98L15 210L86 422L31 534L99 838L16 1220H-333Z M2240 0H1762L1857 212L1835 301L1896 558L1811 788L1891 1210H2240Z',
    ) +
    thorn(
      [
        [-186, 946, 137],
        [24, 652, 114],
        [-93, 311, 121],
        [17, -81, 84],
      ],
      ink,
      night,
    ) +
    thorn(
      [
        [2216, 718, 130],
        [1973, 515, 119],
        [2024, 183, 85],
        [1868, -141, 107],
      ],
      ink,
      night,
    );
  const glints = repeat(111, () => {
    const x = r(934, 1111),
      y = r(642, 770);
    return cut(x, y, r(1, 17), r(-2, 0), r(0.7, 2), pick([paper, '#e6b27d']), r(0.29, 0.92));
  });
  return (
    sky +
    bridge +
    channel +
    glints +
    boughs +
    fore +
    margins +
    (await keeper(1112, 794, 0.53, '举灯观察', 1.76, 222)) +
    repeat(980, () => cut(r(-180, 2080), r(0, 947), -21, 59, r(0.6, 1.9), paper, r(0.07, 0.33)))
  );
}
