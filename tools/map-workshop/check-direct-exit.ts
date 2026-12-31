import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '@/config/constants';
import type { Field } from '@/dev/map-workshop/model';
import { rehearse, type Journey } from '@/dev/map-workshop/rehearsal';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { resolveDeckMotion } from '@/systems/native-surface-motion';
import { routeCamera } from '@/dev/map-workshop/route-camera';
import { routeGuide } from '@/dev/map-workshop/route-guide';
import type { Inspection } from '@/dev/map-workshop/terrain';
import { measureCrossing } from '../field-pressure/traverse';
import type { WorldProductionMap } from '@/generation/world-study/production-map';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';

export function checkDirectExit(
  f: Field,
  c: Inspection,
  map: WorldProductionMap,
  recipe: WorldProductionRecipeV3,
  col?: (k: string) => string,
) {
  const session = rehearse(f, c, 'exit', 'bridge');
  const name = [f.world, f.grade, f.seed].join('/');
  assert(session?.direct, name + ' ground route');
  const { result, frames, reference, identified } = session.direct;
  const path = session.baseline;
  checkDirectMotion(f, c, map, path);
  assert.equal(session, rehearse(f, c, 'exit', ''));
  assert.equal(session.options.length, 1);
  assert.equal(frames.length, path.samples.length);
  assert.equal(path.duration, result.walkMs + 2000);
  assert.equal(reference.length * 100, result.gapMs);
  assert.equal(identified.length * 100, result.openingSight.gapMs);
  if (col) {
    const opening = result.openingSight;
    assert.equal(String(opening.firstMs ?? ''), col('fog_first_ms'), name);
    assert.equal(opening.initialCount, +col('fog_initial_count'), name);
    assert.equal(opening.seen, +col('fog_seen'), name);
    assert.equal(opening.gapMs, +col('fog_gap_ms'), name);
  }
  const { layout, native } = map;
  let tick = 0;
  const old = measureCrossing(
    layout,
    native!.crystalSpace!,
    recipe.gradeDefinition,
    (p, yaw, _actors, inside) => {
      const r = frames[tick++]!;
      assert.deepEqual([r.x, r.y, r.yaw], [p.x, p.y, yaw], name);
      assert.deepEqual(r.reference, inside, name);
    },
  );
  assert.equal(tick, frames.length - 1);
  assert.equal(old.walkMs, result.walkMs);
  assert.equal(old.seen, result.seen);
  assert.equal(old.gapMs, result.gapMs);
  assert.equal(old.openingSight.gapMs, result.openingSight.gapMs);
  for (const [i, r] of path.samples.entries()) {
    assert.equal(r.elapsed, i * 100);
    assert.equal(r.layer, 0);
    assert(!r.stop);
    assert.equal(r.xyAngle, frames[i]!.xyAngle);
    assert.equal(r.waiting, i < 20);
    if (i < 20) {
      assert.equal(r.walked, 0);
      assert.equal(r.heard, 0);
      assert.equal(r.masked, 0);
    }
    const camera = routeCamera({ book: session, path, index: i }, c.surface!, false);
    assert.equal(camera.spot.dx, Math.cos(frames[i]!.yaw));
    assert.equal(camera.spot.dy, Math.sin(frames[i]!.yaw));
    if (i > 0) assert(r.walked - path.samples[i - 1]!.walked <= GAME_CONSTANTS.PLAYER.SPEED / 10 + 1e-7);
  }
  for (const which of ['reference', 'identified'] as const) {
    const { first, length } = session.direct[which];
    if (!length) continue;
    assert(!first || frames[first - 1]![which].length);
    assert(frames.slice(first, first + length).every((r) => r[which].length === 0));
    assert(first + length === tick || frames[first + length]![which].length);
  }
  const guide = routeGuide('exit', 'ground', path);
  assert.equal(guide.destination, 'exit');
  assert(!guide.marks.some((m) => m.stop));
  const last = guide.marks.at(-1)!;
  assert.deepEqual([last.x, last.y], [layout.extractionPoint.position.x, layout.extractionPoint.position.y]);
  return result;
}

// 仅用于未编辑的正式底图。检查工坊重组的设施，再用正式出征的实体和地表
// 逐步走完导引线。此处只验证几何可通行，不模拟输入、边缘阻力或敌人。
function checkDirectMotion(f: Field, c: Inspection, map: WorldProductionMap, path: Journey) {
  const { native, layout } = map;
  const name = [f.world, f.grade, f.seed].join('/');
  assert(native?.surface && c.surface, name);
  const ground = native.surface;
  for (const key of ['blocked', 'ramps'] as const) {
    const draft = c.surface[key];
    const mismatch = ground[key].findIndex((v, i) => v !== draft[i]);
    assert.equal(mismatch, -1, name + ' ' + key + ' cell ' + mismatch);
  }
  const body = nativeBodyCollision(native, layout);
  const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
  const motion = { x: 0, y: 0, velocityX: 0, velocityY: 0, collided: false };
  const p = { ...layout.spawnPoint };
  const first = path.samples[0]!;
  assert.equal(first.x, p.x, name);
  assert.equal(first.y, p.y, name);
  assert(body.supports(p, half, half) && validSurfaceLayer(ground, p, 0), name + ' spawn');
  // RiftScene.onNativeBodyStep 每秒执行 60 次，预演的每 100 ms 对应 6 步。
  for (let i = 1; i < path.samples.length; i++) {
    const a = path.samples[i - 1]!,
      b = path.samples[i]!;
    assert.equal(b.elapsed - a.elapsed, 100, name);
    const velocity = { x: (b.x - a.x) * 10, y: (b.y - a.y) * 10 };
    for (let k = 1; k <= 6; k++) {
      const x = a.x + ((b.x - a.x) * k) / 6;
      const y = a.y + ((b.y - a.y) * k) / 6;
      body.resolveMotion(p, half, half, x - p.x, y - p.y, velocity, motion);
      const layer = resolveDeckMotion(ground, p, motion, 0, body, half, half);
      if (
        layer !== 0 ||
        motion.collided ||
        !validSurfaceLayer(ground, motion, 0) ||
        Math.hypot(motion.x - x, motion.y - y) > 1e-7
      ) {
        assert.fail(JSON.stringify({ name, tick: i, step: k, from: p, to: { x, y }, layer, motion }));
      }
      p.x = motion.x;
      p.y = motion.y;
    }
  }
  assert(body.supports(p, half, half), name + ' exit');
  const end = layout.extractionPoint.position;
  assert(Math.hypot(p.x - end.x, p.y - end.y) < 1e-7, name + ' exit');
}
