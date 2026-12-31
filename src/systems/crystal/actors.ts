import { creatureBounds, cullSkin, CreatureSelection, type CreatureView } from './creature-screen';
import { mantle } from '../basin/heart';
import { scatterContact } from './contact-effects';
import { batchLegs } from './leg-batches';
import { animalMotion } from './animal-motion';
import { CastMember, neutral, type Performance } from './cast-motion';
import { humanoid } from './humanoid';
import { modelWorld, part, source, type ModelBank } from './models';
import { apparition, coverage } from './reveal';
import { Fractures } from './fracture';
import { flushParticles } from './instances';
import { Colonies } from './colonies';
import { dressRemnant } from './fauna-inlay';
import { cloneSections, sectionSurface } from './fauna-sections';
import { weather } from './patina';
import * as T from 'three';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { MeleeTarget } from '../weapon-swing';
import { sampleVolumeDensity } from '../volume-presence';
import { needle, randomStream } from './forest';

type Frame = RiftPresentationView;
export function add(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  material: T.Material,
  x = 0,
  y = 0,
  z = 0,
  w = 1,
  h = 1,
  d = 1,
) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}
export const alloy = (color: number, metalness = 0.35) =>
  weather(new T.MeshStandardMaterial({ color, roughness: 0.59, metalness }), false);
export const lit = (color: number) => new T.MeshBasicMaterial({ color });
export function glowTexture() {
  const size = 96,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x / size - 0.5, y / size - 0.5) * 2;
      data.set([255, 255, 255, Math.round(255 * Math.pow(Math.max(0, 1 - r), 3))], (x + y * size) * 4);
    }
  const tex = new T.DataTexture(data, size, size);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export function flare(parent: T.Object3D, tex: T.Texture, color: number, size: number, y: number, z = 0) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: tex, color, blending: T.AdditiveBlending, depthWrite: false }),
  );
  sprite.scale.setScalar(size);
  sprite.position.set(0, y, z);
  parent.add(sprite);
  return sprite;
}

