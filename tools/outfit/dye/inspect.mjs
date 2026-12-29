/** Offline measurements on the packed workshop mesh. No sculptor input.
 * Coordinates in the drawings use the grip axis as X=0. Each frame is
 * [left, bottom, right, top], viewed from +Z, turning towards +X in degrees.
 * A tolerance is a limit in model units or a fraction of the named area.
 * The baseline is diagnostic only. Replacing it must never relax a limit. */
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';

export const tests = {
  iron_hammer_d1: [
    { name: '白桦柄木纹', kind: 'grain', material: 'wood', band: [0.285, 0.655], tolerance: 0.0003 },
    ...[0, 180].map((angle) => ({
      name: '锤颈铁箍 ' + angle + '°',
      kind: 'cover',
      angle,
      frame: [-0.057, 0.548, 0.057, 0.64],
      shell: 'steel',
      core: 'wood',
      tolerance: 0.00025,
    })),
    ...[-90, 90].map((angle) => ({
      name: '锤面与锤体 ' + angle + '°',
      kind: 'seat',
      angle,
      frame: [-0.152, 0.693, 0.152, 1.055],
      shell: 'steel',
      core: 'cast',
      depth: 0.3,
      tolerance: 0.0015,
    })),
    { name: '锚左上珠斑', kind: 'paint', frame: [-0.329, 0.91, -0.18, 1.034], pigment: 'nacre', area: 0.008 },
  ],
  crowbar_d4: [
    { name: '内弯副钩', kind: 'profile', frame: [-0.242, 1.065, -0.091, 1.19], area: 0.08, span: 0.32 },
    ...[0, 180].map((angle) => ({
      name: '红漆裂脉 ' + angle + '°',
      kind: 'paint',
      angle,
      frame: [-0.053, 0.3, 0.053, 0.784],
      pigment: 'vein',
      area: 0.022,
      span: 0.42,
      track: 0.18,
    })),
    { name: '弯头内层', kind: 'paint', frame: [-0.315, 1.093, 0.059, 1.402], pigment: 'nacre', area: 0.01 },
  ],
  cane_d4: [
    { name: '两处纺锤孔', kind: 'holes', frame: [-0.203, -0.51, 0.203, 0.789], count: 2, minArea: 0.004 },
    // Each lobe must be at least a tenth of the original .11 shaft
    // diameter, so a grazing ray through a decorative flute cannot count.
    {
      name: '腰部交叠的前后层',
      kind: 'layers',
      frame: [-0.069, 0.117, 0.069, 0.263],
      gap: 0.009,
      thickness: 0.011,
      area: 0.025,
      span: 0.1,
      track: 0.19,
    },
    { name: '乌木回折内层', kind: 'paint', frame: [-0.178, -0.44, 0.178, 0.71], pigment: 'nacre', area: 0.015 },
  ],
  telescopic_baton_d4: [
    ...[0.579, 0.869, 1.138].map((y, i) => ({
      name: '跨过第' + (i + 1) + '道套管接缝的卷脊',
      kind: 'bridge',
      frame: [-0.165, y - 0.04, 0.165, y + 0.04],
      materials: ['steel', 'cast', 'keen'],
      // From any one of these angles a raised lip must visibly pass the collar.
      angles: [0, 90, 180, -90],
      minWidth: 0.006,
    })),
    { name: '锥形壳孔', kind: 'holes', frame: [-0.22, 0.288, 0.22, 1.383], count: 2, minArea: 0.00065 },
    { name: '螺壳内层', kind: 'paint', frame: [-0.2, 0.315, 0.2, 1.348], pigment: 'nacre', area: 0.015 },
  ],
};

// The other three heads share the forged ends and neck, but the bloom
// has opened. Probe those apertures through the actual packed stock in checkWeapon.
for (const grade of [2, 3, 4])
  tests['iron_hammer_d' + grade] = tests.iron_hammer_d1.filter((rule) => rule.kind !== 'paint');

