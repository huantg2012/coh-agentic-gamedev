/** Work on the forged stock after the common patina. All colours are linear. */
import { bell, clamp, smooth } from '../arsenal/craft.mjs';
import { lerp } from '../sculpt.mjs';

// Camera centres include the packed grip offset of -0.08. The pearl is on +Z.
export const bladeViews = {
  short_knife: {
    front: Math.PI,
    pose: -0.21,
    details: [
      ['飞鸟刻纹与刀背', -0.021, 0.53, 0.521, -0.26, 0.08, -0.44],
      ['骨柄与铜钉', -0.08, -0.064, 0.528, 0.33, -0.09, -0.69],
    ],
  },
  dagger: {
    pose: -0.18,
    details: [
      ['双刃与银脊', -0.055, 0.721, 0.542, -0.21, 0.09, -0.41],
      ['紫珠与翼骨', 0.046, 0.285, 0.616, -0.34, 0.15, -0.44],
    ],
  },
  machete: {
    pose: 0.13,
    details: [
      ['蓝钢与刃口缺角', 0.002, 0.957, 0.724, -0.24, 0.08, -0.19],
      ['日蚀纹与铜护手', -0.124, 0.315, 0.678, 0.23, -0.15, -0.36],
    ],
  },
  sabre: {
    pose: -0.16,
    details: [
      ['弧刃与蓝槽', -0.037, 0.953, 0.671, -0.24, 0.087, -0.83],
      ['海马护手与缠丝', -0.229, -0.045, 0.645, 0.27, -0.11, -0.27],
    ],
  },
  boning_knife: {
    pose: 0.21,
    details: [
      ['刀根穿孔与内刃', -0.034, 0.437, 0.43, -0.22, 0.09, -0.48],
      ['红漆指槽与骨片', -0.08, -0.083, 0.485, -0.41, 0.11, -0.7],
    ],
  },
};

export const bladeNotes = {
  short_knife: {
    surface: '银灰刃腹衬出三只飞鸟，拇指压住的刀背略泛褐色。',
    preserve: '保留骨柄蓝浪纹、两枚铜钉和尾孔皮绳。',
  },
  dagger: { surface: '黑钢凹槽衬出双刃和银脊，翼膜比翼骨更暗。', preserve: '保留护手紫珠、黑色缠柄和内卷的柄尾。' },
  machete: {
    surface: '宽刃的蓝灰氧化层在缺口处磨去，露出浅色钢底。',
    preserve: '保留日蚀放射纹、黄铜护手和格纹木柄。',
  },
  sabre: {
    surface: '银色弧刃沿深蓝槽磨亮，海马铜护手的鳞间留深褐色。',
    preserve: '保留金波纹、绿石眼、浅色缠丝柄和贝壳柄头。',
  },
  boning_knife: {
    surface: '刀根原有穿孔的磨亮孔沿与青黑鳃缝分开，指槽红漆磨浅。',
    preserve: '保留内弯薄刃、两枚白骨镶片和金属尾箍。',
  },
};

// The stepped losses of metal on the machete are part of the original edge.
const chips = [0.942, 1.273, 1.305, 1.402, 1.525];

