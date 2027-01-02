import { rise, type SiteTool, type V, type P } from '../../../../../src/systems/crystal/sites/design';
import { noise } from '../../../../../src/systems/crystal/sites/grove/fibres';
import { black, iron, oak, timber, tar } from '../../../../../src/systems/crystal/sites/grove/waterworks';

const slate: P[] = [
  ['slate', 0x4d5656],
  ['slate', 0x474c4d],
  ['slate', 0x555349],
  ['slate', 0x575a53],
  ['slate', 0x525252],
  ['slate', 0x45494a],
];
const joint: P = ['stone', 0x312e2a],
  wornLip: P = ['slate', 0x726f5c];
const tint = (n: number) => slate[Math.floor(noise(n) * slate.length)]!;
const floor = (u: number, v: number, d = 0): V => [u, v, Math.max(0, rise(u) + d)];

/** Work from the two grade changes. A water groove returns under the top surface.
 * Nothing projects into the lane between -22 and +22. */
function paving(frame: SiteTool, deck: SiteTool) {
  for (const start of [-144, -48, 48]) {
    for (let j = 0; j < 6; j++) {
      const a = -27 + j * 9,
        b = a + 9;
      const offset = (j % 2) * 6;
      for (let i = -offset; i < 96; i += 12) {
        const u = start + Math.max(0, i),
          x = start + Math.min(96, i + 12);
        const seed = u * 87.4 + j * 34;
        const bevel = 0.119 + noise(seed) * 0.121;
        const top = [
          floor(u + bevel, a + bevel),
          floor(x - bevel, a + bevel),
          floor(x - bevel, b - bevel),
          floor(u + bevel, b - bevel),
        ];
        const seam = [floor(u, a, -0.36), floor(x, a, -0.36), floor(x, b, -0.36), floor(u, b, -0.36)];
        deck.quad(top[0]!, top[1]!, top[2]!, top[3]!, tint(seed));
        for (let p = 0; p < 4; p++) {
          const q = (p + 1) % 4;
          frame.quad(top[p]!, top[q]!, seam[q]!, seam[p]!, noise(seed + p) > 0.83 ? wornLip : joint);
        }
      }
    }
    for (const f of [-1, 1])
      for (let i = 0; i < 96; i += 8) {
        const u = start + i,
          x = u + 8,
          seed = u + f * 4.65;
        const edge = (k: number, v: number, h: number) => floor(k, v * f, h);
        const lip = (k: number) =>
          Math.min(1, rise(k) * 0.18) * (start === -48 ? 0.18 : 2.19 + 0.22 * noise(seed));
        const curb = (k: number) => [
          edge(k, 27, -0.36),
          edge(k, 27, lip(k) - 0.29),
          edge(k, 27.36, lip(k)),
          edge(k, 31.66, lip(k)),
          edge(k, 32, lip(k) - 0.31),
          edge(k, 32, -2.11),
        ];
        const startRing = curb(u),
          endRing = curb(x);
        for (let k = 1; k < startRing.length; k++) {
          const a = startRing[k - 1]!,
            b = startRing[k]!,
            c = endRing[k]!,
            d = endRing[k - 1]!;
          frame.quad(a, b, c, d, k === 2 || k === 4 ? wornLip : tint(seed + 3.4));
          if (start !== -48) {
            frame.tri(startRing[0]!, a, b, joint);
            frame.tri(endRing[0]!, c, d, joint);
          }
        }
        if (start !== -48) {
          frame.quad(edge(u, 32, -2.11), edge(x, 32, -2.11), edge(x, 24, -2.11), edge(u, 24, -2.11), joint);
        }
      }
  }
}

