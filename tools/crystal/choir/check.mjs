/**
 * Test the production GLB with Three in an isolated tab. No game server,
 * dev session, gallery, cookies or save data are accessed by this script.
 */
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve, sep } from 'node:path';

const here = process.argv[2];
if (!here) throw new Error('Usage: node tools/crystal/choir/check.mjs <output-directory> [stem]');
const dir = resolve(here);
const stem = process.argv[3] || 'final';
const glbPath = join(dir, stem + '.glb');
const libRoot = resolve(dirname(createRequire(import.meta.url).resolve('three')), '..');

async function gltf(name) {
  const bytes = await readFile(join(dir, name + '.glb'));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
}

if (stem === 'final') {
  const [body, rig, cloth, gear] = await Promise.all(['body', 'rig', 'cloth', 'gear'].map(gltf));
  assert.ok(!body.skins);
  assert.equal(body.materials[0].name, 'Clay');
  assert.equal(rig.materials[0].name, 'Clay');
  assert.ok(rig.skins[0].joints.length >= 53);
  assert.ok(cloth.materials.some(m => m.name === 'Vestment'));
  for (const tag of ['Nacre', 'Chain', 'Mineral']) {
    assert.ok(gear.materials.some(m => m.name === tag), tag + ' missing from gear');
  }
  assert.ok((await stat(join(dir, stem + '.blend'))).size > 0);
}
const raw = await gltf(stem);
assert.equal(raw.nodes.length, new Set(raw.nodes.map(o => o.name)).size);
assert.equal(raw.meshes.length, 4);
assert.ok(raw.images.length >= 12 && raw.images.every(i => i.bufferView !== undefined));
assert.ok(raw.materials.length <= 30);
assert.ok(raw.materials.some(m => m.name === 'ChoirPearl' && m.emissiveFactor[0] > 0));

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://choir.invalid') return route.abort();
    if (url.pathname === '/model.glb') {
      return route.fulfill({ path: glbPath, contentType: 'model/gltf-binary' });
    }
    if (url.pathname.startsWith('/lib/')) {
      const path = resolve(libRoot, url.pathname.slice(5));
      if (path.startsWith(libRoot + sep) && path.endsWith('.js')) {
        return route.fulfill({ path, contentType: 'text/javascript' });
      }
    }
    if (url.pathname !== '/') return route.abort();
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><link rel="icon" href="data:,">
        <script type="importmap">{"imports":{"three":"/lib/build/three.module.js",
          "three/addons/":"/lib/examples/jsm/"}}</script>`,
    });
  });
  await page.goto('http://choir.invalid/');
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { clone } = await import('three/addons/utils/SkeletonUtils.js');
    const gltf = await new GLTFLoader().loadAsync('/model.glb');
    const scene = clone(gltf.scene);
    const mixer = new T.AnimationMixer(scene);
    const sample = new T.Vector3();
    const joints = new Map();
    const crystals = {};
    const lowVertices = [];
    let baseTriangles = 0;
    let low = Infinity;
    let highest = -Infinity;

    function ensure(condition, note) {
      if (!condition) throw new Error(note);
    }
    function supportSurfaces() {
      const faces = new Map();
      const allowed = new Set(['Skin', 'Fossil', 'Bone', 'Ivory', 'Cavity']);
      scene.traverse(mesh => {
        if (!mesh.isMesh || !allowed.has(mesh.material.name)) return;
        const { position, skinIndex } = mesh.geometry.attributes;
        const vertices = Array.from({ length: position.count }, (_, i) =>
          new T.Vector3().fromBufferAttribute(position, i));
        const ids = mesh.geometry.index.array;
        for (let i = 0; i < ids.length; i += 3) {
          const anchor = mesh.material.name === 'Skin'
            ? 'Skin' : mesh.skeleton.bones[skinIndex.getX(ids[i])].name;
          if (!faces.has(anchor)) faces.set(anchor, []);
          const a = vertices[ids[i]], b = vertices[ids[i + 1]], c = vertices[ids[i + 2]];
          const box = new T.Box3().expandByPoint(a).expandByPoint(b).expandByPoint(c);
          faces.get(anchor).push({ a, b, c, box });
        }
      });
      return faces;
    }
    const surfaces = supportSurfaces();

    function bodies(mesh) {
      // Reconnect split tangents and hard facet normals by identical position.
      const geometry = mesh.geometry;
      const position = geometry.getAttribute('position');
      const same = new Map();
      const parent = Array.from({ length: position.count }, (_, i) => i);
      function root(i) {
        while (parent[i] !== i) i = parent[i] = parent[parent[i]];
        return i;
      }
      for (let i = 0; i < position.count; i++) {
        const key = sample.fromBufferAttribute(position, i).toArray().join('|');
        if (same.has(key)) parent[i] = same.get(key);
        else same.set(key, i);
      }
      const indices = geometry.index.array;
      for (let i = 0; i < indices.length; i += 3) {
        parent[root(indices[i + 1])] = root(indices[i]);
        parent[root(indices[i + 2])] = root(indices[i]);
      }
      const groups = new Map();
      for (let i = 0; i < indices.length; i += 3) {
        const k = root(indices[i]);
        if (!groups.has(k)) groups.set(k, new Set());
        for (let j = 0; j < 3; j++) groups.get(k).add(same.get(
          sample.fromBufferAttribute(position, indices[i + j]).toArray().join('|')));
      }
      // The author's root has V < 0 before glTF's vertical UV flip. A ray from
      // each edge of that basal ring ends at the matching vertex on the next
      // bevel, never on the tip. Require intersections with the correct pipe,
      // dorsal shell or the visible forearm skin. Other crystals do not count.
      const contacts = [];
      const sockets = {};
      const { uv, skinIndex } = geometry.attributes;
      for (const [component, members] of groups) {
        const bone = mesh.skeleton.bones[skinIndex.getX(component)].name;
        const hull = surfaces.get(bone.startsWith('Forearm') ? 'Skin' : bone);
        ensure(hull, 'No supporting material for ' + bone);
        const points = [...members].map(i => ({
          p: new T.Vector3().fromBufferAttribute(position, i),
          u: uv.getX(i), v: uv.getY(i),
        }));
        const bounds = new T.Box3().setFromPoints(points.map(o => o.p));
        const nearby = hull.filter(f => f.box.intersectsBox(bounds));
        const roots = points.filter(o => o.v > 1.2);
        ensure(roots.length === 12, 'Invalid six-sided bevel on ' + bone);
        let hits = 0;
        for (const corner of roots) {
          const rail = points.filter(o => Math.abs(o.u - corner.u) < .0001 && o.v > .4)
            .sort((a, b) => b.v - a.v);
          ensure(rail.length === 3, 'Invalid basal rail on ' + bone);
          for (let i = 1; i < rail.length; i++) {
            const start = rail[i - 1].p;
            const delta = new T.Vector3().subVectors(rail[i].p, start);
            const max = delta.lengthSq();
            const ray = new T.Ray(start, delta.normalize());
            if (nearby.some(({ a, b, c }) => ray.intersectTriangle(a, b, c, false, sample)
              && sample.distanceToSquared(start) < max)) {
              hits++;
              break;
            }
          }
        }
        contacts.push(hits);
        sockets[bone] ??= [];
        sockets[bone].push(hits);
      }
      const count = groups.size;
      ensure(count === mesh.userData.crystalCount, 'Incorrect extras.crystalCount on ' + mesh.name);
      return { count, embedded: contacts.filter(h => h >= 3).length,
        minimumRails: Math.min(...contacts), sockets };
    }

    scene.traverse(node => {
      if (node.isBone) joints.set(node.name, node);
      if (!node.isMesh) return;
      ensure(node.isSkinnedMesh, 'Missing skin on ' + node.name);
      const { geometry, material } = node;
      const position = geometry.getAttribute('position');
      for (const [label, attr] of Object.entries(geometry.attributes)) {
        ensure(attr.array.every(Number.isFinite), 'Invalid ' + label + ' in ' + node.name);
      }
      if (node.name.startsWith('Crystal')) {
        crystals[node.name] = { ...bodies(node), triangles: geometry.index.count / 3 };
      } else baseTriangles += geometry.index.count / 3;
      const legs = ['Skin', 'Claw'].includes(material.name);
      const ids = [];
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        if (y < .4) ids.push(i);
        low = Math.min(low, y);
        highest = Math.max(highest, y);
      }
      if (ids.length) lowVertices.push({ node, ids, position, legs });
      if (material.map) ensure(material.map.image.width > 0, 'Missing map for ' + material.name);
    });
    for (const name of ['Mask', 'Eye', 'FootL', 'FootR', 'RightValve', 'PalmR', 'Chime1', 'Resonator10']) {
      ensure(joints.has(name), 'Missing ' + name);
      ensure(joints.get(name) !== gltf.scene.getObjectByName(name), 'Shared pose on ' + name);
    }
    const edge = {};
    const extremes = {};
    for (const clip of gltf.animations) {
      mixer.stopAllAction();
      const action = mixer.clipAction(clip);
      action.clampWhenFinished = true;
      action.setLoop(T.LoopOnce, 1).reset().play();
      const count = Math.round(clip.duration * 30);
      const out = {
        duration: clip.duration, below: 0, support: 0, lowestHem: Infinity,
        liftL: 0, liftR: 0, slide: 0,
        stride: 0, bell: 0, fingers: 0, mask: 0,
      };
      const footTrace = [];
      let firstBell, firstFinger, firstMask;
      for (let i = 0; i <= count; i++) {
        action.time = clip.duration * (i / count);
        mixer.update(0);
        scene.updateMatrixWorld(true);
        const bell = joints.get('Pendulum2').getWorldQuaternion(new T.Quaternion());
        const finger = joints.get('IndexR2').quaternion;
        const mask = joints.get('Mask').getWorldPosition(new T.Vector3());
        if (!i || i === count) {
          edge[clip.name + (i ? 'End' : 'Start')] =
            [...joints.values()].flatMap(j => j.matrixWorld.elements);
          if (!i) {
            firstBell = bell;
            firstFinger = finger.clone();
            firstMask = mask;
          }
        }
        out.bell = Math.max(out.bell, firstBell.angleTo(bell));
        out.fingers = Math.max(out.fingers, firstFinger.angleTo(finger));
        out.mask = Math.max(out.mask, firstMask.distanceTo(mask));
        const clearance = [Infinity, Infinity];
        for (const { node, ids, position, legs } of lowVertices) {
          for (const id of ids) {
            node.getVertexPosition(id, sample).applyMatrix4(node.matrixWorld);
            out.below = Math.min(out.below, sample.y);
            if (legs) {
              const side = position.getX(id) < 0 ? 0 : 1;
              clearance[side] = Math.min(clearance[side], sample.y);
            } else out.lowestHem = Math.min(out.lowestHem, sample.y);
          }
        }
        out.support = Math.max(out.support, Math.min(...clearance));
        out.liftR = Math.max(out.liftR, clearance[0]);
        out.liftL = Math.max(out.liftL, clearance[1]);
        if (clip.name === 'Walk') {
          footTrace.push(['FootR','FootL'].map(k => joints.get(k).getWorldPosition(new T.Vector3())));
          // R is planted 0..27, L 24..48 and 0..3. World motion cancels root slide.
          if (i > 0) {
            for (const side of [0, 1]) {
              const stance = side ? (i > 24 || i <= 3) : i <= 27;
              if (!stance) continue;
              const delta = sample.subVectors(footTrace[i][side], footTrace[i - 1][side]);
              delta.z += .84 / 48;
              out.slide = Math.max(out.slide, delta.length());
            }
          }
        }
      }
      if (footTrace.length) out.stride = (footTrace[0][0].z - footTrace[27][0].z) * 48 / 27;
      extremes[clip.name] = out;
    }
    let mismatch = 0;
    for (const pair of [
      ['IdleEnd', 'IdleStart'], ['WalkEnd', 'WalkStart'], ['IdleStart', 'WindupStart'],
      ['WindupEnd', 'StrikeStart'], ['StrikeEnd', 'RecoverStart'], ['RecoverEnd', 'IdleStart'],
    ]) {
      const [a, b] = pair.map(name => edge[name]);
      mismatch = Math.max(mismatch, ...a.map((v, i) => Math.abs(v - b[i])));
    }
    return { crystals, baseTriangles, low, highest, joints: joints.size, mismatch, extremes };
  });
  const { extremes, crystals, low, highest, mismatch } = result;
  console.log(JSON.stringify(result, (_, v) => typeof v === 'number' ? +v.toFixed(7) : v, 2));
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(extremes), ['Idle', 'Walk', 'Windup', 'Strike', 'Recover']);
  assert.deepEqual(['Low', 'Medium', 'Severe'].map(tag => crystals['Crystal' + tag].count), [3, 10, 47]);
  for (const [name, grade] of Object.entries(crystals)) {
    assert.equal(grade.embedded, grade.count, name + ' floating crystal');
  }
  assert.ok(Math.abs(low) < .001 && highest > 2.1 && highest < 2.45);
  assert.ok(mismatch < .0001, 'Bone matrices differ across the clip boundary');
  for (const [name, take] of Object.entries(extremes)) {
    assert.ok(take.below > -.001, name + ' below the floor');
    assert.ok(take.support < .001, name + ' lost both feet');
    assert.ok(take.mask > .01 && take.fingers > .01, name + ' missing face or finger motion');
  }
  assert.ok(extremes.Walk.liftL > .09 && extremes.Walk.liftR > .09);
  assert.ok(Math.abs(extremes.Walk.stride - .84) < .001 && extremes.Walk.slide < .001);
  assert.ok(extremes.Strike.bell > .10);
} finally {
  await browser.close();
}
