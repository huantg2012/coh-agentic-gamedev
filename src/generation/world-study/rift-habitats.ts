import type { Vector2 } from '@/types/game-types';
import type { DistrictPlan } from './rift-districts';
import type { RiftBlock } from './rift-surface';

/** Local U runs to the right of the drawn front, V towards the viewer.
 * Each path starts and ends on the apron OUTSIDE a real opening. Neither
 * the floor origin nor the centre of the canopy implies a standable point. */
export type Site = DistrictPlan['archetype'];
export type UV = readonly [u: number, v: number];
export interface HabitatPose extends Vector2 {
  site: Site;
  turn: number;
}
interface Walk {
  name: string;
  points: readonly UV[];
}
interface Station {
  name: string;
  at: UV;
  look: UV;
}
export interface HabitatPlan {
  width: number;
  depth: number;
  crown: number;
  use: string;
  junction: string;
  paths: readonly [Walk, Walk];
  stations: readonly [Station, Station, Station];
  /** Desirable alignments for existing supplies. Never move the prize. */
  berths: readonly UV[];
}

const fork: HabitatPlan = {
  width: 224,
  depth: 176,
  crown: 114,
  use: '测潮墩把来水一分为二。左汊的鲸根卷住页岩，右汊的护岸已经冲垮。',
  junction: '从水尺前分流。左转进暗渠甩开追兵，沿右汊可提前看清岸外。',
  paths: [
    {
      name: '鲸根暗渠',
      points: [
        [0, 108],
        [0, 66],
        [-18, 46],
        [-30, 32],
        [-40, 14],
        [-76, -10],
        [-112, -27],
        [-132, -30],
      ],
    },
    {
      name: '露天泄洪道',
      points: [
        [0, 108],
        [0, 66],
        [36, 34],
        [56, -12],
        [56, -108],
      ],
    },
  ],
  stations: [
    { name: '暗渠弯道', at: [-84, -14], look: [-26, 32] },
    { name: '测潮墩前', at: [-6, 82], look: [2, -2] },
    { name: '泄洪道', at: [58, -66], look: [40, 36] },
  ],
  berths: [
    [-72, -8],
    [-88, -16],
    [-56, 4],
    [56, -24],
    [56, -48],
    [8, 60],
  ],
};

const ring: HabitatPlan = {
  width: 208,
  depth: 208,
  crown: 156,
  use: '运炭轨止于火膛，窑工沿环廊轮流添火。侧墙塌出一道缺口。',
  junction: '沿轨道进窑后，靠近破口的一侧能快速出窑。绕到炉背能躲开门外视线。',
  paths: [
    {
      name: '炉背长廊',
      points: [
        [0, 124],
        [0, 60],
        [-38, 40],
        [-56, 0],
        [-40, -40],
        [0, -56],
        [40, -40],
        [56, 0],
        [124, 0],
      ],
    },
    {
      name: '炉前近路',
      points: [
        [0, 124],
        [0, 60],
        [40, 40],
        [56, 0],
        [124, 0],
      ],
    },
  ],
  stations: [
    { name: '添火环廊', at: [-46, 35], look: [14, 47] },
    { name: '炉箅前', at: [-4, 81], look: [0, 0] },
    { name: '炉背', at: [6, -60], look: [62, -27] },
  ],
  berths: [
    [-56, 0],
    [0, -56],
    [-40, -40],
    [40, -40],
    [-40, 40],
    [40, 40],
    [0, 56],
    [56, 0],
  ],
};

const wreck: HabitatPlan = {
  width: 240,
  depth: 144,
  crown: 114,
  use: '捕鲸船搁浅后侧舷撕开，断桅上的筋膜兜住海水。错开的水密舱板把船腹分成三段。',
  junction: '宽豁口通往艉舱。可从断艉及早撤出，也可连绕两道隔板，从船首背舷脱身。',
  paths: [
    {
      name: '穿舱到船首',
      points: [
        [-72, 92],
        [-72, 0],
        [-60, -32],
        [4, -32],
        [8, 32],
        [80, 32],
        [80, -92],
      ],
    },
    {
      name: '断艉短退',
      points: [
        [-72, 92],
        [-72, 0],
        [-86, -28],
        [-140, -28],
      ],
    },
  ],
  stations: [
    { name: '积水中舱', at: [6, -33], look: [24, 49] },
    { name: '破舷入口', at: [-80, 69], look: [-47, -27] },
    { name: '船首隔板', at: [82, -38], look: [70, 52] },
  ],
  berths: [
    [8, 8],
    [8, -20],
    [8, 24],
    [-72, -24],
    [-72, 8],
    [80, 0],
    [80, 24],
  ],
};
const plans = { grove: fork, ridge: ring, inlet: wreck };
export const habitatPlan = (site: Site) => plans[site];
export function habitatPoint(pose: HabitatPose, [u, v]: UV): Vector2 {
  const { x, y, turn } = pose;
  switch (turn) {
    case 1:
      return { x: x - v, y: y + u };
    case 2:
      return { x: x - u, y: y - v };
    case 3:
      return { x: x + v, y: y - u };
    default:
      return { x: x + u, y: y + v };
  }
}

