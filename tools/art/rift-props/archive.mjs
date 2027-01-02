import { catalog } from './catalog.mjs';
import { mkdir, copyFile, readFile, writeFile, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const [, , source, stage, filter] = process.argv;
const stages = ['concept', 'views', 'body', 'surface', 'review'];
if (!source || !stages.includes(stage)) throw Error('archive.mjs <workdir> <stage> [piece]');
const base = resolve('docs/art/workshop');
for (const item of catalog) {
  const { world, key, ref, model, name, place, idea, detail, field, role } = item;
  if (filter && key !== filter && world + '-' + key !== filter) continue;
  const home = resolve(source, 'atelier', world);
  const bake = resolve(source, 'bake', world + '-' + key + '-');
  const shot = resolve(source, 'scenes', world + '-' + key + '-');
  const dir = join(base, ref(stage));
  const basedOn = stage === 'concept' ? undefined : ref(stages[stages.indexOf(stage) - 1]);
  if (basedOn) {
    const parent = JSON.parse(await readFile(join(base, basedOn, 'record.json')));
    if (parent.model !== model) throw Error('Wrong parent for ' + model);
  }
  const region = field
    ? { outcrop: '上栏', cradle: '中栏', apron: '下栏' }[key]
    : { crossing: '上栏', supply: '左下', looseCover: '右下' }[key];
  const solo = world === 'grove' && (key === 'crossing' || key === 'looseCover');
  const [title, note, sources] = {
    concept: [
      '造型原画',
      idea + (solo ? '' : ' 本件位于同地域组图的' + region + '。'),
      [
        [
          join(home, solo ? key + '-concept.png' : field ? 'field.png' : 'concept.png'),
          'concept.png',
          place + ' · ' + role,
        ],
      ],
    ],
    views: [
      '正交设计与定尺',
      detail,
      [
        [join(home, key + '-views.png'), 'views.png', '正、侧、背与俯视设计'],
        [join(home, key + '-dimensions.png'), 'dimensions.png', '尺寸详图 · 地图装配'],
        ...(world === 'soundings' && key === 'crossing'
          ? [[join(home, 'crossing-prow.png'), 'prow.png', '侧舷修订 · 锚、链和舷窗']]
          : []),
      ],
    ],
    body: [
      '无色分件',
      detail,
      [
        [bake + 'body.png', 'front.png', '素模 · 前侧'],
        [bake + 'reverse.png', 'back.png', '素模 · 背侧'],
        [bake + 'body.glb', 'body.glb', '可旋转素模'],
      ],
    ],
    surface: [
      '表面与局部',
      idea + ' 局部图可对照不同材料的断口与接缝。',
      [
        [bake + 'surface.png', 'surface.png', '材质全景'],
        [bake + 'detail.png', 'detail.png', '材质近景'],
        [bake + 'surface.glb', 'surface.glb', '可旋转材质稿'],
      ],
    ],
    review: [
      '整体验收 · ' + place,
      idea,
      [
        [shot + 'field.jpg', 'field.jpg', '地图工坊 · 现场'],
        ...(key === 'crossing'
          ? ['top', 'under'].map((k, i) => [
              shot + k + '.jpg',
              k + '.jpg',
              i ? '桥下 · 玩家视角' : '桥上 · 玩家视角',
            ])
          : []),
        [join(base, ref('surface'), 'surface.glb'), 'finished.glb', '可旋转成品 · 含材质'],
      ],
    ],
  }[stage];
  const context = stage === 'review' ? ' ' + (await readFile(shot + 'note.txt', 'utf8')).trim() : '';
  for (const [src] of sources) await access(src);
  await mkdir(dir);
  const files = [];
  for (const [src, file, name] of sources) {
    await copyFile(src, join(dir, file));
    files.push({ file, name });
  }
  const record = {
    model,
    stage,
    basedOn,
    title: name + ' · ' + title,
    note: note + context,
    files,
    reviews: [],
    date: new Date().toISOString(),
  };
  await writeFile(join(dir, 'record.json'), JSON.stringify(record, null, 2) + '\n');
  console.log(ref(stage));
}
