import { catalog, isWeapon } from '../arsenal/catalog';
import { keeperEyeHeight } from '@/config/rift-distance';
import type { AttackPlan } from '../arsenal/projection';
import { thrusts } from '../motion/thrust';
import { strikeTiming } from '../arsenal/melee';
import { WEAPON_DATA } from '@/generated/weapon-data';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';

// The 0.58-unit walk/breath excursion stays inside the hollow's eye strip.
export { keeperEyeHeight };
export const groveFieldOfView = 69;
export const groveAspect = 1.5;
export const groveClip = { near: 0.55, far: 920 } as const;

export type CrystalImpact = {
  x: number; y: number; lift: number; slope: number; distance: number;
  force?: number; hold?: number; pressMs?: number; rank?: number; family?: '刀' | '矛' | '棍' | '锤';
};

// Screen-right and up components of the final 12 ms before contact,
// averaged over each family. For thrusts keep most of the horizontal
// impulse on the shaft axis, even during a large cross-body draw.
const strikes = {
  棍: [[-.68, -.52], [.84, .18], [-.13, -.86]],
  锤: [[-.84, -.47], [.79, .57], [-.23, -.91]],
  矛: [[-.25, -.29], [.12, .65], [-.19, -.36]],
  刀: [[-.84, -.49], [.81, .51], [-.53, -.82]],
} as const;
export function meleeImpact(plan: AttackPlan, dx: number, dy: number, pitch: number): CrystalImpact | undefined {
  const b = catalog[plan.base], c = plan.combo;
  if (!c || !b || !isWeapon(b) || b.type === '镰刀' || b.type === '鱼叉') return;
  const [side, lift] = strikes[b.type][c.index];
  const distance = Math.hypot(dx, dy), forward = Math.sqrt(1 - side * side);
  const thrust = b.type === '矛';
  const impulse = thrust ? [1.09, 1.16, 1.32] : [1, .94, 1.32];
  const force = (.84 + b.power * .043) * impulse[c.index]!;
  return {
    x: (dx * forward - dy * side) / (distance || 1),
    y: (dy * forward + dx * side) / (distance || 1),
    lift, distance, force, family: b.type, rank: plan.rank,
    // A thrust carries the body past first contact instead of freezing
    // the target for the entire driving phase.
    ...(thrust ? { pressMs: thrusts[c.index].pointStop / c.rate }
      : { hold: Math.min(64, strikeTiming(plan.base, c).hold * .74) }),
    slope: contactSlope(pitch, 0, 0),
  };
}

// Project to the near face of the subject, never beyond the horizon when
// the player looks straight up or down. This does not expand the hit test.
export function contactSlope(pitch: number, screenY: number, yaw: number) {
  const rise = screenY * Math.tan((groveFieldOfView * Math.PI) / 360);
  const axis = Math.cos(pitch) - rise * Math.sin(pitch);
  const run = Math.hypot(axis, Math.tan(yaw));
  return (Math.sin(pitch) + rise * Math.cos(pitch)) / Math.max(0.1, run);
}

type Hit = RiftPresentationView['events'][number];
type Emit = (
  x: number,
  y: number,
  z: number,
  size: number,
  length: number,
  color: number,
  lean: number,
  spin: number,
) => void;

/** Break a few bright facets off the near surface. The first group carries
 * the motion of the contact, the other catches the light and falls away. */
