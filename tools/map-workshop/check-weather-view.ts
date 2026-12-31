import assert from 'node:assert/strict';
import * as T from 'three';
import { createWeather, weatherAt, weatherFloor } from '@/generation/world-study/rift-weather';
import { type RiftSurface } from '@/generation/world-study/rift-surface';
import { roofWeatherOrigin } from '@/dev/map-workshop/weather-spots';
import { precipitation } from '@/systems/crystal/precipitation';
import { fieldWeather } from '@/systems/crystal/field-weather';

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
