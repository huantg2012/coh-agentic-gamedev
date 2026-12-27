import { mkdirSync, writeFileSync } from 'node:fs';
import { TileGrid } from '@/systems/tile-grid';
import { createR100ProductionRecipe, createR100AutomaticRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { currentView } from '@/generation/world-study/first-person';
import { measureCrossing } from './traverse';

const seeds = process.argv.slice(2).map(Number);
for (const id of Object.keys(currentView)) {
  if (process.env.WORLD && process.env.WORLD !== id) continue;
  for (const seed of seeds.length ? seeds : [id === 'cinder-ridge' ? 92 : 156])
    for (const grade of ['low', 'medium', 'severe'] as const) {
      if (process.env.GRADE && grade !== process.env.GRADE) continue;
      const old = process.env.BASELINE === '1';
      const t = performance.now();
      try {
        const r = old
          ? createR100AutomaticRecipe(id, seed, grade, true)
          : createR100ProductionRecipe(id, seed, grade);
        const m = createR100ProductionMap(r);
        const { layout, native, metadata } = m;
        const ms = Math.round(performance.now() - t);
        const dir = process.env.TRACE_DIR;
        const frames: number[][] = [];
        const route = measureCrossing(
          layout,
          native!.crystalSpace!,
          r.gradeDefinition,
          dir
            ? (p, yaw, mobs, inside) => {
                // Keep the 205px reference trace compatible with earlier captures.
                // The grade-specific counts are stored in route.openingSight.
                frames.push([
                  Math.round(p.x),
                  Math.round(p.y),
                  +yaw.toFixed(4),
                  ...mobs.flatMap((e, i) => [Math.round(e.x), Math.round(e.y), Number(inside.includes(i))]),
                ]);
              }
            : undefined,
        );
        if (dir) {
          const grid = new TileGrid(layout.tileMap),
            size = grid.tileSize;
          const bands: number[][] = [];
          for (let y = 0; y < grid.rows; y++) {
            for (let x = 0; x < grid.cols; ) {
              if (!grid.isWalkable(x, y)) {
                x++;
                continue;
              }
              const start = x;
              while (x < grid.cols && grid.isWalkable(x, y)) x++;
              bands.push([start, y, x - start]);
            }
          }
          mkdirSync(dir, { recursive: true });
          writeFileSync(
            dir + '/' + id + '-' + grade + '-' + seed + (old ? '-old' : '') + '.json',
            JSON.stringify({
              id,
              seed,
              grade,
              old,
              route,
              frames,
              size,
              bands,
              cols: grid.cols,
              rows: grid.rows,
              exit: layout.extractionPoint.position,
              area: metadata.reachableBodySeats * 64,
              patrols: layout.enemySpawns.length,
            }),
          );
        }
        console.log(
          JSON.stringify({
            id,
            seed,
            grade,
            old,
            actual: layout.seed,
            hash: generatedRiftIdentity(layout, r, m).signature,
            area: metadata.reachableBodySeats * 64,
            patrols: layout.enemySpawns.length,
            ...route,
            attempt: metadata.attempt,
            ms,
          }),
        );
      } catch (error) {
        console.log(JSON.stringify({ id, seed, grade, old, fail: String(error) }));
        process.exitCode = 1;
      }
    }
}
