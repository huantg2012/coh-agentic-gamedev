import { audioManager } from '@/managers/audio-manager';
import type { CrystalExposure } from './exposure';

// One display for the effect actually selected by the Host simulation.
export class Affliction {
  private root = document.createElement('div');
  private wash = document.createElement('div');
  private title = document.createElement('strong');
  private rate = document.createElement('div');
  private pulse = document.createElement('div');
  private last = '';
  private lastBeat = 0;

  constructor(glass: HTMLElement) {
    const { root, wash, title, rate, pulse } = this;
    root.dataset.crystalAffliction = '';
    root.setAttribute('role', 'status');
    root.style.cssText =
      'position:absolute;left:23px;top:123px;padding:6px 34px 8px 12px;min-width:204px;background:linear-gradient(90deg,#100f0bdd,rgba(5,11,11,.67) 72%,transparent);font:12px/1.65 serif;text-shadow:0 1px 3px black;border-left:2px solid currentColor';
    title.style.cssText = 'font:bold 14px/1.6 serif;letter-spacing:1px';
    rate.style.cssText = 'color:#f5e8ce';
    pulse.style.cssText =
      'height:1px;width:193px;transform-origin:left;background:currentColor;margin-top:3px;box-shadow:0 0 5px currentColor';
    wash.style.cssText = 'position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen';
    root.append(title, rate, pulse);
    root.hidden = wash.hidden = true;
    glass.append(wash, root);
  }

  update(contact?: CrystalExposure, restoring = false) {
    const row = contact?.active;
    this.root.hidden = this.wash.hidden = !row;
    if (!row || !contact) {
      this.last = '';
      this.lastBeat = 0;
      return;
    }
    const paint = row.kind === 'paint';
    const color = '#' + row.crystal;
    const beat = contact.remaining / 1000;
    if (row.id !== this.last) {
      this.last = row.id;
      this.root.style.color = color;
      this.title.textContent = (paint ? '占漆' : '占空') + ' · ' + row.name + '　' + row.affliction;
      this.rate.textContent = '移速 −' + row.slow + '%　每秒伤害 ' + row.damage + '　污染 +' + row.pollution + '/秒';
      this.wash.style.background = paint
        ? 'radial-gradient(ellipse at bottom, ' +
          color +
          '73, transparent 43%),linear-gradient(0deg,' +
          color +
          'aa,transparent 24%)'
        : 'radial-gradient(ellipse at center, transparent 31%, ' + color + 'a8)';
      if (!restoring)
        audioManager.playSFX(paint ? 'sfx-suspended-sea-drain' : 'sfx-suspended-sea-fall', { volume: 0.83 });
    } else if (beat > this.lastBeat && !restoring) {
      audioManager.playSFX(paint ? 'sfx-suspended-sea-shell-hit' : 'sfx-shared-chaos-tick', { volume: 0.58 });
    }
    this.lastBeat = beat;
    this.wash.style.opacity = String(0.32 + Math.pow(beat, 3) * 0.51);
    this.pulse.style.transform = 'scaleX(' + beat + ')';
  }
}
