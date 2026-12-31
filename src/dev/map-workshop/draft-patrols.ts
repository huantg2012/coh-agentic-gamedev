import type { Vector2 } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import type { Species } from '@/generation/world-study/crystal-fauna';
import { isEnemy, type Field, type Pin } from './model';
import { beforePatrol } from './patrol-changes';

/** Build identical patrol seats, facing, species and watch groups for
 * time estimates and for the actual playable trial. */
export function draftPatrols(
  field: Field,
  assign: (pin: Pin, id: string) => Species = (pin) => field.record.species.find((s) => s.name === pin.name)!,
) {
  const tile = (point: Vector2) => ({
    col: Math.floor(point.x / field.unit),
    row: Math.floor(point.y / field.unit),
  });
  const original = field.record.patrols;
  let nextGroup = Math.max(-1, ...original.map((e) => e.watch?.group ?? -1)) + 1;
  const enemies = field.pins.filter((pin) => isEnemy(pin.kind));
  return enemies
    .filter((pin) => pin.kind === 'patrol')
    .map((pin): EnemySpawnData => {
      const existing = beforePatrol(field, pin) ?? original.find((e) => e.id === pin.id);
      const base = existing ?? original.find((e) => e.type === 'infiltrator');
      if (!base?.form) throw new Error('该底图缺少巡逻规则。');
      const species = assign(pin, pin.id);
      const spawn = tile(pin),
        end = tile(pin.end!);
      const b = base.patrol.waypoints[1]!;
      const changed =
        !existing ||
        spawn.col !== base.spawn.col ||
        spawn.row !== base.spawn.row ||
        b.col !== end.col ||
        b.row !== end.row;
      return {
        ...base,
        id: pin.id,
        spawn,
        form: { ...base.form, substrate: species.substrate },
        watch: existing ? existing.watch : { group: nextGroup++, duty: 'outpost', formation: 'single' },
        facing: changed
          ? (360 + (Math.atan2(end.row - spawn.row, end.col - spawn.col) * 180) / Math.PI) % 360
          : base.facing,
        patrol: changed ? { ...base.patrol, waypoints: [spawn, end] } : base.patrol,
      };
    });
}
