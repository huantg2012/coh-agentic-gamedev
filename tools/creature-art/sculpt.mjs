// Second pass over the existing authored rigs. Keeper-scale units for the
// bipeds, world units for animals. Never infer design art from these meshes.
import {
  rest,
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
} from './surfaces.mjs';
import { animal } from './wildlife.mjs';

const apron = /^Bearer(Skirt|Hem|Scrim|Tar|Rivet)$/;
const vestment = /^(SeaCloth|Vestment|Fray|Lining|Velvet|Shade)$/;
const flesh = /^(Skin|Claw|BearerSkin|BearerNail)$/;
const pack = /^(Drum|Wake|Lashing|Harness)$/;
const crown = /^(Pneuma|Resonator|Pendulum|Chime|Tongue)/;
const visor = /^(Mask|LeftValve|RightValve|Eye)$/;
const wave = (a, b) =>
  sin(a * 39 + b * 20) * 0.45 + sin(a * 77 - b * 21) * 0.26 + sin(a * 15 + b * 14) * 0.29;

function worker(id, mat, rig) {
  const diver = id === 'diver',
    kiln = id === 'stoker';
  const cloth = apron.test(mat);
  const shoulder = kiln || diver;
  function shape(x, y, z, bone) {
    let X = x,
      Y = y,
      Z = z;
    if (cloth && y < 1.31) {
      const t = smooth(1.31, 0.57, y),
        f = 1 + t * (diver ? 0.07 : kiln ? 0.23 : 0.17);
      X *= f;
      Z = 0.09 + (z - 0.09) * (1 + 0.103 * t);
      Y += 0.014 * t * wave(x, z);
    }
    if (pack.test(bone)) {
      if (diver) {
        // Stack the four oyster lips over the high shoulder. Each layer
        // projects further out as it travels aft, beyond the diving hood.
        const h = smooth(1.4, 2.42, y),
          d = smooth(0.02, -0.71, z);
        X = x + 0.37 * h - 0.26 * d + 0.071 * sin(y * 7 + z * 5) * d;
        Y = y + 0.068 * x * (0.6 + h) - 0.072 * h - 0.16 * d + 0.039 * h * wave(x, z);
        Z = z - 0.046 * d + 0.056 * h * sin(10 * x + 3 * y);
      } else if (kiln) {
        const h = smooth(1.57, 2.41, y);
        X = 1.12 * x - 0.073 * h + 0.034 * sin(6 * z) * h;
        Y = y + 0.062 * x * h + 0.043 * h * wave(x, z);
        Z = 0.05 + (z - 0.05) * 1.12;
      } else {
        X = x + 0.135 * smooth(1.25, 1.86, y);
        Z = z - 0.045 * smooth(1.25, 1.86, y);
      }
    }
    if (shoulder && /^(Upper|Fore|Palm|Index|Little|Thumb|Ring|Middle)/.test(bone)) {
      const side = bone.slice(-1);
      const upper = rig['Upper' + side].at,
        elbow = rig['Fore' + side].at,
        wrist = rig['Palm' + side].at;
      const a = y > elbow[1] ? upper : elbow,
        b = y > elbow[1] ? elbow : wrist;
      const t = clamp((y - a[1]) / (b[1] - a[1]));
      let cx = mix(a[0], b[0], t),
        cz = mix(a[2], b[2], t);
      const hand = smooth(wrist[1] + 0.04, wrist[1] - 0.15, y);
      const r = hypot(x - cx, z - cz);
      const thick =
        (kiln ? 0.4 : 0.182) *
        smooth(0.3, 0.14, r) *
        smooth(upper[1] + 0.085, upper[1] - 0.1, y) *
        (1 + 0.3 * sin(t * 3));
      X += (x - cx) * thick * (1 - 0.19 * hand);
      Z += (z - cz) * thick * (1 - 0.52 * hand);
      Y += 0.022 * hand;
    }
    if (shoulder && /^(Palm|Index|Little|Thumb|Ring|Middle)/.test(bone)) {
      const axis = rig[bone].at;
      X += 0.17 * (x - axis[0]);
      Z += 0.19 * (z - axis[2]);
    }
    if (shoulder && /^(Thigh|Shin)/.test(bone)) {
      const mid = rig[bone].at,
        low = rig[(bone.startsWith('Shin') ? 'Foot' : 'Shin') + bone.slice(-1)].at;
      const t = clamp((y - mid[1]) / (low[1] - mid[1]));
      const f = (diver ? 0.094 : 0.16) * sin(t * 3.14);
      X += f * (x - mix(mid[0], low[0], t));
      Z += f * (z - mix(mid[2], low[2], t));
    }
    return [X, Y, Z];
  }
  function paint(x, y, z, bone, c) {
    const dust = wave(x + z * 0.6, y);
    if (cloth)
      return tone(
        scale(c, diver ? [0.64, 0.56, 0.51] : kiln ? [0.47, 0.38, 0.36] : [0.76, 0.76, 0.71]),
        (0.68 + 0.29 * smooth(0.1, 0.98, y)) * (1 + 0.19 * dust),
      );
    if (flesh.test(mat))
      return tone(
        scale(c, diver ? [0.91, 0.81, 0.72] : kiln ? [0.75, 0.56, 0.47] : [0.89, 0.91, 0.87]),
        0.8 + 0.2 * dust + 0.11 * smooth(0.4, 1.67, y),
      );
    if (mat === 'Cinder/Brick') {
      const soot = 0.84 - 0.54 * smooth(2, 2.42, y) + 0.145 * dust;
      return tone(scale(c, [1.05, 0.81, 0.68]), soot);
    }
    if (mat === 'Cinder/Twill') return tone(scale(c, [0.78, 0.56, 0.43]), 0.68 + 0.25 * dust);
    if (mat === 'Cinder/Slip') return tone(c, 0.79 + 0.27 * dust);
    if (mat === 'Basin/Nacre') {
      const glaze = sin(96 * y + 9 * x + 4 * sin(x * 7 + z * 10));
      return tone(scale(c, [0.88, 0.89, 0.86]), 0.68 + 0.18 * glaze + 0.22 * dust + 0.18 * smooth(2, 2.3, y));
    }
    if (mat === 'Basin/Verdigris') return scale(c, [1, 0.73, 0.63]);
    if (mat === 'Basin/Tide') return tone(scale(c, [0.88, 0.8, 0.71]), 0.91 + 0.23 * dust);
    if (mat === 'BearerCopper') return scale(c, [0.91, 0.84, 0.71]);
    if (mat === 'BearerRope') return tone(c, 0.94 + 0.21 * dust);
    return c;
  }
  return { shape, paint };
}

