import {
  sculpt,
  relief,
  abs,
  sin,
  cos,
  min,
  max,
  smooth,
  clamp,
  mix,
  pow,
  hypot,
  scale,
  blend,
  tone,
  pigment,
  tau,
  PI,
} from './surfaces.mjs';

// The beasts have rigid limbs. Coordinates belong to the local joint, not
// the world. Changes to the limbs must taper *toward* the next pivot.
function thicken(next, amount, x, y, z) {
  const [dx, dy, dz] = next;
  const t = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz));
  const k = amount * (0.71 + 0.32 * sin(t * PI));
  return [x + k * (x - t * dx), y + k * (y - t * dy), z + k * (z - t * dz)];
}
const noise = (x, y, z) =>
  0.51 * sin(3 * x + 5 * y - z) + 0.22 * sin(11 * x - 9 * y + 3 * z) + 0.27 * cos(2 * x + y + 5 * z);
function dog(n, mat, child) {
  const pelt = mat === 'Wet pelt';
  function shape(x, y, z) {
    if (n === 'Hound')
      return [x * 1.066, y - 0.83 * smooth(1, 12, z) + 0.74 * smooth(-1, -9, z) * smooth(11, 16, y), z];
    if (n.includes('Ear')) return [x * 1.075, 0.78 * y, z - 0.19 * max(0, y)];
    if (n.includes('Foot')) return [x * 1.29, y, z * 1.13];
    if (n.includes('Shin') || n.includes('Leg'))
      return thicken(child, n.includes('Leg') ? 0.36 : 0.29, x, y, z);
    if (n.includes('Jaw')) return [1.09 * x, y, z];
    if (n.includes('Mask')) return [x * (1 + 0.14 * smooth(4, 9, z)), y, z];
    return null;
  }
  function paint(x, y, z, b, c) {
    if (!pelt) return c;
    const fleck = noise(x, y, z);
    if (n === 'Hound') {
      const stripe = 0.5 + 0.5 * cos((tau * (z - 0.46 * y + 0.052 * y * y - 0.37 * abs(x))) / 3.23);
      const t = smooth(-3, -6, z) * smooth(-13, -11, z) * smooth(10, 16, y);
      const f = 0.59 + 0.17 * fleck - 0.12 * smooth(14, 10, y);
      return blend(tone(c, f), pigment(0xd7ba8c, 0.87 + 0.13 * fleck), t * smooth(0.78, 0.98, stripe) * 0.56);
    }
    return tone(c, 0.72 + 0.12 * fleck);
  }
  return { shape, paint };
}
function spider(n, mat) {
  return {
    shape(x, y, z) {
      if (n.includes('Fang')) return [x * 1.23, y * 1.087, z * 1.18];
      if (n === 'LoomBloom') return [x * 0.98, y * 1.102, z * 1.04];
      if (n.includes('Mask') && mat === 'Marrow') return [x, 1.2 * (y - 1.3) + 1.3, z + 0.13];
      return null;
    },
    paint(x, y, z, b, c) {
      if (n.includes('Shin') || n.includes('Leg')) {
        const cuff = n.includes('Shin')
          ? smooth(-6.27, -5.5, y) * smooth(-1.18, -1.68, y)
          : smooth(4, 6, abs(x));
        return blend(tone(c, 0.64), pigment(0xcdbfaa, 0.94 + 0.11 * sin(y * 4 + z)), 0.52 * cuff);
      }
      if (n === 'LoomBloom' && mat !== 'Vein')
        return blend(tone(c, 0.83), pigment(0xbaa99d), 0.26 * smooth(2, 10, y));
      return mat === 'Marrow' ? scale(c, [1, 0.52, 0.27]) : c;
    },
  };
}

