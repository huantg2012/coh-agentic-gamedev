import { MathUtils } from 'three';
import type { Stroke } from './stroke-sequence';
import type { windupStrokes, windupCombo } from './crowbar-windup';

// The old cuts include both hands and lamp. Keep unit clock speed at both
// ends of every cut, so that the six joins retain their original tangents.
// Times are in ms. Accelerate only after the windup is in clear view.
const drive = {
  7: { advance: 36, burst: 110, hold: 56, recover: 8, recoil: 50 },
  8: { advance: 30, burst: 88, hold: 48, recover: 8, recoil: 49 },
  6: { advance: 48, burst: 128, hold: 84, recover: 12, recoil: 82 },
};

// Integral of smoothstep. The speed increases continuously from 1 to
// 1 + 2 * advance / burst, with zero acceleration at the point of contact.
function ramp(u: number) {
  return u * u * u * (2 - u);
}

export function impactMotion(source: typeof windupStrokes, sequence: typeof windupCombo, backhandTurn = 15) {
  function stroke(version: Stroke) {
    const clip = source[version];
    const { advance, burst, hold, recover, recoil } = drive[version];
    const contact = clip.contact - advance;
    const saved = advance + recover;
    const interval = clip.interval - saved;
    const follow = recover * burst / advance;

    function clock(ms: number, hit: boolean) {
      const dt = ms - contact;
      if (dt <= -burst) return ms;
      if (dt < 0) return ms + advance * ramp(1 + dt / burst);
      // Let the lamp continue to move through the longer lock. The right
      // fist and all of its finger bones hold the existing contact pose.
      if (hit && dt <= hold) return clip.contact + dt * clip.hold / hold;
      const u = hit ? (dt - hold) / recoil : dt / follow;
      if (u >= 1) return ms + saved;
      // Rebound quickly after a stop. On a miss match the incoming speed
      // and let the long end carry the hand on through the target.
      const catchUp = hit ? recover + hold - clip.hold : recover;
      return ms + saved - catchUp * ramp(1 - u);
    }
    // Shift part of the forearm rotation into the load, including the
    // backhand hand-off. Keep the wrist and final line of travel intact.
    const [bank, end, peak] = version === 7 ? [-17, 24, 83] as const
      : version === 6 ? [-24, 3, 68] as const : [backhandTurn, 6, backhandTurn > 15 ? 71 : 65] as const;
    function turn(ms: number) {
      const left = contact - ms;
      return bank * MathUtils.smootherstep(left, end, peak) * (1 - MathUtils.smootherstep(left, peak, peak + 78));
    }
    // The left side carries through the stop in one continuous motion.
    function lamp(ms: number) {
      return ms + saved * MathUtils.smootherstep(ms, contact - burst, contact + (version === 6 ? 90 : 45));
    }
    function poseAt(ms: number, hit: boolean, out: Float64Array) {
      clip.poseAt(clock(ms, hit), hit, out);
      out[8]! += turn(ms);
      if (version === 6) {
        // Lower the glove at the crest, then swing the elbow slightly
        // inward to keep the long tips dropping straight over the mark.
        out[2]! -= 4 * (1 - MathUtils.smootherstep(Math.abs(contact - ms - 94), 0, 58));
        out[5]! += 1.75 * (1 - MathUtils.smootherstep(Math.abs(contact - ms - 40), 0, 40));
      }
      return out;
    }
    return { ...clip, contact, hold, interval, poseAt, turn, lamp, clock, saved };
  }

  const clips = { 7: stroke(7), 8: stroke(8), 6: stroke(6) };
  function combo(hits: boolean[], loop = false) {
    const original = sequence(hits, loop);
    let saved = 0;
    const strikes = original.strikes.map(strike => {
      const start = strike.start - saved;
      const clip = clips[strike.version];
      saved += clip.saved;
      return { ...strike, start, at: start + clip.contact, hold: strike.hit ? clip.hold : 0 };
    });
    function sample(ms: number) {
      const i = ms < strikes[1]!.start ? 0 : strikes[2] && ms >= strikes[2].start ? 2 : 1;
      const strike = strikes[i]!;
      const elapsed = ms - strike.start;
      const old = original.strikes[i]!.start + clips[strike.version].clock(elapsed, strike.hit);
      return { ...strike, elapsed, transition: original.sample(old).transition };
    }
    return { duration: original.duration - saved, strikes, sample };
  }
  return { clips, combo };
}
