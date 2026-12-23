import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { part, source, type ModelBank } from './models';
import { locomotion } from './locomotion';
import { bipedMotion } from './biped-motion';
import { beat, neutral, reaction, type Performance } from './cast-motion';
import { ease } from '../motion/phrasing';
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
  return (
    enemy: RiftPresentationEnemy,
    seconds: number,
    stride: number,
    stepWeight: number,
    fade: number,
  ) => {
    const t = beat(enemy.attack);
    // The sim tests the hit at the *end* of windup. Pass through the drawn
    // extension here, not 80 ms later. The release spills into recovery.
    const weight = ease(t, -1, -0.72) * (1 - ease(t, 0.69, 1)) * (1 - fade);
    const u = (seconds / breath) % 1;
    idle(u, (1 - weight) * (1 - stepWeight));
    walk(stride, (1 - weight) * stepWeight);
    const loading = t < -0.47;
    const releasing = t >= 0.19;
    fight.windup((t + 1) / 0.53, loading ? weight : 0);
    fight.strike((t + 0.47) / 0.66, !loading && !releasing ? weight : 0);
    fight.recover((t - 0.19) / 0.81, releasing ? weight : 0);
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
  const act = bipedMotion(figure, id);
  const animate = actions(figure, clips);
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
  const steps =
    id === 'Bearer'
      ? locomotion(spec.cycle * figureScale, 1.74, 2.56)
      : locomotion(spec.cycle * figureScale, 1.83, 2.51);
  return {
    root,
    reveal: apparition(root,false,true),
    pose(
      enemy: RiftPresentationEnemy,
      time: number,
      hit: boolean,
      light: number,
      walkingSeconds?: number,
      motion: Performance = neutral,
    ) {
      const { fall, flash } = reaction(motion.response);
      const fade = ease(fall, 0.03, 0.36);
      const { position, attack } = enemy;
      const { phase, progress: p } = attack;
      const held = enemy.restraint?.snared || enemy.motionSuppressed;
      const idle = enemy.activity.phase !== 'active';
      const stride = steps(enemy, time, walkingSeconds);
      const wind =
        phase === 'windup'
          ? T.MathUtils.smoothstep(p, 0, 1)
          : phase === 'strike'
            ? 1 - T.MathUtils.smoothstep(p, 0, 0.72)
            : 0;
      root.position.set(position.x, 0, position.y);
      root.rotation.y = stride.heading;
      act.restore();
      animate(enemy, time, stride.phase, stride.weight * (1 - fade), fade);
      act.pose(enemy, time, stride, spec.cycle, motion);
      figure.position.y = -figureScale * act.floor();
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.53);
      aura.material.color.set(wind > 0 ? 0xff6320 : accent);
      aura.scale.setScalar((idle ? 0.092 : 0.238 + 0.032 * pulse) + wind * 0.431);
      const life = 1 - ease(fall, 0.011, 0.24);
      aura.scale.multiplyScalar(life);
      warning.intensity = wind * 57 * light * life;
      for (const [base, mat] of surfaces) {
        mat.emissive.copy(base.emissive);
        mat.emissiveIntensity = base.emissiveIntensity;
        if (hit || flash > 0) mat.emissive.setRGB(0.31, 0.073, 0.021).multiplyScalar(hit ? 1 : flash);
        else if (held) mat.emissive.addScalar(0.025).b += 0.123;
        else if (mat.name === spec.eye) {
          mat.emissive.lerp(aura.material.color, 0.16 + wind * 0.79);
          mat.emissiveIntensity *= 0.86 + 0.21 * pulse + wind;
        }
        mat.emissiveIntensity *= life;
      }
    },
  };
}
