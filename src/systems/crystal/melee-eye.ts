import { Quaternion, type PerspectiveCamera } from 'three';
import { applyImpact, applySlash, applyTurn } from '@/dev/weapon-motion/impact-view';
import { strikeClocks } from '@/generated/strike-clocks';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { styles, type Beat } from '../arsenal/melee';
import { catalog, category } from '../arsenal/catalog';
import { arc } from '../motion/phrasing';
import { keeperEyeHeight } from './contact-effects';
import { handScale } from './gear-hand';

type Attack = RiftPresentationView['player']['attack'];

// Fast blades can have a shorter contact hold than a single frame. Show
// the bind at least once when the display crosses it, then spend a little
// less time in follow-through. Never rewind a restored save, the actual
// combat clock, an empty swing or the beginning of the next strike.
export function strikeDisplay() {
  let sequence: number | undefined;
  let windup = false, first = 0, delay = 0, until = 0;
  return (p: Attack): Attack => {
    const same = sequence === p.sequence;
    const bind = same && windup && !!p.landed;
    windup = p.phase === 'windup';
    sequence = p.sequence;
    if (!same || !p.plan?.combo || !p.landed) {
      delay = 0;
      return p;
    }
    const age = p.elapsedMs - p.windupMs;
    if (bind) {
      first = age;
      delay = Math.max(0, age - p.contactHoldMs * .45);
      until = Math.min(first + 86, p.plan.interval - p.windupMs);
    }
    if (!delay || age >= until || age < first) {
      delay = 0;
      return p;
    }
    return { ...p, elapsedMs: p.elapsedMs - delay * (until - age) / (until - first) };
  };
}

export function resetEye(near: PerspectiveCamera) {
  near.position.set(0, 0, 0);
  near.quaternion.identity();
}

// The same eye drives both render passes. Keep collision, aim, world
// visibility and interaction rays fixed to the player's original heading.
export function meleeEye(near: PerspectiveCamera, world: PerspectiveCamera, p: Attack, reduce: boolean) {
  resetEye(near);
  const c = p.plan?.combo;
  if (!p.plan || !c || reduce) return;
  const { base } = p.plan;
  const family = category(catalog[base]!);
  function move(index: Beat, t: number, hit: boolean) {
    const heavy = index === 2, reverse = index === 1;
    if (family === '矛') return applyTurn(near, t, hit, index);
    if (family === '刀') return applySlash(near, t, hit, reverse, heavy);
    const hammer = family === '锤';
    const load = arc(t, heavy ? -287 : -177, heavy ? -127 : -91, -76, -4);
    const drop = arc(t, -38, heavy ? 73 : 34, heavy ? 96 : 47, heavy ? 313 : 107);
    const turn = (reverse ? -1 : 1) * (load - .81 * drop);
    const pitch = (heavy ? 1 : reverse ? -.37 : .44) * (load - 1.18 * drop);
    near.translateX(.085 * turn);
    near.translateY(.13 * pitch);
    near.translateZ(.12 * load - (heavy ? .26 : .15) * drop);
    near.rotateY(turn * (heavy ? -.035 : -.045));
    near.rotateX(pitch * (hammer ? .081 : .066));
    near.rotateZ(turn * (hammer ? -.028 : -.044));
    if (hit) applyImpact(near, t, heavy, reverse, false);
  }
  // Continue the previous shoulder's inertia into the next draw.
  // In particular, a missed hammer stroke hands off to the next stroke
  // only 63 ms after passing the mark, while the eye is still falling.
  if (c.from !== 'rest') {
    const i = c.index === 0 ? 2 : c.index === 1 ? 0 : 1;
    const prev = strikeClocks[styles[base]!.id][i];
    move(i, prev[c.from].end - prev.contact + p.elapsedMs * c.rate, c.from === 'hit');
  }
  move(c.index, (p.elapsedMs - p.windupMs) * c.rate, !!p.landed);
  // Keep the strike weight, trim extremes when fighting in close quarters.
  near.position.multiplyScalar(.84);
  near.quaternion.slerp(identity, .27);
  const scale = keeperEyeHeight / (1.62 * handScale);
  world.translateX(near.position.x * scale);
  world.translateY(near.position.y * scale);
  world.translateZ(near.position.z * scale);
  world.quaternion.multiply(near.quaternion);
  near.updateMatrixWorld();
}
const identity = new Quaternion();
