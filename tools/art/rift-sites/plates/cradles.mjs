export function cradle({
  index: i,
  sill: H,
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
  const X = 710,
    right = 1648,
    k = 21,
    Y = 689,
    B = 1286;
  header(78, 194, 1, '正立面   /   近身侧');
  header(1437, 194, 2, '左端');
  header(78, 789, 3, '背立面   /   受力侧');
  header(1437, 789, 4, '右端');
  for (const y of [Y, B]) for (const a of [0, H]) line(96, y - k * a, 1915, y - k * a, '#466472', 1, '8 8');
  for (const u of [-24, -12, 0, 12, 24]) line(X + u * k, Y - k * H, X + u * k, B, dim, 0.7, '6 8');
  function front(back) {
    const s = back ? -1 : 1;
    return (g) => {
      const { poly, circle, ar, cable, l, ground, chain, spar, rect, curve } = g;
      if (!i) {
        const pt = (u, h) => [u * s, h];
        poly(
          [pt(-23, 0), pt(-23, 9), pt(-19, 14), pt(-14, 15), pt(18, 11), pt(23, 14), pt(19, 3), pt(0, 0)],
          ink,
        );
        for (let j = 0; j < 15; j++) {
          const h = 2 + j * 0.65;
          chain(
            curve(-16, 18, (t) => h + 2 * (t / 18) ** 2).map((a) => pt(...a)),
            dim,
            1.1,
          );
        }
        for (let a = 0; a < 4; a++) {
          const x = 12 + a * 2;
          poly([pt(x - 6, 5), pt(x - 5, 10), pt(19 + a * 1.5, 17.8 - a), pt(x + 2, 10)], cut, focus);
          l((x - 5) * s, 7, (19 + a * 1.5) * s, 17.8 - a, focus, 1);
        }
        for (let j = -1; j <= 1; j += 2) {
          for (let h = 0; h < 2; h++) {
            const ps = curve(
              -23,
              22,
              (t) => 5.7 + h * 5.5 + j * 2.4 * Math.sin((t - 1) / 2.2) + 0.008 * t * t * 0.5,
              90,
            );
            cable(
              ps.map((a) => pt(...a)),
              0.66,
            );
          }
        }
        for (let j = 0; j < 4; j++) {
          const a = -14 + 7 * j;
          cable([pt(a - 3, 14.6), pt(a, 10.2), pt(a + 1.2, 9), pt(a + 2, 6.5)], 0.46);
          for (let b = 0; b < 3; b++)
            l(
              s * (a - 0.65 + b * 0.15),
              10 + b * 0.25,
              s * (a + 0.85 + b * 0.15),
              10.7 + b * 0.25,
              accent,
              1.7,
            );
        }
        poly([pt(-24, 0), pt(-24, 11), pt(-22, 14), pt(-19, 15), pt(-17, 12), pt(-17, 0)], cut, accent);
        for (let x = -23; x < -17; x += 1.1) spar(x * s, 5, (x + 0.3) * s, 11.2, 0.3, accent);
        if (!back) {
          circle(-15.6, 13.7, 2.7, dark, accent, 2.7);
          circle(-15.6, 13.7, 2.42, ink, dim);
          for (let j = 0; j < 11; j++) {
            const t = -0.68 + j * 0.43;
            l(
              -15.6 + 2.1 * Math.cos(t),
              13.7 + 2.1 * Math.sin(t),
              -15.6 + 1.82 * Math.cos(t),
              13.7 + 1.82 * Math.sin(t),
              accent,
              1,
            );
          }
          spar(-15.6, 13.7, -17.1, 14.3, 0.066, accent);
        } else {
          cable(
            [
              [18, 5],
              [15, 5],
              [14, 6],
              [12, 6],
            ],
            0.98,
            accent,
          );
          rect(16, 3, 1.16, 4, cut, accent);
        }
      } else if (i === 1) {
        rect(-21, 3, 42, 12, cut);
        for (let j = 0; j < 6; j++) {
          l(-21, 3 + j * 2, 21, 3 + j * 2, dim, 0.9);
          for (let n = -21 + (j % 2) * 2; n <= 18; n += 4) l(n, 3 + 2 * j, n, 5 + 2 * j, dim, 0.9);
        }
        for (let j = 0; j < 4; j++) {
          const x = -20 + j * 10;
          if (!back) {
            chain(ar(x + 5, 10, 4.5, 0, Math.PI), focus, 5.3);
            rect(x - 0.45, 3.5, 0.95, 11, ink, focus);
          } else spar(x + 1, 4, x + 9, 14, 0.52, focus);
          for (let h of [3.2, 14.7]) for (let a = 1; a < 10; a += 2) circle(x + a, h, 0.18, focus, focus);
        }
        for (let v of [-1, 1]) {
          poly(
            [
              [23 * v, 0],
              [18 * v, 0],
              [19.2 * v, 5],
              [19.4 * v, 14.8],
              [22.2 * v, 15],
              [21.2 * v, 5],
            ],
            ink,
          );
        }
        for (let h of [3, 14]) rect(-22, h, 44, 1.5, ink, focus);
        for (let j = 0; j < 10; j++) {
          const x = 3 + j * 1.5,
            y = 17 + 4.7 * Math.sin(j * 0.72) ** 2;
          poly(
            [
              [s * (x - 2), 15.5],
              [s * (x - 1.46), y - 2],
              [s * (x + 2.3), y],
              [s * (x + 0.5), 15.5],
            ],
            j % 2 ? dark : cut,
            j % 2 ? focus : dim,
          );
        }
        rect(-s * 22 - 1, 3, 2, 9, ink, accent);
        if (!back) spar(1, 8, 9.6, 14, 0.41, accent);
      } else {
        rect(-22, 0, 44, 5, ink);
        for (let x = -21; x <= 21; x += 3) l(x, 0, x, 5, dim, 1);
        for (let x = -22; x < 20; x += 14.67) {
          if (!back) {
            chain(ar(x + 7.335, -4.48, 8.6, 0.55, Math.PI - 0.55), focus, 4.2);
            rect(x + 0.15, 3, 14.5, 2, cut, focus);
          } else {
            spar(x, 1, x + 7, 4.4, 0.44);
            spar(x + 7, 4.4, x + 14.65, 1, 0.44);
          }
        }
        for (let j = 0; j < 3; j++) {
          const x = (-13 + 13 * j) * s,
            h = 13 - j * 1.5;
          rect(x - 1.65, 5, 3.3, h - 5, cut);
          rect(x - 1.8, h - 2.3, 3.6, 1, ink, accent);
        }
        const start = -20 * s;
        circle(start, 7.4, 3.3, cut, accent, 3);
        circle(start, 7.4, 1.76, dark, accent);
        for (const x of [-9, 8])
          for (let z = 0; z < 3; z++)
            cable(
              curve(-5.4, 5.4, (t) => 5.8 + 1.18 * z + 0.28 * Math.cos(t * 0.59) + 0.064 * t).map(
                ([t, h]) => [(x + t) * s, h],
              ),
              0.57,
              dim,
            );
        spar(18 * s, 0, 22 * s, 15.75, 0.85);
        poly(
          [
            [0, 11],
            [10 * s, 11.6],
            [22 * s, 15.8],
            [16 * s, 8],
            [7 * s, 10],
          ],
          ink,
          focus,
        );
        for (let a = 0; a < 6; a++) l(22 * s, 15.8, a * 2.65 * s, 11 - a * 0.48, focus, 0.9);
        for (let j = 0; j < 8; j++) {
          const x = (19.25 + Math.cos(j * 4) * 1.48) * s,
            h = 1 + j * 1.06;
          chain(ar(x, h, 2.59, 0.33, 2.9), accent, 3.1);
          for (let n = 0; n < 6; n++)
            l(
              x,
              h - 0.5,
              x + Math.cos(n * 0.46 + 0.4) * 2.55,
              h + Math.sin(n * 0.46 + 0.4) * 2.55,
              dim,
              0.81,
            );
        }
      }
      ground(24);
    };
  }
  function end(left) {
    return ({ circle, chain, l, spar, cable, ar, rect, wheel, ground, poly }) => {
      if (!i && left) {
        chain(ar(0, 6.6, 7.55, 0, Math.PI), accent, 4);
        rect(-7.55, 0, 15.1, 6.6, cut);
        for (const s of [-1, 1]) l(7.55 * s, 0, 7.55 * s, 6.6, accent, 3);
        for (let j = 0; j < 9; j++) {
          const ang = 0.18 + j * 0.35;
          spar(
            4.55 * Math.cos(ang),
            4 + 4.55 * Math.sin(ang),
            6.96 * Math.cos(ang),
            6 + 6.96 * Math.sin(ang),
            0.34,
            focus,
          );
        }
        chain(ar(0, 0, 4.4, 0, Math.PI), dim, 4);
        cable(ar(0, 6.6, 7.63, 0, Math.PI), 0.36, focus);
      } else if (!i) {
        for (let x = -2; x <= 2; x++)
          poly(
            [
              [x * 1.75, 1],
              [x * 2.5 - 2, 11],
              [x * 3, 18 - 2 * Math.abs(x)],
              [x * 2.5 + 2, 11],
            ],
            ink,
            focus,
          );
        for (const v of [-1, 1])
          cable(
            [
              [-7 * v, 12],
              [-3 * v, 7],
              [3 * v, 4],
              [5 * v, 0.6],
            ],
            0.7,
          );
      } else if (i === 1) {
        rect(-7, 3, 14, 12.5, cut);
        for (const v of [-1, 1]) {
          spar(6.5 * v, 0, 5.6 * v, 15, 1);
          rect(6.5 * v - 1.4, 0, 2.8, 1, ink);
        }
        for (let h = 3; h <= 15; h += 2) l(-5, h, 5, h, dim, 1);
        if (left) {
          rect(-5, 8.8, 10, 5.2, ink, focus);
          rect(-6, 13.8, 12, 1.23, cut, accent);
          wheel(-0.6, 4.52, 4.36, 6);
          spar(1.6, 7.8, 4.6, 10.4, 0.46, accent);
          circle(4.6, 10.4, 0.83, ink, accent);
        } else
          for (let x = -5; x < 5; x += 2)
            poly(
              [
                [x, 15],
                [x - 1, 18],
                [x + 2, 22 - Math.abs(x * 0.37)],
                [x + 1, 15],
              ],
              ink,
              focus,
            );
      } else {
        rect(-7.92, 0, 15.84, 5, ink);
        rect(-4, 5, 3.2, 8, cut);
        for (let n = 0; n < 3; n++)
          cable(
            [
              [-5, 5.8 + n * 1.18],
              [3, 5.8 + n * 1.18],
            ],
            0.55,
          );
        spar(1.5, 0, 1.5, left ? 9 : 15.5, 1.3);
        if (left) {
          circle(1, 7, 3, cut, accent, 2.2);
          circle(1, 7, 1.5, dark, accent);
        } else
          for (let p = 0; p < 6; p++) {
            const x = p % 2 ? 3 : -3;
            chain(ar(x, 1 + p * 1.6, 3.6, 0.24, 2.95), accent, 2.3);
          }
      }
      ground(8);
    };
  }
  view(X, Y, k, front(false));
  view(X, B, k, front(true));
  view(right, Y, k, end(true));
  view(right, B, k, end(false));
  for (const v of [Y, B]) {
    xdim(X - 24 * k, X + 24 * k, v + 39, 48);
    xdim(right - 8 * k, right + 8 * k, v + 39, 16);
    ydim(X - 24 * k - 55, v - H * k, v, '限高 ' + H);
  }
  return [
    '长边正对玩家。边界按 48 × 16 取值，贴地高度不得超过 ' +
      H +
      '。所有突出物计入总尺寸，俯身观察时可看清端面。',
    [
      '左侧栅口连表，背部有弯管。断晶向右斜挑，中段由对编的根束扣住平行滤丝。',
      '棘轮只装在左端翻板下，前面四拱，背面四根斜撑。出灰不遮住视点。',
      '三柱逐级降低。左右各有一盘缆，背板加斜撑。右侧外翻的蛎壳扣住膜角。',
    ][i],
  ];
}
