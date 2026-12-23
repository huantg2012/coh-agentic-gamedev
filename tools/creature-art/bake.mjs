// Bake two levels of detail offline. Only the extra (distant) triangle index
// stream is game-specific. Non-game glTF tools see the finished close model.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { MeshoptSimplifier as simplify, MeshoptEncoder as order } from 'meshoptimizer';
import { model, width } from './glb.mjs';
import { checkModel } from './budget.mjs';
import { refine } from './sculpt.mjs';

const archive = {
  'crystal/bearer': 'rift-bearer-binding-02/final',
  'crystal/choir': 'rift-choir-binding-02/final',
  'crystal/remnants': 'grove-districts-02/remnants',
  'cinder/stoker': 'kilns-stoker-binding-01/final',
  'cinder/reader': 'kilns-reader-binding-01/final',
  'cinder/beasts': 'kilns-beasts-binding-01/final',
  'basin/diver': 'soundings-diver-binding-01/final',
  'basin/cantor': 'soundings-cantor-binding-01/final',
  'basin/beasts': 'soundings-beasts-binding-01/final',
};
const giants = ['stag', 'kiln', 'whale'];
const [out, ...subset] = process.argv.slice(2);
assert(out, '需要指定输出目录');
await Promise.all([simplify.ready, order.ready]);

// Silhouettes, moving tips and visors get more of the available triangles
// than stitches, fibres, rivets, small shells and the inside of clothing.
function ratio(key, name, material) {
  if (/Marrow|Pearl|Lumen|^Iris$|^BearerLens$/.test(material)) return 0.96;
  if (key === 'crystal/remnants') return /Jaw|Mask|Spinner/.test(name) ? 0.92 : 0.7;
  if (key === 'basin/beasts')
    return /Nacre spurs|Mussels|oysters|Fin stays|Caulk|Hemp|barnacle/i.test(name)
      ? 0.18
      : /Mask|Pincer|claw|head|lower jaw|fin |Eye/i.test(name)
        ? 0.47
        : 0.32;
  if (key === 'cinder/beasts')
    return name.startsWith('Loom') ? 0.76 : /claw|mask|hump|Jaw/i.test(name) ? 0.72 : 0.44;
  if (key.startsWith('titans/')) {
    if (/visor|mask|eyes|fac[e]|forehead|vein|jewel/i.test(name)) return 0.8;
    if (/pennant|Sinew/.test(name)) return 0.34;
    if (/running rigging/i.test(name)) return 0.73;
    if (/Salt and barnacles/.test(name)) return 0.2;
    if (/Rib plates/.test(name)) return 0.225;
    if (/antlers|fluke|hide|core|flame|baleen/i.test(name)) return 0.57;
    return key.endsWith('stag') ? 0.42 : key.endsWith('kiln') ? 0.31 : 0.26;
  }
  if (/Crystal/.test(name)) return /cantor|diver/.test(key) ? 0.26 : 0.52;
  if (/Skin|Lining|Shade/.test(material)) return 0.12;
  if (material === 'Basin/Verdigris' || material === 'Cinder/Forge') return 0.35;
  if (/Hem|Fray|Rope|Rivet|Flax|Chain/.test(material)) return 0.083;
  if (/Ivory|Nail|Cavity|Claw|Helm|Copper|Inlay|Tank/.test(material)) return 0.43;
  if (material === 'Basin/Nacre') return key.endsWith('diver') ? 0.175 : 0.25;
  if (/Vestment|SeaCloth|Skirt|Velvet|BearerScrim|Cinder\/Twill/.test(material)) return 0.235;
  return 0.27;
}
function metrics(a) {
  // At a seam, use normals, pigmentation and texture coordinates to protect
  // the finish. Project the skin weights onto three independent axes to keep
  // two neighbours with different joint influences distinct.
  const n = a.POSITION.length / 3;
  const weights = [0.024, 0.024, 0.024, 0.0035, 0.0035, 0.017, 0.017, 0.017];
  if (a.JOINTS_0) weights.push(0.037, 0.037, 0.037);
  const attrs = new Float32Array(n * weights.length);
  const axes = Array.from({ length: 256 }, (_, i) => [
    Math.cos(i * 2.39),
    Math.sin(i * 3.91),
    Math.sin(i * 1.87),
  ]);
  for (let i = 0, k = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) attrs[k++] = a.NORMAL[i * 3 + j];
    for (let j = 0; j < 2; j++) attrs[k++] = a.TEXCOORD_0?.[i * 2 + j] ?? 0;
    for (let j = 0; j < 3; j++) attrs[k++] = (a.COLOR_0?.[i * 4 + j] ?? 0) / 65535;
    if (a.JOINTS_0) {
      for (let j = 0; j < 4; j++) {
        const h = i * 4 + j,
          weight = a.WEIGHTS_0[h];
        if (!weight) continue;
        const v = axes[a.JOINTS_0[h]];
        for (let q = 0; q < 3; q++) attrs[k + q] += weight * v[q];
      }
      k += 3;
    }
  }
  return { weights, attrs };
}
function reduce(src, a, share, far, keepPieces = false) {
  const count = Math.max(far ? 6 : 16, Math.round((src.length / 3) * share)) * 3;
  if (count >= src.length) return src;
  const { weights, attrs } = metrics(a);
  const [idx] = simplify.simplifyWithAttributes(
    src,
    a.POSITION,
    3,
    attrs,
    weights.length,
    weights,
    null,
    count,
    far ? 0.116 : 0.034,
    keepPieces ? ['Permissive'] : ['Permissive', 'Prune'],
  );
  return idx.length >= 9 ? idx : src;
}
function reorderAttributes(a, remap, size, count) {
  const out = new a.constructor(count * size);
  for (let i = 0; i < remap.length; i++)
    if (remap[i] < count) for (let j = 0; j < size; j++) out[remap[i] * size + j] = a[i * size + j];
  return out;
}

