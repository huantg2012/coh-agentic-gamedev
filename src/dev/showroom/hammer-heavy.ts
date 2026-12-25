import { curve } from '@/systems/motion/phrasing';

// A full overhead stroke, in the camera-space channels used by hammerTake.
// The striking face goes above the frame. Keep the fist and sleeve readable
// along the right edge as the elbow leads the head back into view.
const interval = 1030, contact = 394, hold = 48;
const guard = [-33, -21, 36, 5, 9, 32, 5, 0, 0, 0];
const swing = [
  [0, ...guard],
  [52, -39, -17, 40, 12, 5, 36, 12, .03, -.04, .06],
  [119, -26, -18, 54, 16, 31, 24, -2, .065, .004, .08],
  [198, -13, -21, 68, 23, 63, 25, -6, .09, .07, .11],
  [246, -10, -15, 72, 23, 80, 27, -6, .1, .14, .125],
  [290, 1.3, -24.1, 56.6, 23.6, 63.1, 24.1, -9.2, .137, .211, .075],
  [323, 9.7, -38.4, 38, 25.8, 34.1, 22.9, -4.4, .114, .272, .007],
  [354, 20.1, -48.7, 18.6, 23.3, -2.4, 30.9, 3.8, .053, .33, -.115],
  [378, 26.3, -38.5, 3.4, 17.9, -28.3, 37.6, 7.8, -.014, .364, -.248],
  [400, 18.5, -19.2, -4.3, 16.8, -49.2, 37.2, -.5, -.1, .392, -.415],
  [430, 8.3, 7.9, -26, 26.3, -65, 28.5, -8, -.203, .32, -.589],
  [471, -9, 24.6, -38.5, 37.4, -74.7, 47.9, 11.4, -.296, .175, -.514],
  [547, -35, 27, -23, 48, -55, 65, 26, -.32, -.078, -.389],
  [625, -45, 15, -7, 44, -36, 61, 26, -.224, -.1, -.183],
  [720, -58, -5, 12, 35, -4, 53, 17, -.05, -.116, .025],
  [840, -40, -25, 31, 11, 7, 40, 13, .04, -.028, .036],
  [937, -31, -22, 37, 5, 13, 31, 5, 0, .014, 0],
  [interval, ...guard],
];

// Sample the unconstrained downswing through the contact instant. Only then
// arrest the head, carry the shoulder across and let the weight pull down.
const impact = [...curve(swing, contact, new Float64Array(11)).slice(1)];
const rebound = [
  [contact, ...impact],
  [contact + hold, ...impact],
  [458, 17, -21, -5, 17, -47, 36, 3, -.136, .358, -.408],
  [485, 8, -6, -9, 21, -43, 38, 10, -.23, .259, -.438],
  [533, -8, 4, -12, 27, -42, 42, 17, -.258, .139, -.327],
  [615, -31, 1, 1, 28, -31, 46, 20, -.133, -.016, -.175],
  [737, -47, -13, 19, 23, -13, 40, 14, -.01, -.046, -.026],
  [850, -39, -24, 33, 11, 5, 34, 8, .028, -.01, .034],
  [946, -31, -22, 37, 5, 12, 31, 4, .007, .012, .002],
  [interval, ...guard],
];

// Tuck the lamp before the forearm sweeps through. The hanging mass keeps
// travelling as the right hand stops. It settles later than the grip.
const brace = [
  [0, 0, 0, 0, 0, .954],
  [73, .045, .055, -.046, .025, .97],
  [196, -.092, -.102, .065, -.061, .994],
  [304, -.29, -.342, .31, -.164, 1],
  [contact, -.497, -.535, .462, -.066, 1],
  [466, -.588, -.668, .49, .144, 1],
  [569, -.545, -.566, .432, .19, .998],
  [708, -.323, -.369, .286, -.101, .984],
  [863, -.064, -.087, .058, -.077, .967],
  [964, .012, .013, -.006, .019, .953],
  [interval, 0, 0, 0, 0, .954],
];

function resume(keys: number[][], from: number) {
  return keys.filter(key => key[0]! >= from).map(key => [interval + key[0]!, ...key.slice(1)]);
}
const doubleSwing = [
  ...swing.filter(key => key[0]! <= 625),
  [732, -53, -6, 14, 33, -6, 53, 21, -.05, -.099, .03],
  [870, -44, -23, 30, 12, 0, 39, 12, .03, -.063, .084],
  [990, -36, -26, 39, 11, 11, 33, 4, .066, -.018, .095],
  [1095, -30, -24, 49, 17, 22, 29, 0, .073, .002, .122],
  ...resume(swing, 198),
];
const doubleBrace = [
  ...brace.filter(key => key[0]! <= 569),
  [725, -.36, -.39, .324, -.083, .982],
  [936, -.085, -.095, .089, -.009, .972],
  [1060, -.035, -.021, .006, .052, .981],
  ...resume(brace, 196),
];

export const heavyHammer = { interval, contact, hold, swing, rebound, brace, doubleSwing, doubleBrace };