const visualReview = {
  iron_hammer_d1: '侧光转看端面接缝、锤颈背面与柄纹走向，核对锚纹和小珠斑。',
  crowbar_d4: '转看副钩根部回接、尖端曲率、双楔及悬牙净空，沿杆身核对裂脉分支。',
  cane_d4: '沿腰部追踪两条木槽的前后换位，检查孔壁、木纹与银套之间的过渡。',
  telescopic_baton_d4: '转看卷脊是否沿同一方向逐节收窄，检查套环、棒顶与握柄。',
};

// Deliberately support only the workshop writer's rigid, indexed GLB layout.
function readMesh(id, bytes) {
  const n = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + n));
  assert.equal(gltf.meshes.length, 1);
  assert.equal(gltf.meshes[0].name, id, '实物编号不匹配');
  const parts = gltf.meshes[0].primitives;
  const { POSITION, COLOR_0 } = parts[0].attributes;
  function data(index, type) {
    const a = gltf.accessors[index];
    assert(a && a.type === type, '缺少 ' + type + ' 属性');
    const view = gltf.bufferViews[a.bufferView];
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    assert(T && !view.byteStride && !a.sparse);
    return new T(
      bytes.buffer,
      bytes.byteOffset + 28 + n + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[type],
    );
  }
  const p = data(POSITION, 'VEC3'),
    c = data(COLOR_0, 'VEC4');
  const scale = c instanceof Float32Array ? 1 : 1 / (2 ** (8 * c.BYTES_PER_ELEMENT) - 1);
  assert(c.length / 4 === p.length / 3 && p.every(Number.isFinite) && c.every(Number.isFinite));
  const points = Array.from(
    { length: p.length / 3 },
    (_, i) => new Vector3(p[i * 3] + 0.08, p[i * 3 + 1], p[i * 3 + 2]),
  );
  const groups = parts.map((part) => {
    assert(part.attributes.POSITION === POSITION && part.attributes.COLOR_0 === COLOR_0);
    return { material: gltf.materials[part.material].name, indices: data(part.indices, 'SCALAR') };
  });
  return { points, groups, c, scale };
}

// Rasterize parallel rays, retaining ALL intersections. Sorting only a
// silhouette would miss paint hidden below the steel or behind the next rib.
function sample({ points, groups, c, scale }, [left, bottom, right, top], angle = 0) {
  const size = Math.max(right - left, top - bottom) / 192;
  const w = Math.ceil((right - left) / size),
    h = Math.ceil((top - bottom) / size);
  const rays = Array.from({ length: w * h }, () => []);
  const cos = Math.cos((angle * Math.PI) / 180),
    sin = Math.sin((angle * Math.PI) / 180);
  const coords = points.map(({ x, y, z }) => [
    (cos * x - sin * z - left) / size,
    (y - bottom) / size,
    sin * x + cos * z,
  ]);
  for (const { material, indices } of groups) {
    for (let k = 0; k < indices.length; k += 3) {
      const i = indices[k],
        j = indices[k + 1],
        l = indices[k + 2];
      const [ax, ay, az] = coords[i],
        [bx, by, bz] = coords[j],
        [cx, cy, cz] = coords[l];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        x1 = Math.min(w, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        y1 = Math.min(h, Math.ceil(Math.max(ay, by, cy)));
      if (x0 >= x1 || y0 >= y1) continue;
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-9) continue;
      const normal = new Vector3(
        (by - ay) * (cz - az) - (bz - az) * (cy - ay),
        (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
        d * size,
      ).normalize();
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const u = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / d;
          const v = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / d;
          const t = 1 - u - v;
          if (u < -1e-8 || v < -1e-8 || t < -1e-8) continue;
          const channel = (a) => scale * (u * c[4 * i + a] + v * c[4 * j + a] + t * c[4 * l + a]);
          rays[y * w + x].push({
            material,
            normal,
            depth: u * az + v * bz + t * cz,
            r: channel(0),
            g: channel(1),
            b: channel(2),
          });
        }
    }
  }
  for (const line of rays) line.sort((a, b) => b.depth - a.depth);
  return { w, h, size, rays };
}

