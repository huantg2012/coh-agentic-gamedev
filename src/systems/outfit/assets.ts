import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { hasOutfit, outfitAsset } from './catalog';

interface Entry {
  source: Promise<T.Group>;
  users: number;
  ready?: T.Group;
  released: boolean;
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
    if (!entry.released) retire(entry.ready);
    if (cache.size <= 14) break;
  }
}

/** A renderer adds disposal listeners to geometry with morph targets. Release
 * their per-context textures on departure, even for a small loadout that
 * never fills the LRU. The next scene can reuse the decoded template. Never
 * invalidate an outfit still worn by another live viewer. */
export function releaseUnusedOutfitResources() {
  for (const entry of cache.values()) {
    if (!entry.ready || entry.users || entry.released) continue;
    retire(entry.ready);
    entry.released = true;
  }
}

function acquire(id: string) {
  let entry = cache.get(id);
  if (entry) cache.delete(id);
  else {
    const source = loader.loadAsync(import.meta.env.BASE_URL + outfitAsset(id)).then((g) => g.scene);
    entry = { source, users: 0, released: false };
    const created = entry;
    void source.then(scene => { created.ready = scene; trim(); }, () => {
      if (cache.get(id) === created) cache.delete(id);
    });
  }
  cache.set(id, entry);
  entry.released = false;
  entry.users++;
  return entry;
}

/** A fitting room has a short-lived WebGL context, whereas the keeper in
 * the haven can keep wearing the same mesh. Three stores renderer callbacks
 * (and morph textures) on geometry, material and texture objects. Give each
 * preview its own objects, sharing only read-only vertex data and images.
 * Retire old selections with the template cache so browsing stays bounded. */
export function fittingResources() {
  type Resource = T.BufferGeometry | T.Material | T.Texture;
  const owned = new Map<Resource, { copy: Resource; drop: () => void }>();
  function local<R extends Resource>(source: R, build: () => R): R {
    const existing = owned.get(source);
    if (existing) return existing.copy as R;
    const copy = build();
    const drop = () => {
      source.removeEventListener('dispose', drop);
      owned.delete(source);
      copy.dispose();
    };
    source.addEventListener('dispose', drop);
    owned.set(source, { copy, drop });
    return copy;
  }
  const material = (source: T.Material) => local(source, () => {
    const copy = source.clone();
    for (const [name, texture] of Object.entries(source)) {
      if (texture instanceof T.Texture) Reflect.set(copy, name, local(texture, () => texture.clone()));
    }
    return copy;
  });
  function configureMesh(mesh: T.Mesh) {
    const source = mesh.geometry;
    mesh.geometry = local(source, () => {
      const copy = new T.BufferGeometry();
      copy.name = source.name;
      copy.index = source.index;
      copy.attributes = { ...source.attributes };
      copy.morphAttributes = { ...source.morphAttributes };
      copy.morphTargetsRelative = source.morphTargetsRelative;
      copy.groups = source.groups.map(group => ({ ...group }));
      copy.drawRange = { ...source.drawRange };
      copy.boundingBox = source.boundingBox?.clone() ?? null;
      copy.boundingSphere = source.boundingSphere?.clone() ?? null;
      return copy;
    });
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(material) : material(mesh.material);
  }
  return {
    configureMesh,
    dispose() {
      for (const { drop } of owned.values()) drop();
    },
  };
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

/**
 * Geometry-free descriptions of the rigid GLB layouts in public/outfit.
 * Used only by WebGLRenderer.compile while loading. No object is added to a
 * live scene and nothing reads an undiscovered drop's ID, model or texture.
 * check-rigid-layouts.mjs checks these combinations against the shipping GLBs.
 */
export function rigidProgramSamples(toolsOnly = false) {
  const root = new T.Group();
  const texture = new T.Texture();
  function sample(map: boolean, normal: boolean, transparent = false, metal = false, morphs = 0) {
    const geometry = new T.BufferGeometry();
    const empty = (size: number) => new T.Float32BufferAttribute([], size);
    geometry.setAttribute('position', empty(3));
    geometry.setAttribute('normal', empty(3));
    geometry.setAttribute('uv', empty(2));
    geometry.setAttribute('color', new T.Uint16BufferAttribute([], 4, true));
    if (morphs) {
      geometry.morphTargetsRelative = true;
      geometry.morphAttributes.position = Array.from({ length: morphs }, () => empty(3));
    }
    const material = new T.MeshStandardMaterial({
      vertexColors: true, side: T.DoubleSide, transparent, depthWrite: !transparent,
      map: map ? texture : null, normalMap: normal ? texture : null,
      metalnessMap: metal ? texture : null, roughnessMap: metal ? texture : null,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  sample(true, true);
  sample(false, false);
  sample(true, false, true);
  if (!toolsOnly) {
    sample(true, false);
    sample(true, true, false, true);
    sample(true, true, false, false, 1);
    sample(true, true, false, false, 3);
  }
  return {
    root,
    dispose() {
      root.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        node.material.dispose();
        node.geometry.dispose();
      });
      texture.dispose();
      root.clear();
    },
  };
}
