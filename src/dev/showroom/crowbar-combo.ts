import { sweepPressure } from './grip/pressure';
import { diagonal, lowSweep, returnSweep, type SweepKey } from './crowbar-strokes';
import { strokeSequence } from './stroke-sequence';

// Bail translation in close-up units, cage pitch (rad), lateral tilt
// and bail pitch (degrees). The hand goes out first, the load follows.
// Solo starts inherit both hands from the previous planted recovery.
const light = [0, 0, 0, 0, 0, 0];
const low = [-.59, -.784, .78, .107, -8, -9];
const high = [-.18, -.244, .204, .16, 4, 1];

export const crowbarDrafts = {
  7: { ...diagonal, fingers: sweepPressure[7], brace: [
    [0, ...light], [86, -.024, -.035, .014, -.022, 2, 0],
    [173, -.14, -.21, .13, -.095, 6, -2], [255, -.359, -.453, .325, -.166, 5, -4],
    [328, -.542, -.663, .556, -.034, -1, -6], [402, -.644, -.825, .791, .194, -7, -10],
    [484, ...low], [592, -.394, -.489, .44, -.12, -2, -6],
    [715, -.037, -.045, .043, -.011, 2, 0], [826, ...light],
  ] },
  8: { ...returnSweep, fingers: sweepPressure[8], brace: [
    [0, ...low], [90, -.656, -1.02, 1.024, -.058, -6, -11],
    [171, -.727, -1.255, 1.342, -.155, -2, -12], [221, -.706, -1.193, 1.292, -.139, 0, -11],
    [298, -.563, -.943, 1.084, -.015, 3, -9], [349, -.433, -.731, .788, .13, 6, -6], [413, ...high],
    [551, .016, .017, -.01, -.061, -2, 1], [649, -.007, -.009, .006, .015, 0, 0], [736, ...light],
  ] },
  6: { ...lowSweep, fingers: sweepPressure[6], brace: [
    [0, ...high], [88, -.025, -.037, .018, -.028, -1, 1],
    [189, -.123, -.196, .131, -.116, 5, -2], [272, -.315, -.424, .342, -.19, 6, -4],
    [351, -.538, -.713, .651, -.07, 2, -7], [438, -.69, -1.041, 1.096, .143, -5, -10],
    [554, -.69, -1.135, 1.221, .223, -9, -12], [694, -.434, -.729, .733, -.129, 0, -6],
    [831, -.083, -.137, .108, -.055, 4, 0], [926, .009, .021, -.008, .024, -1, 0], [1010, ...light],
  ] },
};

// Keep both performances on the same clock, with the same finger and
// lantern phrasing. Each take supplies its own arm path through every cut.
type Links = Record<'unload' | 'carry' | 'release' | 'reach' | 'returnHit' | 'returnMiss', SweepKey[]>;

export function sequenceFor(clips: typeof crowbarDrafts, links: Links) {
  const { turn, join } = strokeSequence<SweepKey>(clips,
    (v, ms, hit, out) => clips[v].poseAt(ms, hit, out),
    (v, ms, hit, out) => clips[v].fingers(ms, hit, out), 13);

  const unload = turn(7, true, 8, 424, 464, 102, links.unload,
    [[66, -.623, -.818, .814, .094, -8, -10]], [[63, .5, .83, -10, 8, .92]]);
  const carry = turn(7, false, 8, 363, 422, 112, links.carry,
    [[88, -.651, -.886, .871, .14, -8, -10]], [[86, .47, .86, -11, 9, .97]]);
  const release = turn(8, true, 6, 346, 389, 110, links.release,
    [[83, -.139, -.202, .171, .134, 3, 1]], [[72, .54, .81, 3, -13, .77]]);
  const reach = turn(8, false, 6, 313, 352, 126, links.reach,
    [[95, -.177, -.245, .207, .147, 3, 1]], [[83, .56, .8, 2, -12, .78]]);
  const returnHit = turn(6, true, 7, 536, 681, 95, links.returnHit,
    [[92, -.445, -.625, .584, .019, -3, -7], [179, -.118, -.172, .119, -.113, 1, -1]],
    [[118, .46, .72, -6, 1, .79]]);
  const returnMiss = turn(6, false, 7, 581, 737, 95, links.returnMiss,
    [[101, -.482, -.67, .632, .026, -2, -7], [186, -.143, -.205, .139, -.101, 0, -1]],
    [[128, .45, .75, -6, 1, .81]]);

  return (hits: boolean[], loop = false) => {
    const second = hits.length === 3 ? (hits[1] ? release : reach) : undefined;
    const restart = second && loop ? (hits[2] ? returnHit : returnMiss) : undefined;
    return join(hits, hits[0] ? unload : carry, second, restart);
  };
}

// Archived lateral finish (drafts 6–10).
export const crowbarCombo = sequenceFor(crowbarDrafts, {
  unload: [
    [46, 36, 15, -12, -28, -19, 46, 39, 50, -4, -8, 21, -62],
    [91, 40, 22, -19, -27, -5, 52, 23, 46, -6, -11, 21, -57],
  ],
  carry: [
    [50, 41, 15, 27, -19, -25, 31, 50, 77, -6, -15, 24, -64],
    [97, 42, 21, -3, -25, -9, 49, 28, 53, -6, -11, 21, -58],
    [134, 43, 29, -19, -24, 2, 55, 10, 38, -7, -12, 21, -56],
  ],
  release: [
    [47, 1, 16, -6, -22, -20, 42, 24, -56, 1, -7, 19, -57],
    [98, -12, 19, -9, -20, -24, 43, 29, -53, 3, -3, 16, -47],
  ],
  reach: [
    [56, -2, 12, 15, -15, -16, 43, -3, -68, 6, -1, 18, -61],
    [109, -15, 19, -8, -17, -18, 44, 19, -54, 5, 0, 15, -47],
  ],
  returnHit: [
    [74, 30, -19, -19, -34, -27, 52, 42, 47, 0, -6, 17, -43],
    [145, 13, -12, -16, -39, -24, 64, 33, 25, -2, -4, 15, -29],
    [197, -4, 6, 12, -36, -22, 63, 27, 7, -1, -1, 14, -23],
  ],
  returnMiss: [
    [58, 28, -19, -9, -36, -26, 57, 46, 57, -5, -5, 17, -43],
    [135, 14, -15, -13, -40, -26, 64, 36, 34, -4, -4, 16, -31],
    [202, -3, 2, 14, -37, -22, 64, 26, 8, -1, -1, 14, -23],
  ],
});
