import { humanoid } from './humanoid';
import { part, source, type ModelBank } from './models';
import { apparition, coverage } from './reveal';
import { Fractures } from './fracture';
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

// Each GLB joint carries a rigid section of shell. Solve the two links in
// body space and counter-rotate the paw so only the airborne toes curl.
function bindLeg(leg: T.Object3D, shin: T.Object3D, foot: T.Object3D) {
  const upper = shin.position.length();
  const lower = foot.position.length();
  const restUpper = shin.position.clone().normalize();
  const restLower = foot.position.clone().normalize();
  const toe = leg.position.clone().add(shin.position).add(foot.position);
  // The authored knee is the pole. Hocks bend opposite to front knees.
  const axis = toe.clone().sub(leg.position).normalize();
  const pole = restUpper.clone().addScaledVector(axis, -axis.dot(restUpper)).normalize();
  const target = new T.Vector3(),
    knee = new T.Vector3();
  const lowerRotation = new T.Quaternion(),
    flex = new T.Quaternion();
  const bend = new T.Vector3(1, 0, 0);
  return (inverseBody: T.Quaternion, x: number, y: number, z: number, curl: number) => {
    target
      .set(toe.x + x, toe.y + y, toe.z + z)
      .applyQuaternion(inverseBody)
      .sub(leg.position);
    const distance = T.MathUtils.clamp(target.length(), Math.abs(upper - lower) + 0.02, upper + lower - 0.02);
    axis.copy(target).normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const away = Math.sqrt(Math.max(0, upper * upper - along * along));
    knee.copy(pole).addScaledVector(axis, -axis.dot(pole)).setLength(away).addScaledVector(axis, along);
    target.copy(axis).multiplyScalar(distance).sub(knee).normalize();
    leg.quaternion.setFromUnitVectors(restUpper, knee.normalize());
    lowerRotation.setFromUnitVectors(restLower, target);
    shin.quaternion.copy(leg.quaternion).invert().multiply(lowerRotation);
    foot.quaternion
      .copy(lowerRotation)
      .invert()
      .multiply(inverseBody)
      .multiply(flex.setFromAxisAngle(bend, curl));
  };
}