// Project the full thickness right up to the sides of the waterway. Stone
// bevels sit behind the plane U=±48. Small gaps between blocks reveal mortar.
function abutment(s: SiteTool, side: number) {
  const wall = (v: number, h: number): V => [side * 48.14, v, h];
  s.quad(wall(-32, 41.02), wall(32, 41.02), wall(32, 45.65), wall(-32, 45.65), joint);
  for (let j = 0; j < 7; j++) {
    const h = j * 5.86;
    for (let v = -32 - (j % 2) * 4; v < 32; v += 8) {
      const a = Math.max(v, -32),
        b = Math.min(v + 8, 32);
      // Blocks are flush with the limit. Raked joints and faces share the same
      // datum as the end of the solid slope, including both outermost stones.
      const p = (z: number, y: number): V => [side * 48, z, y];
      const d = 0.12 + noise(v + j * 67) * 0.15;
      const c = [p(a + d, h + d), p(b - d, h + d), p(b - d, h + 5.86 - d), p(a + d, h + 5.86 - d)];
      const trough = (v: number, y: number): V => [side * (Math.abs(v) === 32 ? 48 : 48.14), v, y];
      const r = [trough(a, h), trough(b, h), trough(b, h + 5.86), trough(a, h + 5.86)];
      s.quad(c[0]!, c[1]!, c[2]!, c[3]!, tint(v + 3 * j));
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) % 4;
        s.quad(r[i]!, r[n]!, c[n]!, c[i]!, i === 2 ? wornLip : joint);
      }
    }
  }
  for (const f of [-1, 1]) {
    const face = (u: number, v: number, h: number): V => [side * u, f * v, h];
    const edge = (u: number, v: number): V => face(u, v, Math.max(0, rise(u) - 0.36));
    s.tri(face(48, 24, 0), edge(48, 24), face(144, 24, 0), joint);
    s.quad(face(48, 0, 0), face(144, 0, 0), face(144, 24, 0), face(48, 24, 0), joint);
    // Solid corner quoins extend all the way to V=32. The rest steps back
    // for the machinery on both banks, leaving a recessed service bay.
    // Set the inset courses back from both return walls to keep the exposed faces distinct.
    const w = 53;
    s.quad(face(48, 32, 0), face(w, 31.84, 0), edge(w, 31.84), edge(48, 32), tint(w));
    s.quad(face(w, 32, 0), face(w, 24, 0), edge(w, 24), edge(w, 32), joint);
    for (let j = 0; j < 7; j++) {
      const a = j * 5.86;
      s.box([50.5 * side, 30.5 * f, a + 2.83], [4.64, 3, 5.66], tint(j + side), 0.21);
      s.box([50.5 * side, 31.94 * f, a + 5.73], [4.64, 0.12, 0.26], joint);
    }
    for (let j = 0; j < 8; j++) {
      const h = j * 5.1;
      let u = w;
      const end = 144 - ((h + 5.5) * 96) / 46;
      for (let k = 0; u + 0.12 < end; k++) {
        const seed = side * 13 + f * 5 + j * 37 + k * 0.31;
        const x = Math.min(end, u + 8.6 + noise(seed) * 4.6 - (k === 0 && j % 2 ? 4.3 : 0));
        const v = 24.7 + 1.65 * noise(seed * 2);
        const a = face(u, v, h),
          b = face(x, v - 0.35, h + 0.23),
          c = face(x, v - 0.25, h + 4.96),
          d = face(u, v, h + 4.73);
        const r = [face(u, 24, h), face(x, 24, h + 0.23), face(x, 24, h + 4.96), face(u, 24, h + 4.73)];
        const t = [a, b, c, d];
        s.quad(a, b, c, d, tint(seed + 1));
        for (let i = 0; i < 4; i++) {
          const n = (i + 1) % 4;
          s.quad(t[i]!, t[n]!, r[n]!, r[i]!, i === 2 ? wornLip : joint);
        }
        u = x;
      }
    }
  }
}

export function foundations(frame: SiteTool, deck: SiteTool) {
  paving(frame, deck);
  for (const sign of [-1, 1]) abutment(frame, sign);
  // A five-unit lintel carried on the chases in both banks. End-grain
  // joists sit between bolted rim timbers, with tar between each pair.
  frame.box([0, 0, 43.03], [96, 62.7, 4.06], tar);
  for (let u = -44; u < 48; u += 8) {
    frame.box([u, 0, 43.37], [7.94, 55.9, 4.54], u % 3 ? timber : oak, 0.128);
    for (const f of [-1, 1]) {
      frame.box([u, 30.18 * f, 42.6], [7.99, 3.25, 3.2], timber, 0.12);
      frame.box([u, 31.72 * f, 42.48], [2.8, 0.43, 2.57], black, 0.097);
      frame.tube(
        [
          [u, 31.9 * f, 42.49],
          [u, 32 * f, 42.49],
        ],
        0.59,
        iron,
        6,
      );
    }
  }
}