// Treat a self-contained filament as a separate object only when all of
// its vertices lie within the specified band. Surface colour has no such part.
function grain({ groups, points }, { material, band, tolerance }) {
  const indices = groups.find((g) => g.material === material)?.indices;
  assert(indices, '缺少柄身材质');
  const parent = points.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < indices.length; i += 3) {
    parent[root(indices[i])] = root(indices[i + 1]);
    parent[root(indices[i + 2])] = root(indices[i + 1]);
  }
  const pieces = new Map();
  for (const i of indices) {
    const key = root(i);
    if (!pieces.has(key)) pieces.set(key, []);
    pieces.get(key).push(i);
  }
  const [lo, hi] = band;
  const body = [...pieces.values()]
    .filter((f) => f.some((i) => points[i].y < lo) && f.some((i) => points[i].y > hi))
    .flat();
  assert(body.length, '找不到贯穿木柄的主体');
  const ray = new Ray(),
    hit = new Vector3();
  const counts = { floating: 0, buried: 0, crossing: 0, coincident: 0 };
  for (const mesh of pieces.values()) {
    if (mesh.some((i) => points[i].y < lo || points[i].y > hi)) continue;
    let min = Infinity,
      max = -Infinity;
    const samplePoint = ({ x, y, z }) => {
      ray.origin.set(0, y, 0);
      ray.direction.set(x, 0, z).normalize();
      let radius = 0;
      for (let k = 0; k < body.length; k += 3)
        if (ray.intersectTriangle(points[body[k]], points[body[k + 1]], points[body[k + 2]], false, hit))
          radius = Math.max(radius, Math.hypot(hit.x, hit.z));
      const delta = Math.hypot(x, z) - radius;
      min = Math.min(min, delta);
      max = Math.max(max, delta);
    };
    for (const index of new Set(mesh)) samplePoint(points[index]);
    // A chord may disappear beneath the curved handle between its ends.
    const midpoint = new Vector3();
    for (let i = 0; i < mesh.length; i++) {
      const a = mesh[i],
        b = mesh[i % 3 === 2 ? i - 2 : i + 1];
      if (a < b) samplePoint(midpoint.lerpVectors(points[a], points[b], 0.5));
    }
    if (min > tolerance) counts.floating++;
    else if (max < -tolerance) counts.buried++;
    else if (min < -tolerance && max > tolerance) counts.crossing++;
    else counts.coincident++;
  }
  return { ...counts, ok: Object.values(counts).every((n) => !n) };
}

// Connected empty regions touching the frame boundary are exterior, not
// through-holes. For a bridge, erode each row by the minimum visible width.
function regions({ w, h, size }, mask, minWidth = 0) {
  if (minWidth) {
    let run = 0;
    for (let i = 0; i < mask.length; i++) {
      if (i % w === 0 || !mask[i]) run = 0;
      if (mask[i] && ++run * size < minWidth) mask[i] = 0;
    }
  }
  const islands = [];
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      const queue = [i];
      mask[i] = 0;
      let edge = false,
        low = h,
        high = -1,
        area = 0;
      while (queue.length) {
        const j = queue.pop(),
          x = j % w,
          y = Math.floor(j / w);
        edge ||= x === 0 || x === w - 1 || y === 0 || y === h - 1;
        low = Math.min(low, y);
        high = Math.max(high, y);
        area += size * size;
        for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
          if (mask[k]) {
            mask[k] = 0;
            queue.push(k);
          }
        }
      }
      islands.push({ edge, span: (high - low + 1) / h, area });
    }
  return islands;
}

function fit({ rays }, { kind, core, shell, depth = 0, tolerance }) {
  let exposed = 0,
    gap = 0,
    overlap = 0,
    coplanar = 0,
    absent = 0,
    joined = 0;
  for (const line of rays) {
    const base = line.find((p) => p.material === core && p.depth > depth);
    const cover = line.filter((p) => p.material === shell && p.depth > depth);
    if (kind === 'cover' ? !cover.length : !base && !cover.length) absent++;
    // A continuous end forged from one piece has no second surface.
    if (!base || !cover.length) continue;
    joined++;
    const delta = cover[0].depth - base.depth;
    if (Math.abs(delta) < 0.00008 && Math.abs(cover[0].normal.dot(base.normal)) > 0.99998) coplanar++;
    if (delta < -tolerance) exposed++;
    if (kind === 'seat') {
      const interfaceDepth = cover.at(-1).depth - base.depth;
      if (interfaceDepth > tolerance) gap++;
      if (interfaceDepth < -tolerance) overlap++;
    }
  }
  const limit = Math.max(2, rays.length * 0.002);
  return {
    samples: rays.length,
    joined,
    exposed,
    gap,
    overlap,
    coplanar,
    absent,
    ok: Math.max(exposed, gap, overlap, coplanar, absent) <= limit,
  };
}

