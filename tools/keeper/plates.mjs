// Render all contact sheets from one set of locally generated GLBs.
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = process.argv[2];
if (!dir) throw Error('请指定模型构建目录');
const render = fileURLToPath(new URL('./views.mjs', import.meta.url));
const plates = JSON.parse(await readFile(new URL('./plates.json', import.meta.url), 'utf8'));
for (const [name, [model, params]] of Object.entries(plates)) {
  if (process.argv.length > 3 && !process.argv.slice(3).includes(name)) continue;
  const task = spawnSync(
    process.execPath,
    [render, join(dir, model + '.glb'), join(dir, name + '.png'), JSON.stringify(params)],
    { stdio: 'inherit' },
  );
  if (task.error) throw task.error;
  if (task.status !== 0) throw Error('渲染失败 ' + name);
}
