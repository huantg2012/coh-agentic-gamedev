/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-effects.mjs
 * Check the transforms sent to Three on a continuous slope crossed by a raised
 * deck. Exercise both heights at the same XY, and cover the legacy flat case. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { floorHeight } from '@/generation/world-study/rift-surface';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { createVolumePresenceFrame, updateVolumePresenceFrame } from '@/systems/volume-presence';
import { Fractures } from '@/systems/crystal/fracture';
import { Colonies } from '@/systems/crystal/colonies';
import { FieldPowers } from '@/systems/outfit/field-powers';
import { strikeMark } from '@/systems/rift-sky/strikes';

const centre = { x: 260, y: 260 };
const surface = {
  cols: 80, rows: 80, unit: 8,
  heights: Float32Array.from({length: 80 * 80}, (_, i) => -54 + i % 80 * 1.2 + Math.floor(i / 80) * .325),
  decks: [{axis:'x', ...centre, span:64, rise:48, halfWidth:25, halfLength:150}],
};
const matrix = new T.Matrix4();
const v = new T.Vector3();
const near = (a, b, tag) => assert(Math.abs(a - b) < .0001, tag + ' · ' + a + ' / ' + b);

function checkEffects(terrain, layer) {
  const floorAt = (x, y, level = 0) => floorHeight(terrain, x, y, level);
  for (const rules of RIFT_TITANS) {
    const scene = new T.Scene();
    const show = strikeMark(scene, {rules, exposed: () => true}, 0, terrain);
    const mark = {...centre, layer, dueMs: 1100, yaw: 1.215};
    show(mark, 200);
    const root = scene.children[0], mesh = root.children[0];
    const pos = mesh.geometry.attributes.position;
    const mask = mesh.material.uniforms.exposureMap.value;
    const version = mask.version;
    show(mark, 1380);
    assert.equal(mask.version, version, 'Do not repaint the same telegraph on every frame');
    scene.updateMatrixWorld(true);
    if (terrain) assert(pos.count > 500);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      near(v.y, .94 + floorAt(v.x, v.z, layer), rules.kind + ' mark');
    }
    for (const child of root.children) {
      const attr = child.geometry.attributes.startPoint;
      if (!attr) continue;
      for (let i = 0; i < attr.count; i++) {
        v.fromBufferAttribute(attr, i).applyMatrix4(root.matrixWorld);
        near(v.y, 1 + floorAt(v.x, v.z, layer), rules.kind + ' spray');
      }
    }
  }

  const scene = new T.Scene();
  const fragments = new Fractures(scene, undefined, 1, undefined, {floorAt});
  const death = {kind:'enemy-death', sequence:1, elapsedMs:500, id:'test', position:{...centre, layer}};
  fragments.update({elapsedMs:2750, events:[death]}, () => 1);
  const batch = scene.children[0];
  assert.equal(batch.count, 72);
  for (let i = 0; i < batch.count; i++) {
    batch.getMatrixAt(i, matrix);
    const a = matrix.elements;
    near(a[13], .08 + floorAt(a[12], a[14], layer), 'landed fragment');
  }
  const view = new FieldPowers(scene, p => {
    assert.equal(p.layer, layer);
    return 1;
  }, undefined, terrain);
  const frame = createPresentationFrame();
  frame.tools.powers.push({id:'test', model:'probe', family:'survey', point:centre, layer,
    durationMs:2000, remainingMs:1450, radius:24});
  view.update(frame);
  const ripple = scene.getObjectByName('潮痕');
  assert.equal(ripple.count, 64);
  for (let i = 0; i < ripple.count; i++) {
    ripple.getMatrixAt(i, matrix);
    const a = matrix.elements;
    near(a[13], 2.3 + floorAt(a[12], a[14], layer), 'survey');
  }
  view.dispose();
}

function checkColony(row) {
  const floorAt = (x, y) => floorHeight(surface, x, y);
  const scene = new T.Scene(), volume = createVolumePresenceFrame(), frame = createPresentationFrame();
  const id = row.id;
  const hosts = {
    getSubjects: () => [{id, position:centre}],
    getToolVisualControl: () => null,
    getColonyTiles: () => [centre],
    getVolumePresenceFrame: () => row.kind === 'volume' ? volume : null,
  };
  const context = {crystal:{surface, floorAt, range:() => 700, hosts}, visibilityAt:() => 1};
  const colonies = new Colonies(scene, context, {[id]:row}, 'low', false);
  const [mat, tissue] = scene.children;
  for (const t of [1100, 1300, 2200]) {
    if (row.kind === 'volume') updateVolumePresenceFrame(volume, {
      substrate:row.substrate, coverage:'wide', elapsedMs:t, rect:{x:200,y:200,w:112,h:92}, active:true, crystal:true,
    });
    colonies.update(frame, t / 1000);
    assert(tissue.count > 0);
    const motion = tissue.geometry.attributes.motion;
    for (let i = 0; i < tissue.count; i++) {
      tissue.getMatrixAt(i, matrix);
      near(motion.getZ(i), floorAt(matrix.elements[12], matrix.elements[14]), id + ' root');
    }
    const u = mat.material.uniforms;
    if (row.kind === 'volume') {
      const {width, height, data} = u.field.value.image;
      assert.equal(data.length, width * height * 2);
      const span = u.span.value.y - u.plumeHeight.value;
      assert(span > 0);
      for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
        const h = u.lo.value.y - 3 + span * data[2 * (j * width + i) + 1] / 255;
        const ref = floorAt(200 + (i + .5) * 112 / width, 200 + (j + .5) * 92 / height);
        assert(Math.abs(ref - h) <= span / 510 + .0001, 'height quantization');
      }
    } else assert.equal(u.levels.value.image.data, surface.heights);
  }
  colonies.dispose();
}

checkEffects(undefined, 0);
checkEffects(surface, 0);
checkEffects(surface, 1);
for (const row of CRYSTAL_FAUNA) if (row.kind === 'volume' || row.kind === 'paint') checkColony(row);
console.log('Flat, sloped and bridge telegraphs, spray, landed fragments, survey, colonies and mist passed.');
