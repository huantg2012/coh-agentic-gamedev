import type { Room, SiteDesign, WallPart } from './design';
import { Sculpt } from './sculpt';
import { illuminate } from './relief';

export type Section = WallPart | 'frame' | 'deck' | 'supply' | 'load';
export type Fit = Omit<Room, 'part'>;
export interface Cast {
  section: Section;
  pos: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
  tint: Uint32Array;
  stock: Uint8Array;
  edge: Uint8Array;
  light: Float32Array;
  open: Uint8Array;
}

function finish(keys: Section[], groups: Sculpt[], diameter: number) {
  const exposure = illuminate(groups, diameter);
  return groups.map(
    (s, i): Cast => ({
      section: keys[i]!,
      pos: new Float32Array(s.pos),
      normal: new Float32Array(s.normal),
      uv: new Float32Array(s.uv),
      index: new Uint32Array(s.indices),
      tint: new Uint32Array(s.tint),
      stock: new Uint8Array(s.stock),
      edge: new Uint8Array(s.edge.map((k) => k * 255)),
      ...exposure[i]!,
    }),
  );
}

const library = new WeakMap<SiteDesign, Map<string, Cast[]>>();
export function carve(design: SiteDesign, style: 'supply' | 'crossing' | Fit): Cast[] {
  let copies = library.get(design);
  if (!copies) {
    copies = new Map();
    library.set(design, copies);
  }
  const key =
    typeof style === 'string'
      ? style
      : [style.length, style.depth, style.roofLength, style.height, style.sill].join('/');
  const saved = copies.get(key);
  if (saved) return saved;
  let parts: Cast[];
  if (typeof style === 'object') {
    const spans: WallPart[] = ['wall', 'cover', 'left', 'right', 'roof'];
    const groups = spans.map((part) => {
      const s = new Sculpt();
      design.room(s, { ...style, part });
      return s;
    });
    parts = finish(spans, groups, 322);
  } else {
    const base = new Sculpt(),
      top = new Sculpt();
    if (style === 'crossing') {
      design.bridge(base, top);
      parts = finish(['frame', 'deck'], [base, top], 332);
    } else {
      design.supply(base, top);
      parts = finish(['supply', 'load'], [base, top], 68);
    }
  }
  // Bound the cache when an editor is comparing many different room sizes.
  if (copies.size >= 6) copies.delete(copies.keys().next().value!);
  copies.set(key, parts);
  return parts;
}
