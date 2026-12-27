import * as T from 'three';
import { runGait, runWeight, slowGait } from './keeper-pace';
import type { KeeperBeat } from './keeper-motion';
import { arc } from '../motion/phrasing';

const { damp, lerp, smoothstep } = T.MathUtils;

// Blending flexed and extended legs can push the planted boot through the
// floor. Sample just the lower tread in mesh space and correct the pelvis
// within the skeleton. The actor's world position and heading stay in Haven.
function soleContact(root: T.Object3D) {
  const pelvis = root.getObjectByName('pelvis');
  const soles: Array<{ mesh: T.SkinnedMesh; indices: number[] }> = [];
  root.traverse((mesh) => {
    if (!(mesh instanceof T.SkinnedMesh)) return;
    const positions = mesh.geometry.getAttribute('position');
    const indices = [];
    for (let i = 0; i < positions.count; ++i) {
      if (positions.getY(i) < 0.006) indices.push(i);
    }
    if (indices.length) soles.push({ mesh, indices });
  });
  const inverse = new T.Matrix4();
  const toRoot = new T.Matrix4();
  const point = new T.Vector3();
  return () => {
    if (!pelvis || !soles.length) return;
    root.updateWorldMatrix(true, false);
    root.updateMatrixWorld(true);
    inverse.copy(root.matrixWorld).invert();
    let floor = Infinity;
    for (const { mesh, indices } of soles) {
      toRoot.multiplyMatrices(inverse, mesh.matrixWorld);
      for (const i of indices) {
        mesh.getVertexPosition(i, point).applyMatrix4(toRoot);
        floor = Math.min(floor, point.y);
      }
    }
    if (Math.abs(floor) < 0.05) pelvis.position.y -= floor;
  };
}

