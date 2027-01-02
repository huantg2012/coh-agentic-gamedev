import { crownRock } from '@/systems/crystal/sites/install';
import { bindSiteWear } from '../crystal/site-wear';
import { dressingRadius, habitatClearance } from '../crystal/habitat-ground';
import type { RiftWeather } from '@/generation/world-study/rift-weather';
import { drapeCrest, drapeGeometry, drapeInstance, terrainBed, terrainLift } from '../crystal/terrain-drape';
import * as T from 'three';
import { TileType } from '@/types/game-types';
import { forestMargin, forestPressure } from '@/generation/world-study/crystal-space';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { forestRock, randomStream } from '../crystal/forest';
import { FieldBatch, fieldCellSize } from '../crystal/forest-batch';
import { stormDeck, looseAsh } from './ash-sky';
import { Clay, cos, sin, paint, TAU, seat, type Point } from './craft';
import { fired } from './fired';
import { ledge, shale } from './shale';
import { breath } from './updraft';
import { buildWorks } from './works';

/** Sections of a red bank under lateral erosion. Follow the same cut
 * through a ledge so the thin pale stratum reappears at each broken end. */
export function scarp(seed: number) {
  const rand = randomStream(seed);
  const g = new Clay(),
    phase = rand() * TAU;
  const cuts = 36,
    layers = 15;
  const faults = Array.from({ length: cuts + 1 }, () => rand() - 0.5);
  const lamina = Array.from({ length: layers }, (_, k) => ({
    lip: k === 5 || k === 12 ? 6.5 : 1.2 + rand() * 2.7,
    color:
      k === layers - 3 || (k === 4 && rand() > 0.33)
        ? 0xc0a88b
        : rand() < 0.32
          ? 0x423034
          : rand() > 0.64
            ? 0x8f3a1e
            : 0x6c3627,
    split: rand(),
    grit: faults.map(() => rand() - 0.5),
  }));
  const shelves = Array.from(
    { length: layers + 1 },
    (_, i) => i / layers + (i === 0 || i === layers ? 0 : (rand() - 0.5) * 0.041),
  );
  // Curved horizontal beds join round both ends. Each lateral section
  // retains its true base width and folds over a neck on the lee side.
  function section(j: number, u: number, across: number, lip = 0): Point {
    const t = (2 * j) / cuts - 1;
    const ridge = Math.pow(Math.max(0, 1 - t * t), 0.55);
    const notch = faults[j]!;
    const bedding = 0.91 + 0.15 * sin(t * 5.87 + phase) + 0.078 * sin(t * 11.3 - 1.41 * u) + notch * 0.087;
    const crest = 42 * ridge * bedding;
    const under = sin(Math.PI * u);
    const tongue = 1.17 + 0.16 * sin(phase + t * 9.37) + 0.13 * sin(t * 17.2 - 2.8 * u) + 0.096 * notch;
    const bill = 38 * u ** 3.1 * tongue;
    const back = -16 + 7 * under - 2 * u;
    const edge = 13 - 8.8 * under + bill;
    const width = (back + (edge - back) * across + lip * (across * 2 - 1)) * ridge;
    const bend = 1 + 0.078 * sin(23 * t + u * 5.7) + 0.068 * cos(9 * t + u * 3.1);
    const offset = 5 * sin(4.81 * t + phase) + 2.35 * notch + 1.73 * cos(t * 6.1 + u * 4.1);
    const skew = 2.71 * sin(phase + 3.41 * t + u * 4.6) + 0.93 * sin(t * 17.6 + u * 3.71);
    const x = offset + width * bend + u * (4.8 + skew) - 3.7 * under;
    const y =
      u * (crest + ridge * skew) -
      4.67 -
      ridge * across ** 3 * (bill * 0.153 + lip * 0.31) +
      ridge * (u * 0.84 + 1) * sin(t * 8.3 + across * 5.9 + phase);
    const z = 44 * t + 3.6 * u * ridge + 1.1 * notch + ridge * (2.44 * sin(9 * t + u * 2) + across * skew);
    return [x, y, z];
  }
  for (let i = 0; i < layers; i++) {
    const u = shelves[i]!,
      v = shelves[i + 1]!;
    const { lip, color, grit, split } = lamina[i]!;
    for (let j = 0; j < cuts; j++) {
      for (const face of [0, 1]) {
        const shade = 0.81 + 0.22 * sin(j * 0.54 + i * 0.81) + grit[j]! * 0.17;
        const tone = paint(color, shade * (face ? 1 : 0.76));
        const rim = (k: number, h: number) => {
          const r = lip * (face ? 1 : 0.53) * (0.72 + 0.31 * sin(k * 0.41 + split * 4) + grit[k]! * 0.49);
          return section(k, u + (v - u) * h, face, r * (h < 0.64 ? 0.81 : 1.02));
        };
        const a = section(j, u, face),
          b = section(j + 1, u, face),
          c = section(j + 1, v, face),
          d = section(j, v, face);
        const e = rim(j, 0.47),
          f = rim(j + 1, 0.47),
          h = rim(j, 0.87),
          k = rim(j + 1, 0.87);
        g.quad(a, e, f, b, paint(tone, 0.26), paint(tone, 0.48));
        g.quad(e, h, k, f, paint(tone, 0.67), paint(tone, 1.63));
        g.quad(h, d, c, k, paint(tone, 1.64), paint(tone, 0.43));
        if (rand() < (face ? 0.19 : 0.058) && i > 2 && j > 2 && j < cuts - 3) {
          const distance = 1.48 + rand() * 4.1;
          shale(g, rand, h, 0.1 + 0.29 * rand(), distance, 0.19 + rand() * 0.39, -0.14, paint(tone, 1.19));
        }
      }
    }
  }
  // Small facets on the upper bedding avoid a single flat cap across
  // the full span of each lip when seen from a higher slope.
  for (let j = 0; j < cuts; j++)
    for (let k = 0; k < 9; k++) {
      const u = k / 9,
        v = (k + 1) / 9;
      const tone = paint(k >= 7 ? 0x99422a : 0x63302b, 0.73 + rand() * 0.34);
      const a = section(j, 1, u),
        b = section(j + 1, 1, u);
      g.quad(a, b, section(j + 1, 1, v), section(j, 1, v), tone, paint(tone, 1.24));
      g.quad(section(j, 0, u), section(j, 0, v), section(j + 1, 0, v), section(j + 1, 0, u), 0x241919);
      if (rand() < 0.18) shale(g, rand, a, 0.14 + rand() * 0.51, 1.71 + rand() * 3.1, 0.39, -0.1, 0x84442e);
    }
  return g.geometry();
}

