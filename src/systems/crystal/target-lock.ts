import type { Vector2 } from '@/types/game-types';
import { clamp, shortestArc } from '@/utils/math';
import { groveAspect, groveFieldOfView, keeperEyeHeight } from './contact-effects';

export type LockAction = 'toggle' | 'next' | 'previous';
export interface LockTarget {
  id: string;
  position: Readonly<Vector2>;
  /** Aim point above the floor, in world units. */
  height: number;
  /** Live line of sight and light. Keep occluded actors in the list until dead. */
  visible: boolean;
}
export interface LockAim {
  id: string;
  yaw: number;
  pitch: number;
  /** Bearing only. The weapon still owns reach, footprint and obstruction. */
  aim: number;
  count: number;
}
type Candidate = { target: LockTarget; right: number; score: number };

const halfHeight = Math.tan(groveFieldOfView * Math.PI / 360);
const graceMs = 240;
const viewBasis = (yaw: number, pitch: number) => ({
  cos: Math.cos(yaw), sin: Math.sin(yaw), level: Math.cos(pitch), rise: Math.sin(pitch),
});

// Limit the initial turn, then decay the remaining error exponentially.
// Integrate the changeover within the frame so a low frame rate does not
// overshoot the target or make switching to the other side take longer.
function follow(error: number, ms: number, speed: number) {
  if (!ms || !error) return 0;
  const decayMs = 34;
  const span = Math.abs(error);
  const slowAt = speed * decayMs;
  const cruiseMs = Math.max(0, span - slowAt) / speed;
  if (ms <= cruiseMs) return Math.sign(error) * speed * ms;
  const left = Math.min(span, slowAt) * Math.exp((cruiseMs - ms) / decayMs);
  return left < 1e-5 ? error : error - Math.sign(error) * left;
}

/** Owns only target identity and selection order. All positions, visibility
 * and the unshaken player view are sampled again on every gameplay tick. */
export class TargetLock {
  private current?: string;
  private eligible = 0;
  private lostMs = 0;
  private readonly order: string[] = [];
  private initialView?: ReturnType<typeof viewBasis>;
  private readonly initialGroup = new Set<string>();

  get id() { return this.current; }
  get count() { return this.eligible; }

  clear() {
    this.current = undefined;
    this.eligible = 0;
    this.lostMs = 0;
    this.order.length = 0;
    this.initialGroup.clear();
    this.initialView = undefined;
  }

  private select(choices: Candidate[], reverse: boolean) {
    // Freeze left-to-right order until release. Crossing enemies, reordering
    // by the AI or moving the reticle cannot make Tab bounce between two IDs.
    choices.sort((a, b) => a.right - b.right || a.score - b.score ||
      (a.target.id < b.target.id ? -1 : a.target.id > b.target.id ? 1 : 0));
    for (const { target } of choices) {
      if (!this.order.includes(target.id)) this.order.push(target.id);
    }
    if (this.current === undefined)
      return choices.reduce((a, b) => b.score < a.score ? b : a).target;
    const size = this.order.length;
    const start = this.order.indexOf(this.current);
    for (let n = 1; n <= size; n++) {
      const id = this.order[(start + (reverse ? -n : n) + size) % size];
      const found = choices.find(c => c.target.id === id);
      if (found) return found.target;
    }
    return choices[0]!.target;
  }

  update(origin: Readonly<Vector2>, yaw: number, pitch: number, targets: readonly LockTarget[],
    ms: number, action?: LockAction): LockAim | undefined {
    const acquire = action === 'toggle' && this.current === undefined;
    const cycle = (action === 'next' || action === 'previous') && this.current !== undefined;
    if (action === 'toggle' && !acquire) this.clear();
    const choices: Candidate[] | undefined = acquire || cycle ? [] : undefined;
    const view = viewBasis(yaw, pitch);
    const { cos, sin, level, rise } = view;
    let tracked: LockTarget | undefined;
    let count = 0;
    for (const target of targets) {
      if (target.id === this.current) tracked = target;
      if (!target.visible) {
        this.initialGroup.delete(target.id);
        continue;
      }
      // Three YXZ camera, with map +Y on the world's +Z axis. Do not let
      // recoil, walking bob or weapon follow-through change the selection.
      const x = target.position.x - origin.x, z = target.position.y - origin.y;
      const y = target.height - keeperEyeHeight;
      const ahead = x * cos + z * sin;
      const right = z * cos - x * sin;
      const up = y * level - ahead * rise;
      const depth = ahead * level + y * rise;
      const edge = depth * halfHeight;
      if (depth <= .55 || Math.abs(right) > edge * groveAspect || Math.abs(up) > edge) {
        // Centering one flank must not remove the other from Tab. Only keep
        // members of the original visible group, still lit and in that cone
        // from the player's CURRENT position. Never acquire a new offscreen ID.
        const start = this.initialView;
        if (!start || !this.initialGroup.has(target.id)) continue;
        const forward = x * start.cos + z * start.sin;
        const span = (forward * start.level + y * start.rise) * halfHeight;
        if (ahead <= 0 || depth <= .55 || span <= .55 * halfHeight ||
            Math.abs(z * start.cos - x * start.sin) > span * groveAspect ||
            Math.abs(y * start.level - forward * start.rise) > span) {
          this.initialGroup.delete(target.id);
          continue;
        }
      }
      count++;
      if (choices) {
        // Prefer the reticle. At similar offsets give a nearby threat the
        // advantage without making melee reach a prerequisite for locking.
        const distance = Math.hypot(x, z);
        const score = Math.hypot(right, up) / depth + .3 * distance / (distance + 60);
        choices.push({ target, right: right / depth, score });
      }
    }
    if (choices?.length) {
      if (acquire) {
        this.initialView = view;
        for (const { target } of choices) this.initialGroup.add(target.id);
      }
      tracked = this.select(choices, action === 'previous');
      this.current = tracked.id;
      this.lostMs = 0;
    }
    // A quick sidestep can carry the held enemy outside the frame. Keep
    // following it while the world confirms sight. During occlusion retain
    // only its identity, never the bearing of a hidden enemy.
    if (this.current !== undefined && !tracked?.visible) {
      this.lostMs += Math.max(0, ms);
      if (!tracked || this.lostMs >= graceMs) this.clear();
    }
    this.eligible = count;
    if (!tracked?.visible) return;
    this.lostMs = 0;
    const x = tracked.position.x - origin.x, z = tracked.position.y - origin.y;
    const distance = Math.hypot(x, z);
    const aim = distance > .001 ? Math.atan2(z, x) : yaw;
    const tilt = clamp(Math.atan2(tracked.height - keeperEyeHeight, distance), -1.35, 1.22);
    const dt = clamp(ms, 0, 80);
    return {
      id: tracked.id, count, aim,
      yaw: shortestArc(yaw + follow(shortestArc(aim - yaw), dt, .009)),
      pitch: pitch + follow(tilt - pitch, dt, .006),
    };
  }
}