export function keeperPlayback(root: T.Object3D, clips: T.AnimationClip[], mode: 'shadow' | 'haven' = 'shadow') {
  const mixer = new T.AnimationMixer(root);
  function sampler(name: string, layer: 'body' | 'lead' | 'carry' = 'body') {
    let clip = T.AnimationClip.findByName(clips, name);
    if (!clip?.tracks.length) throw new Error(`Missing Keeper action: ${name}`);
    if (layer === 'lead') {
      // Position, heading and planted feet already follow the player. Keep
      // the authored upper body lead without replaying the clip's root yaw.
      const tracks = clip.tracks
        .filter((track) => /^(spine|ribs|chest|neck|head|clavicle|upper_arm|forearm|hand|Lantern)/.test(track.name))
        .map((track) => track.clone());
      if (!tracks.length) throw new Error(`Missing Keeper shoulder tracks: ${name}`);
      clip = T.AnimationUtils.makeClipAdditive(new T.AnimationClip(name, clip.duration, tracks));
    }
    // Blender can start a range at frame 1. Skip any leading hold in the file.
    const start = Math.min(...clip.tracks.map((track) => track.times[0]!));
    const span = clip.duration - start;
    function paused(part: T.AnimationClip) {
      const action = mixer.clipAction(part).play();
      action.paused = true;
      return action;
    }
    // The boots must pick up distance on the first step. The shoulder,
    // head and lamp can finish the interrupted inspection independently.
    const separate = layer === 'carry' && mode === 'haven';
    const upper = /^(spine|ribs|chest|neck|head|clavicleL|upper_armL|forearmL|handL|Lantern)\./;
    const arm = separate
      ? paused(new T.AnimationClip(name, clip.duration, clip.tracks.filter(track => upper.test(track.name))))
      : undefined;
    const action = paused(separate
      ? new T.AnimationClip(name, clip.duration, clip.tracks.filter(track => !upper.test(track.name)))
      : clip);
    return {
      span,
      sample(phase: number, weight: number, carryWeight = weight) {
        action.time = start + phase * span;
        action.setEffectiveWeight(weight);
        if (arm) {
          arm.time = action.time;
          arm.setEffectiveWeight(carryWeight);
        }
      },
    };
  }
  const idle = sampler('持灯待机');
  const walk = sampler(mode === 'haven' ? '慢走' : '行走', 'carry');
  const run = mode === 'haven' ? sampler('跑步', 'carry') : undefined;
  const seat = sampler('坐下与起身');
  const step = sampler('起步与收步', 'lead');
  const brake = mode === 'haven' ? sampler('起步与收步', 'lead') : undefined;
  const pivot = sampler('原地转身', 'lead');
  const watch = sampler('举灯观察', 'carry');
  const tired = sampler('疲惫待机');
  // In the pump house the final leg solver handles the sole after all
  // overlays. Only the grove shadow needs the earlier mesh-space pass.
  const groundBoots = run ? undefined : soleContact(root);
  let watchPhase = 0, watchWeight = 0, tiredPhase = 0, tiredWeight = 0;
  let releaseAge = 0, releaseWeight = 0;

  // Begin near the passing pose, where the feet are closest to idle.
  const passing = run ? 0.28 : 0.17;
  let phase = passing;
  let stride = 0;
  let running = 0;

  // BenchRest supplies the exact clip time to the actor and the camera.
  function pose(t: number, dt: number, travel: number, seatPhase: number, cue?: KeeperBeat, stage = 0,
    pushAge = 0, brakeAge = 0) {
    const seated = smoothstep(Math.min(seatPhase, 1 - seatPhase), 0, 0.118);

    const moving = travel > 0 && !seatPhase;
    const speed = travel / Math.max(dt, 0.001);
    // One contact clock survives Shift taps and changes of mind. Integrate
    // distance over the mean stride of this frame, never advance two timers.
    const previousRun = running;
    if (run) running = runWeight(moving ? speed : 0, running, dt);
    const metres = run ? lerp(slowGait.cycle, runGait.cycle, (previousRun + running) / 2) : 1.44;
    const next = moving ? phase + travel / metres : phase;
    const landed = Math.floor(next * 2) !== Math.floor(phase * 2);
    phase = next % 1;
    const load = smoothstep(speed, 0, run ? 0.94 : 1.12);
    stride = damp(stride, moving ? Math.sqrt(load) : 0, 22, dt);
    if (stride < 0.001 && !moving) {
      stride = 0;
      phase = passing;
      running = 0;
    }
    // Hold the sampled gesture through an interruption and blend out of it.
    // Resetting its phase to zero immediately makes the lamp jump on the first step.
    const observe = (stage - 3.25) / watch.span;
    const fatigue = (stage - 11.35) / tired.span;
    if (observe >= 0 && observe < 1) watchPhase = observe;
    if (fatigue >= 0 && fatigue < 1) tiredPhase = fatigue;
    if (observe >= 0) {
      watchWeight = damp(watchWeight, arc(observe, 0, 0.12, 0.85, 1), 16, dt);
      releaseWeight = watchWeight;
      releaseAge = 0;
    } else if (watchWeight > 0) {
      releaseAge += dt;
      watchWeight = releaseWeight * (1 - smoothstep(releaseAge, 0, 0.48));
    }
    tiredWeight = damp(tiredWeight, arc(fatigue, 0, 0.12, 0.85, 1), 13, dt);
    const rest = (1 - stride) * (1 - seated);
    const idleWeight = rest * Math.max(0, 1 - watchWeight - tiredWeight);
    idle.sample((t / idle.span) % 1, idleWeight);
    watch.sample(watchPhase, rest * watchWeight, (1 - seated) * watchWeight);
    tired.sample(tiredPhase, rest * tiredWeight);
    const walking = stride * (1 - seated) * (1 - running);
    const jogging = stride * (1 - seated) * running;
    walk.sample(phase, walking, walking * (1 - watchWeight));
    run?.sample(phase, jogging, jogging * (1 - watchWeight));
    seat.sample(seatPhase, seated);
    const turn = cue?.turn ?? 0;
    const lead = 0.58 * (1 - seated);
    step.sample(Math.min(0.25, pushAge * 0.64), (cue?.push ?? 0) * lead);
    brake?.sample(Math.min(0.999, 0.615 + brakeAge * 0.88), (cue?.brake ?? 0) * lead);
    // The first half turns towards +Y yaw, the second reverses. Sample
    // the head lead from angular speed, letting the shoulders settle on stop.
    const effort = Math.abs(turn);
    pivot.sample(turn > 0 ? 0.064 + effort * 0.15 : 0.55 + effort * 0.13, effort * (1 - seated) * 0.72);
    mixer.update(0);
    if (stride > 0 && stride < 0.999) groundBoots?.();
    return { phase, stride, running, idleWeight, landed: landed && stride > 0.35 && !seated };
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
  }
  return { pose, dispose };
}
