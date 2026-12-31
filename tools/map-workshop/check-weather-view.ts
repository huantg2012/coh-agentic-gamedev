import assert from 'node:assert/strict';
import * as T from 'three';
import { createWeather, weatherAt, weatherFloor } from '@/generation/world-study/rift-weather';
import { surfaceBlockCells, type RiftSurface } from '@/generation/world-study/rift-surface';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { RIFT_DISTRICTS } from '@/generated/rift-districts';
import { roofWeatherOrigin } from '@/dev/map-workshop/weather-spots';
import { precipitation } from '@/systems/crystal/precipitation';
import { fieldWeather } from '@/systems/crystal/field-weather';
import { baseFieldFog } from '@/systems/crystal/field-fog';
import { createKeeperLamp, setFieldLights, setKeeperLamp } from '@/systems/crystal/field-light';
import { lightBasin, setTideLight } from '@/systems/basin/tide';
import { lightKilns, setAshLight } from '@/systems/cinder/ash-sky';
import { rainContact } from '@/systems/crystal/rift-roof';
import { buildRiftStructures } from '@/systems/crystal/rift-structures';

// Preserve the first-person lamp before sharing it with the preview.
const lantern = createKeeperLamp();
assert.equal(lantern.color.getHex(), 0xffc581);
assert.deepEqual([lantern.intensity, lantern.distance, lantern.decay], [410, 144, 1.46]);
for (const yaw of [-Math.PI, -.3, 0, .25 * Math.PI, .5 * Math.PI]) {
  for (const [x, z, h, p, t, pulse] of [[14, 95, 0, 15, 0, 0], [233, 18, 46, 92, 33.43, .87]] as const) {
    setKeeperLamp(lantern, x, z, h, yaw, p, t, pulse);
    assert.deepEqual(lantern.position.toArray(), [
      x + 8 * Math.sin(yaw) + Math.cos(yaw) * 6, h + 21, z - 8 * Math.cos(yaw) + Math.sin(yaw) * 6,
    ]);
    assert.equal(lantern.intensity, (405 + 20 * Math.sin(t * 8) + 40 * pulse) * (1 - 0.007 * p));
  }
}

// Frozen first-person values before the workshop began sharing this rig.
// Each row is [sun colour, power, sky colour, ground colour, fill power].
const reference = {
  'crystal-fibre': [
    [0xffe8b9, 2.77, 0xb3cbcc, 0x937044, 1.26],
    [0x8ce6d7, 2.17, 0x99b6cc, 0x815855, 0.91],
    [0xc0abff, 2.17, 0xb1a1e2, 0x804d87, 0.91],
  ],
  'cinder-ridge': [
    [0xd4ddec, 2.5, 0xadc3e3, 0x83514a, 1.12],
    [0xffb475, 2.5, 0xadc3e3, 0x83514a, 1.12],
    [0xff7742, 2.12, 0x908398, 0xa43924, 0.96],
    [0xffcf9c, 2.54, 0xadc3e3, 0x83514a, 1.12],
  ],
  'ruptured-film': [
    [0xfff6da, 3.03, 0xbde6e5, 0x956874, 1.14],
    [0xa3e9ed, 2.56, 0xbde6e5, 0x956874, 1.14],
    [0x74b7ff, 2.17, 0x9fc0f4, 0xb92d56, 0.97],
    [0xfff2d9, 2.56, 0xbde6e5, 0x956874, 1.14],
  ],
} as const;
for (const { worldId } of RIFT_DISTRICTS) {
  const rows = reference[worldId];
  for (const [i, expected] of rows.entries()) {
    const grade = (['low', 'medium', 'severe'] as const)[i];
    const scene = new T.Scene(), key = new T.DirectionalLight();
    if (worldId === 'ruptured-film') lightBasin(scene, key, undefined, grade);
    else if (worldId === 'cinder-ridge') lightKilns(scene, key, undefined, grade);
    else {
      const ambient = new T.HemisphereLight();
      setFieldLights(key, ambient, worldId, grade!);
      scene.add(ambient);
    }
    const fill = scene.children[0] as T.HemisphereLight;
    assert.deepEqual([key.color.getHex(), key.intensity, fill.color.getHex(), fill.groundColor.getHex(), fill.intensity], expected);
    const fog = new T.FogExp2(0), reach = 212, edge = 0.75;
    if (worldId === 'ruptured-film') setTideLight(fog, key, 0, 0, reach, edge);
    else if (worldId === 'cinder-ridge') setAshLight(fog, key, 0, 0, reach, edge);
    else baseFieldFog(fog, worldId, reach, edge);
    assert.equal(fog.density, worldId === 'cinder-ridge'
      ? 0.38 / reach + edge * edge * 0.0037 : 0.49 / reach + edge * edge * 0.005);
    const rgb = worldId === 'cinder-ridge'
      ? [0.126 + 0.045 * edge, 0.103 - 0.022 * edge, 0.108 - 0.032 * edge]
      : worldId === 'ruptured-film'
        ? [0.118 + 0.024 * edge, 0.219 - 0.068 * edge, 0.211 - 0.045 * edge]
        : [0.029 + edge * 0.019, 0.063 + edge * 0.042, 0.077 + edge * 0.027];
    assert.deepEqual(fog.color.toArray(), rgb);
  }
}
console.log('三地九档正式主光、天光、地面反照色和基础雾，以及旧展厅灯光均与原值一致。');

