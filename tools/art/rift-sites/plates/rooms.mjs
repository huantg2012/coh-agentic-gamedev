// Detail elevations in U,H. In the right-end view V points left.
// The pitched exterior is set above a continuous datum on top of the walls.
export function room({
  index: i,
  len,
  height: H,
  sill: S,
  crown,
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
  const R = len / 2,
    A = R + 8,
    B = R - 24,
    cx = 548,
    right = 1512,
    k = 4.45,
    base = 709,
    back = 1284;
  const peak = (u) =>
    i === 0
      ? H + 18 + 21 * Math.pow((u + A) / (2 * A), 5) - 5 * (Math.max(-u, 0) / A) ** 2
      : i === 1
        ? H + 24
        : H + 17;
  header(72, 193, 1, '正立面   /   观测窗');
  header(1052, 193, 2, '右端   /   穿行口');
  header(72, 793, 3, '背立面   /   封墙');
  header(1052, 793, 4, '平剖   /   视线高度');
  for (const y of [base, back])
    for (const level of [0, H, S]) line(129, y - k * level, 1896, y - k * level, '#446473', 1, '8 8');
  for (const u of [-A, -R, -B, B, R, A]) line(cx + u * k, base - k * H, cx + u * k, back, dim, 0.65, '6 9');
  const course = (g, r, h, z, step, end = 0) => {
    const { l, rect } = g;
    rect(-r, z, 2 * r, h - z, cut);
    for (let v = z, j = 0; v < h - 0.01; v += step, j++) {
      l(-r, v, r, v, dim, 0.94);
      if (i === 1)
        for (let x = -r + (j % 2) * 5 + end; x <= r; x += 10) l(x, v, x, Math.min(h, v + step), dim, 0.72);
    }
  };
  function neck(g, a) {
    const { poly, rect, l, circle } = g;
    poly(
      [
        [-a, H + 3],
        [-17, H + 26],
        [-15, H + 31],
        [-20, H + 45],
        [20, H + 45],
        [15, H + 31],
        [17, H + 26],
        [a, H + 3],
      ],
      ink,
      focus,
    );
    for (let j = 0; j < 9; j++) {
      const u = -a + (2 * a * j) / 8;
      l(u, H + 3, (u * 17) / a, H + 26, dim, 1.5);
      l((u * 15) / a, H + 31, (u * 20) / a, H + 45, dim, 1.3);
    }
    for (const [h, r] of [
      [5, a - 3],
      [11, a * 0.74],
      [19, a * 0.48],
      [27, 17],
      [32, 15],
      [36, 17],
      [40, 18],
    ])
      l(-r, H + h, r, H + h, focus, 1);
    for (const [h, r] of [
      [28, 17],
      [43, 21],
    ]) {
      rect(-r, H + h, r * 2, 3, cut, focus);
      for (let x = -r + 2; x < r; x += 4) circle(x, H + h + 1.5, 0.36, focus, focus);
    }
  }
  function face(rear) {
    return (g) => {
      const { l, chain, curve, poly, rect, circle, spar, cable, ar, wheel, ground } = g;
      const t = rear ? -1 : 1;
      if (rear) {
        course(g, R, H, 0, i === 1 ? 5 : 8);
        if (!i) for (let x = -R; x < R; x += 12) rect(x, 0, 2, H, ink);
        if (i === 1) {
          rect(-15, 30, 30, 15, dark, focus, 2);
          for (let z = 32; z < 45; z += 2.5) l(-14, z, 14, z + 1, dim, 2);
        }
        if (i === 2)
          chain(
            curve(-R, R, (x) => 30 + 1.2 * Math.sin(x * 0.5) + 0.4 * Math.cos(x * 2), 140),
            accent,
            3.8,
          );
      } else {
        course(g, B, S, 0, i === 1 ? 4 : 6);
        rect(-B, S, 2 * B, H - S, dark);
        for (const x of [-R, B]) rect(x, 0, 24, H, cut);
        rect(-B, S - 2, 2 * B, 2, cut);
        l(-B, 31.375, B, 31.375, accent, 1.5, '5 4');
      }
      if (i === 0) {
        poly([...curve(-A, A, (u) => peak(u * t)), [A, H + 1], [-A, H + 1]], ink, focus, 2.4);
        for (let f = 0.14; f < 1; f += 0.16)
          chain(
            curve(-A, A, (u) => H + f * (peak(u * t) - H)),
            dim,
            1,
          );
        for (let x = -A + 4; x < A; x += 7) l(x, H + 1, x + 2, peak(x * t) - 1, dim, 0.74);
        const roots = [
          [-R + 2, 0],
          [-R + 6, 17],
          [-R + 2, H * 0.64],
          [-R + 7, H + 2],
          [-R + 18, H + 14],
          [-7, H + 18],
          [17, H + 18],
          [35, H + 23],
          [A - 1, H + 38],
        ];
        for (const sh of [0, 2.9])
          cable(
            roots.map(([x, h]) => [(x + sh * (x < 0 ? 1 : -1)) * t, h - sh * 0.22]),
            sh ? 1.16 : 1.7,
            focus,
          );
        if (!rear) {
          rect(-B - 10, 3, 7, H - 5, ink, accent);
          for (let j = 0; j < 16; j++) l(-B - 10, 6 + 3 * j, -B - 10 + (j % 2 ? 2 : 4), 6 + 3 * j, accent, 2);
          for (let j = 0; j < 3; j++)
            poly(
              [
                [B + 1 + j * 3, 0],
                [B + 3, 13 + j * 10],
                [R - j * 3, 34 + j * 9],
                [B + 8 + j, 13],
              ],
              dark,
              focus,
              2,
            );
          cable(
            [
              [-R + 2, 0],
              [-R + 2, 8],
              [-R + 5, 12],
              [-R + 9, 12],
            ],
            2,
            accent,
          );
          circle(-R + 9, 12, 3.4, ink, accent);
          cable(
            [
              [-B, S - 1],
              [-9, S - 3],
              [0, S - 1],
              [B, S - 2],
            ],
            1,
          );
        } else
          cable(
            [
              [R - 5, 0],
              [R - 5, 13],
              [R - 9, 16],
              [R - 15, 16],
            ],
            2,
            accent,
          );
      }
      if (i === 1) {
        for (const side of [-1, 1]) {
          const x = (B + 12) * side;
          poly(
            [
              [x - 12, 0],
              [x - 9, H],
              [x + 9, H],
              [x + 12, 0],
            ],
            cut,
          );
          for (let h = 4; h < H; h += 4) l(x - 11 + h * 0.04, h, x + 11 - h * 0.04, h, dim, 1);
          for (const h of [6, 21, 54]) {
            rect(x - 11, h, 22, 3, ink, focus);
            for (const a of [-8, 0, 8]) circle(x + a, h + 1.5, 0.45, dim);
          }
        }
        if (!rear) {
          wheel(R - 12, 34, 10, 8);
          wheel(R - 7, 16, 5, 6);
          spar(R - 16, 26, R - 5, 11, 0.8);
        }
        neck(g, A);
        spar((R - 7) * t, H, (R - 4) * t, 104, 0.65, accent);
        poly(
          [
            [(R - 4) * t, 102],
            [(A - 1) * t, 109],
            [(A - 5) * t, 101],
            [(R - 4) * t, 96],
          ],
          cut,
          accent,
        );
      }
      if (i === 2) {
        rect(-A, H, 2 * A, 17, ink);
        for (let n = 1; n < 4; n++) l(-A, H + n * 4, A, H + n * 4, dim, 1);
        for (const x of [-R + 2, -17, 17, R - 2]) {
          const u = x * t;
          const b = rear ? 0 : Math.abs(x) > B ? 0 : H;
          spar(u, b, u, H + 17, 1.8);
          if (b === 0) for (let z = 10; z < 46; z += 9) circle(u, z, 0.6, dim);
        }
        const crest = [
          [-A, 55],
          [-40, 62],
          [-21, 67],
          [-7, 76],
          [9, 70],
          [22, 69],
          [41, 72],
          [A - 3, 80],
          [A, 54],
        ];
        poly(
          crest.map(([x, y]) => [x * t, y]),
          cut,
          focus,
          2,
        );
        for (const u of [-7, A - 3]) l(u * t, u < 0 ? 76 : 80, u * t, 56, focus, 1.6);
        if (!rear) {
          circle(-R + 12, 31, 7.5, cut, accent, 2.3);
          circle(-R + 12, 31, 5.7, ink, focus);
          for (let j = 0; j < 6; j++) chain(ar(R - 14 + (j % 2) * 4, 3 + j * 5, 5, 0.25, 3), accent, 2.4);
        }
      }
      rect(-A, H, 2 * A, 3.5, ink, focus);
      for (let j = 0; j < 12; j++) rect(-A + 3 + (j * (2 * A - 8)) / 11, H, 2, 3, cut, dim);
      ground(A);
      xdim(cx - A * k, cx + A * k, g.Y(0) + 34, 2 * A);
    };
  }
  view(cx, base, k, face(false));
  view(cx, back, k, face(true));
  view(right, base, k, (g) => {
    const { l, spar, rect, poly, chain, curve, ground } = g;
    for (const s of [-48, 32]) rect(s, 0, 16, H, 'url(#hatch)');
    if (i === 0) {
      poly(
        [
          [-48, H],
          [-13, H + 16],
          [15, H + 39],
          [25, H + 10],
          [48, H],
        ],
        ink,
        focus,
        2,
      );
      spar(-37, H + 3, 15, H + 39, 1.2);
      spar(15, H + 39, 36, H + 2, 1.2);
      spar(15, H + 1, 15, H + 38, 1.5);
    } else if (i === 1) neck(g, 48);
    else {
      poly(
        [...curve(-48, 48, (v) => H + 4 + 13 * Math.sqrt(Math.max(0, 1 - (v / 48) ** 2))), [48, H], [-48, H]],
        cut,
      );
      poly(
        [
          [-42, H + 6],
          [-32, 76],
          [2, 70],
          [24, 80],
          [42, H + 6],
        ],
        ink,
        focus,
        2,
      );
      chain(
        curve(-48, 48, (x) => H + 2 + 14 * Math.sqrt(Math.max(0, 1 - (x / 48) ** 2))),
        dim,
        4,
      );
    }
    rect(-48, H, 96, 3, ink, focus);
    ground(48);
    l(-32, 31.375, 32, 31.375, accent, 1.4, '5 4');
    xdim(g.X(-32), g.X(32), base + 34, '64 净宽');
    ydim(g.X(48) + 36, base - H * k, base, '净高 ' + H);
  });
  view(right, back - 10, k, (g) => {
    const { rect, l } = g;
    rect(-R, 80, len, 16, 'url(#hatch)');
    for (const x of [-R, B]) rect(x, 0, 24, 16, 'url(#hatch)');
    rect(-B, 0, 2 * B, 16, 'none', dim);
    for (const h of [0, 96]) l(-A, h, A, h, dim, 1, '8 4');
    for (const x of [-A, A]) l(x, 0, x, 96, dim, 1, '8 4');
    for (const x of [-B, B]) l(x, 0, x, 96, dim, 0.75, '6 8');
    for (const h of [38, 58]) {
      l(-A - 4, h, A + 4, h, focus, 1.8, '11 3');
      l(A, h + 2, A + 4, h, focus, 2);
      l(A, h - 2, A + 4, h, focus, 2);
    }
    xdim(g.X(-B), g.X(B), back + 30, '窗宽 ' + 2 * B);
    xdim(g.X(-R), g.X(R), g.Y(96) - 20, '墙长 ' + len);
    ydim(g.X(A) + 38, g.Y(96), g.Y(0), 96);
    label(right, g.Y(48) + 7, '平地通道', 21, focus, 'middle');
  });
  ydim(144, base - crown * k, base, '最高 ' + crown);
  ydim(cx + A * k + 54, base - k * S, base, S);
  ydim(144, back - H * k, back, '檐下 ' + H);
  return [
    '前立面从室外面向低窗。两端贯通，视点线高 31.375。图示开间为标准件，布置时可改变窗宽和通道进深。',
    [
      '水尺和弯管锁在左柱。右端屋脊偏后升起，主根从左向右收为刃形，背面有出水管。',
      '前右柱收卷，后墙开百叶。叠板与收腰窑口在过梁以上，顶圈外径 42。',
      '左舷窗、右扇蛎。弧肋下有实梁，前后钙化带齐平。膜顶两处锚点分高低。',
    ][i],
  ];
}
