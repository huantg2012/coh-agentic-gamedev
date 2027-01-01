import type { SiteTool, V } from '../design';
import { bone, crest, offset, root, tau, web } from './shipyard';

/** A shell plate grown across the timber. The undercut at the basal rim
 * throws a shadow, while the two ridges share the same irregular lobes.
 * The tangent, crosswise reach and surface normal are scaled in place. */
export function crust(s: SiteTool, origin: V, tangent: V, across: V, normal: V) {
  const phase = origin[0] * 0.71 + origin[1] * 0.43 + origin[2];
  const rim = (width: number, height: number) =>
    Array.from({ length: 14 }, (_, i): V => {
      const a = (tau * i) / 14;
      const notch = 0.87 + 0.134 * Math.sin(a * 3 + phase) + 0.097 * Math.cos(a * 5 + phase * 0.56);
      const k = width * notch;
      const p = offset(offset(origin, tangent, k * Math.cos(a)), across, k * Math.sin(a));
      return offset(p, normal, height + 0.17 * width * Math.cos(a * 4 - phase));
    });
  const foot = rim(0.84, -0.38),
    lip = rim(1.1, 0.17),
    cut = rim(0.91, 0.48),
    cap = rim(0.49, 0.79);
  web(s, foot, lip, root);
  web(s, lip, cut, crest);
  web(s, cut, cap, bone);
  const peak = offset(offset(origin, normal, 0.96), across, 0.13);
  for (let i = 0; i < cap.length; i++) {
    const j = (i + 1) % cap.length;
    s.tri(cap[i]!, cap[j]!, peak, i % 3 === 1 ? crest : bone);
    s.tri(foot[i]!, foot[j]!, origin, root);
  }
}

/** A narrow calcite tongue leaving a broad, split base. */
export function tooth(s: SiteTool, anchor: V, width: number, drop: number, lean: number) {
  const bend = width * 0.28 * Math.cos(anchor[0] * 1.71);
  const shoulder = offset(anchor, [bend, 0.08, -drop * 0.17]);
  const tip = offset(anchor, [lean, 0.15, -drop]);
  s.tube(
    [anchor, shoulder, offset(anchor, [lean * 0.7, 0.14, -drop * 0.42]), tip],
    [width, width * 0.84, width * 0.39, width * 0.043],
    bone,
    7,
  );
  s.tube(
    [
      offset(anchor, [-width * 0.56, 0.38 * width, -0.04]),
      offset(shoulder, [-width * 0.56, 0.44 * width, -0.13]),
      offset(anchor, [bend - 0.61 * width, 0.1, -drop * 0.56]),
    ],
    [width * 0.48, width * 0.31, width * 0.033],
    crest,
    5,
  );
}