// The far kiln keeps every hand-laid brick. Blender marks the four
// outward corners of each brick. At hard UV and normal seams pick the
// duplicate with a normal closest to the front, not a side of the bevel.
function masonry(src, a, arm) {
  const size = arm ? 8 : 4;
  const corners = [],
    base = [],
    tags = a._COH_TILE;
  const xyz = a.POSITION,
    normal = a.NORMAL;
  for (let i = 0; i < tags.length; i++) if (tags[i] > 0) (corners[tags[i] - 1] ??= []).push(i);
  assert(corners.length > 0 && corners.length % size === 0);
  for (let j = 0; j < src.length; j += 3) if (tags[src[j]] === 0) base.push(src[j], src[j + 1], src[j + 2]);
  const triangles = base.length ? Array.from(reduce(new Uint32Array(base), a, 0.39, true, true)) : [];
  function quad(ids) {
    const p = corners[ids[0]][0] * 3,
      q = corners[ids[1]][0] * 3,
      r = corners[ids[3]][0] * 3;
    const u = [0, 1, 2].map((k) => xyz[q + k] - xyz[p + k]);
    const v = [0, 1, 2].map((k) => xyz[r + k] - xyz[p + k]);
    const n = [0, 1, 2].map((k) => u[(k + 1) % 3] * v[(k + 2) % 3] - u[(k + 2) % 3] * v[(k + 1) % 3]);
    const dot = (j) => n[0] * normal[j * 3] + n[1] * normal[j * 3 + 1] + n[2] * normal[j * 3 + 2];
    const [a0, a1, a2, a3] = ids.map((i) => corners[i].reduce((b, j) => (dot(b) >= dot(j) ? b : j)));
    assert(dot(a0) > 0 && dot(a1) > 0 && dot(a2) > 0 && dot(a3) > 0, '砖块朝向有误');
    triangles.push(a0, a1, a2, a0, a2, a3);
  }
  for (let i = 0; i < corners.length; i += size) {
    quad([i, i + 1, i + 2, i + 3]);
    // At an oblique angle the raised gauntlet tiles also show their
    // return edges. The wall tiles sit directly on a bed of mortar.
    if (arm)
      for (let k = 0; k < 4; k++) {
        const j = i + k,
          n = i + ((k + 1) % 4);
        quad([j + 4, n + 4, n, j]);
      }
  }
  return new Uint32Array(triangles);
}