function priest(id, mat) {
  const singer = id === 'cantor',
    wind = id === 'reader';
  const linen = vestment.test(mat);
  const clothColor = singer ? [0.43, 0.53, 0.82] : wind ? [0.46, 0.49, 0.58] : [0.71, 0.65, 0.61];
  function shape(x, y, z, bone) {
    const face = visor.test(bone),
      fan = crown.test(bone);

    let X = x,
      Y = y,
      Z = z;
    if (fan) {
      if (singer) {
        const k = smooth(1.76, 2.83, y),
          a = abs(x);
        X = 0.76 * x + 0.023 * sin(7 * y) * k;
        Y = y - 0.17 * k * k + 0.134 * smooth(0.07, 0.43, a) * k - 0.019 * sin(32 * x) * k;
        Z = z - 0.056 * k + 0.041 * k * cos(10 * x);
      } else if (wind) {
        X = 0.115 + (x - 0.115) * 0.88;
        Y = y + 0.018 * x;
      } else {
        X = x + 0.094 * smooth(0, 0.75, x);
        Y = y + 0.063 * smooth(1.25, 2, y) + 0.074 * x;
        Z = z - 0.094 * x;
      }
    } else if (face) {
      const h = smooth(1.86, 2.24, y);
      X = -0.114 + (x + 0.114) * (singer ? 0.81 : wind ? 0.88 : 0.98);
      if (wind) {
        Y = y - 0.099 * smooth(2.04, 1.67, y);
        Z = z + 0.044 * smooth(2.03, 1.71, y);
      }
      if (singer) {
        Y = y + 0.06 * h;
        Z = z + 0.024 * h;
      }
    } else if (
      linen ||
      mat === 'Basin/Flax' ||
      mat === 'Basin/Tide' ||
      mat === 'Cinder/Twill' ||
      mat === 'Basin/Verdigris'
    ) {
      const f = (singer ? 0.245 : wind ? 0.2 : 0.1) * smooth(1.86, 0.4, y) * smooth(0.08, 0.6, abs(x));
      X = x * (1 - f);
      Z = z * (1 - 0.08 * smooth(0.86, 0.08, y));
      if (mat === 'Cinder/Twill' && y < 1.45) {
        const tail = smooth(1.45, 0.38, y);
        X += 0.19 * tail * y + 0.061 * tail * sin(9 * y + z);
        Z += 0.069 * tail;
      }
    }

    return [X, Y, Z];
  }
  function paint(x, y, z, bone, c) {
    const noise = wave(x + z * 0.6, y);
    if (linen) {
      const groove = sin((x + 0.21 * z) * 36 + sin(y * 6) + z * 8) + 0.34 * sin(z * 35 + y * 27);
      const dark = 0.81 + 0.19 * groove + 0.16 * noise;
      const base = scale(c, clothColor);
      const hem = mat === 'Fray' ? 0.16 : 0.04;
      return tone(blend(base, pigment(singer ? 0x6c6878 : wind ? 0x585255 : 0x71645b), hem), dark);
    }
    if (flesh.test(mat)) return tone(scale(c, [0.83, 0.79, 0.74]), 0.92 + 0.16 * noise);
    if (singer) {
      if (visor.test(bone)) {
        if (mat === 'ChoirPearl') return c;
        return tone(scale(c, [0.33, 0.31, 0.47]), 0.68 + 0.27 * noise);
      }
      if (crown.test(bone)) {
        const rim = smooth(0.5, 0.99, hypot(1.31 * x, y - 1.71));
        return tone(
          scale(c, [0.82, 0.74, 0.89]),
          0.29 + 0.19 * rim + 0.153 * noise + 0.114 * cos(65 * y + 14 * x),
        );
      }
      if (mat === 'Basin/Tide') return tone(scale(c, [0.63, 0.77, 0.9]), 0.66 + 0.14 * noise);
    } else if (wind) {
      if (crown.test(bone) && mat === 'Cinder/Slip') {
        return tone(
          scale(c, [0.54, 0.44, 0.41]),
          0.61 + 0.18 * noise + 0.48 * smooth(0.6, 1.1, hypot(x - 0.13, y - 2.18)),
        );
      }
      if (mat === 'Cinder/Twill') return tone(scale(c, [0.58, 0.39, 0.31]), 0.55 + 0.18 * noise);
    } else {
      if (mat === 'Bone' || mat === 'Ivory' || mat === 'Fossil') {
        const base = visor.test(bone) ? 0.87 : 0.43 + 0.48 * smooth(0.12, 0.88, x);
        return tone(scale(c, [1, 0.94, 0.84]), base + 0.18 * noise);
      }
    }
    return c;
  }
  return { shape, paint };
}