function badger(n, mat, child) {
  const hump = /Exposed lime|Iron stays|Shingled|Salt crust/.test(n);
  return {
    shape(x, y, z) {
      if (hump) {
        const k = smooth(-2, 4.7, y) * smooth(7, -1, z) * smooth(-14, -5, z);
        return [1.06 * x, y + k * 2.2 - 0.066 * z, z - 0.58 * k];
      }
      if (n.includes('Guard hairs')) return [1.145 * x, y + 0.146 * max(0, y - 10), z];
      if (n.includes('Blunt arm') || n.includes('Brindled')) return thicken(child, 0.29, x, y, z);
      if (n.includes('Digging hand')) return [x * 1.52, y * 1.065, z * 1.39];
      if (n.includes('face') || n.includes('Nose'))
        return [x * 1.11, y + 0.53 * smooth(2, 8, z), z - 0.68 * smooth(5.4, 11, z)];
      if (n.includes('mandible')) return [x * 1.11, y + 0.34, z - 0.59 * smooth(1, 6, z)];
      if (n.includes('Smoke eyes')) return [x * 1.1, y + 0.39, z];
      return null;
    },
    paint(x, y, z, b, c) {
      if (hump) return tone(scale(c, [0.88, 0.69, 0.58]), 0.85 + 0.19 * noise(x, y, z));
      if (n.includes('face')) {
        const stripe = smooth(1.47, 0.81, abs(x) + 0.039 * z) * smooth(-0.81, 1.56, y + 0.25 * z);
        return blend(tone(c, 0.57), pigment(0xdecdaa, 0.89 + 0.18 * noise(x, y, z)), stripe);
      }
      return mat === 'Marrow' ? c : tone(c, 0.72 + 0.14 * noise(x, y, z));
    },
  };
}
function borer(n, mat) {
  const vessel = /Abdominal|Cooled|crack filler|Second firing/.test(n);
  return {
    shape(x, y, z) {
      if (!vessel) return null;
      const f = smooth(9.4, 13.1, y),
        r = 1.017 - 0.39 * f;
      const angle = Math.atan2(x - 1.25, z + 6.61);
      const broken = smooth(0.6, 0.66, angle) * smooth(1.51, 1.31, angle);
      const xx = (x - 1.2 * f) * r + 1.13 * f,
        zz = (z + 7.11) * r - 7.11 + 1.9 * f;
      return [
        xx,
        mix(y, 10.71 - 0.106 * xx - 0.14 * (zz + 5.21) + 0.11 * sin(6 * angle) - broken * 0.37, f),
        zz,
      ];
    },
    paint(x, y, z, b, c) {
      if (vessel && mat === 'Cinder/Slip') {
        const edge = smooth(11.3, 15.7, y);
        return blend(tone(c, 1.04 + 0.13 * noise(x, y, z)), pigment(0xa05c34), edge * 0.8);
      }
      return mat === 'Marrow' ? c : scale(c, [0.62, 0.59, 0.49]);
    },
  };
}
function otter(n, mat, child) {
  const fin = /Fin stays|Rose fin/.test(n),
    body = n.includes('Wetted guard');
  return {
    shape(x, y, z) {
      if (fin) return [x * 0.92, y * 1.18, z - 0.161 * max(y, 0)];
      if (n.includes('Web')) return [1.346 * x, y, 1.126 * z];
      if (n.includes('Forelock') || n.includes('Short fur') || n.includes('Armour'))
        return thicken(child, 0.15, x, y, z);
      if (n.includes('Collar')) return [x * 0.934, y * 0.92, z * 1.091];
      if (n.includes('spurs')) return [x * 0.887, y * 0.84, z * 1.118];
      if (body) return [x * 0.97, y, z];
      return null;
    },
    paint(x, y, z, b, c) {
      const grain = noise(x, y, z);
      if (fin) {
        const f = smooth(-0.8, 6, y);
        const red = blend(pigment(0x821429), pigment(0xbe3f4d), f);
        return tone(blend(red, c, 0.13), 0.76 + 0.21 * grain + 0.128 * sin(y * 6 + z * 2.1));
      }
      if (n.includes('Armour') || n.includes('Collar')) {
        const edge = 0.52 + 0.48 * sin(6 * z + 2 * x + 5 * y);
        return tone(scale(c, [0.95, 0.8, 0.62]), 0.52 + 0.48 * edge + 0.19 * grain);
      }
      if (n.includes('spurs')) return tone(scale(c, [0.85, 0.71, 0.59]), 0.88 + 0.14 * grain);
      if (mat === 'Basin/Tide') return tone(scale(c, [0.64, 0.61, 0.58]), 0.88 + 0.16 * grain);
      return c;
    },
  };
}
function hermit(n, mat) {
  const boat = /skiff|keel/.test(n),
    arm = /Chela|Enamel tips|Movable dactyl|Dactyl ridges/.test(n);
  return {
    shape(x, y, z) {
      if (boat) {
        const bow = smooth(6.3, 18, z),
          water = smooth(-17, 12, z);
        const arch = 0.84 + 1.52 * bow * (1 - smooth(6, 13, y)) - 0.51 * water;
        return [x * 1.148 + 0.031 * y, arch + y * 0.941 + 0.22 * sin(z * 0.62), z * 0.873 - 0.39 - 0.033 * y];
      }
      if (n.includes('Rostrum') || n.includes('Eyestalk')) {
        const eye = smooth(0.78, 3.84, y) * smooth(3.31, 6.11, z);
        return [x * (1 + 0.42 * eye), y + 0.44 * eye, z + 1.187 * eye];
      }
      if (arm) {
        const small = n.includes('-1');
        const s = small ? -1 : 1;
        const finger = /Dactyl|Movable/.test(n);
        const fx = x + (finger ? s * 3.49 : 0);
        const fz = z + (finger ? 6.64 : 0);
        const f = smooth(1, 7, fz);
        return [x + f * s * 0.075 * (fz - 6.64) + 0.08 * (fx - s * 3.49) * f, y - 0.32 * f, z * 1.24];
      }
      return null;
    },
    paint(x, y, z, b, c) {
      const grit = noise(x, y, z);
      if (boat) {
        if (n.includes('strakes')) {
          const stripe = smooth(1, 4.66, y) * smooth(10, 7.43, y);
          return tone(
            blend(c, pigment(0x883439), 0.68 * stripe),
            0.67 + 0.23 * grit + 0.08 * cos(y * 9 + z * 0.45),
          );
        }
        if (n.includes('encrustation') || n.includes('keel')) return scale(c, [0.54, 0.43, 0.37]);
        return tone(c, 0.54 + 0.15 * grit);
      }
      if (mat === 'Basin/Tide') {
        const red = arm ? 0x52191d : 0x481d21;
        const barnacle = smooth(0.29, 0.93, grit) * smooth(4, 6, z);
        return blend(
          tone(blend(c, pigment(red), arm ? 0.63 : 0.48), 0.47 + 0.33 * grit),
          pigment(0xbf9676),
          barnacle * 0.61,
        );
      }
      if (arm && mat === 'Basin/Nacre') return tone(scale(c, [0.77, 0.59, 0.46]), 0.58 + 0.29 * grit);
      return c;
    },
  };
}