export function remnant(
  models: ModelBank,
  id: string,
  texture: T.Texture,
  accent = 0x46ffdf,
  grade: MasterGrade = 'medium',
  reflection?: T.Texture | null,
) {
  if (id === 'Bearer' || id === 'Choir') return humanoid(models, id, texture, accent, grade, reflection);
  if (id !== 'Loom' && id !== 'Hound') throw new Error('未知的晶化动物 ' + id);
  const root = cloneSections(part(source(models, 'remnants').root, id));
  const joint = (name: string) => root.getObjectByName(root.name + name)!;
  const hound = root.name === 'Hound',
    spider = root.name === 'Loom';
  const mask = joint('Mask'),
    bloom = joint('Bloom'),
    jaw = joint('Jaw');
  const tail = joint('Tail'),
    tip = joint('Tip'),
    crest = joint('Crest');
  const fangs = spider ? [joint('FangL'), joint('FangR')] : [];
  const ears = hound ? [joint('EarL'), joint('EarR')] : [];
  const spinner = spider ? joint('Spinner') : undefined;
  const load = grade === 'low' ? 0 : grade === 'medium' ? 0.5 : 1;
  const legs = Array.from({ length: hound ? 4 : 8 }, (_, i) => {
    const id = String(i);
    return bindLeg(joint('Leg' + id), joint('Shin' + id), joint('Foot' + id));
  });
  const inverseBody = new T.Quaternion();
  const rollAxis = new T.Vector3(0, 0, 1);
  const surfaces = new Map<T.Material, T.MeshStandardMaterial>();
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.castShadow = true;
    if (!surfaces.has(m.material)) {
      const mat = sectionSurface(m.material);
      if (mat.name === 'Glass') {
        mat.color.set(accent).multiplyScalar(0.34);
        mat.roughness = 0.24;
        mat.metalness = 0.39;
      }
      if (mat.name === 'Vein' || mat.name === 'Marrow') mat.color.set(accent);
      surfaces.set(m.material, mat);
    }
    m.material = surfaces.get(m.material);
  });
  const mineral = dressRemnant(root, grade);
  const aura = flare(mask, texture, accent, 12, spider ? 1.28 : 0.11, hound ? 5.13 : 6.44);
  const secondEye = hound ? flare(mask, texture, accent, 3, 0.11, 5.13) : undefined;
  if (secondEye) {
    aura.position.x = -2.26;
    secondEye.position.x = 2.26;
  }
  const warning = new T.PointLight(0xff4019, 0, 52, 1.6);
  warning.position.set(0, spider ? 13 : 19, hound ? 14 : 8);
  root.add(warning);
  let step = 0,
    last = 0;
  return {
    root,
    reveal: apparition(root),
    pose(
      enemy: Frame['enemies'][number],
      time: number,
      hit: boolean,
      light: number,
      walkingSeconds?: number,
    ) {
      const dt = T.MathUtils.clamp(time - last, 0, 0.1);
      last = time;
      const { phase, progress: p } = enemy.attack;
      // Blend the last braced pose into extension instead of teleporting
      // the jaw and forefeet on the first frame of the strike.
      const extension = T.MathUtils.smoothstep(p, 0, 0.46);
      const wind =
        phase === 'windup' ? T.MathUtils.smoothstep(p, 0, 1) : phase === 'strike' ? 1 - extension : 0;
      const strike =
        phase === 'strike' ? extension : phase === 'recover' ? 1 - T.MathUtils.smoothstep(p, 0, 1) : 0;
      const bound = enemy.restraint?.snared || enemy.motionSuppressed;
      const dormant = enemy.activity.phase !== 'active';
      const velocity = Math.hypot(enemy.velocity.x, enemy.velocity.y);
      const stride = spider ? 3.61 : 4.39;
      const speed = bound ? 0 : Math.min(1, velocity / 35);
      // The planted half-cycle covers two half strides at world speed.
      // Phase follows distance, with shorter steps at walking speeds.
      // The turntable can seek backwards. Its mock walk provides actual time
      // spent moving so a paused frame never depends on the previous selection.
      if (walkingSeconds !== undefined)
        step = ((Math.PI * walkingSeconds * 35) / (2 * stride)) % (2 * Math.PI);
      else if (speed)
        step = (step + (Math.PI * dt * Math.min(82, velocity)) / (2 * stride * speed)) % (2 * Math.PI);
      const breath = Math.sin(time * 1.91 + 0.13 * Math.cos(time));
      const rest = (1 - speed) * (1 - wind - strike);
      const sway = Math.sin(step) * speed;
      const sink = Math.cos(2 * step) * speed;
      const yaw = Math.PI / 2 - (enemy.attack.facingAngle ?? enemy.facing);
      const vx = (enemy.velocity.x * Math.cos(yaw) - enemy.velocity.y * Math.sin(yaw)) / (velocity || 1);
      const vz = (enemy.velocity.x * Math.sin(yaw) + enemy.velocity.y * Math.cos(yaw)) / (velocity || 1);
      const lunge = strike * 4.6 - wind * 1.85;
      const roll = (bound ? 0.16 : 0) + 0.043 * sway;
      const bob =
        0.27 * breath -
        (spider ? 0.21 : 0.38) * (speed + sink) -
        wind * 1.61 -
        (dormant ? 0.73 : 0) -
        (hit ? 0.47 : 0);
      root.position.set(
        enemy.position.x + Math.sin(yaw) * lunge,
        bob,
        enemy.position.y + Math.cos(yaw) * lunge,
      );
      root.rotation.set(0, yaw, roll, 'YXZ');
      inverseBody.setFromAxisAngle(rollAxis, -roll);

      // Alternate diagonals on the hound and two sets of four on the loom.
      // Keep the hind feet planted while the first pair opens for the strike.
      for (let i = 0; i < legs.length; i++) {
        const side = i % 2 ? 1 : -1;
        const cycle = ((step + ((i >> 1) % 2 === i % 2 ? Math.PI : 0)) % (2 * Math.PI)) / Math.PI;
        const reach = cycle < 1 ? 1 - 2 * cycle : 2 * T.MathUtils.smoothstep(cycle, 1, 2) - 1;
        const lift = cycle < 1 ? 0 : Math.sin(Math.PI * cycle) ** 2 * speed;
        const stretch = reach * stride * speed;
        const front = i < 2;
        const rise = front ? wind * (spider ? 8.2 : 3.41) : 0;
        const advance = front ? wind * (spider ? 2.7 : 2.1) + strike * (hound ? 3.7 : 2.76) : 0;
        legs[i]!(
          inverseBody,
          stretch * vx + side * (0.53 * lift + (front ? 1.7 * wind : 0)),
          (spider ? 3.84 : 2.51) * lift + rise - bob,
          stretch * vz + advance - 0.72 * lunge,
          lift * 0.37 + (front ? wind * 0.68 : 0),
        );
      }
      mask.rotation.set(
        0.056 * breath - 0.39 * wind + 0.37 * strike - (hit ? 0.54 : 0),
        0.13 * Math.sin(time * 1.7),
        0.084 * breath,
      );
      if (hound) {
        const sniff = rest * Math.max(0, Math.sin(time * 1.07)) ** 5;
        mask.rotation.x += 0.15 * sniff + 0.043 * load + 0.038 * sink;
        jaw.rotation.x = -0.027 + 0.036 * breath + 0.49 * wind + 0.08 * strike + 0.09 * speed;
        for (let i = 0; i < ears.length; i++) {
          const ear = ears[i]!;
          const flick = Math.max(0, Math.sin(time * 3.72 + i * 1.61)) ** 12;
          ear.rotation.set(
            -0.49 * wind - 0.24 * speed - 0.17 * rest * flick - (hit ? 0.55 : 0),
            (i ? 1 : -1) * (0.16 * breath + 0.34 * sniff),
            (i ? -1 : 1) * (0.28 * wind + 0.16 * rest * flick),
          );
        }
        tail.rotation.set(
          0.14 * breath + 0.46 * wind - 0.16 * strike,
          0.37 * Math.sin(time * 2.26 + step),
          -0.09 * sway,
        );
        tip.rotation.set(
          0.097 * Math.sin(time * 1.91 - 0.42) + 0.15 * sway,
          0.31 * Math.sin(time * 2.26 + step - 1.18),
          0.09 * breath,
        );
        crest.rotation.x = 0.037 * breath + 0.041 * sink - 0.19 * wind + 0.14 * strike;
      } else {
        spinner!.rotation.set(
          0.16 * breath - 0.24 * wind,
          0.21 * Math.sin(time * 1.67) - 0.12 * sway,
          0.11 * sink,
        );
        bloom.rotation.set(
          0.037 * breath - 0.12 * wind + 0.18 * strike - 0.043 * load,
          0.052 * sway,
          0.06 * Math.sin(time * 1.42),
        );
        for (let i = 0; i < 2; i++)
          fangs[i]!.rotation.set(
            0.13 * breath - 0.44 * wind + 0.31 * strike,
            (i ? 1 : -1) * (0.15 + 0.091 * Math.sin(time * 2.19 + i) + 0.31 * wind - 0.16 * strike),
            0,
          );
      }
      aura.scale.setScalar(
        hound ? 0.78 + 7.6 * wind + 0.17 * breath : (dormant ? 2 : 5.4) + 16 * wind + 0.71 * breath,
      );
      aura.material.color.set(wind + strike > 0 ? 0xff693a : accent);
      if (secondEye) {
        secondEye.scale.copy(aura.scale);
        secondEye.material.color.copy(aura.material.color);
      }
      warning.intensity = (wind + strike) * 76 * light;
      if (hit) mineral.emissive.setRGB(0.67, 0.24, 0.11);
      else if (bound) mineral.emissive.setRGB(0.02, 0.21, 0.32);
      else mineral.emissive.set(accent).multiplyScalar(0.013 + 0.009 * breath + 0.071 * wind);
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
    );
    if (family) this.colonies = new Colonies(scene, context, family, grade);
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
