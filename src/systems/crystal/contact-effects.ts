import { WEAPON_DATA } from '@/generated/weapon-data';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';

// The 0.58-unit walk/breath excursion stays inside the hollow's eye strip.
export const keeperEyeHeight = 31.375;
export const groveFieldOfView = 69;
export const groveAspect = 1.5;

export type CrystalImpact = { x: number; y: number; lift: number; slope: number; distance: number };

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
  const quality = gear?.qualityRank ?? 1;
  const light = gear?.variant === 'light', mineral = gear?.variant === 'resistant';
  const palette = light ? [0x90ddfa, 0xf2f3cb, 0x8ebccf] : mineral ? [0x62d5c3, 0xe6edbd, 0x3faba5] : [0xff934b, 0xffdb99, 0xa9fff1];
  for (let i = 0; i < 16 + quality * 2; i++) {
    const carry = i < 7;
    const t = age / (carry ? 0.22 : 0.41);
    const speed = (carry ? light ? 49 : mineral ? 24 : 33 : 9) + random() * 20;
    const angle = turn + (random() - 0.5) * (carry ? light ? .47 : mineral ? 1.7 : .86 : 5.5);
    const vertical = (carry ? push.lift * speed : 12) + (random() - 0.38) * 31;
    const scale = (0.13 + random() * 0.19) * Math.max(0, 1 - t * t);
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
      scale * (carry ? light ? 6.2 : mineral ? 2.1 : 4.2 : 1.93),
      color,
      Math.atan2(speed, vertical - 198 * age) + (carry ? 0 : age * 15),
      angle - Math.PI / 2,
    );
  }
}
