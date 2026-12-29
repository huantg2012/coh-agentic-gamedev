/** All five poles are mounted on the same Y axis. The knapper, cloth maker
 * and smith already marked the salt lips and the dark wet banks in colour.
 * Follow those marks, including the backs and cut walls, at every grade. */
import { bell, clamp, smooth } from '../arsenal/craft.mjs';
import { lerp } from '../sculpt.mjs';

// Camera centres use packed coordinates, including the -0.08 hand offset.
export const poleViews = {
  short_spear: {
    pose: -0.14,
    details: [
      ['石刃与菱形嵌片', -0.119, 1.138, 0.923, -0.18, 0.1, -0.29],
      ['红绳结与铜网珠坠', -0.08, 0.52, 0.625, 0.39, -0.11, -0.48],
    ],
  },
  boar_spear: {
    pose: 0.12,
    details: [
      ['石刃与铜脊', -0.067, 1.327, 1.098, 0.16, -0.08, 0.03],
      ['兽首横挡与交叉皮带', 0.127, 0.769, 0.662, -0.38, -0.12, -0.13],
    ],
  },
  long_spear: {
    pose: -0.09,
    details: [
      ['八芒星与旗边', 0.263, 1.538, 0.798, -0.14, -0.09, 0.09],
      ['木杆与瓣形配重', -0.08, -0.939, 0.729, 0.39, -0.23, -0.62],
    ],
  },
  hook_spear: {
    pose: -0.15,
    details: [
      ['倒钩与琥珀眼', -0.225, 1.196, 0.872, -0.14, -0.13, -0.08],
      ['铜鳞与蓝漆杆', -0.08, 0.421, 0.778, 0.31, 0.09, -0.69],
    ],
  },
  trident: {
    pose: 0.13,
    details: [
      ['左叉齿的卷刃', -0.44, 1.207, 0.763, 0.19, -0.09, 0.04],
      ['绿眼与横座', -0.08, 0.799, 0.794, -0.21, 0.14, -0.09],
    ],
  },
};

export const poleNotes = {
  short_spear: {
    surface: '石刃的崩口露出浅色断面，左侧裂纹内层呈青黑色。',
    preserve: '保留菱形白嵌片、红绳结、铜网珠坠和浅木杆。',
  },
  boar_spear: {
    surface: '深褐石刃衬出铜脊，兽首鼻端磨亮，横挡根部留暗锈。',
    preserve: '保留两侧獠牙、交叉红皮带和橡木杆。',
  },
  long_spear: {
    surface: '藏青旗面沿翻边褪色，卷缝内侧转暗。',
    preserve: '保留白色八芒星、扣环、细木杆、银灰矛尖和瓣形配重。',
  },
  hook_spear: {
    surface: '钩口露出亮钢，钩眼底座压暗，铜鳞叠缝清楚。',
    preserve: '保留琥珀眼、背面银盖、蓝漆杆和浅色卷纹。',
  },
  trident: {
    surface: '外齿磨出窄铜边，青黑凹面延续到横座。',
    preserve: '保留中齿的铜尖、正面绿眼、背面星纹和蓝鳞握柄。',
  },
};