// Split tufts over the withers. The silhouette follows the spine, with a
// lighter colour at the wet tips, rather than a solid spiky ridge.
function hackles({ grid }, n, mat) {
  if (n !== 'HoundCrest' || mat !== 'Wet pelt') return;
  for (let i = 0; i < 61; i++) {
    const z = 3.62 - ((i * 2.71) % 9.6),
      x = 2.21 * sin(i * 3.48);
    const y = 0.45 + 0.91 * sin((z + 5.9) * 0.31) - 0.138 * x * x;
    const h = (1 + 0.7 * cos(12 * i)) * (1.18 - 0.15 * abs(x));
    grid(2, 3, (u, v) => {
      const w = (u - 0.5) * (0.61 + 0.24 * sin(i * 7)) * (1.08 - v);
      const p = [
        x + w + 0.17 * sin(v * 2.4 + i) + x * v * 0.19,
        y - 0.8 + v * (h + 0.71) + 0.48 * sin(v * PI),
        z - v * (2.39 + 0.43 * sin(i * 5)),
      ];
      return [
        p,
        pigment(i % 5 === 0 ? 0x685843 : 0x47352c, 0.56 + v * 0.64 + 0.19 * sin(i * 4)),
        null,
        [u * 0.15, v * 0.73],
      ];
    });
  }
}

