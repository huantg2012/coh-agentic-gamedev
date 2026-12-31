// One private bank per active field. Rebuild if book.frames changes, not on each tick.
import * as T from 'three';
import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import type { Field } from '@/dev/map-workshop/model';
import type { Playback } from '@/dev/map-workshop/rehearsal-view';
import { referenceLight } from '@/dev/map-workshop/survey';
import { patrolStepMs } from '@/generation/world-study/r100-patrol-windows';
import { floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { glowTexture, remnant } from '@/systems/crystal/actors';
import { CastMember } from '@/systems/crystal/cast-motion';
import { geometryLevels } from '@/systems/crystal/creature-lod';
import { canopyReflection } from '@/systems/crystal/hand-lamp';
import { studioPace } from '@/systems/crystal/locomotion';
import { loadPatrolModels } from '@/systems/crystal/models';
import { createLightEaterSample, sampleLightEater } from '@/systems/vision-light-eater';

export type PatrolCast = Awaited<ReturnType<typeof createPatrolCast>>;
export async function createPatrolCast(f: Field, { book }: Playback, signal: AbortSignal) {
  const { frames, guards } = book;
  const variations = new Map<string, number>();
  const members = guards.map(({ id }) => {
    const pin = f.pins.find((p) => p.id === id && p.kind === 'patrol');
    const species = f.record.species.find((s) => s.name === pin?.name);
    if (!species || (species.kind !== 'human' && species.kind !== 'animal'))
      throw new Error('无法匹配巡逻模型 ' + id);
    const index = variations.get(species.id) ?? 0;
    variations.set(species.id, index + 1);
    return {
      id,
      species,
      offset: new CastMember(species.id, index).offset,
      walked: [0],
      actor: undefined as ReturnType<typeof remnant> | undefined,
    };
  });
  const bank = members.length ? await loadPatrolModels(f.world, signal) : new Map();
  signal.throwIfAborted();
  const root = new T.Group();
  const glow = glowTexture(),
    reflection = canopyReflection(),
    sample = createLightEaterSample();

  function seek({ path, index, book }: Playback, surface: RiftSurface) {
    if (book.frames !== frames) throw new Error('巡逻轨迹已变化，请重新打开沿线视角。');
    const row = path.samples[index]!,
      time = row.elapsed / 1000;
    const frame = row.xyAngle;
    const before = path.samples[Math.max(0, index - 1)]!;
    const previous = before.xyAngle;
    const interval = index ? Math.max(1e-5, row.elapsed - before.elapsed) : patrolStepMs;
    const light = referenceLight(row, f.sightScale);
    light.elapsedMs = row.elapsed;
    for (const [j, member] of members.entries()) {
      if (!(row.flags[j]! & 1)) {
        if (member.actor) member.actor.root.visible = false;
        continue;
      }
      const { id, species, offset, walked } = member;
      if (!member.actor) {
        member.actor = remnant(bank, species.id, glow, parseInt(species.crystal, 16), f.grade, reflection);
        // Unalerted actors cannot attack. Avoid changing the shader light count on every reveal.
        member.actor.root.traverse((o) => {
          if (o instanceof T.PointLight) o.visible = false;
        });
        root.add(member.actor.root);
      }
      const actor = member.actor,
        i = j * 3,
        x = frame[i]!,
        y = frame[i + 1]!;
      actor.root.name = id;
      const visibility = sampleLightEater(sample, x, y, light).transmission;
      const coverage = actor.reveal(visibility, time, true);
      if (!coverage) continue;
      // Distance is per guard, including intervals when it was behind a wall.
      while (walked.length <= index) {
        const k = walked.length,
          a = frames[k - 1]!.xyAngle,
          b = frames[k]!.xyAngle;
        walked.push(walked[k - 1]! + Math.hypot(b[i]! - a[i]!, b[i + 1]! - a[i + 1]!));
      }
      const velocity = {
        x: ((x - previous[i]!) * 1000) / interval,
        y: ((y - previous[i + 1]!) * 1000) / interval,
      };
      // Only whole patrol ticks go in the shared odometer. The same index
      // can be a partial last step from the perspective of a shorter route.
      const distance =
        frame === frames[index]!.xyAngle
          ? walked[index]!
          : walked[index - 1]! + Math.hypot(x - previous[i]!, y - previous[i + 1]!);
      const enemy: RiftPresentationEnemy = {
        id,
        position: { x, y },
        velocity,
        facing: frame[i + 2]!,
        visibility,
        substrate: species.substrate,
        coverage: 'single',
        state: 'patrol',
        hp: 1,
        attack: { phase: 'idle', progress: 0 },
        activity: { phase: 'active', progress: 1 },
      };
      actor.pose(enemy, time + offset, false, coverage, distance / studioPace);
      actor.root.position.y += floorHeight(surface, x, y, 0);
    }
  }

  function dispose() {
    root.removeFromParent();
    const geometry = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    const textures = new Set<T.Texture>([glow, reflection]),
      skeletons = new Set<T.Skeleton>();
    root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      if (o instanceof T.InstancedMesh) o.dispose();
      if (o instanceof T.Mesh) for (const g of geometryLevels(o.geometry) ?? [o.geometry]) geometry.add(g);
      if (o instanceof T.Mesh || o instanceof T.Sprite) for (const m of [o.material].flat()) materials.add(m);
    });
    for (const m of materials) {
      for (const item of Object.values(m)) if (item instanceof T.Texture) textures.add(item);
      m.dispose();
    }
    for (const set of [geometry, textures, skeletons]) for (const res of set) res.dispose();
    root.clear();
    members.length = 0;
  }

  return { root, frames, seek, dispose };
}