export function remnant(
  models: ModelBank,
  id: string,
  texture: T.Texture,
  accent = 0x46ffdf,
  grade: MasterGrade = 'medium',
  reflection?: T.Texture | null,
) {
  const world = modelWorld(models, id === 'Bearer' ? 'bearer' : id === 'Choir' ? 'choir' : 'remnants');
  const bounds = creatureBounds([world, id, grade].join('/'));
  if (id === 'Bearer' || id === 'Choir') {
    const actor = humanoid(models, id, texture, accent, grade, reflection);
    if (bounds) cullSkin(actor.root, bounds.sweep);
    return { ...actor, bounds };
  }
  if (id !== 'Loom' && id !== 'Hound') throw new Error('未知的晶化动物 ' + id);
  const template = part(source(models, 'remnants').root, id);
  const basin = world === 'ruptured-film';
  const layered = basin || world === 'cinder-ridge';
  const gradeKey = basin ? 'basinGrade' : 'ashGrade';
  const root = layered ? template.clone() : cloneSections(template);
  // These animals carry articulated deposits in the exported file. Keep
  // one layer and its owning pivot. Never share its hit flash with the hide.
  let growth: T.MeshStandardMaterial | undefined;
  if (layered) {
    for (const level of ['low', 'medium', 'severe']) {
      const skin = root.getObjectsByProperty('isMesh', true).find((o) => o.userData[gradeKey] === level);
      if (!(skin instanceof T.Mesh)) throw new Error('裂隙缺少污染附着层 ' + id + '/' + level);
      if (grade !== level) skin.removeFromParent();
      else {
        growth = skin.material.clone() as T.MeshStandardMaterial;
        skin.material = growth;
      }
    }
  }
  const joint = (name: string) => root.getObjectByName(root.name + name)!;
  const hound = root.name === 'Hound',
    spider = root.name === 'Loom';
  const mask = joint('Mask');
  const motion = animalMotion(root, hound, grade === 'low' ? 0 : grade === 'medium' ? 0.5 : 1);
  const surfaces = new Map<T.Material, T.MeshStandardMaterial>();
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.castShadow = true;
    if (m.material === growth) return;
    if (!surfaces.has(m.material)) {
      const mat = layered ? (m.material.clone() as T.MeshStandardMaterial) : sectionSurface(m.material);
      if (mat.name === 'Glass') {
        mat.color.set(accent).multiplyScalar(0.34);
        mat.roughness = 0.24;
        mat.metalness = 0.39;
      }
      if (mat.name === 'Vein') mat.color.set(accent);
      if (mat.name === 'Marrow') mat.color.set(accent).multiplyScalar(0.38);
      surfaces.set(m.material, mat);
    }
    m.material = surfaces.get(m.material);
  });
  const mineral = growth ?? dressRemnant(root, grade);
  if (spider && bounds) batchLegs(root, bounds.sweep);
  const eyeY = basin ? (hound ? 0.66 : 4.43) : layered ? (hound ? 0.45 : 0.28) : spider ? 1.28 : 0.11;
  const eyeZ = hound ? (basin ? 6.7 : layered ? 6.04 : 5.13) : basin ? 8.27 : 6.44;
  const aura = flare(mask, texture, accent, 12, eyeY, eyeZ);
  const secondEye = hound || basin ? flare(mask, texture, accent, 3, eyeY, eyeZ) : undefined;
  if (secondEye) {
    secondEye.position.x = basin ? (hound ? 3.23 : 2.39) : layered ? 2.72 : 2.26;
    aura.position.x = -secondEye.position.x;
  }
  const warning = new T.PointLight(0xff4019, 0, 52, 1.6);
  warning.position.set(0, spider ? 13 : 19, hound ? 14 : 8);
  root.add(warning);
  return {
    root,
    bounds,
    reveal: apparition(root, false, true),
    pose(
      enemy: Frame['enemies'][number],
      time: number,
      hit: boolean,
      light: number,
      walkingSeconds?: number,
      performance: Performance = neutral,
    ) {
      const { crouch, wind, strike, breath, dormant, bound, flash, life } = motion(
        enemy,
        time,
        walkingSeconds,
        performance,
      );
      aura.scale.setScalar(
        hound
          ? 0.78 + 4.9 * crouch + 7.6 * wind + 0.17 * breath
          : (dormant ? 2 : 5.4) + 16 * wind + 0.71 * breath,
      );
      aura.material.color.set(wind + strike > 0 ? 0xff693a : accent);
      aura.scale.multiplyScalar(life);
      if (secondEye) {
        secondEye.scale.copy(aura.scale);
        secondEye.material.color.copy(aura.material.color);
      }
      warning.intensity = (wind + strike) * 76 * light * life;
      if (hit || flash) mineral.emissive.setRGB(0.67, 0.24, 0.11).multiplyScalar(hit ? 1 : flash);
      else if (bound) mineral.emissive.setRGB(0.02, 0.21, 0.32);
      else mineral.emissive.set(accent).multiplyScalar(0.013 + 0.009 * breath + 0.071 * wind);
      mineral.emissive.multiplyScalar(life);
      for (const [base, mat] of surfaces) {
        if (hit || flash) mat.emissive.setRGB(0.69, 0.189, 0.055).multiplyScalar(hit ? 1 : flash);
        else if (bound) mat.emissive.setRGB(0.02, 0.37, 0.52);
        else if (mat.name === 'Glass' || mat.name === 'Vein' || mat.name === 'Marrow')
          mat.emissive
            .set(accent)
            .multiplyScalar(
              (mat.name === 'Marrow' ? 0.63 : mat.name === 'Glass' ? 0.089 : 0.56) * (0.83 + 0.23 * breath),
            );
        else mat.emissive.copy((base as T.MeshStandardMaterial).emissive);
        mat.emissive.multiplyScalar(life);
      }
    },
  };
}

