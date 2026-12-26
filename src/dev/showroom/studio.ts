import {
  creatureDetail,
  geometryAt,
  geometryLevels,
  type CreatureLevel,
} from '@/systems/crystal/creature-lod';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { meshes, type Exhibit } from './catalog';

export const modes = ['光照', '白模', '纹理', '线框', '法线', 'UV'] as const;
export type Mode = (typeof modes)[number];
const verticesUsed = new WeakMap<T.BufferGeometry, number>();
function activeVertices(g: T.BufferGeometry) {
  const count = g.getAttribute('position').count;
  if (!g.index || !geometryLevels(g)) return count;
  const cached = verticesUsed.get(g);
  if (cached !== undefined) return cached;
  const seen = new Uint8Array(count);
  let n = 0;
  for (let i = 0; i < g.index.count; i++) {
    const id = g.index.getX(i);
    if (!seen[id]) {
      seen[id] = 1;
      n++;
    }
  }
  verticesUsed.set(g, n);
  return n;
}

function triangleCount(m: T.Mesh, g = m.geometry) {
  const count = m instanceof T.InstancedMesh ? m.count : 1;
  return Math.floor((g.index?.count ?? g.getAttribute('position').count) / 3) * count;
}

export function measure(roots: T.Object3D[]) {
  const box = new T.Box3(),
    mats = new Set<T.Material>();
  let vertices = 0,
    faces = 0,
    uv = 0,
    instances = 0;
  const parts = meshes(roots);
  for (const m of parts) {
    m.updateWorldMatrix(true, false);
    const geo = m.geometry;
    const count = m instanceof T.InstancedMesh ? m.count : 1;
    instances += count;
    vertices += activeVertices(geo) * count;
    faces += triangleCount(m);
    if (geo.hasAttribute('uv')) uv++;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mat);
    if (m instanceof T.InstancedMesh || m instanceof T.SkinnedMesh) {
      m.computeBoundingBox();
      box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    } else {
      if (!geo.boundingBox) geo.computeBoundingBox();
      box.union(geo.boundingBox!.clone().applyMatrix4(m.matrixWorld));
    }
  }
  if (box.isEmpty()) box.setFromCenterAndSize(new T.Vector3(), new T.Vector3(1, 1, 1));
  const size = box.getSize(new T.Vector3());
  return { size, center: box.getCenter(new T.Vector3()), box, vertices, faces, mats, parts, instances, uv };
}
type Bounds = ReturnType<typeof measure>;

function checker() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.font = 'bold 20px monospace';
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#254955' : '#91cbb8';
      ctx.fillRect(i * 64, j * 64, 64, 64);
      ctx.fillStyle = (i + j) % 2 ? '#93cac0' : '#243340';
      ctx.fillText(String.fromCharCode(65 + j) + (i + 1), i * 64 + 18, j * 64 + 38);
    }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

class Materials {
  private flat = new WeakMap<T.Material, T.Material>();
  private clay = new T.MeshStandardMaterial({ color: 0xaaa9a6, roughness: 0.74, side: T.DoubleSide });
  private lines = new T.MeshBasicMaterial({ color: 0x99dfcc, wireframe: true, side: T.DoubleSide });
  private normals = new T.MeshNormalMaterial({ side: T.DoubleSide });
  private grid = new T.MeshBasicMaterial({ map: checker(), side: T.DoubleSide });
  private missing = new T.MeshBasicMaterial({ color: 0x654a55, side: T.DoubleSide });
  get(base: T.Material, mode: Mode, hasUV: boolean) {
    switch (mode) {
      case '白模':
        return this.clay;
      case '线框':
        return this.lines;
      case '法线':
        return this.normals;
      case 'UV':
        return hasUV ? this.grid : this.missing;
      case '纹理': {
        if (base instanceof T.ShaderMaterial || base instanceof T.MeshBasicMaterial) return base;
        let copy = this.flat.get(base);
        if (!copy) {
          // Keep original texture, vertex and procedural pigment code. Bypass the BRDF and emission.
          copy = base.clone();
          copy.customProgramCacheKey = () => base.customProgramCacheKey() + '-showroom-base';
          copy.onBeforeCompile = (shader, renderer) => {
            base.onBeforeCompile(shader, renderer);
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              'outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>',
            );
          };
          this.flat.set(base, copy);
        }
        return copy;
      }
      default:
        return base;
    }
  }
}

