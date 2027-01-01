export function bridge({
  index: i,
  focus,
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
}) {
  const x = 782,
    k = 4.31,
    Y = 522,
    B = 907,
    P = 1280,
    side = 1730;
  const deck = (u) => Math.min(46, ((144 - Math.abs(u)) * 46) / 96);
  const noun = ['双管汇流', '背轴与风口', '排水管尾'][i];
  header(75, 199, 1, '正立面   /   桥下通路');
  header(75, 603, 2, '背立面   /   ' + noun);
  header(75, 978, 3, '俯视   /   桥上通路');
  header(1530, 199, 4, '端面   /   上坡');
  const cap = i === 0 ? 14 : i === 1 ? 12 : 11;
  function elevation(rear) {
    const t = rear ? -1 : 1;
    return (g) => {
      const { l, poly, curve, cable, spar, chain, circle, rect, wheel, ar, ground } = g;
      for (const side of [-1, 1]) {
        const s = side * t;
        poly(
          [
            [s * 48, 0],
            [s * 48, 46],
            [s * 144, 0],
          ],
          ink,
        );
        for (let j = 0; j < 9; j++) {
          const h = j * 4.5;
          l(48 * s, h, (144 - (h * 96) / 46) * s, h, dim, 0.87);
          if (i === 1)
            for (let u = 52 + (j % 2) * 4; u < 144 - ((h + 4.5) * 96) / 46; u += 8)
              l(s * u, h, s * u, h + 4.5, dim, 0.72);
        }
        if (i === 0) {
          if (side < 0) {
            for (const h of [7, 19]) {
              if (rear)
                cable(
                  [
                    [s * 86, 13],
                    [s * 76, 13],
                    [s * 68, h],
                    [s * 64, h],
                  ],
                  2.5,
                  accent,
                );
              circle(s * 64, h, 4.7, dark, accent);
              circle(s * 64, h, 3.25, ink, accent);
            }
            if (!rear) {
              rect(-78, 0, 7, 28, cut, accent);
              for (let a = 2; a < 28; a += 2) l(-78, a, -78 + (a % 4 ? 2 : 4), a, accent, 1.5);
              poly(
                [
                  [-57, 2],
                  [-68, 3],
                  [-51, 28],
                  [-52, 12],
                ],
                cut,
                focus,
              );
              l(-64, 4, -51, 28, focus);
            }
          } else
            for (let a = 54; a < 99; a += 13)
              cable(
                curve(a, a + 10, (u) => (deck(a) - 2) * (1 - Math.sqrt((u - a) / 10))),
                1.7,
                accent,
              );
          for (let j = 0; j < 3; j++) {
            const low = 141 - j * 9;
            cable(
              curve(51, low, (u) =>
                Math.max(
                  1.45,
                  ((41 * (low - u)) / (low - 51)) * (1 - j * 0.145) + Math.sin((u - 51) * 0.15) * 1.7 - 2.2,
                ),
              ),
              1.5,
              focus,
            );
          }
        } else if (i === 1) {
          for (const a of [54, 97]) {
            spar(a * s, 1, (a + 4) * s, deck(a + 4) - 2, 1.46);
            spar(a * s, 1, (a + 15) * s, deck(a + 15) - 2, 1.14);
            for (const u of [a + 4, a + 15]) circle(s * u, deck(u) - 2, 1.75, cut, accent);
            rect(a * s - 4, 0, 8, 3, cut, accent);
          }
          if (side < 0 && !rear) wheel(-77, 11, 14.5, 8);
          if (side < 0 && rear) {
            rect(69, 4, 16, 14, ink);
            circle(77, 11, 5, cut, focus);
            circle(77, 11, 2, dark, focus);
          }
          if (side > 0)
            for (let j = 0; j < 4; j++) {
              const u = 62 + j * 7,
                h = deck(u) - 8;
              poly(
                [
                  [u * s, h],
                  [(u + 5) * s, h - 2],
                  [(u + 7) * s, h - 10],
                  [(u + 2) * s, h - 11],
                ],
                cut,
                accent,
              );
              if (rear)
                for (let v = 3; v < 9; v += 2) l((u + 1) * s, h - v, (u + 6) * s, h - v - 1, accent, 0.9);
            }
        } else {
          if (side < 0) {
            for (const [a, h] of [
              [73, 19],
              [92, 6],
            ]) {
              if (rear) rect(s * a - 6, h - 5, 12, 10, ink);
              circle(s * a, h, 4.7, dark, accent);
              circle(s * a, h, 3.25, dark, dim);
            }
            if (!rear)
              for (const [a, h] of [
                [62, 23],
                [109, 7],
              ]) {
                rect(-a - 4, h + 3, 8, 5, cut);
                circle(-a, h, 5.2, 'none', focus, 4);
              }
          } else {
            poly(
              [
                [s * 58, 0],
                [s * 58, 36],
                [s * 119, 8],
                [s * 116, 0],
              ],
              cut,
              focus,
            );
            for (let j = 0; j < 3; j++) {
              const u = 63 + j * 17;
              cable(
                [
                  [u * s, 0],
                  [(u + 6) * s, 9],
                  [(u + 10) * s, deck(u + 10) - 2],
                ],
                1.7,
                dim,
              );
              l((u + 11) * s, deck(u + 11) - 2, (u - 5) * s, 1, focus, 1.9);
            }
            poly(
              [
                [s * 59, deck(59) - 2],
                [s * 78, deck(78) + 12],
                [s * 72, deck(72) - 5],
              ],
              cut,
              focus,
            );
          }
          for (const r of [6, 9])
            cable(
              curve(0, 41, (h) => s * (51 + r * Math.sin((h / 41) * Math.PI)), 16).map(([a, b]) => [b, a]),
              1.7,
              accent,
            );
        }
        spar(48 * s, 44, 138 * s, 1.3, 1.26);
      }
      rect(-48, 41, 96, 5, cut);
      for (let a = -47; a < 48; a += 4) circle(a, 43.5, 0.33, dim, dim);
      for (let j = 0; j <= 12; j++) {
        const u = -144 + j * 24,
          h = deck(u);
        const h1 = i === 0 ? h + cap + Math.cos((j * Math.PI) / 2) * 2 : h + cap;
        if (j === 0 || j === 12) {
          const a = j === 0 ? -142 : 142;
          spar(a, deck(a), a, h1 + 1, 0.96);
        } else {
          spar(u, h, u, h1, i === 0 ? 1.9 : i === 1 ? 0.58 : 1.38);
          circle(u, h1, i === 1 ? 1.1 : 1.65, ink, accent);
        }
        if (j === 12) break;
        const u1 = u + 24;
        if (!i)
          for (const z of [4, 8]) {
            cable(
              curve(u, u1, (a) => deck(a) + z + 4 * Math.cos(((a - u) * Math.PI) / 12) * (z === 4 ? -1 : 1)),
              1.18,
            );
          }
        if (i === 1) {
          for (const f of [6, 12]) l(u, deck(u) + f, u1, deck(u1) + f, focus, 1.9);
          if (j === 4 || j === 8) {
            rect(u - 1.6, h1, 3.2, 5, ink, accent);
            poly(
              [
                [u, h1 + 5],
                [u + 14 * t, h1 + 7],
                [u + 5 * t, h1 + 4],
              ],
              cut,
              focus,
            );
          }
        }
        if (i === 2)
          cable(
            curve(u, u1, (a) => deck(a) + cap - 3 * Math.sin(((a - u) / 24) * Math.PI)),
            0.72,
            accent,
          );
      }
      ground(144);
      l(-48, 0, -48, 41, focus, 2);
      l(48, 0, 48, 41, focus, 2);
    };
  }
  for (const v of [-144, -48, 48, 144]) line(x + k * v, Y - 255, x + k * v, P, dim, 0.6, '8 8');
  view(x, Y, k, elevation(false));
  view(x, B, k, elevation(true));
  xdim(x - 48 * k, x + 48 * k, Y - 71, '96  净跨');
  ydim(x + 24 * k, Y - 41 * k, Y, '41');
  ydim(x - 144 * k - 29, Y - 46 * k, Y, '抬高 46');
  view(x, P, k, (g) => {
    const { rect, l, circle, cable } = g;
    rect(-144, 0, 288, 64, ink);
    for (const z of [0, 54]) rect(-144, z, 288, 10, 'url(#hatch)', dim);
    for (let a = -144; a < 144; a += i === 0 ? 12 : 8) {
      l(a, 10, a, 54, dim, 0.7);
      if (!i) for (let z = 18; z <= 51; z += 8) l(a, z, a + 12, z, dim, 0.7);
    }
    for (const s of [-1, 1]) {
      l(s * 48, 0, s * 48, 64, accent, 2, '8 5');
      if (i === 1) rect(-144, 32 + 11.8 * s - 0.72, 288, 1.44, cut, accent);
      if (!i)
        for (let j = -1; j <= 1; j += 2)
          cable(
            g.curve(-144, 144, (a) => 32 + s * 27 + j * Math.cos(a / 6) * 2, 100),
            1,
          );
      for (let u = -120; u < 124; u += 24) circle(u, 32 + 27 * s, 2, cut, focus);
    }
    l(-146, 32, 146, 32, focus, 1, '16 6');
  });
  for (let n = -144; n <= 48; n += 96) xdim(x + n * k, x + (n + 96) * k, P + 38, 96);
  view(side, Y, k, ({ rect, l, ground }) => {
    rect(-32, 0, 64, 46, ink);
    for (let h = 0; h < 46; h += 4) l(-32, h, 32, h, dim, 0.96);
    for (const s of [-1, 1]) {
      rect(s * 27 - 5, 0, 10, 46 + cap, 'url(#hatch)');
      if (i === 1) rect(s * 11.8 - 1, 0, 2, 46, cut, focus);
    }
    ground(32);
  });
  xdim(side - k * 22, side + k * 22, Y + 36, '44 净通道');
  xdim(side - k * 32, side + k * 32, Y - 46 * k - 86, '64 全宽');
  header(1530, 603, 5, '桥面横剖');
  view(side, B, k, (g) => {
    g.rect(-32, 41, 64, 5, 'url(#hatch)');
    for (const v of [-27, 27]) g.rect(v - 5, 46, 10, 20, 'none', accent);
    g.l(-37, 41, 37, 41, focus, 1.3, '6 4');
    g.l(-37, 66, 37, 66, accent, 1.3, '6 4');
  });
  ydim(side - 32 * k - 24, B - 66 * k, B - 46 * k, 20);
  label(1530, 797, '两侧边带各宽 10', 22, accent);
  label(1530, 841, '栏顶低于桥面以上 20', 21, dim);
  label(1530, 885, '梁板总厚 5，桥底不悬挂', 21, dim);
  ydim(1464, P - 64 * k, P, 64);
  xdim(1580, 1580 + 40 * k, P - 50, '40');
  label(1580, P - 3, '长度基准', 19, dim);
  return [
    '总长 288，两端各 96 接坡。人从桥上顺坡通行，也可沿横向走过 96 × 41 的净洞。图中基面按平地展开。',
    [
      '两铜口与水尺在近岸左侧，背面接分流管。四条束带绕过对岸页岩，编根扶手在坡顶汇合。',
      '左轮八辐，以埋入灰床的低点定位。右侧四瓣风口，背面露轴承与风道。钢轨中心距 23.6。',
      '左岸两铁环与两铜孔错开，背面露出管尾。右岸三肋之间张膜，洞口两组钙化木肋留在梁外。',
    ][i],
  ];
}