export class Actors {
  private readonly fractures: Fractures;
  private readonly colonies?: Colonies;
  private readonly enemies = new Map<
    string,
    { actor: ReturnType<typeof remnant>; cast: CastMember; detail: CreatureSelection }
  >();
  private sequence = 0;
  private readonly thorns = new T.InstancedMesh(
    needle(),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
    4096,
  );
  private readonly bulbs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), lit(0xffffff), 1024);
  private readonly floaters = new T.InstancedMesh(
    new T.OctahedronGeometry(),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    4096,
  );
  private readonly hearts?: T.InstancedMesh;
  private readonly batches: T.InstancedMesh[] = [this.thorns, this.bulbs, this.floaters];
  private readonly model = new T.Object3D();
  private readonly color = new T.Color();
  private readonly targets: MeleeTarget[] = [];
  constructor(
    private context: RiftDevRuntimeContext,
    scene: T.Scene,
    models: ModelBank,
    tex: T.Texture,
    grade: MasterGrade = 'medium',
    reflection?: T.Texture | null,
  ) {
    const family = context.crystal!.hosts.getCrystalExposure()?.population;
    this.fractures = new Fractures(
      scene,
      family,
      context.readPresentationFrame().enemies.length + context.crystal!.hosts.getSubjects().length,
      (id) => this.enemies.get(id)?.cast.species,
      context.crystal,
    );
    if (family) this.colonies = new Colonies(scene, context, family, grade);
    if (modelWorld(models, 'remnants') === 'ruptured-film') {
      this.hearts = mantle();
      this.hearts.name = 'basin/host-heart';
      this.batches.push(this.hearts);
    }
    const variations = new Map<string, number>();
    for (const enemy of context.readPresentationFrame().enemies) {
      const row = family?.[enemy.id];
      const name = row?.id ?? (context.crystal!.isRewriter(enemy.id) ? 'Choir' : 'Bearer');
      const model = remnant(
        models,
        name,
        tex,
        row ? parseInt(row.crystal, 16) : undefined,
        grade,
        reflection,
      );
      const index = variations.get(name) ?? 0;
      variations.set(name, index + 1);
      // Aim through the torso, above a quadruped's feet and below a
      // humanoid's headgear. The box belongs to this world's loaded mesh.
      context.crystal?.controls.focus?.register(enemy.id,
        row?.name ?? (name === 'Choir' ? '改写体' : '渗透体'), model.bounds?.body.max.y ?? 40, row?.kind === 'animal');
      this.enemies.set(enemy.id, {
        actor: model,
        cast: new CastMember(name, index),
        detail: new CreatureSelection(name === 'Bearer' || name === 'Choir' ? 'human' : 'animal', model.root),
      });
      scene.add(model.root);
    }
    for (const mesh of this.batches) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0, this.color);
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      scene.add(mesh);
    }
  }
  dispose() {
    this.colonies?.dispose();
  }
  private markLayer = 0;
  private mark(
    batch: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    shade: number,
    lean = 0,
    spin = 0,
  ) {
    if (batch.count >= batch.instanceMatrix.count) return;
    this.model.position.set(x, y + (this.context.crystal?.floorAt?.(x, z, this.markLayer) ?? 0), z);
    this.model.rotation.set(0, spin, lean, 'YXZ');
    this.model.scale.set(w, h, d);
    this.model.updateMatrix();
    batch.setMatrixAt(batch.count, this.model.matrix);
    batch.setColorAt(batch.count++, this.color.set(shade));
  }
  update(frame: Frame, time: number, view?: CreatureView) {
    this.fractures.update(frame, this.context.visibilityAt);
    for (const event of frame.events) {
      if (event.sequence <= this.sequence) continue;
      this.sequence = event.sequence;
      if (event.kind !== 'player-hit') this.enemies.get(event.id)?.cast.register(event);
    }
    for (const { actor, cast } of this.enemies.values()) {
      actor.root.visible = false;
      const dead = cast.fallen(frame.elapsedMs);
      if (!dead) continue;
      // This pose has no body, no AI and no target. Use the current line of
      // sight to the last position even after the sim has removed the enemy.
      const light = actor.reveal(this.context.visibilityAt(dead.position) * dead.opacity, time);
      if (!light) continue;
      actor.pose(dead.enemy, dead.time, false, light, undefined, cast.motion);
      actor.root.position.y += dead.enemy.position.elevation ?? 0;
    }
    for (const enemy of frame.enemies) {
      const member = this.enemies.get(enemy.id);
      if (!member || enemy.hp <= 0) continue;
      const { actor, cast, detail } = member;
      cast.live(enemy, frame.elapsedMs);
      const light = actor.reveal(enemy.visibility, time);
      if (!light) {
        cast.hide();
        detail.reset();
        continue;
      }
      detail.patrol(
        view,
        actor.bounds?.body,
        enemy,
        frame.player.position,
        frame.elapsedMs,
        !!cast.motion.response,
      );
      actor.pose(enemy, time + cast.offset, false, light, undefined, cast.motion);
      actor.root.position.y += enemy.position.elevation ?? 0;
      cast.remember(enemy, time + cast.offset);
    }
    const { hosts } = this.context.crystal!;
    this.targets.length = 0;
    hosts.collectMeleeTargets(this.targets);
    const { batches } = this;
    for (const b of batches) b.count = 0;
    if (this.colonies) this.colonies.update(frame, time, view);
    else
      for (const host of hosts.getSubjects()) {
        const control = hosts.getToolVisualControl(host.id);
        const volume = hosts.getVolumePresenceFrame(host.id);
        if (
          volume?.hasPresence &&
          Math.hypot(volume.coreX - frame.player.position.x, volume.coreY - frame.player.position.y) <
            this.context.crystal!.range() + Math.hypot(volume.rect.w, volume.rect.h)
        ) {
          // Sample the live density field, including its holes and moving margins.
          const r = volume.rect;
          const random = randomStream(561);
          for (let j = 0; j < 900; j++) {
            const x = r.x + random() * r.w,
              z = r.y + random() * r.h;
            const density = sampleVolumeDensity(volume, x, z);
            const y = random() * 36 + Math.sin(time * 2 + j) * 3;
            if (density < 0.08) continue;
            const light = coverage(this.context.visibilityAt({ x, y: z }));
            if (!light) continue;
            const size = (0.24 + Math.min(1, density) * 1.18) * light;
            this.mark(
              this.floaters,
              x,
              y,
              z,
              size * 0.54,
              size * 2,
              size * 0.54,
              control
                ? 0x42829a
                : volume.hazardActive && density >= volume.dangerThreshold
                  ? 0xfaa353
                  : 0x85e3bc,
              time + j,
            );
          }
        }
        if (
          host.form.portfolio !== 'bing' ||
          Math.hypot(host.position.x - frame.player.position.x, host.position.y - frame.player.position.y) >
            this.context.crystal!.range() + 224
        )
          continue;
        const inflated = hosts.getVisualSignal(host.id) === 'inflated';
        for (const pos of hosts.getColonyTiles(host.id)) {
          const light = coverage(this.context.visibilityAt(pos));
          if (!light) continue;
          const rand = randomStream(pos.x * 378 + pos.y);
          for (let j = 0; j < 43; j++) {
            const x = pos.x + rand() * 30 - 15,
              z = pos.y + rand() * 30 - 15;
            const h = (2 + rand() * 6) * (inflated ? 1.54 : 1) * light;
            const tilt = 0.26 * Math.sin(time + x * 0.3);
            this.mark(this.thorns, x, 0, z, 1.7 * light, h, 1.4 * light, control ? 0x25425c : 0xb63c4b, tilt);
            this.mark(
              this.bulbs,
              x - tilt * h * 0.78,
              h * 0.78,
              z,
              0.92 * light,
              0.64 * light,
              0.92 * light,
              control ? 0x578485 : 0xff6837,
            );
          }
        }
      }
    for (const target of this.targets) {
      const pos = target.getPosition();
      const light = coverage(this.context.visibilityAt(pos));
      if (!light) continue;
      const h = hosts.getVisualPin(target.hostId ?? '')?.kind === 'volume' ? 18 : 9;
      if (this.hearts) {
        const phase = time * 2.4 + pos.x * 0.074 + pos.y * 0.026;
        const breath = 0.94 + 0.052 * Math.sin(phase);
        const y = h + 0.33 * Math.sin(phase);
        this.mark(
          this.hearts,
          pos.x,
          y,
          pos.y,
          breath * light,
          1.19 * light,
          breath * light,
          0xffffff,
          0.079 * Math.sin(phase),
          pos.y + time * 0.23,
        );
        this.mark(this.bulbs, pos.x, y, pos.y, 2.71 * light, 3.21 * breath * light, 2.71 * light, 0xffad73);
        continue;
      }
      this.mark(this.bulbs, pos.x, h, pos.y, 3 * light, 4 * light, 3 * light, 0xffd889);
      for (let i = 0; i < 10; i++)
        this.mark(
          this.thorns,
          pos.x,
          0,
          pos.y,
          2 * light,
          h + 6,
          1.4 * light,
          0xf77658,
          0.42 + Math.sin(i + time) * 0.22,
          i * 0.63,
        );
    }
    for (const event of frame.events) {
      const age = (frame.elapsedMs - event.elapsedMs) / 1000;
      if (
        age < 0 ||
        age > 0.6 ||
        event.kind !== 'enemy-hit' ||
        this.context.visibilityAt(event.position) <= 0
      )
        continue;
      const rand = randomStream(event.sequence);
      this.markLayer = event.position.layer ?? 0;
      if (event.impact) {
        scatterContact(
          event,
          age,
          this.enemies.get(event.id)?.cast.species,
          rand,
          (x, y, z, w, h, color, lean, spin) => this.mark(this.bulbs, x, y, z, w, h, w, color, lean, spin),
        );
        continue;
      }
      for (let i = 0; i < 24; i++) {
        const x = event.position.x + (rand() - 0.5) * age * 70,
          z = event.position.y + (rand() - 0.5) * age * 70;
        const y = 12 + rand() * 19 + age * rand() * 33 - age * age * 130;
        this.mark(
          this.bulbs,
          x,
          y,
          z,
          0.66 - age,
          3 * (0.65 - age),
          0.66 - age,
          i % 3 ? 0xff6431 : 0xffdf88,
          age * 11 + i,
        );
      }
    }
    this.markLayer = 0;
    for (const trap of frame.tools.pressures)
      this.mark(this.floaters, trap.x, 2, trap.y, trap.radius, 2, trap.radius, 0x71cabc);
    for (const lure of frame.tools.soundLures) this.mark(this.bulbs, lure.x, 4, lure.y, 2, 3, 2, 0x80fff8);
    for (const seam of frame.tools.seams)
      for (let i = 0; i < 33; i++)
        this.mark(
          this.bulbs,
          seam.ax + ((seam.bx - seam.ax) * i) / 32,
          3,
          seam.ay + ((seam.by - seam.ay) * i) / 32,
          0.7,
          2,
          0.7,
          0xffc370,
        );
    for (const b of batches) flushParticles(b);
  }
}
