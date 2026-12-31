import type { Reading } from './rehearsal';

export type ContactInterval = {
  /** Last sample with a different group in earshot or facing the traveller. */
  previous: number;
  others: number[];
  first: number;
  quietMs: number;
};

/** One row per numbered formation, at its first exposure only. A masked
 * step is silent. A member seeing and another hearing are still one group.
 * Measure from the first free sample, never interpolate between samples. */
export function contactIntervals(
  samples: readonly Pick<Reading, 'elapsed' | 'flags' | 'audible'>[],
  groups: readonly (number | undefined)[],
) {
  const last = new Map<number, number>();
  const result = new Map<number, ContactInterval>();
  const entered: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    entered.length = 0;
    const row = samples[i]!;
    // Record everyone first so simultaneous contacts are independent of
    // roster order, including multiple members of the same patrol.
    for (let j = 0; j < groups.length; j++) {
      const group = groups[j];
      if (group === undefined || (!(row.flags[j]! & 2) && row.audible[j] !== 1)) continue;
      if (!last.has(group)) entered.push(group);
      last.set(group, i);
    }
    for (const group of entered) {
      let previous = -1;
      for (const [other, tick] of last) if (group !== other) previous = Math.max(previous, tick);
      if (previous < 0) continue;
      const others = [...last]
        .filter(([other, tick]) => group !== other && tick === previous)
        .map(([other]) => other)
        .sort((a, b) => a - b);
      const quietMs = previous === i ? 0 : row.elapsed - samples[previous + 1]!.elapsed;
      result.set(group, { previous, others, first: i, quietMs });
    }
  }
  return result;
}

export function intervalHint(interval?: ContactInterval) {
  if (!interval) return '';
  if (interval.previous === interval.first) return '范围重叠';
  return interval.quietMs < 750 ? '间隔短' : '';
}
