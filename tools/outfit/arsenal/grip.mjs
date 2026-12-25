/** Fitting and animation proofs, never delivered with the standalone game prop.
 * The mannequin is the existing keeper-v3 silhouette with its original 62 joints.
 * We retain the fingers and lantern in the proof so grip and clearance can be judged. */
import * as T from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { keeperPart, copyRig, keeperStand } from '../keeper.mjs';
import assert from 'node:assert/strict';

await import('tsx/esm');
const { Rig } = await import('../../../src/systems/motion/rig.ts');
const { keeperCombat } = await import('../../../src/systems/motion/keeper-combat.ts');
const { poseAt, studioAction, fitKeeperGrip, alignWeapon } = await import('../../../src/systems/arsenal/choreography.ts');
const { weaponJoints } = await import('../../../src/systems/arsenal/articulation.ts');
const { catalog } = await import('../../../src/systems/arsenal/catalog.ts');
const { describe, trial } = await import('../../../src/systems/arsenal/describe.ts');
await MeshoptSimplifier.ready;

function maquette() {
  const mesh = { p: [], n: [], w: [], j: [], idx: [] },
    box = new T.Box3(),
    pos = new T.Vector3();
  for (const name of ['cloth', 'trouser', 'leather', 'cape', 'bronze', 'rubber', 'black', 'scarf', 'red', 'iron', 'glass', 'steel']) {
    const { POSITION: p, NORMAL: n, WEIGHTS_0: w, JOINTS_0: j, tri } = keeperPart(name);
    const [idx] = MeshoptSimplifier.simplify(
      Uint32Array.from(tri),
      p,
      3,
      Math.min(tri.length, Math.max(180, 3 * Math.floor(tri.length * 0.042))),
      0.012,
      ['Prune', 'Permissive'],
    );
    const remap = new Map();
    for (const i of idx) {
      if (!remap.has(i)) {
        remap.set(i, mesh.p.length / 3);
        box.expandByPoint(pos.fromArray(p, i * 3));
        mesh.p.push(...p.subarray(i * 3, i * 3 + 3));
        mesh.n.push(...n.subarray(i * 3, i * 3 + 3));
        mesh.j.push(...j.subarray(i * 4, i * 4 + 4));
        mesh.w.push(...w.subarray(i * 4, i * 4 + 4));
      }
      mesh.idx.push(remap.get(i));
    }
  }
  return (doc, bin) => {
    const attributes = {
      POSITION: bin(Float32Array.from(mesh.p), 'VEC3', 5126, { min: box.min.toArray(), max: box.max.toArray() }),
      NORMAL: bin(Float32Array.from(mesh.n), 'VEC3', 5126),
      JOINTS_0: bin(Uint8Array.from(mesh.j), 'VEC4', 5121),
      WEIGHTS_0: bin(Float32Array.from(mesh.w), 'VEC4', 5126),
    };
    const indices = bin(Uint32Array.from(mesh.idx), 'SCALAR', 5125);
    const material =
      doc.materials.push({
        name: 'stone',
        pbrMetallicRoughness: { baseColorFactor: [0.21, 0.26, 0.266, 1], roughnessFactor: 0.923, metallicFactor: 0 },
        doubleSided: true,
      }) - 1;
    doc.nodes[0] = { name: '守灯人', mesh: doc.meshes.push({ name: 'KeeperStudy', primitives: [{ attributes, indices, material }] }) - 1 };
    copyRig(doc, bin, false);
  };
}
const mannequin = maquette();
export function grip(id, bake) {
  return (doc, bin, pieces) => {
    mannequin(doc, bin);
    const tree = new T.Group(),
      refs = new Map(),
      root = doc.skins[0].skeleton;
    function build(i) {
      const n = doc.nodes[i],
        b = new T.Bone();
      refs.set(b, i);
      b.name = T.PropertyBinding.sanitizeNodeName(n.name);
      if (n.translation) b.position.fromArray(n.translation);
      if (n.rotation) b.quaternion.fromArray(n.rotation);
      if (n.scale) b.scale.fromArray(n.scale);
      for (const j of n.children ?? []) b.add(build(j));
      return b;
    }
    tree.add(build(root));
    const rig = new Rig(tree),
      body = keeperCombat(rig);
    keeperStand((name, path, values) => {
      const node = tree.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
      node?.[path === 'translation' ? 'position' : path === 'rotation' ? 'quaternion' : 'scale'].fromArray(values);
    });
    function attach(parent, o, name, data = {}) {
      const node = doc.nodes[refs.get(parent)];
      const index = doc.nodes.push({ name, ...data }) - 1;
      (node.children ??= []).push(index);
      o.name = name;
      parent.add(o);
      refs.set(o, index);
      return o;
    }
    const held = attach(rig.joint('handR').bone, new T.Group(), 'keeperSocket');
    held.position.copy(body.socket);
    held.quaternion.copy(body.orientation);
    const handle = attach(held, fitKeeperGrip(new T.Group(), id), 'grip');
    const frame = attach(handle, alignWeapon(new T.Group(), id), 'weaponFrame');
    for (const { name, ...part } of pieces) {
      const o = attach(frame, new T.Object3D(), name, part);
      o.userData = part.extras ?? {};
    }
    const parts = weaponJoints(frame, id);
    const plan = describe(trial(catalog[id], 0)).a;
    const sample = (p) => {
      rig.restore();
      body.pose(studioAction(p));
      parts?.(p);
    };
    sample(poseAt(plan, 0));
    const paths = [
      ['translation', 'position', 3],
      ['rotation', 'quaternion', 4],
      ['scale', 'scale', 3],
    ];
    for (const [o, i] of refs) for (const [path, attr] of paths) doc.nodes[i][path] = o[attr].toArray();
    if (!bake) return;
    const clip = (name, connect, count, tempo = 1) => {
      const a = { ...plan, interval: plan.interval / tempo, contact: plan.contact / tempo };
      const n = Math.ceil(a.interval * 0.053),
        times = [0],
        frames = new Map();
      for (let j = 0; j < count; j++) {
        const keys = new Set(Array.from({ length: n }, (_, i) => ((i + 1) * a.interval) / n));
        keys.add(a.contact);
        for (const t of [...keys].sort((a, b) => a - b)) if (t + j * a.interval - times.at(-1) > 0.01) times.push(t + j * a.interval);
      }
      for (const t of times) {
        const j = Math.min(count - 1, Math.floor(t / a.interval));
        sample(poseAt(a, t - j * a.interval, connect || j > 0, j + 1));
        for (const [o, i] of refs) {
          if (!frames.has(i))
            frames.set(
              i,
              paths.map(() => []),
            );
          const writer = frames.get(i);
          for (let k = 0; k < paths.length; k++) writer[k].push(...o[paths[k][1]].toArray());
        }
      }
      const len = times.at(-1) / 1000;
      const input = bin(
        Float32Array.from(times, (x) => x / 1000),
        'SCALAR',
        5126,
        { min: [0], max: [Math.fround(len)] },
      );
      const channels = [],
        samplers = [];
      for (const [node, tracks] of frames)
        for (let k = 0; k < paths.length; k++) {
          const [path, , stride] = paths[k],
            data = tracks[k],
            base = doc.nodes[node][path];
          assert(data.every(Number.isFinite), name + ' 非有限姿态 ' + node);
          if (data.every((v, i) => Math.abs(base[i % stride] - v) < 0.000001)) continue;
          if (stride === 4)
            for (let j = 4; j < data.length; j += 4) {
              const dot = data[j] * data[j - 4] + data[j + 1] * data[j - 3] + data[j + 2] * data[j - 2] + data[j + 3] * data[j - 1];
              if (dot < 0) for (let s = j; s < j + 4; s++) data[s] *= -1;
            }
          const output = bin(Float32Array.from(data), 'VEC' + stride, 5126);
          channels.push({ sampler: samplers.length, target: { node, path } });
          samplers.push({ input, output, interpolation: 'LINEAR' });
        }
      assert(channels.length > 9, name + ' 缺少关节动画');
      return { name, channels, samplers, extras: { contact: a.contact / 1000, interval: a.interval / 1000, base: id } };
    };
    doc.animations = [clip('命中', true, 1), clip('挥空', false, 1), clip('连续出手', false, 2), clip('攻速提高', true, 1, 1.25)];
  };
}
