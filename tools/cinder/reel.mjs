import { recordReel } from '../crystal/guided-reel.mjs';

// View id, length in frames and angular distance of the horizontal / vertical drag.
const shows = [
  [
    'low',
    [
      ['grove', 80, 0.163, -0.037],
      ['vane', 50, -0.33, -0.04],
      ['hollow', 78, 0.189, -0.11],
      ['skip', 51, -0.23, 0.054],
    ],
  ],
  [
    'severe',
    [
      ['fibres', 60, -0.31, 0.043],
      ['beast', 55, 0.36, 0.036],
      ['keeper', 64, -0.36, 0.034],
      ['volume', 53, 0.195, -0.012],
      ['ENM_RWR_01', 65, -0.41, 0.044],
      ['exit', 80, 0.209, -0.033],
    ],
  ],
];
await recordReel('kilns', shows);