export function refine(key, doc) {
  const rig = rest(doc);
  const wildlife = /remnants|beasts/.test(key);
  if (wildlife) return animal(key, doc);
  const id = key.split('/')[1];
  const biped = ['bearer', 'stoker', 'diver'].includes(id) ? worker : priest;
  // Scale in the parent of the animated bones to keep the eye light, sleeves,
  // stride lengths on XZ, and the ground contact solver in register.
  if (id === 'cantor' || id === 'reader') {
    const root = doc.g.nodes[doc.g.scenes[0].nodes[0]];
    root.scale = [1, id === 'cantor' ? 1.122 : 1.097, 1];
  }
  const names = doc.g.skins[0].joints.map((j) => doc.g.nodes[j].name);
  const edits = new Map();
  for (const mesh of doc.g.meshes)
    for (const prim of mesh.primitives) {
      const material = doc.g.materials[prim.material];
      const mat = material.name;
      const a = Object.fromEntries(Object.entries(prim.attributes).map(([name, k]) => [name, doc.get(k)]));
      const { shape, paint } = biped(id, mat, rig);
      sculpt(a, shape, paint, names);
      if (!mesh.name.startsWith('Crystal')) edits.set(mat, shape);
      if (mat === 'BearerLumen' && id === 'stoker') {
        material.emissiveFactor = [1, 0.081, 0.002];
        material.pbrMetallicRoughness.baseColorFactor = [1, 0.15, 0.019, 1];
        material.extensions.KHR_materials_emissive_strength.emissiveStrength = 4.08;
      }
      if (mat === 'ChoirPearl' && id === 'cantor')
        material.extensions.KHR_materials_emissive_strength.emissiveStrength = 3.6;
      if (mat === 'Amber') material.extensions.KHR_materials_emissive_strength.emissiveStrength = 1.95;
      if (mat === 'Bone') material.emissiveFactor = [0.67, 0.38, 0.17];
    }
  return (name, material, a, indices) => {
    if (name.startsWith('Crystal')) return indices;
    const detail = relief(rig);
    if (biped === worker) panels(detail, id, material, edits.get(material));
    else trains(detail, id, material, edits.get(material), rig);
    return detail.append(a, indices);
  };
}

