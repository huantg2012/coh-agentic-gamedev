import { resistOutward, type CrystalSpace } from '@/generation/world-study/crystal-space';
import type { Vector2 } from '@/types/game-types';
import type { FieldFocus } from './field-focus';

export const crystalPitch = { min: -1.35, max: 1.22 } as const;
export const clampCrystalPitch = (pitch: number) => Math.max(crystalPitch.min, Math.min(crystalPitch.max, pitch));

/** The scene owns action gating. DOM events only enqueue intent between physics ticks. */
export class CrystalControls {
  focus?: FieldFocus;
  pitch = -0.13;
  private dx = 0;
  private dy = 0;
  private presses = 0;
  private down = false;
  private dragging = false;
  private keys = new Set<string>();
  private readonly events = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly enabled: () => boolean,
    private readonly space: CrystalSpace,
    private readonly position: () => Vector2,
  ) {
    const options = { signal: this.events.signal };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!enabled()) return;
        if (e.button === 1 && this.focus) {
          e.preventDefault();
          this.focus.request('toggle');
          return;
        }
        if (e.button === 2) this.dragging = true;
        if (e.button !== 0) return;
        if (this.locked) {
          if (!this.down) this.presses = Math.min(3, this.presses + 1);
          this.down = true;
        }
        else
          canvas.requestPointerLock?.()?.catch(() => {
            /* Drag and arrows remain available. */
          });
      },
      options,
    );
    document.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 0) this.down = false;
        if (e.button === 2) this.dragging = false;
      },
      options,
    );
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!enabled() || !(this.locked || this.dragging)) return;
        this.dx += e.movementX * 0.0026;
        this.dy -= e.movementY * 0.0026;
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (!enabled() || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
        // Consume the switch before Phaser dispatches the normal Tab shortcut.
        if (e.code === 'Tab' && this.focus && (e.repeat || this.focus.switching)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat) this.focus.request(e.shiftKey ? 'previous' : 'next');
          return;
        }
        if (e.repeat) return;
        if (e.code === 'KeyC') this.focus?.request('toggle');
        if (e.code.startsWith('Arrow')) this.keys.add(e.code);
      },
      { ...options, capture: true },
    );
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), options);
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) {
        this.presses = 0;
        this.down = false;
      }
    }, options);
    window.addEventListener('blur', () => this.release(), options);
  }
  get locked() {
    return document.pointerLockElement === this.canvas;
  }
  get accepting() { return this.enabled(); }

  move = (intent: Vector2, angle: number, ms: number) => {
    if (!this.enabled()) {
      intent.x = intent.y = 0;
      return angle;
    }
    const dt = Math.min(ms, 80) / 1000;
    const key = (k: string) => Number(this.keys.has('Arrow' + k));
    const focus = this.focus?.follow(angle, this.pitch, ms);
    if (focus) {
      angle = focus.yaw;
      this.pitch = focus.pitch;
    } else {
      angle += this.dx + (key('Right') - key('Left')) * dt * 2.3;
      this.pitch = clampCrystalPitch(this.pitch + this.dy + (key('Up') - key('Down')) * dt * 1.6);
    }
    this.dx = this.dy = 0;
    const { x: right, y: back } = intent;
    intent.x = -Math.cos(angle) * back - Math.sin(angle) * right;
    intent.y = -Math.sin(angle) * back + Math.cos(angle) * right;
    resistOutward(this.space, this.position(), intent);
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  };
  get attackHeld() { return this.down && this.locked && this.enabled(); }
  takeAttacks() {
    const n = this.presses;
    this.presses = 0;
    return this.enabled() ? n : 0;
  }
  release() {
    this.focus?.release();
    this.keys.clear();
    this.presses = 0;
    this.down = this.dragging = false;
    this.dx = this.dy = 0;
    if (this.locked) document.exitPointerLock();
  }
  destroy() {
    this.events.abort();
    this.release();
  }
}
