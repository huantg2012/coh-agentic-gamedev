import { validWeather, type RiftWeather } from '@/generation/world-study/rift-weather';
import type { Source } from './model';
import { validWatchRule, type WatchRule } from '@/generation/world-study/field-watch-rule';

/** The evidence table contains only numbers and enum tokens. A link can
 * select an existing row, never supply arbitrary weather or a geometry blob. */
export function archivedWeather(value: (name: string) => string): RiftWeather {
  const weather = {
    sky: value('sky') as RiftWeather['sky'],
    light: Number(value('light')),
    fog: Number(value('fog')),
    intensity: Number(value('intensity')),
    wind: Number(value('wind')),
    cycle: {
      period: Number(value('period')),
      phase: Number(value('phase')),
      swing: Number(value('swing')),
      mask: Number(value('mask')),
    },
  };
  if (!validWeather(weather, true)) throw Error('图集缺少有效的天气记录。');
  return weather;
}

/** A missing CSV column refers to the initial deployed watches. A draft
 * without the field is older still and reopens the climate-only preview. */
export function archivedWatchRule(value: (name: string) => string, grade: string): WatchRule {
  const rule = value('watch_rule');
  if (rule === undefined || rule === '' || rule === '1') return 1;
  const parsed = Number(rule);
  if (String(parsed) === rule && validWatchRule(parsed, grade)) return parsed;
  throw Error('存档巡逻规则与污染档位不符。');
}

export type ArchiveRef = { identity: string; weather: RiftWeather; watchRule: WatchRule };

export function findArchivedMap(csv: string, source: Source, identity: string): ArchiveRef {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  const names = header!.split(',');
  for (const row of rows) {
    const values = row.split(',');
    const col = (name: string) => values[names.indexOf(name)] ?? '';
    if (
      col('world') !== source.world ||
      col('grade') !== source.grade ||
      col('seed') !== String(source.seed) ||
      col('identity') !== identity
    )
      continue;
    if (names.length !== values.length || values.some((v) => v === '')) break;
    return { identity, weather: archivedWeather(col), watchRule: archivedWatchRule(col, source.grade) };
  }
  throw Error('图集与本地验收表不一致。请从本地验收图集重新打开。');
}

const samples = ['fixed', 'extra', 'holdout', 'independent', 'replication'];
export const exitSamples: readonly string[] = [...samples, 'egress'];

export function archiveLocation(key: string, grade: Source['grade']) {
  const [name, identity, extra] = key.split('-');
  if (!name || !identity || !/^[a-f0-9]{8}$/.test(identity) || extra !== undefined)
    throw Error('图集链接不完整。');
  const crossing = name.startsWith('exit');
  const cohort = crossing ? name.slice(4) : name;
  if (crossing ? grade !== 'severe' || !exitSamples.includes(cohort) : !samples.includes(cohort))
    throw Error('图集样本与污染档位不符。');
  const suffix = crossing ? '-exit-' + cohort : cohort === 'fixed' ? '' : '-' + cohort;
  return { path: '/docs/qa/rift-space-r16' + suffix + '.csv', identity, crossing };
}

export async function readArchivedMap(key: string, source: Source, signal: AbortSignal) {
  const { path, identity, crossing } = archiveLocation(key, source.grade);
  const response = await fetch(path, { signal });
  if (!response.ok) throw Error('无法读取本地验收记录。');
  const archive = findArchivedMap(await response.text(), source, identity);
  if (crossing !== (archive.watchRule === 3)) throw Error('图集与本地巡逻规则不符。');
  return archive;
}
