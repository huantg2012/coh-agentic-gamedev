import {
  climateError,
  columns,
  sameClimate,
  type RiftClimate,
} from '../../src/generation/world-study/rift-climate.ts';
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

export const climateCsv = (rules: RiftClimate[]) =>
  [columns.join(','), ...rules.map((row) => columns.map((k) => row[k]).join(','))].join('\n') + '\n';

export function climateRows(text: string) {
  const [head, ...lines] = text.trimEnd().split(/\r?\n/);
  if (head !== columns.join(',') || lines.length !== 9) throw Error('天气表需要三地九档。');
  const seen = new Set<string>();
  return lines.map((line) => {
    const cells = line.split(',');
    if (cells.length !== columns.length) throw Error('天气表列数不符。');
    const row = Object.fromEntries(
      columns.map((key, i) => {
        const value = cells[i]!;
        if (i < 3) return [key, value];
        if (!/^-?\d+$/.test(value)) throw Error('天气数值须为整数。');
        return [key, +value];
      }),
    ) as unknown as RiftClimate;
    const error = climateError(row);
    if (error) throw Error(error);
    const id = row.worldId + '/' + row.grade;
    if (seen.has(id)) throw Error('天气重复 ' + id);
    seen.add(id);
    return row;
  });
}

export function climateSource(rows: RiftClimate[]) {
  return (
    '// GENERATED from data/rift-weather.csv by tools/field-pressure/weather.mjs.\n' +
    'export const RIFT_WEATHER = ' +
    JSON.stringify(rows, null, 2) +
    ' as const;\n'
  );
}

export const tablePath = 'data/rift-weather.csv';
export const sourcePath = 'src/generated/rift-weather.ts';

export class ChangedClimate extends Error {
  readonly current?: RiftClimate;
  constructor(message: string, current?: RiftClimate) {
    super(message);
    this.current = current;
  }
}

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
        '天气表正在写入，请稍后重试。如果持续占用，请确认所有发布与生成进程均已停止，再移走残留的 data/rift-weather.csv.lock 并重试。',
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

// Only replace a perfectly reproducible pair. Never reformat a hand-edited table.
export function replaceClimate(root: string, before: RiftClimate, after: RiftClimate) {
  for (const row of [before, after]) {
    const error = climateError(row);
    if (error) throw Error(error);
  }
  if (before.worldId !== after.worldId || before.grade !== after.grade)
    throw Error('只能修改原世界和污染档。');
  const csv = localFile(root, tablePath),
    source = localFile(root, sourcePath);
  withClimateLock(csv, () => updatePair(csv, source, before, after));
}

function updatePair(csv: string, source: string, before: RiftClimate, after: RiftClimate) {
  const text = readFileSync(csv, 'utf8'),
    built = readFileSync(source, 'utf8');
  const rules = climateRows(text);
  // A stale reply can update the editor's live weather. Never send an
  // unpublished row from a hand-edited or partially written CSV.
  if (climateCsv(rules) !== text || climateSource(rules) !== built)
    throw new ChangedClimate('天气表和生成文件不同步。请先核对本地改动。');
  const index = rules.findIndex((r) => r.worldId === before.worldId && r.grade === before.grade);
  const current = rules[index];
  if (!current || !sameClimate(before, current))
    throw new ChangedClimate('这档天气有新版本。本次未写入，请先核对更新后的差异。', current);
  if (sameClimate(before, after)) return;
  rules[index] = after;
  const next = climateCsv(rules);
  const content = climateSource(climateRows(next));
  replace(csv, text, next);
  try {
    writeSource(csv, next, source, built, content);
  } catch (error) {
    replace(csv, next, text);
    throw error;
  }
  // A text editor need not honour our lock. Never acknowledge a mismatched
  // pair or roll back another writer's edits after the second rename.
  checkFile(csv, next);
  checkFile(source, content);
}
