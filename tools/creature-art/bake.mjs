// Bake additional index streams offline. Standard glTF viewers see the finished close model.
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
// Budget each signature silhouette separately. The material pass runs on
// LOD 0 indices so a small detail removed in LOD 1 can't erode its neighbour.
function distantShare(key, name, material) {
  if (key === 'crystal/remnants')
    return /Mask|Jaw|Ear|Fang|Shin|Leg|Tip/.test(name) ? 0.195 : /Foot|Bloom/.test(name) ? 0.149 : 0.147;
  if (key === 'cinder/beasts') {
    if (name.startsWith('Loom')) return /Tibia|Femur|Pincer|eye|Thorax/.test(name) ? 0.258 : 0.188;
    if (/Guard hairs|crust|crest/.test(name)) return 0.096;
    return /face|hand|arm|Nose|eyes|pinna|mandible/i.test(name) ? 0.196 : 0.14;
  }
  if (key === 'basin/beasts') {
    if (name.startsWith('Loom')) {
      if (/strakes/.test(name)) return 0.213;
      if (/Limpet/.test(name)) return 0.094;
      if (/Enamel/.test(name)) return 0.111;
      if (/encrustation|oarlocks|silk/.test(name)) return 0.046;
      return /Carpus|Merus/.test(name) ? 0.18 : 0.145;
    }
    if (/oysters|hair|stays|Armour|fur|spurs/i.test(name)) return 0.103;
    return /fin |Rudder|muzzle|Jaw|Eye|Pinna|Web/i.test(name) ? 0.198 : 0.132;
  }
  if (key.startsWith('titans/')) {
    // Never prune the hanging roots, rigging, wing tips or antler forks.
    if (/antler|fluke|visor|mask|eyes|pupils|feet|core|baleen|pincer|glass/i.test(name)) return 0.264;
    if (/Running rigging/.test(name)) return 0.321;
    if (/Torn pennants/.test(name)) return 0.16;
    if (/Rib plates/.test(name)) return 0.128;
    if (/Drive wheels|Cinches/.test(name)) return 0.227;
    if (/Sinew|Hanging roots/.test(name)) return 0.194;
    if (/lichen|barnacles|pleats|clinker|Cinders|edges/.test(name)) return 0.098;
    return key.endsWith('stag') ? 0.186 : key.endsWith('kiln') ? 0.134 : 0.15;
  }
  if (key === 'crystal/choir') {
    if (/SeaCloth|Vestment/.test(material)) return 0.133;
    if (/Ivory|Fossil|Mineral/.test(material)) return 0.101;
  }
  if (key === 'basin/cantor' && /SeaCloth|Vestment|Verdigris|Tide|Nacre/.test(material))
    return /Crystal/.test(name) ? 0.101 : 0.119;
  if (key === 'basin/diver' && material === 'Basin/Verdigris') return 0.18;
  if (material === 'Skin') return 0.201;
  if (material === 'BearerSkin') return key === 'basin/diver' ? 0.101 : 0.157;
  if (/Lumen|Pearl|Iris|Lens|Claw|Marrow/.test(material)) return 0.26;
  if (/Crystal/.test(name)) return key.startsWith('basin/') ? 0.119 : 0.164;
  if (/Hem|Fray|Rope|Rivet|Flax|Chain|Shade|Lining|Nail/.test(material)) return 0.066;
  if (/Vestment|SeaCloth|Skirt|Twill|Copper|Forge|Verdigris/.test(material))
    return key.startsWith('basin/') ? 0.125 : 0.17;
  if (/Helm|Ivory|Tank|Cavity|Slip/.test(material)) return 0.194;
  if (key.startsWith('basin/')) return key.endsWith('diver') ? 0.084 : 0.103;
  return /Bone|Fossil|Brick/.test(material) ? 0.141 : 0.113;
}

// The skiff has overlapping planks, each with a narrow turned-under lip.
// Remove the lip along its short, inward edge. Keep every weathered plank
// and the jagged gaps at the bow. Pruning whole islands tears out boards.
function plankFaces(indices, xyz) {
  const kept = [];
  for (let i = 0; i < indices.length; i += 3) {
    let underside = false;
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j] * 3,
        b = indices[i + ((j + 1) % 3)] * 3;
      const dx = Math.abs(xyz[a] - xyz[b]),
        dy = Math.abs(xyz[a + 1] - xyz[b + 1]);
      if (
        Math.abs(dx - 0.435) < 0.02 &&
        Math.abs(dy - 0.2) < 0.02 &&
        Math.abs(xyz[a + 2] - xyz[b + 2]) < 0.03
      )
        underside = true;
    }
    if (!underside) kept.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return new Uint32Array(kept);
}

