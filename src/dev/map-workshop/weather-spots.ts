import { habitatPlan, habitatPoint } from '@/generation/world-study/rift-habitats';
import { roofCrown } from '@/generation/world-study/rift-canopy';
import { quantizeFacing4 } from '@/utils/math';
import { startAt } from './weather-panel';
import { keeperEyeHeight } from '@/config/rift-distance';
import { deckPoint, floorHeight, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { weatherShelter, type weatherAt } from '@/generation/world-study/rift-weather';
import type { Vector2 } from '@/types/game-types';
import { facilities } from './facilities';
import type { Field } from './model';
import type { Inspection } from './terrain';

export interface WeatherSpot extends Vector2 {
  id: string;
  name: string;
  altitude: number;
  dx: number;
  dy: number;
  dz: number;
  layer?: 0 | 1;
  shelter?: ReturnType<typeof weatherShelter>;
}

/** OrbitControls aims from the eye at its target. World Z is map Y.
 * Read the live turn only for a playable viewpoint, never an orbit or roof. */
export function weatherLook(
  spot: WeatherSpot | undefined,
  eye: { x: number; y?: number; z: number },
  target: { x: number; y?: number; z: number },
): { id: string; yaw: number; pitch?: number } | undefined {
  if (spot?.layer === undefined) return;
  const dx = target.x - eye.x,
    dy = target.z - eye.z;
  const horizontal = Math.hypot(dx, dy);
  if (!(horizontal > 1e-8)) return;
  const yaw = Math.atan2(dy, dx);
  if (eye.y === undefined || target.y === undefined) return { id: spot.id, yaw };
  return { id: spot.id, yaw, pitch: Math.atan2(target.y - eye.y, horizontal) };
}

/** An inspection changes the local trial's opening conditions only. Weather
 * advances to the chosen phase, while patrols and pollution start anew. */
export function weatherEntry(
  f: Field,
  spot: WeatherSpot,
  clock: number,
  look?: ReturnType<typeof weatherLook>,
) {
  if (spot.layer === undefined || !f.weather.cycle) return;
  const view = look?.id === spot.id ? look : undefined;
  const yaw = view?.yaw ?? Math.atan2(spot.dy, spot.dx);
  return {
    weather: startAt(f.weather, clock),
    start: {
      x: spot.x,
      y: spot.y,
      layer: spot.layer,
      facing: quantizeFacing4(yaw, 'right', 0),
      ...(view?.pitch === undefined ? {} : { look: { yaw, pitch: view.pitch } }),
    },
  };
}

/** Coordinates stay in map space (x, y) with height stored separately.
 * A camera above the roof is for inspection only. Never treat it as an
 * extra floor, a trial spawn or a sheltered traveller. */
export function weatherSpots(f: Field, check: Inspection, facilityId?: string): WeatherSpot[] {
  const s = check.surface;
  if (!s || !f.weather.cycle) return [];
  const list: WeatherSpot[] = [];
  const canStand = (p: Vector2, layer: number) =>
    check.accessible(p, layer) && validSurfaceLayer(s, p, layer) && f.collision.supports(p, 10, 10);
  const eye = (id: string, name: string, p: Vector2, layer: 0 | 1, to: Vector2, pitch: number) => {
    const { x, y } = p;
    const dx = to.x - x,
      dy = to.y - y;
    if (!canStand(p, layer)) return;
    list.push({
      id,
      name,
      x,
      y,
      dx,
      dy,
      dz: -Math.tan((pitch * Math.PI) / 180) * Math.hypot(dx, dy),
      altitude: floorHeight(s, x, y, layer) + keeperEyeHeight,
      layer,
      shelter: weatherShelter(s, x, y, layer),
    });
  };
  for (const part of facilities(f)) {
    if (facilityId && facilityId !== part.id) continue;
    if (part.hidden || check.issues.some((v) => v.id === part.id)) continue;
    const d = part.deck;
    if (d) {
      const top = deckPoint(d, -Math.min(32, d.span * 0.7), -6);
      eye('over', '桥面 · ' + d.name, canStand(top, 1) ? top : d, 1, deckPoint(d, 48, 6), 16);
      const point = deckPoint(d, -Math.min(14, d.span / 3), -10);
      const bottom = canStand(point, 0) ? point : d;
      // Look across the bridge in the direction with the more open bank.
      const score = (sign: number) =>
        [-20, 0, 20].reduce(
          (n, along) => n + Number(surfaceRay(s, bottom, deckPoint(d, along, sign * (d.halfWidth + 76)))),
          0,
        );
      const sign = score(-1) > score(1) ? -1 : 1;
      eye('under', '桥下 · ' + d.name, bottom, 0, deckPoint(d, -30, sign * 100), 5);
    } else if (part.type === 'building') {
      const roof = part.blocks.find((b) => b.kind === 'roof');
      if (!roof) continue;
      if (part.habitat) {
        const origin = part.habitat;
        for (const [i, point] of habitatPlan(origin.site).stations.entries()) {
          eye(
            (i === 0 ? 'inside-' : 'station-' + i + '-') + part.id,
            point.name + ' · ' + part.name,
            habitatPoint(origin, point.at),
            0,
            habitatPoint(origin, point.look),
            i === 0 ? 2 : 5,
          );
        }
      } else {
        const alongX = part.spanX > part.spanY;
        const sill = part.blocks.find((b) => b.kind === 'cover');
        const side = sill && (alongX ? sill.y < part.y : sill.x < part.x) ? -1 : 1;
        const point = (a: number, w: number) => ({
          x: part.x + (alongX ? a : side * w),
          y: part.y + (alongX ? side * w : a),
        });
        const inside = point(-12, -10);
        eye(
          'inside-' + part.id,
          '屋内 · ' + part.name,
          canStand(inside, 0) ? inside : part,
          0,
          point(64, 22),
          5,
        );
      }
      const span = Math.max(part.spanX, part.spanY);
      const crown = roofCrown(s.districts.archetype, roof);
      const z = floorHeight(s, part.x, part.y) + (roof.bottom + crown) * 0.5;
      // Prefer the reflection angle. A nearby cliff or a neighbouring roof
      // can spoil that view. Only offer a view with a clear line to the roof.
      for (const [u, v, h] of [
        [0.4, 1, 0.86],
        [-0.4, -1, 0.86],
        [1, -0.4, 0.86],
        [-1, 0.4, 0.86],
        [0.05, 0.18, 1.42],
      ] as const) {
        const x = part.x + u * span,
          y = part.y + v * span;
        const altitude = z + h * span;
        if (!surfaceRay(s, { x, y }, part, 0, 0, altitude - floorHeight(s, x, y), crown + 3)) continue;
        list.push({
          id: 'roof-' + part.id,
          name: '屋顶 · ' + part.name,
          x,
          y,
          altitude,
          dx: part.x - x,
          dy: part.y - y,
          dz: z - altitude,
        });
        break;
      }
    }
  }
  return list;
}

/** A roof camera can be over 200 map units above the surface. A near
 * precipitation volume only extends 85 units below its centre. Anchor
 * it to the inspected roof so drops still land on the visible material. */
export function roofWeatherOrigin(spot: WeatherSpot): [number, number, number] {
  return [spot.x + spot.dx * 0.5, spot.altitude + spot.dz + 40, spot.y + spot.dy * 0.5];
}

export function localWeather(spot: WeatherSpot, front: ReturnType<typeof weatherAt>) {
  if (spot.layer === undefined) return '屋顶俯视 · 仅观察材质与降水';
  const place = spot.shelter === 'bridge' ? '桥下遮蔽' : spot.shelter === 'roof' ? '屋内遮蔽' : '露天';
  // The editable weather may differ from the last geometry build.
  return place + ' · 此处脚步听距 ' + Math.round((spot.shelter ? 1 : front.footstep) * 100) + '%';
}
