import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { hasOutfit, outfitAsset } from './catalog';

interface Entry {
  source: Promise<T.Group>;
  users: number;
  ready: boolean;
}

// Decoded buffers are shared by the lamp, preview, shadow and ground drops.
// A hidden tab must not pin the entire catalogue in the GPU cache.
const cache = new Map<string, Entry>();
const loader = new GLTFLoader();
function retire(scene: T.Group) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture | T.Skeleton>();
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    resources.add(node.geometry);
    if (node instanceof T.SkinnedMesh) resources.add(node.skeleton);
    for (const mat of [node.material].flat()) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value instanceof T.Texture) resources.add(value);
    }
  });
  resources.forEach(r => r.dispose());
}
function trim() {
  if (cache.size <= 14) return;
  for (const [id, entry] of cache) {
    if (entry.users || !entry.ready) continue;
    cache.delete(id);
    void entry.source.then(retire);
    if (cache.size <= 14) break;
  }
}
function acquire(id: string) {
  let entry = cache.get(id);
  if (entry) cache.delete(id);
  else {
    const source = loader.loadAsync(import.meta.env.BASE_URL + outfitAsset(id)).then((g) => g.scene);
    entry = { source, users: 0, ready: false };
    const created = entry;
    void source.then(() => { created.ready = true; trim(); }, () => {
      if (cache.get(id) === created) cache.delete(id);
    });
  }
  cache.set(id, entry);
  entry.users++;
  return entry;
}

type Unmount = () => void;

/** A selection can change while a GLB is in flight. Only the most recent
 * lease may change the scene, including after the owner has closed. */
export class ModelSlot {
  private selected: string | null = null;
  private unmount?: Unmount;
  private entry?: Entry;
  private revision = 0;
  private ready = Promise.resolve();
  constructor(private mount: (template: T.Group, id: string) => Unmount) {}
  set(id?: string | null): Promise<void> {
    const next = id && hasOutfit(id) ? id : null;
    if (this.selected === next) return this.ready;
    this.clear();
    if (!next) return this.ready;
    this.selected = next;
    const rev = this.revision;
    this.entry = acquire(next);
    return this.ready = this.entry.source.then(source => {
      if (this.revision === rev) this.unmount = this.mount(source, next);
    }).catch(error => {
      if (this.revision === rev) console.warn('未能装配行装', next, error);
    });
  }
  clear() {
    this.revision++;
    this.unmount?.();
    this.unmount = undefined;
    this.selected = null;
    if (this.entry) {
      this.entry.users--;
      this.entry = undefined;
      trim();
    }
    this.ready = Promise.resolve();
  }
}

/** A free-standing study or ground item is always in its rest pose.
 * Do not allocate a skeleton for a coat lying on the ground. */
export function rigidCopy(source: T.Object3D, extent?: number): T.Group {
  const root = new T.Group();
  source.updateMatrixWorld(true);
  source.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const part = new T.Mesh(node.geometry, node.material);
    part.name = node.name;
    for (let p: T.Object3D | null = node; p; p = p.parent) {
      if (p.userData.weaponPart) {
        part.userData.weaponPart = p.userData.weaponPart;
        break;
      }
      if (p === source) break;
    }
    part.applyMatrix4(node.matrixWorld);
    part.castShadow = part.receiveShadow = true;
    root.add(part);
  });
  if (extent !== undefined) {
    const bounds = new T.Box3().setFromObject(root);
    const size = bounds.getSize(new T.Vector3());
    const center = bounds.getCenter(new T.Vector3());
    for (const child of root.children) child.position.sub(center);
    root.scale.setScalar(extent / Math.max(size.x, size.y, size.z, 1e-5));
  }
  return root;
}