function chips(rand: () => number) {
  // Broken kiln tiles, coal flakes and the oval beads packed in their lee.
  const shards = new Clay();
  for (let i = 0; i < 6; i++) {
    const u = rand() ** 1.77 * 3.1 + 0.3;
    shale(
      shards,
      rand,
      [(rand() - 0.5) * 16, -0.08, (rand() - 0.5) * 7],
      -0.43 + rand() * 1.74,
      u,
      u * 0.15,
      rand() * 0.24,
      paint(i === 2 ? 0xb19a81 : 0x6f3324, 0.51 + rand() * 0.81),
    );
  }
  for (let i = 0; i < 9; i++) {
    const x = (rand() - 0.5) * 11,
      z = (rand() - 0.5) * 6;
    const w = 1.43 * rand() ** 2 + 0.22;
    const h = w * (0.36 + rand() * 0.51);
    const slant = 0.41 + rand() * 0.66,
      t = rand() * 6.28;
    const p = (a: number, y: number): Point => [
      x + cos(a + t) * w * (0.83 + rand() * 0.23),
      y + sin(a) * h * 0.23,
      z + sin(a + t) * w * slant,
    ];
    const n = i % 3 ? 5 : 6;
    const col = i % 11 === 1 ? 0x98543a : i % 4 === 1 ? 0x9f856c : i % 3 ? 0x3a2926 : 0x7e2613;
    const base = Array.from({ length: n }, (_, k) => p((k * TAU) / n, -0.17));
    const head = Array.from({ length: n }, (_, k) => p((k * TAU) / n, h * 0.59));
    const peak: Point = [x + w * 0.26, h, z + w * 0.15];
    for (let j = 0; j < n; j++) {
      const q = (j + 1) % n;
      shards.quad(base[j]!, head[j]!, head[q]!, base[q]!, paint(col, 0.61));
      shards.face(
        shards.point(head[q]!, col),
        shards.point(head[j]!, col),
        shards.point(peak, paint(col, 1.43)),
      );
    }
  }
  return shards.geometry();
}

