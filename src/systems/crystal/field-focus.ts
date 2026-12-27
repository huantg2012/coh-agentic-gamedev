import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { CombatFeedback } from '../combat-system';
import { TargetLock, type LockAction, type LockTarget } from './target-lock';

type Subject = LockTarget & { name: string; maxHp: number };
export type FieldFeedback = CombatFeedback | { kind: 'incoming'; damage: number };

// Light transmission tails off continuously. Below this, fewer than 7% of
// the actor's pixels survive the reveal shader. Do not identify a silhouette
// from a stray pixel at the edge of the lamp.
export const discernible = (transmission: number) => transmission >= .02;

/** Short-lived player attention. Actors supply their actual model height, the
 * scene supplies health and sight. No camera target survives a load or pause. */
export class FieldFocus {
  readonly lock = new TargetLock();
  readonly subjects = new Map<string, Subject>();
  readonly feedback: FieldFeedback[] = [];
  private readonly candidates: Subject[] = [];
  private readonly actions: LockAction[] = [];
  private message = '';
  private remaining = 0;

  constructor(private readonly frame: RiftPresentationView,
    private readonly maxHealth: (id: string) => number | undefined) {}

  register(id: string, name: string, modelHeight: number, animal: boolean) {
    const maxHp = this.maxHealth(id);
    if (!maxHp) return;
    // Keep a close hound's shoulders above the lower edge of the screen.
    const height = animal ? Math.max(15, modelHeight * .58) : modelHeight * .61;
    this.subjects.set(id, { id, name, height, maxHp, position: { x: 0, y: 0 }, visible: false });
  }

  get notice() { return this.remaining > 0 ? this.message : undefined; }
  get switching() { return !!this.lock.id || this.actions.includes('toggle'); }

  request(action: LockAction) {
    if (this.actions.length < 6) this.actions.push(action);
  }

  private tell(message: string) {
    this.message = message;
    this.remaining = 960;
  }

  follow(yaw: number, pitch: number, ms: number) {
    this.remaining -= ms;
    // Use the last displayed frame for acquisition. In particular, a turn
    // and Tab between renders cannot select a yet unseen enemy.
    const list = this.candidates;
    list.length = 0;
    for (const e of this.frame.enemies) {
      const target = this.subjects.get(e.id);
      if (!target || e.hp <= 0) continue;
      target.position = e.position;
      target.visible = discernible(e.visibility);
      list.push(target);
    }
    const before = this.lock.id;
    const action = this.actions.shift();
    const aim = this.lock.update(this.frame.player.position, yaw, pitch, list, ms, action);
    if (action === 'toggle' && !before && !aim) this.tell('视野内没有目标');
    else if (before && !this.lock.id) this.tell(action === 'toggle' ? '已解除锁定' : '目标脱离视野');
    else if (action && aim?.id === before && before) this.tell('没有其他可见目标');
    else if (aim?.id !== before) this.remaining = 0;
    return aim;
  }

  release() {
    this.remaining = 0;
    this.lock.clear();
    this.actions.length = 0;
  }
}
