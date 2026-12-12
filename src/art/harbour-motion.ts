/** Screen-space illumination and weather for keeper-at-dusk.webp, at 960 × 640.
 * The painting stays stationary. Phaser supplies the only frame clock. */
const W = 960,
  H = 640;
const tau = Math.PI * 2;
function random(seed: number): number {
  const n = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function falloff(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const g = sprite.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, alpha] of [
    [0, 'ff'],
    [0.2, '9f'],
    [0.55, '44'],
    [1, '00'],
  ] as const)
    gradient.addColorStop(p, color + alpha);
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  return sprite;
}

export class HarbourMotion {
  readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly flame = falloff('#ff8c27');
  private readonly spray = falloff('#add4c9');
  private readonly dust = Array.from({ length: 165 }, (_, i) => ({
    x: random(i),
    y: random(i + 183),
    near: random(i + 431),
    phase: random(i + 716),
  }));
  private time = 0;
  private interval = 0;
  private frozen = false;
  private still = false;

  constructor() {
    const c = this.canvas;
    c.className = 'joint-title-motion';
    c.width = W;
    c.height = H;
    c.setAttribute('aria-hidden', 'true');
    c.dataset.motionTime = '0';
    this.ctx = c.getContext('2d')!;
    this.reduced.addEventListener('change', this.preference);
    window.addEventListener('blur', this.freeze);
    window.addEventListener('focus', this.resume);
    this.preference();
  }

  private readonly freeze = () => {
    this.frozen = true;
  };
  private readonly resume = () => {
    this.frozen = false;
  };
  private readonly preference = () => {
    this.still = this.reduced.matches;
    if (this.still) this.ctx.clearRect(0, 0, W, H);
    else this.paint();
  };

  update(delta: number): void {
    // Some hosts expose the new preference before they deliver the change event.
    if (this.still !== this.reduced.matches) this.preference();
    if (this.frozen || document.hidden || this.still) return;
    this.interval += Math.min(100, delta);
    if (this.interval < 1000 / 30) return;
    this.time += this.interval * 0.001;
    this.interval = 0;
    this.paint();
  }

  destroy(): void {
    this.reduced.removeEventListener('change', this.preference);
    window.removeEventListener('blur', this.freeze);
    window.removeEventListener('focus', this.resume);
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 0;
  }

  private paint(): void {
    const g = this.ctx,
      t = this.time;
    this.canvas.dataset.motionTime = t.toFixed(3);
    g.clearRect(0, 0, W, H);
    const fire = 0.63 + 0.11 * Math.sin(t * 5.23) + 0.13 * Math.sin(t * 8.55) + 0.065 * Math.sin(t * 15.3);
    g.globalCompositeOperation = 'lighter';
    // Fire in the glass, its spill on the keeper and its wet reflection.
    g.globalAlpha = 0.38 * fire;
    g.drawImage(this.flame, 583, 347, 174, 168);
    g.globalAlpha = 0.7 * fire;
    g.drawImage(this.flame, 655, 406 + 2 * Math.sin(9 * t), 30, 47);
    g.globalAlpha = 0.23 * fire;
    g.drawImage(this.flame, 524, 509, 211, 160);
    // The sky breathes much more slowly than the flame. Keep the disc black.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.arc(613, 146, 37, 0, tau);
    g.clip('evenodd');
    g.globalAlpha = 0.12 + 0.08 * Math.sin(0.84 * t);
    g.drawImage(this.flame, 510, 43, 206, 206);
    g.restore();
    for (let i = 0; i < 16; i++) {
      const p = (random(i) + t * 0.019) % 1;
      g.globalAlpha = (0.024 + 0.014 * Math.cos(t * 0.6 + i)) * Math.sin(Math.PI * p);
      g.drawImage(this.spray, 272 + p * 365, 357 + random(203 + i) * 34, 147, 27);
    }
    for (const [i, d] of this.dust.entries()) {
      if (i < 55) {
        // Broken glints, in perspective from the horizon to the near rail.
        const h = d.y ** 2;
        const x = 600 - 9 * h + (d.x - 0.5) * (66 + 104 * h);
        const y = 397 + 41 * h + 1.35 * Math.sin(t * 1.85 + i);
        const a = Math.sin(d.phase * tau + t * (1.55 + d.near));
        g.globalAlpha = 0.48 * Math.max(0, a) ** 4;
        g.fillStyle = '#ffe5ba';
        g.fillRect(x, y, 1 + d.near * (3 + 6 * h), 0.54 + h * 0.5);
      } else if (i < 80) {
        // A few cinders lift near the lamp and cool on the wind.
        const life = (d.phase + t * (0.12 + 0.15 * d.near)) % 1;
        const x = 670 + (d.x - 0.5) * 63 - life * 119 + Math.sin(life * 11 + i) * 10;
        const y = 445 - life * (75 + 141 * d.y);
        g.globalAlpha = 0.86 * Math.sin(Math.PI * life);
        const r = 1.7 + d.near * 3;
        g.drawImage(this.flame, x - r, y - r, 2 * r, 2 * r);
        g.fillStyle = '#ffd595';
        g.fillRect(x, y, 1, 1.5);
      } else {
        // Slanted rain with faster, longer streaks close to the camera.
        const v = 60 + 231 * d.near ** 2;
        const y = ((d.y * 674 + t * v) % 674) - 22;
        const x = 343 + ((d.x * 674 + 674 - y * 0.22) % 674);
        g.lineWidth = 0.38 + d.near * 0.53;
        g.strokeStyle = '#b7d8d6';
        g.globalAlpha = (0.085 + d.phase * 0.21) * Math.min(1, (x - 343) / 80);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 0.006 * v, y + 0.026 * v);
        g.stroke();
      }
    }
    for (let i = 0; i < 22; i++) {
      const life = (random(i + 42) + 0.84 * t) % 1;
      const x = 388 + random(i + 215) * 548;
      if (x > 664 && x < 840) continue;
      const y = 542 + random(i + 260) * 102;
      g.strokeStyle = x > 546 && x < 668 ? '#ffb556' : '#9ac5bf';
      g.globalAlpha = 0.44 * (1 - life) ** 2;
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(x, y, life * 17, life * 2.2, 0, 0, tau);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
}
