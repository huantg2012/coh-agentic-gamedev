import * as T from 'three';
import type { PresentationPoint, RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { CREATURE_BOUNDS } from '@/generated/rift-creature-bounds';
import { CREATURE_LOD } from '@/generated/rift-creature-lod';
import { creatureDetail, geometryAt, type CreatureLevel } from './creature-lod';

export type CreatureKind = keyof typeof CREATURE_LOD;
export type CreatureRule = {
  mode: 'screen' | 'distance';
  exitPct: number;
  enterPct: number;
  distantExitPct: number;
  distantEnterPct: number;
  maxLevel: number;
  delayMs: number;
  recoverMs: number;
  openingMs: number;
  meleeRange: number;
  distance: number;
  returnPct: number;
};
export function creatureBounds(key: string) {
  const boxes = CREATURE_BOUNDS[key];
  if (!boxes) return;
  return { body: new T.Box3().setFromArray(boxes[0]), sweep: new T.Box3().setFromArray(boxes[1]) };
}

// Let Three test the camera and the sun independently. A skinned character
// cannot use the bind-pose geometry sphere: a moving arm can extend past it.
export function cullSkin(root: T.Object3D, sweep: T.Box3) {
  const world = sweep.clone(),
    matrix = new T.Matrix4();
  const intersectsFrustum = (frustum: T.Frustum) => {
    if (!matrix.equals(root.matrixWorld)) {
      matrix.copy(root.matrixWorld);
      world.copy(sweep).applyMatrix4(matrix);
    }
    return frustum.intersectsBox(world);
  };
  root.traverse((part) => {
    if (!(part instanceof T.SkinnedMesh)) return;
    part.frustumCulled = true;
    Object.assign(part, { intersectsFrustum });
  });
}

// One camera transform per frame. The gameplay camera uses WebGL clip space.
// Project the full extent even at the edge of the screen. Only reject boxes
// wholly outside a common clip plane. -1 means the subject is outside the view.
export class CreatureView {
  private readonly vp = new T.Matrix4();
  private readonly mvp = new T.Matrix4();
  private readonly model = new T.Matrix4();
  private readonly corner = new T.Vector4();
  private readonly instance = new T.Matrix4();
  revision = 0;

  begin(camera: T.PerspectiveCamera) {
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  patrol(box: T.Box3, x: number, z: number, facing: number, elevation = 0) {
    this.model.makeRotationY(Math.PI / 2 - facing).setPosition(x, elevation, z);
    return this.project(box, this.model);
  }

  // A host shares one instanced draw. Choose the largest visible growth, not
  // the width of the host or the empty space between two moving plumes.
  colony(mesh: T.InstancedMesh, placement?: T.Matrix4) {
    const geometry = geometryAt(mesh.geometry, 0);
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    let max = -1;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.instance);
      if (placement) this.instance.premultiply(placement);
      max = Math.max(max, this.project(box, this.instance));
    }
    return max;
  }

  project(box: T.Box3, transform: T.Matrix4) {
    this.mvp.multiplyMatrices(this.vp, transform);
    const { min, max } = box;
    let left = Infinity,
      bottom = Infinity,
      right = -Infinity,
      top = -Infinity,
      outside = 63;
    let near = false;
    for (let i = 0; i < 8; i++) {
      const { x, y, z, w } = this.corner
        .set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, 1)
        .applyMatrix4(this.mvp);
      outside &=
        (x < -w ? 1 : 0) |
        (x > w ? 2 : 0) |
        (y < -w ? 4 : 0) |
        (y > w ? 8 : 0) |
        (z < -w ? 16 : 0) |
        (z > w ? 32 : 0);
      if (z <= -w || w <= 0) {
        near = true;
        continue;
      }
      const u = x / w,
        v = y / w;
      left = Math.min(left, u);
      right = Math.max(right, u);
      bottom = Math.min(bottom, v);
      top = Math.max(top, v);
    }
    if (outside) return -1;
    return near ? 1 : Math.max(right - left, top - bottom) * 0.5;
  }
}

