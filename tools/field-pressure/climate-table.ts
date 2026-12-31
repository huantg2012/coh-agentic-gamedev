import {
  climateError,
  columns,
  sameClimate,
  type RiftClimate,
} from '../../src/generation/world-study/rift-climate.ts';
import { readFileSync, writeFileSync, lstatSync, renameSync, unlinkSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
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
        const value = cells[i];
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

// All paths are fixed. A failed write cannot leave half a TypeScript module.
// Only replace a perfectly reproducible pair. Never reformat a hand-edited table.
export function replaceClimate(root: string, before: RiftClimate, after: RiftClimate) {
  for (const row of [before, after]) {
    const error = climateError(row);
    if (error) throw Error(error);
  }
  if (before.worldId !== after.worldId || before.grade !== after.grade)
    throw Error('只能修改原世界和污染档。');
  const path = (name: string) => {
    const file = join(realpathSync(root), name);
    if (!lstatSync(file).isFile() || realpathSync(file) !== file) throw Error('天气文件必须在项目内。');
    return file;
  };
  const csv = path(tablePath),
    source = path(sourcePath);
  const text = readFileSync(csv, 'utf8'),
    built = readFileSync(source, 'utf8');
  const rules = climateRows(text);
  const index = rules.findIndex((r) => r.worldId === before.worldId && r.grade === before.grade);
  if (index < 0 || !sameClimate(before, rules[index]))
    throw new ChangedClimate('这档天气有新版本。本次未写入，请先核对更新后的差异。', rules[index]);
  if (climateCsv(rules) !== text || climateSource(rules) !== built)
    throw new ChangedClimate('天气表和生成文件不同步。请先核对本地改动。');
  if (sameClimate(before, after)) return;
  rules[index] = after;
  const next = climateCsv(rules);
  const content = climateSource(climateRows(next));
  const replace = (file: string, expected: string, value: string) => {
    const temp = file + '.' + randomUUID() + '.tmp';
    writeFileSync(temp, value, { flag: 'wx' });
    try {
      if (readFileSync(file, 'utf8') !== expected)
        throw new ChangedClimate('检测到另一处修改。请重新核对天气。');
      renameSync(temp, file);
    } catch (error) {
      unlinkSync(temp);
      throw error;
    }
  };
  replace(csv, text, next);
  try {
    replace(source, built, content);
  } catch (error) {
    replace(csv, next, text);
    throw error;
  }
}
