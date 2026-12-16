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
  poly,
  r,
  repeat,
  water,
  wire,
} from './press.mjs';
const wine = '#843c38',
  sea = '#174143',
  salt = '#b8c6a8',
  foam = '#79a397';

function squareSail(x, y, s) {
  const edge = Array.from({ length: 39 }, (_, i) => [
    91 - 4.5 * i,
    43 + Math.cos(i * 0.19) * 11 + r(0, 11) + (r() < 0.32 ? r(10, 50) : 0),
  ]);
  return at(
    x,
    y,
    s,
    wire('M-112 0L107 -4M-94 0L0 -43L97 -4', ink, 3) +
      poly([[-92, 1], [93, -3], [76, 25], ...edge, [-73, 27]], ink) +
      repeat(8, (i) => cut(-78 + i * 21, 1, -8, r(23, 62), r(1, 8), sea)) +
      wire('M-104 0Q-114 81 -49 119M84 -4Q78 43 51 56', ink, 1.5),
    -7,
  );
}
function mast(x, h, s) {
  return at(
    x,
    -10,
    s,
    path(`M-7 10L-2 -${h}H2L7 10Z`) +
      repeat(12, (i) => wire(`M${(i > 5 ? 36 : -129) + i * 8} 10L0 -${h - 77}`, ink, 1.4)) +
      repeat(33, (i) => {
        const y = i * 7,
          p = (y + 6) * 0.37;
        return wire(`M-${p} ${y - h + 88}l${2 * p} -4`, ink, 1);
      }) +
      box(-16, -h + 62, 34, 9) +
      squareSail(0, -h + 45, 0.69) +
      squareSail(4, -h + 144, 1.1) +
      path(`M1 -${h}q-35 -9 -111 31l42 -6 -13 8 82 -15Z`, wine),
  );
}
function packet() {
  const stays = 'M-542 -123L-180 -294L71 -341L265 -235L358 -49M-515 -112L-180 -230L71 -271L265 -160L333 -50';
  return at(
    790,
    451,
    0.879,
    wire(stays, ink, 2.7) +
      wire(
        'M-503 -116Q-305 -136 -180 -294Q-37 -258 71 -341Q151 -224 265 -235 M-373 -58L-180 -294L40 -4L265 -235L306 -42 M-300 -33L71 -341L293 -34M-93 -7L265 -235',
        ink,
        1.6,
      ) +
      path('M-505 -108L-198 -244L-300 -76L-325 -83L-318 -96L-357 -94L-353 -83L-384 -87Z', sea, 0.75) +
      mast(-180, 293, 0.97) +
      mast(71, 331, 1) +
      mast(265, 311, 0.72) +
      path(
        'M-534 -125Q-307 -25 -67 -19L171 -24L212 -58L362 -64L342 52L301 98Q-13 169 -345 63L-424 -32L-451 -82Z',
      ) +
      wire(
        'M-518 -114L-375 -72Q-42 -15 207 -48M-355 -73V-42 M-468 -76Q-181 34 317 -4M-419 -18Q-59 83 348 20M-305 58Q-40 139 299 83',
        sea,
        5,
      ) +
      repeat(55, (i) => {
        const x = i * 12 - 372,
          y = -38 + 0.00026 * (x - 61) ** 2;
        return box(x, -y - 73, 2, 24) + cut(x, -y - 45, 11, r(60, 138), 2, sea, 0.59);
      }) +
      wire('M-403 -93Q-80 -25 253 -48L265 -81H358V-47 M-541 -121L-351 -70', ink, 5) +
      repeat(15, (i) => {
        const x = i * 43 - 319;
        return box(x, 27 - (x - 30) ** 2 * 0.00032, 15, 10, pick(['#f9d59a', wine, '#824737', sea]));
      }) +
      repeat(
        6,
        (i) =>
          box(224 + i * 20, -42, 13, 21, pick(['#f8d399', '#c47e58', wine])) + box(230 + i * 20, -42, 2, 22),
      ) +
      wire('M340 -52L332 55L284 113L139 133M-406 -57L-368 20L-268 85', ink, 6) +
      repeat(21, () => {
        const x = r(-308, 294);
        return wire(`M${x} 82q23 ${r(33, 106)} ${r(1, 86)} 5`, ink, r(0.9, 3));
      }),
    12,
  );
}

