import { crownRock } from '@/systems/crystal/sites/install';
import type { RiftWeather } from '@/generation/world-study/rift-weather';
import { bindSiteWear } from '../crystal/site-wear';
import { drapeCrest, drapeGeometry, terrainBed, terrainLift } from '../crystal/terrain-drape';
import * as T from 'three';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { forestMargin, forestPressure } from '@/generation/world-study/crystal-space';
import { lamina } from './lamina';
import { tideline } from './beach';
import { fissures } from './clefts';
import { moorings } from './moorings';
import { deluge } from './deluge';
import { dividend } from './dividend';
import { foundering } from './keel';
import { valve } from './calcium';
import { forestRock, randomStream } from '../crystal/forest';
import { shoals } from './shoal';
import { oversea, spindrift } from './tide';
import { berth, nacre } from './nacre';

function floodplain(w: number, h: number, margin: (x: number, z: number) => number, terrain?: MasterWorld['surface']) {
  const pad = 660,
    step = 12;
  const apron = (x: number, z: number) => {
    const rise = Math.max(0, -margin(x, z) - 19);
    const seiche = Math.sin(0.23 * x + z * 0.16) + 0.8 * Math.cos(0.117 * z - 0.088 * x);
    if (terrain && !rise) return 0;
    return (
      -0.086 +
      0.082 * seiche +
      Math.min(1, rise / 148) *
        Math.max(0, 10 + 4 * seiche + 6 * Math.sin(x * 0.06) + 5 * Math.sin(z * 0.021)));
  };
  if (terrain) return terrainBed(terrain, pad, apron);
  const cols = Math.ceil((w + 2 * pad) / step) + 1,
    rows = Math.ceil((h + 2 * pad) / step) + 1;
  const g = new T.BufferGeometry();
  const points = [],
    faces = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * step - pad,
        z = j * step - pad;
      points.push(x, apron(x, z), z);
      if (i && j) {
        const n = j * cols + i;
        faces.push(n - cols - 1, n - 1, n, n, n - cols, n - cols - 1);
      }
    }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export interface Sounding {
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
}
export function raiseBasin(scene: T.Scene, world: MasterWorld) {
  const { crystalSpace: space, layout, surface } = world;
  if (!space) throw new Error('破膜盆地缺少第一人称通行边界');
  const { seed, tileMap } = layout;
  const w = tileMap.cols * tileMap.tileSize,
    h = tileMap.rows * tileMap.tileSize;
  const margin = (x: number, z: number) => forestMargin(space, x, z);
  const time = new T.Uniform(0);
  const flood=world.definition.grade==='low'?0:world.definition.grade==='medium'?.5:1;
  const dome = oversea(time,flood),
    drift = spindrift(seed, time, flood);
  scene.add(dome, drift.cloud);
  const bed = berth(scene, floodplain(w, h, margin, surface), nacre('bed', time, flood, !!surface), 'bed', [0, 0, 0], 1, 0, false);
  const weathering = bindSiteWear(surface, bed.geometry, bed.material, true);
  const bank = nacre('bank', time, undefined, !!surface);
  const sights = new Map<string, Sounding>();
  const rng = randomStream(seed ^ 0x6653a4);
  const porcelain = nacre('ivory', time);
  const litter = tideline(scene, world, porcelain);
  const crowns = [
    valve(732, true, 1.11),
    valve(5231, true, 0.93),
    valve(113, true, 0.73),
    valve(476, false, 1.23),
    valve(1977, false, 1),
    valve(31, false, 0.67),
  ];
  const sx = layout.spawnPoint.x,
    sz = layout.spawnPoint.y;
  const seats: Sounding[] = [];
  const ship = dividend(seed ^ 0x8ed31);
  const timber = nacre('timber', time);
  const light = new T.MeshBasicMaterial({
    vertexColors: true,
    color: new T.Color(1.89, 1.19, 0.74),
    fog: false,
    side: T.DoubleSide,
  });
  const vessel = new T.Group();
  vessel.name = 'basin/packet';
  const location = { x: sx + 422 - 81*flood, y: 122 + 26*flood, z: sz - 189 - 18*flood, size: 1.04, angle: -1.183 };
  sights.set('packet', location);
  vessel.position.set(location.x, location.y, location.z);
  vessel.rotation.set(0.079, location.angle, -(15+60*flood)*Math.PI/180, 'YXZ');
  vessel.scale.setScalar(location.size);
  scene.add(vessel);
  berth(vessel, ship.hull, timber, 'packet/hull', [0, 0, 0], 1, 0, false);
  berth(vessel, ship.lights, light, 'packet/lights', [0, 0, 0], 1, 0, false);
  const web = moorings(scene, time, sx, sz, vessel, seed, porcelain, timber, space.hollows, margin, flood, surface);
  deluge(scene,vessel,layout.spawnPoint,space.hollows,seed,time,flood,web.main,timber);
  const exit = layout.extractionPoint.position;
  const wreck = foundering(time, seed);
  const keel = { x: exit.x + 261, y: 211, z: exit.y - 101, size: 1, angle: -0.18 };
  wreck.group.position.set(keel.x, keel.y, keel.z);
  wreck.group.rotation.y = keel.angle;
  sights.set('whaler', keel);
  scene.add(wreck.group, shoals(seed, time, vessel.position, wreck.group.position));
  const hollowParts = fissures(
    scene,
    time,
    space.hollows,
    seed,
    layout.spawnPoint,
    porcelain,
    timber,
    web.strands,
  );
  if (surface) for (const root of hollowParts) {
    // cleft() emits all four layers in the same world coordinates. Bend
    // the pool, lip and lace together to avoid gaps across a sloping rim.
    for (const part of root.children)
      if (part instanceof T.Mesh) drapeGeometry(part.geometry, surface);
  }
  function comb(
    x: number,
    y: number,
    z: number,
    size: number,
    angle: number,
    stretch = 1,
    rich = false,
    root?: T.Vector3,
  ) {
    const n = (rich ? 0 : 3) + Math.floor(3 * rng());
    // The lowest section of a crest growing on a ridge must meet
    // the solid summit, even on a very thin or off-centre ridge.
    let g = crowns[n]!;
    if (root) {
      g = g.clone();
      const p = g.getAttribute('position');
      const ca = Math.cos(angle),
        sa = Math.sin(angle);
      const ax = (root.x - x) * ca - (root.z - z) * sa;
      const az = (root.z - z) * ca + (root.x - x) * sa;
      const base = Math.max(32.32, root.y - 12);
      for (let i = 0; i < p.count; i++) {
        const h = p.getY(i);
        const f = T.MathUtils.smootherstep(h, 0, 49);
        const u = p.getX(i),
          v = p.getZ(i);
        const w = 0.226 + 0.774 * f;
        p.setXYZ(
          i,
          u * w + (ax / size) * (1 - f),
          ((1 - f) * (base - y)) / (size * stretch) + Math.max(0, h),
          v * w + (az / size) * (1 - f),
        );
      }
      g.computeVertexNormals();
    }
    // Smaller lobes are offset from the first seat by 32px. Their
    // clearance must use their own centre and the selected valve's radius.
    if (!root) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      const bound = g.boundingSphere!;
      const reach = bound.radius + Math.hypot(bound.center.x, bound.center.z);
      size = Math.min(size, (-margin(x,z)-6)/reach);
      if (size < 0.25) return;
    }
    const rootLift = terrainLift(surface, root?.x ?? x, root?.z ?? z);
    y += rootLift;
    const m = berth(scene, g, porcelain, 'breaker', [x, y, z], size, angle, rich);
    m.scale.y *= stretch;
    m.updateMatrix();
    if (surface && root) drapeCrest(m, surface, rootLift);
    if (rich && !sights.has('breaker')) sights.set('breaker', { x, y, z, size, angle });
    seats.push({ x, y, z, size, angle });
  }
  for (const mesh of world.meshes) {
    const g = forestRock(mesh);
    berth(
      scene,
      g,
      mesh.spec.blocking ? bank : bed.material,
      mesh.spec.blocking ? 'reef' : 'bank',
      [0, 0, 0],
      1,
      0,
      !!mesh.spec.blocking,
    );
    if (!mesh.spec.blocking) {
      drapeGeometry(g, surface, 0, 0, true);
      continue;
    }
    berth(scene, drapeGeometry(lamina(mesh), surface), porcelain, 'seam', [0, 0, 0], 1, 0, false);
    const p = g.getAttribute('position');
    let top = -1,
      x = 0,
      z = 0;
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) > top) {
        top = p.getY(k);
        x = p.getX(k);
        z = p.getZ(k);
      }
    }
    drapeGeometry(g, surface, 0, 0, true);
    const crest = crownRock(scene, 'inlet', surface, mesh.spec, x, z, top);
    if (crest) {
      const perch = { x, y: crest.position.y, z, size: crest.scale.x * .65, angle: crest.rotation.y };
      if (!sights.has('breaker')) sights.set('breaker',perch);
      seats.push(perch);
      continue;
    }
    if (top < 38) continue;
    // Root the tallest lip in the measured summit of its own source mesh.
    const near = x - sx < 480 && x > sx,
      dir = z > sz ? -3.18 : 0.03;
    const f = near ? 1.31 : 0.72 + 0.28 * rng();
    const yaw = dir + 0.38 * (0.5 - rng());
    const root = new T.Vector3(x, top, z);
    comb(x, Math.max(32.8, top - 11.3), z, f, yaw, near ? 0.95 : 0.87 + rng() * 0.32, true, root);
    const side = Math.sin(mesh.spec.seed * 3.5);
    comb(x + 29, 34, z + 21 * side, f * (0.68 + 0.138 * side), yaw + 0.76, 0.86, true, root);
    comb(x - 35, 34, z - 13, 0.54 * f, yaw - 0.82, 0.8, false, root);
  }
  for (let i = 0; i < 1630; i++) {
    const x = rng() * (w + 1024) - 512,
      z = rng() * (h + 1024) - 512;
    const d = -margin(x, z);
    if (d < 75 || d > 512) continue;
    const size = Math.min((d - 9) / 97, 0.71 + (d > 245 ? 2.29 : 1.22) * rng());
    if (seats.some((s) => Math.hypot(s.x - x, s.z - z) < (s.size + size) * 42)) continue;
    const dx = margin(x + 27, z) - margin(x - 27, z);
    const dz = margin(x, z + 27) - margin(x, z - 27);
    const yaw = Math.atan2(dx * 0.41, dz) + 0.79 * (rng() - 0.5) + (Math.abs(dx) > 30 ? 0.6 : 0);
    comb(x, 1, z, size, yaw, 0.73 + 0.68 * rng(), d < 148 && rng() < 0.25);
    if (rng() < 0.83) comb(x + Math.cos(yaw) * 32, 0, z - Math.sin(yaw) * 32, size * 0.74, yaw + 0.21, 0.74);
  }
  return {
    ship: vessel,
    dome,
    drift,
    bed,
    sights,
    hollowParts,
    update(
      x: number, z: number, t: number, walk = false,
      preview?: Pick<RiftWeather, 'sky' | 'intensity'>,
    ) {
      weathering?.(t, preview);
      time.value = t;
      litter(x, z, walk);
      wreck.tick(t);
      const edge = forestPressure(space, x, z);
      return edge;
    },
  };
}
