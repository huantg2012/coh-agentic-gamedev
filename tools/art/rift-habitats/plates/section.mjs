// Exact wall outlines on the drawing. The companion sheet shows how the
// same profile is cut into the 8-unit cells swept by a moving body.
export function section(site) {
  let s = '';
  const add = (d, fill = '#344542') => {
    s += `<path d="${d}" fill="${fill}" stroke="#1a2a29" stroke-width=".65" stroke-linejoin="round"/>`;
  };
  const ink = (d, w = 0.68, c = '#a4aa91') => {
    s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  };
  const low = '#b58a4e';
  if (site === 'ridge') {
    add('M32 99 A104 104 0 0 0 101.2 24 H80.5 A84 84 0 0 1 32 77.66Z');
    add('M-32 99 A104 104 0 1 1 101.2 -24 H80.5 A84 84 0 1 0 -32 77.66Z');
    add('M0-24A24 24 0 1 1 0 24A24 24 0 1 1 0-24');
    for (let i = 0; i < 80; i++) {
      const u = Math.sin((i * Math.PI) / 40),
        v = Math.cos((i * Math.PI) / 40);
      if ((Math.abs(u) < 0.38 && v > 0) || (u > 0 && Math.abs(v) < 0.29)) continue;
      ink(`M${u * 85} ${v * 85}L${u * 103} ${v * 103}`);
    }
    for (const k of [-1, 1]) ink(`M${k * 11} 104V29`, 1.4, '#736756');
    ink('M-14 19Q0 15 14 19 M-13 17L-13 19 M0 16V19 M13 17L13 19', 1.4, '#d2c19b');
  } else if (site === 'grove') {
    add('M-112-88H-33L-32-81H14L16-88H24V-32L6 15V20H-8V16H-12Q-45-36-112-63Z');
    add('M-112 9Q-93 16-72 29L-72 58Q-91 45-112 37Z');
    add('M-72 29 Q-63 34-56 41V69L-72 58Z');
    add('M-56 41Q-43 51-32 62V88L-56 69Z', low);
    add('M-56 41Q-43 51-32 62V78Q-43 67-56 57Z');
    add('M88-88H112V0L68 88H40L88-8Z', low);
    for (let j = 0; j < 4; j++) {
      ink(`M-109 ${-67 - j * 5} Q-36 ${-50 - j * 9} 1 ${10 - j * 8} L${12 + j * 2} -44V-80`, 1);
    }
    ink('M-111 17Q-83 26-57 49L-35 70 M-111 29Q-73 46-36 82 M92-86V-7L45 86M105-86V-2L61 86', 1.1, '#d7c499');
  } else {
    add('M-120-48V-68L-104-72H56V-56H-104V-48Z');
    add('M-120-8H-104V69L-120 61Z');
    add('M-40-8H-24V56H-40Z');
    add('M40-56H56V8H40Z');
    add('M-24 56H24V72H-24Z', low);
    add('M24 56H104V-72L120-60V58L107 72H24Z');
    for (let u = -104; u < 104; u += 12) {
      if (u < 54) ink(`M${u} -71V-57`);
      if (u >= -24) ink(`M${u} 57V71`);
    }
    for (const [u, v] of [
      [-40, -8],
      [40, -56],
    ])
      for (let i = 1; i < 8; i++) ink(`M${u + 1} ${v + i * 8}h14`);
    ink('M-114-8V60 M110-59V58 M115-52V58 M-94-63H53M-24 64H96');
  }
  return s;
}
