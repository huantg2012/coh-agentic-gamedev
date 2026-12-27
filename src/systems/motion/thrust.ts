// Source milliseconds relative to first contact. Lock the thrust line
// this far BEFORE the strike in the studio and in the aimed Rift pose.
export const thrustLead = 70;

// Positive offsets drive the hand, the workshop pad and the Rift victim.
export const spearPunch = {
  separate: 38, pointStop: 85, shoulderStop: 107, draw: 125, missStop: 91, recoilPeak: 145,
} as const;
export const spearLift = {
  separate: 42, pointStop: 92, shoulderStop: 115, draw: 134, missStop: 99, recoilPeak: 150,
} as const;
export const spearDrive = {
  separate: 50, pointStop: 102, shoulderStop: 129, draw: 146, missStop: 112, recoilPeak: 160,
} as const;

export const thrusts = [spearPunch, spearLift, spearDrive] as const;