function bake(key, file) {
  const doc = model(file);
  const { g, get, set } = doc;
  const animal = /beasts|remnants/.test(key),
    titan = key.startsWith('titans/');
  const add = !titan ? refine(key, doc) : null;
  const totals = {};
  for (const mesh of g.meshes) {
    const bucket = animal
      ? mesh.name.startsWith('Hound')
        ? 'Hound'
        : 'Loom'
      : mesh.name.startsWith('Crystal')
        ? mesh.name.split(/[ .]/)[0]
        : 'body';
    const summary = (totals[bucket] ??= [0, 0, 0]);
    for (const p of mesh.primitives) {
      assert(p.extras?.cohFar === undefined, '输入应使用制作母版');
      const material = g.materials[p.material].name;
      const a = Object.fromEntries(Object.entries(p.attributes).map(([k, id]) => [k, get(id)]));
      const src = new Uint32Array(get(p.indices));
      const hull = key === 'basin/beasts' && mesh.name.includes('strakes');
      const keepPieces =
        hull ||
        (titan &&
          /brick|gauntlets|pennants|rigging|Sinew|Hanging roots|antlers|Drive wheels/.test(mesh.name));
      let near = reduce(src, a, ratio(key, mesh.name, material), false, keepPieces);
      if (add) near = add(mesh.name, material, a, near);
      const tile = p.attributes._COH_TILE;
      const wall = tile !== undefined ? masonry(src, a, mesh.name.includes('gauntlets')) : undefined;
      delete p.attributes._COH_TILE;
      // Order the shared vertices by their first use. Usually LOD1 is a
      // strict subset of LOD0. Authored brick corners need a few extra ones.
      const all = wall ? new Uint32Array(near.length + wall.length) : near;
      if (wall) {
        all.set(near);
        all.set(wall, near.length);
        // Cache optimization must never mix triangle streams.
      }
      const [remap, count] = order.reorderMesh(all, !wall, false);
      if (wall) near = all.subarray(0, near.length);
      for (const [k, id] of Object.entries(p.attributes)) {
        a[k] = reorderAttributes(a[k], remap, width[g.accessors[id].type], count);
        set(id, a[k]);
      }
      const convert = (idx) => (count < 65535 ? new Uint16Array(idx) : idx);
      set(p.indices, convert(near));
      const keep = /Verdigris|Copper|Lumen|Pearl|Forge|Iris|Vestment|SeaCloth|Fray|Twill|^Amber$/.test(
        material,
      );
      const target = hull
        ? 0.66
        : titan
          ? /rigging/.test(mesh.name)
            ? 0.66
            : keepPieces
              ? 0.48
              : 0.36
          : animal
            ? 0.29
            : keep
              ? 0.45
              : 0.28;
      const far = wall ? all.subarray(near.length) : reduce(near, a, target, true, keepPieces);
      if (wall) {
        g.bufferViews[g.accessors[tile].bufferView].target = 34963;
        set(tile, convert(far));
        p.extras = { ...p.extras, cohFar: tile };
      } else if (far.length < near.length) p.extras = { ...p.extras, cohFar: doc.indices(convert(far)) };
      summary[0] += g.accessors[p.indices].count / 3;
      summary[1] += far.length / 3;
      summary[2] += count;
      if (process.env.BREAKDOWN)
        console.log(mesh.name, material, src.length / 3, near.length / 3, far.length / 3);
    }
  }
  checkModel(key, g);
  doc.save(join(out, key + '.glb'));
  console.log(key, JSON.stringify(totals));
}
const keys = subset.length ? subset : Object.keys(archive);
for (const key of keys) {
  if (archive[key]) bake(key, 'docs/art/workshop/' + archive[key] + '.glb');
  else {
    const kind = key.split('/')[1];
    assert(process.env.TITAN_MASTER && giants.includes(kind), '需要指定 TITAN_MASTER 为 Blender 的导出目录');
    bake('titans/' + kind, join(process.env.TITAN_MASTER, kind, 'final.glb'));
  }
}