function scales({ grid }, n, mat) {
  if (n !== 'LoomBloom' || mat !== 'Salt') return;
  // Six overlapping opaline abdominal shields. Dark roots show under the
  // scalloped anterior lip of the next plate.
  for (let j = 0; j < 6; j++) {
    grid(22, 5, (u, v) => {
      const angle = (u - 0.5) * 3.81;
      const z = 0.74 - j * 2.15 - 3.1 * v - 1.64 * abs(sin(angle)) + 0.16 * sin(31 * u + j) * v;
      const r = Math.sqrt(max(0.044, 1 - ((z + 6.59) / 9.82) ** 2));
      const edge = 0.31 * pow(v, 3);
      const x = sin(angle) * (8.39 * r + edge);
      const y = 2.52 + cos(angle) * (8.72 * r + edge) + 0.075 * sin(17 * u + 4 * v);
      const light = 0.26 + 0.75 * v + 0.15 * sin(21 * u - 4 * v) + 0.11 * cos(26 * v + 3 * u);
      const color = blend(pigment(0x807f99), pigment(0xebebe0), 0.24 + 0.43 * pow(v, 4));
      return [[x, y, z], tone(color, light)];
    });
  }
}

function pottery({ grid, cord }, n, mat) {
  if (n.includes('Shingled hump')) {
    for (let course = 0; course < 4; course++)
      for (let i = -2; i <= 2; i++) {
        const j = 5 * course + i;
        const phi = i * 0.52 + 0.125 * (course % 2);
        grid(7, 5, (u, v, k) => {
          const a = phi + (u - 0.5) * 0.61 + 0.07 * sin(v * 4 + j);
          const z =
            5.79 -
            course * 3.96 -
            v * (6.24 + 0.66 * sin(2 * j) - 1.41 * pow(u * 2 - 1, 2) + 0.37 * sin(k * 4.63 + j) * v * v);
          const r = Math.sqrt(max(0.2, 1 - ((z + 2.39) / 12.64) ** 2));
          const peel = 0.58 * v + 1.57 * v ** 4;
          const x = (8.83 * r + peel) * sin(a);
          const y =
            -1.27 + (9.41 * r + peel) * cos(a) - 0.37 * pow((z + 3) / 9, 2) + 0.175 * sin(10 * u + 7 * v + j);
          const edge = k === 0 || k === 7 || v > 0.97;
          const dye = pigment(
            edge ? 0xad673c : j % 3 ? 0x733020 : 0x84361c,
            0.27 + 0.43 * v + 0.14 * cos(u * 14 + j * 2),
          );
          return [[x, y, z], dye, null, [0.43 * u + i, 0.74 * v + course]];
        });
      }
  } else if (n.includes('Digging hand')) {
    const front = /[01]$/.test(n);
    for (let k = -2; k <= 2; k++) {
      cord(6, 6, (t) => {
        const x = k * (0.83 + 0.23 * t);
        const z = 1.76 + (front ? 4.33 : 3.45) * t - 0.33 * abs(k);
        const y = -0.37 + 0.74 * sin(t * 3.14) - 0.82 * t * t;
        return [
          [x, y, z],
          (0.47 - 0.444 * t * t) * (1 - 0.073 * abs(k)),
          pigment(0xe3c78e, 0.57 + 0.48 * t),
          null,
          0.86,
        ];
      });
    }
  }
}

function mouth({ grid, cord }, n) {
  if (!n.includes('Abdominal vessel')) return;
  // A continuous neck rises from the cracked shoulder into a chipped lip.
  // Keep the former cap below the new, recessed, soot-black cavity.
  const profile = [
    [5.34, 8.2, 0xc1ae97],
    [4.16, 9.86, 0xd1bca9],
    [3.32, 11.26, 0xb39274],
    [3.16, 12.1, 0xc6a279],
    [3.89, 13.86, 0xe3c9ac],
    [4.76, 14.61, 0xb16d47],
    [4.92, 14.94, 0xab6841],
    [4.77, 15.28, 0xf1dcb6],
    [4.42, 15.32, 0xb47b56],
    [4.06, 15.11, 0x7e462c],
    [3.81, 14.71, 0x371e18],
    [3.34, 13.81, 0x241316],
    [2.68, 12.42, 0x120b11],
    [1.87, 11.76, 0x170f11],
    [0.04, 11.61, 0x1a1012],
  ];
  function spot(a, j) {
    const [rad, h] = profile[j];
    const bend = smooth(9, 15, h);
    const r = rad + 0.082 * cos(6 * a) * bend;
    const chip =
      (1 - smooth(0.082, 0.29, abs(a - 4.81))) * 0.92 + (1 - smooth(0.1, 0.18, abs(a - 1.16))) * 0.31;
    const x = 1.16 * bend + sin(a) * r,
      z = -5.21 + cos(a) * r;
    return [x, h - bend * (0.12 * x + 0.372 * (z + 5.21) - 0.062 * sin(6 * a) + chip), z];
  }
  grid(40, profile.length - 1, (u, t, i, j) => {
    const dye = pigment(profile[j][2], 0.83 + 0.11 * sin(46 * u) + 0.095 * sin(13 * u + j));
    return [spot(u * tau, j), dye, null, [u, t * 0.56]];
  });
  for (const i of [1, 3, 5]) {
    cord(28, 4, (t) => [
      spot(t * tau, i),
      i === 3 ? 0.162 : 0.088,
      pigment(i === 3 ? 0x562b1b : 0x965232, 0.68 + 0.32 * sin(t * 31)),
    ]);
  }
}