// Splayed, torn layers shade the layer beneath. Each strip is bound to the
// waist, the apron hinge and the corresponding free corner of the old rig.
function panels({ grid, cord }, id, mat, shape) {
  const diver = id === 'diver',
    kiln = id === 'stoker';
  if (mat === 'BearerSkirt') {
    const count = kiln ? 13 : diver ? 11 : 14;
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < count; i++) {
        const s = i + layer * 1.83;
        const centre = (tau * (i + layer * 0.41)) / count + 0.029 * sin(5 * s);
        if (kiln && cos(centre) > 0.73) continue;
        const split = diver ? 0.163 : 0.178;
        const top = 1.28 - layer * split + 0.023 * sin(s * 7);
        const bottom = top - 0.29 - 0.045 * sin(s * 5.7) - 0.067 * (layer === 2 ? 1 : 0);
        grid(
          8,
          5,
          (u, v, j) => {
            const tear = 0.019 * sin(170 * s + j * 21) + 0.089 * (j === Math.floor((88 * s) % 9) ? 1 : 0);
            const a = centre + (u - 0.5) * (tau / count) * 1.22 + 0.13 * v + 0.031 * sin(v * 4 + s * 4);
            const y = mix(top, bottom, v) + (0.073 * (u - 0.5) * cos(s * 7.3) + tear) * v ** 4;
            const d = smooth(1.36, 0.41, y);
            const fold = sin(u * 8 + v * 1.4 + s * 6.2);
            const r =
              0.225 + 0.133 * d + 0.012 * fold + 0.033 * v * v - 0.016 * layer + 0.01 * cos(3 * s) + 0.012;
            const tag = sin(a) > 0 ? 'L' : 'R';
            const joint = (cos(a) > 0.1 ? 'Apron' : 'Train') + tag;
            const corner = smooth(0.93, 0.49, y),
              root = smooth(1.08, 1.27, y);
            const w = {
              Pelvis: root,
              [joint]: (1 - root) * (1 - corner),
              ['Edge' + joint]: (1 - root) * corner,
            };
            const h = shape(sin(a) * r, y, 0.078 + cos(a) * r, joint);
            const dye = diver ? 0x837361 : kiln ? 0x72645d : 0xad9f8f;
            const rim = 0.19 * (j === 0 || j === 8 ? 1 : 0) + 0.33 * (v === 1 ? 1 : 0);
            return [
              h,
              pigment(dye, (0.39 + 0.48 * v + 0.13 * fold + rim) * (0.81 + 0.2 * cos(12 * s))),
              w,
              [u * 0.57 + s, v * 0.86],
            ];
          },
          true,
        );
      }
  }
  if (mat === 'Basin/Nacre') {
    shoulderValves(grid, cord);
  }
  if (mat === 'Basin/Verdigris') {
    // Broader tapered spokes keep the perforated diving gate legible at LOD 1.
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      cord(3, 5, (t) => {
        const r = 0.027 + 0.106 * t;
        return [
          [
            -0.114 + cos(a) * r,
            1.646 + sin(a) * r,
            0.768 - 0.006 * t + cos(a) * r * 0.074 + sin(a) * r * 0.091,
          ],
          0.0038 + 0.0026 * t,
          pigment(0xa16937, 0.62 + 0.36 * t),
          'Mask',
        ];
      });
    }
  }
  if (kiln && mat === 'Cinder/Brick') {
    // Flakes of fired clay hanging from the two forearms.
    for (const side of [1, -1])
      for (let i = 0; i < 5; i++) {
        const left = side === 1,
          tag = left ? 'ForeL' : 'ForeR';
        const a = left ? [0.35, 1.28, 0.14] : [-0.42, 1.22, 0.27];
        const b = left ? [0.42, 0.92, 0.34] : [-0.53, 0.78, 0.47];
        grid(
          6,
          4,
          (u, v) => {
            const t = 0.035 + i * 0.155 + v * (0.25 + 0.044 * cos(i * 3));
            const angle = side * (0.17 + 1.6 * u + 0.11 * sin(3 * i));
            const r = (0.096 - 0.042 * t) * (0.99 + 0.32 * v * v + 0.19 * sin(3 * t) + 0.043 * cos(24 * u));
            const q = shape(
              mix(a[0], b[0], t) + sin(angle) * r,
              mix(a[1], b[1], t) - 0.052 * sin(u * 3.14) * v * v,
              mix(a[2], b[2], t) + cos(angle) * r,
              tag,
            );
            return [q, pigment(v > 0.88 ? 0xc47d46 : 0x8e472a, 0.47 + 0.51 * v + 0.1 * sin(u * 19)), tag];
          },
          left,
        );
      }
  }
  if (id === 'bearer' && mat === 'BearerHem') {
    // Fine cloth strips trailing from the bottom of the crystal canister.
    for (let j = 0; j < 11; j++) {
      const a = -0.77 + j * 0.27;
      grid(2, 8, (u, t) => {
        const r = 0.223 + 0.078 * t;
        const x = 0.18 + r * sin(a) + 0.032 * (u - 0.5) * (0.83 + 0.47 * sin(5 * j)) + 0.018 * sin(7 * t + j);
        const y = 1.44 - t * (0.28 + 0.22 * cos(11 * j) + 0.16) + 0.026 * sin(j + u * 11) * t ** 4;
        const z = -0.26 - r * cos(a) + 0.037 * t;
        return [
          shape(x, y, z, 'Drum'),
          pigment(0x967655, 0.83 - 0.46 * t),
          { Drum: 1 - t * 0.51, Wake: t * 0.51 },
        ];
      });
    }
  }
}

