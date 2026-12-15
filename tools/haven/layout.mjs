// Coordinates are in metres. The same edges feed masonry, walking, camera and observation.
import { readFileSync, writeFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';
import assert from 'node:assert/strict';
function csv(name) {
  const [header, ...rows] = readFileSync('data/' + name + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/);
  const fields = header.split(',');
  return rows.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, fields.length, line);
    return Object.fromEntries(
      fields.map((key, i) => {
        const value = cells[i];
        if (['route', 'key', 'name', 'kind', 'landmark'].includes(key)) return [key, value];
        if (key.startsWith('approach') && !value) return [key, null];
        assert(value && Number.isFinite(+value), line);
        return [key, +value];
      }),
    );
  });
}
const walk = [],
  contours = { main: [], upper: [], 'west-ramp': [] },
  sight = [];
const vertices = csv('tide-house-floors');
for (const { route, x, y, z } of vertices) contours[route].push([x, y, z]);
// The two landing edges must coincide with the stair for their entire width.
for (const route of ['main', 'upper']) {
  const landing = vertices
    .filter((v) => v.route === route && v.landmark === 'landing')
    .map((v) => [v.x, v.y, v.z]);
  assert.equal(landing.length, 2);
  assert.deepEqual(
    landing.sort(),
    contours['west-ramp'].filter((p) => p[1] === landing[0][1]).sort(),
    route + ' stair seam',
  );
}
function wall(a, b, h, id = 0) {
  const up = ([x, y, z]) => [x, y + h, z];
  sight.push(...a, ...b, ...up(a), id, ...up(a), ...b, ...up(b), id);
}
for (const [route, ps] of Object.entries(contours)) {
  const faces = ShapeUtils.triangulateShape(
    ps.map(([x, , z]) => new Vector2(x, z)),
    [],
  );
  assert.equal(faces.length, ps.length - 2, route);
  for (const face of faces) {
    const points = face.map((i) => ps[i]);
    walk.push({ route, points });
    sight.push(...points.flat(), 0);
  }
  if (route !== 'main') ps.forEach((a, i) => wall(a, ps[(i + 1) % ps.length], -2.6));
}
const riftCut = vertices
  .filter((v) => v.route === 'main' && v.landmark === 'rift')
  .map(({ x, z }) => [x, z])
  .reverse();
assert.equal(riftCut.length, 6);
const stations = [],
  obstacles = [];
let rest;
for (const [i, o] of csv('tide-house').entries()) {
  const { key, name, x, y, z, yaw, kind, left, back, right, front, height, approachX, approachZ } = o;
  const id = i + 1,
    position = [x, y, z],
    bounds = [left, back, right, front];
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const world = ([u, v]) => [x + u * c + v * s, y, z - u * s + v * c];
  const points = (
    kind === 'circle'
      ? Array.from({ length: 24 }, (_, j) => [
          right * Math.cos((j * Math.PI) / 12),
          right * Math.sin((j * Math.PI) / 12),
        ])
      : [
          [left, back],
          [right, back],
          [right, front],
          [left, front],
        ]
  ).map(world);
  if (kind !== 'cut') {
    assert(left < right && front > back && height > 0, key);
    obstacles.push({ id: key, position, yaw, kind, bounds, height });
    points.forEach((a, j) => {
      const b = points[(j + 1) % points.length];
      wall(a, b, height, id);
      sight.push(a[0], y + height, a[2], b[0], y + height, b[2], x, y + height, z, id);
    });
  }
  if (approachX === null) continue;
  const approach = [approachX, y, approachZ];
  if (key === 'rest') {
    rest = { key, position, yaw, approach };
    continue;
  }
  const width = kind === 'cut' ? 25 : Math.round((26.5 * Math.hypot(right - left, front - back)) / 2);
  stations.push({
    id,
    key,
    name,
    position,
    yaw,
    approach,
    height,
    floor: y ? 'upper' : 'main',
    visualBounds: [-width, -Math.round(23 * height) - 8, width, 16],
    ...(kind === 'cut' ? { interaction: { perimeter: riftCut.map(([x, z]) => [x, 0, z]) } } : {}),
  });
}
assert(rest && stations.length === 6);
const data = {
  walk,
  contours,
  obstacles,
  stations,
  rest,
  riftCut,
  spawn: [3.8, 0, 3.8],
  footRadius: 0.22,
  camera: {
    width: 960,
    height: 640,
    origin: [478, 289],
    scale: 26.5,
    target: [0, 0, 0],
    direction: [19, 24, 30],
  },
};
const src =
  '// Generated from data/tide-house*.csv by node tools/haven/layout.mjs\nexport const LAST_LIGHT_DATA = ' +
  JSON.stringify(data, null, 2) +
  ';\nexport const LAST_LIGHT_OCCLUSION_BASE64 = "' +
  Buffer.from(new Float32Array(sight).buffer).toString('base64') +
  '";\n';
const path = 'src/generated/tide-layout.ts';
if (process.argv.includes('--check'))
  assert.equal(readFileSync(path, 'utf8'), src, 'Run node tools/haven/layout.mjs');
else writeFileSync(path, src);
