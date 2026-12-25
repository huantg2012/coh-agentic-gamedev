import { Vector3 } from 'three';

type SpeedPoint = { ms: number; values: number[] };
export type SpeedSeries = ReturnType<typeof measureSpeeds>;

/** Metres per second in the first-person rig, before projection. Use the
 * animation clock even when presentation is paused, slowed or reversed. */
export function measureSpeeds(
  cuts: number[], rate: number, scale: number,
  read: (ms: number, segmentStart: number) => [Vector3, Vector3, Vector3, Vector3],
) {
  const points: SpeedPoint[] = [];
  const prev = Array.from({ length: 4 }, () => new Vector3());
  // Keep the same source samples at different attack rates. Split at the
  // exact contact and release so no difference straddles the hit stop.
  for (let k = 1; k < cuts.length; k++) {
    const start = cuts[k - 1]!, end = cuts[k]!;
    const steps = Math.max(1, Math.round((end - start) * rate));
    const dt = (end - start) / steps;
    // The last chord of a stroke must still use its own end of the head
    // even when the following stroke starts at this very sample.
    read(start, start).forEach((v, j) => prev[j]!.copy(v));
    for (let i = 1; i <= steps; i++) {
      const values = read(i === steps ? end : start + i * dt, start).map((v, j) => {
        const speed = v.distanceTo(prev[j]!) * 1000 / (dt * scale);
        prev[j]!.copy(v);
        return speed;
      });
      // A chord measures the average velocity over its interval. Plot it
      // at the midpoint, extending each side to the boundary for a hard cut.
      if (i === 1) points.push({ ms: start, values });
      points.push({ ms: start + (i - .5) * dt, values });
      if (i === steps) points.push({ ms: end, values });
    }
  }
  return series(points, cuts[cuts.length - 1]!);
}

export function measureAngles(duration: number, boundaries: number[], read: (ms: number) => number[]) {
  const times = new Set([0, ...boundaries, duration]);
  for (let i = 0; i < duration; i += 2) times.add(i);
  const points = [...times].sort((a, b) => a - b).map(ms => ({ ms, values: read(ms) }));
  return series(points, duration);
}

function series(points: SpeedPoint[], duration: number) {
  const peaks = points[0]!.values.map((_, j) => points.reduce((best, p) => p.values[j]! > best.values[j]! ? p : best));
  function at(ms: number) {
    let lo = 0, hi = points.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[mid]!.ms <= ms + 1e-7) lo = mid;
      else hi = mid;
    }
    const a = points[lo]!, b = points[hi];
    if (!b || ms <= a.ms) return a.values;
    const f = (ms - a.ms) / (b.ms - a.ms);
    return a.values.map((v, j) => v + (b.values[j]! - v) * f);
  }
  return { points, peaks, at, duration };
}