// Long pinched folds are separate strips with an exposed rolled edge. Use
// the existing train/hem weights so a walk opens the same slit as the lining.
function trains({ grid, cord }, id, mat, shape, rig) {
  const singer = id === 'cantor',
    wind = id === 'reader';
  if (mat === 'Chain') {
    for (let i = 1; i <= 4; i++) {
      const s = 'Pendulum' + i,
        e = 'Chime' + i;
      const a = rig[s].at,
        b = rig[e].at;
      cord(8, 5, (t) => {
        const p = blend(a, b, t);
        return [
          shape(...p, s),
          0.0055 + 0.0017 * cos(8 * t * tau),
          pigment(0xc28b47, 0.86 + 0.48 * sin(8 * t * tau)),
          s,
        ];
      });
    }
  }
  if (mat === 'Vestment') {
    const n = wind ? 17 : 16;
    for (let j = 0; j < n; j++) {
      const phi = (j * tau) / n + 0.07 * sin(11 * j);
      const upper = 1.55 + 0.17 * sin(j * 7.23);
      const shade = wind ? 0x454353 : singer ? 0x484466 : 0x51494c;
      grid(
        6,
        13,
        (u, v) => {
          const a = phi + (u - 0.5) * 0.49 + 0.245 * sin(v * 3.5 + phi) + 0.093 * v * cos(4 * j);
          const fold = sin(6.4 * u + 1.17 * v + j) + 0.31 * sin(13 * u - 3 * v + j);
          const tear =
            0.039 * sin(17 * u + 17 * j) + 0.061 * sin(j * 3.6) * sin(4 * u) + 0.078 * sin(2.4 * j);
          const y = max(0.009, mix(upper, 0.068, v) + tear * pow(v, 5) + 0.13 * sin(10 * j) ** 2 * v * v);
          const train = clamp(-cos(a));
          const r = 0.21 + 0.109 * v + 0.059 * sin(3 * v) + (0.15 + 0.41 * train) * pow(v, 3) + 0.021 * fold;
          const tag = sin(a) > 0 ? 'L' : 'R';
          const leg = 'Skirt' + tag,
            end = (train > 0.45 ? 'Train' : 'Hem') + tag;
          const top = smooth(1, 1.52, y),
            low = smooth(0.72, 0.19, y);
          const q = shape(-0.047 * (1 - v) + sin(a) * r, y, 0.068 + cos(a) * r + 0.057 * (1 - v), leg);
          const stripe = smooth(0.17, 0, u) + smooth(0.91, 1, u);
          const dye = blend(
            pigment(shade),
            pigment(singer ? 0x867193 : wind ? 0x875c4d : 0x867661),
            stripe * 0.56,
          );
          return [
            q,
            tone(dye, 0.84 + 0.25 * fold + 0.14 * sin(30 * u + phi) + 0.18 * v),
            { Chest: top, [leg]: 1 - top - low, [end]: low },
            [u * 0.52 + j, v * 2.41],
          ];
        },
        true,
      );
    }
  }
  if (wind && mat === 'Cinder/Twill') {
    for (let i = 0; i < 3; i++) {
      grid(
        4,
        16,
        (u, t) => {
          const y = 1.62 - t * (0.94 + 0.103 * i) + t ** 5 * 0.048 * sin(16 * u + i);
          const w = (0.078 - 0.01 * i) * (0.92 - 0.45 * t);
          const x =
            -0.129 + 0.069 * i + (0.14 + 0.17 * i) * t + 0.119 * sin(t * 6 - i * 0.97) * t + w * (u - 0.5);
          const z = 0.47 + 0.102 * sin(t * 3 + i * 0.81) + 0.086 * t + 0.012 * cos(u * 7 + i + t * 4);
          const f = smooth(1.5, 0.87, y);
          return [
            [x, y, z],
            pigment(u > 0.9 ? 0x824226 : 0x66221a, 0.68 + 0.24 * cos(8 * u + 7 * t) + 0.13 * sin(57 * t)),
            { Chest: 1 - f, SkirtL: f },
            [u * 0.23, t * 3 + i],
          ];
        },
        true,
      );
    }
  }
  if (mat === 'SeaCloth') overskirts(grid, singer, wind);
  if (singer && mat === 'Basin/Flax') {
    // Ochre waist knot and asymmetric loops across dark silk.
    for (let i = 0; i < 6; i++)
      cord(16, 4, (t) => {
        const a = (t - 0.5) * 2.83;
        const y = 1.456 - 0.033 * i - 0.092 * cos(a) + 0.046 * sin(3 * a + i * 0.9);
        const q = shape(0.364 * sin(a), y, 0.097 + 0.371 * cos(a), 'Spine');
        return [
          q,
          i === 1 ? 0.009 : 0.0048,
          pigment(0x836039, 0.85 + 0.21 * sin(34 * t + i)),
          { Pelvis: 0.7, Spine: 0.3 },
        ];
      });
  }
}

