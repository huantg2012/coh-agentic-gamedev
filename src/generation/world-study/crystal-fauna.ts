import type { GeneratedRiftLayout } from '@/generation/types';
import type { BASIN_FAUNA } from '@/generated/basin-fauna';
import type { CINDER_FAUNA } from '@/generated/cinder-fauna';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { mix32 } from '@/generation/seed-fork';

// IDs are motion/footprint slots. The saved world supplies the actual
// organism, contact effect and material without altering existing recipes.
export type Species =
  | (typeof CRYSTAL_FAUNA)[number]
  | (typeof CINDER_FAUNA)[number]
  | (typeof BASIN_FAUNA)[number];
export const basinSpecies = (row: Species) => 'origin' in row && row.origin === 'ruptured-film';
export const kilnSpecies = (row: Species) => 'origin' in row && row.origin === 'cinder-ridge';
export type CrystalPopulation = Readonly<Record<string, Species>>;
export function validFamily(value: unknown, world = 'crystal-fibre'): value is readonly Species[] {
  if (!Array.isArray(value) || value.length !== CRYSTAL_FAUNA.length) return false;
  // The recipe freezes balance; only the supported rigs and simulation
  // profiles have to match today's build.
  return value.every((row, i) => {
    const base = CRYSTAL_FAUNA[i]!;
    return (
      row?.id === base.id &&
      (world === 'cinder-ridge' || world === 'ruptured-film' ? row.origin === world : !('origin' in row)) &&
      row.kind === base.kind &&
      row.substrate === base.substrate &&
      typeof row.name === 'string' &&
      row.name.length > 0 &&
      row.name.length <= 12 &&
      typeof row.affliction === 'string' &&
      row.affliction.length <= 8 &&
      !!row.affliction === !!base.affliction &&
      /^[a-f0-9]{6}$/.test(row.crystal) &&
      Number.isInteger(row.damage) &&
      row.damage >= 0 &&
      row.damage <= 100 &&
      Number.isInteger(row.slow) &&
      row.slow >= 0 &&
      row.slow < 75 &&
      Number.isFinite(row.pollution) &&
      row.pollution >= 0 &&
      row.pollution <= 100 &&
      (!row.affliction || (row.damage > 0 && row.slow > 0 && row.pollution > 0))
    );
  });
}

/** Resolve the simulation substrate before checking patrol windows. All
 * three local species tables share the same four locomotion slots. */
export function assignPatrolSpecies(spawns: GeneratedRiftLayout['enemySpawns'], seed: number) {
  const animals = CRYSTAL_FAUNA.filter(row => row.kind === 'animal');
  const offset = mix32(seed, 'crystal-animal');
  let beasts = 0;
  return spawns.map((e, i) => {
    // Beyond the starter cache the taller silhouette is readable even if
    // the lowest part of the patrol crosses behind it.
    const human = e.type === 'rewriter' || i % 3 === 0;
    const index = human || e.patrolRules?.grade === 'low' ? 0 : beasts++;
    const substrate = human ? 'human_remnant' : animals[(offset + index) % animals.length]!.substrate;
    return { ...e, form: { ...e.form!, substrate } };
  });
}

export function populateCrystal(layout: GeneratedRiftLayout, family: readonly Species[]) {
  const population: Record<string, Species> = {};
  function pick(kind: Species['kind'], index: number) {
    const group = family.filter((s) => s.kind === kind);
    const offset = kind === 'human' ? 0 : mix32(layout.seed, 'crystal-' + kind);
    return group[(offset + index) % group.length]!;
  }
  let beasts = 0;
  const enemySpawns = layout.enemySpawns.map((e, i) => {
    const row =
      e.type === 'rewriter' ? pick('human', 1) :
        e.patrolRules ? family.find(s => s.substrate === e.form!.substrate)! :
        i === 1 ? pick('human', 0) : pick('animal', beasts++);
    population[e.id] = row;
    return { ...e, form: { ...e.form!, substrate: row.substrate } };
  });
  let paint = 0,
    mist = 0;
  const fields = layout.contaminationDraw.forms
    .filter((f) => f.portfolio !== 'jia')
    .map((f) => {
      const wet = f.portfolio === 'bing';
      const index = wet ? paint++ : mist++;
      const id = 'ENM_' + (wet ? 'BING' : 'DING') + '_' + String(index + 1).padStart(2, '0');
      const row = pick(wet ? 'paint' : 'volume', index);
      population[id] = row;
      return { ...f, substrate: row.substrate };
    });
  const forms = [...enemySpawns.map((e) => e.form), ...fields];
  return {
    layout: { ...layout, enemySpawns, contaminationDraw: { ...layout.contaminationDraw, forms } },
    population,
    fields,
  };
}