export function scatterContact(
  event: Hit,
  age: number,
  species: string | undefined,
  random: () => number,
  emit: Emit,
) {
  const push = event.impact;
  if (!push || age < 0 || age >= 0.41) return;
  // Rest-pose surface depths, in grove units. The bearer's mask
  // overhangs the breastplate and the hound carries its head well forward.
  let top = 22,
    depth = 8;
  switch (species) {
    case 'Bearer':
      top = 37;
      depth = keeperEyeHeight + (push.distance - 8) * push.slope > 29.5 ? 16.6 : 8.6;
      break;
    case 'Choir':
      top = 37;
      depth = 10.8;
      break;
    case 'Hound':
      top = 17;
      depth = 19.7;
      break;
    case 'Loom':
      top = 16;
      depth = 11.7;
      break;
  }
  const inset = Math.min(push.distance * 0.52, depth);
  const high = Math.max(4, Math.min(top, keeperEyeHeight + (push.distance - inset) * push.slope));
  const x = event.position.x - event.direction.x * inset;
  const z = event.position.y - event.direction.y * inset;
  const turn = Math.atan2(push.x, push.y);
  const gear = event.contactModel ? WEAPON_DATA[event.contactModel] : undefined;
  const quality = push.rank ?? gear?.qualityRank ?? 1;
  const force = push.force ?? 1;
  const slash = push.family === '刀', puncture = push.family === '矛';
  const blunt = push.family === '棍' || push.family === '锤';
  const light = gear?.variant === 'light', mineral = gear?.variant === 'resistant';
  const palette = slash ? [0xff8052, 0xffdec5, 0xfafdfc] : puncture ? [0x80eee3, 0xe2ffe1, 0xffac51]
    : blunt ? [0xf18446, 0xffcf87, 0xb3f4ea] : light ? [0x90ddfa, 0xf2f3cb, 0x8ebccf] : mineral ? [0x62d5c3, 0xe6edbd, 0x3faba5] : [0xff934b, 0xffdb99, 0xa9fff1];
  for (let i = 0; i < 16 + quality * 2 + (force > 1.2 ? 5 : 0); i++) {
    const carry = i < (slash ? 10 : 7);
    const t = age / (carry ? 0.22 : 0.41);
    const speed = ((carry ? light || slash ? 49 : mineral ? 24 : 33 : 9) + random() * 20) * force;
    const angle = turn + (random() - 0.5) * (carry ? puncture ? .27 : light || slash ? .47 : blunt || mineral ? 1.7 : .86 : 5.5);
    const vertical = (carry ? push.lift * speed : 12) + (random() - 0.38) * 31;
    const scale = (blunt ? 1.4 : 1) * (0.13 + random() * 0.19) * Math.max(0, 1 - t * t);
    if (scale <= 0) continue;
    const radius = (0.015 + age * (1 - 0.4 * t)) * speed;
    const y = high + vertical * (age + 0.015) - age * age * 99;
    if (y <= 0) continue;
    const color = palette[i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0]!;
    emit(
      x + Math.sin(angle) * radius,
      y,
      z + Math.cos(angle) * radius,
      scale,
      scale * (carry ? slash ? 7.8 : light ? 6.2 : blunt || mineral ? 2.1 : 4.2 : 1.93),
      color,
      Math.atan2(speed, vertical - 198 * age) + (carry ? 0 : age * 15),
      angle + (push.family ? 1 : -1) * Math.PI / 2,
    );
  }
  // Fine chips reflect off the near face. Keep them separate from the
  // larger fragments carried deeper along the direction of the blow.
  if (!push.family || age >= .18) return;
  const back = Math.atan2(-event.direction.x, -event.direction.y);
  const side = push.x * event.direction.y - push.y * event.direction.x;
  const fade = 1 - age / .18;
  for (let i = 0; i < (force > 1.2 ? 11 : 6); i++) {
    const angle = back + (slash ? side : 0) * .73 + (random() - .5) * (puncture ? 1.35 : 2.36);
    const speed = (21 + random() * 30) * Math.min(1.35, force);
    const range = Math.min(push.distance * .23, 1.1 + speed * age * (1 - age));
    const up = (random() - .44) * 54 + push.lift * (slash ? 27 : 12);
    const width = (.062 + .11 * random()) * fade;
    emit(x + Math.sin(angle) * range, high + up * (age + .013) - age * age * 88,
      z + Math.cos(angle) * range, width, width * (blunt ? 4 : 8), palette[i % 3]!,
      Math.atan2(speed, up - 176 * age), angle + Math.PI / 2);
  }
}