export function poles({ id, p, n, clr, parts }) {
  const pole = id.replace(/_d[1-4]$/, '');
  if (!['short_spear', 'boar_spear', 'long_spear', 'trident', 'hook_spear'].includes(pole)) return;
  for (const [mat, indices] of parts)
    for (const i of new Set(indices)) {
      const j = 3 * i;
      const x = p[j] + 0.08,
        y = p[j + 1],
        z = p[j + 2];
      const radius = Math.hypot(x, z);
      const slope = Math.abs(n[j + 1]);
      let r = clr[j],
        g = clr[j + 1],
        b = clr[j + 2];
      // Colours here are linear. Preserve occlusion in the hollow side of a fold.
      const fade = (a, c = a, d = c) => {
        r *= a;
        g *= c;
        b *= d;
      };
      const tint = (red, green, blue, t) => {
        r = lerp(r, red, t);
        g = lerp(g, green, t);
        b = lerp(b, blue, t);
      };
      const wet = smooth(0.005, 0.066, Math.min(g, b) - r);
      const shell = smooth(0.16, 0.54, r) * smooth(0.41, 0.12, r - g);
      const saltLip = () => {
        fade(1 - 0.18 * shell, 1 - 0.22 * shell - 0.48 * wet, 1 - 0.11 * shell - 0.41 * wet);
        tint(0.029, 0.048, 0.051, 0.28 * wet);
      };

      if (mat === 'coal') {
        // Flint remains dark through the middle. Only flake planes running
        // out to the old cutting edge show pale mineral under the rind.
        const chip = smooth(0.029, 0.003, Math.abs(z)) * smooth(0.16, 0.61, Math.abs(n[j]));
        const dry = (1 - wet) * (1 - shell);
        fade(1 - dry * 0.21, 1 - dry * 0.13, 1 - dry * 0.055);
        tint(0.295, 0.247, 0.19, dry * chip * (0.18 + 0.44 * slope));
        saltLip();
      } else if (pole === 'short_spear') {
        if (mat === 'twine') {
          // The red knot over the stone and the tan palm winding are both twine.
          const knot = y > 0.46;
          const crown = knot ? smooth(0.116, 0.156, radius) : smooth(0.066, 0.082, radius);
          fade(0.54 + 0.49 * crown);
          if (knot) tint(0.38, 0.098, 0.039, 0.29 * crown);
        }
        if (mat === 'wood') {
          const stain = smooth(0.32, 0.66, y) + smooth(-0.25, -0.36, y);
          fade(0.96 - 0.29 * stain, 1 - 0.39 * stain, 1.07 - 0.47 * stain);
        }
        if (mat === 'bronzed' && y < 0.74) fade(0.87, 0.82, 0.76);
        if (mat === 'shell') {
          const seat = y > 0.76 ? smooth(0.109, 0.098, z) : smooth(0.132, 0.059, z);
          tint(0.34, 0.205, 0.114, 0.54 * seat);
        }
        if (mat === 'cast' && y < 0) fade(0.64, 0.65, 0.69);
      } else if (pole === 'boar_spear') {
        if (mat === 'bronzed') {
          // The snouts and the raised brows take the polish. Tarnish settles
          // against the crossed leather and behind each cast jaw.
          const muzzle = smooth(0.371, 0.47, Math.abs(x));
          const brow = bell((y - 0.883) / 0.029) * smooth(0.085, 0.112, Math.abs(z));
          const throat = smooth(0.242, 0.09, Math.abs(x)) * smooth(0.91, 0.79, y);
          const rub = y > 0 ? Math.max(muzzle, brow) : smooth(0.094, 0.104, radius);
          fade(0.71 + 0.26 * rub, 0.75 + 0.23 * rub, 0.82 + 0.16 * rub);
          if (y > 0) tint(0.061, 0.032, 0.016, 0.52 * throat);
        }
        if (mat === 'wood') fade(0.82, 0.88, 0.97);
        if (mat === 'rawhide' && Math.abs(x) < 0.2) {
          const edge = smooth(0.24, 0.79, slope) * smooth(0.074, 0.084, radius);
          fade(0.78, 0.84, 0.87);
          tint(0.395, 0.129, 0.054, 0.34 * edge);
        }
        if (mat === 'keen' && y > 0.93) fade(0.86, 0.81, 0.79);
      } else if (pole === 'long_spear') {
        if (mat === 'linen' && y > 1) {
          // The eight rays are sewn on both sides in the same cloth slot.
          // Keep the star ivory even where its last ray meets the split.
          const star = smooth(0.62, 0.92, r) * smooth(0.49, 0.72, g);
          const navy = smooth(0.115, 0.043, r) * (1 - wet);
          const cuff = smooth(0.177, 0.048, x);
          saltLip();
          fade(1 - 0.25 * navy, 1 - 0.15 * navy, 1 + 0.14 * navy);
          fade(1 - 0.37 * cuff * (1 - star));
          tint(0.93, 0.79, 0.57, 0.76 * star);
        }
        if (mat === 'wood') {
          const burnish = smooth(0.034, 0.053, Math.abs(z));
          tint(0.076, 0.06, 0.054, 0.26 * burnish);
        }
        if (mat === 'rawhide') fade(0.75 + 0.25 * smooth(0.056, 0.064, radius));
        if (mat === 'cast' && y < -0.8) {
          const flute = smooth(0.146, 0.123, radius);
          fade(1 - 0.51 * flute);
        }
        if (mat === 'steel') {
          const point = smooth(1.942, 2.11, y);
          fade(0.71 + 0.16 * point, 0.74 + 0.16 * point, 0.86 + 0.16 * point);
        }
      } else if (pole === 'hook_spear') {
        if (mat === 'steel') {
          const socket = bell((y - 1.23) / 0.133) * bell((x + 0.025) / 0.16);
          const hook = smooth(-0.218, -0.459, x);
          const polish = smooth(0.18, 0.53, g);
          fade(0.77, 0.8, 0.91);
          tint(0.077, 0.058, 0.044, 0.57 * socket * (1 - wet));
          tint(0.52, 0.54, 0.56, 0.32 * hook * polish);
          saltLip();
        }
        if (mat === 'lacquer') fade(0.89, 0.85, 0.74);
        if (mat === 'shell') fade(0.82, 0.81, 0.79);
        if (mat === 'inlay' && y < 0.85) {
          const lip = smooth(0.072, 0.085, radius);
          fade(0.39 + 0.56 * lip, 0.37 + 0.51 * lip, 0.4 + 0.48 * lip);
        }
        // The two gem cutters use the same green radial strokes. On the
        // hook they belong to the amber iris, well above the copper scales.
        if (mat === 'inlay' && y > 1) tint(0.43, 0.149, 0.013, 0.77);
      } else if (pole === 'trident') {
        if (mat === 'inlay' && y < 0.5) {
          const lip = smooth(0.064, 0.076, radius);
          fade(0.45 + 0.39 * lip, 0.38 + 0.41 * lip, 0.5 + 0.43 * lip);
        }
        if (mat === 'cast') {
          const dark = smooth(0.055, 0.013, Math.abs(z)) * smooth(0.55, 0.73, y);
          fade(0.79 - 0.28 * dark, 0.79 - 0.22 * dark, 0.89 - 0.25 * dark);
        }
        if (mat === 'keen' && y > 0.88) {
          const tine = smooth(0.08, 0.19, Math.abs(x));
          const brass = smooth(0.026, 0.19, r - b);
          fade(1 - 0.31 * brass * tine, 1 - 0.28 * brass * tine, 1 - 0.14 * brass * tine);
          saltLip();
        }
        if (mat === 'bronzed') fade(0.82, 0.84, 0.9);
        if (mat === 'resin' && r < 0.3) fade(0.87, 0.72, 0.7);
      }
      clr[j] = clamp(r);
      clr[j + 1] = clamp(g);
      clr[j + 2] = clamp(b);
    }
}