function shore(w: number, h: number, margin: (x: number, z: number) => number, terrain?: MasterWorld['surface']) {
  const step = 16,
    pad = 528;
  const rise = (x: number, z: number) => {
    const d = Math.max(0, -margin(x, z) - 24);
    // An apron of loose scree lies underneath the kilns. Beyond their
    // loading floor the ridge climbs again in long, oblique folds.
    const run = x + 0.21 * z,
      across = z - 0.36 * x;
    const swell = sin(0.013 * run + 0.3 * sin(0.044 * across)) + cos(0.015 * across + sin(0.023 * run));
    const foot = (0.109 + 0.031 * swell) * Math.min(d, 221);
    const fold = 0.48 + 0.21 * swell + 0.086 * sin(0.035 * across - 0.008 * x);
    const wall =
      foot +
      Math.max(0, d - 148) * (0.047 + 0.41 * fold) +
      Math.min(1, d / 110) *
        (3.48 * sin(0.067 * run + 0.079 * across) + 4.57 * cos(0.047 * across + 0.027 * x));
    const terrace = Math.floor(wall / 4.6) * 4.6;
    return d === 0 ? 0 : 0.76 * wall + 0.24 * terrace;
  };
  if (terrain) return terrainBed(terrain, pad, rise);
  const cols = Math.ceil((w + pad * 2) / step) + 1,
    rows = Math.ceil((h + pad * 2) / step) + 1;
  const vertices = [],
    faces = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i * step - pad,
        z = j * step - pad;
      vertices.push(x, rise(x,z), z);
      const k = j * cols + i;
      if (j > 0 && i > 0) faces.push(k - cols - 1, k - 1, k, k, k - cols, k - cols - 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function gritField(
  scene: T.Scene,
  world: MasterWorld,
  seed: number,
  bed: T.MeshStandardMaterial,
  clearance: ReturnType<typeof habitatClearance>,
) {
  const random = randomStream(seed);
  const blocks = new Map<number, (T.Matrix4 | null)[]>(),
    size = fieldCellSize / 2;
  const surface = fired('kiln');
  const models = [chips(random), chips(random), chips(random)];
  const radii = clearance && models.map(dressingRadius);
  const { tileMap: map } = world.layout;
  const pitch = map.tileSize;
  const tile = new T.Object3D();
  // Each cluster casts a soft contact into a single ground-space map.
  // When distant instances are culled the stain stays in the sediment.
  const sw = map.cols * pitch,
    sh = map.rows * pitch;
  const mask = new Uint8Array(sw * sh).fill(255);
  const darken = (x: number, z: number, r: number) => {
    const a = Math.max(0, Math.floor(x - r)),
      b = Math.min(sw, Math.ceil(x + r));
    const c = Math.max(0, Math.floor(z - r)),
      d = Math.min(sh, Math.ceil(z + r));
    for (let j = c; j < d; j++)
      for (let i = a; i < b; i++) {
        const q = Math.max(0, 1 - ((i - x + 0.5) ** 2 + 1.73 * (j - z + 0.5) ** 2) / (r * r));
        const id = i + j * sw;
        mask[id] = Math.max(52, mask[id]! * (1 - 0.68 * q * q));
      }
  };
  const area = map.rows * map.cols * pitch * pitch;
  for (let i = 0; i < area / 59; i++) {
    const x = random() * map.cols * pitch,
      z = random() * map.rows * pitch;
    const row = map.tiles[Math.floor(z / pitch)];
    if (row?.[Math.floor(x / pitch)] !== TileType.FLOOR) continue;
    const shade = sin(x * 0.123 + 0.68 * sin(z * 0.31) + sin(z * 0.134)) + cos(x * 0.073 + z * 0.067);
    if (random() > 0.56 + 0.37 * shade) continue;
    const u = 0.38 + random() ** 2.23 * 1.31;
    const cell = Math.floor(x / size) + Math.floor(z / size) * 64;
    if (!blocks.has(cell)) blocks.set(cell, []);
    tile.rotation.set((random() - 0.5) * 0.22, -0.1 + random() * 0.94, (random() - 0.5) * 0.132);
    tile.position.set(x, -0.068, z);
    tile.scale.set(u, u * (0.76 + random() * 0.72), u);
    if (clearance && radii && clearance(x, z) < radii[cell % models.length]! * Math.max(u, tile.scale.y)) {
      // Preserve the second pass's tint draw without leaving a ghost stain.
      blocks.get(cell)!.push(null);
      continue;
    }
    tile.updateMatrix();
    if (world.surface) drapeInstance(tile.matrix, world.surface, true);
    darken(x - u * 0.81, z + u * 0.5, u * 8.36);
    blocks.get(cell)!.push(tile.matrix.clone());
  }
  for (const h of world.crystalSpace!.hollows) {
    for (const [x, z] of h.edges) darken(x, z, 17);
  }
  const contact = new T.DataTexture(mask, sw, sh, T.RedFormat);
  contact.generateMipmaps = true;
  contact.needsUpdate = true;
  contact.magFilter = T.LinearFilter;
  contact.minFilter = T.LinearMipMapLinearFilter;
  // Attach the texture to a standard material slot for scene disposal.
  bed.map = contact;
  const uv = world.layout.tileMap;
  const standard = bed.onBeforeCompile;
  bed.onBeforeCompile = (shader, renderer) => {
    standard(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      float sootScale=texture2D(map, kilnP.xz/vec2(${uv.cols * pitch}.,${uv.rows * pitch}.)).r;
      diffuseColor.rgb*=mix(1.,sootScale,1.-smoothstep(.4,6.,kilnP.y));
    `,
    );
  };
  bed.customProgramCacheKey = () => `sediment/contacts/${sw}/${sh}${world.surface ? '/terrain' : ''}`;
  const batches: { batch: FieldBatch; x: number; z: number }[] = [];
  const box = new T.Box3();
  for (const [key, matrices] of blocks) {
    const geometry = models[key % models.length]!;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const count = clearance ? matrices.reduce((n, m) => n + Number(!!m), 0) : matrices.length;
    if (!count) {
      for (let i = 0; i < matrices.length; i++) random();
      continue;
    }
    const batch = new FieldBatch(geometry, surface, count);
    batch.name = 'kilns/talus';
    batch.enableTiles();
    batch.receiveShadow = true;
    batch.matrixAutoUpdate = false;
    let slot = 0;
    matrices.forEach((m, i) => {
      const light = 0.58 + random() * 0.63;
      if (!m) return;
      batch.setMatrixAt(slot, m);
      batch.setColorAt(slot, paint(i % 6 ? 0xf0e4df : 0xc9d6ec, light));
      batch.include(slot++, box.copy(geometry.boundingBox!).applyMatrix4(m), m);
    });
    scene.add(batch);
    batches.push({ batch, x: ((key % 64) + 0.5) * size, z: (Math.floor(key / 64) + 0.5) * size });
  }
  return (x: number, z: number, walk: boolean) => {
    for (const { batch, x: X, z: Z } of batches)
      batch.visible =
        !walk ||
        Math.max(0, Math.abs(x - X) - size * 0.5) ** 2 + Math.max(0, Math.abs(z - Z) - size * 0.5) ** 2 <
          152 ** 2;
  };
}

/** The workshop, expedition and recovery call this same generator. It
 * consumes final terrain and never places or moves a gameplay object. */
export function raiseKilns(scene: T.Scene, world: MasterWorld) {
  const { layout, crystalSpace: space, surface } = world;
  if (!space) throw new Error('余烬脊缺少第一人称通行边界');
  const seed = layout.seed,
    map = layout.tileMap;
  const w = map.cols * map.tileSize,
    h = map.rows * map.tileSize;
  const rand = randomStream(seed ^ 0x29ba71),
    time = new T.Uniform(0);
  const margin = (x: number, z: number) => forestMargin(space, x, z);
  const lift = world.definition.grade === 'low' ? 0 : world.definition.grade === 'medium' ? .5 : 1;
  const dome = stormDeck(lift),
    drift = looseAsh(seed, lift);
  scene.add(dome, drift.cloud);
  const rock = fired('sediment', false, lift, !!surface),
    cut = fired('kiln');
  const bed = seat(scene, shore(w, h, margin, surface), rock, 'bed', 0, 0, 0, 1, 0, false);
  const clearance = habitatClearance(surface);
  const talus = gritField(scene, world, seed ^ 0x1da, rock, clearance);
  const weathering = bindSiteWear(surface, bed.geometry, rock, true);
  const works = buildWorks(scene, w, h, layout.spawnPoint, margin, seed, time, lift, surface);
  const flues = breath(scene, space.hollows, time, layout.spawnPoint,lift,surface);
  const strata = [scarp(91), scarp(283), scarp(1831), scarp(1912)];
  const sx = layout.spawnPoint.x,
    sz = layout.spawnPoint.y;
  let ordinal = 0;
  const heels: { x: number; z: number; size: number }[] = [];
  function fin(x: number, y: number, z: number, size: number, yaw: number, stretch: number) {
    heels.push({ x, z, size });
    const rootLift = terrainLift(surface,x,z), onRock = y > 0;
    y += rootLift;
    const m = seat(scene, strata[ordinal++ % strata.length]!, cut, 'scarp', x, y, z, size, yaw);
    m.scale.y *= stretch;
    m.updateMatrix();
    if (surface && onRock) {
      m.geometry = m.geometry.clone();
      drapeCrest(m, surface, rootLift);
    }
    const view = works.sights.get('scarp');
    if (!view || Math.hypot(x - sx, z - sz) / size < Math.hypot(view.x - sx, view.z - sz) / view.size)
      works.sights.set('scarp', { x, y, z, size, angle: yaw });
  }
  for (const mesh of world.meshes) {
    // Only use the shared subdivision of the native collision mesh. The
    // first projecting erosion lip starts above the player's full eye band.
    const g = forestRock(mesh);
    seat(scene, g, rock, mesh.spec.blocking ? 'shoulder' : 'fan', 0, 0, 0, 1, 0, !!mesh.spec.blocking);
    if (!mesh.spec.blocking) {
      drapeGeometry(g, surface, 0, 0, true);
      continue;
    }
    const pos = g.getAttribute('position');
    let summit = -1,
      x = 0,
      z = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) <= summit) continue;
      summit = pos.getY(i);
      x = pos.getX(i);
      z = pos.getZ(i);
    }
    drapeGeometry(g, surface, 0, 0, true);
    const crest = crownRock(scene, 'ridge', surface, mesh.spec, x, z, summit);
    if (summit > 36) {
      const cross = 0.91 + rand() * 0.3;
      const size = Math.min(1.27, mesh.spec.width / 108) * cross;
      const foot = Math.max(32.5 + size * 6.5, summit - 16);
      const yaw = -0.76 + rand() * 0.54, stretch = 0.68 + rand() * 0.63;
      if (crest) {
        heels.push({ x, z, size });
        if (!works.sights.has('scarp')) works.sights.set('scarp', {
          x, z, y: crest.position.y, size: crest.scale.x * .61, angle: crest.rotation.y,
        });
      } else fin(x, foot, z, size, yaw, stretch);
      works.vane(x + 3, summit - 6 + terrainLift(surface, x, z), z - 5, 0.89 + rand() * 0.28);
    }
  }
  // Crests beyond the edge can have deep undercuts. Even the broadest lip
  // and all dangling fragments remain outside the playable contour.
  for (let j = 0; j < 384; j++) {
    const x = rand() * (w + 281) - 141,
      z = rand() * (h + 281) - 141;
    const r = -margin(x, z);
    if (r < 61 || r > 139) continue;
    const size = Math.min((r - 4) / 101, 0.68 + rand() * 1.12);
    if (
      works.setback(x, z) < size * 42 ||
      heels.some((p) => Math.hypot(x - p.x, z - p.z) < 66 * (size + p.size))
    )
      continue;
    fin(x, 0, z, size, -0.68 + rand() * 0.48, 0.78 + rand() * 0.98);
  }
  // Embedded flakes follow wind streaks. Small fans sit below the foot
  // clearance. Taller outcrops are confined to the far bank.
  const keys = new Map<number, Clay>();
  for (let i = 0; i < (w * h) / 1655; i++) {
    const x = rand() * w,
      z = rand() * h;
    const d = margin(x, z);
    const high = d < -42 && d > -91;
    if (
      !high &&
      (d < -42 ||
        map.tiles[Math.floor(z / map.tileSize)]?.[Math.floor(x / map.tileSize)] !== TileType.FLOOR ||
        sin(x * 0.05 + sin(z * 0.08) + z * 0.04) + cos(z * 0.095 - x * 0.056) < 0.92)
    )
      continue;
    const id = Math.floor(x / 384) + Math.floor(z / 384) * 64;
    const a = -0.41 + rand() * 0.91;
    const u = 0.41 + rand() ** 1.58 * 0.82;
    // A fan scatters centres 16 by 5 units from its root. Draw rejected
    // fans into a temporary buffer so the rest of the vein stays in place.
    const hidden = !high && clearance && clearance(x, z) < 17 + 12 * u;
    const dst = hidden ? new Clay() : (keys.get(id) ?? new Clay());
    if (!hidden) keys.set(id, dst);
    if (high) {
      ledge(dst, rand, [x, 0, z], a, 36 * u, 21 * u, 19 * u, 7, 11);
    } else {
      if (rand() < 0.29) ledge(dst, rand, [x, 0, z], a, 11 * u, 5.1 * u, 3 * u, 3, 5);
      for (let j = 0; j < 7; j++) {
        const color = paint(j % 5 === 1 ? 0x987960 : j % 2 ? 0x542819 : 0x3c2a25, 0.5 + rand() * 0.69);
        const r = u * (1.8 + rand() * 6.9);
        shale(
          dst,
          rand,
          [x + rand() * 16, 0, z + rand() * 5],
          a + rand() * 0.61,
          r,
          r * 0.139,
          rand() * 0.15,
          color,
        );
      }
    }
  }
  keys.forEach((vein) => seat(scene, drapeGeometry(vein.geometry(), surface), cut, 'peel', 0, 0, 0, 1, 0, false));
  return {
    dome,
    drift,
    bed,
    sights: works.sights,
    hollowParts: flues.pieces,
    update(
      x: number, z: number, t: number, walkingCamera = false,
      preview?: Pick<RiftWeather, 'sky' | 'intensity'>,
    ) {
      weathering?.(t, preview);
      const edge = forestPressure(space, x, z);
      time.value = t;
      dome.material.uniforms.seconds!.value = t;
      dome.material.uniforms.fringe!.value = edge;
      if (walkingCamera) talus(x, z, walkingCamera);
      works.animate(t);
      flues.animate(t);
      drift.update(t, edge);
      return edge;
    },
  };
}