const scene = new T.Scene();
const sun = new T.DirectionalLight(0xffffff, 2.5);
const sky = new T.HemisphereLight(0xedfaf1, 0x9fc0ee, 0.97);
const lamp = new T.PointLight(0xffffff, 405);
scene.add(sun, sky, lamp);
const width = 80;
const s = {
  unit: 8,
  cols: width,
  rows: width,
  heights: new Float32Array(width ** 2).fill(12),
  cover: new Float32Array(width ** 2),
  ceiling: new Float32Array(width ** 2),
  structures: [],
  decks: [
    {
      x: 463,
      y: 360,
      halfLength: 120,
      halfWidth: 45,
      axis: 'x',
      span: 48,
      rise: 46,
      thickness: 5,
      name: 'test',
    },
  ],
} as unknown as RiftSurface;
for (let i = 20; i < 45; i++) s.ceiling.fill(52, i * width + 20, i * width + 42);
const camera = new T.Vector3(300, 42, 300);
assert.equal(fieldWeather(scene, s), undefined);
for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film']) {
  const weather = createWeather(world, 'severe', 156);
  const view = fieldWeather(scene, { ...s, weather })!;
  const particles = scene.getObjectByName('rift/precipitation') as T.LineSegments;
  const geometry = particles.geometry;
  const verts = geometry.getAttribute('position');
  const peak = (150 - weather.cycle!.phase) * weather.cycle!.period * 10;
  function render(t: number, reduced = false) {
    const mist = new T.FogExp2(0x223344, 0.0035);
    view.update(camera, t, mist, reduced);
    const front = weatherAt(weather, t);
    assert.equal(sun.intensity, 2.5 * (0.22 + 0.012 * front.light));
    assert.equal(sky.intensity, 0.97 * (0.22 + 0.012 * front.light));
    assert.equal(lamp.intensity, 405);
    assert.equal(mist.density, 0.0035 * (0.62 + front.fog * 0.019));
    assert(particles.visible && geometry.drawRange.count > 0);
    const n = geometry.drawRange.count;
    let above = 0;
    for (let i = 0; i < n; i += 2) {
      const x = verts.getX(i),
        z = verts.getZ(i),
        h = weatherFloor(s, x, z);
      assert(verts.getY(i) + 0.0001 >= h);
      if (h > 12) above++;
    }
    assert(above > 0, 'sample must contain deck or rooftop drops');
    return verts.array.slice(0, n * 3);
  }
  const a = render(peak);
  assert.deepEqual(render(peak), a);
  const quiet = render(peak + weather.cycle!.period * 500);
  assert(quiet.length < a.length);
  assert(render(peak, true).length < a.length);
  assert.deepEqual(render(peak), a);
  let disposed = 0;
  geometry.addEventListener('dispose', () => disposed++);
  view.dispose();
  assert.equal(disposed, 1);
  assert.equal(scene.children.length, 3);
  assert.equal(sun.intensity, 2.5);
  assert.equal(sky.intensity, 0.97);

  // At the backup high angle even the lowest visible particles would float
  // above the roof if the preview volume was centred on the eye.
  const roof = { x: 240, y: 256 };
  const height = weatherFloor(s, roof.x, roof.y);
  const spot = {
    id: 'roof-sample',
    name: '高位屋顶',
    x: 248,
    y: 288,
    dx: -8,
    dy: -32,
    dz: -227,
    altitude: height + 227,
  };
  const origin = new T.Vector3(...roofWeatherOrigin(spot));
  const model = precipitation(scene, true);
  const sample = (scene.getObjectByName('rift/precipitation') as T.LineSegments).geometry;
  const vertices = sample.getAttribute('position');
  let gap = Infinity;
  for (let i = 0; i < 8; i++) {
    const t = peak + i * 117;
    model.update(weatherAt(weather, t), origin, t / 1000, s);
    for (let j = 0; j < sample.drawRange.count; j++) {
      const x = vertices.getX(j),
        z = vertices.getZ(j);
      if (Math.abs(roof.x - x) < 74 && Math.abs(roof.y - z) < 74) {
        gap = Math.min(gap, vertices.getY(j) - height);
      }
    }
  }
  assert(gap >= 0 && gap < (weather.sky === 'rain' ? 0.06 : 4), world + ': roof gap ' + gap);
  model.dispose();
}
console.log('雨、灰、晶雪在桥面与屋顶上方截断，光雾可复现，减弱动态和释放资源通过。');

