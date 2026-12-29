/** Ebony between the two silver mounts, seen from +Z. The split is one
 * continuous hollow, rotating from side-on to face-on twice. The first
 * rib passes in front at the waist and behind just below the grip. */
import { Color } from 'three';
import { cos, sin, pi, lerp } from '../sculpt.mjs';
import { bell, clamp, profile, smooth } from '../arsenal/craft.mjs';

// Cross sections from foot to hand. Dimensions in thousandths of a model
// unit. Turn is measured from +X towards +Z. For each half of the stock
// mark the inner cut, back of the rib and width either side of its spine.
// Last two columns carry the sideways drift of the axis in the elevations.
const sections = [
  // y   turn    inside/outside/width A    B      x   z
  [-567, 267, 0, 55, 55, 0, 55, 55, 0, 0],
  [-541, 265, 1, 54, 54, 1, 54, 54, 0, 0],
  [-486, 253, 3, 55, 55, 3, 54, 54, -1, 0],
  [-423, 235, 9, 69, 58, 9, 65, 51, 2, -3],
  [-342, 209, 33, 91, 70, 35, 99, 50, 7, -7],
  [-225, 187, 48, 119, 65, 51, 104, 55, 7, -10],
  [-143, 172, 50, 126, 58, 48, 110, 66, 1, -5],
  [-42, 154, 52, 132, 67, 42, 129, 64, -5, 2],
  [57, 132, 53, 129, 80, 45, 134, 70, -6, 6],
  [162, 91, 54, 125, 102, 44, 114, 84, 0, 1],
  [269, 46, 61, 140, 83, 47, 135, 78, 8, -5],
  [369, 17, 69, 151, 62, 58, 138, 63, 13, -8],
  [436, 0, 63, 149, 57, 61, 137, 69, 9, -2],
  [518, -19, 61, 130, 58, 60, 140, 70, 1, 5],
  [592, -40, 46, 115, 62, 36, 119, 63, -6, -5],
  [638, -55, 31, 96, 62, 19, 87, 58, -5, -8],
  [674, -69, 13, 85, 61, 9, 69, 58, -4, -8],
  [719, -85, 11, 77, 59, 8, 65, 54, -1, -7],
  [773, -113, 9, 75, 57, 6, 66, 61, 2, -4],
  [817, -138, 4, 69, 64, 3, 79, 64, 9, -3],
  [853, -150, 1, 70, 70, 1, 70, 70, 0, 0],
  [877, -153, 0, 70, 70, 0, 70, 70, 0, 0],
];

const ebony = new Color(0x251e1b),
  umber = new Color(0x775840);
const salt = new Color(0xf9e5b8),
  ochre = new Color(0xa27f55);
const deep = new Color(0x10211f),
  brine = new Color(0x417870);

