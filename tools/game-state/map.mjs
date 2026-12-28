// One portable page. Strip local paths and fingerprints for individual files.
// Long lists of historic differences share a path dictionary across records.
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');

export function renderMap(model, guides = []) {
  const { atlas, features, evidence, meta = {}, health, diagnostics = {}, inventory = [] } = model;
  const { revision, fingerprint, snapshotAt, generatedAt, atlasPath } = meta;
  const paths = new Map();
  const freshness = Object.fromEntries(Object.entries(model.evidenceFreshness ?? {}).map(([id, item]) =>
    [id, { ...item, changed: (item.changed ?? []).map(path => {
      if (!paths.has(path)) paths.set(path,paths.size);
      return paths.get(path);
    }) }]));
  const payload = {
    atlas, features, evidence, guides, freshness, files: [...paths.keys()],
    meta: { revision, fingerprint, snapshotAt, generatedAt, atlasPath },
    health: health ?? { features: [], unowned: diagnostics.unowned ?? [], migration: [],
      groups: [{ title: '来源变动', count: diagnostics.stale?.length ?? 0, paths: diagnostics.stale ?? [] }] },
    warnings: [...diagnostics.errors ?? [], ...diagnostics.warnings ?? []],
    inventory: inventory.map(({ id, title, files = [], unowned = [] }) =>
      ({ id, title, files, count: files.length, unowned }))
  };
  const [base, manual] = read('guide.html').split('</style>');
  const parts = {
    DATA: JSON.stringify(payload).replaceAll('<','\\u003c'),
    BASE: base+'</style>',
    MANUAL: manual.trim(),
    STYLE: read('map.css'),
    READER: read('reader.js'),
    MAP: read('map.js')
  };
  // Only expand tokens in the template. Page data may itself contain markup.
  return read('map.html').replace(/\/\*(DATA|BASE|MANUAL|STYLE|READER|MAP)\*\//g, (_,key) => parts[key]);
}