// Verify both diagonals against the actual sloping mesh. Only this test
// casts rays. The field reads a single cell of the roof at an impact.
for (const { worldId, archetype } of RIFT_DISTRICTS) {
  const kit = facilityParts(createRiftRelief(worldId), archetype);
  for (const axis of ['x', 'y'] as const) {
    const roof = kit.roof({ x: 240, y: 272 }, axis, 'test', 96, 112);
    const field: RiftSurface = {
      ...s,
      structures: [roof],
      districts: { archetype, name: '', places: [], links: [] },
      heights: s.heights.map((h, i) => h + Math.sin(i * 0.41) + 0.42 * Math.cos(i * 1.37)),
      ceiling: new Float32Array(s.ceiling.length),
      weather: { ...createWeather(worldId, 'severe', 156), sky: 'rain' },
    };
    surfaceBlockCells(field, roof, (i) => { field.ceiling[i] = roof.bottom; });
    const meshes = buildRiftStructures(field);
    const down = new T.Vector3(0, -1, 0);
    for (const [dx, dz] of [[0, 4], [-18.3, -12.2], [17.2, 9.6], [23.4, 14.8]] as const) {
      const x = roof.x + dx, z = roof.y + dz;
      const proxy = weatherFloor(field, x, z);
      const contact = rainContact(field, x, x, z, proxy, proxy);
      assert(contact !== undefined && contact < proxy);
      const ray = new T.Raycaster(new T.Vector3(x, contact + 0.2, z), down, 0, 0.21);
      assert(
        ray.intersectObjects(meshes, false).some(h => Math.abs(h.distance - 0.2) < 0.001),
        worldId + ' impact did not land on the roof sheet',
      );
    }
    const edge = roof.x + roof.sizeX / 2;
    const inside = weatherFloor(field, edge - 2, roof.y);
    const outside = weatherFloor(field, edge + 2, roof.y);
    assert.equal(rainContact(field, edge - 2, edge + 2, roof.y, inside, outside), undefined);
    assert.equal(rainContact(field, edge + 2, edge - 2, roof.y, outside, inside), undefined);
    for (const m of meshes) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    }

    // Production rain, both wind directions. Inspect the actual split
    // between each descending streak and its short upward splash.
    const rain = precipitation(scene);
    const g = (scene.getObjectByName('rift/precipitation') as T.LineSegments).geometry;
    const p = g.getAttribute('position');
    let roofs = 0, crossings = 0, ground = 0;
    for (let i = 0; i < 12; i++) {
      const front = { ...weatherAt(field.weather!, i * 137), intensity: 100, wind: i % 2 ? 145 : -145 };
      rain.update(front, camera, i * 0.137, field, 384);
      for (let k = 0; k < g.drawRange.count; k += 2) {
        const drop = p.getY(k) - p.getY(k + 1);
        if (drop > 0.05) {
          // At this wind speed even the slowest drop travels less than
          // 0.8 units sideways for each unit of descent.
          assert(Math.abs(p.getX(k + 1) - p.getX(k)) < drop * 0.81, 'streak stretched along a lip');
        }
        if (drop > -0.6) continue;
        const x = p.getX(k), z = p.getZ(k);
        const first = weatherFloor(field, p.getX(k - 2), z);
        const end = weatherFloor(field, x, z);
        assert(Math.abs(first - end) <= 5.001, 'splash projected beyond a lip');
        const contact = rainContact(field, p.getX(k - 2), x, z, first, end);
        assert(contact !== undefined && Math.abs(p.getY(k) - contact - 0.05) < 0.001, 'detached splash');
        if (field.ceiling[Math.floor(z / field.unit) * width + Math.floor(x / field.unit)]) roofs++;
        else if (end > 15) crossings++;
        else ground++;
      }
    }
    assert(roofs && crossings && ground, worldId + ' missing splash samples');
    rain.dispose();
  }
}
console.log('三地屋面与两种朝向已逐点核对。强横风下的屋面、桥面与地面水花均有支撑。');

