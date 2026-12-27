/** Generate JSON inputs for browser.mjs. No browser is launched by this module. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { outfits, experiments, example } from '../../src/systems/arsenal/cases.ts';
import { catalog, isWeapon } from '../../src/systems/arsenal/catalog.ts';

export const baseline = JSON.parse(readFileSync(new URL('before.json', import.meta.url), 'utf8'));
export const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
export const grades = ['low', 'medium', 'severe'];
export const seeds = [...new Set(baseline.map((b) => b.seed))].sort((a, b) => a - b);
export const weapons = Object.values(catalog).filter(isWeapon);
export const routes = ['attack', 'avoid', 'greedy', 'return', 'linger'];
export const toolsFor = (mode) => {
  const use = (effect) => mode === 'both' || mode === 'interrupt' || mode === effect;
  return [
    [
      'amber_beetle',
      use('heal') ? 'heal' : null,
      use('heal') ? 'after' : mode === 'original' ? 'cache' : 'keep',
    ],
    ['salted_vial', use('purge') ? 'purge' : null, use('purge') || mode === 'original' ? 'after' : 'keep'],
  ];
};
export const arenas = {
  'crystal-fibre': 156,
  'cinder-ridge': 92,
  'ruptured-film': 156,
};
const fixed = (world, grade, seed, route = 'attack') => ({ world, seed, grade, route, fixed: true });
// Wait in play to test the high-pollution combination.
// Never set player stats, give imaginary cargo or move a patrol into view.
export const conditions = {
  risk: {
    waitPoll: 70,
    note: '在首战和翻找后实际等到污染达到 70 再去争夺点。走动时继续计费并闪避巨兽，逐击检查是否有献祭空间。',
  },
};
export function jobs(batch) {
  // Freeze the actual scope independently of outcome and of files present on disk.
  if (batch === 'sample') {
    const variant = (j) =>
      j.world === 'cinder-ridge'
        ? ['barbed_harpoon', 'gig', 'harpoon', 'speargun', 'whaling_harpoon'].includes(j.kit[0])
        : j.world === 'crystal-fibre'
          ? j.kit[0] === 'speargun' || (j.backstep && ['sabre', 'whaling_harpoon'].includes(j.kit[0]))
          : j.flank && j.kit[0] === 'short_spear';
    return [
      ...jobs('attack'),
      ...jobs('avoid').filter((j) => j.seed === 2),
      ...jobs('return').filter((j) => j.seed === 2 || j.grade === 'severe'),
      ...jobs('linger').filter(
        (j) => j.seed === arenas[j.world] && grades.indexOf(j.grade) === worlds.indexOf(j.world),
      ),
      ...jobs('weapons'),
      ...jobs('backstep').filter(variant),
      ...jobs('flank').filter(variant),
      ...jobs('outfits').filter((j) => j.grade === 'medium'),
      ...jobs('builds').filter((j) =>
        [
          'pierce',
          'hush',
          'barb',
          'break',
          'stitch',
          'dim',
          'quiet',
          'noise',
          'crowd',
          'guard',
          'light',
          'mud',
        ].includes(j.tag.split('-')[1]),
      ),
      ...jobs('conditions'),
      ...jobs('tools').filter(
        (j) => j.world === 'crystal-fibre' && j.grade === 'medium' && /-(original|both|interrupt)$/.test(j.tag),
      ),
      jobs('recap')[0],
      jobs('live')[0],
      jobs('natural')[0],
    ];
  }
  // Separate cold-reload checks. They stop at a saved position and are
  // deliberately excluded from all route and weapon outcome counts.
  if (batch === 'reload')
    return [
      {
        ...fixed('cinder-ridge', 'medium', 92),
        kit: ['dagger', 'head_hood'],
        resumeAt: 'chase',
        tag: 'reload-chase',
      },
      { ...fixed('ruptured-film', 'severe', 156, 'linger'), resumeAt: 'titan', tag: 'reload-titan' },
      { ...jobs('recap')[0], resumeAt: 'purge', tag: 'reload-purge' },
    ];
  // Compare the same starting crowbar on every severe seed, adding only
  // the ordinary goggles. The built-in search penalty remains in effect.
  if (batch === 'goggles') return jobs('attack').filter(j => j.grade === 'severe')
    .map(j => ({ ...j, kit:['mask_watch'], keepStarter:true, tag:'goggles-' + j.world + '-' + j.seed }));
  if (routes.includes(batch))
    return grades.flatMap((grade) =>
      seeds.flatMap((seed) =>
        worlds.map((world) => ({
          ...fixed(world, grade, seed, batch),
          ...(batch === 'linger' ? { limit: 400, hz: 20 } : {}),
        })),
      ),
    );
  if (batch === 'natural')
    return grades.flatMap((grade) =>
      ['attack', 'avoid', 'greedy'].map((route) => ({
        grade,
        route,
        natural: true,
        capture: true,
        tag: 'natural-' + grade + '-' + route,
      })),
    );
  if (batch === 'melee') {
    const kit = [
      ['crowbar', 'short_spear', 'claw_hammer'],
      ['short_knife', 'baseball_bat', 'long_spear'],
      ['iron_hammer', 'sabre', 'machete'],
    ];
    return grades.flatMap((grade, i) =>
      worlds.map((world, j) => ({
        ...fixed(world, grade, arenas[world]),
        kit: [kit[i][j]],
        combo: true,
        tag: 'melee-' + world + '-' + grade,
      })),
    );
  }
  if (batch === 'live')
    return grades.flatMap((grade) =>
      worlds.map((world) => ({
        ...fixed(world, grade, arenas[world]),
        fixed: false,
        capture: true,
        tag: 'live-' + world + '-' + grade,
      })),
    );
  if (batch === 'conditions') {
    const heavy = jobs('builds').find((j) => j.tag === 'build-risk-3');
    return [{ ...heavy, tag: 'condition-risk-3', waitPoll: conditions.risk.waitPoll }];
  }
  if (batch === 'builds')
    return experiments.flatMap((b) =>
      [0, 1, 2, 3].map((v) => {
        const { scenario, specs } = example(b, v);
        return {
          ...fixed('crystal-fibre', b.id === 'risk' ? 'severe' : 'medium', arenas['crystal-fibre']),
          kit: specs,
          fightCache: true,
          tag: 'build-' + b.id + '-' + v,
          tools: scenario.tools?.map(([id, mode]) => [
            id,
            mode === 0 ? 'heal' : mode === 1 ? 'purge' : null,
            mode === undefined ? 'cache' : 'after',
          ]),
        };
      }),
    );
  return worlds.flatMap((world) => {
    const fixture = fixed(world, 'medium', arenas[world]);
    // Same two occupied slots as the tool tests. Wait for a real cap,
    // then open the vial once and wait for the clock to run out again.
    if (batch === 'recap')
      return [
        {
          ...fixture,
          route: 'linger',
          hz: 20,
          limit: 400,
          weight: 70,
          tools: [
            ['amber_beetle', null, 'keep'],
            ['salted_vial', 'purge', 'full'],
          ],
          tag: 'recap-' + world,
        },
      ];
    if (batch === 'weapons')
      return weapons.map(({ id }) => ({
        ...fixture,
        kit: [id],
        fightCache: true,
        probes: true,
        tag: 'weapon-' + world + '-' + id,
      }));
    if (batch === 'backstep')
      return weapons.map(({ id }) => ({
        ...fixture,
        kit: [id],
        fightCache: true,
        probes: true,
        backstep: true,
        tag: 'backstep-' + world + '-' + id,
      }));
    if (batch === 'flank')
      return weapons.map(({ id }) => ({
        ...fixture,
        kit: [id],
        fightCache: true,
        probes: true,
        flank: true,
        tag: 'flank-' + world + '-' + id,
      }));
    if (batch === 'outfits')
      return grades.flatMap((grade) =>
        outfits.map((o) => ({
          ...fixture,
          grade,
          kit: o.settings,
          fightCache: true,
          tag: 'outfit-' + world + '-' + (grade === 'medium' ? '' : grade + '-') + o.id,
        })),
      );
    if (batch === 'tools')
      return grades.flatMap((grade) =>
        ['none', 'original', 'heal', 'purge', 'both', 'interrupt'].map((mode) => ({
          ...fixture,
          grade,
          tools: toolsFor(mode),
          fightCache: true,
          interrupt: mode === 'interrupt',
          weight: 70,
          tag: 'tools-' + world + '-' + grade + '-' + mode,
        })),
      );
    throw Error('Unknown batch ' + batch);
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const selected = process.argv
    .slice(2)
    .flatMap(jobs)
    .filter(
      (j) =>
        (!process.env.GRADE || j.grade === process.env.GRADE) &&
        (!process.env.WORLD || j.world === process.env.WORLD),
    );
  if (!selected.length) throw Error('No cases selected.');
  console.log(JSON.stringify(selected));
}
