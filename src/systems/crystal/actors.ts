import { apparition, coverage } from './reveal';
import { Fractures } from './fracture';
import { Colonies } from './colonies';
import { weather } from './patina';
import * as T from 'three';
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

export function remnant(template: T.Object3D, texture: T.Texture, accent = 0x46ffdf) {
  const root = template.clone();
  const joint = (name: string) => root.getObjectByName(root.name + name)!;
  const spine = joint('Spine'),
    mask = joint('Mask');
  const hound = root.name === 'Hound',
    spider = root.name === 'Loom';
  const limbs = Array.from({ length: hound ? 4 : spider ? 8 : 0 }, (_, i) => ({
    leg: joint('Leg' + i),
    shin: joint('Shin' + i),
  }));
  const jaw = joint('Jaw'),
    tail = joint('Tail');
  const sides = (limbs.length ? [] : ['L', 'R']).map((id) => ({
    arm: joint('Arm' + id),
    claw: joint('Claw' + id),
    leg: joint('Leg' + id),
    shin: joint('Shin' + id),
  }));
  const surfaces = new Map<T.Material, T.MeshStandardMaterial>();
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.castShadow = true;
    if (!surfaces.has(m.material)) {
      const mat = weather(m.material.clone(), true);
      if (mat.name === 'Glass') {
        mat.color.set(accent).multiplyScalar(0.51);
        mat.roughness = 0.24;
        mat.metalness = 0.39;
      }
      if (mat.name === 'Vein' || mat.name === 'Marrow') mat.color.set(accent);
      surfaces.set(m.material, mat);
    }
    m.material = surfaces.get(m.material);
  });
  const aura = flare(mask, texture, accent, 12, spider ? 1.2 : 3.4, hound ? 7.5 : 5.1);
  const warning = new T.PointLight(0xff4019, 0, 52, 1.6);
  warning.position.set(0, spider ? 13 : hound ? 19 : 25, hound ? 14 : 8);
  root.add(warning);
  let step = 0,
    last = 0;
  return {
    root,
    reveal: apparition(root),
    pose(enemy: Frame['enemies'][number], time: number, hit: boolean, light: number) {
      const speed = Math.min(1, Math.hypot(enemy.velocity.x, enemy.velocity.y) / 35);
      const dt = Math.max(0, Math.min(0.1, time - last));
      last = time;
      step += dt * speed * 7.7;
      const { phase, progress: p } = enemy.attack;
      const wind = phase === 'windup' ? p : 0;
      const strike = phase === 'strike' ? 1 : phase === 'recover' ? 1 - p : 0;
      const breath = Math.sin(time * 2 + step * 0.3);
      const bound = enemy.restraint?.snared || enemy.motionSuppressed;
      const dormant = enemy.activity.phase !== 'active';
      const tilt = dormant ? 0.34 : enemy.state === 'chase' ? -0.055 : 0;
      root.position.set(enemy.position.x, Math.abs(Math.sin(step)) * speed * 0.65, enemy.position.y);
      root.rotation.y = Math.PI / 2 - (enemy.attack.facingAngle ?? enemy.facing);
      if (limbs.length) {
        const gait = step * (hound ? 1.34 : 1.65);
        const lunge = strike * 4.6 - wind * 1.85;
        root.position.x += Math.sin(root.rotation.y) * lunge;
        root.position.z += Math.cos(root.rotation.y) * lunge;
        root.position.y = 0.44 * breath + 0.62 * Math.abs(Math.sin(gait)) * speed - 1.6 * wind;
        root.rotation.z = (bound ? 0.24 : 0) + 0.034 * Math.sin(gait) * speed;
        mask.rotation.set(
          0.056 * breath - 0.39 * wind + 0.37 * strike - (hit ? 0.54 : 0),
          0.13 * Math.sin(time * 1.7),
          0.084 * breath,
        );
        if (hound) {
          jaw.rotation.x = 0.06 + 0.062 * breath + 0.51 * wind + 0.17 * strike;
          tail.rotation.y = 0.34 * Math.sin(time * 2.6 + step);
        }
        limbs.forEach(({ leg, shin }, i) => {
          const side = i % 2 ? 1 : -1;
          const cycle = gait + (Math.floor(i / 2) % 2 === i % 2 ? Math.PI : 0);
          const stride = Math.sin(cycle) * speed,
            lift = Math.max(0, Math.cos(cycle)) * speed;
          if (spider) {
            leg.rotation.y = side * stride * 0.27;
            leg.rotation.z = side * (lift * 0.17 + (i < 2 ? wind * 0.46 - strike * 0.13 : 0.012 * breath));
            shin.rotation.z = -side * (lift * 0.24 + 0.045 * breath);
          } else {
            leg.rotation.x = stride * 0.53 + (i < 2 ? -0.37 * wind + 0.31 * strike : 0);
            shin.rotation.x = lift * 0.72 - 0.09 * stride;
          }
        });
      } else {
        spine.rotation.set(
          0.17 + tilt + 0.036 * breath - 0.45 * wind + 0.55 * strike - (hit ? 0.38 : 0),
          0.14 * Math.sin(step) * speed,
          0.05 * breath + (bound ? 0.28 : 0),
        );
        mask.rotation.set(-0.14 + 0.19 * wind, 0.16 * Math.sin(time * 1.4), 0.15 * Math.cos(time * 0.67));
        sides.forEach(({ arm, claw, leg, shin }, i) => {
          const swing = (i ? 1 : -1) * Math.sin(step) * speed;
          leg.rotation.x = swing * 0.56;
          shin.rotation.x = Math.max(0, Math.cos(step) * (i ? 1 : -1)) * 0.73 * speed;
          arm.rotation.x = -0.18 - swing * 0.4 - wind * 2.15 - strike * 1.41;
          arm.rotation.z = (i ? 1 : -1) * (0.08 + 0.11 * breath + wind * 0.42);
          claw.rotation.x = -0.14 - 0.15 * breath - wind * 0.6;
        });
      }
      aura.scale.setScalar((dormant ? 2 : 6) + wind * 16 + breath);
      (aura.material as T.SpriteMaterial).color.set(wind + strike > 0 ? 0xff693a : accent);
      warning.intensity = (wind + strike) * 76 * light;
      for (const [base, mat] of surfaces) {
        if (hit) mat.emissive.setRGB(1.5, 0.53, 0.22);
        else if (bound) mat.emissive.setRGB(0.02, 0.37, 0.52);
        else if (mat.name === 'Glass' || mat.name === 'Vein' || mat.name === 'Marrow')
          mat.emissive
            .set(accent)
            .multiplyScalar(
              (mat.name === 'Marrow' ? 2.4 : mat.name === 'Glass' ? 0.089 : 0.56) * (0.83 + 0.23 * breath),
            );
        else mat.emissive.copy((base as T.MeshStandardMaterial).emissive);
      }
    },
  };
}

