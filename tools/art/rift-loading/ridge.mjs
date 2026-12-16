import {
  at,
  bank,
  box,
  cut,
  gradient,
  halo,
  ink,
  keeper,
  oval,
  paper,
  path,
  pick,
  r,
  reeds,
  repeat,
  wire,
} from './press.mjs';

const rust = '#913f2d',
  char = '#281e21',
  fire = '#e56636',
  clay = '#bd714d',
  ash = '#b49778';
function kiln(x, y, s, brick, shadow, detail) {
  const body = 'M-164 0Q-190 -156 -115 -267Q-69 -365 -73 -515H73Q66 -380 112 -271Q185 -133 164 0Z';
  const hoops = [
    [80, -480],
    [75, -418],
    [80, -358],
    [116, -267],
    [145, -198],
    [167, -128],
  ];
  return at(
    x,
    y,
    s,
    path(body, brick) +
      path('M-48 -512H73Q67 -380 114 -267Q183 -106 164 0H-80C-48 -222 3 -231 -48 -512', shadow) +
      path('M-171 0L-140 -179 -108 -280 -126 -154 -146 -20Z', shadow) +
      (detail
        ? repeat(51, (j) => {
            const [w, v] = [73 + 93 / (1 + Math.exp(-(j - 26) * 0.21)), j * 9.8 - 507];
            return repeat(6, () => {
              const x = r(-w + 5, w - 23);
              return box(x, v - x * x * 0.0007, r(5, 21), r(0.9, 8), pick([clay, rust, ink]), r(0.07, 0.49));
            });
          })
        : '') +
      repeat(hoops.length, (i) => {
        const [w, v] = hoops[i];
        return at(
          0,
          v,
          1,
          path(`M-${w} -8Q0 8 ${w} -8v10Q0 18 -${w} 1Z`, shadow) +
            wire(`M-${w} -9Q0 3 ${w} -9`, brick, 3) +
            box(-w - 1, -7, 2 * w + 2, 5, detail ? ink : shadow) +
            repeat(8, (j) => box(((j - 4) * w) / 4, -11, 5, 17, shadow)),
        );
      }) +
      oval(0, -514, 88, 14, shadow) +
      box(-88, -514, 176, 23, shadow) +
      repeat(19, (i) => box((i - 9) * 9, -525, r(4, 10), 23, i < 7 ? brick : shadow)) +
      wire('M-74 -464H-108V-484H-112V-455H-66M-58 -442V-523', shadow, 5) +
      path('M-93 16V-52A93 94 0 0 1 93 -52V19', shadow) +
      (detail
        ? repeat(21, (i) =>
            at(
              0,
              -42,
              1,
              path('M-6 -83L-9 -120H8L6 -83Z', pick([rust, char, '#55312b', brick])),
              (i - 10) * 9,
            ),
          ) +
          path('M-81 0V-44A81 82 0 1 1 81 -44V0Z', ink) +
          halo(-9, -24, 118, '#c83417', 0.8) +
          repeat(68, () =>
            cut(r(-81, 70), r(-35, -18), r(3, 10), -1, r(2, 7), pick([fire, '#ffcc86', rust])),
          ) +
          repeat(48, () => cut(r(-67, 59), r(-39, -15), r(-5, 5), r(-45, -8), r(0.6, 3), fire)) +
          wire('M60 -510V-355L106 -244L128 -177L151 -10 M45 -500V-358L99 -204L132 0', ink, 6)
        : ''),
  );
}
function tower(x, y, s, c) {
  return at(
    x,
    y,
    s,
    repeat(7, (i) => {
      const w = 18 + i * 6,
        v = 65 * i;
      return wire(`M-${w} ${v}l${2 * w + 6} 65h-${2 * w + 12}l${2 * w + 6} -65`, c, 6);
    }) +
      path('M-62 463L-22 -14H-10L-49 463M62 463L22 -14H10L49 463', c) +
      box(-54, -17, 108, 21, c) +
      oval(14, -27, 17, 17, c) +
      wire('M-50 0V-32H-37V0M43 -1V-39H30V-10', c, 4),
  );
}
function bucket(x, y, s, angle) {
  return at(
    x,
    y,
    s,
    wire('M-38 66L-5 1H8L41 66 M-9 -8L9 -8V1H-9Z', ink, 5) +
      box(-8, 3, 16, 22) +
      path('M-50 59H49L33 144L13 153H-23L-39 141Z') +
      path('M-44 72L-23 81L-16 142L-29 139Z M-15 82L28 79L-4 85Z', rust) +
      box(-54, 56, 108, 12) +
      wire('M-53 58H51M31 78L19 131', clay, 2),
    angle,
  );
}
function chimney(x, y, h, c) {
  return at(
    x,
    y,
    h / 360,
    path('M-24 0L-11 -342H-15V-360H15V-342H11L22 0Z', c) +
      repeat(7, (i) => box(-17, -332 + i * 31, 33, 5, c)),
  );
}
export async function draw() {
  const sky =
    gradient('ash', '#1e333d', '#777875', '#dba373', '#fcddb0', '#e58755') +
    box(0, 0, 1920, 821, 'url(#ash)') +
    repeat(810, () => {
      const x = r(-220, 1920),
        y = r(0, 550);
      return cut(
        x,
        y,
        r(60, 480),
        -x * 0.06 + r(-28, 36),
        r(1, 26),
        pick([paper, clay, ash, ink]),
        r(0.04, 0.24),
      );
    }) +
    repeat(140, () => {
      const v = r(0, 160),
        x = r(1260, 1580);
      return path(
        `M${x} 184 Q1200 ${v + 30} ${x - 357} ${v - 16} T${x - 1057} ${v - 245}Q796 ${v - 60} 1070 ${v - 14}T${x} 184`,
        pick([ash, rust, char]),
        r(0.04, 0.13),
      );
    });
  const distant =
    repeat(19, () => chimney(r(10, 1920), 690, r(118, 338), '#b28065')) +
    kiln(116, 648, 0.69, '#c68d61', '#a66a51') +
    kiln(1161, 612, 0.41, '#b87251', '#9b5540') +
    repeat(16, (i) =>
      at(i * 134 + 49, 518, 1, path('M0 184V0H136V184H119V86A52 55 0 0 0 15 86V184Z', '#ab6747')),
    ) +
    bank(
      [
        [0, 546],
        [325, 590],
        [931, 642],
        [1352, 575],
        [1960, 613],
      ],
      '#cb7751',
      25,
      125,
    ) +
    chimney(1656, 671, 506, '#513234') +
    chimney(1240, 620, 407, '#763c33') +
    kiln(1883, 687, 0.57, rust, '#502e2a') +
    tower(1062, 423, 0.62, rust) +
    wire('M1047 408Q1664 444 2050 160 M1056 419Q1620 457 2050 175', rust, 3) +
    bank(
      [
        [0, 662],
        [667, 761],
        [991, 687],
        [1432, 595],
        [1970, 612],
      ],
      '#cc673d',
      19,
      260,
    );
  const smoke = repeat(250, () => {
    const x = r(42, 975),
      y = r(520, 719) + Math.sin(x * 0.006) * 43;
    return cut(x, y, r(55, 368), r(-24, 16), r(1, 22), pick(['#ffe1ac', '#fdb472', paper]), r(0.05, 0.49));
  });
  const works =
    kiln(1472, 681, 1.02, '#8a4031', char, true) +
    bank(
      [
        [0, 627],
        [282, 669],
        [458, 758],
        [767, 798],
        [1009, 751],
        [1197, 668],
        [1435, 692],
        [1664, 654],
        [1960, 428],
      ],
      '#542d29',
      22,
      363,
    ) +
    tower(277, 175, 1.33, ink) +
    wire('M-44 -184L302 143Q586 365 1071 407 M-43 -165L302 157Q595 377 1072 417', ink, 6) +
    wire('M-60 84L277 125Q667 327 1076 400', char, 2) +
    bucket(491, 265, 0.87, 8) +
    bucket(752, 363, 0.52, 5) +
    bucket(930, 393, 0.29, 2) +
    path('M265 106L210 121L112 99L-7 134L101 119L31 142L125 131L192 163L149 139L270 126Z', rust) +
    wire('M267 174L80 638 M265 178L138 613 M251 153Q63 401 0 320', ink, 4);
  const spindrift = repeat(130, () => {
    const x = r(881, 1262),
      y = r(287, 740);
    return cut(x, y, r(-13, 17), r(-54, -9), r(1, 4), pick([fire, rust, paper]), r(0.32, 0.85));
  });
  const slope =
    bank(
      [
        [-30, 550],
        [139, 667],
        [467, 795],
        [695, 797],
        [883, 849],
        [1116, 761],
        [1507, 718],
        [1753, 583],
        [1950, 516],
      ],
      '#231c20',
      12,
      275,
      rust,
    ) +
    bank(
      [
        [-30, 607],
        [170, 695],
        [387, 782],
        [589, 801],
        [729, 805],
        [914, 901],
        [1288, 784],
        [1692, 763],
        [1960, 536],
      ],
      ink,
      11,
      346,
      '#b65534',
    ) +
    repeat(33, () => {
      const x = r(-20, 550);
      return reeds(x, 662 + x * 0.34, r(12, 75), ink, 10);
    }) +
    repeat(860, () => {
      const x = r(-45, 2021),
        y = r(632, 1012);
      return cut(x, y, r(3, 36), r(-17, -1), r(0.8, 4.5), pick([rust, char, fire]), r(0.16, 0.9));
    });
  // Half of a shattered furnace and the trail of upward-falling rubble.
  const ashfall =
    at(
      1950,
      161,
      0.95,
      path('M-211 -231H165L126 60L32 51L-43 126 -98 83 -142 140 -221 90Z') +
        path('M-222 111L-228 3L-119 44L-47 78L-91 65L-115 51L-164 72Z', rust) +
        box(-241, 0, 320, 15),
      27,
    ) +
    repeat(315, () => {
      const v = r(),
        x = r(1723, 1876) - v * 52 + r(-55, 52),
        y = 196 + v * 438,
        s = r(1, 5) + (1 - v) * r() ** 8 * 36;
      return at(
        x,
        y,
        s,
        path('M-1 0L-.6 -.6H.5L1 .25 .4 .66H-.89Z', pick([ink, char])) +
          path('M-.86 .58L.68 .45L.39 .68Z', fire),
        r(-45, 70),
      );
    });
  const margins =
    kiln(-156, 718, 1.67, '#462b28', ink, false) +
    path(
      'M-330 -1H-54L6 37L-76 234L26 386L68 617L191 810L45 1200H-330Z M2240 -12H1917L1835 52L1882 190L1838 394L1761 650L1920 1047V1200H2240Z',
    ) +
    chimney(1953, 692, 834, char) +
    bank(
      [
        [1644, 798],
        [1763, 723],
        [1856, 530],
        [2012, 461],
        [2240, 119],
      ],
      ink,
      34,
      87,
      rust,
    );
  const updraft = repeat(96, () => {
    const x = r(1686, 1851),
      y = r(371, 613);
    return cut(x, y, r(-48, 41), -r(9, 175), r(0.8, 6), pick([fire, clay, paper]), r(0.15, 0.53));
  });
  const trim = repeat(7, (i) =>
    at(
      -74,
      97 + i * 83,
      1,
      path('M-201 -11L108 -12L107 1L-196 10Z', char) +
        wire('M-144 -9L110 -8', rust, 2) +
        box(22, -14, 14, 23, char),
      -4 - i * 0.4,
    ),
  );
  return (
    sky +
    distant +
    smoke +
    works +
    spindrift +
    slope +
    updraft +
    ashfall +
    margins +
    trim +
    (await keeper(657, 802, 0.52, '行走', 0.2, 222, true))
  );
}
