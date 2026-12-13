import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { part, source, type ModelBank } from './models';
import { apparition } from './reveal';

// Model-space measurements, in metres. Both figures stand on the same plane.
// A walk action contains two footfalls and is played in place.
const figures = {
  Bearer: { file: 'bearer', scale: 20.4, cycle: 0.69632, eye: 'BearerLumen' },
  Choir: { file: 'choir', scale: 17.68, cycle: 0.84, eye: 'ChoirPearl' },
} as const;
const inlay = { low: 'CrystalLow', medium: 'CrystalMedium', severe: 'CrystalSevere' } as const;

function actions(root: T.Object3D, clips: T.AnimationClip[]) {
  const mixer = new T.AnimationMixer(root);
  function action(key: string) {
    const clip = T.AnimationClip.findByName(clips, key);
    if (!clip) throw new Error('污染体缺少动作 ' + key);
    const player = mixer.clipAction(clip).setLoop(T.LoopOnce, 0).play();
    player.clampWhenFinished = true;
    player.paused = true;
    function sample(progress: number, weight: number) {
      player.time = player.getClip().duration * T.MathUtils.clamp(progress, 0, 1);
      player.setEffectiveWeight(weight);
    }
    return Object.assign(sample, { duration: clip.duration });
  }
  const idle = action('Idle'),
    walk = action('Walk');
  const fight = { windup: action('Windup'), strike: action('Strike'), recover: action('Recover') };
  const breath = idle.duration;
  return (enemy: RiftPresentationEnemy, seconds: number, stride: number, stepWeight: number) => {
    const { phase, progress: p } = enemy.attack;
    // The combat simulation is authoritative. Entry and exit ease into the
    // current stance, while joint clips meet exactly at impact and release.
    const weight =
      phase === 'windup'
        ? T.MathUtils.smoothstep(p, 0, 0.18)
        : phase === 'recover'
          ? 1 - T.MathUtils.smoothstep(p, 0.74, 1)
          : phase === 'strike'
            ? 1
            : 0;
    const awake = enemy.activity.phase === 'active';
    const t = seconds * (awake ? 1 : 0.29);
    idle((t / breath) % 1, (1 - weight) * (1 - stepWeight));
    walk(stride, (1 - weight) * stepWeight);
    fight.windup(p, phase === 'windup' ? weight : 0);
    fight.strike(p, phase === 'strike' ? weight : 0);
    fight.recover(p, phase === 'recover' ? weight : 0);
    mixer.update(0);
  };
}

/** The Blender skins share mesh and texture storage. Bones, animation state,
 * light response and disclosure uniforms belong to a single live individual.
 */
