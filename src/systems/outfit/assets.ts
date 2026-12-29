import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { hasOutfit, outfitAsset, outfitBaseId } from './catalog';

interface Entry {
  source: Promise<T.Group>;
  // The fetch belongs to the cache entry. A viewer or a recovery attempt
  // can leave independently without cancelling the other consumer's work.
  request?: AbortController;
  users: number;
  ready?: T.Group;
  released: boolean;
}

// Decoded buffers are shared by the lamp, preview, shadow and ground drops.
// A hidden tab must not pin the entire catalogue in the GPU cache.
const cache = new Map<string, Entry>();
const loader = new GLTFLoader();
async function loadModel(id: string, signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + outfitAsset(id), { signal });
  if (!response.ok) throw new Error('行装模型 HTTP ' + response.status);
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  return (await loader.parseAsync(bytes, '')).scene;
}
function retire(entry: Entry, evict = false) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture | T.Skeleton>();
  // GLTFLoader decodes these embedded images per GLB. Texture clones in a
  // fitting room and a later renderer both reuse the template's bitmaps.
  const images = evict && typeof ImageBitmap !== 'undefined' ? new Set<ImageBitmap>() : undefined;
  entry.ready!.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    resources.add(node.geometry);
    if (node instanceof T.SkinnedMesh) resources.add(node.skeleton);
    for (const mat of [node.material].flat()) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value instanceof T.Texture) {
        resources.add(value);
        if (images && value.image instanceof ImageBitmap) images.add(value.image);
      }
    }
  });
  if (!entry.released) resources.forEach(r => r.dispose());
  entry.released = true;
  images?.forEach(image => image.close());
}
function trim() {
  if (cache.size <= 14) return;
  for (const [id, entry] of cache) {
    if (entry.users || !entry.ready) continue;
    cache.delete(id);
    retire(entry, true);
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
    retire(entry);
  }
}

function requestModel(id: string) {
  let entry = cache.get(id);
  if (entry) cache.delete(id);
  else {
    const request = new AbortController();
    const source = loadModel(id, request.signal);
    entry = { source, request, users: 0, released: false };
    const created = entry;
    void source.then(scene => {
      created.request = undefined;
      created.ready = scene;
      // Aborting fetch cannot interrupt a parse that has already started.
      if (cache.get(id) !== created) return retire(created, true);
      trim();
    }, () => {
      created.request = undefined;
      if (cache.get(id) === created) cache.delete(id);
    });
  }
  cache.set(id, entry);
  return entry;
}

function release(id: string, entry: Entry) {
  if (--entry.users) return;
  if (entry.request && cache.get(id) === entry) {
    cache.delete(id);
    entry.request.abort();
  }
  trim();
}

/** Decode the visible grip alongside the world. Cold entry may briefly wait
 * for a complete grip, but a stalled cosmetic must not lock the save menu. */
export async function warmOutfits(ids: string[], signal: AbortSignal) {
  if (signal.aborted) return;
  const pending = new Map<string, Entry>();
  for (const id of new Set(ids)) {
    if (!hasOutfit(id)) continue;
    const entry = requestModel(id);
    if (entry.ready) continue;
    entry.users++;
    pending.set(id, entry);
  }
  if (!pending.size) return;
  // Bound the entire batch, including an already pending viewer request.
  let stop!: () => void;
  const cancelled = new Promise<void>(resolve => { stop = resolve; });
  const deadline = setTimeout(stop, 3000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    await Promise.race([cancelled, Promise.allSettled([...pending.values()].map(entry => entry.source))]);
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener('abort', stop);
    for (const [id, entry] of pending) release(id, entry);
  }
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
  // The lease is edition-specific. Poses, attachment points, garment fits and
  // contact volumes are always keyed to the original pattern.
  constructor(private mount: (template: T.Group, baseId: string) => Unmount) {}
  get modelId() { return this.selected; }
  set(id?: string | null): Promise<void> {
    if (this.selected === id) return this.ready;
    const next = id && hasOutfit(id) ? id : null;
    if (!next && !this.selected) return this.ready;
    this.clear();
    if (!next) return this.ready;
    this.selected = next;
    const rev = this.revision;
    this.entry = requestModel(next);
    this.entry.released = false;
    this.entry.users++;
    return this.ready = this.entry.source.then(source => {
      if (this.revision === rev) this.unmount = this.mount(source, outfitBaseId(next));
    }).catch(error => {
      if (this.revision === rev) console.warn('未能装配行装', next, error);
    });
  }
  clear() {
    this.revision++;
    this.unmount?.();
    this.unmount = undefined;
    if (this.entry) {
      release(this.selected!, this.entry);
      this.entry = undefined;
    }
    this.selected = null;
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
