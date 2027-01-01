import { surfaceBlockCells, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherShelter } from '@/generation/world-study/rift-weather';
import type { Pin } from './model';

/** The section and inventory use exactly the cells covered by this roof in
 * the edited terrain. A sheltered centre can still be close to a doorway. */
export function roomShelter(s: RiftSurface, id: string) {
  const roofs = s.structures.filter((b) => b.kind === 'roof' && 'room-' + b.place === id);
  const roof = roofs[0];
  if (!roof) return;
  const cells = new Set<number>();
  const { cols, unit } = s;
  for (const slab of roofs)
    surfaceBlockCells(s, slab, (i) => {
      const x = ((i % cols) + 0.5) * unit,
        y = (Math.floor(i / cols) + 0.5) * unit;
      if (
        (!roof.habitat || !s.blocked[i]) &&
        Number.isFinite(s.cover[i]) &&
        weatherShelter(s, x, y, 0) === 'roof'
      )
        cells.add(i);
    });
  return { roof, cells };
}

export function roomContents(s: RiftSurface | undefined, id: string, pins: readonly Pin[]) {
  const room = s && roomShelter(s, id);
  if (!room || !s) return '';
  const { roof, cells } = room;
  const inside: string[] = [],
    edge: string[] = [];
  for (const p of pins) {
    if (p.kind !== 'fuel' && p.kind !== 'loot') continue;
    const x = Math.floor(p.x / s.unit),
      y = Math.floor(p.y / s.unit);
    if (x < 0 || x >= s.cols || !cells.has(y * s.cols + x)) continue;
    const deep = roof.habitat
      ? [-10, 0, 10].every((dx) =>
          [-10, 0, 10].every((dy) =>
            cells.has(Math.floor((p.y + dy) / s.unit) * s.cols + Math.floor((p.x + dx) / s.unit)),
          ),
        )
      : Math.abs(p.x - roof.x) + 10 <= roof.sizeX / 2 && Math.abs(p.y - roof.y) + 10 <= roof.sizeY / 2;
    (deep ? inside : edge).push(p.name);
  }
  const rows = [];
  if (inside.length) rows.push('屋内有' + inside.join('、'));
  if (edge.length) rows.push('檐口有' + edge.join('、'));
  return rows.length ? rows.join('，') : '屋内无物资';
}
