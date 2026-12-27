import * as T from 'three';
import { arc, curve } from '@/systems/motion/phrasing';
import { hammerRoll } from '../hammer-drive';
import { forehandHammer } from '../hammer-forehand';
import { backhandHammer } from '../hammer-backhand';
import type { SingleHammer } from '../hammer-take';
import type { StrokeTransition } from '../hammer-stroke';
import { lateralPressure, overheadGrip } from './pressure';
import { bladeGrips, grips, hammerGrips } from './grasp-data';
import { channels, type GripPose } from './pose';

// Keep V5's end tangent at 25° when interpolating its last pair of keys.
const originalHammer = grips.claw_hammer!.filter(key => key[0]! <= 25);

export function gripPhrases(id: string, track: string) {
  const right = new Float64Array(channels), left = new Float64Array(channels);
  const weapon = grips[id]!, lantern = grips.lantern!;
  const indexed = hammerGrips[id] ?? weapon;
  const lowerSeat = Math.max(0, originalHammer[0]![2]! - indexed[0]![2]!);
  const drive = new Float64Array(8), press = new Float64Array(5);
  const stroke = new Float64Array(15), pressure = new Float64Array(6);
  function pose(table: readonly GripPose[], out: Float64Array, pitch: number, roll: number, index: number, heel: number) {
    curve(table, pitch, out);
    out[0] = pitch;
    out[1] = roll;
    // Contact stays on the loaded middle and ring fingers. Grade the
    // pressure independently in the distal joints and the thumb web.
    const guide = 1 - index, tail = 1 - heel;
    out[6]! -= .6 * guide;
    out[7]! -= 1.6 * guide;
    out[8]! -= 3.7 * guide;
    out[11]! -= .9 * tail;
    out[14]! -= 1.6 * tail;
    out[16]! -= 2.1 * tail;
    out[17]! -= 4.4 * tail;
    out[18]! += .8 * guide;
    out[21]! -= 1.7 * tail;
    out[23]! += 1.6 * guide;
    out[25]! += 1.1 * guide;
  }
  function hammer(ms: number, landed: boolean, version: SingleHammer, transition?: StrokeTransition) {
    // Both branches must approach contact with the SAME velocity. Stop
    // against the pad only once contact is made, including during a pair.
    if (version === 7 || version === 8 || transition) {
      if (transition) {
        stroke.set(transition.pose);
        pressure.set(transition.pressure);
      } else if (version === 7 || version === 8) {
        const take = version === 8 ? backhandHammer : forehandHammer;
        take.poseAt(ms, landed, stroke);
        lateralPressure(version, ms, landed, pressure);
      }
      pose(indexed, right, stroke[11]!, stroke[12]!, pressure[1]!, pressure[2]!);
      // The palm rolls farther around the oval shaft than in the
      // overhead. Keep the ring pad seated on the narrow side and let
      // the little finger retain the butt as the index relaxes.
      const lateral = transition?.lateral ?? 1;
      const across = lateral * T.MathUtils.smoothstep(-right[1]!, 15, 30);
      const seat = across * (1 - T.MathUtils.smoothstep(right[0]!, 27, 37));
      right[13]! += 1.9 * seat;
      right[14]! += .6 * seat;
      right[16]! += 2 * seat * (1 - pressure[2]!);
      right[24]! -= .95 * lateral * (1 - T.MathUtils.smoothstep(right[0]!, -3, 1));
      pose(lantern, left, pressure[3]!, pressure[4]!, pressure[5]! * .85, pressure[5]!);
    } else {
      overheadGrip(ms, landed, drive);
      if (version === 6) {
        hammerRoll(ms, landed, press);
        // A lower grip pulls the elbow back up as the free swing unrolls.
        // Carry its pole down by the seat difference until the recovery.
        if (!landed) press[4]! += lowerSeat * arc(ms, 407, 500, 512, 580);
        pose(indexed, right, drive[1]! + press[2]!, drive[2]! + press[3]!, drive[3]!, drive[4]!);
      } else {
        pose(originalHammer, right, drive[1]!, drive[2]!, drive[3]!, drive[4]!);
      }
      pose(lantern, left, drive[5]!, drive[6]!, drive[7]! * .85, drive[7]!);
    }
    if (version >= 6 && id === 'claw_hammer') {
      // Bring the index alongside the middle finger as the shaft rolls
      // across the palm. Let the tips turn around the far side of the grip.
      const wrap = T.MathUtils.smoothstep(right[0]!, 20, 37);
      right[18]! += 17 * wrap;
      right[19]! += 3 * wrap;
      right[6]! += 4 * wrap;
      right[7]! += 8 * wrap;
      right[8]! += 20 * wrap;
      right[10]! -= wrap;
      right[11]! += 9 * wrap;
    }
    return transition || version >= 7 ? stroke[13]! : version === 6 ? press[4]! : 0;
  }
  function action(t: number, inclination: number, release: number) {
    const load = arc(t, .08, .7, 1, 1.72), shot = track === 'rail';
    const hook = track === 'hook' || track === 'chain';
    const extend = arc(t, .64, 1.03, 1.19, 1.68);
    const pulse = arc(t, .56, .98, 1.09, 1.42);
    const closing = .51 + .19 * load + .3 * pulse;
    const brace = .62 + (hook ? .36 : .28) * load + (hook ? .02 : .1) * extend;
    const pitch = T.MathUtils.clamp(inclination * .3 + 1 + 3 * extend - 2 * load, -4, 26);
    pose(weapon, right, pitch, -3 + 6 * load - 5 * extend, closing, brace);
    if (track === 'cast') {
      // The head deploys on a tether. Keep the butt in the three lower
      // fingers and let the guiding finger and thumb clear the moving line.
      right[6]! -= 5 * release;
      right[7]! -= 12 * release;
      right[8]! -= 14 * release;
      right[18]! -= 3 * release;
      right[22]! -= 4 * release;
      right[23]! += 7 * release;
      right[24]! += 6 * release;
    }
    if (shot) {
      // The trigger finger leaves the grip, curls through the release and
      // resets separately from the three fingers retaining the launcher.
      const free = 1 - arc(t, .68, .9, 1.06, 1.44);
      right[6]! -= 6 + 9 * free;
      right[7]! -= 4 + 13 * free;
      right[8]! -= 8 * free;
      right[18]! += 3 + 3 * free;
    }
    const counter = arc(t, .16, .82, 1.17, 1.84);
    pose(lantern, left, -1 + 6 * load - 3 * extend, -13 - 6 * load - 3 * extend,
      .42 + .48 * counter, .68 + .32 * counter);
  }
  function grasp(tilt: number, roll: number, pressure: Float64Array) {
    pose(bladeGrips[id] ?? weapon, right, tilt, roll, pressure[1]!, pressure[2]!);
    // The thumb follows the guiding finger. The round telescopic grip
    // already seats the pad at every tilt and needs only resting pressure.
    let close = .012;
    if (id === 'crowbar') {
      close += arc(tilt, .5, 8.6, 8.7, 11.6) * (.149 - .025 * pressure[1]!);
    } else if (id === 'baseball_bat') {
      close = .005 + arc(tilt, .5, 7.4, 7.5, 11.4) * (.14 - .025 * pressure[1]!);
    } else if (id === 'cane') {
      // The thumb crosses the grip collar as the fist rises. On the backhand
      // curl the little fingertip inwards to clear the returning crook.
      close = -.013 + .065 * T.MathUtils.smoothstep(tilt, 8, 10) - .04 * T.MathUtils.smoothstep(tilt, 10, 12);
      const tuck = 7 * T.MathUtils.smoothstep(roll, 16, 24);
      right[15]! -= tuck;
      right[16]! += tuck;
    } else if (id === 'hook_spear') {
      // With the hook up, seat the palm 1 mm farther out and let the
      // little finger clear the shaft with 2° more palm arch. Relax both
      // middle and ring finger joints by 1.5° to keep the pads seated.
      right[3]! += 1;
      right[10]! -= 1.5;
      right[13]! -= 1.5;
      right[27]! += 2;
    }
    right[22]! += 12 * close;
    right[23]! -= 17 * close;
    right[24]! -= 25 * close;
    right[25]! += 11 * close;
    right[26]! += 5 * close;
    pose(lantern, left, pressure[3]!, pressure[4]!, pressure[5]! * .85, pressure[5]!);
  }
  return { right, left, hammer, action, grasp };
}
