/** Surface studies repaint an archived mesh. Only three PBR
 * parameters and image content may vary within the existing material slots. */
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { digest } from '../archive.mjs';

function layout(id, { binding, doc }) {
  const fixed = structuredClone(binding);
  delete fixed.textureSizes; // Encoded lengths vary with the grain, even at the same resolution.
  for (const { name, pbrMetallicRoughness: pbr, normalTexture } of fixed.materials) {
    for (const key of ['roughnessFactor', 'metallicFactor']) {
      assert(Number.isFinite(pbr[key]) && pbr[key] >= 0 && pbr[key] <= 1, id + ' ' + name + ' 参数越界 ' + key);
      delete pbr[key];
    }
    if (normalTexture) {
      assert(Number.isFinite(normalTexture.scale) && normalTexture.scale >= 0, id + ' ' + name + ' 法线强度无效');
      delete normalTexture.scale;
    }
  }
  const { images, textures, samplers, meshes, scene, scenes } = doc;
  return { ...fixed, images, textures, samplers, scene, scenes, slots: meshes.map((m) => m.primitives) };
}

async function decode({ doc, binary }, index) {
  const { bufferView, mimeType } = doc.images[index];
  const { buffer, byteOffset = 0, byteLength } = doc.bufferViews[bufferView];
  assert(buffer === 0 && byteOffset >= 0 && byteLength > 0 && byteOffset + byteLength <= binary.length);
  const image = sharp(binary.subarray(byteOffset, byteOffset + byteLength));
  const { format, channels } = await image.metadata();
  assert.equal('image/' + format, mimeType, '贴图格式与声明不符');
  const { info } = await image.raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, channels };
}

export async function checkFinish(id, asset, previous, source, live, recutBody) {
  assert.deepEqual(asset.doc.buffers, [{ byteLength: asset.binary.length }], id + ' 材质试样须内嵌全部数据');
  // For a newly forged head, the approved shape is its own untextured
  // body. Compare the flat index stream before it was split into materials.
  if (recutBody) {
    assert.equal(asset.positions, recutBody.positions, id + ' 顶点坐标与新素模不符');
    const indices = Buffer.concat(asset.tris.map((ix) => Buffer.from(ix.buffer, ix.byteOffset, ix.byteLength)));
    assert.equal(digest(indices), digest(recutBody.tris[0]), id + ' 三角面与新素模不符');
  } else {
    assert.deepEqual(asset.doc.accessors, previous.doc.accessors, id + ' 改变了参考版顶点或索引格式');
    assert.equal(asset.positions, previous.positions, id + ' 改变了参考版顶点坐标');
    assert.deepEqual(asset.tris.map(digest), previous.tris.map(digest), id + ' 改变了参考版三角形索引');
  }
  const fixed = layout(id, asset);
  const references = [previous, source, live].filter(Boolean);
  for (const ref of references)
    assert.deepEqual(fixed, layout(id, ref), id + ' 改变了绑定、材质槽位、通道或贴图引用');
  for (let i = 0; i < fixed.images.length; i++) {
    const image = await decode(asset, i);
    for (const ref of references) {
      const limit = await decode(ref, i);
      assert.equal(image.channels, limit.channels, id + ' 改变了贴图通道数 ' + i);
      assert(image.width <= limit.width && image.height <= limit.height, id + ' 超出贴图分辨率预算 ' + i);
    }
  }
}