function fins({ grid }, n) {
  const tip = n.includes('Rudder | point'),
    tail = n.includes('Sleek rudder');
  if (!tip && !tail) return;
  for (let i = 0; i < (tip ? 5 : 4); i++) {
    const z = -0.74 - i * 2.28;
    const width = (tip ? 3.14 : 4.07) - 0.25 * i;
    const h = (tip ? 2.22 : 3.54) - 0.43 * i;
    const base = (tip ? 1.52 : 3.08) - 0.71 * i;
    grid(4, 5, (u, v) => {
      const t = (u - 0.5) * width * (1.02 - v);
      const x = 0.13 + 0.32 * sin(3 * u + 4 * v + i) + 0.14 * sin(t);
      const y = base + t * 0.3 + h * (1.26 * v - 0.26 * v * v) + 0.14 * sin(u * 5 + v * 8);
      const color = blend(pigment(0x6f2137), pigment(0xd54c56), v + 0.1 * cos(19 * u));
      return [[x, y, z + t - v * v * width], color, null, [u * 0.46, v]];
    });
  }
}
function shellDetails({ grid, cord }, n, shape) {
  if (n.includes('drowned silk')) {
    // Hanging hemp and the remnant of a knotted fishing net under each rail.
    for (let s of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const t = -0.71 + 0.177 * i;
        const width = 12.4 * (1 - 0.94 * abs(t) ** 1.77);
        const start = [s * width, 1.64 + 2.8 * abs(t) ** 1.77 + t * 0.53, t * 17.3 + 0.53];
        const bottom = 2.31 + 2.71 * (0.52 + 0.48 * sin(i * 23 + s));
        cord(5, 3, (v) => {
          const pos = shape(
            start[0] + s * 0.34 * sin(v * 3.3),
            start[1] - bottom * v,
            start[2] - 0.66 * v * v,
          );
          return [pos, 0.109 - 0.086 * v, pigment(0x735340, 0.64 - 0.23 * v)];
        });
      }
  }
  if (n.includes('strakes')) {
    // Rebuild the overhanging bow out of lapstrake planks. Their leading
    // ends are broken at different stations either side of the stem.
    const roof = (s, t, q) => {
      const a = 1.54 * q,
        end = 16.37 - 0.88 * q - 3.3 * q * q;
      const half = 12.23 * (1 - 0.17 * t * t);
      return shape(
        s * half * sin(a),
        2.77 + 11.92 * cos(a) + 1.59 * t + 0.38 * sin(5 * t),
        -0.12 + (end + 0.61) * t,
      );
    };
    for (const s of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const r = 0.938 + 0.05 * cos(2.42 * j + s);
        grid(
          10,
          3,
          (u, v) => {
            const q = (j + 0.99 * v) / 8;
            const t = u * (r - 0.032 * v + 0.021 * sin(j * 3 + v * 9));
            const pos = roof(s, t, q);
            pos[1] += 0.45 * v;
            const dusk = 0.56 + 0.17 * cos(9 * u + j) + 0.13 * sin(19 * v + 4 * u);
            const dye = blend(
              pigment(j === 1 || j === 2 ? 0x913637 : 0x644836, dusk),
              pigment(0xbe956d),
              v > 0.9 ? 0.55 : 0.04,
            );
            return [pos, dye, null, [u * 0.91, v * 0.19]];
          },
          s < 0,
        );
      }
      for (const t of [0.27, 0.64, 0.879]) {
        cord(15, 6, (q) => [roof(s, t, q), 0.4, pigment(0x54372b, 0.84 + 0.27 * sin(q * 31))]);
      }
      for (let j = 0; j < 4; j++) {
        const width = 0.85 - 0.121 * j;
        cord(10, 4, (u) => {
          const q = 0.87 + 0.068 * u;
          const p = roof(s, 0.14 + u * width, q);
          p[1] -= (1.79 + j * 1.44) * sin(u * PI);
          return [p, 0.144, pigment(0x633237, 0.98 + 0.17 * sin(u * 15))];
        });
      }
    }
    for (let j = 0; j < 6; j++) {
      cord(7, 4, (t) => {
        const h = j - 2.5;
        const pos = shape(h * 2.26, 3 + t * 7.63 - 0.67 * abs(h), 15.3 - 0.88 * abs(h) + 0.73 * sin(t * 2.6));
        return [pos, 0.54 - 0.17 * t, pigment(0x42302a, 0.79 + 0.14 * cos(13 * t))];
      });
    }
    // Adze marks, ribs and the hanging jagged bow planks at the break.
    for (const side of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const a = k * 0.19;
        grid(
          4,
          6,
          (u, v) => {
            const t = 0.53 + 0.063 * k + u * 0.078 + 0.03 * sin(v * 2.6 + k);
            const beam = 12.57 * (1 - 0.947 * t ** 1.77);
            const y = 1.77 + t * t * 2.4 + v * (6.95 + 0.82 * sin(4 * k));
            const x = side * (beam * (1 - 0.36 * v * v) + 0.81);
            const z = 17.67 * t + 0.87 * v + 0.17 * u;
            const p = shape(x, y + 0.35 * sin(u * 7 + a), z);
            return [p, pigment(0x8f6541, 0.51 + 0.36 * u + 0.21 * sin(2 * v + k)), null, [u * 0.32, v * 1.3]];
          },
          side > 0,
        );
      }
    for (let s of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const q = 0.02 + 0.117 * i;
        grid(
          6,
          3,
          (u, v) => {
            const f = q + 0.092 * v;
            const t = 0.73 + 0.273 * u - 0.049 * v + 0.018 * cos(8 * i);
            const end = abs(t) ** 1.77;
            const w = 12.47 * (1 - 0.96 * end) * (1 - f ** 2.41) + 0.24;
            const p = shape(
              s * (w + 0.19 * sin(v * 4)),
              1.41 + 11.92 * f + 2.81 * end + 0.53 * t + 0.14 * sin(7 * u + i),
              0.52 + t * 17.31 + f * t * 1.11 + 0.43 * u * u * sin(i * 17),
            );
            return [
              p,
              pigment(
                u > 0.86 ? 0xb38a61 : i === 2 || i === 3 ? 0x752d32 : 0x64493a,
                0.72 + 0.16 * sin(v * 11),
              ),
              null,
              [u * 0.98, v * 0.14],
            ];
          },
          s < 0,
        );
      }
  }
  if (n.includes('Rostrum')) {
    // Overlapping jaw scales around the two stalks.
    for (let j = 0; j < 6; j++) {
      grid(
        11,
        4,
        (u, v) => {
          const a = (u - 0.5) * 2.48;
          const r = 5.1 + 0.78 * sin(j * 0.63) + 0.76 * v;
          const q = [
            r * sin(a),
            2.27 - 0.61 * j - 0.84 * v - 0.52 * abs(sin(a)),
            2.9 + r * 0.72 * cos(a) + v * 0.36 - 0.086 * j,
          ];
          return [
            q,
            pigment(v > 0.95 ? 0x965442 : 0x531e22, 0.64 + 0.32 * v + 0.12 * cos(13 * u + j)),
            null,
            [u * 0.95, v * 0.17],
          ];
        },
        true,
      );
    }
  }
  if (n.includes('Enamel tips')) {
    // Growth plates and tooth rows sit on the fixed half of the chela.
    const side = n.includes('-1') ? -1 : 1,
      f = side < 0 ? 0.83 : 1;
    for (let j = 0; j < 7; j++) {
      const a = j * 0.76;
      grid(
        8,
        3,
        (u, v) => {
          const theta = -1.12 + u * 2.57;
          const z = 4.07 + a + v * 0.93;
          const size = 2.75 - 0.11 * (z - 5) ** 2 + 0.38 * sin(v * 3.06) + 0.21 * cos(14 * u + j);
          const p = shape(
            side * (3.63 + size * cos(theta)),
            -1.68 - 0.33 * (z - 4) + f * size * sin(theta),
            z * f,
          );
          const color = blend(
            pigment(0x581d23),
            pigment(0xac795c),
            Math.min(1, 0.53 * v * v + 0.24 * cos(j * 1.38 + u * 35) ** 4),
          );
          return [p, color, null, [u * 0.51, v * 0.22]];
        },
        side < 0,
      );
    }
    for (let i = 0; i < 7; i++) {
      const z = (8.19 + 0.61 * i) * f;
      const base = (4.76 - 0.29 * i) * f;
      cord(3, 4, (t) => {
        const pos = shape(
          side * (base - 0.41 * t),
          (-5.38 + 0.15 * i + t * (0.83 + 0.26 * sin(i * 7))) * f,
          z + t * 0.19,
        );
        return [pos, 0.38 * (1 - 0.944 * t), pigment(0xcbaa7a, 0.47 + 0.5 * t)];
      });
    }
  }
  if (n.includes('Mouthparts')) {
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++)
        cord(11, 4, (t) => [
          [s * (1.39 + t * (5.4 + 1.93 * i)), 0.41 + 5.93 * sin(t * 2.49) - 0.63 * i * t, 6.6 + 7.6 * t],
          0.136 - 0.127 * t,
          pigment(0xbb8461, 0.72 + 0.28 * cos(t * 27)),
        ]);
  }
}

