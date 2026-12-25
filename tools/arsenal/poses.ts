/** Run through Vite in a disposable browser. Reads the released workshop assets
 * and the actual near-pass rig, including the moving links. Never writes a model. */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Hands } from '../../src/systems/crystal/equipment';
import type { ForestModel } from '../../src/systems/crystal/models';
import { createPresentationFrame } from '../../src/dev/spatial-study/stage/bridge';
import { describe, trial } from '../../src/systems/arsenal/describe';
import { poseAt } from '../../src/systems/arsenal/choreography';
import { actions } from '../../src/generated/arsenal-data';
import { catalog } from '../../src/systems/arsenal/catalog';

async function load() {
  const bank = new Map<string, ForestModel>();
  const loader = new GLTFLoader();
  for (const path of ['crystal/arms.glb', 'crystal/lantern.glb']) {
    const { scene, animations } = await loader.loadAsync('/' + path);
    bank.set(path, { root: scene, clips: animations });
  }
  return bank;
}
const round = (x: number) => Math.round(x * 1000) / 1000;
/** Frustum coordinates have edges at ±1. Re-use the same samples in both directions. */
export async function measure(ids: string[] = actions.map((a) => a.id), steps = 24) {
  const bank = await load(),
    frame = createPresentationFrame(),
    results = [];
  frame.player.facing = -Math.PI / 2;
  const tmp = new T.Vector3(),
    proj = new T.Matrix4(),
    local = new T.Matrix4(),
    last = new T.Quaternion();
  for (const profile of actions) {
    const id = profile.id;
    if (!ids.includes(id)) continue;
    const plan = describe(trial(catalog[id]!, 0)).a!;
    const hands = new Hands(bank, { weapon: id, coat: null, mask: null, tools: [], charm: null });
    await hands.ready;
    frame.player.weaponDefinitionId = id;
    const bar = hands.scene.getObjectByName('bar')!,
      weapon = bar.getObjectByName(id);
    if (!weapon) throw Error('无法装配 ' + id);
    const groups: { mesh: T.Mesh; verts: Float32Array }[] = [];
    weapon.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      const pos = node.geometry.getAttribute('position'),
        ix = node.geometry.index;
      const set = ix ? new Set<number>(ix.array) : new Set(Array.from({ length: pos.count }, (_, k) => k));
      const verts = new Float32Array(set.size * 3);
      let i = 0;
      for (const k of set) {
        tmp.fromBufferAttribute(pos, k).toArray(verts, i);
        i += 3;
      }
      groups.push({ mesh: node, verts });
    });
    hands.eye.updateMatrixWorld(true);
    proj.multiplyMatrices(hands.eye.projectionMatrix, hands.eye.matrixWorldInverse);
    for (let seq = 1; seq <= (plan.mode === 'fan' ? 2 : 1); seq++) {
      let turn = 0,
        edge = 0,
        found = 1;
      const samples = [];
      const wrist = (arm: Hands['leftArm']) => {
        arm.rig.updateWorldMatrix(true, true);
        tmp.set(0, 0, 0).applyMatrix4(arm.brace.matrixWorld.clone().invert());
        const z = round(tmp.z),
          a = round(Math.atan2(tmp.y, tmp.x));
        tmp.set(0, 0, 0).applyMatrix4(arm.rig.matrixWorld.clone().invert());
        return { z, a, palm: round(Math.atan2(tmp.y, tmp.x)) };
      };
      for (let i = 0; i <= 2 * steps; i++) {
        const f = i / steps,
          ms = f < 1 ? plan.contact * f : plan.contact + (f - 1) * (plan.interval - plan.contact);
        const p = poseAt(plan, ms, true, seq);
        frame.player.attack = p;
        frame.elapsedMs = ms;
        hands.sample(frame, 0, 0);
        bar.updateMatrixWorld(true);
        if (i) turn = Math.max(turn, bar.quaternion.angleTo(last));
        last.copy(bar.quaternion);
        if (i === steps) {
          const flip = profile.track === 'chain' && seq === 2 ? -1 : 1;
          tmp
            .set(flip * profile.edge_x * 0.001, profile.edge_y * 0.001, 0)
            .applyMatrix4(bar.matrixWorld)
            .applyMatrix4(proj);
          edge = Math.hypot(tmp.x, tmp.y);
        }
        let visible = 0,
          total = 0;
        const box = new T.Box3();
        for (const { mesh, verts } of groups) {
          local.multiplyMatrices(proj, mesh.matrixWorld);
          const stride = i % 2 ? 39 : 12;
          for (let k = 0; k < verts.length; k += stride) {
            tmp.fromArray(verts, k).applyMatrix4(local);
            box.expandByPoint(tmp);
            if (Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1 && Math.abs(tmp.z) < 1) visible++;
            total++;
          }
        }
        found = Math.min(found, visible / total);
        samples.push({
          L: wrist(hands.leftArm),
          R: wrist(hands.rightArm),
          f: round(f),
          x: round(box.min.x),
          right: round(box.max.x),
          top: round(box.max.y),
          bottom: round(box.min.y),
          seen: round(visible / total),
        });
      }
      results.push({ id, seq, turn: round(turn), edge: round(edge), found: round(found), samples });
    }
    hands.disposeKit();
    hands.scene.environment?.dispose();
    const skeletons = new Set<T.Skeleton>();
    hands.scene.traverse((o) => {
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
    });
    skeletons.forEach((s) => s.dispose());
  }
  return results;
}
