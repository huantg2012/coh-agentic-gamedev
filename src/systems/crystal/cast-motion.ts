import { STRIKE_MS, RELEASE_MS } from '../motion/attack-clock';
import type { RiftPresentationView, RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { arc, ease, lateral } from '../motion/phrasing';

type Enemy = RiftPresentationView['enemies'][number];
type Event = RiftPresentationView['events'][number];
export type Response = { age: number; side: number; fatal: boolean; lift?: number; force?: number; hold?: number; pressMs?: number };
export type Performance = { take: number; response?: Response };
export const neutral: Performance = { take: 0 };

// Negative time is the warning. Zero is the already-committed damage instant.
// A quarter of the 320 ms follow-through is the strike, the rest recovery.
export function beat({ phase, progress }: Enemy['attack']) {
  const contact = STRIKE_MS / RELEASE_MS;
  switch (phase) {
    case 'windup':
      return progress - 1;
    case 'strike':
      return progress * contact;
    case 'recover':
      return contact + progress * (1 - contact);
    default:
      return -1;
  }
}

export function responseAt(event: Event, elapsedMs: number, facing: number): Response {
  const side = lateral(event.impact ?? event.direction, facing);
  return {
    age: Math.max(0, elapsedMs - event.elapsedMs) * 0.001,
    lift: event.impact?.lift, force: event.impact?.force, hold: event.impact?.hold, pressMs: event.impact?.pressMs,
    side:
      Math.abs(side) < 0.16 && !event.impact?.family && (!event.impact || event.kind === 'enemy-death')
        ? event.sequence % 2
          ? -0.48
          : 0.48
        : side,
    fatal: event.kind === 'enemy-death',
  };
}

export function reaction(r?: Response) {
  const age = r?.age ?? Infinity;
  const fall = r?.fatal ? age : 0;
  // Local compression only. Match the two sides of the impact without
  // pausing the danger clock, other enemies, or the animation of a fall.
  const hold = (r?.hold ?? 0) * .001;
  const t = age - Math.min(hold, Math.max(0, age - .026));
  const force = r?.force ?? 1;
  // Fast compression, a separate travelling wave and a slower catch of
  // balance. No state, root position or attack token changes on a hit.
  // A thrust first compresses the torso, then drives the remaining
  // weight in until the point stops. The neck catches up a beat later.
  const press = (r?.pressMs ?? 0) * .001;
  const kick = force * (press
    ? .62 * arc(t, 0, .024, press + .01, press + .156) + .38 * arc(t, .024, press, press + .01, press + .156)
    : arc(t, 0, hold ? .026 : .059, .074, .249));
  const lag = Math.sqrt(force) * (press
    ? arc(t, .022, press + .024, press + .067, press + .258)
    : arc(t, .022, .105, .13, .335));
  const catchStep = press ? arc(t, press + .035, press + .156, press + .186, press + .375)
    : arc(t, .106, .236, .257, .456);
  const side = r?.side ?? 0;
  const lift = (r?.lift ?? 0) * (kick - 0.33 * catchStep);
  // The warm contact itself is bright. Keep the rest of the costume readable.
  const flash = r?.lift === undefined ? 1 - ease(t, 0.023, 0.115) : 0.41 * force * (1 - ease(age, 0.017, 0.091));
  return { kick, lag, catchStep, side, fall, lift, flash };
}

export function collapse(id: string) {
  switch (id) {
    case 'Bearer':
      return 0.94;
    case 'Choir':
      return 1.12;
    case 'Hound':
      return 0.76;
    case 'Loom':
      return 0.86;
    case 'Resin':
      return 0.63;
    case 'Moss':
      return 0.71;
    case 'Slick':
      return 0.49;
    case 'Brume':
      return 0.72;
    case 'Cinder':
      return 0.56;
    case 'Veil':
      return 0.88;
    default:
      return 0;
  }
}

/** The presentation bridge reuses enemy array slots after a kill. Only keep
 * a copy of the last physical pose, never a pointer into the next actor's slot. */
export class CastMember {
  private last?: RiftPresentationEnemy;
  private at = 0;
  private previous = -2;
  private turn: number;
  private event?: Event;
  readonly motion: Performance = { take: 0 };

  // Neighbours of one species need not all breathe or open with the same
  // gesture. This index is local to the cast and consumes no gameplay RNG.
  readonly offset: number;
  constructor(
    readonly species: string,
    index = 0,
  ) {
    this.turn = (index % 3) - 1;
    this.offset = (index * 0.817) % 4.1;
  }

  hide() {
    this.last = undefined;
  }

  register(event: Event) {
    if (this.event?.kind !== 'enemy-death') this.event = event;
  }

  live(enemy: Enemy, elapsedMs: number) {
    const p = beat(enemy.attack);
    if (enemy.attack.phase === 'idle') this.previous = -2;
    else {
      if (this.previous === -2 || p < this.previous - 0.001) {
        this.turn = (this.turn + 1) % 3;
        this.motion.take = this.turn;
      }
      this.previous = p;
    }
    if (this.event && elapsedMs - this.event.elapsedMs > 500) this.event = undefined;
    this.motion.response = this.event
      ? responseAt(this.event, elapsedMs, enemy.attack.facingAngle ?? enemy.facing)
      : undefined;
  }

  remember(enemy: Enemy, time: number) {
    this.at = time;
    const last = (this.last ??= {
      ...enemy,
      position: { ...enemy.position },
      velocity: { ...enemy.velocity },
      activity: { ...enemy.activity },
      restraint: undefined,
    });
    Object.assign(last.position, enemy.position);
    Object.assign(last.velocity, enemy.velocity);
    Object.assign(last.activity, enemy.activity);
    last.facing = enemy.facing;
    // FormAttackPose is immutable and replaced by the combat renderer.
    last.attack = enemy.attack;
    last.motionSuppressed = enemy.motionSuppressed;
    if (enemy.restraint)
      Object.assign((last.restraint ??= { pressure: false, snared: false }), enemy.restraint);
    else last.restraint = undefined;
  }

  fallen(elapsedMs: number) {
    const event = this.event;
    if (event?.kind !== 'enemy-death') return;
    const duration = collapse(this.species);
    if (elapsedMs >= event.elapsedMs + duration * 1000) {
      this.last = undefined;
      this.event = undefined;
      return;
    }
    if (!this.last) return; // No apparition for a kill completely outside the field of view.
    const facing = this.last.attack.facingAngle ?? this.last.facing;
    const response = responseAt(event, elapsedMs, facing);
    this.motion.response = response;
    Object.assign(this.last.position, event.position);
    return {
      enemy: this.last,
      time: this.at,
      position: event.position,
      opacity: 1 - ease(response.age, duration - 0.245, duration),
    };
  }
}
