import { Object3D, Vector3 } from 'three';
import { deployment, motions, sampleGearPose } from './motion';
import { ease, arc } from '../motion/phrasing';
import type { WeaponAttackPose } from '../weapon-swing';

export interface WeaponPart {
  id: string;
  pivot?: number[];
  /** Joint endpoint and tangent at rest, in weapon coordinates. */
  from?: number[];
  to?: number[];
}
/** Motion uses only archived geometry. An ordinal identifies each welded set of
 * primitives, including the moving head of the rail and the final chain link. */
export function weaponJoints(root: Object3D, heldId?: string) {
  const parts = new Map<string, { part: WeaponPart; nodes: Object3D[] }>();
  root.traverse((node) => {
    const part = node.userData.weaponPart as WeaponPart | undefined;
    if (!part) return;
    const item = parts.get(part.id) ?? { part, nodes: [] };
    item.nodes.push(node);
    parts.set(part.id, item);
  });
  if (heldId && motions[heldId]?.track === 'drop') {
    const v = new Float64Array(13);
    return (p?: WeaponAttackPose) => {
      const angle = p && sampleGearPose(p, p.elapsedMs, v, heldId) ? v[6]! : -0.0494;
      root.rotation.y = angle;
      root.position.set(-0.08 + 0.08 * Math.cos(angle), 0, -0.08 * Math.sin(angle));
    };
  }
  if (!parts.size) return;
  const links = Array.from(parts.values())
    .filter((v) => v.part.from && v.part.to)
    .sort((a, b) => Number(a.part.id.slice(1)) - Number(b.part.id.slice(1)));
  const end = new Vector3(),
    joint = new Vector3(),
    tip = new Vector3(),
    axis = new Vector3(0, 0, 1);
  return (p?: WeaponAttackPose) => {
    const fly = p ? deployment(p) * 2.76 : 0;
    for (const [id, group] of parts)
      for (const node of group.nodes) {
        if (id === 'shoot') node.position.y = fly;
        if (id === 'tether') node.scale.y = 1 + fly / 0.22;
        if (id === 'spring') {
          node.scale.y = 1 - 0.198 * fly;
          node.position.y = (group.part.pivot?.[1] ?? 0) * (1 - node.scale.y);
        }
        if (group.part.pivot && ['barbL', 'barbR', 'reel'].includes(id)) {
          const angle = id === 'reel' ? fly * 3.461 : fly * (id === 'barbL' ? -0.137 : 0.137);
          end.fromArray(group.part.pivot);
          node.position.copy(end).sub(joint.copy(end).applyAxisAngle(axis, angle));
          node.rotation.z = angle;
          if (id !== 'reel') node.position.y += fly;
        }
      }
    if (!links.length) return;
    const t =
      p?.plan && p.phase !== 'idle'
        ? p.elapsedMs < p.plan.contact
          ? p.elapsedMs / p.plan.contact
          : 1 + (p.elapsedMs - p.plan.contact) / (p.plan.interval - p.plan.contact)
        : 0;
    const sign = p?.sequence && p.sequence % 2 === 0 ? -1 : 1;
    for (let i = 0; i < links.length; i++) {
      const { part, nodes } = links[i]!;
      joint.fromArray(part.from!);
      tip.fromArray(part.to!);
      if (!i) end.copy(joint);
      const fraction = i / links.length;
      // Lag travels outwards during acceleration. At impact the reversal propagates back
      // along the chain. Recompute from the first joint so seeking cannot stretch a link.
      const delay = 0.137 * fraction,
        u = t - delay;
      const rest = Math.atan2(joint.x - tip.x, tip.y - joint.y);
      const ang =
        arc(u, 0.052, 0.526, 0.561, 0.897) * (-0.642 - 0.451 * fraction) * sign +
        arc(u, 0.462, 0.862, 1.046, 1.573) * (sign * (0.266 + 0.119 * fraction) - rest) +
        arc(u, 0.88, 1.119, 1.228, 1.587) * sign * (p?.landed ? -0.488 : 0.51) +
        arc(u, 1.286, 1.623, 1.697, 1.858) * 0.279 * sign * (1 - ease(t, 1.737, 2));
      joint.applyAxisAngle(axis, ang);
      for (const node of nodes) {
        node.rotation.z = ang;
        node.position.copy(end).sub(joint);
      }
      end.add(tip.applyAxisAngle(axis, ang).sub(joint));
    }
  };
}