// Downstream lips seen edge-on in the side design. The roots wrap the back
// drum while the outer edges peel away and overlap the next shell.
function shoulderValves(grid, cord) {
  for (let j = 0; j < 3; j++) {
    function point(t, u) {
      const f = 0.98 - 0.071 * j;
      const scallop = 0.038 * sin(u * 22 + 4 * j) + 0.025 * sin(51 * u + j) + 0.009 * cos(u * 113 + j);
      const y = 1.485 + (0.705 - 0.156 * j) * t + 0.139 * sin(t * 2.8) - 0.23 * u * u * t + scallop * t * t;
      const z = -0.095 - 0.12 * j - 0.331 * t + 0.263 * t * u - 0.024 * sin(t * 13 + u * 12);
      const x =
        0.054 +
        f * (0.723 * t - 0.115 * t * t + 0.591 * u * Math.sqrt(t + 0.013)) +
        0.027 * sin(24 * u + t * 6) * t +
        0.011 * sin(t * 36);
      return [x, y, z];
    }
    grid(32, 8, (q, t) => {
      const u = q * 2 - 1;
      const f = sin(u * 22 + 4 * j);
      const c = blend(pigment(0x69313b), pigment(0xd8b998), smooth(0.52, 0.99, t) + 0.18 * f);
      return [
        point(t, u),
        tone(c, 0.63 + 0.17 * f + 0.21 * cos(53 * u + t * 5) + 0.093 * sin(38 * t)),
        'Drum',
        [u * 0.84, t * 1.21],
      ];
    });
    cord(32, 4, (t) => [
      point(1, t * 2 - 1),
      0.013 + 0.004 * sin(t * 89),
      pigment(0xb59c76, 0.72 + 0.28 * cos(t * 51)),
      'Drum',
    ]);
    for (let k = 0; k < 8; k++) {
      const p = point(1, sin(5.7 * k + 0.16 * j) * 0.88);
      cord(3, 3, (t) => [
        [p[0] + 0.017 * sin(t * 5 + k), p[1] - 0.131 * t * (0.69 + 0.46 * sin(3 * k)), p[2] + 0.011 * t],
        0.0072 * (1 - 0.92 * t),
        pigment(0x80644f, 0.85 - 0.42 * t),
        'Drum',
      ]);
    }
  }
}