// A small orbit below and to the right of the eye keeps the near elbow
// and wrist in view. Keep the same pivot, lens and distance for every take.
const eyeDistance = 1.97;
const elbowOffset = new T.Vector3().setFromSphericalCoords(eyeDistance, Math.PI / 2 + .109, .075);
function heldCamera(cam: T.PerspectiveCamera, source: T.PerspectiveCamera) {
  cam.position.copy(source.position);
  cam.quaternion.copy(source.quaternion);
  cam.fov = T.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(T.MathUtils.degToRad(source.fov * 0.5)) * Math.max(1, source.aspect / cam.aspect)),
  );
  cam.near = source.near;
  cam.far = source.far;
  cam.updateProjectionMatrix();
}

function frame(cam: T.PerspectiveCamera, b: Pick<Bounds, 'center' | 'size'>, yaw: number, pitch: number, padding: number) {
  cam.fov = 32;
  const { center, size } = b;
  const v = new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - pitch, yaw);
  cam.position.copy(center).add(v);
  cam.lookAt(center);
  const inverse = cam.quaternion.clone().invert();
  const slope = Math.tan((cam.fov * Math.PI) / 360) * padding;
  let distance = 0;
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      for (const k of [-1, 1]) {
        const p = new T.Vector3(i, j, k).multiply(size).multiplyScalar(0.5).applyQuaternion(inverse);
        distance = Math.max(distance, p.z + Math.max(Math.abs(p.y), Math.abs(p.x) / cam.aspect) / slope);
      }
  const span = Math.max(0.001, size.length());
  cam.position.copy(center).addScaledVector(v, Math.max(distance, 0.1 * span));
  cam.near = span * 0.001;
  cam.far = span * 65;
  cam.updateProjectionMatrix();
}

