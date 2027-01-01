import type { RiftClimate } from '../../src/generation/world-study/rift-climate.ts';
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const header = 'worldId,name,sky,low,medium,severe,light,fog,intensity,wind,period,swing,mask';
const localSky = new Map<string, RiftClimate['sky']>([
  ['crystal-fibre', 'snow'],
  ['cinder-ridge', 'ash'],
  ['ruptured-film', 'rain'],
]);

function integer(cell: string, min: number, max: number) {
  if (!/^\d+$/.test(cell) || +cell < min || +cell > max) throw Error('天气数值超出范围 ' + cell);
  return +cell;
}
function range(cell: string, min = 0, max = 100): [number, number] {
  const [a, b = a, ...extra] = cell.split('..');
  if (extra.length) throw Error('天气范围格式有误 ' + cell);
  const start = integer(a!, min, max);
  return [start, integer(b!, start, max)];
}

export function climateRows(text: string): RiftClimate[] {
  const [head, ...lines] = text.trimEnd().split(/\r?\n/);
  if (head !== header) throw Error('天气表字段有误。');
  const seen = new Set<string>();
  const rows = lines.map((line): RiftClimate => {
    const cells = line.split(',');
    if (cells.length !== header.split(',').length) throw Error('天气表列数不符。');
    const [worldId, name, sky] = cells;
    const effect = localSky.get(worldId!);
    if (!effect || (sky !== 'clear' && sky !== effect)) throw Error('天气与地区不符 ' + line);
    const id = worldId + '/' + name;
    if (!name || !/^[\u4e00-\u9fff]{1,8}$/u.test(name) || seen.has(id)) throw Error('天气名有误或重复 ' + id);
    seen.add(id);
    const row: RiftClimate = {
      worldId: worldId!, name, sky,
      low: integer(cells[3]!, 0, 100),
      medium: integer(cells[4]!, 0, 100),
      severe: integer(cells[5]!, 0, 100),
      light: range(cells[6]!),
      fog: range(cells[7]!),
      intensity: range(cells[8]!),
      wind: range(cells[9]!),
      period: range(cells[10]!, 12, 120),
      swing: range(cells[11]!, 0, 50),
      mask: integer(cells[12]!, 0, 25),
    };
    if (row.intensity[0] < row.swing[1] || row.intensity[1] + row.swing[1] > 100)
      throw Error(id + ' 的强度起伏超出 0 到 100。');
    if (sky === 'clear' ? row.intensity[1] > 0 || row.mask > 0 : row.intensity[0] === 0)
      throw Error(id + ' 的降水与脚步掩蔽不符。');
    return row;
  });
  for (const world of localSky.keys()) {
    const group = rows.filter((row) => row.worldId === world);
    for (const grade of ['low', 'medium', 'severe'] as const) {
      const candidates = group.filter((row) => row[grade] > 0);
      if (candidates.length < 2 || candidates.reduce((n, row) => n + row[grade], 0) !== 100)
        throw Error(world + ' ' + grade + ' 至少需要两种天气，概率之和须为 100%。');
    }
  }
  return rows;
}

export function climateSource(rows: RiftClimate[]) {
  return (
    '// GENERATED from data/rift-weather.csv by tools/field-pressure/weather.mjs.\n' +
    'export const RIFT_WEATHER = ' +
    '[\n' + rows.map((row) => '  ' + JSON.stringify(row) + ',').join('\n') + '\n]' +
    ' as const;\n'
  );
}

export const tablePath = 'data/rift-weather.csv';
export const sourcePath = 'src/generated/rift-weather.ts';

export class ChangedClimate extends Error {}

// Every writer uses the same local directory, including CLI code generation.
// Remove the unique child first. If another process has already reclaimed
// this owner, the child is gone and we must never touch its successor.
function release(lock: string, owner: string) {
  rmdirSync(join(lock, owner));
  rmdirSync(lock);
}

function reclaim(lock: string) {
  try {
    if (!lstatSync(lock).isDirectory()) return false;
    const owners = readdirSync(lock);
    if (owners.length !== 1) return false;
    const owner = owners[0]!;
    const match = /^([1-9]\d*)-([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.exec(owner);
    if (!match) return false;
    try {
      process.kill(Number(match[1]), 0);
      return false;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') return false;
    }
    release(lock, owner);
    mkdirSync(lock);
    return true;
  } catch {
    return false;
  }
}

export function withClimateLock(csv: string, write: () => void) {
  const lock = csv + '.lock';
  const owner = process.pid + '-' + randomUUID();
  try {
    mkdirSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    if (!reclaim(lock))
      throw new ChangedClimate(
        '天气表正在写入，请稍后重试。如果持续占用，请确认所有天气生成进程均已停止，再移走残留的 data/rift-weather.csv.lock 并重试。',
      );
  }
  try {
    mkdirSync(join(lock, owner));
  } catch (error) {
    rmdirSync(lock);
    throw error;
  }
  try {
    write();
  } finally {
    release(lock, owner);
  }
}

function localFile(root: string, name: string, create = false) {
  const file = join(realpathSync(root), name);
  const parent = dirname(file);
  // Only the generator may bootstrap src/generated. Check src itself
  // before creating a directory under a possibly linked working copy.
  if (create && !lstatSync(parent, { throwIfNoEntry: false }) && realpathSync(dirname(parent)) === dirname(parent))
    mkdirSync(parent);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (realpathSync(parent) !== parent || (stat ? !stat.isFile() : !create))
    throw Error('天气文件必须在项目内。');
  return file;
}

function checkFile(file: string, expected: string | undefined) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (
    realpathSync(dirname(file)) !== dirname(file) ||
    (stat ? !stat.isFile() || readFileSync(file, 'utf8') !== expected : expected !== undefined)
  )
    throw new ChangedClimate('检测到另一处修改。请重新核对天气表和生成文件。');
}

// Stage beside the destination. A hard-linked checkout must not truncate
// another checkout's generated file, even when the CLI rebuilds from CSV.
function replace(file: string, expected: string | undefined, value: string, verifyInput?: () => void) {
  if (realpathSync(dirname(file)) !== dirname(file)) throw new ChangedClimate('天气文件必须在项目内。');
  const temp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, value, { flag: 'wx' });
  try {
    verifyInput?.();
    checkFile(file, expected);
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

function writeSource(csv: string, text: string, source: string, built: string | undefined, content: string) {
  if (content !== built) replace(source, built, content, () => checkFile(csv, text));
}

export function generateClimate(root: string) {
  const csv = localFile(root, tablePath);
  withClimateLock(csv, () => {
    const text = readFileSync(csv, 'utf8');
    const content = climateSource(climateRows(text));
    const source = localFile(root, sourcePath, true);
    const built = lstatSync(source, { throwIfNoEntry: false }) ? readFileSync(source, 'utf8') : undefined;
    writeSource(csv, text, source, built, content);
    checkFile(csv, text);
    checkFile(source, content);
  });
}
