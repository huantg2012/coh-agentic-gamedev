/** node --import tsx --import ./tools/recovery/register-css.mjs tools/qa/check-outfit-resources.ts
 * Real GLBs, loader, slots and drop. Instrument the browser bitmap lifetime. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { displayDrop } from '../../src/systems/crystal/gear-fibres';
import { ModelSlot, fittingResources, releaseUnusedOutfitResources } from '../../src/systems/outfit/assets';
import { outfitModels } from '../../src/systems/outfit/catalog';

class Bitmap {
  width = 256;
  height = 256;
  closes = 0;
  close() { this.closes++; }
}
const requests: string[] = [], images: Bitmap[] = [];
const fetchBlob = globalThis.fetch;
let pause: ((image: Bitmap) => Promise<void>) | undefined;
Object.assign(globalThis, {
  self: globalThis, ImageBitmap: Bitmap,
  async createImageBitmap() {
    const image = new Bitmap();
    images.push(image);
    await pause?.(image);
    return image;
  },
  async fetch(url: string, options: RequestInit) {
    if (url.startsWith('blob:')) return fetchBlob(url, options);
    assert(url.startsWith('/outfit/'));
    requests.push(url);
    return new Response(readFileSync('public' + url));
  },
});

const id = 'foot_rain_d4';
const drop = displayDrop(new T.Group(), 0);
const holder = drop.root.getObjectByName('workshop-slot')!;
const place = (visibility: number, time: number) => drop.place({
  kind: 'apparel', definitionId: 'foot_rain', id: 'a', modelId: id, position: { x: 0, y: 0 }, visibility,
}, time);
let compiles = 0;
drop.prepare(async () => { compiles++; });
place(0, 0);
assert.equal(requests.length, 0);
const loading = place(1, 1);
place(0, 1.1);
await loading;
assert.equal(compiles, 0, 'pending drop finished out of sight');
const model = holder.children[0];
assert(model && !drop.root.visible);
await place(1, 1.25);
assert.equal(compiles, 1);
assert.equal(holder.children[0], model, 'brief turn reuses the same model');
const originals = images.slice();
assert.equal(originals.length, 2);

const preview = fittingResources();
let original!: T.Mesh, copy!: T.Mesh;
const viewer = new ModelSlot(source => {
  original = source.getObjectByProperty('isMesh', true) as T.Mesh;
  copy = original.clone(false);
  preview.configureMesh(copy);
  return () => {};
});
await viewer.set(id);
const map = (mesh: T.Mesh) => (mesh.material as T.MeshStandardMaterial).map!;
assert.notEqual(map(copy), map(original));
assert.equal(map(copy).image, map(original).image);
let disposals = 0;
original.geometry.addEventListener('dispose', () => disposals++);
place(0, 3);
assert.equal(holder.children.length, 0, 'first distant sample releases the model');
releaseUnusedOutfitResources();
assert.equal(disposals, 0, 'viewer still uses the same template');
viewer.clear();
releaseUnusedOutfitResources();
assert.equal(disposals, 1);
await viewer.set(id);
assert.equal(requests.length, 1, 'new context reuses decoded images');
assert(originals.every(image => !image.closes));

// Exceed the cache budget with different editions while the first is worn.
const scan = new ModelSlot(() => () => {});
const replacements = [...outfitModels.values()].filter(o => o.qualityRank && o.id !== id);
for (const item of replacements.slice(0, 14)) await scan.set(item.id);
assert(originals.every(image => !image.closes));
viewer.clear();
preview.dispose();
releaseUnusedOutfitResources();
assert.equal(disposals, 2);
await scan.set(replacements[14]!.id);
assert(originals.every(image => image.closes === 1), 'evict even after GPU disposal');
assert.equal(disposals, 2);
scan.clear();

// Cancel during parse, then let the replacement with the same ID finish first.
let resume!: () => void;
const waiting = new Promise<void>(resolve => { resume = resolve; });
const started = new Promise<Bitmap>(resolve => {
  pause = image => { pause = undefined; resolve(image); return waiting; };
});
const stale = viewer.set(id);
const late = await started;
viewer.clear();
await viewer.set(id);
const live = map(original).image as Bitmap;
resume();
await stale;
assert.equal(late.closes, 1);
assert.equal(live.closes, 0);
assert.equal(map(original).image, live);
assert(images.every(image => image.closes <= 1));
viewer.clear();
preview.dispose();
drop.release();
console.log('装备贴图复用、缓存淘汰、解析取消和地面模型可见性检查通过。');
