// The comparison is for this project's Blender 5.2 exports. In particular,
// the GLBs have embedded maps, packed, indexed primitives and no sparse accessors.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [, , directory, mode] = process.argv;
assert(directory && (!mode || mode === '--build'), 'node tools/crystal/check-cast.mjs OUTPUT [--build]');
const output = resolve(directory);
const subjects = ['arms', 'lantern', 'bearer', 'choir'];
const workshop = 'docs/art/workshop';

function build(id) {
  const dest = join(output, id),
    scripts = join('tools/crystal', id);
  mkdirSync(dest);
  const run = (program, ...args) => execFileSync(program, args, { stdio: 'inherit' });
  const blender = (name, args, scene = []) =>
    run(
      process.env.BLENDER || 'blender',
      '--background',
      '--factory-startup',
      '-t',
      '4',
      '--disable-autoexec',
      ...scene,
      '--python-exit-code',
      '1',
      '-P',
      join(scripts, name + '.py'),
      '--',
      ...args,
    );
  const node = (name, ...args) => run(process.execPath, join(scripts, name + '.mjs'), ...args);
  const options = { arms: ['--all'], bearer: [], choir: ['--process'], lantern: [] };
  blender('build', [id === 'lantern' ? '--output' : '--out', dest, ...options[id]]);
  switch (id) {
    case 'arms':
      blender('verify', [dest]);
      node('plates', join(dest, 'orthographic.png'), join(dest, 'final.glb'));
      break;
    case 'lantern':
      blender('verify', [dest]);
      break;
    case 'bearer':
      blender('contacts', [dest]);
      node('verify', dest);
      break;
    case 'choir':
      node('check', dest);
      blender('check-contact', [], [join(dest, 'final.blend')]);
      break;
  }
}

function glb(path) {
  const data = readFileSync(path);
  assert.equal(data.toString('ascii', 0, 4), 'glTF', path);
  assert.equal(data.readUInt32LE(8), data.length, path);
  const end = 20 + data.readUInt32LE(12);
  return { doc: JSON.parse(data.toString('utf8', 20, end)), binary: data.subarray(end + 8) };
}

function bytes(file, index) {
  const { doc, binary } = file;
  const accessor = doc.accessors[index];
  const view = doc.bufferViews[accessor.bufferView];
  assert(!accessor.sparse && !view.byteStride && !accessor.byteOffset);
  const offset = view.byteOffset ?? 0;
  return binary.subarray(offset, offset + view.byteLength);
}

// Re-closing the cut end on the unclothed arm can permute vertices and
// triangles. Compare each oriented triangle with the full set of attributes
// at its corners, including UVs, normals, bone indices and weights.
function oriented(file, primitive) {
  const index = file.doc.accessors[primitive.indices];
  assert.equal(index.componentType, 5123);
  const indices = bytes(file, primitive.indices);
  const attributes = Object.values(primitive.attributes).map((i) => {
    const view = bytes(file, i);
    const stride = view.length / file.doc.accessors[i].count;
    assert(Number.isInteger(stride));
    return (v) => view.toString('hex', v * stride, (v + 1) * stride);
  });
  const vertices = Array.from({ length: file.doc.accessors[primitive.attributes.POSITION].count }, (_, i) =>
    attributes.map((read) => read(i)).join(''),
  );
  const triangles = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => vertices[indices.readUInt16LE((i + j) * 2)]);
    assert(a && b && c);
    triangles.push([a + b + c, b + c + a, c + a + b].sort()[0]);
  }
  return triangles.sort();
}

function compare(fresh, reference, label, cut = false) {
  const a = glb(fresh),
    b = glb(reference);
  assert.deepEqual(a.doc, b.doc, label + ' metadata');
  assert.equal(a.binary.length, b.binary.length, label);
  let changes = 0;
  if (!a.binary.equals(b.binary)) {
    const skip = [];
    for (const mesh of a.doc.meshes)
      for (const p of mesh.primitives) {
        if (cut) {
          const generated = oriented(a, p),
            stored = oriented(b, p);
          assert(
            generated.length === stored.length && generated.every((s, i) => s === stored[i]),
            label + ' oriented triangles',
          );
          skip.push(p.indices, ...Object.values(p.attributes));
        } else if (p.attributes.TANGENT !== undefined) {
          // Blender rounds tangents to four decimal places. Allow a single
          // rounding step only in their XYZ components. Handedness must match.
          const key = p.attributes.TANGENT;
          assert.equal(a.doc.accessors[key].componentType, 5126);
          assert.equal(a.doc.accessors[key].type, 'VEC4');
          const x = bytes(a, key),
            y = bytes(b, key);
          for (let k = 0; k < x.length; k += 4) {
            const delta = Math.abs(x.readFloatLE(k) - y.readFloatLE(k));
            assert(delta <= (k % 16 === 12 ? 0 : 0.000101), label + ' tangent');
            if (delta) changes++;
          }
          skip.push(key);
        }
      }
    for (const key of skip) bytes(a, key).set(bytes(b, key));
    assert(a.binary.equals(b.binary), label + ' geometry, textures or animation changed');
  }
  console.log(label, 'OK', changes, 'tangent rounding differences');
}

if (mode === '--build') {
  mkdirSync(output, { recursive: true });
  assert(!readdirSync(output).length, 'Use an empty output directory');
  for (const id of subjects) build(id);
}
for (const id of subjects) {
  const folder = join(output, id);
  const name = id === 'arms' ? 'hands' : id;
  if (id !== 'lantern')
    for (const stage of ['body', 'rig', 'clothes', 'gear']) {
      if (id === 'arms' && stage === 'gear') continue;
      const file = (stage === 'clothes' ? 'cloth' : stage) + '.glb';
      compare(
        join(folder, file),
        join(workshop, 'rift-' + name + '-' + stage + '-02', file),
        id + '/' + stage,
        id === 'arms' && (stage === 'body' || stage === 'rig'),
      );
    }
  // The Blender source predates the sculpt and LOD pass. Compare like with like.
  const master = id === 'bearer' || id === 'choir'
    ? join(workshop, 'rift-' + name + '-binding-02', 'final.glb')
    : join('public/crystal', id + '.glb');
  compare(join(folder, 'final.glb'), master, id + '/final');
}
console.log('PASS: four Blender exports and eleven authored studies');