export function humanoid(
  models: ModelBank,
  id: keyof typeof figures,
  texture: T.Texture,
  accent: number,
  grade: MasterGrade,
  reflection?: T.Texture | null,
) {
  const spec = figures[id];
  const figureScale = spec.scale;
  const { root: body, clips } = source(models, spec.file);
  const root = new T.Group();
  root.name = id;
  const figure = clone(body);
  figure.scale.setScalar(figureScale);
  root.add(figure);
  // Remove the unused shells completely. A white pass or a turntable must
  // show precisely the facets present at this level of contamination.
  for (const name of Object.values(inlay)) {
    const panel = part(figure, name);
    if (name !== inlay[grade]) panel.removeFromParent();
  }
  const animate = actions(figure, clips);
  // The clips plant the sole exactly, but interpolating two bent legs can
  // temporarily lengthen the chain. Measure both ankles in figure space. This
  // stays independent of the camera and the showroom turntable's transform.
  const point = new T.Vector3();
  function ankle(side: string) {
    const foot = part(figure, 'Foot' + side);
    function elevation() {
      point.set(0, 0, 0);
      for (let node: T.Object3D | null = foot; node && node !== figure; node = node.parent)
        point.multiply(node.scale).applyQuaternion(node.quaternion).add(node.position);
      return point.y;
    }
    const rest = elevation();
    return () => elevation() - rest;
  }
  const left = ankle('L'),
    right = ankle('R');
  const surfaces = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  figure.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    if (o instanceof T.SkinnedMesh) o.frustumCulled = false;
    const base = o.material as T.MeshStandardMaterial;
    let mat = surfaces.get(base);
    if (!mat) surfaces.set(base, (mat = base.clone()));
    if (reflection) {
      // Echo the openings in the canopy, especially on the otherwise black
      // cut faces. The warm local lighting still comes from the carried lamp.
      mat.envMap = reflection;
      mat.envMapIntensity = mat.name === 'BearerInlay' || mat.name === 'Mineral' ? 0.65 : 0.33;
    }
    o.material = mat;
  });
  const eye = part(figure, 'Eye');
  const aura = new T.Sprite(
    new T.SpriteMaterial({ map: texture, color: accent, blending: T.AdditiveBlending, depthWrite: false }),
  );
  eye.add(aura);
  const warning = new T.PointLight(0xff491c, 0, 48, 1.65);
  eye.add(warning);
  warning.position.z = 0.105;
  let last = -Infinity,
    x = 0,
    z = 0,
    travel = 0,
    weight = 0;
  return {
    root,
    reveal: apparition(root),
    pose(enemy: RiftPresentationEnemy, time: number, hit: boolean, light: number, walkingSeconds?: number) {
      const { position, attack, velocity } = enemy;
      const { phase, progress: p } = attack;
      const held = enemy.restraint?.snared || enemy.motionSuppressed;
      const idle = enemy.activity.phase !== 'active';
      const speed = held || idle ? 0 : Math.hypot(velocity.x, velocity.y);
      const amount = T.MathUtils.smoothstep(speed, 0, 17);
      const dt = time - last;
      const cycle = spec.cycle * figureScale;
      if (walkingSeconds !== undefined) {
        // The studio supplies a seekable distance clock. Never accumulate
        // motion between thumbnail generation and the following selection.
        travel = walkingSeconds * 35;
        weight = amount;
      } else if (dt < 0 || dt > 0.24) {
        weight = amount;
        if (dt < 0) travel = 0;
      } else if (dt > 0) {
        // Distance, not wall time, governs planted feet. Ignore teleports and
        // don't invent steps when the controller is pinned against a trunk.
        const moved = Math.hypot(position.x - x, position.y - z);
        if (speed > 0 && moved < Math.max(1, speed * dt * 3)) travel += moved;
        weight += (amount - weight) * (1 - Math.exp(-dt * 16));
      }
      last = time;
      x = position.x;
      z = position.y;
      const wind =
        phase === 'windup'
          ? T.MathUtils.smoothstep(p, 0, 1)
          : phase === 'strike'
            ? 1 - T.MathUtils.smoothstep(p, 0, 0.72)
            : 0;
      root.position.set(x, 0, z);
      root.rotation.y = Math.PI / 2 - (attack.facingAngle ?? enemy.facing);
      animate(enemy, time, (travel % cycle) / cycle, weight);
      figure.position.y = -figureScale * Math.min(left(), right());
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.53);
      aura.material.color.set(wind > 0 ? 0xff6320 : accent);
      aura.scale.setScalar((idle ? 0.092 : 0.238 + 0.032 * pulse) + wind * 0.431);
      warning.intensity = wind * 57 * light;
      for (const [base, mat] of surfaces) {
        mat.emissive.copy(base.emissive);
        if (hit) mat.emissive.setRGB(0.81, 0.224, 0.086);
        else if (held) mat.emissive.addScalar(0.025).b += 0.123;
        else if (mat.name === spec.eye) {
          mat.emissive.lerp(aura.material.color, 0.16 + wind * 0.79);
          mat.emissiveIntensity = base.emissiveIntensity * (0.86 + 0.21 * pulse + wind);
        }
      }
    },
  };
}
