// The Blender exporter used here writes one packed view per accessor. Keep the
// animation, skin, materials and embedded maps byte-for-byte unless sculpted.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import assert from 'node:assert/strict';

const components = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
export const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const padded = (n) => Math.ceil(n / 4) * 4;
function extrema(array, stride) {
  const min = Array(stride).fill(Infinity),
    max = Array(stride).fill(-Infinity);
  for (let i = 0; i < array.length; i++) {
    const v = array[i],
      k = i % stride;
    assert(Number.isFinite(v));
    min[k] = Math.min(min[k], v);
    max[k] = Math.max(max[k], v);
  }
  return { min, max };
}

export function model(file) {
  const raw = readFileSync(file);
  assert.equal(raw.readUInt32LE(), 0x46546c67);
  const end = 20 + raw.readUInt32LE(12);
  const g = JSON.parse(raw.toString('utf8', 20, end));
  const base = raw.subarray(end + 8);
  const data = g.bufferViews.map((v) => base.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
  assert(g.buffers.length === 1 && !g.bufferViews.some((v) => v.byteStride || v.buffer));
  assert(new Set(g.accessors.map((a) => a.bufferView)).size === g.accessors.length);
  const seen = new Set();
  function unique(id) {
    if (!seen.has(id)) {
      seen.add(id);
      return id;
    }
    // Identical spheres can share their index accessor. Copy on write.
    const a = { ...g.accessors[id] };
    data.push(data[a.bufferView]);
    a.bufferView = g.bufferViews.push({ ...g.bufferViews[a.bufferView] }) - 1;
    return g.accessors.push(a) - 1;
  }
  for (const m of g.meshes)
    for (const p of m.primitives) {
      assert(!p.targets && (p.mode ?? 4) === 4 && p.indices !== undefined);
      p.indices = unique(p.indices);
      for (const k in p.attributes) p.attributes[k] = unique(p.attributes[k]);
    }
  function get(id) {
    const a = g.accessors[id],
      buf = data[a.bufferView];
    assert(!a.sparse);
    return new components[a.componentType](
      buf.buffer,
      buf.byteOffset + (a.byteOffset ?? 0),
      a.count * width[a.type],
    );
  }
  function set(id, array) {
    const a = g.accessors[id];
    a.count = array.length / width[a.type];
    a.componentType = Number(Object.keys(components).find((k) => array instanceof components[k]));
    assert(a.componentType && Number.isInteger(a.count) && a.count > 0);
    delete a.byteOffset;
    if (a.min || a.max) Object.assign(a, extrema(array, width[a.type]));
    data[a.bufferView] = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  }
  function indices(values) {
    const bufferView = g.bufferViews.push({ buffer: 0, target: 34963 }) - 1;
    const id = g.accessors.push({ bufferView, type: 'SCALAR' }) - 1;
    set(id, values);
    return id;
  }
  function save(path) {
    let bytes = 0;
    g.bufferViews.forEach((v, i) => {
      v.byteOffset = bytes;
      v.byteLength = data[i].length;
      bytes += padded(v.byteLength);
    });
    g.buffers[0].byteLength = bytes;
    const head = Buffer.from(JSON.stringify(g));
    const size = padded(head.length);
    const out = Buffer.alloc(28 + size + bytes);
    [0x46546c67, 2, out.length, size, 0x4e4f534a].forEach((value, i) => out.writeUInt32LE(value, 4 * i));
    out.fill(32, 20, 20 + size);
    head.copy(out, 20);
    out.writeUInt32LE(bytes, 20 + size);
    out.writeUInt32LE(0x004e4942, 24 + size);
    g.bufferViews.forEach((v, i) => data[i].copy(out, 28 + size + v.byteOffset));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, out);
  }
  return { g, get, set, indices, save };
}