export class Actors {
  private readonly fractures: Fractures;
  private readonly colonies?: Colonies;
  private readonly enemies = new Map<string, ReturnType<typeof remnant>>();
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
  private readonly model = new T.Object3D();
  private readonly color = new T.Color();
  private readonly targets: MeleeTarget[] = [];
  constructor(
    private context: RiftDevRuntimeContext,
    scene: T.Scene,
    models: T.Group,
    tex: T.Texture,
  ) {
    const family = context.crystal!.hosts.getCrystalExposure()?.population;
    this.fractures = new Fractures(
      scene,
      family,
      context.readPresentationFrame().enemies.length + context.crystal!.hosts.getSubjects().length,
    );
    if (family) this.colonies = new Colonies(scene, context, family);
    for (const enemy of context.readPresentationFrame().enemies) {
      const row = family?.[enemy.id];
      const name = row?.id ?? (context.crystal!.isRewriter(enemy.id) ? 'Choir' : 'Bearer');
      const model = remnant(models.getObjectByName(name)!, tex, row ? parseInt(row.crystal, 16) : undefined);
      this.enemies.set(enemy.id, model);
      scene.add(model.root);
    }
    for (const mesh of [this.thorns, this.bulbs, this.floaters]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
  }
  dispose() {
    this.colonies?.dispose();
  }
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
    this.model.position.set(x, y, z);
    this.model.rotation.set(0, spin, lean, 'YXZ');
    this.model.scale.set(w, h, d);
    this.model.updateMatrix();
    batch.setMatrixAt(batch.count, this.model.matrix);
    batch.setColorAt(batch.count++, this.color.set(shade));
  }
  update(frame: Frame, time: number) {
    this.fractures.update(frame, this.context.visibilityAt);
    for (const actor of this.enemies.values()) actor.root.visible = false;
    for (const enemy of frame.enemies) {
      const actor = this.enemies.get(enemy.id);
      if (!actor || enemy.hp <= 0) continue;
      const light = actor.reveal(enemy.visibility, time);
      if (!light) continue;
      actor.pose(
        enemy,
        time,
        frame.events.some(
          (e) => e.id === enemy.id && e.kind === 'enemy-hit' && frame.elapsedMs - e.elapsedMs < 105,
        ),
        light,
      );
    }
    const { hosts } = this.context.crystal!;
    this.targets.length = 0;
    hosts.collectMeleeTargets(this.targets);
    const batches = [this.thorns, this.bulbs, this.floaters];
    for (const b of batches) b.count = 0;
    if (this.colonies) this.colonies.update(frame, time);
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
    for (const b of batches) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
  }
}
