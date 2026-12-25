// Offline GLTFLoader verification. Node has no browser ImageBitmap. Decode
// each packed image with sharp so a truncated texture also fails this test.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { prepareLevels } from '@/systems/crystal/creature-lod';
import { checkModel } from '../creature-art/budget.mjs';
import { modelFiles, fieldFile } from '@/systems/crystal/models';

export async function readModels(files = modelFiles, world = 'crystal-fibre') {
  globalThis.self ??= globalThis;
  globalThis.createImageBitmap ??= async function (blob) {
    const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer()))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert(info.width > 1 && info.height > 1);
    return { data, width: info.width, height: info.height, close() {} };
  };
  const models = new Map();
  const loader = new GLTFLoader();
  for (const id of files) {
    const path = id.startsWith('titans/') ? id : fieldFile(id, world);
    const raw = await readFile('public/' + path);
    assert.equal(raw.toString('ascii', 0, 4), 'glTF', path);
    assert.equal(raw.readUInt32LE(8), raw.byteLength, path);
    const manifest = JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12)));
    for (const entry of [...manifest.buffers, ...(manifest.images ?? [])])
      assert(!entry.uri, path + ' external file');
    if (id !== 'arms' && id !== 'lantern') checkModel(path.slice(0, -4), manifest);
    const gltf = await loader.parseAsync(
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
      '',
    );
    await prepareLevels(gltf);
    const { scene, animations } = gltf;
    const loaded = new Set();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const a = o.geometry.attributes;
      assert(a.position && a.normal);
      if (o.isSkinnedMesh) {
        assert(a.skinWeight && a.skinIndex);
        const bones = o.skeleton.bones.length;
        for (let i = 0; i < a.skinWeight.count; i++) {
          const w = a.skinWeight;
          const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
          assert(Math.abs(sum - 1) < 0.0002, path + ' non-normalized weights ' + i);
          for (let j = 0; j < 4; j++) assert(a.skinIndex.getComponent(i, j) < bones);
        }
      }
      for (const mat of [o.material].flat())
        for (const v of Object.values(mat)) {
          if (!v?.isTexture) continue;
          assert(v.image?.width > 0 && v.image.height > 0, path + ' missing map');
          loaded.add(v.source);
        }
    });
    assert.equal(loaded.size, manifest.images?.length ?? 0, path + ' decoded textures');
    models.set(path, { root: scene, clips: animations });
  }
  if (files.includes('arms')) {
    const path = 'outfit/crowbar_plain.glb';
    const raw = await readFile('public/' + path);
    const gltf = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
    models.set(path, { root: gltf.scene, clips: gltf.animations });
  }
  return models;
}
