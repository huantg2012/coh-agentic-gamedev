/** Save a colour-independent, rotatable study or a portable glTF material
 * study. Originals are staged outside the archive. Never export a drawing
 * from here. The orthographic drawings predate the sculptures. */
import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { carve, type Fit, type Cast } from '../../../src/systems/crystal/sites/model';
import { memberLabels, type Member } from '../../../src/systems/crystal/sites/habitat-tools';
import {
  stocks,
  partLabels,
  type FieldPart,
  type SiteDesign,
} from '../../../src/systems/crystal/sites/design';
import { colour, surfaces } from '../../../src/systems/crystal/sites/stock';

export const sites = {
  grove: { length: 96, roofLength: 112, depth: 96, height: 57, sill: 18 },
  kilns: { length: 112, roofLength: 128, depth: 96, height: 64, sill: 22 },
  soundings: { length: 112, roofLength: 128, depth: 96, height: 50, sill: 16 },
} satisfies Record<string, Fit>;
const labels = {
  wall: '实墙',
  cover: '低窗台',
  left: '左端柱',
  right: '右端柱',
  roof: '屋面',
  frame: '桥台与栏杆',
  deck: '桥面',
  supply: '围挡',
  load: '载物与绑缚',
};
type Shape = keyof typeof sites;
type ObjectName = FieldPart | 'looseCover' | 'supply' | 'crossing' | 'shelter';

class Glb {
  chunks: Buffer[] = [];
  size = 0;
  json = {
    asset: { version: '2.0', generator: 'COH · 裂隙设施制作台' },
    scene: 0,
    scenes: [{ nodes: [] as number[] }],
    nodes: [] as object[],
    meshes: [] as object[],
    accessors: [] as object[],
    bufferViews: [] as object[],
    buffers: [{ byteLength: 0 }],
    materials: [] as object[],
    ...(process.env.SITE_TILES ? { textures: [] as object[], images: [] as object[] } : {}),
  };
  palette = new Map<number, number>();
  pigment(n: number) {
    const old = this.palette.get(n);
    if (old !== undefined) return old;
    const key = stocks[n]!,
      title = surfaces[key][2];
    const texture = (kind: string) => {
      const name = key + '-' + kind + '.jpg';
      const bufferView = this.append(readFileSync(resolve(process.env.SITE_TILES!, name)));
      const source = this.json.images!.push({ bufferView, name, mimeType: 'image/jpeg' }) - 1;
      const index = this.json.textures!.push({ source }) - 1;
      return { index };
    };
    const index =
      this.json.materials.push({
        name: title,
        doubleSided: true,
        pbrMetallicRoughness: {
          baseColorTexture: texture('base'),
          metallicRoughnessTexture: texture('spec'),
        },
        normalTexture: texture('normal'),
      }) - 1;
    this.palette.set(n, index);
    return index;
  }
  append(data: Uint8Array) {
    const count = data.byteLength;
    const bytes = Buffer.alloc(Math.ceil(count / 4) * 4);
    bytes.set(data);
    this.chunks.push(bytes);
    const id = this.json.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: count }) - 1;
    this.size += bytes.length;
    return id;
  }
  field(data: Float32Array | Uint32Array, n: number, bounds = false) {
    const bufferView = this.append(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    const values: Record<string, unknown> = {
      type: n === 1 ? 'SCALAR' : 'VEC' + n,
      count: data.length / n,
      componentType: data instanceof Float32Array ? 5126 : 5125,
      bufferView,
    };
    const lo = Array(n).fill(Infinity),
      hi = Array(n).fill(-Infinity);
    for (let i = 0; i < data.length; i++) {
      const v = data[i]!;
      if (!Number.isFinite(v)) throw Error('Invalid attribute at ' + i);
      if (bounds) {
        lo[i % n] = Math.min(lo[i % n], v);
        hi[i % n] = Math.max(hi[i % n], v);
      }
    }
    if (bounds) {
      values.min = lo;
      values.max = hi;
    }
    return this.json.accessors.push(values) - 1;
  }
  encode() {
    this.json.buffers[0]!.byteLength = this.size;
    const meta = Buffer.from(JSON.stringify(this.json));
    const json = Buffer.alloc(Math.ceil(meta.length / 4) * 4, 32);
    json.set(meta);
    const header = Buffer.alloc(20),
      bin = Buffer.alloc(8);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(json.length + this.size + 28, 8);
    header.writeUInt32LE(json.length, 12);
    header.write('JSON', 16);
    bin.writeUInt32LE(this.size);
    bin.write('BIN', 4);
    return Buffer.concat([header, json, bin, ...this.chunks]);
  }
}

