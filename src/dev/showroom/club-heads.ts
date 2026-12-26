import type { Stroke } from './stroke-sequence';

type XYZ = [number, number, number];
type ClubPoint = {
  label: string;
  vertex: number;
  point: XYZ;
  // Changes to the windup take at contact, in the order used by SweepKey.
  stance: [turn: number, rise: number, advance: number, lift: number, sweep: number,
    fold: number, cross: number, bank: number];
};

export type ClubHead = {
  trace: string;
  targetMm: XYZ;
  // On a thick barrel the backhand needs more of the roll during loading.
  backhandTurn?: number;
  points: Record<Stroke, ClubPoint>;
};

// Coordinates are in the mounted frame. Each trace follows one actual
// vertex throughout a stroke, including a miss and the return to guard.
export const clubHeads: Record<string, ClubHead> = {
  baseball_bat: {
    trace: '棒头轨迹', targetMm: [0, -34, -865],
    backhandTurn: 26,
    points: {
      7: { label: '粗端外侧', vertex: 14104, point: [0.07264381, 1.39808488, -0.06687333],
        stance: [0.00802, -0.14733, 0.2568, -0.0087, -0.10628, 0.02308, -0.33274, 0.51396] },
      8: { label: '粗端反侧', vertex: 14195, point: [-0.09541027, 1.43450892, -0.02416116],
        stance: [-0.2718, -8.25857, -11.76111, -2.8783, 3.98975, 7.82902, -8.06242, 15.33115] },
      6: { label: '粗端下沿', vertex: 14105, point: [0.06064756, 1.39775908, -0.07791998],
        stance: [0.13036, -1.14989, 1.84582, -0.25264, -0.3694, 0.16155, 0.08389, 2.0387] },
    },
  },
  cane: {
    trace: '杖身轨迹', targetMm: [0, -34, -856],
    points: {
      7: { label: '杖端外侧', vertex: 38650, point: [0.02817538, 1.53890999, -0.02817538],
        stance: [-0.32941, -0.60538, -2.32476, -0.82142, 0.19647, 0.26533, 0.87028, -0.34684] },
      8: { label: '杖身反侧', vertex: 38658, point: [-0.03848828, 1.53890999, -0.0103129],
        stance: [-1.02759, -1.26158, -1.28513, -0.71562, -1.94924, 0.72837, -3.59975, 3.57069] },
      6: { label: '杖端下沿', vertex: 38650, point: [0.02817538, 1.53890999, -0.02817538],
        stance: [-0.62896, -2.91333, -1.32542, -1.05832, -0.7733, 0.89305, 2.19848, -1.14905] },
    },
  },
  telescopic_baton: {
    trace: '末节轨迹', targetMm: [0, -34, -837],
    points: {
      7: { label: '末节外侧', vertex: 28261, point: [0.02861078, 1.3870908, -0.03587678],
        stance: [0.03083, -0.06024, 0.94576, 0.09684, -0.44148, -0.23776, -1.32407, 0.4841] },
      8: { label: '末节反侧', vertex: 28253, point: [-0.04134377, 1.3870908, -0.01991011],
        stance: [0.0673, -0.00898, 2.98919, -0.29903, -1.17503, -0.8748, -3.70746, 1.9088] },
      6: { label: '末节下沿', vertex: 28261, point: [0.02861078, 1.3870908, -0.03587678],
        stance: [0.12, 0.14983, 2.91013, 0.24571, -0.84829, -0.32828, -0.55122, 2.50477] },
    },
  },
};
