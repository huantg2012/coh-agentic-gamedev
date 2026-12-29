/** Material pass for an already sculpted weapon. The simplifier never sees
 * these changes. All of the relief, colour and wear use existing channels. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { archive } from '../archive.mjs';
import { rand, tau, lerp } from '../sculpt.mjs';
import { clamp, smooth, bell } from '../arsenal/craft.mjs';
import { hideField, timberField } from './organic-field.mjs';
import { blades } from './blade-finish.mjs';
import { handles } from './handle-finish.mjs';
import { poles } from './pole-finish.mjs';
import { surfaceKey } from '../arsenal/materials.mjs';
import { metalField } from './metal-field.mjs';

// A tile has a physical size, independent of the weapon's overall length.
// Vary the starting point on separate windings of the same handle.
function coordinates(model, sculpt) {
  let start = 0;
  const { id, sourceVertices, uv } = model;
  const step = {
    steel: 0.29,
    keen: 0.235,
    cast: 0.32,
    metal: 0.25,
    gild: 0.26,
    bronzed: 0.235,
    wood: 0.3,
    rawhide: 0.23,
    hide: 0.23,
    shell: 0.275,
    twine: 0.16,
    linen: 0.175,
    lacquer: 0.27,
  };
  for (const { g, m } of sculpt.parts) {
    const grid = g.userData.tailored;
    const a = g.attributes.position;
    const size = step[m] ?? 0.26;
    const perU = rand(start + 947),
      perV = rand(start + 221);
    const distance = (i, j) => Math.hypot(a.getX(i) - a.getX(j), a.getY(i) - a.getY(j), a.getZ(i) - a.getZ(j));
    let s, t;
    if (grid) {
      const { u, v } = grid;
      s = new Float64Array(u + 1);
      t = new Float64Array(v + 1);
      let closed = true;
      for (let j = 0; j <= v; j++) {
        const row = j * (u + 1);
        if (distance(row, row + u) > 1e-5) closed = false;
        for (let i = 0; i <= u; i++) {
          if (i) s[i] += distance(row + i, row + i - 1) / ((v + 1) * size);
          if (j) t[j] += distance(row + i, row + i - u - 1) / ((u + 1) * size);
        }
      }
      for (let i = 1; i <= u; i++) s[i] += s[i - 1];
      for (let j = 1; j <= v; j++) t[j] += t[j - 1];
      if (closed && s[u] >= 0.5) {
        const factor = Math.round(s[u]) / s[u];
        for (let i = 1; i <= u; i++) s[i] *= factor;
      }
    }
    for (let i = 0; i < a.count; i++) {
      const j = sourceVertices.get(start + i);
      if (j === undefined) continue;
      const x = a.getX(i) + 0.08,
        y = a.getY(i),
        z = a.getZ(i);
      let u, v;
      if (g.userData.grainUV) {
        // Keep continuous phase between the brass band, steel and inner
        // wall. A small shear lets the brush follow the rolled stock.
        const attr = g.attributes.uv;
        const inner = m === 'cast' ? 0.075 : 0.088;
        u = id === 'telescopic_baton_d4' ? attr.getX(i) / (inner * Math.PI) - 1.47 * y : attr.getX(i) / size;
        v = attr.getY(i) / 0.27;
      } else if (grid) {
        const row = Math.floor(i / (grid.u + 1));
        u = s[i % (grid.u + 1)] + perU;
        v = t[row] + perV;
        if (m === 'lacquer' && id === 'crowbar_d4') {
          // The tessellated grid follows the tear around the shaft.
          // Straighten the brush strokes back onto the original paint.
          u =
            ((i % (grid.u + 1)) / grid.u) * 2 +
            (2 *
              (9.1 * (y - 0.24) + 0.17 * Math.sin(y * 16) + 0.074 * Math.sin(y * 37) + 0.021 * Math.cos(y * 94))) /
              tau;
          v = y / size;
        }
      } else {
        // The hammer has one continuous welded surface, including the striking
        // planes. Give the Z direction its full texel density at both ends.
        u = (x + 0.91 * z) / size + perU;
        v = (y - 0.73 * z) / size + perV;
        if (m === 'cast' && id.startsWith('iron_hammer_d')) {
          u = (x * 0.91 + z) / 0.265;
          v = (y + 0.46 * x - 0.57 * z) / 0.265;
        }
      }
      uv[2 * j] = u;
      uv[2 * j + 1] = v;
    }
    start += a.count;
  }
  delete model.sourceVertices;
}

// Periodic value noise. Large pigment patches are intentionally quieter
// than isolated pores. No per-pixel white noise in the normal channel.
function field(x, y, w, h, seed) {
  const sx = (x * w) / 256,
    sy = (y * h) / 256,
    i = Math.floor(sx),
    j = Math.floor(sy);
  const sample = (a, b) => rand(seed + ((a + w * 4) % w) + 431 * ((b + h * 4) % h));
  const f = smooth(0, 1, sx - i);
  return lerp(
    lerp(sample(i, j), sample(i + 1, j), f),
    lerp(sample(i, j + 1), sample(i + 1, j + 1), f),
    smooth(0, 1, sy - j),
  );
}
function skin(x, y, k, id) {
  const a = field(x, y, 6, 5, 45),
    b = field(x, y, 19, 13, 928);
  const grit = field(x, y, 85, 111, 911),
    salt = rand(k + 29);
  const p = x + 13 * (a - 0.5) + 2.6 * (b - 0.5);
  const q = y + 6 * (a - 0.5);
  let tone, depth;
  if (/^(crowbar|claw_hammer|boning_knife|hook_spear)_d/.test(id)) {
    const crack =
      field(p, q, 22, 9, 15) * 0.45 + field(p, q, 74, 51, 899) * 0.25 + grit * 0.13 + 0.09 * salt + 0.08 * b;
    const chip = smooth(0.641, 0.714, crack),
      lip = bell((crack - 0.63) * 43);
    const scrape = smooth(0.66, 0.93, field(p, y, 98, 5, 16)) * smooth(0.32, 0.64, b);
    const scab = smooth(0.6, 0.83, 0.52 * grit + 0.32 * salt + 0.16 * b);
    tone =
      193 +
      39 * (b - 0.5) +
      29 * (a - 0.5) +
      46 * grit +
      21 * salt -
      125 * chip +
      34 * lip -
      75 * scrape -
      57 * scab;
    depth = 0.13 * grit + 0.1 * salt + 0.15 * a - 0.56 * chip + 0.091 * lip - 0.25 * scrape - 0.36 * scab;
  } else {
    // Old ivory: a fine crossing grain under the polished outer layer.
    const line = field(p, q + x * 0.5, 90, 16, 661),
      cross = field(x, y, 31, 72, 641);
    const hair = smooth(0.62, 0.89, field(p, q, 63, 6, 336)) * smooth(0.32, 0.65, b);
    const pore = smooth(0.68, 0.88, grit) * smooth(0.66, 0.92, salt);
    tone = 181 + 35 * line + 27 * cross + 27 * b - 16 * a - 58 * pore - 88 * hair + 24 * grit;
    depth = 0.14 * line + 0.09 * cross - 0.31 * pore - 0.17 * hair + 0.1 * b + 0.14 * grit;
  }
  return [tone, tone - 4 * a, tone - 12 * a, depth, 1, 0];
}

// Each tile replaces existing images in the same order. glTF reads the
// green roughness and blue metallic channels as linear multipliers.
function tile(fn, id, packed = true) {
  const color = Buffer.alloc(256 * 256 * 3),
    normal = Buffer.alloc(color.length),
    rm = Buffer.alloc(color.length);
  const h = new Float32Array(256 * 256);
  for (let k = 0; k < h.length; k++) {
    const [r, g, b, e, rough, metal] = fn(k % 256, k >> 8, k, id);
    assert(Number.isFinite(r + g + b + e + rough + metal));
    h[k] = e;
    const t = k * 3;
    color[t] = clamp(r, 0, 255);
    color[t + 1] = clamp(g, 0, 255);
    color[t + 2] = clamp(b, 0, 255);
    rm[t] = 255;
    rm[t + 1] = clamp(rough) * 255;
    rm[t + 2] = clamp(metal) * 255;
  }
  const at = (x, y) => h[(y & 255) * 256 + (x & 255)];
  for (let k = 0; k < h.length; k++) {
    const x = k % 256,
      y = k >> 8;
    const nx = (at(x - 1, y) - at(x + 1, y)) * 0.5,
      ny = (at(x, y - 1) - at(x, y + 1)) * 0.5;
    const n = 127 / Math.hypot(nx, ny, 1);
    normal[3 * k] = Math.round(128 + n * nx);
    normal[3 * k + 1] = Math.round(128 + n * ny);
    normal[3 * k + 2] = Math.round(128 + n);
  }
  return packed ? [color, normal, rm] : [color, normal];
}
const encode = (data, quality) =>
  sharp(data, { raw: { width: 256, height: 256, channels: 3 } })
    .jpeg({ quality, chromaSubsampling: '4:4:4', optimiseCoding: true })
    .toBuffer();

async function maps(m, ref) {
  const bytes = readFileSync(join(archive(m.id, 'surface', ref), 'surface.glb'));
  const old = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  const room = old.images.reduce((n, img) => n + old.bufferViews[img.bufferView].byteLength, 0) - 512;
  const inputs = { grain: tile(skin, m.id, false), mill: tile(metalField, m.id) };
  if ([...m.parts.keys()].some((key) => surfaceKey(key) === 'skin')) inputs.skin = tile(hideField, m.id);
  if (m.parts.has('wood')) inputs.timber = tile(timberField, m.id);
  for (const quality of [95, 93, 91, 89, 87, 85, 83, 81]) {
    const tiles = Object.fromEntries(
      await Promise.all(
        Object.entries(inputs).map(async ([key, layers]) => [
          key,
          await Promise.all(layers.map((buf, k) => encode(buf, Math.min(97, quality + [0, 4, -5][k])))),
        ]),
      ),
    );
    const total = Object.values(tiles)
      .flat()
      .reduce((n, b) => n + b.length, 0);
    if (total <= room) {
      m.studyBudget.finish = { ref, quality, bytes: total, limit: bytes.length };
      return tiles;
    }
  }
  throw Error(m.id + ' 纹理压缩超出前版预算');
}

// Roughness ceiling, metallic ceiling, normal intensity.
const response = {
  cast: [0.72, 0.9, 1.2],
  steel: [0.58, 0.94, 0.96],
  keen: [0.37, 0.95, 0.6],
  metal: [0.61, 0.92, 0.85],
  gild: [0.42, 0.91, 0.64],
  bronzed: [0.58, 0.87, 0.88],
  inlay: [0.42, 0.7, 0.65],
  rawhide: [0.8, 0, 1],
  coal: [0.74, 0, 0.81],
  hide: [0.8, 0, 1],
  twine: [0.91, 0, 0.69],
  wood: [0.82, 0, 1.27],
  shell: [0.44, 0.02, 1.12],
  lacquer: [0.49, 0.08, 1.24],
  linen: [0.89, 0, 0.46],
};
function tune(spec) {
  const profile = response[spec.name];
  if (!profile) return;
  const [rough, metal, scale] = profile;
  spec.pbrMetallicRoughness.roughnessFactor = rough;
  spec.pbrMetallicRoughness.metallicFactor = metal;
  spec.normalTexture.scale = scale;
}

// Surface colour in object space. A dark heel where a grip meets a collar,
// and a rub on a facet, must stay put when the finer repeating grain turns.
function wear({ id, p, n, parts, clr }) {
  for (const [mat, ix] of parts)
    for (const i of new Set(ix)) {
      const j = 3 * i,
        x = p[j] + 0.08,
        y = p[j + 1],
        z = p[j + 2];
      let r = clr[j],
        g = clr[j + 1],
        b = clr[j + 2];
      const dust =
        field(362 * x + 199 * z, 397 * y - 251 * z, 9, 11, 264) * 0.56 +
        field(501 * z - 309 * x, 514 * y + 271 * x, 23, 21, 337) * 0.28 +
        field(480 * x + 577 * z, 767 * y + 590 * z, 46, 42, 135) * 0.16;
      const spot = smooth(0.44, 0.76, dust);
      const tint = (red, green, blue, t) => {
        r = lerp(r, red, t);
        g = lerp(g, green, t);
        b = lerp(b, blue, t);
      };
      const fade = (a, c = a, d = c) => {
        r *= a;
        g *= c;
        b *= d;
      };
      // Copper darkens at joints and around the recessed side of ornaments.
      const roll = id === 'telescopic_baton_d4' && y > 0.297 && y < 1.35 && (mat === 'steel' || mat === 'bronzed');
      if (!roll && (mat === 'bronzed' || mat === 'gild')) {
        const low = smooth(0.49, 0.12, r);
        fade(0.95, 0.91, 0.85);
        tint(0.064, 0.031, 0.016, low * (0.18 + 0.35 * spot));
        tint(0.032, 0.088, 0.074, 0.44 * low * smooth(0.61, 0.78, dust));
      }
      if (mat === 'rawhide' && y < 0.32) {
        const cuff = smooth(0.44, 0.88, Math.abs(n[j + 1]));
        const rub = smooth(0.063, 0.081, Math.hypot(x, z));
        fade(0.84 + 0.3 * rub, 0.78 + 0.25 * rub, 0.79 + 0.23 * rub);
        if (id !== 'telescopic_baton_d4') tint(0.39, 0.166, 0.069, cuff * rub * (0.05 + 0.29 * spot));
      }
      if (id.startsWith('iron_hammer_d')) {
        if (mat === 'cast' && !(g > r * 1.08 && b > r)) {
          const end = smooth(0.376, 0.416, Math.abs(x));
          const impact = end * bell(Math.hypot(z / 0.138, (y - 0.874) / 0.153));
          const rim = smooth(
            0.054,
            0.012,
            [0.423 - Math.abs(x), 0.208 - Math.abs(y - 0.874), 0.188 - Math.abs(z)].sort((a, b) => a - b)[1],
          );
          // Brake the broad brown wash on the strike face. Dents keep dark
          // oxide, the centre rubs to cold steel and only broken edges shine.
          tint(0.062, 0.076, 0.097, end * 0.62 * (1 - rim));
          tint(0.28, 0.321, 0.359, impact * (0.21 + 0.42 * spot));
          tint(0.53, 0.47, 0.392, rim * (0.12 + 0.34 * spot));
          tint(0.12, 0.045, 0.018, (1 - impact) * smooth(0.62, 0.78, dust) * 0.34);
        }
        if (mat === 'wood') {
          const stain = smooth(0.47, 0.534, y) + smooth(0.326, 0.257, y) * smooth(0.15, 0.25, y);
          fade(0.89, 0.83, 0.74);
          tint(0.14, 0.055, 0.019, clamp(stain) * (0.48 + 0.42 * spot));
        }
      } else if (id === 'crowbar_d4') {
        if (mat === 'lacquer') {
          // Angles are the original six forged corners before the paint peeled.
          const ridge = bell(Math.atan2(Math.sin(6 * Math.atan2(x, z)), Math.cos(6 * Math.atan2(x, z))) / 0.41);
          const enamel = smooth(0.04, 0.19, r - g);
          const age = clamp(smooth(0.37, 0.23, y) + smooth(0.71, 0.81, y));
          fade(1 - 0.29 * enamel, 1 - 0.38 * enamel, 1 - 0.28 * enamel);
          tint(0.065, 0.023, 0.013, enamel * (0.4 * age + 0.29 * spot));
          const rust = ridge * enamel;
          tint(0.049, 0.034, 0.026, rust);
          tint(0.45, 0.38, 0.28, rust * smooth(0.39, 0.71, dust));
        }
        if ((mat === 'steel' || mat === 'cast') && y > 1.11 && x < -0.19) {
          const joint = bell((x + 0.325) / 0.069) * smooth(1.165, 1.28, y);
          const bare = smooth(-0.237, -0.465, x);
          tint(0.18, 0.165, 0.137, joint * (0.45 + 0.42 * spot));
          tint(0.32, 0.309, 0.269, bare * spot * 0.59);
        }
      } else if (id.startsWith('cane_d')) {
        if (mat === 'shell') {
          const eye = bell(Math.hypot(x / 0.114, (y - 1.264 + x * 0.128) / 0.042));
          const neck = smooth(1.21, 1.075, y) * smooth(-0.14, -0.066, x);
          const recess = smooth(0.73, 0.27, g);
          const amber = clamp(0.52 * eye + 0.51 * neck + 0.68 * recess + 0.18 * spot);
          tint(0.29, 0.142, 0.041, amber);
          fade(0.93, 0.899, 0.853);
        }
        if (mat === 'wood') {
          const heart = smooth(0.27, 0.025, g),
            stain = smooth(0.728, 0.853, y) + smooth(-0.44, -0.546, y);
          const lip = smooth(0.13, 0.5, g);
          if (g > r * 1.12 && b > r) fade(0.74, 0.59, 0.56);
          else {
            fade(0.73 + 0.16 * lip, 0.655 + 0.159 * lip, 0.59 + 0.15 * lip);
            tint(0.028, 0.012, 0.008, 0.35 * heart * spot + 0.38 * stain);
          }
        }
      } else if (id === 'telescopic_baton_d4') {
        if (roll) {
          const bright = smooth(0.185, 0.79, g);
          const patina = smooth(0.164, 0.016, g);
          const v = r * 0.27 + g * 0.56 + b * 0.17;
          // Gold and steel meet at duplicated material boundaries. Reconstruct
          // the broken brass arcs on BOTH sides in the same object coordinates,
          // so individual triangle boundaries never dictate the wear pattern.
          const gain = 0.47 + 0.43 * bright;
          tint(v * 1.04, v * 1.02, v * 0.965, 0.87);
          fade(gain);
          tint(0.039, 0.084, 0.075, 0.51 * spot * patina);
          const angle = Math.atan2(x, z);
          for (const [k, h] of [0.579, 0.869, 1.138].entries()) {
            const d = Math.abs(y - h);
            if (d > 0.043) continue;
            const band = smooth(0.028, 0.003, d + 0.006 * (dust - 0.5));
            const opening = smooth(-0.32, 0.6, Math.sin(angle * 2 + k * 1.73 - 0.36) + 0.31 * (dust - 0.5));
            tint(0.255, 0.112, 0.033, band * opening * 0.95);
            tint(0.58, 0.345, 0.131, opening * bell((d - 0.009) / 0.005) * (0.25 + 0.53 * spot));
          }
        }
        if (mat === 'cast' && y > 0.27) fade(0.78, 0.57, 0.56);
        if (mat === 'resin' && y < 0) fade(0.42, 0.46, 0.76);
        if (mat === 'steel' && y < 0) fade(0.59, 0.61, 0.69);
      }
      clr[j] = clamp(r);
      clr[j + 1] = clamp(g);
      clr[j + 2] = clamp(b);
    }
}

// A split material boundary duplicates the vertices but it does not cut
// the surface. Rejoin the shaded normals at the preserved brass arcs.
function joinFinish(m) {
  if (m.id !== 'telescopic_baton_d4') return;
  const normals = m.n.slice(),
    seam = new Map();
  for (const material of ['steel', 'bronzed'])
    for (const i of new Set(m.parts.get(material))) {
      const j = i * 3;
      if (m.p[j + 1] < 0.302 || m.p[j + 1] > 1.35) continue;
      const key = m.p
        .slice(j, j + 3)
        .map((x) => Math.round(x * 1e6))
        .join(',');
      if (!seam.has(key)) seam.set(key, []);
      seam.get(key).push(j);
    }
  for (const ids of seam.values()) {
    if (ids.length === 1) continue;
    const mean = (values) => [0, 1, 2].map((k) => ids.reduce((a, j) => a + values[j + k], 0) / ids.length);
    const n = mean(normals),
      c = mean(m.clr),
      length = Math.hypot(...n);
    if (length < 0.62) continue;
    for (const j of ids)
      for (let k = 0; k < 3; k++) {
        normals[j + k] = n[k] / length;
        m.clr[j + k] = c[k];
      }
  }
  return normals;
}

export async function refinish(m, sculpt, ref) {
  coordinates(m, sculpt);
  wear(m);
  blades(m);
  poles(m);
  handles(m);
  assert(
    m.clr.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
    m.id + ' 色值越界',
  );
  const tiles = await maps(m, ref);
  m.finish = { tiles, tune, normals: joinFinish(m) ?? (m.repaint ? m.n : undefined) };
  if (m.repaint) m.n = m.originalNormals;
}
