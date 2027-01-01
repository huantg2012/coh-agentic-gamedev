import type { RiftPresentationView } from '../spatial-study/stage/bridge';
import type { EnemySpawnData } from '@/types/map-types';
import { discernible } from '@/systems/crystal/field-focus';
import { shortestArc } from '@/utils/math';

/** The event holds a copy of the actor's location in the same frame as
 * the player sample. Presentation frames and their positions are pooled. */
export type Contact = {
  kind: 'read' | 'pursuit' | 'near';
  group: number;
  seat: number;
  x: number;
  y: number;
  layer: 0 | 1;
};
export const approachRange = 82;
export function validContact(c: Contact) {
  return (
    !!c &&
    (c.kind === 'read' || c.kind === 'pursuit' || c.kind === 'near') &&
    [c.x, c.y].every(Number.isFinite) &&
    (c.layer === 0 || c.layer === 1) &&
    [c.group, c.seat].every((n) => Number.isSafeInteger(n) && n >= 0)
  );
}

type Subject = Pick<
  RiftPresentationView['enemies'][number],
  'id' | 'hp' | 'state' | 'targetingLure' | 'position' | 'visibility'
>;
type Frame = Pick<RiftPresentationView, 'elapsedMs' | 'ended'> & {
  player: Pick<RiftPresentationView['player'], 'position' | 'facing'>;
  enemies: readonly Subject[];
};

/** Record what was visible even when another group is chasing the
 * visitor. A late sighting is useful feedback and is NOT a scored choice. */
export function visitedContacts(posts: readonly Pick<EnemySpawnData, 'id' | 'watch'>[]) {
  const byId = new Map<string, { group: number; seat: number }>();
  const count = new Map<number, number>();
  for (const p of posts) {
    const group = p.watch?.group;
    if (group === undefined) continue;
    const seat = count.get(group) ?? 0;
    byId.set(p.id, { group, seat });
    count.set(group, seat + 1);
  }
  const previous = new Map<number, { start: number; last: number }>();
  const looked = new Set<number>(),
    chased = new Set<number>(),
    approached = new Set<string>();
  let recorded = -Infinity;
  return ({ elapsedMs: ms, ended, player, enemies }: Frame): Contact[] | undefined => {
    if (ended || ms <= recorded || !Number.isFinite(ms)) return;
    recorded = ms;
    let events: Contact[] | undefined;
    for (const e of enemies) {
      const member = byId.get(e.id);
      if (!member || e.hp <= 0) continue;
      const { group, seat } = member;
      const { x, y, layer } = e.position;
      const emit = (kind: Contact['kind']) => {
        (events ??= []).push({ kind, group, seat, x, y, layer: layer === 1 ? 1 : 0 });
      };
      if (!chased.has(group) && e.state === 'chase' && !e.targetingLure) {
        chased.add(group);
        emit('pursuit');
      }
      const dx = x - player.position.x,
        dy = y - player.position.y;
      const d = Math.hypot(dx, dy);
      if (d <= approachRange && !approached.has(e.id)) {
        approached.add(e.id);
        emit('near');
      }
      if (
        looked.has(group) ||
        d > 205 ||
        !discernible(e.visibility) ||
        Math.abs(shortestArc(Math.atan2(dy, dx) - player.facing)) > 0.77
      )
        continue;
      const run = previous.get(group);
      if (!run || ms - run.last > 125) {
        previous.set(group, { start: ms, last: ms });
        continue;
      }
      run.last = ms;
      if (d <= 165 && ms - run.start >= 400) {
        looked.add(group);
        emit('read');
      }
    }
    return events;
  };
}