function overskirts(grid, singer, wind) {
  for (let layer = 0; layer < 2; layer++)
    for (let j = 0; j < 10; j++) {
      const phase = j * 0.6283 + 0.13 * layer;
      const height = 1.69 - 0.38 * layer;
      const length = 0.72 + 0.231 * layer + 0.14 * cos(j * 6.919);
      grid(
        7,
        7,
        (u, v, i) => {
          const a = phase + 0.6 * (u - 0.5) + 0.42 * v + 0.07 * cos(9 * j + v * 4);
          const groove = sin(9 * u + j + 2 * v);
          const y = max(
            0.061 + 0.044 * sin(2 * i + j),
            height -
              v * length -
              0.087 * sin(2.86 * u + 1.8 * j) * v -
              0.18 * (1 - u) * v * v +
              0.085 * sin(i * 12.3 + 8 * j) * v ** 4,
          );
          const r =
            0.25 +
            (0.113 + 0.033 * layer) * v +
            0.018 * groove +
            0.106 * v * v +
            0.019 * cos(31 * j) -
            0.031 * layer;
          const leg = sin(a) > 0 ? 'L' : 'R';
          const f = smooth(0.75, 1.49, y);
          const rim = (i === 0 || i === 7 ? 0.33 : 0) + (v === 1 ? 0.56 : 0);
          const color = pigment(
            singer ? 0x3d404f : wind ? 0x3c393e : 0x504c49,
            0.64 + 0.29 * groove + 0.17 * sin(21 * u) + rim,
          );
          return [
            [-0.035 + r * sin(a), y, 0.116 + r * cos(a)],
            color,
            { Chest: f, ['Skirt' + leg]: 1 - f },
            [u * 0.47 + j, 1.7 * v + layer],
          ];
        },
        true,
      );
    }
}
