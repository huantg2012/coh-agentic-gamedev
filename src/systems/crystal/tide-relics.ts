import { fieldProp } from '@/systems/crystal/sites/install';
import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { Vector2 } from '@/types/game-types';
import { keeperEyeHeight } from '@/config/rift-distance';
import { flare, lit } from './actors';
import { randomStream } from './forest';
import { apparition } from './reveal';
import { inlayMaterial } from './inlay';
import { fibreSite, strandedItem, wetFibre, type PrepareDropModel } from './gear-fibres';
import { tideGate } from './gear-beacon';
import { Fittings, type Point, rainSkin } from './fittings';

function exitBeacon(frame: RiftPresentationView, texture: T.Texture, skin: T.Material, mineral: T.Material) {
  const root = new T.Group(),
    tide = new T.Group(),
    wisps = new T.Group();
  root.name = 'exit';
  root.position.set(frame.exit.position.x, frame.exit.position.elevation ?? 0, frame.exit.position.y);
  root.add(tide, wisps);
  const current = new Fittings(),
    flecks = new Fittings();
  const rand = randomStream(32250);
  const gate = tideGate(root, skin, mineral, rand);
  // Keep the centre open at eye height. The tide splits to both sides of
  // the sight line, joining above the worn wheel.
  for (let i = 0; i < 8; i++) {
    const a = 2.41 * i,
      r = 6.38 + rand() * 5.33;
    const path = Array.from({ length: 9 }, (_, j): Point => {
      const t = j / 8,
        b = a - t * 2.17,
        w = r * Math.sin(t * Math.PI);
      return [
        w * Math.sin(b) - 2.82 * Math.sin(t * 7.12),
        t * (67 + rand() * 6),
        w * Math.cos(b) + 2.13 * Math.sin(t * 8.85),
      ];
    });
    current.line(path, [0.06, 0.52, 0.19, 0.47, 0.29, 0.019], i % 3 ? 0x4ec6b6 : 0xb2ffec, 0, 25, 5);
  }
  current.line(
    [
      [1, 0, -1],
      [-2, 21, 1],
      [2.71, 49, -3.13],
      [-2.19, 67, 0.82],
      [-0.6, 76, 2],
    ],
    [0.24, 1.28, 0.23, 1.46, 0.05],
    0xdcfff3,
    0,
    32,
    6,
  );
  const luster = lit(0xffffff);
  luster.vertexColors = true;
  current.mount(tide, luster);
  for (let i = 0; i < 39; i++) {
    const a = rand() * Math.PI * 2,
      h = 6 + rand() * 60,
      r = 3 + rand() * 11;
    flecks.part(
      new T.OctahedronGeometry(1).scale(0.48, 0.66 + rand() * 1.18, 0.32),
      i % 4 ? 0x88e6ce : 0xe7fff4,
      [r * Math.cos(a), h, r * Math.sin(a)],
      0,
      [0.33, a, -0.33],
    );
  }
  flecks.mount(wisps, luster);
  const glow = flare(tide, texture, 0x54ebd3, 103, 31);
  const beacon = new T.PointLight(0x58ffd8, 850, 83, 1.45);
  beacon.position.y = 12;
  root.add(beacon);
  root.add(fieldProp('grove', 'apron'));
  const reveal = apparition(root, true);
  return {
    root,
    update(value: number, time: number, seek = false) {
      beacon.intensity = 850 * reveal(value, time, seek);
      if (!root.visible) return;
      gate(time);
      tide.rotation.y = 0.107 * time;
      wisps.rotation.y = -0.123 * time;
      wisps.position.y = 2.3 * Math.sin(time * 1.28);
      glow.scale.setScalar(93 + 9 * Math.sin(time * 1.9));
      tide.scale.y = 1 + 0.009 * Math.sin(time * 1.27);
    },
  };
}

export function landmarks(scene: T.Scene, initial: RiftPresentationView, texture: T.Texture) {
  const skin = rainSkin(0.52),
    fibre = wetFibre(),
    mineral = inlayMaterial();
  skin.side = T.DoubleSide;
  const piles = initial.piles.map((pile) => {
    const item = fibreSite(pile, fibre, mineral);
    scene.add(item.root);
    return item;
  });
  const exit = exitBeacon(initial, texture, skin, mineral);
  scene.add(exit.root);
  return watchLandmarks(scene, piles, exit, () => strandedItem(fibre));
}

type SearchPile = { root: T.Group; update(state: RiftPresentationView['piles'][number], time: number, seek?: boolean): void };

/** Search piles sit on walkable ground. Only test a lit, in-frame drop
 * awaiting its first notice, never the terrain or the whole scene. */
