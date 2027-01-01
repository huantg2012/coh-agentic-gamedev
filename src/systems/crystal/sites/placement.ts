import type { RiftSurface, RiftBlock } from '@/generation/world-study/rift-surface';
import { members, type Member } from './habitat-tools';
import type { Fit, Shape } from './model';
import type { WallPart } from './design';
import type { Place } from './stock';

export type Construction = Pick<
  RiftSurface,
  'cols' | 'rows' | 'unit' | 'heights' | 'decks' | 'structures' | 'districts'
> &
  Partial<Pick<RiftSurface, 'ceiling'>>;
export type Placement = { x: number; y: number; a: number; b: number };
export type Assembly = Placement & { shape: Shape; pieces?: ReadonlySet<WallPart | Member> };

const standard: Record<Place, [number, number, number]> = {
  grove: [96, 57, 18],
  ridge: [112, 64, 22],
  inlet: [112, 50, 16],
};
function bearing(sideways: boolean, reversed?: true) {
  const sign = reversed ? -1 : 1;
  return { a: sideways ? 0 : sign, b: sideways ? sign : 0 };
}

/** The sill defines the front of the elevation. This also disambiguates
 * square footprints and Y-first rooms whose right pier faces negative Y.
 * A roof cutaway still has the wall and sill, so their handedness survives. */
export function roomPose(parts: readonly RiftBlock[], place: Place): Assembly {
  const pose = parts[0]?.habitat;
  if (pose) {
    // A cutaway removes all roof strips, not the shared building origin.
    const pieces = new Set<Member>(members);
    if (!parts.some((p) => p.kind === 'roof')) pieces.delete('roof');
    return {
      x: pose.x,
      y: pose.y,
      ...bearing(!!(pose.turn % 2), pose.turn >= 2 ? true : undefined),
      shape: 'habitat',
      pieces,
    };
  }
  const rear = parts.find((p) => p.kind === 'wall');
  const window = parts.find((p) => p.kind === 'cover');
  const roof = parts.find((p) => p.kind === 'roof');
  const anchor = roof ?? rear ?? window ?? parts[0]!;
  const long = (b: RiftBlock) => Math.max(b.sizeX, b.sizeY);
  const [span, H, S] = standard[place];
  const length = rear ? long(rear) : window ? long(window) + 48 : span;
  const depth = roof
    ? Math.min(roof.sizeX, roof.sizeY)
    : rear && window
      ? Math.abs(rear.x - window.x) + Math.abs(rear.y - window.y) + 16
      : 96;
  const height = rear?.height ?? roof?.bottom ?? parts.find((p) => p.kind === 'post')?.height ?? H;
  const sill = window?.height ?? S;
  const shape: Fit = {
    length,
    roofLength: roof ? long(roof) : Math.max(length, depth) + 16,
    depth,
    height,
    sill,
  };
  let { a, b } = bearing(!!anchor.sideways || anchor.sizeY > anchor.sizeX, anchor.reversed);
  let { x, y } = anchor;
  if (window && rear) {
    a = Math.sign(window.y - rear.y);
    b = -Math.sign(window.x - rear.x);
    x = (window.x + rear.x) * 0.5;
    y = (window.y + rear.y) * 0.5;
  } else if (!roof) {
    const v = (depth / 2 - 8) * (rear ? -1 : 1);
    const u = anchor.kind === 'post' ? length / 2 - 12 : 0;
    x += v * b - u * a;
    y -= v * a + u * b;
  }
  const pieces = new Set<WallPart>();
  for (const p of parts) {
    if (p.kind === 'supply') continue;
    pieces.add(p.kind === 'post' ? ((p.x - x) * a + (p.y - y) * b < 0 ? 'left' : 'right') : p.kind);
  }
  return { x, y, a, b, shape, pieces };
}

export function assemblies(s: Construction) {
  const out: Assembly[] = [];
  const rooms = new Map<string, RiftBlock[]>();
  for (const p of s.structures) {
    if (p.kind === 'supply') {
      out.push({ x: p.x, y: p.y, ...bearing(p.sizeY > p.sizeX, p.reversed), shape: 'supply' });
      continue;
    }
    if (p.kind === 'cover' && p.place === 'trial') {
      out.push({ x: p.x, y: p.y, a: 1, b: 0, shape: 'looseCover' });
      continue;
    }
    let room = rooms.get(p.place);
    if (!room) {
      room = [];
      rooms.set(p.place, room);
    }
    room.push(p);
  }
  for (const parts of rooms.values()) out.push(roomPose(parts, s.districts.archetype));
  for (const d of s.decks)
    out.push({ x: d.x, y: d.y, ...bearing(d.axis === 'y', d.reversed), shape: 'crossing' });
  return out;
}
