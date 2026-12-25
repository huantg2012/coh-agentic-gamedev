import * as T from 'three';
import { arc, curve } from '@/systems/motion/phrasing';
import { hammerRoll } from '../hammer-drive';
import { grips } from './grasp-data';
import { channels, type GripPose } from './pose';

// Keep V5's end tangent at 25° when interpolating its last pair of keys.
const originalHammer = grips.claw_hammer!.filter(key => key[0]! <= 25);

// ms, right palm pitch and roll, index and heel closure, left pitch,
// left roll, bail closure. The index guides the head. The two short
// fingers gather the butt as the handle rolls diagonally across the palm.
const ready = [14, -15, .53, .68, -1, -13, .45];
const wind = [
  [0, ...ready],
  [58, 15, -14, .61, .78, 0, -13, .52],
  [157, 9, -4, .72, .87, 4, -10, .72],
  [240, 3, 4, .57, .91, 5, -7, .8],
  [308, -2, 5, .49, .85, 1, -5, .86],
  [336, -.6, 2, .53, .86, -2, -4, .91],
  [357, 4, -2, .64, .91, -4, -2, .93],
  [376, 11, -5, .89, .99, -6, 0, .94],
  [394, 20, -8, 1, 1, -8, 2, .96],
];
const hit = [
  ...wind,
  [442, 20, -8, 1, 1, -8, 2, .96],
  [462, 22, -9, 1, .97, -9, 3, .98],
  [504, 17, -10, .87, .87, -11, 4, .99],
  [579, 14, -11, .62, .73, -12, 3, .85],
  [701, 10, -13, .37, .61, -8, -4, .64],
  [840, 14, -16, .64, .74, -3, -11, .47],
  [953, 13, -15, .49, .65, -1, -14, .43],
  [1030, ...ready],
];
const miss = [
  ...wind,
  [412, 23, -8, .99, 1, -9, 3, .97],
  [459, 21, -3, .87, .95, -11, 4, .97],
  [532, 18, 3, .64, .9, -12, 5, .92],
  [654, 13, -7, .46, .74, -10, 0, .71],
  [745, 10, -16, .4, .59, -6, -7, .5],
  [865, 14, -16, .64, .73, -2, -12, .47],
  [961, 13, -15, .49, .67, -1, -14, .43],
  [1030, ...ready],
];

export function gripPhrases(id: string, track: string) {
  const right = new Float64Array(channels), left = new Float64Array(channels);
  const weapon = grips[id]!, lantern = grips.lantern!;
  const drive = new Float64Array(8), press = new Float64Array(5);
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
  function hammer(ms: number, landed: boolean, v6: boolean) {
    // Both branches must approach contact with the SAME velocity. Stop
    // against the pad only once contact is made, including during a pair.
    curve(landed && ms >= 394 ? hit : miss, ms, drive);
    if (v6) {
      hammerRoll(ms, landed, press);
      const pitch = drive[1]! + press[2]!;
      pose(weapon, right, pitch, drive[2]! + press[3]!, drive[3]!, drive[4]!);
      // Bring the index alongside the middle finger as the shaft rolls
      // across the palm. Let the tips turn around the far side of the grip.
      const wrap = T.MathUtils.smoothstep(pitch, 20, 37);
      right[18]! += 17 * wrap;
      right[19]! += 3 * wrap;
      right[6]! += 4 * wrap;
      right[7]! += 8 * wrap;
      right[8]! += 20 * wrap;
      right[10]! -= wrap;
      right[11]! += 9 * wrap;
    } else {
      pose(originalHammer, right, drive[1]!, drive[2]!, drive[3]!, drive[4]!);
    }
    pose(lantern, left, drive[5]!, drive[6]!, drive[7]! * .85, drive[7]!);
    return v6 ? press[4]! : 0;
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
  return { right, left, hammer, action };
}