export function habitatLocal(pose: HabitatPose, x: number, y: number): UV {
  const dx = x - pose.x,
    dy = y - pose.y;
  switch (pose.turn) {
    case 1:
      return [dy, -dx];
    case 2:
      return [-dx, -dy];
    case 3:
      return [-dy, dx];
    default:
      return [dx, dy];
  }
}

/** Setting out lines for the wet stonework, independent of mesh sampling. */
export const rootCanal = (u: number) => -27 + (112 + u) * (0.36 + 0.00375 * (112 + u));
export const cutwater = (v: number) => (v < -32 ? 24 : 24 - (v + 32) * 0.46);
export const spillway = (v: number) => (v < -8 ? 88 : 88 - 0.5 * (v + 8));

/** Section at floor level. A low bank stops feet but leaves eye rays clear.
 * All extents stop at the outside edge of the surveyed frame. */
export function habitatMass(site: Site, u: number, v: number): number {
  switch (site) {
    case 'grove': {
      if (u > spillway(v) && u < spillway(v) + 28) return 18;
      if (u < -32 && v >= rootCanal(u) + 36 && v < rootCanal(u) + 64) return v < rootCanal(u) + 52 || u < -72 ? 48 : u < -56 ? 36 : 18;
      if (u >= -12 && u <= 4 && v >= 8 && v < 24) return 50;
      if (u <= cutwater(v) && v < 20 && v < rootCanal(u) - 36) return 52;
      return 0;
    }
    case 'ridge': {
      const r = Math.hypot(u, v);
      if (r < 24) return 78;
      if (r < 84 || r > 104 || (Math.abs(u) < 32 && v > 0) || (u > 0 && Math.abs(v) < 24)) return 0;
      return 53;
    }
    case 'inlet': {
      if (u >= 104) return 80;
      if (u < -104) return v >= -48 && v < -8 ? 0 : 46;
      if (v < -56) return u < 56 ? 52 : 0;
      if (v >= 56) return u < -24 ? 0 : u < 24 ? 16 : u < 40 ? 40 : 56;
      if ((u >= -40 && u < -24 && v >= -8) || (u >= 40 && u < 56 && v < 8)) return 48;
      return 0;
    }
  }
}

/** Lower face of the continuous canopy. The uncovered branch, torn ends
 * and chimney void must never inherit the bounding box's rain mask. */
export function habitatSoffit(site: Site, u: number, v: number): number {
  switch (site) {
    case 'grove':
      return u <= -32 && Math.abs(v - rootCanal(u)) <= 40 ? 46 : 0;
    case 'ridge': {
      const r = Math.hypot(u, v);
      if ((r > 96 && !(v > 76 && Math.abs(u) < 32)) || r < 20) return 0;
      if (u > 76 && Math.abs(v) < 24) return 42;
      return v > 76 && Math.abs(u) < 32 ? 28 + Math.sqrt(1024 - u * u) : 48;
    }
    case 'inlet':
      return u >= -40 && u < 56 && Math.abs(v) < 64 ? 48 : 0;
  }
}

type Strip = { -readonly [K in 'x' | 'y' | 'sizeX' | 'sizeY' | 'height' | 'bottom' | 'kind']: RiftBlock[K] };
const local = new Map<Site, Strip[]>();
/** Run-length encode the floor cut and roof cut separately. The 8-unit
 * cells are the game's physical grid. Merge adjacent rows where possible
 * so collision, wetness, line of sight and the workshop share one source. */
function courses(site: Site) {
  const cached = local.get(site);
  if (cached) return cached;
  const { width, depth } = plans[site];
  const blocks: Strip[] = [];
  for (const roof of [false, true]) {
    const sample = roof ? habitatSoffit : habitatMass;
    let previous = new Map<string, Strip>();
    for (let v = -depth / 2; v < depth / 2; v += 8) {
      const next = new Map<string, Strip>();
      for (let u = -width / 2; u < width / 2; ) {
        const h = sample(site, u + 4, v + 4);
        if (!h) {
          u += 8;
          continue;
        }
        let end = u + 8;
        while (end < width / 2 && sample(site, end + 4, v + 4) === h) end += 8;
        const key = u + '/' + end + '/' + h;
        let block = previous.get(key);
        if (block) {
          block.y += 4;
          block.sizeY += 8;
        } else {
          block = {
            x: (u + end) / 2,
            y: v + 4,
            sizeX: end - u,
            sizeY: 8,
            bottom: roof ? h : 0,
            height: roof ? 6 : h,
            kind: roof ? 'roof' : h < 30 ? 'cover' : 'wall',
          };
          blocks.push(block);
        }
        next.set(key, block);
        u = end;
      }
      previous = next;
    }
  }
  local.set(site, blocks);
  return blocks;
}
export function habitatBlocks(habitat: HabitatPose, place: string): RiftBlock[] {
  const swap = habitat.turn % 2;
  return courses(habitat.site).map((b) => ({
    ...habitatPoint(habitat, [b.x, b.y]),
    sizeX: swap ? b.sizeY : b.sizeX,
    sizeY: swap ? b.sizeX : b.sizeY,
    height: b.height,
    bottom: b.bottom,
    kind: b.kind,
    place,
    habitat,
  }));
}
