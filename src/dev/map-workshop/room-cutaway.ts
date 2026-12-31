import * as T from 'three';
import { groundHeight, surfaceBlockCells, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherShelter } from '@/generation/world-study/rift-weather';

/** Only the renderer sees the open roof. Its projected shelter is a set of
 * whole weather cells. Draping the patch over the same half-cell triangles
 * as the terrain keeps steep thresholds and the ends of the doorways legible. */
export function roomCutaway(s: RiftSurface, id: string) {
  const roof = s.structures.find((b) => b.kind === 'roof' && 'room-' + b.place === id);
  if (!roof) return;
  const cells = new Set<number>();
  const { cols, unit } = s;
  surfaceBlockCells(s, roof, (i) => {
    const x = ((i % cols) + 0.5) * unit,
      y = (Math.floor(i / cols) + 0.5) * unit;
    if (Number.isFinite(s.cover[i]) && weatherShelter(s, x, y, 0) === 'roof') cells.add(i);
  });
  const step = unit * 0.5;
  const point = (x: number, y: number) => new T.Vector3(x, groundHeight(s, x, y) + 0.24, y);
  const floor: T.Vector3[] = [],
    border: T.Vector3[] = [];
  for (const i of cells) {
    const col = i % cols,
      row = Math.floor(i / cols);
    for (const dx of [0, step])
      for (const dy of [0, step]) {
        const x = col * unit + dx,
          y = row * unit + dy;
        const a = point(x, y),
          b = point(x + step, y);
        const c = point(x + step, y + step),
          d = point(x, y + step);
        floor.push(a, d, b, b, d, c);
        if (!dx && (!col || !cells.has(i - 1))) border.push(a, d);
        if (dx && (col === cols - 1 || !cells.has(i + 1))) border.push(b, c);
        if (!dy && !cells.has(i - cols)) border.push(a, b);
        if (dy && !cells.has(i + cols)) border.push(d, c);
      }
  }
  const patch = new T.Mesh(
    new T.BufferGeometry().setFromPoints(floor),
    new T.MeshBasicMaterial({ color: 0x52ead1, transparent: true, opacity: 0.26, depthWrite: false }),
  );
  const edge = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(border),
    new T.LineBasicMaterial({ color: 0xbaffec }),
  );
  return { model: { ...s, structures: s.structures.filter((b) => b !== roof) }, patch, edge };
}