// Cut out the ground under an identical storm. The falling segments
// must survive intact. Only their rebounds lose support.
{
  const weather = { ...createWeather('ruptured-film', 'severe', 156), sky: 'rain' as const };
  const { cycle, ...legacy } = weather;
  assert(cycle);
  const open = { ...s, weather, decks: [], ceiling: new Float32Array(s.ceiling.length) };
  const hole = { ...open, cover: new Float32Array(s.cover.length).fill(Infinity) };
  const rain = precipitation(scene);
  const g = (scene.getObjectByName('rift/precipitation') as T.LineSegments).geometry;
  const p = g.getAttribute('position');
  function sample(field: RiftSurface) {
    rain.update({ ...weatherAt(field.weather!, 1300), intensity: 100 }, camera, 1.3, field, 128);
    const flight: number[] = [];
    let splashes = 0;
    for (let k = 0; k < g.drawRange.count; k += 2) {
      if (p.getY(k + 1) - p.getY(k) > 0.6) splashes++;
      else flight.push(p.getX(k), p.getY(k), p.getZ(k), p.getX(k + 1), p.getY(k + 1), p.getZ(k + 1));
    }
    return { flight, splashes };
  }
  const dry = sample(open), empty = sample(hole);
  assert(dry.splashes > 0 && dry.flight.length > 0);
  assert.equal(empty.splashes, 0);
  assert.deepEqual(empty.flight, dry.flight);
  assert.deepEqual(sample({ ...hole, weather: legacy }), sample({ ...open, weather: legacy }));
  const bridge = { ...hole, decks: s.decks };
  const height = weatherFloor(bridge, 463, 360);
  assert.equal(rainContact(bridge, 463, 463, 360, height, height), height);
  rain.dispose();
}
console.log('空洞保留飞行雨线，取消无支撑的反弹。桥面和旧天气回放保持原状。');

// A half turn of the terrain around its centre reverses the row-major
// height buffer. The same point on the turned cargo must then have the
// same elevation as on the original mesh, even on uneven ground.
for (const { worldId, archetype } of RIFT_DISTRICTS) {
  const kit = facilityParts(createRiftRelief(worldId), archetype);
  for (const wide of [true, false]) {
    const mid = width * s.unit / 2;
    const rack = kit.supply({ x: mid, y: mid, sizeX: wide ? 48 : 16, sizeY: wide ? 16 : 48 }, 'stock');
    const flat: RiftSurface = {
      ...s, decks: [], structures: [rack], districts: { archetype, name: '', places: [], links: [] },
      cover: new Float32Array(s.cover.length), ceiling: new Float32Array(s.ceiling.length),
    };
    surfaceBlockCells(flat, rack, (i) => { flat.cover[i] = rack.height; });
    const point = (u: number, v: number) => [mid + (wide ? u : -v), mid + (wide ? v : u)] as const;
    function hit(field: RiftSurface, x: number, z: number) {
      const top = weatherFloor(field, x, z);
      return rainContact(field, x, x, z, top, top);
    }
    if (archetype === 'ridge') {
      assert.equal(hit(flat, mid, mid), undefined);
      continue;
    }
    const grove = archetype === 'grove';
    const u = grove ? -12 : 10;
    const level = hit(flat, ...point(u, 0));
    assert(level !== undefined && Math.abs(level - (12 + rack.height - (grove ? 0.43 : 0.95))) < 1e-10);
    assert.equal(hit(flat, ...point(10, 2)), undefined, 'sacks and plank gaps have no continuous support');
    const field = { ...flat, heights: s.heights.map((h, i) => h + Math.sin(i * 0.18)) };
    const reversed = { ...rack, reversed: true as const };
    const turned = { ...field, structures: [reversed], heights: field.heights.slice().reverse() };
    const meshes = buildRiftStructures(field);
    for (const [a, b] of [[u, 0.9], [u - 1.3, -0.8], [grove ? -2 : -9, 3.7]] as const) {
      const [x, z] = point(a, b);
      const y = hit(field, x, z);
      assert(y !== undefined);
      const rotatedY = hit(turned, ...point(-a, -b));
      assert(rotatedY !== undefined && Math.abs(rotatedY - y) < 1e-10);
      const ray = new T.Raycaster(new T.Vector3(x, y + 0.2, z), new T.Vector3(0, -1, 0), 0, 0.21);
      assert(ray.intersectObjects(meshes, false).some(h => Math.abs(h.distance - 0.2) < 0.001));
    }
    for (const m of meshes) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    }
  }
}
console.log('补给箱盖和舱板按实际顶面反弹，正反方向与横纵摆放一致。炭块、袋口和板缝不画悬空水花。');
