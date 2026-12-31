import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { spall } from '../cinder/colonies';
import { fired } from '../cinder/fired';
import { chip, chipMaterial } from '../basin/colonies';
import {
  basinSpecies,
  kilnSpecies,
  type CrystalPopulation,
  type Species,
} from '@/generation/world-study/crystal-fauna';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import { randomStream } from './forest';
import { inlayGeometry, inlayMaterial } from './inlay';
import { collapse } from './cast-motion';
import { coverage } from './reveal';
import { flushParticles } from './instances';

// Break across a second oblique plane below the polished tip. Retain
// the green root and let instanceColor carry the species into the fresh cut.
function splinter() {
  const geometry = inlayGeometry(8);
  const p = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const sheen = T.MathUtils.smoothstep(y, 0.28, 0.93);
    const salt = 0.047 + sheen * (0.51 + 0.21 * color.getY(i));
    p.setXYZ(i, x * (0.44 + 0.41 * y) + 0.21 * y, y * (0.72 + 0.19 * x - 0.13 * z), z);
    color.setXYZ(i, color.getX(i) * 0.6 + salt, color.getY(i) * 0.86 + salt, color.getZ(i) * 0.85 + salt);
  }
  geometry.computeVertexNormals();
  geometry.name = '新断晶片';
  return geometry;
}

const LIFE_MS = 7000;
const PIECES = 72;
type Death = RiftPresentationView['events'][number];

// Splinters start throughout the volume of the old body, then fall into three
// uneven fans. Store the initial conditions once, never an enemy or a loot item.
function fracture(event: Death, species?: Species, body?: string, field?: RiftDevRuntimeContext['crystal']) {
  const layer = event.position.layer ?? field?.layer?.(event.id) ?? 0;
  const elevation = event.position.elevation ?? field?.floorAt?.(event.position.x, event.position.y, layer) ?? 0;
  const delay = Math.max(0, collapse(body ?? species?.id ?? '') - 0.295);
  const rand = randomStream(event.sequence * 1701);
  const color = new T.Color(species ? parseInt(species.crystal, 16) : 0x55ecc7);
  const height =
    species?.kind === 'paint' ? 6 : species?.kind === 'animal' ? 18 : species?.kind === 'volume' ? 28 : 37;
  const push = event.impact?.family ? event.impact : undefined;
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    const angle = rand() * 2 * Math.PI,
      side = Math.sin(angle),
      forward = Math.cos(angle);
    const chip = i >= 45;
    const hub = i % 3;
    const reach = chip ? 4 + rand() * 11 : rand() * 2.75;
    const h = 0.6 + height * rand() * (delay ? 0.36 : 1);
    // Carry the final hit into the collapse. A rising backhand throws
    // chips higher, a downstroke packs them low.
    const impulse = push ? (push.force ?? 1) * (chip ? 7.5 : 3.2) : 0;
    const loft = Math.max(1, 5 + rand() * 27 + impulse * (push?.lift ?? 0));
    const size = chip ? 0.38 + rand() * 0.71 : 0.82 + rand() * 1.39;
    const spin = rand() * 6.28;
    const x = side * reach + (chip ? 0 : [0, -5, 4][hub]!) + impulse * (push?.x ?? 0);
    const z = forward * reach + (chip ? 0 : [0, 2, -3][hub]!) + impulse * (push?.y ?? 0);
    // Work in the landing plane of each shard, including falls off a bridge.
    const floor = field?.floorAt?.(event.position.x + x, event.position.y + z, layer) ?? elevation;
    const drop = Math.max(.08, h + (elevation - floor));
    const impact = Math.sqrt(loft * loft + 408 * drop);
    return {
      sourceX: side * rand() * 6,
      sourceZ: forward * rand() * 5,
      h: drop,
      floor,
      loft,
      landing: (loft + impact) / 204,
      rebound: Math.min(18, impact * (chip ? 0.22 : 0.13)),
      x,
      z,
      angle: angle + Math.PI / 2,
      spin,
      size,
      length: chip ? 1.4 + rand() * 3.8 : (hub === 0 ? 5 : 2.7) + rand() * 8.5,
      lean: chip ? 1.08 + rand() * 0.45 : 0.18 + rand() * (hub === 0 ? 0.78 : 1.05),
      tone: color
        .clone()
        .lerp(new T.Color(0xd9fffa), rand() ** 4 * 0.41)
        .multiplyScalar(0.23 + rand() ** 2 * 1.54),
      fadeAt: 4.8 + rand() * 0.86,
    };
  });
  return {
    position: { ...event.position, layer },
    start: event.elapsedMs + delay * 1000,
    expires: event.elapsedMs + LIFE_MS,
    pieces,
  };
}

