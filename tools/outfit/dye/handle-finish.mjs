import { lerp } from '../sculpt.mjs';
import { bell, clamp, smooth } from '../arsenal/craft.mjs';

// The sculpt already carries the salt stain, torn lip and dark inner wall.
// Retain these values in linear RGB. The shared tiles supply the fine grain.
const samples = new Set(['crowbar_d4', 'cane_d4', 'telescopic_baton_d4', 'iron_hammer_d1']);
const families = new Set([
  'iron_hammer',
  'claw_hammer',
  'pick_hammer',
  'mallet',
  'baseball_bat',
  'crowbar',
  'cane',
  'telescopic_baton',
]);

export const handleNotes = {
  iron_hammer: {
    surface: '击面与锤腹共用锻铁底色，棱角和撞痕局部磨亮。桦木颈在箍下压暗，',
    preserve: '保留船锚、铜夹、红皮柄与腕绳。',
  },
  claw_hammer: {
    surface: '圆击面和拔钉爪尖磨亮，爪内可见青黑暗纹。深蓝漆柄沿凸棱磨浅，',
    preserve: '保留银龙、箍纹和尾珠。',
  },
  pick_hammer: { surface: '鲸背呈旧铁色，角根泛黄，尖端磨白。', preserve: '保留蓝眼、鳃线、皮柄铜片与尾端击面。' },
  mallet: {
    surface: '木纹沿槌身横走，铁箍下积色，端面露出年轮与径向裂痕。',
    preserve: '保留三道铆箍、螺饰和缠绳。',
  },
  baseball_bat: {
    surface: '梣木纹随劈口延伸，背面撞痕磨薄红漆。',
    preserve: '保留白星、两道红带、皮缠柄与柄底圆头。',
  },
  crowbar: {
    surface: '杆棱红漆磨薄，弯头和扁楔露出锻铁，裂口内壁呈青黑色。',
    preserve: '保留双趾、罗盘铜套、牙坠和缝线。',
  },
  cane: {
    surface: '乌木顺着杖身分出浅色翻边，象牙凹处泛黄，银套口积色。',
    preserve: '保留卷须、眼睛、吸盘和杖脚。',
  },
  telescopic_baton: {
    surface: '银管接缝积油，凸脊磨亮，凹槽留青黑色。',
    preserve: '保留铜箍、顶球、蓝皮柄、交叉金线和星纹尾石。',
  },
};

export const handleViews = {
  baseball_bat: {
    pose: -0.22,
    details: [
      ['白星与木纹', -0.08, 1.004, 0.592, -0.23, -0.09, -0.39],
      ['红漆与击痕', -0.08, 1.344, 0.545, 2.62, 0.18, -0.31],
    ],
  },
  claw_hammer: {
    pose: 0.26,
    details: [
      ['拔钉爪与龙纹', 0.167, 0.822, 0.648, -0.22, 0.12, 0.13],
      ['圆击面与锤颈', -0.284, 0.676, 0.602, 0.67, -0.07, -0.14],
    ],
  },
  pick_hammer: {
    front: Math.PI / 2,
    side: 0,
    pose: -0.22,
    details: [
      ['鲸眼与背脊', -0.076, 1.001, 0.629, -0.17, 0.13, -0.08],
      ['独角与角根', -0.763, 0.965, 0.459, 0.43, -0.07, -0.53],
    ],
  },
  mallet: {
    pose: 0.31,
    details: [
      ['槌身与铁箍', 0.04, 0.925, 0.7, -0.13, 0.11, -0.09],
      ['端面与年轮', -0.475, 0.902, 0.664, 1.044, -0.13, -0.17],
    ],
  },
};

