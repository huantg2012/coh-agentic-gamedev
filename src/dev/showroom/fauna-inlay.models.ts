import * as T from 'three';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { glowTexture, remnant } from '@/systems/crystal/actors';
import { Colonies } from '@/systems/crystal/colonies';
import { createVolumePresenceFrame, updateVolumePresenceFrame } from '@/systems/volume-presence';
import type { RiftPresentationView as Frame } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext as Context } from '@/scenes/rift-scene';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import type { Registry } from './catalog';

const position = { x: 0, y: 0 };
const kinds = { human: '人形', animal: '动物', paint: '占漆', volume: '占空' };
const levels: Record<MasterGrade, string> = { low: '低污染', medium: '中污染', severe: '重污染' };
const grades = Object.keys(levels) as MasterGrade[];

function animate(actor: ReturnType<typeof remnant>) {
  const idle = {
    position,
    velocity: position,
    attack: { phase: 'idle', progress: 0 },
    activity: { phase: 'active' },
    facing: Math.PI / 2,
  } as Frame['enemies'][number];
  return (t: number) => {
    const u = t % 6;
    const attack =
      u < 3.4 || u > 5.1
        ? idle.attack
        : u < 4.2
          ? { phase: 'windup' as const, progress: (u - 3.4) / 0.8 }
          : u < 4.42
            ? { phase: 'strike' as const, progress: (u - 4.2) / 0.22 }
            : { phase: 'recover' as const, progress: (u - 4.42) / 0.68 };
    actor.pose(
      {
        ...idle,
        velocity: {
          x: 0,
          y: 35 * T.MathUtils.smoothstep(u, 1, 1.4) * (1 - T.MathUtils.smoothstep(u, 2.9, 3.4)),
        },
        attack,
      },
      t,
      false,
      1,
      T.MathUtils.clamp(u - 1, 0, 2.4),
    );
  };
}

export default function faunaInlay({ add, assets }: Registry) {
  const texture = glowTexture();
  for (const row of CRYSTAL_FAUNA) {
    const { id, kind } = row;
    for (const grade of grades) {
      // The middle grade keeps existing inspection URLs and bookmarks valid.
      const entry = {
        id: grade === 'medium' ? id : 'fauna/' + id + '/' + grade,
        name: row.name + ' · ' + levels[grade],
        context: '晶化林床 · ' + kinds[kind],
        group: '怪物' as const,
      };
      if (kind === 'human' || kind === 'animal') {
        const actor = remnant(assets, id, texture, parseInt(row.crystal, 16), grade);
        const tick = animate(actor);
        const pivots: T.Object3D[] = [];
        actor.root.traverse((o) => {
          if (
            o instanceof T.Bone ||
            (kind === 'animal' &&
              (o === actor.root || (o.name.startsWith(id) && o.position.lengthSq() > 1e-8)))
          )
            pivots.push(o);
        });
        tick(0);
        add({
          ...entry,
          roots: [actor.root],
          pivots,
          previewSeconds: 6,
          source: kind === 'human' ? 'src/systems/crystal/humanoid.ts' : 'src/systems/crystal/actors.ts',
          yaw: id === 'Hound' ? 1.26 : id === 'Loom' ? 0.56 : id === 'Choir' ? -0.18 : 0.24,
          pitch: id === 'Loom' ? 0.32 : 0.14,
          tick,
        });
        continue;
      }
      const scene = new T.Scene();
      const volume = createVolumePresenceFrame();
      // Use the live density simulation, including the open centre of a broken wave.
      const hosts = {
        getSubjects: () => [{ id, position }],
        getToolVisualControl: () => null,
        getVolumePresenceFrame: () => (kind === 'volume' ? volume : null),
        getColonyTiles: () => [position],
      };
      const contextStub = {
        crystal: { hosts, range: () => 500 },
        visibilityAt: () => 1,
      } as unknown as Context;
      const colony = new Colonies(scene, contextStub, { [id]: row }, grade);
      const frame = { player: { position: { x: 0, y: 140 } } } as Frame;
      const tick = (t: number) => {
        if (kind === 'volume')
          updateVolumePresenceFrame(volume, {
            substrate: row.substrate,
            coverage: 'wide',
            elapsedMs: t * 1000,
            rect: { x: -55, y: -42, w: 110, h: 84 },
            active: true,
            crystal: true,
          });
        colony.update(frame, t);
      };
      tick(0);
      add({
        ...entry,
        source: 'src/systems/crystal/colonies.ts',
        roots: [...scene.children],
        yaw: kind === 'paint' ? -0.41 : id === 'Brume' ? -0.39 : 0.09,
        pitch: kind === 'paint' ? 0.45 : 0.16,
        tick,
      });
    }
  }
}
