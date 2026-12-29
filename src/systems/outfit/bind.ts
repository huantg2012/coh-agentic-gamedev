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
  const undoFit = fitUnderlayers(targets, slot, worn);
  const old = targets.filter(o => {
    const name = surfaceOf(o);
    return (
      o.visible &&
      (slot === 'coat'
        ? name === 'cape' || name === 'rust' || name === 'stitch'
        : slot === 'mask' && (name === 'glass' || name === 'glint'))
    );
  });
  for (const o of old) o.visible = false;
  keeper.add(worn);
  updateFittings(keeper);
  return () => {
    worn.removeFromParent();
    undoFit();
    updateFittings(keeper);
    for (const o of old) o.visible = true;
  };
}

/** The pattern maker stored the wider fit in the workshop file. The same
 * weights are used in the atlas, the lighthouse and the field shadow. */
function updateFittings(keeper: T.Object3D) {
  const piece = (slot: ApparelSlot) => keeper.children.find((n) => n.name === 'Worn-' + slot);
  const foot = piece('foot')?.children[0] as T.Mesh | undefined;
  const height = foot?.geometry.boundingBox?.max.y ?? 0.239;
  const fitting: Record<string, number> = {
    overCoat: piece('coat') ? 1 : 0,
    underSkirt: 1,
    tallBoot: T.MathUtils.smoothstep(height, 0.24, 0.389),
    lowShoe: 1 - T.MathUtils.smoothstep(height, 0.113, 0.236),
  };
  for (const item of [piece('waist'), piece('leg')])
    for (const mesh of item?.children ?? []) {
      if (!(mesh instanceof T.Mesh) || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) continue;
      for (const [name, weight] of Object.entries(fitting)) {
        const i = mesh.morphTargetDictionary[name];
        if (i !== undefined) mesh.morphTargetInfluences[i] = weight;
      }
    }
}

const surfaceOf = (mesh: T.Mesh) =>
  mesh.userData.outfitSurface ?? (!Array.isArray(mesh.material) && mesh.material.name);
/** Each instance owns the adjusted lining. Keep the GLTF loader's shared geometry intact,
 * and reapply all cuts to the original after any slot change, in either removal order. */
type Cut = { slot: ApparelSlot; height: number };
interface Pattern {
  source: T.BufferGeometry;
  cuts: Cut[];
}
const patterns = new WeakMap<T.SkinnedMesh, Pattern>();
const beltParts = new Set(['leather', 'thread', 'edge', 'bronze', 'brass', 'gold', 'black']);
const bootParts = new Set(['leather', 'edge', 'rubber', 'brass', 'gold', 'black']);
// Only the two ivory stitches use 'stitch'. The frayed hem and the tear
// share surfaces with the hood, gauge, breathing tube, satchel and boots.
const mantleTrim = new Set(['thread', 'rubber']);
function refit(mesh:T.SkinnedMesh,pattern:Pattern){
  const { source, cuts } = pattern;
  if (mesh.geometry !== source) mesh.geometry.dispose();
  mesh.geometry = source;
  if (!cuts.length) {
    patterns.delete(mesh);
    return;
  }
  const name = surfaceOf(mesh),
    pos = source.getAttribute('position'),
    faces = source.index;
  if (!faces) return;
  const foot = cuts.find((c) => c.slot === 'foot');
  let next: T.BufferGeometry | undefined;
  const belt = cuts.some((c) => c.slot === 'waist');
  const coat = cuts.some((c) => c.slot === 'coat');
  if (coat || (foot && bootParts.has(name)) || (belt && beltParts.has(name))) {
    const skin = source.getAttribute('skinIndex'),
      bones = mesh.skeleton.bones;
    const keep: number[] = [];
    for (let i = 0; i < faces.count; i += 3) {
      const a = faces.getX(i),
        b = faces.getX(i + 1),
        c = faces.getX(i + 2);
      const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      if (foot && bootParts.has(name) && y <= 0.82 / 3) continue;
      const joint = bones[skin.getX(a)]?.name;
      // At the inner ends of the mantle cords the chest takes the first weight.
      if (coat && (joint?.startsWith('upper_arm') || bones[skin.getY(a)]?.name.startsWith('upper_arm'))) continue;
      if (belt && (joint === 'Satchel' || (joint === 'pelvis' && beltParts.has(name) && y > 1.052 && y < 1.154)))
        continue;
      keep.push(a, b, c);
    }
    if (keep.length !== faces.count) {
      next = source.clone();
      next.setIndex(keep);
    }
  }
  if(cuts.some(c=>c.slot==='leg')&&name==='trouser'){
    const skin = source.getAttribute('skinIndex'),
      keep: number[] = [];
    for (let i = 0; i < faces.count; i += 3) {
      const a = faces.getX(i),
        b = faces.getX(i + 1),
        c = faces.getX(i + 2);
      if (!/^(shin|thigh)/.test(mesh.skeleton.bones[skin.getX(a)]!.name)) keep.push(a, b, c);
    }
    next=source.clone();next.setIndex(keep);
  }else if(foot&&name==='trouser'){
    next = source.clone();
    const p = next.getAttribute('position'),
      hem = foot.height - 0.025;
    for(let i=0;i<pos.count;i++){
      const y = pos.getY(i),
        x = pos.getX(i);
      if (y > 0.47) continue;
      // Tuck trouser fabric under the cuff. Low shoes need a longer trouser leg.
      const py = y - Math.max(0, 0.248 - hem) * (1 - T.MathUtils.smoothstep(y, 0.213, 0.347));
      const centre = Math.sign(x) * (0.148 - 0.064 * (py - 0.108));
      const scale = 0.58 + 0.42 * T.MathUtils.smoothstep(py, hem - 0.02, hem + 0.046);
      p.setXYZ(i, centre + (x - centre) * scale, py, pos.getZ(i) * scale);
    }
    next.computeVertexNormals();
  }
  if (next) mesh.geometry = next;
}
function fitUnderlayers(targets: T.SkinnedMesh[], slot: ApparelSlot, worn: T.Group) {
  const trousers =
    slot === 'leg' &&
    worn.children.some((m) => m instanceof T.Mesh && m.morphTargetDictionary?.lowShoe !== undefined);
  const parts = slot === 'coat' ? mantleTrim : slot === 'waist' ? beltParts : slot === 'foot' ? bootParts : undefined;
  if (!trousers && !parts) return () => {};
  const height = (worn.children[0] as T.Mesh).geometry.boundingBox?.max.y ?? 0.28;
  const cut = { slot, height };
  const changed = targets.filter((t) => {
    const name = surfaceOf(t);
    return parts?.has(name) || ((trousers || slot === 'foot') && name === 'trouser');
  });
  for (const t of changed) {
    const pattern: Pattern = patterns.get(t) ?? { source: t.geometry, cuts: [] };
    patterns.set(t, pattern);
    pattern.cuts.push(cut);
    refit(t, pattern);
  }
  return () => {
    for (const t of changed) {
      const pattern = patterns.get(t)!;
      pattern.cuts = pattern.cuts.filter((c) => c !== cut);
      refit(t, pattern);
    }
  };
}
