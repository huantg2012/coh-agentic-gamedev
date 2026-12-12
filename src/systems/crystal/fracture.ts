import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { CrystalPopulation, Species } from '@/generation/world-study/crystal-fauna';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import { needle, randomStream } from './forest';
import { weather } from './patina';
import { coverage } from './reveal';

// Use the creature's pitted shell and leave a little light inside fresh
// fractures. Tint comes from the baked species palette via instanceColor.
function splinterSurface() {
  const surface = weather(
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      metalness: 0.27,
      roughness: 0.37,
    }),
    true,
  );
  const weathered = surface.onBeforeCompile.bind(surface);
  surface.customProgramCacheKey = () => 'crystal-shard';
  surface.onBeforeCompile = (shader, renderer) => {
    weathered(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float vein=smoothstep(.54,.94,etch+.18*grainFine);
      totalEmissiveRadiance+=vColor.rgb*(.09+.46*vein+1.2*crack+.19*score)*(1.-.88*pit);
    `,
    );
  };
  return surface;
}

const LIFE_MS = 7000;
const PIECES = 72;
type Death = RiftPresentationView['events'][number];

// Splinters start throughout the volume of the old body, then fall into three
// uneven fans. Store the initial conditions once, never an enemy or a loot item.
function fracture(event: Death, species?: Species) {
  const rand = randomStream(event.sequence * 1701);
  const color = new T.Color(species ? parseInt(species.crystal, 16) : 0x55ecc7);
  const height =
    species?.kind === 'paint' ? 6 : species?.kind === 'animal' ? 18 : species?.kind === 'volume' ? 28 : 37;
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    const angle = rand() * 2 * Math.PI,
      side = Math.sin(angle),
      forward = Math.cos(angle);
    const chip = i >= 45;
    const hub = i % 3;
    const reach = chip ? 4 + rand() * 11 : rand() * 2.75;
    const h = 0.6 + height * rand();
    const loft = 5 + rand() * 27;
    const size = chip ? 0.38 + rand() * 0.71 : 0.72 + rand() * 1.27;
    const spin = rand() * 6.28;
    return {
      sourceX: side * rand() * 6,
      sourceZ: forward * rand() * 5,
      h,
      loft,
      landing: (loft + Math.sqrt(loft * loft + 4 * 102 * h)) / 204,
      x: side * reach + (chip ? 0 : [0, -5, 4][hub]!),
      z: forward * reach + (chip ? 0 : [0, 2, -3][hub]!),
      angle,
      spin,
      size,
      length: chip ? 1.4 + rand() * 3.8 : (hub === 0 ? 5 : 2.7) + rand() * 8.5,
      lean: chip ? 1.08 + rand() * 0.45 : 0.24 + rand() * 0.89,
      tone: color
        .clone()
        .lerp(new T.Color(0xd9fffa), rand() ** 4 * 0.41)
        .multiplyScalar(0.3 + rand() ** 2 * 1.92),
      fadeAt: 4.8 + rand() * 0.86,
    };
  });
  return { position: { ...event.position }, start: event.elapsedMs, pieces };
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
  ) {
    this.batch = new T.InstancedMesh(needle(), splinterSurface(), Math.max(1, capacity) * PIECES);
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
      if (event.kind === 'enemy-death' && frame.elapsedMs - event.elapsedMs < LIFE_MS)
        this.piles.push(fracture(event, this.family?.[event.id]));
    }
    for (let i = this.piles.length - 1; i >= 0; i--) {
      const { position, start, pieces } = this.piles[i]!;
      const ms = frame.elapsedMs - start;
      if (ms >= LIFE_MS) {
        this.piles.splice(i, 1);
        continue;
      }
      const light = coverage(visibilityAt(position));
      if (!light || ms < 0) continue;
      const age = ms * 0.001;
      for (const p of pieces) {
        const u = Math.min(1, age / p.landing);
        const travel = 1 - (1 - u) ** 2;
        const bounced = Math.max(0, age - p.landing);
        const y = u < 1 ? p.h + age * (p.loft - age * 102) : Math.max(0, bounced * (13 - 86 * bounced));
        const scale = light * (1 - T.MathUtils.smoothstep(age, p.fadeAt, LIFE_MS * 0.001));
        pose.position.set(
          position.x + T.MathUtils.lerp(p.sourceX, p.x, travel),
          y + 0.08,
          position.y + T.MathUtils.lerp(p.sourceZ, p.z, travel),
        );
        pose.rotation.set(0, p.angle, p.lean + (1 - travel) * p.spin, 'YXZ');
        pose.scale.set(p.size * scale, p.length * scale, p.size * 0.73 * scale);
        pose.updateMatrix();
        batch.setMatrixAt(batch.count, pose.matrix);
        tint.copy(p.tone).multiplyScalar(0.3 + 0.7 * scale + 1.4 * Math.exp(-age * 7));
        batch.setColorAt(batch.count++, tint);
      }
    }
    batch.visible = batch.count > 0;
    if (batch.visible) {
      batch.instanceMatrix.needsUpdate = true;
      batch.instanceColor!.needsUpdate = true;
    }
  }
}
