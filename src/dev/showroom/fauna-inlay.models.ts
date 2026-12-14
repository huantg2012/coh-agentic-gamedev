import * as T from 'three';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { glowTexture, remnant } from '@/systems/crystal/actors';
import { Colonies } from '@/systems/crystal/colonies';
import { createVolumePresenceFrame, updateVolumePresenceFrame } from '@/systems/volume-presence';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { collapse } from '@/systems/crystal/cast-motion';
import type { RiftDevRuntimeContext as Context } from '@/scenes/rift-scene';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import { creatureTakes } from './cast-takes';
import type { Registry } from './catalog';

const position = { x: 0, y: 0 };
const kinds = { human: '人形', animal: '动物', paint: '占漆', volume: '占空' };
const levels: Record<MasterGrade, string> = { low: '低污染', medium: '中污染', severe: '重污染' };
const grades = Object.keys(levels) as MasterGrade[];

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
        const playback = creatureTakes(actor, id, row.substrate);
        const pivots: T.Object3D[] = [];
        actor.root.traverse((o) => {
          if (
            o instanceof T.Bone ||
            (kind === 'animal' &&
              (o === actor.root || (o.name.startsWith(id) && o.position.lengthSq() > 1e-8)))
          )
            pivots.push(o);
        });
        playback.tick(0);
        add({
          ...entry,
          pivots,
          ...playback,
          source: kind === 'human' ? 'src/systems/crystal/humanoid.ts' : 'src/systems/crystal/actors.ts',
          yaw: id === 'Hound' ? 1.26 : id === 'Loom' ? 0.56 : id === 'Choir' ? -0.18 : 0.24,
          pitch: id === 'Loom' ? 0.32 : 0.14,
        });
        continue;
      }
      const scene = new T.Scene();
      const volume = createVolumePresenceFrame();
      let alive = true;
      // Use the live density simulation, including the open centre of a broken wave.
      const hosts = {
        getSubjects: () => (alive ? [{ id, position }] : []),
        getToolVisualControl: () => null,
        getVolumePresenceFrame: () => (kind === 'volume' ? volume : null),
        getColonyTiles: () => [position],
      };
      const contextStub = {
        crystal: { hosts, range: () => 500 },
        visibilityAt: () => 1,
      } as unknown as Context;
      const colony = new Colonies(scene, contextStub, { [id]: row }, grade);
      const frame = createPresentationFrame();
      frame.player.position.y = 140;
      const tick = (t: number) => {
        frame.elapsedMs = 0;
        frame.events.length = 0;
        alive = true;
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
      const response = (fatal: boolean) => ({
        name: fatal ? '死亡 · 消散' : '受击 · 回弹',
        seconds: 0.3 + (fatal ? collapse(id) : 0.72),
        sample(t: number) {
          // Always reconstruct the last visible live mask. Scrubbing a
          // death backwards must not reuse already fragmented tissue.
          tick(fatal ? Math.min(t, 0.3) : t);
          if (t < 0.3) return;
          alive = !fatal;
          frame.elapsedMs = t * 1000;
          frame.events.push({
            kind: fatal ? 'enemy-death' : 'enemy-hit',
            id,
            source: 'preview',
            amount: 1,
            position,
            direction: { x: 1, y: 0 },
            elapsedMs: 300,
            sequence: 1,
          });
          colony.update(frame, t);
        },
      });
      tick(0);
      add({
        ...entry,
        source: 'src/systems/crystal/colonies.ts',
        roots: [...scene.children],
        yaw: kind === 'paint' ? -0.41 : id === 'Brume' ? -0.39 : 0.09,
        pitch: kind === 'paint' ? 0.45 : 0.16,
        tick,
        previewSeconds: 5,
        takes: [response(false), response(true)],
      });
    }
  }
}
