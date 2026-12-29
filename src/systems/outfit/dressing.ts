import * as T from 'three';
import { carriedRelic, gestureAt } from '../arsenal/use-motion';
import type { UseGesture } from '../arsenal/reading';
import { weaponJoints } from '../arsenal/articulation';
import { alignWeapon, fitKeeperGrip, weaponScale } from '../arsenal/choreography';
import type { WeaponAttackPose } from '../weapon-swing';
import { apparelSlots } from '@/types/inventory-types';
import { inventoryStore } from '../inventory-store';
import { bindApparel } from './bind';
import { ModelSlot, rigidCopy } from './assets';
import { hasOutfit, outfitModelId } from './catalog';

export interface WornModels {
  head?: string|null; wrist?: string|null; hand?: string|null; waist?: string|null; leg?: string|null; foot?: string|null;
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
    head:item(eq.headId), wrist:item(eq.wristId), hand:item(eq.handId), waist:item(eq.waistId), leg:item(eq.legId), foot:item(eq.footId),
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
  // The flail's first four brass links are independent workshop components.
  // Pose the existing joints vertically. The clasp and chain share the GLB
  // lease across lamp, belt and shadow and never create their own geometry.
  const chain = new ModelSlot((template) => {
    const links = new T.Group();
    const parts = rigidCopy(template);
    let length = 0;
    for (const id of ['L0', 'L1', 'L2', 'L3']) {
      const set = parts.children.filter((o) => o.userData.weaponPart?.id === id);
      if (!set.length) throw Error('工坊链锤缺少链节 ' + id);
      const joint = set[0]!.userData.weaponPart;
      const start = new T.Vector3().fromArray(joint.from);
      const axis = new T.Vector3().fromArray(joint.to).sub(start);
      const link = new T.Group();
      link.rotation.z = -Math.PI / 2 - Math.atan2(axis.y, axis.x);
      link.position.set(0, -length, 0).sub(start.applyQuaternion(link.quaternion));
      link.add(...set);
      links.add(link);
      length += axis.length();
    }
    links.scale.setScalar(drop / length);
    configureCopy(links, configureMesh);
    pivot.add(links);
    return () => links.removeFromParent();
  });
  pivot.visible = false;
  const object = new ModelSlot((template, id) => {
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
    slot: {
      set(id?: string | null) {
        const shown = id && hasOutfit(id) ? id : null;
        return Promise.all([object.set(shown), chain.set(shown ? 'flail' : null)]);
      },
    },
    pivot,
    dispose() {
      object.clear();
      chain.clear();
      pivot.removeFromParent();
    },
  };
}

export function backCarry(mesh: T.Object3D, id: string) {
  mesh.position.set(0, 0, 0);
  mesh.scale.set(0.257, weaponScale(id) * 1.02, 0.257);
  mesh.rotation.set(0.086, -0.24, -0.121);
}

interface DressingOptions {
  configureMesh?: ConfigureMesh;
  fallback?: T.Object3D;
  held?: T.Group;
  /** The shadow follows the near hand through a spent weapon's last swing. */
  heldWeapon?: () => string | null;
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
  let articulate: ReturnType<typeof weaponJoints>;
  const sling = mount('chest', -0.149, 1.105, -0.295);
  const barMount = options.held ?? sling;
  const hand = options.held?.parent;
  const relic = hand ? carriedRelic(hand, 0.133, options.configureMesh) : undefined;
  let stow: ((away: boolean) => void) | undefined;
  const bar = new ModelSlot((source, id) => {
    const mesh = rigidCopy(source);
    mesh.name = id;
    if (!options.held) {
      backCarry(mesh, id);
    }else{
      fitKeeperGrip(options.held, id);
      alignWeapon(mesh, id);
      articulate = weaponJoints(mesh, id);
    }
    configureCopy(mesh, options.configureMesh);
    barMount.add(mesh);
    if (options.held) {
      const original = mesh.scale.clone(),
        angle = mesh.quaternion.clone(),
        origin = mesh.position.clone();
      stow = (away) => {
        if (away === (mesh.parent === sling)) return;
        if (away) {
          backCarry(mesh, id);
          sling.add(mesh);
        } else {
          mesh.scale.copy(original);
          mesh.position.copy(origin);
          mesh.quaternion.copy(angle);
          barMount.add(mesh);
        }
      };
    }
    if (options.fallback) options.fallback.visible = false;
    return () => {
      mesh.removeFromParent();
      stow=undefined;articulate=undefined;
      if (options.fallback) options.fallback.visible = true;
    };
  });
  const pieces = apparelSlots.map((slot) => ({
    slot,
    mesh: new ModelSlot((source) => bindApparel(keeper, source, slot, options.configureMesh)),
  }));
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
    await Promise.all([...pieces.map(p=>p.mesh.set(selection[p.slot])), bar.set(selection.weapon),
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
      if (options.heldWeapon) next.weapon = options.heldWeapon();
      if (previous && apparelSlots.every(s=>previous![s]===next[s]) &&
          previous.weapon === next.weapon && previous.charm === next.charm &&
          previous.tools.length === next.tools.length && previous.tools.every((id, i) => id === next.tools[i])) return;
      previous = next;
      void set(next);
    };
    update();
    return inventoryStore.subscribe(update);
  }
  return {
    sling,
    use(u?:UseGesture){
      const s = gestureAt(u);
      stow?.(!!s?.show);
      relic?.set(u, s);
      for (const [i, b] of belt.entries()) b.pivot.visible = !s?.show || u?.slot !== i;
      return s?.body;
    },
    set, pose, follow,
    strike(attack?: WeaponAttackPose) {
      if (options.heldWeapon) {
        const next = options.heldWeapon();
        if (next !== bar.modelId) void bar.set(next);
      }
      articulate?.(attack);
    },
    dispose() {
      disposed = true;
      for (const p of pieces) p.mesh.clear();
      relic?.dispose();bar.clear(); lamp.dispose();
      for (const b of belt) b.dispose();
      for (const socket of sockets) socket.removeFromParent();
    },
  };
}