function membrane() {
  const upper = 'M163 64Q628 326 1699 173';
  const sheet = 'M163 64Q628 326 1699 173Q1391 420 1156 534Q887 741 529 504Q268 363 163 64Z';
  return (
    path(sheet, '#c86a58', 0.59) +
    wire(sheet, wine, 4) +
    wire(upper, wine, 8) +
    repeat(34, () => {
      const t = r(),
        x = 163 + t * 1536,
        y = 64 + t * (502 - 393 * t);
      return wire(`M${x} ${y}Q${x - 146} ${y + 167} 870 578`, wine, r(0.6, 4), r(0.13, 0.44));
    }) +
    repeat(12, (i) =>
      wire(
        `M${r(143, 278)} ${r(59, 145)}Q494 ${830 - i * 16} 965 ${594 - i * 7} Q1191 ${529 - i * 5} 1699 173`,
        wine,
        r(1, 5),
        r(0.27, 0.69),
      ),
    ) +
    repeat(77, () => {
      const x = r(385, 1191),
        y = 587 - 0.00083 * (x - 868) ** 2;
      return cut(x, y - 17, r(-15, 14), r(21, 70), r(1, 6), wine, r(0.45, 0.95));
    }) +
    path(
      'M1684 176Q1426 292 1308 229L1331 251L1319 253L1367 291L1337 282L1390 336L1362 342Z M170 80L300 136L444 431L353 296L347 316Z',
      wine,
      0.73,
    ) +
    wire('M169 75Q464 785 996 609Q1136 549 1657 184 M1299 423Q1356 268 1694 180', wine, 3)
  );
}
function shell(x, y, s, angle, shadow, light) {
  return at(
    x,
    y,
    s,
    path('M-112 0Q-132 -225 -49 -396L-27 -389L-13 -405L19 -399L34 -418Q143 -235 128 17Z', shadow) +
      repeat(26, (i) => {
        const t = i / 26;
        const u = 34 + t * 86,
          v = -409 + t * 438;
        return path(
          `M${u} ${v}q-73 -18 ${-72 - t * 143} ${t * 129 + 21}q53 ${-111 * t - 4} ${75 + 143 * t} ${-t * 120 - 19}`,
          light,
          r(0.19, 0.98),
        );
      }) +
      repeat(22, () => {
        const u = r(-36, 42);
        return cut(u, -403, r(-107, 56), r(55, 391), r(2, 8), light, r(0.1, 0.39));
      }) +
      path('M37 -415Q-71 -304 -104 -135L-72 -287L-48 -304L-12 -394L17 -390Z', light),
    angle,
  );
}
function shoal() {
  return repeat(63, () => {
    const x = r(1030, 1550),
      y = 170 + Math.sin(x * 0.011) * 68 + r(-48, 45);
    return at(
      x,
      y,
      r(0.27, 0.98),
      path(
        'M-34 0Q-31 -3 -14 -6L-4 -12L-5 -6Q7 -6 23 -1L35 -10L31 0L36 9L22 2Q-9 11 -34 0Z',
        pick([paper, sea, sea]),
        0.82,
      ),
      Math.cos(x * 0.011) * 27,
    );
  });
}
export async function draw() {
  const sky =
    gradient('sky', '#133638', '#72a799', '#d5dcb6', '#96b9a7') +
    box(0, 0, 1920, 829, 'url(#sky)') +
    halo(1028, 406, 665, '#fcf4d4', 0.8) +
    repeat(817, () => {
      const x = r(-70, 1920),
        v = r(0, 250),
        w = r(9, 252);
      const y = v + Math.sin(x * 0.009 + v * 0.019) * 46;
      return path(
        `M${x} ${y} q${w * 0.67} ${r(-32, 11)} ${w} -14q${-w * 0.61} ${r(-28, 44)} -${w} 14`,
        pick([sea, foam, paper, salt]),
        r(0.09, 0.49),
      );
    }) +
    repeat(31, () => {
      const x = r(623, 1760);
      return cut(x, 53, r(-336, -108), r(450, 667), r(14, 106), paper, r(0.05, 0.21));
    }) +
    shoal();
  const horizon =
    repeat(23, () => shell(r(-50, 1950), 771, r(0.14, 0.48), r(-41, 31), foam, salt)) +
    bank(
      [
        [-20, 577],
        [372, 669],
        [921, 711],
        [1422, 673],
        [1960, 361],
      ],
      '#538580',
      19,
      230,
    ) +
    water(699, '#477977', [sea, foam, salt], 989);
  const tide = repeat(163, () => {
    const x = r(318, 1091);
    return cut(x, r(712, 787), r(13, 118), r(-3, 3), r(0.8, 4), pick([wine, wine, ink]), r(0.19, 0.64));
  });
  const reef =
    shell(452, 740, 0.93, -34, sea, foam) +
    shell(17, 783, 1.73, 7, ink, foam) +
    shell(278, 771, 1.17, -13, sea, salt) +
    shell(467, 796, 0.66, -26, ink, salt) +
    shell(1520, 731, 1.45, 14, sea, salt) +
    shell(1698, 734, 1.54, 23, ink, foam) +
    shell(1421, 786, 0.78, 26, sea, salt);
  const surf = repeat(109, () => {
    const x = pick([r(281, 531), r(1254, 1680)]),
      y = r(753, 818);
    return cut(x, y, r(30, 185), r(-5, 4), r(1, 6), pick([paper, salt, foam, sea]), r(0.38, 0.92));
  });
  const shore =
    bank(
      [
        [-10, 629],
        [333, 743],
        [818, 882],
        [1122, 815],
        [1297, 809],
        [1483, 741],
        [1960, 605],
      ],
      sea,
      8,
      256,
    ) +
    bank(
      [
        [-15, 698],
        [422, 821],
        [747, 931],
        [1059, 853],
        [1143, 814],
        [1287, 815],
        [1568, 791],
        [1940, 722],
      ],
      ink,
      7,
      235,
    ) +
    repeat(319, () => {
      const x = pick([r(0, 477), r(1486, 1920)]),
        v = 837 - Math.abs(x - 1010) * 0.108 + r(-13, 41),
        s = r(2, 17);
      return oval(x, v, s * 1.34, s, foam, 0.76) + oval(x + 2, v + 3, s * 1.42, s, ink);
    });
  const margins =
    path(
      'M-322 -22H68L17 140L102 658L17 961V1200H-322Z M2243 0H1818L1891 179L1795 462L1920 623L1827 1210H2243Z',
    ) +
    shell(-115, 718, 1.58, -6, ink, sea) +
    shell(2035, 770, 1.72, -7, ink, sea);
  // Vertical rivulets fall from the torn rim into the salt water.
  const ship = membrane() + packet();
  const rivulets = repeat(46, () => {
    const x = r(503, 1028),
      y = 615 - 0.00083 * (x - 835) ** 2;
    return cut(x, y - 26, r(-4, 1), r(26, 113), r(0.7, 2.8), wine, r(0.22, 0.66));
  });
  return (
    sky +
    horizon +
    tide +
    ship +
    rivulets +
    reef +
    surf +
    shore +
    margins +
    (await keeper(1184, 814, 0.455, '持灯待机', 2, 190))
  );
}