export function blades({ id, n, p, clr, parts, uv }) {
  const pattern = id.replace(/_d[1-4]$/, '');
  const short = pattern === 'short_knife',
    dagger = pattern === 'dagger',
    machete = pattern === 'machete',
    sabre = pattern === 'sabre',
    boning = pattern === 'boning_knife';
  if (!(short || dagger || machete || sabre || boning)) return;
  const heel = short ? 0.25 : dagger ? 0.39 : machete ? 0.274 : sabre ? 0.268 : 0.24;
  const first = id.endsWith('_d1');

  for (const [mat, indices] of parts)
    for (const i of new Set(indices)) {
      const j = i * 3,
        x = p[j] + 0.08,
        y = p[j + 1],
        z = Math.abs(p[j + 2]);
      let r = clr[j],
        g = clr[j + 1],
        b = clr[j + 2];
      const tint = (red, green, blue, amount) => {
        r = lerp(r, red, amount);
        g = lerp(g, green, amount);
        b = lerp(b, blue, amount);
      };
      const fade = (a, c = a, d = c) => {
        r *= a;
        g *= c;
        b *= d;
      };

      // knife-forge lays the blade faces out along Y. Wall charts measure
      // arc length instead. This excludes the silver threads, guard and rays
      // which also use the keen and steel slots.
      const metal = mat === 'steel' || mat === 'keen';
      const face = metal && Math.abs(uv[2 * i + 1] * 0.27 - y) < 1e-6;
      const wall = metal && y >= heel && Math.abs(n[j + 2]) < 1e-6;
      if (face || wall) {
        const edge = mat === 'keen';
        const heelStain = smooth(heel + 0.115, heel, y);
        const light = 0.25 * r + 0.56 * g + 0.19 * b;
        // The cut walls are blue-green, the sabre's fired enamel is blue.
        // Leave the light centre on the first small pearl.
        const dye = smooth(0.01, 0.085, g - r) * smooth(-0.012, 0.034, g - b);
        const salt = smooth(0.16, 0.52, light);
        const bevel = smooth(0.013, 0.003, z) * (1 - dye);
        if (machete) {
          // Thin oxide on the broad plane. Bare steel fans out from the
          // front notches, leaving the dark eclipse and its rays intact.
          const nick = Math.max(...chips.map((h) => bell((y - h + 0.7 * z) / 0.029)));
          const grind = smooth(0.018, 0.005, z) * smooth(0.64, 0.93, y);
          tint(0.041, 0.067, 0.094, (1 - salt) * (1 - dye) * 0.22);
          tint(0.36, 0.313, 0.252, grind * nick * (1 - dye) * 0.72);
          if (edge && z > 0.011) fade(0.71, 0.76, 0.84);
        } else if (dagger) {
          // Keep the troughs black between the bat-ray's raised ribs.
          tint(0.011, 0.014, 0.021, 0.48 * (1 - salt) * (1 - dye));
          tint(light, light, 0.99 * light, salt * 0.36);
        } else if (sabre) {
          const enamel = smooth(0.01, 0.06, b - g);
          tint(0.022, 0.044, 0.086, 0.56 * enamel);
          tint(light, light, 1.03 * light, salt * 0.35);
        } else if (short) {
          // Cool the face under the three stamped gulls and leave a warmer
          // thumb mark on the blunt back, clear of the new shell.
          tint(light, 1.01 * light, 1.04 * light, 0.56 * (1 - dye));
          tint(0.256, 0.189, 0.126, 0.35 * bell((y - 0.35) / 0.087) * smooth(0.04, 0.1, x));
        } else {
          // Only the original oval in the tang has a burnished inner rim.
          const rim = Math.hypot((x - 0.006) / 0.031, (y - 0.341) / 0.059);
          fade(0.79, 0.84, 0.93);
          tint(0.56, 0.51, 0.406, 0.47 * bell((rim - 1.09) / 0.21));
          if (y < 0.407 && wall && rim < 1.2) tint(0.094, 0.084, 0.069, 0.82);
        }
        // Vary the polish across the bevel, retaining the forge's dark
        // pockets. Returning walls stay darker than the exposed lip.
        const honed = smooth(0.27, 0.63, light) * bevel * (boning ? smooth(0.395, 0.46, y) : 1);
        tint(0.672, 0.67, 0.637, 0.56 * honed);
        tint(0.021, 0.062, 0.061, dye * (first ? 0.21 : wall ? 0.83 : 0.61));
        fade(1 - 0.36 * heelStain);
      } else if (short) {
        if (mat === 'shell') {
          const pin = Math.min(Math.hypot(x, y - 0.105), Math.hypot(x, y + 0.096), Math.hypot(x, y + 0.274));
          const amber = smooth(0.077, 0.028, pin) + smooth(0.17, 0.25, y);
          tint(0.39, 0.189, 0.067, 0.53 * clamp(amber));
        }
        if (mat === 'cast') fade(0.62, 0.68, 0.72);
        if (mat === 'rawhide') fade(0.72, 0.69, 0.65);
      } else if (dagger) {
        if (mat === 'rawhide') {
          const palm = smooth(0.066, 0.083, Math.hypot(x, z)) * bell((y - 0.02) / 0.163);
          tint(0.041, 0.036, 0.034, 0.43 * palm * smooth(0.13, 0.025, g));
        }
        if (mat === 'steel' && Math.abs(x) > 0.16) fade(0.72, 0.77, 0.85);
      } else if (machete) {
        if (mat === 'wood') {
          const joint = smooth(0.13, 0.23, Math.abs(y));
          fade(1 - 0.42 * joint, 1 - 0.53 * joint, 1 - 0.58 * joint);
        }
        if (mat === 'bronzed' && y < 0.3) {
          const knuckles = smooth(-0.27, -0.34, x) * bell(y / 0.19);
          fade(0.69, 0.64, 0.62);
          tint(0.58, 0.338, 0.128, 0.64 * knuckles);
        }
      } else if (sabre) {
        if (mat === 'shell' && y > -0.26) {
          const ferrule = smooth(0.114, 0.217, Math.abs(y + 0.02));
          tint(0.37, 0.202, 0.093, 0.53 * ferrule);
        }
        if (mat === 'bronzed' && y < 0.29) {
          const recess = smooth(0.05, 0.014, z) * smooth(-0.1, -0.22, x);
          tint(0.135, 0.064, 0.025, 0.47 * recess);
          fade(0.87, 0.82, 0.84);
        }
      } else if (mat === 'lacquer') {
        // Finger rests lie between the high points of the red scales.
        const finger = [0.154, -0.022, -0.162].reduce((v, h) => v + bell((y - h) / 0.044), 0);
        const seat = smooth(0.177, 0.24, y) + smooth(-0.234, -0.314, y);
        tint(0.283, 0.027, 0.015, 0.42 * finger * smooth(0.034, 0.071, Math.abs(x)));
        fade(1 - 0.53 * seat);
      }
      clr[j] = clamp(r);
      clr[j + 1] = clamp(g);
      clr[j + 2] = clamp(b);
    }
}