export class Fractures {
  private readonly piles: ReturnType<typeof fracture>[] = [];
  private seen = 0;
  private readonly pose = new T.Object3D();
  private readonly tint = new T.Color();
  private readonly batch: T.InstancedMesh;
  constructor(
    scene: T.Scene,
    private readonly family: CrystalPopulation | undefined,
    capacity: number,
    private readonly fallen?: (id: string) => string | undefined,
    private readonly field?: RiftDevRuntimeContext['crystal'],
  ) {
    const basin = family && Object.values(family).some(basinSpecies);
    const ash = family && Object.values(family).some(kilnSpecies);
    this.batch = new T.InstancedMesh(
      basin ? chip() : ash ? spall() : splinter(),
      basin ? chipMaterial() : ash ? fired('porcelain') : inlayMaterial(),
      Math.max(1, capacity) * PIECES,
    );
    this.batch.name = 'fractured-lamellae';
    this.batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.batch.setColorAt(0, this.tint);
    this.batch.instanceColor!.setUsage(T.DynamicDrawUsage);
    this.batch.frustumCulled = false;
    this.batch.count = 0;
    this.batch.castShadow = this.batch.receiveShadow = true;
    scene.add(this.batch);
  }
  update(frame: RiftPresentationView, visibilityAt: RiftDevRuntimeContext['visibilityAt']) {
    const { batch, pose, tint } = this;
    batch.count = 0;
    // The shared event window rolls over on unrelated hits. Only use it to
    // start the effect, then advance by simulation time (including pauses).
    for (const event of frame.events) {
      if (event.sequence <= this.seen) continue;
      this.seen = event.sequence;
      if (event.kind === 'enemy-death' && frame.elapsedMs < event.elapsedMs + LIFE_MS)
        this.piles.push(fracture(event, this.family?.[event.id], this.fallen?.(event.id), this.field));
    }
    for (let i = this.piles.length - 1; i >= 0; i--) {
      const { position, start, expires, pieces } = this.piles[i]!;
      // Test the same absolute deadline used on admission. Fractional frame
      // timestamps can round a subtraction down at the exact expiry frame.
      if (frame.elapsedMs >= expires) {
        this.piles.splice(i, 1);
        continue;
      }
      const ms = frame.elapsedMs - start;
      const light = coverage(visibilityAt(position));
      if (!light || ms < 0) continue;
      const age = ms * 0.001;
      for (const p of pieces) {
        const u = Math.min(1, age / p.landing);
        const travel = 1 - (1 - u) ** 2;
        const bounced = Math.max(0, age - p.landing);
        const y =
          u < 1 ? p.h + age * (p.loft - age * 102) : Math.max(0, bounced * (p.rebound - 102 * bounced));
        const rock = Math.sin(bounced * 42) * Math.exp(-bounced * 16);
        const scale = light * (1 - T.MathUtils.smoothstep(age, p.fadeAt, (expires - start) * 0.001));
        pose.position.set(
          position.x + T.MathUtils.lerp(p.sourceX, p.x, travel),
          p.floor + y + 0.08,
          position.y + T.MathUtils.lerp(p.sourceZ, p.z, travel),
        );
        pose.rotation.set(
          (1 - u) * p.spin,
          p.angle + rock * 0.13,
          p.lean + (1 - travel) * p.spin + 0.23 * rock,
          'YXZ',
        );
        pose.scale.set(p.size * scale, p.length * scale, p.size * 0.73 * scale);
        pose.updateMatrix();
        batch.setMatrixAt(batch.count, pose.matrix);
        tint.copy(p.tone).multiplyScalar(0.3 + 0.7 * scale + 1.4 * Math.exp(-age * 7));
        batch.setColorAt(batch.count++, tint);
      }
    }
    flushParticles(batch);
  }
}
