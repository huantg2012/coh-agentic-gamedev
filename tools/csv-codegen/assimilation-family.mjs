import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Candidate rules have their own output. Generating them does not switch the game protocol.
export function generateAssimilationFamily(check = false) {
  const files = ['assimilation-control-proposal.csv', 'assimilation-control-content-proposal.csv',
    'assimilation-family-proposal.csv', 'rift-native-worlds.csv', 'assimilation.csv'];
  const inputs = files.map(file => readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8'));
  const parse = text => {
    const [header, ...rows] = text.trim().split(/\r?\n/).map(line => line.split(','));
    return rows.map(row => {
      if (row.length !== header.length) throw Error('Invalid family CSV row');
      return Object.fromEntries(header.map((key, i) => [key, row[i]]));
    });
  };
  const numeric = raw => { const n = Number(raw); if (raw === '' || !Number.isFinite(n) || n < 0) throw Error('Invalid family number'); return n; };
  const unique = (rows, key) => { if (new Set(rows.map(row => row[key])).size !== rows.length) throw Error(`Duplicate ${key}`); };
  const params = parse(inputs[0]); unique(params, 'key');
  const rules = Object.fromEntries(params.map(row => [row.key, numeric(row.value)]));
  for (const row of parse(inputs[4])) if (['equipment_resistance_cap', 'growth_resistance_cap'].includes(row.key)) rules[row.key] = numeric(row.value);
  const content = parse(inputs[1]); unique(content, 'id');
  const ranks = content.filter(row => row.kind === 'technique').map(row => ({
    id: row.id, track: row.track, rank: numeric(row.rank), prevId: row.prev_id,
    name: row.name, requirement: row.requirement, cost: numeric(row.cost_kindling), effect: row.effect, value: numeric(row.value),
  }));
  const equipment = content.filter(row => row.kind === 'equipment').map(row => ({
    id: row.id, name: row.name, effect: row.effect, value: numeric(row.value),
  })); // Supply, quality and lifetime are deliberately not activated by B1.
  for (const track of ['healing', 'targeted', 'uptake', 'anchor', 'bridge']) {
    const rows = ranks.filter(row => row.track === track).sort((a, b) => a.rank - b.rank);
    if (rows.length !== 3 || rows.some((row, i) => row.rank !== i + 1 || row.prevId !== (rows[i - 1]?.id ?? ''))) throw Error(`Broken rank chain ${track}`);
  }
  if (ranks.length !== 15 || equipment.length !== 5) throw Error('Unexpected B1 content scope');
  const families = parse(inputs[2]).map(row => row.family); unique(families.map(family => ({ family })), 'family');
  if (families.length !== 6) throw Error('Expected six families');
  const worlds = parse(inputs[3]); unique(worlds, 'world_id');
  if (worlds.some(row => !families.includes(row.family))) throw Error('Unknown world family');
  const worldFamilies = Object.fromEntries(worlds.map(row => [row.world_id, row.family]));
  const version = createHash('sha256').update(inputs.join('\n')).digest('hex');
  const output = `// Generated from data/assimilation-*-proposal.csv, assimilation.csv and rift-native-worlds.csv. Do not edit.\n`
    + `export const FAMILY_RULESET = ${JSON.stringify({ algorithm: 1, version, rules, ranks, equipment, worldFamilies }, null, 2)} as const;\n`;
  const target = new URL('../../src/generated/assimilation-family-data.ts', import.meta.url);
  if (check) { if (readFileSync(target, 'utf8') !== output) throw Error('Stale family data'); }
  else writeFileSync(target, output);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) generateAssimilationFamily(process.argv.includes('--check'));
