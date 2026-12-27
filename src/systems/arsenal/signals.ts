import { metresText } from '@/config/rift-distance';
import { debts, type Cost } from './catalog';
import { meets, type GearTotal } from './projection';
import type { Vector2 } from '@/types/game-types';

/** Presentation-only. No enemies, map, RNG, action receipts or inventory refs.
 * A resume binds a new instance without replaying sounds or conditions. */
type Pitch = 'suspicious' | 'alert';
export type ChannelCue = 'strike' | 'hurt' | 'ground' | 'ward' | 'tool' | 'fire';
export interface Cue {
  code: ChannelCue;
  text: string;
  until: number;
}
export interface SoundCue extends Vector2 {
  until: number;
  label: string;
  level: Pitch;
  radius: number;
}
export interface Notices {
  cost?: string;
  gate?: string;
  cue?: Cue;
  strike?: Cue;
  sound?: SoundCue;
}
export class EquipmentSignals {
  private last?: Map<string, boolean>;
  private gate?: { text: string; until: number };
  private sound?: SoundCue;
  private active?: Cue;
  private strike?: Cue;
  private burden?: string;
  private until = 0;

  update(z: GearTotal, now: number, restoring = false) {
    const next = new Map<string, boolean>();
    for (const p of z.properties) if (p.when !== 'always') next.set(p.source, meets(p.when, z.condition));
    const { sink } = z.effects,
      c = z.condition;
    if (sink?.id === 'porter') next.set(sink.name, c.fire >= sink.a && c.weight * 2 > c.capacity);
    if (this.last && !restoring) {
      const changes: string[] = [];
      for (const [name, on] of next)
        if (this.last.has(name) && on !== this.last.get(name)) {
          changes.push(name + (on ? ' 已生效' : ' 暂时失效'));
        }
      if (changes.length) this.gate = { text: changes.join('　'), until: now + 2350 };
    }
    this.last = next;
    const { drag, veil, leak } = z.penalties;
    const burden = [drag && '拖步使移动速度降低 ' + drag + '%', veil && '蒙眼使视距缩短 ' + veil + '%', leak && '漏息使污染积累加快 ' + leak + '%']
      .filter(Boolean)
      .join('　');
    if (this.burden !== burden) {
      this.until = restoring ? 0 : now + 3600;
      this.burden = burden;
    }
  }
  noise(now: number, pos: Readonly<Vector2>, radius: number, level: Pitch, name: string, penalty?: Cost) {
    this.sound = {
      until: now + 1150,
      x: pos.x,
      y: pos.y,
      radius,
      level,
      label: name + (penalty ? ' · ' + debts[penalty]!.name : '') +
        (level === 'alert' ? '　巨响' : '　声音') + '最远传出 ' + metresText(radius),
    };
  }
  action(now: number, code: ChannelCue, text: string) {
    // A simultaneous enemy hit should not erase the price of this swing.
    const entry = { code, text, until: now + 1650 };
    if (code === 'strike') this.strike = entry;
    else this.active = entry;
  }
  read(now: number): Notices {
    return {
      gate: this.gate && this.gate.until > now ? this.gate.text : undefined,
      cost: this.until > now ? this.burden : undefined,
      sound: this.sound && this.sound.until > now ? this.sound : undefined,
      strike: this.strike && this.strike.until > now ? this.strike : undefined,
      cue: this.active && this.active.until > now ? this.active : undefined,
    };
  }
}
