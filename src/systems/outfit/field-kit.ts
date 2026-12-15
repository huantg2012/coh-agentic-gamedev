import * as T from 'three';
import type { ViewArm } from '../crystal/gear-hand';
import type { HandLamp } from '../crystal/hand-lamp';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { pendant, readWornModels } from './dressing';
import { ModelSlot, rigidCopy } from './assets';

const clothDyes: Record<string, number> = {
  quilt: 0xc59056, cargo: 0x46677a, plate: 0x855444, nacre: 0x7fafa8,
};

/** Extract the rigid vambrace triangles from the authored coat. The keeper's
 * forearm runs diagonally, the close camera rig extends down local +Z. Share
 * the vertex buffers with the original and own only a filtered index. */
function fitCuff(arm: ViewArm, source: T.Group, side: -1 | 1, dye: number) {
  const cuff = new T.Group();
  const sections: T.BufferGeometry[] = [];
  const restored: Array<() => void> = [];
  const orientation = new T.Quaternion().setFromEuler(new T.Euler(-.08, 0, .796 * side));
  const center = new T.Vector3(.50124 * side, 1.03595, .00706);
  source.traverse(node => {
    if (!(node instanceof T.SkinnedMesh)) return;
    const index = node.geometry.index, skin = node.geometry.getAttribute('skinIndex');
    const pos = node.geometry.getAttribute('position'), weight = node.geometry.getAttribute('skinWeight');
    const bone = node.skeleton.bones.findIndex(b => b.name === (side === 1 ? 'forearmL' : 'forearmR'));
    if (!index || bone < 0) return;
    const indices: number[] = [];
    for (let k = 0; k < index.count; k += 3) {
      const i = index.getX(k);
      if (skin.getX(i) !== bone || weight.getX(i) < .999 || pos.getY(i) > 1.18) continue;
      indices.push(i, index.getX(k + 1), index.getX(k + 2));
    }
    if (!indices.length) return;
    const geometry = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'color', 'uv']) {
      const a = node.geometry.getAttribute(key);
      if (a) geometry.setAttribute(key, a);
    }
    geometry.setIndex(indices);
    sections.push(geometry);
    const mesh = new T.Mesh(geometry, node.material);
    mesh.quaternion.copy(orientation).invert();
    mesh.position.copy(center).negate().applyQuaternion(mesh.quaternion);
    mesh.frustumCulled = false;
    cuff.add(mesh);
  });
  // First align local +Y to the forearm. Then turn the buckle around +Z.
  cuff.rotation.set(Math.PI / 2, 0, Math.PI * .78 * side, 'ZXY');
  cuff.scale.set(.693, .563, .699);
  cuff.position.set(0, 0, .05);
  arm.brace.add(cuff);
  arm.sleeve.traverse(node => {
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return;
    if (node.material.name !== 'Canvas' && node.material.name !== 'OilEdge') return;
    const before = node.material;
    const mat = before.clone();
    mat.color.setHex(dye).multiplyScalar(1.95).addScalar(.28);
    mat.emissive.setHex(dye).multiplyScalar(.048);
    node.material = mat;
    restored.push(() => { node.material = before; mat.dispose(); });
  });
  return () => {
    cuff.removeFromParent();
    for (const reset of restored) reset();
    for (const section of sections) section.dispose();
  };
}

export function nearKit(left: ViewArm, right: ViewArm, lamp: HandLamp, handle: T.Group, fallback: T.Group) {
  const appearance = readWornModels();
  const coat = new ModelSlot((template, id) => {
    const dye = clothDyes[APPAREL_DATA[id]!.effect]!;
    const resetL = fitCuff(left, template, 1, dye);
    const resetR = fitCuff(right, template, -1, dye);
    return () => { resetL(); resetR(); };
  });
  const bar = new ModelSlot((template, id) => {
    const model = rigidCopy(template);
    model.name = id;
    handle.add(model);
    fallback.visible = false;
    return () => { fallback.visible = true; model.removeFromParent(); };
  });
  const hook = new T.Group();
  hook.position.set(.064, -.021, .049);
  lamp.cage.add(hook);
  const charm = pendant(hook, .065, .041);
  void coat.set(appearance.coat);
  void bar.set(appearance.weapon);
  void charm.slot.set(appearance.charm);
  return {
    update(id: string | null, time: number, step: number, walk: number, recoil: number) {
      void bar.set(id);
      charm.pivot.rotation.x = -.19 + .17 * Math.sin(step - 1.12) * walk;
      charm.pivot.rotation.z = .16 + .061 * Math.sin(time * 3.1) + .28 * Math.sin(step) * walk + .22 * recoil;
    },
    dispose() {
      coat.clear();
      bar.clear();
      charm.dispose();
      hook.removeFromParent();
    },
  };
}
