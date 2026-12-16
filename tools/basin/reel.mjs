import { recordReel } from '../crystal/guided-reel.mjs';

// The first run keeps the intact ship to port. The return run follows
// the broken keel to the buoy. Each shot moves the live inspection camera.
await recordReel('soundings', [
  [
    'low',
    [
      ['grove', 88, 0.268, -0.047],
      ['packet', 61, -0.186, 0.052],
      ['reach', 66, -0.113, -0.009],
      ['hollow', 56, -0.353, 0.07],
      ['canopy', 65, 0.395, 0.11],
    ],
  ],
  [
    'severe',
    [
      ['beast', 54, -0.32, -0.038],
      ['ENM_INF_03', 48, 0.245, 0.035],
      ['volume2', 53, -0.236, -0.029],
      ['keeper', 56, 0.18, 0.062],
      ['ENM_RWR_01', 57, -0.28, 0.051],
      ['whaler', 83, 0.289, -0.053],
      ['bell', 55, -0.27, -0.09],
    ],
  ],
  // The medium basin lets the camera hold both the beacon and the open shell.
  ['medium', [['exit', 74, 0.203, 0.028]]],
]);
