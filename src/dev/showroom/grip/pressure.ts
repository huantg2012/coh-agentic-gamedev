import { curve } from '@/systems/motion/phrasing';
import { forehandHammer } from '../hammer-forehand';
import { backhandHammer } from '../hammer-backhand';
import { diagonal, lowSweep, returnSweep } from '../crowbar-strokes';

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

export function overheadGrip(ms: number, landed: boolean, out: Float64Array) {
  return curve(landed && ms >= 394 ? hit : miss, ms, out);
}

// Index and heel load follow the change of direction, not just the height
// of the head. The left hand braces the bail through the right-hand stop.
const { contact, hold, interval } = forehandHammer;
const squeeze = [
  [0, .53, .68], [83, .65, .82], [164, .57, .9], [214, .64, .95],
  [256, .78, .98], [contact, 1, 1], [312, .96, .99], [375, .74, .92],
  [470, .48, .77], [581, .42, .62], [690, .59, .72], [interval, .53, .68],
];
const easeOff = [
  [contact, 1, 1], [contact + hold, 1, 1], [369, .89, .96],
  [451, .66, .87], ...squeeze.slice(-3),
];
const bail = [
  [0, -1, -13, .45], [89, 3, -14, .62], [163, 5, -16, .79],
  [220, 1, -12, .87], [270, -5, -3, .93], [331, -10, 7, .99],
  [415, -12, 11, .95], [480, -11, 9, .89], [540, -9, 1, .76], [663, -3, -14, .5],
  [732, -1, -14, .44], [interval, -1, -13, .45],
];

// At the low fold the little and ring fingers retain the butt. The index
// relaxes to allow rotation, then closes as the outside tine comes through.
const back = backhandHammer;
const fold = forehandHammer.low[0];
const backSqueeze = [
  Array.from(curve(easeOff, fold, new Float64Array(3))),
  [55, .48, .86], [97, .42, .93], [138, .61, .95], [164, .84, .99],
  [back.contact, 1, 1], [210, .96, 1], [267, .73, .91], [358, .49, .76],
  [471, .45, .64], [581, .58, .72], [back.interval, .53, .68],
];
const backRelease = [
  [back.contact, 1, 1], [back.contact + back.hold, 1, 1],
  [257, .85, .96], [317, .72, .88], [394, .57, .78], ...backSqueeze.slice(-3),
];
const backBail = [
  Array.from(curve(bail, fold, new Float64Array(4))),
  [81, -10, 7, .92], [144, -8, 4, .99], [206, -5, -1, .97],
  [287, 0, -10, .85], [360, 3, -17, .76], [461, 0, -15, .56],
  [561, -2, -13, .46], [back.interval, -1, -13, .45],
];

// Index, heel, left pitch, left roll and bail. As with curve(), element
// zero is reserved for the time key and is never read back as a channel.
export function lateralPressure(version: 7 | 8, ms: number, landed: boolean, out: Float64Array) {
  const reverse = version === 8;
  const seated = landed && ms >= (reverse ? back.contact : contact);
  const right = reverse ? (seated ? backRelease : backSqueeze) : (seated ? easeOff : squeeze);
  curve(right, ms, out);
  curve(reverse ? backBail : bail, ms, out.subarray(2));
  return out;
}

const guard = [.56, .69, -1, -13, .45];
const gathered = [.51, .81, -10, 8, .91];
const open = [.58, .8, 3, -12, .76];

// Right index and heel, then left inclination, roll and closure. Only
// the two loaded right-hand channels stop when the bend meets leather.
export function strokePressure({ contact, hold }: { contact: number; hold: number }, load: number[][], recoil: number[][]) {
  const stop = [[contact + hold, 1, 1], ...recoil];
  return (ms: number, hit: boolean, out: Float64Array) => {
    curve(load, ms, out);
    if (hit && ms >= contact) curve(stop, ms, out);
  };
}

export const sweepPressure = {
  7: strokePressure(diagonal, [
    [0, ...guard], [94, .66, .84, 2, -13, .67], [191, .53, .89, 3, -10, .81],
    [257, .74, .96, -2, -4, .92], [diagonal.contact, 1, 1, -7, 2, .96], [356, .88, .99, -10, 8, 1],
    [413, .68, .91, -11, 10, .97], [484, ...gathered], [623, .42, .68, -7, -2, .69], [826, ...guard],
  ], [[395, .86, .96], [484, .51, .81], [623, .42, .68], [826, .56, .69]]),
  8: strokePressure(returnSweep, [
    [0, ...gathered], [86, .43, .88, -11, 8, .96], [144, .53, .93, -10, 7, .99],
    [195, .74, .97, -9, 4, 1], [returnSweep.contact, 1, 1, -8, 1, .98], [279, .87, .97, -5, -4, .91],
    [346, .61, .84, 0, -11, .82], [413, ...open], [574, .44, .65, 0, -14, .55], [736, ...guard],
  ], [[316, .84, .94], [413, .58, .8], [574, .44, .65], [736, .56, .69]]),
  6: strokePressure(lowSweep, [
    [0, ...open], [101, .6, .88, 4, -14, .76], [213, .48, .91, 3, -12, .88],
    [293, .79, .98, -3, -5, .95], [lowSweep.contact, 1, 1, -7, 2, .98], [413, .94, .99, -11, 8, 1],
    [531, .72, .95, -11, 10, .98], [678, .48, .81, -8, 4, .84],
    [859, .44, .65, -3, -12, .53], [1010, ...guard],
  ], [[469, .83, .97], [580, .64, .88], [678, .48, .81], [859, .44, .65], [1010, .56, .69]]),
};
