import * as T from 'three';
import type { ViewArm } from '../crystal/gear-hand';
import type { HandLamp } from '../crystal/hand-lamp';
import { fitGlove } from './glove-bind';
import { alignWeapon } from '../arsenal/choreography';
import { weaponJoints } from '../arsenal/articulation';
import type { WeaponAttackPose } from '../weapon-swing';
import type { GearInstance, InventoryState } from '@/types/inventory-types';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { pendant, type WornModels } from './dressing';
import { ModelSlot, rigidCopy, warmOutfits } from './assets';
import { gearModelId, outfitBaseId, outfitModelId } from './catalog';

const clothDyes: Record<string, number> = {
  quilt: 0xc59056, cargo: 0x46677a, plate: 0x855444, nacre: 0x7fafa8,
};

/** Extract the rigid vambrace triangles from the authored coat. The keeper's
 * forearm runs diagonally, the close camera rig extends down local +Z. Share
 * the vertex buffers with the original and own only a filtered index. */
function fitCuff(arm: ViewArm, source: T.Group, side: -1 | 1, dye?: number, wrist?:string, layered=false, wholeCuff=false) {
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
      if (skin.getX(i) !== bone || weight.getX(i) < .999 || (!wholeCuff && pos.getY(i) > 1.18)) continue;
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
  const angle=wrist==='wrist_dial'?.307:wrist==='wrist_spool'?-.676:wrist?.826*side:Math.PI*.78*side;
  const radius=wrist?.806:layered?.634:.693;
  cuff.rotation.set(Math.PI / 2, 0, angle, 'ZXY');
  cuff.scale.set(radius,wrist?.521:.563,radius);
  cuff.position.set(0,0,wrist?(layered?.049:.026):layered?.113:.05);
  arm.brace.add(cuff);
  arm.sleeve.traverse(node => {
    if (dye===undefined||!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return;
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

/** The first frame needs the several parts of the same grip together.
 * Never fetch the rest of the wardrobe, belt or ground drops here. */
export function warmNearKit({equipment, items}: Readonly<InventoryState>, strike: GearInstance | undefined, signal: AbortSignal) {
  const slots = new Set([equipment.coatId, equipment.wristId, equipment.handId, strike ? null : equipment.weaponId]);
  const models = items.filter(item => slots.has(item.id)).map(outfitModelId);
  if (strike) models.push(gearModelId(strike));
  return warmOutfits(models, signal);
}

export function nearKit(left: ViewArm, right: ViewArm, lamp: HandLamp, handle: T.Group, appearance: WornModels) {
  const coat = new ModelSlot((template, id) => {
    const dye = clothDyes[APPAREL_DATA[id]?.effect??'']??({coat_shoulder:0x202e3d,coat_canvas:0xd6b785,coat_frame:0x213632} as Record<string,number>)[id];
    const resetL = fitCuff(left, template, 1, dye,undefined,!!appearance.wrist);
    const resetR = fitCuff(right, template, -1, dye,undefined,!!appearance.wrist);
    return () => { resetL(); resetR(); };
  });
  const wrist=new ModelSlot((template,id)=>{
    // The diagonal cut across the elbow would also clip the rim and reel
    // of a rigid cuff. Each graded cuff fits the original cropped budget.
    const wholeCuff=appearance.wrist!==id&&id!=='wrist_elbow';
    const a=fitCuff(left,template,1,undefined,id,!!appearance.hand,wholeCuff);
    const b=fitCuff(right,template,-1,undefined,id,!!appearance.hand,wholeCuff);
    return ()=>{a();b();};
  });
  const gloves=new ModelSlot((template,id)=>{
    const dye=({hand_rubber:0xed9819,hand_cotton:0xe7c9a5,hand_suede:0x696059,hand_gauntlet:0x859ba4,
      hand_leather:0xad6139,hand_mesh:0x506f8d,hand_fingerless:0x8b6043} as Record<string,number>)[id]!;
    const reset:(()=>void)[]=[];
    for(const arm of [left,right]){
      const visible=arm.cuff.visible;
      arm.cuff.visible=false;
      reset.push(()=>{arm.cuff.visible=visible;});
    }
    for(const arm of [left,right])arm.glove.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      const old=node.material,items=[old].flat().map(m=>{
        const mat=m.clone();
        if(mat instanceof T.MeshStandardMaterial){
          mat.color.setHex(dye).multiplyScalar(2.43).addScalar(.137);
          mat.metalness=id==='hand_gauntlet'?.68:.06;
          mat.roughness=id==='hand_rubber'?.4:.69;
          mat.emissive.setHex(dye).multiplyScalar(.048);
        }
        return mat;
      });
      node.material=Array.isArray(old)?items:items[0];
      reset.push(()=>{node.material=old;items.forEach(m=>m.dispose());});
    });
    reset.push(fitGlove(left,template,'L'),fitGlove(right,template,'R'));
    return ()=>reset.forEach(fn=>fn());
  });
  let articulate:ReturnType<typeof weaponJoints>;
  const bar = new ModelSlot((template, id) => {
    const model = alignWeapon(rigidCopy(template),id);
    model.name = id;
    articulate=weaponJoints(model);
    handle.add(model);
    return () => { articulate=undefined; model.removeFromParent(); };
  });
  const hook = new T.Group();
  hook.position.set(.064, -.021, .049);
  lamp.cage.add(hook);
  const charm = pendant(hook, .065, .041);
  const heldBase=appearance.weapon && outfitBaseId(appearance.weapon);
  const ready=Promise.all([coat.set(appearance.coat),wrist.set(appearance.wrist),gloves.set(appearance.hand),
    bar.set(appearance.weapon),charm.slot.set(appearance.charm)]);
  return {ready,
    get weaponModelId() { return bar.modelId; },
    update(id: string | null, time: number, step: number, walk: number, recoil: number,pose?:WeaponAttackPose) {
      // A committed swing owns its exact edition even after the item broke.
      // Studio poses have no start snapshot and use the fitted edition.
      const weapon = pose?.plan?.start?.weapon;
      void bar.set(weapon && weapon.definitionId === id ? gearModelId(weapon) : id === heldBase ? appearance.weapon : id);
      articulate?.(pose);
      charm.pivot.rotation.x = -.19 + .17 * Math.sin(step - 1.12) * walk;
      charm.pivot.rotation.z = .16 + .061 * Math.sin(time * 3.1) + .28 * Math.sin(step) * walk + .22 * recoil;
    },
    dispose() {
      coat.clear();wrist.clear();gloves.clear();
      bar.clear();
      charm.dispose();
      hook.removeFromParent();
    },
  };
}
