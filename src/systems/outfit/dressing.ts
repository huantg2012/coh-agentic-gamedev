import * as T from 'three';
import { inventoryStore } from '../inventory-store';
import { bindApparel } from './bind';
import { ModelSlot, rigidCopy } from './assets';
import { outfitModelId } from './catalog';

export interface WornModels {
  mask: string | null;
  coat: string | null;
  weapon: string | null;
  tools: (string | null)[];
  charm: string | null;
}

/** Public appearance, deliberately separate from instance IDs, remaining uses
 * and hidden catalogue payloads. A preview can safely modify its own copy. */
export function readWornModels(): WornModels {
  const eq = inventoryStore.getEquipment();
  const item = (id?: string | null) => {
    const raw = id && inventoryStore.getItem(id);
    return raw ? outfitModelId(raw) : null;
  };
  return {
    mask: item(eq.maskId), coat: item(eq.coatId), weapon: item(eq.weaponId),
    tools: eq.toolIds.map(item), charm: eq.lanternCharm ?? null,
  };
}

function restSocket(skeleton: T.Skeleton, bone: string, x: number, y: number, z: number) {
  const index = skeleton.bones.findIndex(b => b.name === bone);
  if (index === -1) throw Error('守灯人缺少挂点 ' + bone);
  const socket = new T.Group();
  socket.name = '行装挂点-' + bone;
  // Mount in bind space even on a moving actor. Attaching at the current pose
  // would offset the object every time the keeper turns or reaches out.
  socket.applyMatrix4(skeleton.boneInverses[index]!.clone().multiply(new T.Matrix4().makeTranslation(x, y, z)));
  skeleton.bones[index]!.add(socket);
  return socket;
}

export function pendant(parent: T.Group, size: number, drop: number) {
  const pivot = new T.Group();
  parent.add(pivot);
  const loop = new T.TorusGeometry(size * .116, size * .022, 6, 16);
  const brass = new T.MeshStandardMaterial({ color: 0xb5935a, roughness: .47, metalness: .54 });
  const clasp = new T.Mesh(loop, brass);
  const cord = new T.Mesh(new T.CylinderGeometry(size * .017, size * .021, drop, 6), brass);
  clasp.position.y = -.074 * size;
  cord.position.y = -.5 * drop;
  pivot.add(cord, clasp);
  pivot.visible = false;
  const slot = new ModelSlot((template, id) => {
    const item = rigidCopy(template, size);
    item.name = id;
    const h = new T.Box3().setFromObject(item).getSize(new T.Vector3()).y;
    item.position.y = -drop - h * .43;
    pivot.add(item);
    pivot.visible = true;
    return () => { item.removeFromParent(); pivot.visible = false; };
  });
  return {
    slot, pivot,
    dispose() {
      slot.clear();
      pivot.removeFromParent();
      cord.geometry.dispose();
      loop.dispose();
      brass.dispose();
    },
  };
}

interface DressingOptions {
  shadow?: T.Material;
  fallback?: T.Object3D;
  held?: T.Group;
}
export function dressKeeper(keeper: T.Object3D, options: DressingOptions = {}) {
  let body: T.SkinnedMesh | undefined;
  keeper.traverse(node => { if (!body && node instanceof T.SkinnedMesh) body = node; });
  if (!body) throw Error('守灯人没有绑定骨架');
  const bones = body.skeleton;
  const sockets: T.Group[] = [];
  function mount(bone: string, x: number, y: number, z: number) {
    const p = restSocket(bones, bone, x, y, z);
    sockets.push(p);
    return p;
  }
  const barMount = options.held ?? mount('chest', -.149, 1.105, -.295);
  const bar = new ModelSlot((source, id) => {
    const mesh = rigidCopy(source);
    mesh.name = id;
    if (!options.held) {
      mesh.scale.set(.257, .348, .257);
      mesh.rotation.set(.086, -.24, -.121);
    }
    barMount.add(mesh);
    if (options.fallback) options.fallback.visible = false;
    return () => {
      mesh.removeFromParent();
      if (options.fallback) options.fallback.visible = true;
    };
  });
  const mask = new ModelSlot(source => bindApparel(keeper, source, 'mask'));
  const coat = new ModelSlot(source => bindApparel(keeper, source, 'coat'));
  const lamp = pendant(mount('Lantern', .559, .712, .139), .077, .049);
  lamp.pivot.rotation.y = -1.16;
  const belt = [-.139, -.049, .041, .135].map(x => {
    const socket = mount('pelvis', x, 1.013, .219 - 1.31 * x*x);
    const charm = pendant(socket, .087, .026);
    charm.pivot.rotation.y = x * 3.5;
    return charm;
  });
  let disposed = false;
  let revision = 0;
  function hideFromCamera() {
    if (!options.shadow) return;
    for (const group of [...sockets, barMount, keeper.getObjectByName('Worn-mask'), keeper.getObjectByName('Worn-coat')]) {
      group?.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        node.material = options.shadow!;
        node.castShadow = true;
        node.frustumCulled = false;
      });
    }
  }
  function set(selection: WornModels) {
    if (disposed) return Promise.resolve();
    const rev = ++revision;
    // A shadow-only attachment must never appear in the colour pass even if
    // a different piece is still downloading.
    const ops = [mask.set(selection.mask), coat.set(selection.coat), bar.set(selection.weapon),
      lamp.slot.set(selection.charm), ...belt.map((b, i) => b.slot.set(selection.tools[i]))];
    return Promise.all(ops.map(job => options.shadow ? job.then(() => {
      if (rev === revision) hideFromCamera();
    }) : job)).then(() => {});
  }
  function pose(time: number, movement = 0) {
    const amount = .035 + .105 * Math.min(1, movement);
    lamp.pivot.rotation.z = Math.sin(time * 3.1) * amount;
    for (const [i, item] of belt.entries()) {
      item.pivot.rotation.x = -.145 + amount * Math.cos(time * 4.3 + i * .4);
      item.pivot.rotation.z = -.04 + amount * .43 * Math.sin(time * 5.1 + i * .35);
    }
  }
  function follow() {
    const update = () => void set(readWornModels());
    update();
    return inventoryStore.subscribe(update);
  }
  return {
    set, pose, follow,
    dispose() {
      disposed = true;
      revision++;
      mask.clear(); coat.clear(); bar.clear(); lamp.dispose();
      for (const b of belt) b.dispose();
      for (const socket of sockets) socket.removeFromParent();
    },
  };
}
