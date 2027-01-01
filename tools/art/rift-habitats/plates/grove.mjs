// Front, outlet (left) and back of the diversion works, at one drawing scale.
// These profiles are drawn on the bench, before a single model vertex exists.
export function elevation(face) {
  const outlet = face === 'left',
    rear = face === 'back';
  const id = (key) => 'sg' + face + key;
  const paint = (k) => 'url(#' + id(k) + ')';
  const pen = '#243536';
  let body = '',
    n = 8555 + face.length;
  const noise = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
  const path = (d, c = 'none', w = 0.42, col = pen) => {
    body += `<path d="${d}" fill="${c}" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  };
  const disc = (x, y, r, c, w = 0.38) => {
    body += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${pen}" stroke-width="${w}"/>`;
  };
  const clip = (name, d, fn) => {
    body += `<defs><clipPath id="${id(name)}"><path d="${d}"/></clipPath></defs><g clip-path="${paint(name)}">`;
    fn();
    body += '</g>';
    path(d);
  };
  for (const [name, colors] of [
    ['bark', ['#403f37', '#948068', '#514539', '#8d8a70', '#2e3936']],
    ['verdigris', ['#452d23', '#c38757', '#568b76', '#995537', '#392e25']],
    ['jade', ['#0c2529', '#305a48', '#476b58', '#1c423a', '#15262b']],
    ['slate', ['#313d48', '#677078', '#445357', '#283438']],
  ]) {
    body += `<defs><linearGradient id="${id(name)}" x2="0.9" y2="0.2">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
  }
  function stone(name, d, a, b, H, row = 6) {
    clip(name, d, () => {
      path(d, '#41433f');
      for (let h = 0; h < H; h += row) {
        for (let x = a - noise() * 14; x < b; ) {
          const t = 6 + noise() * 9;
          path(
            `M${x + 0.6} ${-h - 0.4}l-.3 -${row - 1.6} ${t - 0.8} -.85 .28 ${row - 0.36}Z`,
            ['#828474', '#5c6762', '#757365', '#696c66', '#827a66'][Math.floor(noise() * 5)],
            0.3,
          );
          path(`M${x + 1} ${-h - row + 1.4}l${t * 0.68} -.6`, 'none', 0.34, '#dbd0ac');
          if (noise() > 0.43)
            path(`M${x + t * 0.53} ${-h - row + 1.2}l-1 2 1 1 -.5 1`, 'none', 0.31, '#3e4a47');
          x += t;
        }
      }
    });
  }
  // Uneven split slate courses with individually inked leading edges.
  function plates(name, d, a, b, high) {
    clip(name, d, () => {
      path(d, paint('slate'));
      for (let h = 4; h < high + 6; h += 4.6) {
        for (let x = a - noise() * 9; x < b; ) {
          const len = 6 + noise() * 10,
            y = -h + noise() * 2.6;
          path(
            `M${x} ${y}l2 -6 12 -1 -${14 - len} 6 -3 1.6 -${len - 4} .5Z`,
            ['#61717c', '#465561', '#536269', '#374653', '#444f52'][Math.floor(noise() * 5)],
            0.33,
          );
          path(
            `M${x + len * 0.2} ${y + 1}l${len * 0.45} -.4 2 -1`,
            'none',
            0.32,
            noise() < 0.17 ? '#c7a461' : '#abb4b0',
          );
          x += len - 0.3;
        }
      }
    });
  }
  function root(d, t) {
    path(d, 'none', t + 1, '#232d2e');
    path(d, 'none', t, '#5b5244');
    for (let k = 1; k <= 8; k++) {
      body += `<g transform="translate(${(noise() - 0.5) * 0.48 * t},${(-0.48 + k / 9) * t})">`;
      path(
        d,
        'none',
        0.26 + t * 0.046,
        ['#887965', '#a59778', '#544e42', '#393631', '#c8bf99', '#645643', '#4a473b', '#837967'][k - 1],
      );
      body += '</g>';
    }
  }
  function crystal(u, h, x, z, r) {
    const dx = x - u,
      dy = h - z;
    const len = Math.hypot(dx, dy),
      nx = (-dy / len) * r,
      ny = (dx / len) * r;
    const q = (a, b) => `${u + a * dx + b * nx},${-h + a * dy + b * ny}`;
    path(`M${q(0, -0.86)}L${q(0.74, -1)} ${q(1, 0)} ${q(0.82, 0.71)} ${q(0, 1)}Z`, paint('jade'));
    path(`M${q(0, 0.15)}L${q(0.76, -0.41)} ${q(0.74, -1)} ${q(1, 0)} ${q(0.76, -0.41)}Z`, '#708a7b', 0.22);
    path(`M${q(0.76, -0.41)}L${q(0.82, 0.71)} ${q(0, 0.94)}Z`, '#102e2b', 0.23);
    path(
      `M${q(0.09, -0.79)}L${q(0.74, -1)} ${q(1, 0)}M${q(0.2, 0)}L${q(0.74, -0.37)}`,
      'none',
      0.44,
      '#ccdfce',
    );
    for (let i = 0; i < 4; i++) {
      const t = noise() * 0.56;
      path(`M${q(0.15 + t, -0.64)}L${q(0.11 + t, -0.5)} ${q(0.12 + t, -0.08)}`, 'none', 0.29, '#86ac91');
    }
  }
  function vent(x, y, r) {
    disc(x, y, r, paint('verdigris'));
    disc(x, y, r * 0.74, '#182422');
    for (let i = 0; i < 8; i++)
      disc(
        x + Math.cos((i * Math.PI) / 4) * r * 0.86,
        y + Math.sin((i * Math.PI) / 4) * r * 0.86,
        0.53,
        '#cda16f',
        0.23,
      );
    for (let j = -2; j <= 2; j++) {
      const half = Math.sqrt((r * 0.68) ** 2 - (j * r * 0.235) ** 2);
      path(`M${x - half} ${y + j * r * 0.235}h${half * 2}`, 'none', 1.02, '#ae835b');
    }
  }
  function branch(d, r) {
    path(d, 'none', r + 1, pen);
    path(d, 'none', r, '#985d3b');
    path(d, 'none', r * 0.68, '#477365');
    path(d, 'none', r * 0.3, '#ce925f');
  }
  function hanging(x, y, len) {
    for (let j = 0; j < 6; j++) {
      const l = len * (0.18 + 0.82 * noise());
      path(
        `M${x + noise() * 5} ${y}q.8 ${l * 0.45} -.4 ${l}`,
        'none',
        0.32 + noise() * 0.39,
        noise() < 0.5 ? '#68663f' : '#8d895a',
      );
    }
  }
  if (outlet) {
    // View from negative U. Project V directly: centre of the rib opening is -27.
    stone('low', 'M-88 0V-18H88V0Z', -88, 88, 18);
    for (let i = 0; i < 8; i++) crystal(-8 + i * 2, 49, -54 + i * 5, 113 - i * 4, 7);
    plates('wing', 'M-88 0V-51 Q-66-87 -36-80Q29-99 55-69Q66-56 88-44V0Z', -88, 90, 96);
    for (let i = 0; i < 6; i++)
      root(`M-82 ${-i * 4 - 27}Q-44 ${-71 - i * 2} 35 ${-53 - i * 4} Q62 -36 84 -19`, 3.2);
    path('M-63 0V-25Q-63-69-27-69Q9-69 9-25V0Z', '#1c2e31');
    for (let j = 0; j < 5; j++) {
      path(
        `M${-57 + 5 * j} 0V-28Q${-57 + 5 * j} -62 ${-23 + 5 * j} -62Q${8 + 2 * j} -62 ${8 + 2 * j} -29`,
        'none',
        1.42,
        '#645843',
      );
    }
    path('M-26 0V-31Q-24-56 3-52L9 0Z', '#989781');
    for (let i = 0; i < 4; i++)
      root(
        `M${-62 - i * 4} 0V-28C${-62 - i * 4} ${-72 - 4 * i} ${9 + 4 * i} ${-72 - 4 * i} ${9 + 4 * i} -28L${10 + i * 5} 0`,
        3.7,
      );
    stone('toe', 'M-88 0V-16L-63-14V0ZM10 0V-11L88-14V0Z', -88, 90, 18);
    branch('M51 -8V-37Q51-45 39-45', 5.2);
    vent(38, -45, 6.3);
    hanging(-52, -62, 14);
    hanging(-23, -57, 9);
  } else {
    if (rear) body += '<g transform="scale(-1 1)">';
    stone('bank', 'M40 0V-12H55V-15H76V-17H89V-19L112-17V0Z', 40, 112, 22);
    for (let i = 0; i < 8; i++) root(`M${43 + i * 9} -1l9 -6`, 1 + noise() * 1.6);
    plates('whale', 'M-112-6V-58Q-99-74 -69-75L-42-87L-47-77Q-31-73-24-48L-18-7Z', -112, -15, 90);
    for (let i = 0; i < 6; i++)
      root(`M-112 ${-16 - i * 6}Q-91 ${-43 - i * 6} -72 ${-48 - i * 4}T-32 ${-47 - i * 4}`, 3.8);
    if (!rear) {
      // The left bank stops at U=-32. Only the projecting last rib is seen head on.
      path('M-104 0Q-87-61-32-60V0Z', '#293637');
      for (let k = 0; k < 6; k++) root(`M${-110 + k * 6} 0Q${-83 + k * 5}-58 -32 ${-73 + 2 * k}`, 4);
      stone('outer', 'M-112 0V-48L-72-48V-36L-56-36V-18L-32-18V0Z', -112, -32, 51);
      for (let k = 0; k < 3; k++)
        root(`M-112 ${-25 - k * 8}Q-76 -30 -58 ${-36 - k * 3}T-32 ${-55 - k * 4}`, 3.4);
    }
    for (let i = 0; i < 8; i++)
      crystal(
        -41 + i * 7,
        37 + noise() * 6,
        [-10, 7, 15, 37, 42, 57, 65, 88][i],
        [78, 84, 77, 90, 96, 90, 105, 113][i],
        4 + noise() * 4 + i * 0.31,
      );
    root('M-80-15 Q-35-50 19-63 Q66-76 83-102', 9.1);
    root('M20 -3 Q9 -60 54-83L80-101', 4.8);
    hanging(64, -83, 14);
    hanging(79, -98, 13);
    if (rear) {
      stone('pier', 'M-112 0V-30Q-93-50-61-47L-23-50H20L24 0Z', -112, 25, 52);
      for (let j = 0; j < 7; j++) root(`M-112 ${-15 - j * 5}Q-58 ${-2 - j * 6} 4 ${-57 - j * 1.2}`, 5);
      vent(-20, -30, 11.5);
      branch('M8-45V-26Q8-19-1-19H-7Q-14-19-14-9V-6', 7);
      for (const h of [28, 42]) path(`M2 -${h}h12v-2H2Z`, '#a87845');
    } else {
      stone('pier', 'M-32 0L-22-26L-16-47Q-8-54 12-50L24-23V0Z', -32, 24, 54);
      for (let i = 0; i < 5; i++)
        root(`M${-32 + i * 3} -2Q${-23 + i} -50 4 ${-51 - i * 2}L${37 + i * 3} ${-70 - i * 2}`, 3.4);
      branch('M-7-33Q-14-33 -14-23V-18', 6);
      vent(-13, -17, 5.45);
      path('M-1 0V-48H8V0Z', '#e4d5ad');
      path('M5 0V-48H8V0Z', '#99432a');
      for (let i = 1; i < 24; i++)
        path(`M-.7 ${-2 * i}h${i % 5 === 0 ? 5.2 : i % 2 === 0 ? 3.3 : 1.6}`, 'none', i % 5 === 0 ? 1 : 0.6);
      for (const h of [3, 45]) disc(6.5, -h, 0.68, '#ddceb2');
    }
    stone('plinth', rear ? 'M-112 0V-6H24V0Z' : 'M-32 0V-4H17V0Z', -112, 27, 7);
    hanging(-78, -67, 14);
    hanging(-40, -54, 8);
    if (!rear) {
      path('M-69-36Q-56-72-32-67L-32-58Q-54-60-60-35Z', paint('bark'));
      for (let i = 0; i < 7; i++)
        path(
          `M${-69 + i * 1.5} -36 Q-54 ${-72 + i * 2} -32 ${-67 + i * 1.3}`,
          'none',
          0.4,
          i % 2 ? '#b29e76' : '#372f2a',
        );
      hanging(-56, -46, 9);
    }
    if (rear) body += '</g>';
  }
  return '<g>' + body + '</g>';
}