// The same first-sighting threshold is used in the studio. An unprotected
// actor always passes through LOD 1 before it can enter LOD 2.
export function initialLevel(rule: CreatureRule, size: number | undefined, distance: number): CreatureLevel {
  return rule.mode === 'distance' || size === undefined
    ? distance > rule.distance
      ? 1
      : 0
    : size < rule.exitPct / 100
      ? 1
      : 0;
}

export class CreatureSelection {
  private lastMs = -Infinity;
  private belowSince = Infinity;
  private holdUntil = -Infinity;
  private wasInCombat = false;
  private revision = 0;
  level?: CreatureLevel;
  readonly rule: CreatureRule;
  private readonly detail: ReturnType<typeof creatureDetail>;
  constructor(
    readonly kind: CreatureKind,
    root: T.Object3D,
  ) {
    this.rule = CREATURE_LOD[kind];
    this.detail = creatureDetail([root]);
  }

  // Forget the decision, not the mesh. A corpse retains its last live pose.
  reset() {
    this.wasInCombat = false;
    this.level = undefined;
    this.belowSince = Infinity;
    this.lastMs = this.holdUntil = -Infinity;
  }

  patrol(
    view: CreatureView | undefined,
    body: T.Box3 | undefined,
    enemy: RiftPresentationEnemy,
    player: PresentationPoint,
    ms: number,
    hit = false,
  ) {
    const { x, y } = enemy.position;
    const distance = Math.hypot(x - player.x, y - player.y);
    const size = body && view?.patrol(body, x, y, enemy.attack.facingAngle ?? enemy.facing, enemy.position.elevation);
    const combat =
      distance <= this.rule.meleeRange || enemy.attack.phase !== 'idle' || (enemy.pounce ?? 0) > 0 || hit;
    // The first authored patrol slot keeps its identity after a kill.
    const opening = enemy.id === 'ENM_INF_01' && ms < this.rule.openingMs;
    this.follow(view, size, distance, ms, combat, opening);
  }

  follow(
    view: CreatureView | undefined,
    size: number | undefined,
    distance: number,
    ms: number,
    combat = false,
    lock = false,
  ) {
    const r = this.rule;
    const revision = view?.revision ?? 0;
    if (ms < this.lastMs || revision !== this.revision) this.reset();
    this.revision = revision;
    this.lastMs = ms;
    const previous = this.level;
    let level = previous ?? initialLevel(r, size, distance);
    if (r.mode === 'distance' || size === undefined) {
      level = distance > (previous === 1 ? (r.distance * r.returnPct) / 100 : r.distance) ? 1 : 0;
    } else {
      if (this.wasInCombat && !combat) this.holdUntil = ms + r.recoverMs;
      this.wasInCombat = combat;
      if (combat) {
        level = 0;
        this.belowSince = Infinity;
      } else if (size < 0) {
        // Keep shadow geometry unchanged. Re-evaluate on re-entry unless
        // an opening, recovery or titan pass is still protected.
        this.belowSince = Infinity;
        if (!lock && ms >= this.holdUntil) this.level = undefined;
        return;
      } else if (size >= r.enterPct / 100 || (level === 2 && size >= r.distantEnterPct / 100)) {
        level = size >= r.enterPct / 100 ? 0 : 1;
        this.belowSince = Infinity;
      } else if (
        lock ||
        level >= r.maxLevel ||
        level >= this.detail.maxLevel ||
        size >= (level === 0 ? r.exitPct : r.distantExitPct) / 100
      ) {
        this.belowSince = Infinity;
      } else {
        this.belowSince = Math.min(this.belowSince, ms);
        if (ms - this.belowSince >= r.delayMs && ms >= this.holdUntil) {
          level = level === 0 ? 1 : 2;
          this.belowSince = Infinity;
        }
      }
    }
    this.level = level;
    this.detail.set(level);
  }
}