export function handles({ id, p, clr, parts }) {
  const type = id.replace(/_d[1-4]$/, '');
  if (id === type || !families.has(type) || samples.has(id)) return;
  for (const [mat, ix] of parts)
    for (const i of new Set(ix)) {
      const j = 3 * i,
        x = p[j] + 0.08,
        y = p[j + 1],
        z = p[j + 2];
      const ax = Math.abs(x),
        az = Math.abs(z),
        angle = Math.atan2(x, z);
      let r = clr[j],
        g = clr[j + 1],
        b = clr[j + 2];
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
      const salt = smooth(0.003, 0.04, Math.min(g - r, b - r));
      const rub = 0.5 + 0.3 * Math.sin(32 * x + 53 * y - 19 * z) + 0.2 * Math.cos(73 * z + 27 * y);
      if (type === 'iron_hammer') {
        // The shared forge pass restores the same strike and birch as
        // the unbroken head. Retain the nacre only within the raised folds.
        if (mat === 'cast') fade(1, 1 - 0.24 * salt, 1 - 0.23 * salt);
      } else if (type === 'claw_hammer') {
        if (mat === 'steel' && x < -0.276) {
          const face = smooth(-0.305, -0.396, x);
          const strike = face * bell(Math.hypot(y - 0.754, z) / 0.117);
          tint(0.095, 0.094, 0.093, 0.68 * face);
          tint(0.354, 0.328, 0.28, strike * (0.46 + 0.29 * rub));
        } else if (mat === 'steel' && y > 0.55) {
          const toe = smooth(0.483, 0.594, x);
          const crown = smooth(0.84, 0.943, y) * smooth(0.237, 0.131, x);
          tint(0.113, 0.121, 0.137, crown * rub * 0.54 * (1 - salt));
          tint(0.259, 0.256, 0.231, toe * (0.38 + 0.32 * rub));
          if (x > 0.14) fade(1, 1 - 0.26 * salt, 1 - 0.24 * salt);
        } else if (mat === 'lacquer') {
          const high = smooth(0.65, -0.52, Math.cos(angle * 14));
          const palm = bell((y - 0.064) / 0.275);
          tint(0.077, 0.084, 0.103, high * palm * (0.13 + 0.28 * rub));
        } else if (mat === 'resin') fade(0.8, 0.61, 0.66);
      } else if (type === 'pick_hammer') {
        if (mat === 'coal') {
          const top = smooth(1.031, 1.147, y) * smooth(-0.09, -0.178, x);
          tint(0.184, 0.154, 0.117, top * rub * 0.46);
          tint(0.127, 0.119, 0.11, smooth(0.267, 0.363, x) * 0.63);
          fade(1, 1 - 0.29 * salt, 1 - 0.25 * salt);
        } else if (mat === 'shell') {
          const root = smooth(-0.723, -0.495, x);
          tint(0.217, 0.122, 0.046, root * (0.37 + 0.24 * rub));
          tint(0.822, 0.66, 0.41, smooth(-0.762, -0.963, x) * 0.33);
        } else if (mat === 'rawhide' && y < 0.79) {
          const oil = bell((y - 0.146) / 0.264);
          fade(0.95 - 0.19 * oil, 0.87 - 0.18 * oil, 0.81 - 0.18 * oil);
        } else if ((mat === 'bronzed' || mat === 'keen') && y < 0.823) fade(0.7, 0.63, 0.57);
        else if (mat === 'resin') fade(0.79, 0.48, 0.52);
      } else if (type === 'mallet') {
        const hoop = Math.min(ax, Math.abs(ax - 0.334));
        if (mat === 'wood' && y > 0.572) {
          const stain = smooth(0.092, 0.046, hoop);
          const end = smooth(0.431, 0.48, ax);
          const press = end * bell(Math.hypot(y - 0.899, z) / 0.178);
          // Keep the cut rings and radial cracks darker than the end grain.
          fade(0.96 - 0.34 * stain, 0.89 - 0.38 * stain, 0.83 - 0.36 * stain);
          tint(0.46, 0.225, 0.074, press * smooth(0.103, 0.26, r) * 0.51);
          fade(1, 1 - 0.21 * salt, 1 - 0.18 * salt);
        } else if (mat === 'wood') fade(0.84, 0.82, 0.78);
        else if (mat === 'cast') tint(0.152, 0.139, 0.121, smooth(0.024, 0.046, hoop) * rub * 0.38);
        else if (y > 0.572 && (mat === 'bronzed' || mat === 'steel')) fade(0.72, 0.69, 0.63);
      } else if (type === 'baseball_bat') {
        const strike = bell((y - 1.332) / 0.211) * smooth(0.016, -0.135, z);
        if (mat === 'wood') {
          const cuff = bell((y - 0.277) / 0.109) + bell((y + 0.238) / 0.05);
          fade(0.92 - 0.36 * cuff, 0.86 - 0.41 * cuff, 0.8 - 0.37 * cuff);
          tint(0.331, 0.139, 0.037, strike * smooth(0.101, 0.499, r) * (0.27 + 0.42 * rub));
        } else if (mat === 'lacquer') {
          fade(0.79, 0.81, 0.85);
          tint(0.472, 0.246, 0.073, strike * smooth(0.4, 0.87, rub) * 0.7);
        } else if (mat === 'bronzed') fade(0.73, 0.66, 0.62);
      } else if (type === 'crowbar') {
        if (mat === 'lacquer') {
          const corner = smooth(-0.62, -0.988, Math.cos(6 * angle)) * smooth(1.2, 1.149, y);
          const dull = bell((y - 0.263) / 0.093) + bell((y - 0.841) / 0.082);
          fade(0.79 - 0.25 * dull, 0.78 - 0.23 * dull, 0.74 - 0.17 * dull);
          tint(0.131, 0.081, 0.05, corner * (0.32 + 0.46 * rub));
        } else if (mat === 'cast' || mat === 'steel') {
          const wedge = smooth(-0.288, -0.461, x) + smooth(-0.376, -0.592, y);
          const elbow = smooth(1.221, 1.375, y) * smooth(0.037, -0.119, x);
          tint(0.286, 0.259, 0.224, wedge * (0.36 + 0.39 * rub));
          tint(0.231, 0.205, 0.174, elbow * (1 - salt) * rub * 0.57);
        }
      } else if (type === 'cane') {
        if (mat === 'steel') {
          const mouth = bell((y - 0.865) / 0.024) + bell((y + 0.55) / 0.026);
          tint(0.074, 0.059, 0.048, mouth * (0.33 + 0.45 * rub));
          tint(0.338, 0.298, 0.251, smooth(-0.71, -0.757, y) * 0.51);
        }
      } else if (type === 'telescopic_baton') {
        if (mat === 'steel' && y > 0.295) {
          const rim = Math.min(...[0.579, 0.869, 1.138, 1.383].map((h) => Math.abs(h - y)));
          const oil = smooth(0.068, 0.017, rim);
          const silver = 0.24 * r + 0.56 * g + 0.2 * b;
          tint(1.04 * silver, 1.02 * silver, 0.965 * silver, 0.79 * (1 - salt));
          fade(0.91 - 0.42 * oil);
        } else if (mat === 'resin') fade(0.42, 0.46, 0.76);
        else if (mat === 'steel' && y < 0) fade(0.59, 0.61, 0.69);
        else if (mat === 'bronzed' || mat === 'keen') fade(0.8, 0.76, 0.7);
      }
      clr[j] = clamp(r);
      clr[j + 1] = clamp(g);
      clr[j + 2] = clamp(b);
    }
}
