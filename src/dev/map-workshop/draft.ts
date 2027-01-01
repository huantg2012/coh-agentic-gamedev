import { facilities, type FacilityEdit } from './facilities';
import { validWatchRule } from '@/generation/world-study/field-watch-rule';
import { validWeather } from '@/generation/world-study/rift-weather';
import { supportsFirstPerson } from '@/generation/world-study/first-person';
import { isPollutionGrade } from '@/generation/world-study/pollution-grade';
import { inside, isEnemy, labels, projectRocks, type Field, type Pin, type Source } from './model';

export function sourceOf(world: unknown, grade: unknown, seed: unknown): Source {
  if (
    typeof world !== 'string' ||
    !supportsFirstPerson(world) ||
    !isPollutionGrade(grade) ||
    typeof seed !== 'number' ||
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw new Error('请选择开放世界、污染档和 0 到 4294967295 之间的整数种子。');
  return { world, grade, seed };
}

export const pinLimit = 512;
export const earlyPreview = (f: Field) =>
  (f.record.revision === 15 && !f.reliefPolicy?.siteRule) ||
  (f.record.revision === 16 && !f.record.watchRule);

export function serialize(f: Field) {
  const rocks = f.meshes.filter((m) => m.spec.blocking).map(({ spec: { id, x, y } }) => ({ id, x, y }));
  return {
    format: 'coh-map-draft-v2',
    revision: f.record.revision,
    ...(f.record.watchRule ? { watchRule: f.record.watchRule } : {}),
    ...(f.surface ? { siteRule: f.reliefPolicy?.siteRule ?? 1 } : {}),
    locks: f.locks.join(''),
    edits: f.edits,
    world: f.world,
    grade: f.grade,
    seed: f.seed,
    signature: f.record.meta.signature,
    cols: f.cols,
    rows: f.rows,
    unit: f.unit,
    land: f.land.join(''),
    heights: Array.from(f.heights),
    pins: f.pins,
    rocks,
    ...(f.surface?.weather?.cycle ? { baseWeather: f.surface.weather } : {}),
    weather: f.weather,
  };
}

type Draft = ReturnType<typeof serialize>;
function requireDraft(ok: unknown): asserts ok {
  if (!ok) throw new Error('文件格式或地图数据不正确，当前草案已保留。');
}
export function readDraft(text: string) {
  const draft: Draft = JSON.parse(text);
  requireDraft(draft?.format === 'coh-map-draft-v1' || draft?.format === 'coh-map-draft-v2');
  const revision = draft.format === 'coh-map-draft-v1' ? 14 : draft.revision;
  requireDraft(revision === 14 || revision === 15 || revision === 16);
  const source = sourceOf(draft.world, draft.grade, draft.seed);
  const { signature, siteRule, watchRule } = draft;
  if ('watchRule' in draft) requireDraft(revision === 16 && validWatchRule(watchRule, source.grade));
  requireDraft(
    revision === 16
      ? siteRule === 2 || (siteRule === 3 && !!watchRule)
      : siteRule === undefined || (revision === 15 && (siteRule === 1 || siteRule === 2)),
  );
  if ('baseWeather' in draft) requireDraft(revision === 16 && validWeather(draft.baseWeather, true));
  const restoreForTrial = (base: Field) => restore(base, draft, revision);
  return {
    source,
    revision,
    signature,
    siteRule,
    watchRule,
    baseWeather: draft.baseWeather,
    restore: (base: Field) => restoreForTrial(base).field,
    restoreForTrial,
  };
}

function restore(base: Field, d: Draft, revision: number) {
  if (
    base.record.meta.signature !== d.signature ||
    base.world !== d.world ||
    base.seed !== d.seed ||
    base.grade !== d.grade ||
    base.record.revision !== revision ||
    base.record.watchRule !== d.watchRule ||
    (d.siteRule !== undefined && d.siteRule !== (base.reliefPolicy?.siteRule ?? 1)) ||
    base.cols !== d.cols ||
    base.rows !== d.rows ||
    base.unit !== d.unit
  )
    throw new Error('正式生成结果与草案底图不一致，已停止导入。');
  const n = base.land.length;
  requireDraft(typeof d.land === 'string' && d.land.length === n && /^[01]+$/.test(d.land));
  const land = Uint8Array.from(d.land, Number);
  const valid = (v: number, min = 0, max = 100) => Number.isFinite(v) && v >= min && v <= max;
  requireDraft(
    Array.isArray(d.heights) &&
      d.heights.length === n &&
      d.heights.every((h, i) => (base.surface || land[i] ? valid(h, -90, 180) : h === 0)),
  );
  requireDraft(validWeather(d.weather, revision === 16));
  if (d.baseWeather) requireDraft(JSON.stringify(d.baseWeather) === JSON.stringify(base.surface?.weather));
  const point = (p: { x: number; y: number }) =>
    p && Number.isFinite(p.x) && Number.isFinite(p.y) && inside(base, p);
  requireDraft(Array.isArray(d.pins) && d.pins.length <= pinLimit);
  // Runtime patrols use tile coordinates. Don't validate a different path
  // from the one the player will see after the conversion to tile centres.
  const centred = (n: number) => n % base.unit === base.unit / 2;
  const ids = new Set<string>();
  const pins: Pin[] = d.pins.map(({ x, y, id, kind, name, end }) => {
    requireDraft(point({ x, y }) && typeof id === 'string' && /^[\w-]{1,96}$/.test(id) && !ids.has(id));
    ids.add(id);
    requireDraft(typeof kind === 'string' && Object.hasOwnProperty.call(labels, kind));
    requireDraft(
      isEnemy(kind) ? base.choices.some((c) => c.kind === kind && c.name === name) : labels[kind] === name,
    );
    requireDraft(kind === 'patrol' ? end && point(end) : end === undefined);
    if (end && ![x, y, end.x, end.y].every(centred))
      throw new Error('巡逻 ' + id + ' 的起点和终点须在地格中心。已保留当前草案。');
    return { x, y, id, kind, name, ...(end ? { end: { x: end.x, y: end.y } } : {}) };
  });
  requireDraft(['spawn', 'exit'].every((k) => pins.filter((p) => p.kind === k).length === 1));
  const solids = base.meshes.filter((m) => m.spec.blocking);
  requireDraft(Array.isArray(d.rocks) && d.rocks.length === solids.length);
  const rocks = new Map<number, { x: number; y: number }>();
  for (const { id, x, y } of d.rocks) {
    requireDraft(point({ x, y }) && solids.some((m) => m.spec.id === id) && !rocks.has(id));
    rocks.set(id, { x, y });
  }
  let locks = new Uint8Array(n);
  const edits: FacilityEdit[] = [];
  if (d.format === 'coh-map-draft-v2') {
    requireDraft(typeof d.locks === 'string' && d.locks.length === n && /^[01]+$/.test(d.locks));
    locks = Uint8Array.from(d.locks, Number);
    const source = new Set(facilities(base).map((p) => p.id));
    requireDraft(Array.isArray(d.edits) && d.edits.length <= source.size);
    for (const { id, x, y, turns, hidden } of d.edits) {
      requireDraft(
        source.delete(id) &&
          point({ x, y }) &&
          x % base.unit === 0 &&
          y % base.unit === 0 &&
          Number.isInteger(turns) &&
          turns >= 0 &&
          turns < 4 &&
          typeof hidden === 'boolean',
      );
      edits.push({ id, x, y, turns, hidden });
    }
  }
  const field = {
    ...base,
    locks,
    edits,
    land,
    heights: Float32Array.from(d.heights),
    pins,
    weather: structuredClone(d.weather),
  };
  return projectRocks(base, field, rocks);
}
