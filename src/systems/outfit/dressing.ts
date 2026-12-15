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

type ConfigureMesh = (mesh: T.Mesh) => void;

// Apply the shadow or afterimage surface once, on the copy being mounted.
// ModelSlot rejects stale loads before they can reach these callbacks.
function configureCopy(root: T.Object3D, configureMesh?: ConfigureMesh) {
  if (!configureMesh) return;
  root.traverse(node => {
    if (node instanceof T.Mesh) configureMesh(node);
  });
}

export function pendant(parent: T.Group, size: number, drop: number, configureMesh?: ConfigureMesh) {
  const pivot = new T.Group();
  parent.add(pivot);
  const loop = new T.TorusGeometry(size * .116, size * .022, 6, 16);
  const brass = new T.MeshStandardMaterial({ color: 0xb5935a, roughness: .47, metalness: .54 });
  const clasp = new T.Mesh(loop, brass);
  const cord = new T.Mesh(new T.CylinderGeometry(size * .017, size * .021, drop, 6), brass);
  clasp.position.y = -.074 * size;
  cord.position.y = -.5 * drop;
  pivot.add(cord, clasp);
  configureCopy(pivot, configureMesh);
  pivot.visible = false;
  const slot = new ModelSlot((template, id) => {
    const item = rigidCopy(template, size);
    item.name = id;
    const h = new T.Box3().setFromObject(item).getSize(new T.Vector3()).y;
    item.position.y = -drop - h * .43;
    configureCopy(item, configureMesh);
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
  configureMesh?: ConfigureMesh;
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
    configureCopy(mesh, options.configureMesh);
    barMount.add(mesh);
    if (options.fallback) options.fallback.visible = false;
    return () => {
      mesh.removeFromParent();
      if (options.fallback) options.fallback.visible = true;
    };
  });
  const mask = new ModelSlot(source => bindApparel(keeper, source, 'mask', options.configureMesh));
  const coat = new ModelSlot(source => bindApparel(keeper, source, 'coat', options.configureMesh));
  const lamp = pendant(mount('Lantern', .559, .712, .139), .077, .049, options.configureMesh);
  lamp.pivot.rotation.y = -1.16;
  const belt = [-.139, -.049, .041, .135].map(x => {
    const socket = mount('pelvis', x, 1.013, .219 - 1.31 * x*x);
    const charm = pendant(socket, .087, .026, options.configureMesh);
    charm.pivot.rotation.y = x * 3.5;
    return charm;
  });
  let disposed = false;
  async function set(selection: WornModels) {
    if (disposed) return;
    await Promise.all([mask.set(selection.mask), coat.set(selection.coat), bar.set(selection.weapon),
      lamp.slot.set(selection.charm), ...belt.map((b, i) => b.slot.set(selection.tools[i]))]);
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
    // Loot and charge changes also notify the store, but don't rebind a rig.
    let previous: WornModels | undefined;
    const update = () => {
      const next = readWornModels();
      if (previous && previous.mask === next.mask && previous.coat === next.coat &&
          previous.weapon === next.weapon && previous.charm === next.charm &&
          previous.tools.length === next.tools.length && previous.tools.every((id, i) => id === next.tools[i])) return;
      previous = next;
      void set(next);
    };
    update();
    return inventoryStore.subscribe(update);
  }
  return {
    set, pose, follow,
    dispose() {
      disposed = true;
      mask.clear(); coat.clear(); bar.clear(); lamp.dispose();
      for (const b of belt) b.dispose();
      for (const socket of sockets) socket.removeFromParent();
    },
  };
}
