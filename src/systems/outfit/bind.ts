import * as T from 'three';
import type { ApparelSlot } from '@/generated/outfit-data';

/** The authored garments and the keeper share inverse bind matrices in metres.
 * Reuse the live skeleton so movement, transition and recovery always have one clock. */
export function bindApparel(
  keeper: T.Object3D, source: T.Object3D, slot: ApparelSlot, configureMesh?: (mesh: T.Mesh) => void,
): () => void {
  const targets: T.SkinnedMesh[] = [];
  keeper.traverse(o => { if (o instanceof T.SkinnedMesh && !o.userData.worn) targets.push(o); });
  const body = targets[0];
  if (!body) throw Error('无法找到守灯人骨架');
  const worn = new T.Group();
  worn.name = 'Worn-' + slot;
  source.traverse(o => {
    if (!(o instanceof T.SkinnedMesh)) return;
    const bones = o.skeleton.bones;
    if (bones.length !== body.skeleton.bones.length ||
        bones.some((b, i) => b.name !== body.skeleton.bones[i]?.name)) throw Error('行装和守灯人关节不一致');
    const mesh = o.clone(false);
    mesh.name = slot + '-' + o.name;
    mesh.userData.worn = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(body.skeleton, body.bindMatrix);
    configureMesh?.(mesh);
    worn.add(mesh);
  });
  if (!worn.children.length) throw Error('缺少穿戴网格');
  const old = targets.filter(o => {
    const name = !Array.isArray(o.material) && o.material.name;
    return o.visible && (slot === 'coat' ? name === 'cape' || name === 'rust' : name === 'glass' || name === 'glint');
  });
  for (const o of old) o.visible = false;
  keeper.add(worn);
  return () => {
    worn.removeFromParent();
    for (const o of old) o.visible = true;
  };
}