// Pin the six extreme points of a part. Keep the toes on the ground and
// preserve the full reach of the limbs, fins and blades during animation.
function extremities(indices, a, name, material, joints, porthole) {
  const positions = a.POSITION;
  const lock = new Uint8Array(positions.length / 3);
  for (let axis = 0; axis < 3; axis++) {
    let low = indices[0],
      high = low;
    for (const i of indices) {
      if (positions[3 * i + axis] < positions[3 * low + axis]) low = i;
      if (positions[3 * i + axis] > positions[3 * high + axis]) high = i;
    }
    lock[low] = lock[high] = 1;
  }
  // A long narrow strip can collapse to a line while its endpoints stay
  // fixed. Preserve the complete rings of the whale's two masts above deck.
  if (name.includes('Keel and lapstrakes')) {
    for (let j = 0; j < indices.length; j += 3) {
      const x = indices[j],
        y = indices[j + 1],
        z = indices[j + 2];
      if (Math.max(positions[x * 3 + 1], positions[y * 3 + 1], positions[z * 3 + 1]) > 39)
        lock[x] = lock[y] = lock[z] = 1;
    }
  }
  // The brass spokes in the diver's porthole are separate from the
  // enclosing ring. Protect them inside the glass aperture in rig space.
  if (porthole) {
    for (const i of indices) {
      const dx = positions[i * 3] + 0.115,
        dy = positions[i * 3 + 1] - 1.645;
      if (positions[i * 3 + 2] > 0.738 && dx * dx + dy * dy < 0.137 ** 2) lock[i] = 1;
    }
  }
  if (/Skin/.test(material) && joints) {
    // Keep one pair of opposing points on every animated finger link.
    const links = new Map();
    for (const i of indices) {
      const id = a.JOINTS_0[i * 4];
      if (!/^(Index|Middle|Thumb|Ring|Little)/.test(joints[id])) continue;
      const pair = links.get(id) ?? [i, i];
      if (positions[i * 3 + 2] < positions[pair[0] * 3 + 2]) pair[0] = i;
      if (positions[i * 3 + 2] > positions[pair[1] * 3 + 2]) pair[1] = i;
      links.set(id, pair);
    }
    for (const [lo, hi] of links.values()) lock[lo] = lock[hi] = 1;
  }
  return lock;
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
function reduce(src, a, share, far, keepPieces = false, error = far ? 0.116 : 0.034, locks = null) {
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
    locks,
    count,
    error,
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
  const joints = g.skins?.[0]?.joints.map((i) => g.nodes[i].name);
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
      // The kiln wall is a thin veneer. Each gauntlet has five quads per
      // brick above a metal sleeve. Only the outward quad survives at range.
      let distant = far;
      if (p.extras?.cohFar !== undefined) {
        const porthole = key === 'basin/diver' && material === 'Basin/Verdigris';
        const protect =
          porthole ||
          (key === 'basin/cantor' && mesh.name.startsWith('Crystal')) ||
          keepPieces ||
          /Skin|Claw/.test(material) ||
          /Keel and lapstrakes/.test(mesh.name) ||
          (animal && /Leg|Shin|Tibia|Merus|Carpus|Pincer|Foot|Web|Femur|hand|arm/.test(mesh.name));
        const shape = hull ? plankFaces(near, a.POSITION) : near;
        const candidate = wall
          ? mesh.name.includes('gauntlets')
            ? far.filter((_, i) => i % 30 < 6)
            : far
          : reduce(
              shape,
              a,
              distantShare(key, mesh.name, material),
              true,
              protect,
              0.18,
              extremities(shape, a, mesh.name, material, joints, porthole),
            );
        if (candidate.length < far.length) {
          distant = candidate;
          p.extras.cohFar2 = doc.indices(convert(distant));
        }
      }
      summary[0] += g.accessors[p.indices].count / 3;
      summary[1] += far.length / 3;
      summary[2] += distant.length / 3;
      if (process.env.BREAKDOWN)
        console.log(mesh.name, material, src.length / 3, near.length / 3, far.length / 3, distant.length / 3);
    }
  }
  checkModel(key, g);
  doc.save(join(out, key + '.glb'));
  console.log(key, JSON.stringify(totals));
}
const keys = subset.length
  ? subset
  : [...Object.keys(archive), ...(process.env.TITAN_MASTER ? giants.map((id) => 'titans/' + id) : [])];
for (const key of keys) {
  if (archive[key]) bake(key, 'docs/art/workshop/' + archive[key] + '.glb');
  else {
    const kind = key.split('/')[1];
    assert(giants.includes(kind) && key === 'titans/' + kind, '未知的怪物资源 ' + key);
    assert(process.env.TITAN_MASTER, '需要指定 TITAN_MASTER 为 Blender 的导出目录');
    bake('titans/' + kind, join(process.env.TITAN_MASTER, kind, 'final.glb'));
  }
}
