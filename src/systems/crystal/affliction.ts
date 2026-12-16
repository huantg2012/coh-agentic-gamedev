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
    rate.className = 'exposure-rate';
    pulse.className = 'exposure-beat';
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
      this.root.style.setProperty('--source',color);
      this.root.dataset.kind = row.kind;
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
