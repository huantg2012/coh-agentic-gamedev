import { Vector3, type Camera } from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { BattleHud, type BattleTarget } from '@/ui/dom/battle-hud';
import { discernible, type FieldFocus } from './field-focus';

/** Project only visible bodies with the final field camera, including recoil.
 * A finishing blow keeps its contact point even after the actor despawns. */
export class BattleReadout {
  readonly hud = new BattleHud();
  private point = new Vector3();

  constructor(private readonly focus: FieldFocus) {}

  private screen(camera: Camera, pos: Readonly<{ x: number; y: number }>, height: number) {
    const { x, y, z } = this.point.set(pos.x, height, pos.y).project(camera);
    if (Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1)
      return { x: 480 * (1 + x), y: 320 * (1 - y) };
  }

  update(frame: RiftPresentationView, camera: Camera, time: number, reduceMotion: boolean, hidden: boolean,
    visible: (pos: Readonly<{ x: number; y: number }>) => number) {
    const { lock, subjects, feedback, notice } = this.focus;
    let locked: BattleTarget | undefined;
    const subject = lock.id && subjects.get(lock.id);
    if (subject && !hidden) {
      const actor = frame.enemies.find(e => e.id === subject.id);
      if (actor && actor.hp > 0 && subject.visible && discernible(actor.visibility)) {
        const base = this.focus.floorAt?.(actor.position, actor.id) ?? 0;
        const screen = this.screen(camera, actor.position, base + subject.height);
        if (screen) locked = { ...screen, id: subject.id, name: subject.name, maxHp: subject.maxHp, hp: actor.hp };
      }
    }
    // During the brief occlusion grace C still releases the current lock.
    // Never show a fresh acquisition prompt or coordinates for that actor.
    const count = lock.id && !locked ? 0 : lock.count;
    this.hud.update({ time, locked, count, notice, reduceMotion, hidden });
    if (!hidden) for (const event of feedback) {
      if (event.kind !== 'hit') this.hud.show(event);
      else if (discernible(visible(event.position))) {
        const height = event.core ? 6 : subjects.get(event.enemyId)?.height ?? 24;
        const base = event.floor ?? this.focus.floorAt?.(event.position, event.core ? undefined : event.enemyId) ?? 0;
        const point = this.screen(camera, event.position, base + height);
        if (point) this.hud.show({ ...event, ...point });
      }
    }
    feedback.length = 0;
  }
}
