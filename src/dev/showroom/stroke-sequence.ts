import type { Object3D, Vector3 } from 'three';
import { curve } from '@/systems/motion/phrasing';
import { continuation, type StrokeTransition } from './hammer-stroke';

// The three solo review slots in playback order. All clocks here are
// source milliseconds. Playback rate is applied by the motion desk.
export type Stroke = 7 | 8 | 6;
type Solo = { contact: number; interval: number; hold: number; brace: number[][] };
type Channel = (version: Stroke, ms: number, hit: boolean, out: Float64Array) => void;
type Key = readonly number[];

// Bake the free swing once on equip. This window is inside the solo part
// of every cut and thrust, so it also covers mixed hits and looping clips.
export function sweepPath(points: Vector3[], pose: (offset: number) => Object3D, stepMs: 3 | 6 = 6) {
  const path: Vector3[][] = [];
  for (let t = -48; t <= 42; t += stepMs) {
    const frame = pose(t);
    path.push(points.map(p => p.clone().applyQuaternion(frame.quaternion).add(frame.position)));
  }
  return path;
}

export function strokeSequence<Pose extends Key>(
  clips: Record<Stroke, Solo>, arm: Channel, fingersAt: Channel, size: Pose['length'],
) {
  // Replace just the tail of one take and the load of the next. The local
  // clock changes at offset, partway through the same interpolation.
  function turn(
    from: Stroke, hit: boolean, to: Stroke, start: number, offset: number, enter: number,
    keys: readonly Pose[], light: number[][], fingers: number[][],
  ) {
    const a = clips[from], b = clips[to];
    const end = offset + enter, span = end - start;
    const pose = continuation(size, span, (dt, out) => arm(from, start + dt, hit, out),
      (dt, out) => arm(to, enter + dt, false, out), keys);
    const width = Math.max(a.brace[0]!.length, b.brace[0]!.length);
    const brace = continuation(width, span, (dt, out) => curve(a.brace, start + dt, out),
      (dt, out) => curve(b.brace, enter + dt, out), light);
    const pressure = continuation(6, span, (dt, out) => fingersAt(from, start + dt, hit, out),
      (dt, out) => fingersAt(to, enter + dt, false, out), fingers);
    function sample(ms: number, out: StrokeTransition) {
      if (ms <= start || ms >= end) return;
      pose(ms - start, out.pose);
      brace(ms - start, out.brace);
      pressure(ms - start, out.pressure);
      return out;
    }
    return { offset, sample };
  }

  type Turn = ReturnType<typeof turn>;
  function join(hits: boolean[], first: Turn, second?: Turn, restart?: Turn) {
    const strokes: Stroke[] = second ? [7, 8, 6] : [7, 8];
    const offsets = [0, first.offset, first.offset + (second?.offset ?? 0)];
    const strikes = strokes.map((version, i) => {
      const start = offsets[i]!, clip = clips[version], hit = hits[i]!;
      return { version, start, hit, backhand: version === 8, at: start + clip.contact, hold: hit ? clip.hold : 0 };
    });
    const last = strikes[strikes.length - 1]!;
    const duration = last.start + (restart?.offset ?? clips[last.version].interval);
    const work = { pose: new Float64Array(size), brace: new Float64Array(8), pressure: new Float64Array(6), lateral: 1 };
    function sample(ms: number) {
      const i = ms < first.offset ? 0 : second && ms >= offsets[2]! ? 2 : 1;
      const active = strikes[i]!;
      // At time zero a looping take is already partway through recovery.
      const transition = first.sample(ms, work) ?? second?.sample(ms - first.offset, work)
        ?? restart?.sample(ms - last.start + (i === 0 ? duration : 0), work);
      return { ...active, elapsed: ms - active.start, transition };
    }
    return { duration, strikes, sample };
  }
  return { turn, join };
}
