// Use the shipped asset headers to detect new shader variants that would
// otherwise be linked only on the first visible drop. Do not load textures.
import assert from 'node:assert/strict';
import { open } from 'node:fs/promises';
import { outfitModels, outfitAsset } from '../../src/systems/outfit/catalog.ts';
import { rigidProgramSamples } from '../../src/systems/outfit/assets.ts';
import { apparition } from '../../src/systems/crystal/reveal.ts';
import { CATALOG_ITEMS } from '../../src/generated/contaminant-catalog-data.ts';

async function gltf(id) {
  const file = await open(new URL('../../public/' + outfitAsset(id), import.meta.url));
  try {
    const header = Buffer.alloc(20);
    await file.read(header);
    assert.equal(header.toString('ascii', 0, 4), 'glTF');
    assert.equal(header.toString('ascii', 16, 20), 'JSON');
    const data = Buffer.alloc(header.readUInt32LE(12));
    await file.read(data);
    return JSON.parse(data.toString('utf8'));
  } finally {
    await file.close();
  }
}

async function checkLayouts(tools) {
  const prepared = rigidProgramSamples(tools);
  if (!tools) apparition(prepared.root);
  const layouts = new Set();
  let released = 0;
  for (const mesh of prepared.root.children) {
    const { geometry: g, material: m } = mesh;
    assert.equal(g.attributes.position.count, 0);
    assert.equal(g.attributes.color.itemSize, 4);
    assert(m.vertexColors && mesh.castShadow && mesh.receiveShadow);
    assert.equal(m.customProgramCacheKey().endsWith('-apparition'), !tools);
    assert.equal(m.metalnessMap, m.roughnessMap);
    layouts.add([!!m.map, !!m.normalMap, m.transparent, !!m.metalnessMap, g.morphAttributes.position?.length ?? 0].join('/'));
    for (const disposable of [g, m]) disposable.addEventListener('dispose', () => released++);
  }
  const ids = tools ? Object.keys(CATALOG_ITEMS) : [...outfitModels.keys()];
  let inspected = 0;
  const found = new Set();
  for (const id of ids) {
    const doc = await gltf(id);
    for (const mesh of doc.meshes) for (const p of mesh.primitives) {
      const m = doc.materials[p.material];
      const pbr = m.pbrMetallicRoughness;
      const label = id + ' / ' + m.name;
      assert(m.doubleSided && (!m.alphaMode || ['OPAQUE', 'BLEND'].includes(m.alphaMode)), label);
      assert.equal(doc.accessors[p.attributes.COLOR_0].type, 'VEC4', label);
      assert(!('TANGENT' in p.attributes) && !m.emissiveTexture && !m.occlusionTexture && !m.extensions, label);
      for (const t of p.targets ?? []) assert.deepEqual(Object.keys(t), ['POSITION'], label);
      const key = [!!pbr.baseColorTexture, !!m.normalTexture, m.alphaMode === 'BLEND',
        !!pbr.metallicRoughnessTexture, p.targets?.length ?? 0].join('/');
      assert(layouts.has(key), 'Unprepared shader layout ' + key + ' / ' + label);
      found.add(key);
      inspected++;
    }
  }
  assert.deepEqual(found, layouts);
  const count = prepared.root.children.length;
  prepared.dispose();
  assert.equal(prepared.root.children.length, 0);
  assert.equal(released, count * 2);
  console.log(tools ? 'tool' : 'drop', ids.length, 'GLBs', inspected, 'primitives', layouts.size, 'layouts');
}

await checkLayouts(false);
await checkLayouts(true);