function measure(mesh, rule) {
  if (rule.kind === 'grain') return grain(mesh, rule);
  if (rule.kind === 'bridge') {
    let collar = 0;
    const directions = rule.angles.filter((a) => {
      const view = sample(mesh, rule.frame, a);
      const mask = Uint8Array.from(view.rays, (line) => rule.materials.includes(line[0]?.material));
      collar += view.rays.filter((line) => line[0]?.material === 'bronzed').length;
      return regions(view, mask, rule.minWidth).some((r) => r.span === 1);
    });
    return { directions, collar, ok: directions.length > 0 && collar > 8 };
  }
  const view = sample(mesh, rule.frame, rule.angle);
  if (rule.kind === 'seat' || rule.kind === 'cover') return fit(view, rule);
  if (rule.kind === 'holes') {
    const holes = regions(
      view,
      Uint8Array.from(view.rays, (line) => !line.length),
    ).filter((r) => !r.edge && r.area >= rule.minArea).length;
    return { holes, ok: holes >= rule.count };
  }
  const { w, h, rays } = view;
  const mask = new Uint8Array(w * h);
  let n = 0,
    rows = 0;
  for (let y = 0; y < h; y++) {
    let width = 0;
    for (let x = 0; x < w; x++) {
      const line = rays[y * w + x];
      if (!line.length) continue;
      const { r, g, b } = line[0];
      if (rule.kind === 'paint') {
        // Linear vertex colours of the nearest surface only. Never count
        // grain, texture lighting, buried vertices or the background.
        const nacre = g > 0.012 && g > r * 1.12 && b > r * 1.03 && b > 0.55 * g;
        const pale = g > 0.135 && g > 0.55 * r && b > 0.37 * r;
        if (!nacre && !(rule.pigment === 'vein' && pale)) continue;
      } else if (rule.kind === 'layers') {
        const hits = line.filter((p, i) => !i || line[i - 1].depth - p.depth > 0.0001);
        if (
          hits.length < 4 ||
          hits[1].depth - hits[2].depth < rule.gap ||
          hits[0].depth - hits[1].depth < rule.thickness ||
          hits[2].depth - hits[3].depth < rule.thickness
        )
          continue;
      } else assert.equal(rule.kind, 'profile');
      mask[y * w + x] = 1;
      width++;
    }
    n += width;
    if (width >= 2) rows++;
  }
  const area = n / (w * h),
    span = rows / h;
  const track = Math.max(0, ...regions(view, mask).map((r) => r.span));
  return {
    area: +area.toFixed(4),
    span: +span.toFixed(4),
    track: +track.toFixed(4),
    ok: area >= rule.area && span >= (rule.span ?? 0) && track >= (rule.track ?? 0),
  };
}

export function inspectWeapon(id, bytes, baseline, spec) {
  const report = { errors: [], measurements: [], visualReview: visualReview[id] };
  try {
    assert(Array.isArray(spec?.tests) && spec.tests.length, '没有独立验收项');
    const candidate = readMesh(id, bytes);
    const reference = bytes === baseline ? candidate : readMesh(id, baseline);
    for (const rule of spec.tests) {
      const current = measure(candidate, rule);
      const prior = candidate === reference ? current : measure(reference, rule);
      report.measurements.push({ name: rule.name, current, prior });
      if (!current.ok) report.errors.push(rule.name + '未达到验收要求');
    }
  } catch (error) {
    report.errors.push(id + ' 检查失败，' + error.message);
  }
  return report;
}
