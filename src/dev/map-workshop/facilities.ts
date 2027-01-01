import { TileType, type Vector2 } from '@/types/game-types';
import type { TileMapData } from '@/types/map-types';
import {
  rebaseTrialSurface,
  type RiftBlock,
  type RiftDeck,
  type RiftSurface,
} from '@/generation/world-study/rift-surface';
import { habitatBlocks, habitatPlan, type HabitatPose } from '@/generation/world-study/rift-habitats';
import type { Field } from './model';

/** Keep the generator's integer dimensions. Draft files specify a transform
 * on the original parts, never executable geometry or arbitrary collision data. */
export interface FacilityEdit extends Vector2 {
  id: string;
  turns: number;
  hidden: boolean;
}
export interface Facility extends FacilityEdit {
  name: string;
  type: 'building' | 'deck' | 'supply';
  /** Direction of the model's positive length axis in the top view, clockwise from +X. */
  heading: number;
  spanX: number;
  spanY: number;
  blocks: RiftBlock[];
  deck?: RiftDeck;
  habitat?: HabitatPose;
}

export function facilities(f: Field): Facility[] {
  if (!f.surface) return [];
  const list: Facility[] = [];
  function add(
    id: string,
    name: string,
    type: Facility['type'],
    anchor: Vector2,
    sizeX: number,
    sizeY: number,
    parts: readonly RiftBlock[],
    bridge?: RiftDeck,
    origin?: HabitatPose,
  ) {
    const change = f.edits.find((p) => p.id === id) ?? {
      id,
      x: anchor.x,
      y: anchor.y,
      turns: 0,
      hidden: false,
    };
    const { x, y, turns } = change,
      turn = turns % 2;
    if (origin) {
      const habitat = { site: origin.site, x, y, turn: (turns + origin.turn) % 4 };
      const swap = habitat.turn % 2;
      list.push({
        ...change,
        type,
        name,
        habitat,
        heading: habitat.turn,
        spanX: swap ? sizeY : sizeX,
        spanY: swap ? sizeX : sizeY,
        blocks: habitatBlocks(habitat, parts[0]!.place),
      });
      return;
    }
    // The frame for an unedited long Y axis is a clockwise quarter turn.
    // Crossing 180 degrees reverses both local axes, including on a Y-first part.
    const facing = (alongY: boolean) =>
      (turns + Number(alongY)) % 4 >= 2 ? { reversed: true as const } : {};
    const blocks = parts.map((part) => {
      let dx = part.x - anchor.x,
        dy = part.y - anchor.y;
      for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
      return {
        ...part,
        ...facing(part.sizeY > part.sizeX),
        ...(turn && part.sizeX === part.sizeY ? { sideways: true as const } : {}),
        ...((part.kind === 'wall' || part.kind === 'post') && (x + dx !== part.x || y + dy !== part.y)
          ? { patternOrigin: { x: part.x, y: part.y } }
          : {}),
        x: x + dx,
        y: y + dy,
        sizeX: turn ? part.sizeY : part.sizeX,
        sizeY: turn ? part.sizeX : part.sizeY,
      };
    });
    const axis = bridge?.axis === 'x' ? 'y' : 'x';
    list.push({
      ...change,
      type,
      name,
      blocks,
      heading: (turns + Number(sizeY > sizeX)) % 4,
      spanX: turn ? sizeY : sizeX,
      spanY: turn ? sizeX : sizeY,
      deck: bridge && { ...bridge, ...facing(bridge.axis === 'y'), x, y, axis: turn ? axis : bridge.axis },
    });
  }
  for (const d of f.surface.decks)
    add(
      'bridge',
      d.name,
      'deck',
      d,
      2 * (d.axis === 'x' ? d.halfLength : d.halfWidth),
      2 * (d.axis === 'x' ? d.halfWidth : d.halfLength),
      [],
      d,
    );
  const seen = new Set<string>();
  for (const p of f.surface.structures) {
    if (p.habitat) {
      if (seen.has(p.place)) continue;
      seen.add(p.place);
      const plan = habitatPlan(p.habitat.site);
      add(
        'room-' + p.place,
        f.reliefPolicy?.building ?? '地域建筑',
        'building',
        p.habitat,
        plan.width,
        plan.depth,
        [p],
        undefined,
        p.habitat,
      );
      continue;
    }
    if (p.kind === 'roof') {
      const district = f.surface.districts.places.find((q) => q.id === p.place);
      const cargo = f.pins.find((q) => q.id === p.place);
      const number = list.filter((q) => q.type === 'building').length + 1;
      add(
        'room-' + p.place,
        (district?.name ?? (cargo?.name ?? '库房') + ' ' + number) +
          ' · ' +
          (f.reliefPolicy?.building ?? '设施'),
        'building',
        p,
        p.sizeX,
        p.sizeY,
        f.surface.structures.filter((q) => q.place === p.place && q.kind !== 'supply'),
      );
    }
    if (p.kind === 'supply') {
      const pin = f.pins.find((q) => q.id === p.place);
      add(
        'cover-' + p.place,
        (pin?.name ?? '物资') + '掩体 ' + (list.filter((q) => q.type === 'supply').length + 1),
        'supply',
        p,
        p.sizeX,
        p.sizeY,
        [p],
      );
    }
  }
  return list;
}

export function editFacility(f: Field, id: string, action: 'turn' | 'toggle' | 'reset' | Vector2): Field {
  const part = facilities(f).find((p) => p.id === id);
  if (!part) return f;
  const edits = f.edits.filter((p) => p.id !== id);
  let { x, y, turns, hidden } = part;
  if (action === 'reset') return { ...f, edits };
  if (action === 'turn') turns = (turns + 1) % 4;
  else if (action === 'toggle') hidden = !hidden;
  else {
    x = Math.max(0, Math.min(f.cols - 1, Math.round(action.x / f.unit))) * f.unit;
    y = Math.max(0, Math.min(f.rows - 1, Math.round(action.y / f.unit))) * f.unit;
    hidden = false;
  }
  edits.push({ id, x, y, turns, hidden });
  return { ...f, edits };
}

export function tilePlan(f: Field): TileMapData {
  const { cols, rows, land, walls } = f;
  const tiles = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => {
      const i = y * cols + x;
      return !land[i] ? TileType.VOID : walls[i] ? TileType.WALL : TileType.FLOOR;
    }),
  );
  return { cols, rows, tileSize: f.unit, tiles };
}

/** Compile the same cover map for plan probes, the 3D view and the trial.
 * Only the geometry comes from a draft. Rewards and runtime identity never do. */
export function draftSurface(f: Field, tileMap?: TileMapData): RiftSurface | undefined {
  if (!f.surface) return;
  const list = facilities(f).filter((p) => !p.hidden);
  const structures = list.flatMap((p) => p.blocks);
  const decks = list.flatMap((p) => (p.deck ? [p.deck] : []));
  const source = { ...f.surface, structures, decks };
  const covers = f.pins.filter((p) => p.kind === 'cover');
  return rebaseTrialSurface(
    source,
    { tileMap: tileMap ?? tilePlan(f) },
    f.heights,
    f.meshes,
    covers,
    f.weather,
    f.rockHeights,
  );
}