export function animal(key, doc) {
  const { g, get } = doc;
  const ash = key === 'cinder/beasts',
    sea = key === 'basin/beasts';
  const transform = new Map();
  const node = (name) => g.nodes.find((n) => n.name === name);
  // Move children with the corresponding lengthened segment. Joint names,
  // hinge channels, contact points and leg lengths stay unchanged.
  if (!ash) {
    const tail = node('HoundTail');
    tail.scale = sea ? [0.94, 1, 1.258] : [1.11, 1.04, 1.42];
    tail.extras = { ...tail.extras, trail: sea ? 0.527 : 0.356 };
  }
  if (sea)
    for (const side of ['L', 'R']) {
      const root = node('LoomFang' + side),
        hinge = node('LoomPincer' + side);
      const pivot = hinge.translation;
      pivot[1] -= 0.32;
      pivot[2] *= 1.24;
      root.scale = side === 'R' ? [1.15, 1.139, 1.102] : [0.971, 0.986, 1.013];
    }
  const parent = (index) => {
    const id = g.nodes.findIndex((n) => n.mesh === index);
    return g.nodes.find((o) => o.children?.includes(id))?.name;
  };
  g.meshes.forEach((m, index) => {
    const n = m.name;
    const base = ash || sea ? parent(index) : n;
    const next = base?.match(/^Hound(Leg|Shin)(\d)$/);
    const child = next ? node('Hound' + (next[1] === 'Leg' ? 'Shin' : 'Foot') + next[2]).translation : null;
    const style = n.startsWith('Hound')
      ? ash
        ? badger
        : sea
          ? otter
          : dog
      : ash
        ? borer
        : sea
          ? hermit
          : spider;
    for (const prim of m.primitives) {
      const mat = g.materials[prim.material].name;
      const a = Object.fromEntries(Object.entries(prim.attributes).map(([k, id]) => [k, get(id)]));
      const { shape, paint } = style(n, mat, child);
      sculpt(a, shape, paint);
      transform.set(n, shape);
    }
  });
  return (n, mat, a, indices) => {
    const detail = relief();
    if (ash) {
      pottery(detail, n, mat);
      mouth(detail, n);
    } else if (sea) {
      fins(detail, n);
      shellDetails(detail, n, transform.get(n));
    } else {
      hackles(detail, n, mat);
      scales(detail, n, mat);
    }
    return detail.append(a, indices);
  };
}