export class Studio {
  readonly renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  readonly camera = new T.PerspectiveCamera(32);
  readonly orbit = new OrbitControls(this.camera, this.renderer.domElement);
  private thumbnail = new T.PerspectiveCamera(32);
  private scene = new T.Scene();
  private key = new T.DirectionalLight(0xffecd3, 3);
  private fill = new T.HemisphereLight(0xe0f4ff, 0xf0be9c, 1.32);
  private rim = new T.DirectionalLight(0x9de7ff, 3.7);
  private gridDrawn = false;
  readonly grid: T.GridHelper | T.Mesh;
  private materials = new Materials();
  mode: Mode = '光照';
  angle = -38;
  exposure = 1;
  spinning = false;
  showGrid = true;
  compare = false;
  divider = 0.5;
  entry!: Exhibit;
  stats!: Bounds;
  time = 0;
  running = true;
  constructor(public host: HTMLElement, private readonly fixedGrid?: T.Mesh) {
    const r = this.renderer;
    host.prepend(r.domElement);
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    const pmrem = new T.PMREMGenerator(r),
      env = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(env, 0.035).texture;
    this.scene.fog = new T.FogExp2(0x202629, 0);
    this.scene.environmentIntensity = 0.48;
    env.dispose();
    pmrem.dispose();
    if (fixedGrid) this.grid = fixedGrid;
    else {
      const grid = new T.GridHelper(10, 50, 0x809c9e, 0x808e8e);
      grid.material.transparent = true;
      grid.material.opacity = 0.21;
      grid.material.depthWrite = false;
      this.grid = grid;
    }
    this.grid.onAfterRender = () => {
      this.gridDrawn = true;
    };
    this.scene.add(this.key, this.rim, this.fill, this.grid);
    // The weapon bench spans only a pair of arms. Fit the shadow cameras
    // tightly enough to resolve contact between the glove and the grip.
    for (const light of [this.key, this.rim]) {
      light.shadow.mapSize.set(1536, 1536);
      light.shadow.normalBias = .002;
      light.shadow.bias = -.00012;
      light.shadow.radius = 1.65;
      light.shadow.intensity = .84;
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -3.8;
      cam.right = cam.top = 3.8;
      cam.near = .25;
      cam.far = 16;
      cam.updateProjectionMatrix();
    }
    for (const o of [this.key, this.rim, this.fill, this.grid, this.camera, this.thumbnail]) o.layers.set(1);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.15;
    this.orbit.autoRotateSpeed = 1.25;
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Refit a held lens, but preserve a side view or manually inspected angle
    // when the workshop panels are hidden or restored.
    if (this.stats && (!this.entry.nearCamera || this.atPlayerEye)) this.reset();
    else if (this.stats && this.atElbow) this.inspectElbow();
  }
  get atPlayerEye() {
    const eye = this.entry?.nearCamera;
    return !!eye && this.camera.position.distanceToSquared(eye.position) < 1e-8 &&
      this.camera.quaternion.angleTo(eye.quaternion) < 1e-5;
  }
  get atElbow() {
    return !!this.entry?.nearCamera && this.orbit.enabled &&
      this.camera.position.clone().sub(this.orbit.target).distanceToSquared(elbowOffset) < 1e-8;
  }
  inspectElbow() {
    this.reset();
    this.camera.position.copy(this.orbit.target).add(elbowOffset);
    this.orbit.update();
  }
  private detail = creatureDetail([]);
  private level: CreatureLevel = 0;
  lodSplit: number | null = null;
  lodPair: readonly [CreatureLevel, CreatureLevel] = [0, 1];
  onLodDraw?: (level: CreatureLevel, calls: number) => void;
  get maxLevel() {
    return this.detail.maxLevel;
  }
  facesAt(level: CreatureLevel) {
    return this.stats.parts.reduce((total, m) => total + triangleCount(m, geometryAt(m.geometry, level)), 0);
  }
  verticesAt(level: CreatureLevel) {
    return this.stats.parts.reduce((total, m) => {
      const count = m instanceof T.InstancedMesh ? m.count : 1;
      return total + activeVertices(geometryAt(m.geometry, level)) * count;
    }, 0);
  }
  get hasLevels() {
    return this.detail.available;
  }
  setLevel(level: CreatureLevel) {
    if (level > this.maxLevel || !this.detail.available || this.level === level) return;
    this.detail.set(level);
    this.level = level;
    this.stats = measure(this.entry.roots);
  }
  select(e: Exhibit) {
    this.entry = e;
    this.time = 0.7;
    e.tick?.(this.time, 0);
    this.detail = creatureDetail(e.roots);
    this.detail.set(0);
    this.level = 0;
    this.stats = measure(e.roots);
    const { box, size, center } = this.stats;
    const span = Math.max(size.length(), 0.001);
    this.orbit.minDistance = span * 0.018;
    this.orbit.maxDistance = span * 22;
    if (!this.fixedGrid) {
      this.grid.position.set(center.x, box.min.y - 0.002 * span, center.z);
      this.grid.scale.setScalar(span * 0.48);
    }
    this.reset();
  }
  reset(yaw?: number, pitch?: number, sweep?: T.Box3) {
    this.orbit.autoRotate = false;
    this.orbit.enableDamping = false;
    this.orbit.update();
    this.orbit.enableDamping = true;
    const { entry } = this;
    // The workshop drives pose time externally, so a first-person exhibit can
    // retain the player's camera even while its own tick callback is suspended.
    if (yaw === undefined && pitch === undefined && entry.nearCamera) {
      heldCamera(this.camera, entry.nearCamera);
      this.orbit.target.set(0, 0, -eyeDistance).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    } else {
      const box = sweep ? this.stats.box.clone().union(sweep) : this.stats.box;
      const center = box.getCenter(this.orbit.target);
      const size = box.getSize(new T.Vector3());
      frame(this.camera, { center, size }, yaw ?? entry.yaw ?? 0.47, pitch ?? entry.pitch ?? 0.19, sweep ? .87 : .77);
    }
    this.orbit.update();
  }
  // Use the original hierarchy, including skeletons, joint parents and world-space shaders.
  // Only selected subtrees participate in the studio render layer.
  private paint(e: Exhibit, camera: T.PerspectiveCamera, mode: Mode, mini = false) {
    const r = this.renderer;
    const angle = ((mini ? -38 : this.angle) * Math.PI) / 180;
    this.key.position.set(Math.sin(angle), 1.12, Math.cos(angle));
    this.rim.position.set(-Math.sin(angle), 0.57, -Math.cos(angle));
    const contact = !mini && !!e.nearCamera && e.workshopKind === 'weapon' && mode === '光照';
    r.shadowMap.enabled = contact;
    for (const light of [this.key, this.rim]) {
      light.castShadow = contact;
      light.target.position.set(0, 0, contact ? -1.6 : 0);
      light.target.updateMatrixWorld();
      if (contact) light.position.setLength(8).add(light.target.position);
    }
    this.grid.visible =
      !mini && this.showGrid && e.id !== 'forest/sky' && (!!this.fixedGrid || !e.nearCamera || camera.fov === 32);
    r.toneMapping = mode === '光照' || mode === '白模' ? T.ACESFilmicToneMapping : T.NoToneMapping;
    r.toneMappingExposure = mini ? 1.2 : this.exposure;
    const parents = new Set<T.Object3D>();
    const restore: (() => void)[] = [];
    for (const root of e.roots) {
      let parent = root;
      while (parent.parent) parent = parent.parent;
      parents.add(parent);
      root.traverse((o) => {
        if (!(o instanceof T.Mesh) && !(mode === '光照' && (o instanceof T.Sprite || o instanceof T.Light)))
          return;
        // A ray-marching envelope would become an opaque box over its internal anatomy.
        if (o.userData.densityEnvelope && mode !== '光照' && mode !== '纹理') return;
        const mask = o.layers.mask;
        o.layers.enable(1);
        restore.push(() => {
          o.layers.mask = mask;
        });
        if (!(o instanceof T.Mesh) || mode === '光照') return;
        const mat = o.material;
        const uv = o.geometry.hasAttribute('uv');
        const change = (m: T.Material) => this.materials.get(m, mode, uv);
        o.material = Array.isArray(mat) ? mat.map(change) : change(mat);
        restore.push(() => {
          o.material = mat;
        });
        if (o instanceof T.InstancedMesh && mode !== '纹理') {
          const color = o.instanceColor;
          o.instanceColor = null;
          restore.push(() => {
            o.instanceColor = color;
          });
        }
      });
    }
    this.scene.add(...parents);
    try {
      this.gridDrawn = false;
      r.render(this.scene, camera);
      // Count the studio pass, including sprites but excluding the measurement grid.
      return r.info.render.calls - Number(this.gridDrawn);
    } finally {
      this.scene.remove(...parents);
      for (const fn of restore) fn();
    }
  }
  preview(e: Exhibit, canvas: HTMLCanvasElement) {
    const r = this.renderer;
    const w = canvas.width,
      h = canvas.height,
      d = r.getPixelRatio();
    if (e.tick && e.tick !== this.entry.tick) e.tick(0.7, 0);
    const b = measure(e.roots);
    this.thumbnail.aspect = w / h;
    if (e.nearCamera) heldCamera(this.thumbnail, e.nearCamera);
    else frame(this.thumbnail, b, e.yaw ?? 0.47, e.pitch ?? 0.22, 0.88);
    r.setScissorTest(true);
    r.setViewport(0, 0, w / d, h / d);
    r.setScissor(0, 0, w / d, h / d);
    try {
      this.paint(e, this.thumbnail, '光照', true);
      canvas.getContext('2d')!.drawImage(r.domElement, 0, r.domElement.height - h, w, h, 0, 0, w, h);
    } finally {
      r.setViewport(0, 0, this.host.clientWidth, this.host.clientHeight);
      r.setScissorTest(false);
    }
  }
  draw(dt: number) {
    if (!this.entry) return;
    if (this.running && this.entry.tick) {
      this.time += dt;
      this.entry.tick(this.time, dt);
    }
    this.orbit.autoRotate = this.spinning;
    if (this.orbit.enabled) this.orbit.update(dt);
    const r = this.renderer;
    if (this.hasLevels && this.lodSplit !== null) {
      // Sample animation only once. Each scissor sees the same camera and
      // pose. The hierarchy returns to the selected level after the draw.
      const w = this.host.clientWidth,
        h = this.host.clientHeight;
      const x = Math.round(w * this.lodSplit);
      r.setScissorTest(true);
      try {
        const [left, right] = this.lodPair;
        this.detail.set(left);
        r.setScissor(0, 0, x, h);
        const leftCalls = this.paint(this.entry, this.camera, this.mode);
        this.detail.set(right);
        r.setScissor(x, 0, w - x, h);
        const rightCalls = this.paint(this.entry, this.camera, this.mode);
        this.onLodDraw?.(left, leftCalls);
        this.onLodDraw?.(right, rightCalls);
      } finally {
        this.detail.set(this.level);
        r.setScissorTest(false);
      }
      return;
    }
    const calls = this.paint(this.entry, this.camera, this.mode);
    if (this.hasLevels) this.onLodDraw?.(this.level, calls);
    if (this.compare) {
      r.setScissorTest(true);
      r.setScissor(0, 0, this.host.clientWidth * this.divider, this.host.clientHeight);
      this.paint(this.entry, this.camera, this.mode === '白模' ? '光照' : '白模');
      r.setScissorTest(false);
    }
  }
}
