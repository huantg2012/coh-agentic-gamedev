import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

export function generateOutfit(asRows, outDir) {
  const natural = (value, max = 999) => {
    assert(/^\d+$/.test(value) && Number(value) <= max, 'Invalid outfit value ' + value);
    return Number(value);
  };
  const apparel = {}, loot = {}, slots = new Set();
  for (const row of asRows('apparel.csv')) {
    const { id, name, slot, detail, effect } = row;
    const rank = natural(row.rank, 4), weight = natural(row.weight_tenths), offeringCharges = natural(row.offering_charges);
    assert(['mask', 'coat'].includes(slot) && /^[a-z]+_[a-z]+$/.test(id) && id.startsWith(slot + '_'));
    assert(!apparel[id] && name && detail && effect && weight && offeringCharges && rank && !slots.has(slot+rank));
    slots.add(slot+rank);
    apparel[id] = { id, name, slot, rank, weight, offeringCharges, effect, detail,
      resistance: natural(row.pollution_resistance, 60), sight: natural(row.sight_percent, 50),
      guard: natural(row.guard_percent, 50), capacity: natural(row.capacity_tenths) };
  }
  assert.equal(slots.size, 8);
  for (const row of asRows('outfit-loot.csv')) {
    assert(['safe', 'contested', 'deep'].includes(row.tier) && !loot[row.tier]);
    const weights = keys => {
      const values = keys.map(key => natural(row[key + '_weight']));
      assert(values.some(Boolean));
      return values;
    };
    const kinds = weights(['mask','coat','bar','curio']);
    assert(kinds[0]+kinds[1] > 0);
    loot[row.tier] = { search: natural(row.search_percent,100), kill: natural(row.kill_percent,100),
      kinds, ranks: weights(['rank1','rank2','rank3','rank4']) };
  }
  assert.equal(Object.keys(loot).length, 3);
  const kit = {};
  const required = new Set(['head', 'mask', 'coat', 'wrist', 'hand', 'waist', 'leg', 'foot', 'lantern']);
  for (const { slot, name, detail } of asRows('keeper-kit.csv')) {
    assert(required.delete(slot) && name && detail, 'Invalid keeper kit entry ' + slot);
    kit[slot] = { name, detail };
  }
  assert.equal(required.size, 0, 'Incomplete keeper kit');
  writeFileSync(resolve(outDir, 'outfit-data.ts'), [
    '// Generated from apparel.csv, keeper-kit.csv and outfit-loot.csv. Do not edit.',
    "export type ApparelSlot = 'mask' | 'coat' | 'head' | 'wrist' | 'hand' | 'waist' | 'leg' | 'foot';",
    'export interface ApparelDefinition { readonly id: string; readonly name: string; readonly slot: ApparelSlot; readonly rank: number; readonly weight: number; readonly offeringCharges: number; readonly effect: string; readonly detail: string; readonly resistance: number; readonly sight: number; readonly guard: number; readonly capacity: number }',
    'export const APPAREL_DATA: Readonly<Record<string, ApparelDefinition>> = '+JSON.stringify(apparel,null,2)+';',
    'export const OUTFIT_LOOT = '+JSON.stringify(loot,null,2)+' as const;',
    'export const KEEPER_KIT = '+JSON.stringify(kit,null,2)+' as const;', '',
  ].join('\n'));
}