function section(h, side) {
  const [turn, a, b, c, d, e, f, x, z] = profile(sections, h);
  const [cut, stock, width] = side === 1 ? [a, b, c] : [d, e, f];
  const angle = (turn * pi) / 180;
  const split = smooth(-541, -368, h) * smooth(853, 565, h);
  const age = smooth(-544, -402, h) * smooth(866, 807, h);
  const grip = smooth(615, 690, h);
  const y = h / 1000;
  function place(r, t) {
    return [
      (x + side * (r * cos(angle) - t * sin(angle))) / 1000,
      y,
      (z + side * (t * cos(angle) + r * sin(angle))) / 1000,
    ];
  }

  // Roll the pale ridge from one edge to the other as it turns across
  // the front. Keep its grain coordinate fixed throughout that journey.
  function bark(s) {
    const q = (pi / 2) * s;
    const sweep = 0.55 * cos(angle) + 0.15 * sin(y * 15 + side);
    const arc = q + sweep * split * (1 - s * s) ** 1.6;
    const drift = sin(15 * y + 2 * side) + 0.32 * cos(33 * y);
    const edge = Math.abs(s);
    const flute = (0.5 + 0.5 * cos(12 * q + age * (0.94 * drift + 0.53 * sin(q * 5)))) ** 3;
    const lip = bell(s / (0.118 + 0.031 * drift + grip * 0.084));
    const channel = bell((edge - 0.197 - 0.041 * drift - 0.158 * grip) / 0.067);
    const margin = bell((edge - 0.843 + 0.022 * sin(40 * y + side)) / 0.096);
    const high = sin(9 * y + side * 2.5);
    const light = age * (side === 1 ? 0.86 : 0.74 + 0.22 * high);
    // The raised sapwood breaks at a knot. Carry the two fibres past
    // the scar at different heights, then let them meet again.
    const knot = side > 0 ? (h - 163) / 115 : (h - 609) / 91;
    const spread = bell(knot);
    const branch = s - 0.09 - 0.38 * spread - 0.057 * drift;
    const ridge = bell(branch / 0.088) * bell(knot * 0.57);
    const groove = bell((branch + 0.13) / 0.079) * spread;
    const nick = bell((knot - 0.11 + 0.63 * s) / 0.15) * bell((s - 0.053) / 0.081);
    const fray = clamp(0.68 * sin(97 * y + side * 4) + 0.43 * cos(193 * y - 11 * s));
    const fibre = 0.84 * flute + 0.16 * age * sin(q * 26 + 2 * drift);
    const height =
      -fibre * 5.3 +
      age *
        (10 * lip + 12 * ridge - 7 * groove - 5 * channel + 11 * margin - 10 * nick - 3 * fray * (lip + margin));
    // Preserve the seat of the curled index finger. The crest changes
    // from a raised lip to a recessed flute at the loaded side.
    const pad = grip * (side < 0 ? 1 : smooth(0.48, 0.95, edge));
    const r = cut + (stock - cut + height - pad * age * 9) * cos(arc);
    const t = (width + height) * sin(arc);
    const base = ebony.clone().lerp(umber, clamp(0.14 + 0.12 * high + 0.21 * cos(q * 8 + y * 4)));
    base.multiplyScalar(clamp(1 - 0.66 * flute - 0.62 * channel - 0.48 * groove));
    const crest = light * (lip * (1 - 0.96 * nick) + 0.61 * ridge) * (1 - fray * 0.54);
    base.lerp(ochre, clamp(1.8 * crest)).lerp(salt, clamp(crest * 1.16));
    base.lerp(salt, margin * age * (0.38 + 0.21 * sin(12 * y + 2 * s + side)));
    base.lerp(deep, smooth(0.92, 1, edge) * age);
    return [place(r, t), base, clamp(crest + margin * age * 0.6)];
  }

  // A concave, wet cut beneath two turned margins. Reuse the endpoints
  // of the bark so no gap can open along the lip on simplification.
  function lining(u) {
    const lip = bell((Math.abs(u) - 0.81) / 0.124);
    const wash = 0.58 + 0.24 * sin(16 * y + side + u * 2) + 0.14 * cos(14 * u + 5 * y);
    const r = cut + split * ((1 - u * u) * (13 + 5 * wash) - lip * 6);
    const paint = deep
      .clone()
      .lerp(brine, wash * (1 - lip))
      .lerp(ochre, 0.14 * lip);
    return [place(r, width * u), paint, split];
  }
  return { bark, lining };
}

export function ivoryCane(o) {
  const heights = [sections[0][0]];
  for (const [h] of sections.slice(1)) {
    const start = heights.at(-1),
      count = Math.ceil((h - start) / 12);
    for (let i = 1; i <= count; i++) heights.push(lerp(start, h, i / count));
  }
  for (const side of [1, -1]) {
    const colors = [],
      masks = [];
    const rows = heights.map((h) => section(h, side));
    const flutes = 44,
      walls = 12;
    const shell = o.patch(
      flutes + walls,
      rows.length - 1,
      (_u, _v, i, j) => {
        const { bark, lining } = rows[j];
        const [p, paint, mask] =
          i <= flutes
            ? bark((i / flutes) * 2 - 1)
            : i < flutes + walls
              ? lining(1 - ((i - flutes) / walls) * 2)
              : bark(-1);
        colors.push(paint.getHex());
        masks.push(mask);
        return p;
      },
      (_x, _y, _z, i) => colors[i],
      'wood',
      true,
      true,
    );
    shell.userData.dyeMask = (_x, _y, _z, i) => masks[i];
  }
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['wood'],
    lockBorder: true,
    openings: [
      ['z', -0.143, -0.087, -0.023, 0.021, 0.087],
      ['z', 0.436, -0.094, -0.032, 0.038, 0.11],
      ['x', 0.162, -0.081, -0.028, 0.033, 0.093],
    ],
  };
}
