/** Derive the game's material array from embedded studio image payloads.
 * No second source of texture art. The small binary frame avoids a request
 * per map and preserves each glTF JPEG byte for byte. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stocks } from '../../../src/systems/crystal/sites/design';

const [, , dest, stage = 'review'] = process.argv;
if (!dest) throw Error('Pass the path for the material library');
const sources = new Map<string, Buffer>();
for (const world of ['grove', 'kilns', 'soundings'])
  for (const object of ['shelter', 'crossing', 'supply']) {
    const version = object === 'shelter' ? '04' : world === 'grove' && object === 'crossing' ? '03' : '02';
    const root = join(
      'docs/art/workshop',
      'rift-sites-' + world + '-' + object + '-' + stage + '-v' + version,
    );
    const record = JSON.parse(readFileSync(join(root, 'record.json'), 'utf8'));
    const file = record.files.find((f: { file: string }) => f.file.endsWith('.glb'));
    if (!file || !record.basedOn) throw Error('Incomplete: ' + root);
    const data = readFileSync(join(root, file.file)),
      end = data.readUInt32LE(12) + 20;
    const doc = JSON.parse(data.toString('utf8', 20, end));
    for (const item of doc.images) {
      const view = doc.bufferViews[item.bufferView];
      const bytes = data.subarray(end + 8 + view.byteOffset, end + 8 + view.byteOffset + view.byteLength);
      if (item.mimeType !== 'image/jpeg') throw Error('Unexpected image format ' + item.name);
      const saved = sources.get(item.name);
      if (saved && !saved.equals(bytes)) throw Error('Two different finishes for ' + item.name);
      sources.set(item.name, bytes);
    }
  }
const pieces: Buffer[] = [];
for (const sheet of ['base', 'normal', 'spec'])
  for (const stock of stocks) {
    const name = stock + '-' + sheet + '.jpg';
    const jpeg = sources.get(name);
    if (!jpeg) throw Error('No recorded usage for ' + name);
    const frame = Buffer.alloc(4);
    frame.writeUInt32LE(jpeg.length);
    pieces.push(frame, jpeg);
  }
const length = Buffer.concat(pieces);
writeFileSync(dest, length);
console.log('已从九件建模工坊记录提取', sources.size, '张贴图，共', length.byteLength, '字节。');
