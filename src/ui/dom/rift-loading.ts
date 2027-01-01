import { weatherName, type RiftWeather } from '@/generation/world-study/rift-weather';
import type { RiftGenerationPhase } from '@/generation/rift-generation-protocol';

// These are completed preparation milestones, not a prediction of seconds.
// Retrying a rejected island keeps the last milestone until a later one is reached.
export const crossingSteps: Record<RiftGenerationPhase, [number, string]> = {
  terrain: [0, '穿过裂隙边缘'],
  master: [8, '寻找可以落脚的地方'],
  deployment: [16, '辨认守卫的足迹'],
  routes: [21, '探明撤离的方向'],
  surface: [25, '辨认桥梁与屋舍'],
  identity: [28, '记下沿途地标'],
};

export function crossingForecast(weather?: RiftWeather, world = '') {
  if (!weather?.cycle) return '';
  const { sky, intensity, cycle } = weather;
  const name = weatherName(world, weather) ?? { rain: '雨声', snow: '风雪', ash: '卷灰的风声', clear: '天气平静' }[sky];
  if (sky === 'clear' || intensity + cycle.swing <= 0) return name + '，脚步声照常传开。';
  if (!cycle.mask) return name + '掩不住你的脚步。';
  return name + '能掩住部分脚步声，屋内和桥下除外。';
}

// The same cover stays mounted while Phaser replaces the chamber with the rift.
const lantern = `<svg viewBox="-60 -60 120 120" fill="none" stroke="currentColor" aria-hidden="true">
  <circle r="45" opacity=".32"/><circle r="49" stroke-dasharray="1 5.414" stroke-width="4" opacity=".55"/>
  <g class="crossing-dial"><path d="M-39 39A55 55 0 0 1 39-39M50-23A55 55 0 0 1 23 50"/>
  <path d="M-42 36l6 6-6 1zM36-42l6 6 1-6z" fill="currentColor"/></g>
  <path d="M-60 0h28m64 0h28M0-60v29M0 32v28M-4 46l4-8 4 8-4 7z"/>
  <circle cy="-26" r="5"/><path d="M-15-12l11-9h8l11 9zM-16-9h32l-4 25h-24zM-13 19h26l-4 4H-9zM-8-9l2 25M8-9L6 16"/>
  <path d="M-22 18Q-14 0-20-10L-13-16M22 18Q14 0 20-10L13-16M-8 26h16" opacity=".65"/>
  <path class="crossing-flame" d="M0 13C-9 11 1 1-1-6C7 4 5 12 0 13Z" stroke="none"/>
</svg>`;

export class RiftLoading {
  private readonly root = document.createElement('div');
  private value = 0;
  private readonly block = (event: Event) => {
    if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  constructor(grade: string) {
    this.root.className = 'rift-loading';
    this.root.innerHTML = `<div class="crossing-landscape"></div>
      <div class="crossing-caption"><div>裂隙<i></i><span></span></div><h1>踏入裂隙</h1><p class="crossing-forecast"></p></div>
      <div class="crossing-meter">${lantern}
        <div class="crossing-track" role="progressbar" aria-label="进入裂隙" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <div class="crossing-readout"><span role="status"></span><b aria-hidden="true"></b></div>
      </div>`;
    this.root.querySelector('span')!.textContent = grade;
    this.progress(3, '点亮提灯');
    for (const event of ['pointerdown', 'click', 'contextmenu', 'wheel'])
      this.root.addEventListener(event, this.block);
    this.mount();
  }

  mount(): void {
    if (this.root.isConnected) return;
    window.addEventListener('keydown', this.block, true);
    document.body.append(this.root);
  }

  destination(id: string, label: string, weather?: RiftWeather): void {
    this.root.dataset.world = id;
    this.root.querySelector('h1')!.textContent = label;
    this.root.querySelector('.crossing-forecast')!.textContent = crossingForecast(weather, id);
  }

  progress(value: number, message?: string): void {
    if (value < this.value) return;
    this.value = value;
    this.root.style.setProperty('--passage', String(value));
    this.root.querySelector('[role=progressbar]')!.setAttribute('aria-valuenow', String(value));
    if (message) this.root.querySelector('[role=status]')!.textContent = message;
  }

  complete(): void {
    this.progress(100, '已抵达裂隙');
    window.removeEventListener('keydown', this.block, true);
    this.root.classList.add('arrived');
    window.setTimeout(() => this.remove(), 500);
  }

  remove(): void {
    window.removeEventListener('keydown', this.block, true);
    this.root.remove();
  }
}