function pileOcclusion(piles: readonly SearchPile[]) {
  const cast = new T.Raycaster();
  const hits: T.Intersection[] = [];
  const hitMesh = (node: T.Object3D) => {
    if (!hits.length && node instanceof T.Mesh && node.material.depthWrite) node.raycast(cast, hits);
  };
  // Recheck just the last blocking triangle in its current pose. Opening
  // a pile or moving to its side can expose the same item immediately.
  const cover = new WeakMap<Readonly<Vector2>, T.Intersection>();
  let recent: T.Intersection | undefined;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), point = new T.Vector3();
  function stillCovered({ object, face }: T.Intersection) {
    if (!face || !(object instanceof T.Mesh) || !object.material.depthWrite) return false;
    for (let node: T.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
    object.getVertexPosition(face.a, a).applyMatrix4(object.matrixWorld);
    object.getVertexPosition(face.b, b).applyMatrix4(object.matrixWorld);
    object.getVertexPosition(face.c, c).applyMatrix4(object.matrixWorld);
    const side = object.material.side;
    const hit = side === T.BackSide ? cast.ray.intersectTriangle(c, b, a, true, point)
      : cast.ray.intersectTriangle(a, b, c, side === T.FrontSide, point);
    return !!hit && cast.ray.origin.distanceToSquared(hit) <= cast.far ** 2;
  }
  return (eye: Readonly<Vector2> & {elevation?: number}, position: Readonly<Vector2> & {elevation?: number}) => {
    const { ray } = cast;
    ray.origin.set(eye.x, keeperEyeHeight + (eye.elevation ?? 0), eye.y);
    // Aim through the displayed item, above the bare marker. A ray at
    // floor level can slip under an arched pile hiding the whole weapon.
    ray.direction.set(position.x, 3.5 + (position.elevation ?? 0), position.y).sub(ray.origin);
    cast.far = ray.direction.length();
    ray.direction.normalize();
    // A batch can leave several objects at the same position.
    const last = cover.get(position) ?? recent;
    if (last && stillCovered(last)) return true;
    hits.length = 0;
    // A 32-unit radius includes the lid and the raised crystal tips.
    for (const { root } of piles) {
      if (!root.visible || root.position.distanceToSquared(ray.origin) > (cast.far + 32) ** 2 ||
          ray.distanceSqToPoint(root.position) > 32 ** 2) continue;
      root.traverseVisible(hitMesh);
      if (hits[0]) {
        recent = hits[0];
        cover.set(position, recent);
        return true;
      }
    }
    return false;
  };
}

export function watchLandmarks(
  scene: T.Scene,
  piles: SearchPile[],
  exit: { update(visibility: number, time: number, seek?: boolean): void },
  createDrop: () => ReturnType<typeof strandedItem>,
) {
  type Drop = ReturnType<typeof strandedItem>;
  const active = new Map<string, Drop>();
  const spare: Drop[] = [];
  const known = (item: RiftPresentationView['groundItems'][number]) => active.has(item.id);
  let prepareModel: PrepareDropModel | undefined;
  function addDrop() {
    const drop = createDrop();
    if (prepareModel) drop.prepare(prepareModel);
    scene.add(drop.root);
    return drop;
  }
  function prepareDrops(compile: PrepareDropModel) {
    prepareModel = compile;
    // Compile one empty marker with the rest of the level. This must
    // neither request an asset nor expose an unrevealed item's identity.
    if (!active.size && !spare.length) {
      const marker = addDrop();
      marker.root.visible = false;
      spare.push(marker);
    }
  }
  const update = (frame: RiftPresentationView, time: number,
    visibility: RiftDevRuntimeContext['visibilityAt'], seek = false) => {
    for (let i = 0; i < piles.length; i++) piles[i]!.update(frame.piles[i]!, time, seek);
    exit.update(visibility(frame.exit.position), time, seek);
    // The scene compacts and rewrites these records in place. Bind the
    // model lease to the item's stable ID, never the array slot. Removing
    // the first item must not restart the other items' in-flight shaders.
    const items = frame.groundItems;
    if (active.size && (active.size !== items.length || !items.every(known))) {
      const keep = new Set(items.map(item => item.id));
      for (const [id, drop] of active) {
        if (keep.has(id)) continue;
        active.delete(id);
        drop.reveal(0, time);
        drop.release();
        spare.push(drop);
      }
    }
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      let drop = active.get(item.id);
      if (!drop) {
        drop = spare.pop() ?? addDrop();
        active.set(item.id, drop);
      }
      let offset = 0;
      for (let j = i - 1; j >= 0; --j) {
        const p = items[j]!.position;
        if (p.x === item.position.x && p.y === item.position.y && p.layer === item.position.layer) offset++;
      }
      drop.place(item, time, offset);
    }
  };
  function dispose() {
    active.forEach(drop => drop.release());
    active.clear();
    spare.length = 0;
  }
  return Object.assign(update, { prepareDrops, dropObscured: pileOcclusion(piles), dispose });
}
