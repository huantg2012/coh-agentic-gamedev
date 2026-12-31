/** node --import tsx tools/map-workshop/check-preview-field.mjs
 * Isolated material lifecycle. Run check-weather-browser.mjs with
 * PANEL_ONLY=1 for the actual GLSL compilation and fixed cameras. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { createFieldLook } from '../../src/dev/map-workshop/preview-field.ts';
import { groundRain } from '../../src/systems/crystal/forest.ts';

const climate = {
  sky: 'rain', intensity: 60, light: 72, fog: 28, wind: 12,
  cycle: { period: 20, phase: 0, swing: 30, mask: 12 },
};
const { cycle, ...constant } = climate;
assert.equal(groundRain(), undefined);
assert.equal(groundRain({ weather: constant }), undefined);
const run = groundRain({
  weather: climate, structures: [],
  decks: [
    { x: 44, y: 120, axis: 'x', halfLength: 144, halfWidth: 32 },
    { x: 128, y: 24, axis: 'y', halfLength: 144, halfWidth: 32 },
  ],
});
assert.deepEqual(run.covers.map(b => b.toArray()), [[44, 120, 144, 32], [128, 24, 32, 144]]);
for (const [time, expected] of [[0, .3], [cycle.period/2, .9], [cycle.period, .3]]) {
  run.update(time);
  assert.equal(run.amount.value, expected);
}

const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
const signatures = new Set();
for (const world of worlds) {
  const scene = new T.Scene();
  const camera = new T.Vector3(4, 76, 4);
  const fog = new T.FogExp2();
  const sun = new T.DirectionalLight();
  const ambient = new T.HemisphereLight();
  const sample = (y) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute([4, y, 4, 12, y, 4, 4, y, 12], 3));
    return new T.Mesh(geometry, new T.MeshLambertMaterial());
  };
  const land = { bed: sample(44), edges: sample(-120), rocks: [sample(51)] };
  const pieces = [land.bed, land.edges, ...land.rocks];
  const initial = pieces.map((m) => m.material);
  const surface = {
    cols: 2, rows: 2, unit: 8,
    heights: Float32Array.of(44, 44, 44, 44),
    ceiling: Float32Array.of(0, 42, 0, 0),
    structures: [{ kind: 'roof', x: 12, y: 4, sizeX: 8, sizeY: 8 }],
    weather: { ...climate, sky: 'snow' },
    decks: [],
  };
  scene.add(...pieces);
  let surveyDisposals = 0;
  for (const item of [...initial, ...pieces.map((m) => m.geometry)])
    item.addEventListener('dispose', () => surveyDisposals++);
  const look = createFieldLook(scene, { world, grade: 'low' }, surface, land);
  const dome = scene.children.at(-1);
  assert.equal(dome.visible, false);
  assert.equal(dome.material.depthWrite, false);
  assert.equal(dome.castShadow, false);
  assert.match(dome.material.vertexShader, /gl_Position.z=gl_Position.w/);
  assert.equal(dome.material.fragmentShader.match(/colorspace_fragment/g).length, 1);
  const original = land.bed.geometry.getAttribute('position');
  look.setVisible(true);
  assert.equal(dome.visible, true);
  assert.deepEqual([...land.bed.geometry.getAttribute('openSky').array], [1, 0, 1]);
  assert.deepEqual([...land.bed.geometry.getAttribute('reliefHeight').array], [0, 0, 0]);
  assert.deepEqual([...land.rocks[0].geometry.getAttribute('reliefHeight').array], [7, 7, 7]);
  const close = pieces.map((m) => m.material);
  const compiled = [...new Set(close)].map((material) => {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader, null);
    assert.match(shader.fragmentShader, /gl_FragColor.a=1\.;/);
    assert.match(shader.fragmentShader, /uniform vec3 exposureCoat/);
    assert.match(shader.vertexShader, /attribute float reliefHeight/);
    return shader;
  });
  signatures.add(compiled[0].fragmentShader);
  const frame = (sky, intensity, light) =>
    look.update(camera, 4, { sky, intensity, light, fog: 33 }, fog, sun, ambient);
  const coat = compiled[0].uniforms.exposureCoat.value;
  const rain = compiled[0].uniforms.fordRain;
  if (world === 'crystal-fibre') {
    assert(rain);
    assert.deepEqual(compiled[0].uniforms.fordCovers.value[0].toArray(), [12, 4, 4, 4]);
  } else assert(!rain);
  const advance = (sky, values) => {
    frame(sky, 50, 64);
    assert.deepEqual(coat.toArray(), values);
    if (rain) assert.equal(rain.value, values[0]);
    assert.deepEqual(dome.position, camera);
    for (let i = 0; i < pieces.length; i++) assert.equal(pieces[i].material, close[i]);
  };
  advance('rain', [.5, 0, 0]);
  advance('snow', [0, .5, 0]);
  advance('ash', [0, 0, .5]);
  const bright = sun.intensity;
  frame('clear', 0, 8);
  assert(sun.intensity < bright);
  assert.deepEqual(coat.toArray(), [0, 0, 0]);
  look.setVisible(false);
  assert.equal(dome.visible, false);
  for (let i = 0; i < pieces.length; i++) assert.equal(pieces[i].material, initial[i]);
  look.setVisible(true);
  assert.equal(land.bed.geometry.getAttribute('position'), original);
  const owned = new Set([...close, dome.material, dome.geometry]);
  let count = 0;
  for (const asset of owned) asset.addEventListener('dispose', () => count++);
  look.dispose();
  assert.equal(count, owned.size);
  assert.equal(scene.children.length, pieces.length);
  assert.equal(surveyDisposals, 0);
  for (let i = 0; i < pieces.length; i++) assert.equal(pieces[i].material, initial[i]);
  surface.ceiling.fill(0);
  surface.structures = [];
  const rebuilt = createFieldLook(scene, { world, grade: 'severe' }, surface, land);
  rebuilt.setVisible(true);
  assert.deepEqual([...land.bed.geometry.getAttribute('openSky').array], [1, 1, 1]);
  assert.notEqual(land.bed.material, close[0]);
  if (rain) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    land.bed.material.onBeforeCompile(shader, null);
    assert(!shader.uniforms.fordCovers);
    assert.notEqual(shader.uniforms.fordRain, rain);
  }
  rebuilt.dispose();
  for (const m of pieces) {
    m.material.dispose();
    m.geometry.dispose();
  }
}
assert.equal(signatures.size, 3);
console.log('已核对三地材质、地形高度、遮蔽变化、天气切换、量测视图还原与资源释放。');
