// Print the keeper directly from the game's armature. Orthographic, opaque
// spot colours, no environment or texture maps needed for the silhouette.
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import sharp from 'sharp';

async function skin() {
  const file = await readFile('public/haven/keeper-v3.glb');
  globalThis.self ??= globalThis;
  globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
  return new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
}
// Flat steps keep the red mantle and metal edges distinct at loading-screen scale.
function pigment(shade, cape, lens, metal) {
  if (lens) return 0xffe5ae;
  if (cape) {
    if (shade > 0.71) return 0xe38353;
    return shade > 0.09 ? 0xa43e28 : 0x562421;
  }
  if (shade > 0.88) return metal ? 0xe4bd86 : 0x80928b;
  if (shade > 0.47) return metal ? 0x8f7756 : 0x33454a;
  return shade > 0.19 ? 0x152629 : 0x081416;
}

const keeper = skin();

export async function impression(name, seconds, yaw) {
  const { scene, animations } = await keeper;
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(T.AnimationClip.findByName(animations, name)).play();
  mixer.setTime(seconds);
  scene.rotation.y = (yaw * Math.PI) / 180;
  scene.updateMatrixWorld(true);
  const size = 512,
    scale = 230;
  function project(p) {
    return p.set(256 + p.x * scale, 488 - p.y * scale, p.z * scale);
  }
  const lamp = project(scene.getObjectByName('Wick').getWorldPosition(new T.Vector3()));
  const pixels = Buffer.alloc(size * size * 4);
  const z = new Float32Array(size * size).fill(-Infinity);
  scene.traverse((m) => {
    if (!m.isMesh) return;
    const mat = m.material.name;
    const cape = ['cape', 'scarf', 'red', 'rust'].includes(mat);
    const lens = ['flame', 'ember', 'glass'].includes(mat);
    const metal = ['gold', 'brass', 'steel', 'edge', 'thread', 'bronze', 'stitch'].includes(mat);
    const vertices = Array.from({ length: m.geometry.attributes.position.count }, (_, i) =>
      project(m.getVertexPosition(i, new T.Vector3()).applyMatrix4(m.matrixWorld)),
    );
    const ix = m.geometry.index.array;
    for (let j = 0; j < ix.length; j += 3) {
      const a = vertices[ix[j]],
        b = vertices[ix[j + 1]],
        c = vertices[ix[j + 2]];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        ux = c.x - a.x,
        uy = c.y - a.y,
        uz = c.z - a.z;
      const nx = dy * uz - dz * uy,
        ny = dz * ux - dx * uz,
        nz = dx * uy - dy * ux;
      if (nz >= 0) continue;
      const light = (0.72 * nx - 0.65 * ny - 0.12 * nz) / Math.hypot(nx, ny, nz);
      const near = a.distanceTo(lamp);
      const shade = light + 0.58 * Math.max(0, 1 - near / 104);
      const ink = pigment(shade, cape, lens, metal);
      const xmax = Math.min(size - 1, Math.max(a.x, b.x, c.x)),
        ymax = Math.min(size - 1, Math.max(a.y, b.y, c.y));
      for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))); y <= ymax; y++)
        for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); x <= xmax; x++) {
          const s = ((x - a.x) * uy - (y - a.y) * ux) / nz,
            t = ((y - a.y) * dx - (x - a.x) * dy) / nz;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const idx = y * size + x,
            d = a.z + dz * s + uz * t;
          if (d <= z[idx]) continue;
          z[idx] = d;
          pixels.writeUInt32BE(ink * 256 + 255, idx * 4);
        }
    }
  });
  mixer.stopAllAction();
  const png = await sharp(pixels, { raw: { width: size, height: size, channels: 4 } })
    .png()
    .toBuffer();
  return { png, lamp };
}