function study(g: Glb, c: Cast, world: Shape) {
  const pos = new Float32Array(c.pos.length),
    norm = new Float32Array(c.pos.length);
  const col = new Float32Array(c.pos.length);
  const ix = c.index.slice();
  for (let i = 0; i < c.stock.length; i++) {
    const j = i * 3;
    pos[j] = 192 + c.pos[j]!;
    pos[j + 1] = c.pos[j + 2]!;
    pos[j + 2] = 128 + c.pos[j + 1]!;
    norm[j] = c.normal[j]!;
    norm[j + 1] = c.normal[j + 2]!;
    norm[j + 2] = c.normal[j + 1]!;
    col[j] = col[j + 1] = col[j + 2] = 0.6 * c.light[i]!;
  }
  for (let j = 0; j < ix.length; j += 3) {
    ix[j + 1] = c.index[j + 2]!;
    ix[j + 2] = c.index[j + 1]!;
  }
  if (process.env.SITE_TILES) {
    // Portable glTF has one primitive per material. Restrict each accessor
    // to its real vertices so an inspector does not multiply vertex counts.
    const { color, uv } = colour(c, world === 'soundings' ? 'inlet' : world === 'kilns' ? 'ridge' : 'grove');
    const groups = new Map<number, number[]>();
    for (let j = 0; j < ix.length; j += 3) {
      const slot = c.stock[ix[j]!]!;
      let refs = groups.get(slot);
      if (!refs) {
        refs = [];
        groups.set(slot, refs);
      }
      refs.push(ix[j]!, ix[j + 1]!, ix[j + 2]!);
    }
    return Array.from(groups, ([slot, refs]) => {
      const remap = new Map<number, number>();
      const ids: number[] = [];
      const indices = Uint32Array.from(refs, (old) => {
        let cur = remap.get(old);
        if (cur === undefined) {
          cur = ids.push(old) - 1;
          remap.set(old, cur);
        }
        return cur;
      });
      const field = (data: Float32Array, n: number, bounds = false) => {
        const few = new Float32Array(n * ids.length);
        for (let i = 0; i < ids.length; i++)
          for (let j = 0; j < n; j++) few[i * n + j] = data[ids[i]! * n + j]!;
        return g.field(few, n, bounds);
      };
      const attributes = {
        POSITION: field(pos, 3, true),
        NORMAL: field(norm, 3),
        COLOR_0: field(color, 3),
        TEXCOORD_0: field(uv, 2),
      };
      return { attributes, indices: g.field(indices, 1), material: g.pigment(slot) };
    });
  }
  const attributes = { POSITION: g.field(pos, 3, true), NORMAL: g.field(norm, 3), COLOR_0: g.field(col, 3) };
  return [{ attributes, indices: g.field(ix, 1), material: 0 }];
}
async function save(world: Shape, key: ObjectName, folder: string) {
  const design: SiteDesign = (await import('../../../src/systems/crystal/sites/' + world + '/index.ts'))
    .default;
  const useHabitat = key === 'shelter' && !process.env.SITE_LEGACY;
  const staging = useHabitat && process.env.SITE_STUDIO;
  const work = key !== 'shelter' && process.env.PROP_STUDIO;
  const studio = work
    ? {
        ...design,
        ...(await import(
          resolve(
            work,
            key === 'cradle' || key === 'outcrop' || key === 'apron'
              ? 'field/' + world + '.ts'
              : world + '/index.ts',
          )
        )),
      }
    : staging
      ? { ...design, habitat: (await import(resolve(staging, world + '.ts'))).default }
      : design;
  const now = performance.now();
  const parts = carve(studio, useHabitat ? 'habitat' : key === 'shelter' ? sites[world] : key);
  const ms = Math.round(performance.now() - now);
  const glb = new Glb(),
    doc = glb.json;
  if (!process.env.SITE_TILES)
    doc.materials.push({
      name: '无色陶泥',
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.77 },
    });
  let triangles = 0;
  for (const part of parts) {
    if (!part.index.length) throw Error(key + ' empty ' + part.section);
    triangles += part.index.length / 3;
    const name = useHabitat
      ? memberLabels[world === 'kilns' ? 'ridge' : world === 'grove' ? 'grove' : 'inlet'][
          part.section as Member
        ]
      : key === 'shelter' || key === 'crossing' || key === 'supply'
        ? labels[part.section as keyof typeof labels]
        : partLabels[key][part.section === 'supply' ? 0 : 1];
    const mesh = doc.meshes.push({ name, primitives: study(glb, part, world) }) - 1;
    doc.scenes[0]!.nodes.push(doc.nodes.push({ mesh, name, translation: [-192, 0, -128] }) - 1);
  }
  const file = resolve(folder, world + '-' + key + (process.env.SITE_TILES ? '-surface.glb' : '-body.glb'));
  await writeFile(file, glb.encode());
  console.log(file, triangles + ' tris', ms + ' ms');
}
const [, , dest, selected, object] = process.argv;
if (!dest) throw Error('Pass an output directory, then optionally the region and piece');
await mkdir(dest, { recursive: true });
for (const region of Object.keys(sites) as Shape[]) {
  if (selected && selected !== region) continue;
  for (const key of ['shelter', 'crossing', 'supply', 'looseCover', 'outcrop', 'cradle', 'apron'] as const)
    if (!object || object === key) await save(region, key, dest);
}
