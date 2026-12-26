// Points in the released GLBs, before the close camera's non-uniform scale.
// The backhand rises under the target. For a broad head the lower rim, not
// the centre of the opposite face, meets the leather first.
type XYZ = [number, number, number];
type Contact = { label: string; detail: string; point: XYZ };
type HammerHead = {
  lift: number; // translation along the mounted shaft in close-up units
  seatMm: number;
  grip?: { slope: number; offsetMm: number };
  // Shoulder translations in physical millimetres, relative to the original take.
  stance?: { guard: XYZ; overhead: XYZ };
  backhandMm?: number;
  front: Contact;
  back: Contact;
};

export const hammerHeads: Record<string, HammerHead> = {
  claw_hammer: {
    lift: .15, seatMm: 22,
    front: { label: '锤面', detail: '跟踪平锤面中心。', point: [-.489, .754, 0] },
    // claw_hammer_7, vertex 10371. The midpoint between the prongs is empty.
    back: { label: '羊角', detail: '跟踪分叉羊角中最先接触靶面的叉尖。', point: [.53294831514, .57707554102, -.07199580222] },
  },
  iron_hammer: {
    lift: .011, seatMm: 30,
    front: { label: '锤面', detail: '跟踪方形铁锤面的中心。', point: [-.50281, .874, 0] },
    back: { label: '背面', detail: '跟踪反手上扬时先触靶的方锤背面下角。', point: [.336808, .675, -.1502124] },
  },
  mallet: {
    lift: .09, seatMm: 16, backhandMm: -1.5,
    front: { label: '槌面', detail: '跟踪圆形木槌面的中心。', point: [-.565, .899, 0] },
    back: { label: '背面', detail: '跟踪反手上扬时先触靶的木槌背面下缘。', point: [.3571338, .6594352, -.1120664] },
  },
  pick_hammer: {
    lift: 0, seatMm: -4, backhandMm: 12.4,
    grip: { slope: .24, offsetMm: .6 },
    stance: { guard: [65, 45, 0], overhead: [0, 65, 50] },
    front: { label: '锤尖', detail: '跟踪尖锤凿头的尖端。', point: [-1.0565, .9336, 0] },
    back: { label: '锤面', detail: '跟踪尖锤背面平头的下缘。', point: [.254, .8960811, -.1107274] },
  },
};
