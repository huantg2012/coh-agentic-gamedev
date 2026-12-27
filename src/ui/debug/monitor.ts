import type Phaser from 'phaser';
import type { RiftScene } from '@/scenes/rift-scene';
import type { PurificationScene } from '@/scenes/purification-scene';
import { inventoryStore as store } from '@/systems/inventory-store';
import { gearName } from '@/systems/arsenal/catalog';
import { getDomUiRoot } from '../dom/panel-styles';
import { metrics, type Metric } from './commands';

export function currentScene(game: Phaser.Game) {
  return game.scene.getScenes(false, true).find((s) => s.sys.isActive() || s.sys.isPaused());
}
export const inRift = (s: Phaser.Scene): s is RiftScene => s.scene.key === 'RiftScene';
export const atBase = (s: Phaser.Scene): s is PurificationScene => s.scene.key === 'PurificationScene';
export const sceneName = (s: Phaser.Scene) => (inRift(s) ? '裂隙' : atBase(s) ? '净化室' : '主菜单');

const key = 'coh-debug-monitor-v1';
const anchors = ['左上', '右上', '左下', '右下'];
export class Monitor {
  private readonly shown = new Set<Metric>();
  private readonly root = document.createElement('output');
  private corner = 0;
  private last = 0;
  private frames = 0;
  private frameMs = 0;
  constructor(private readonly game: Phaser.Game) {
    this.root.id = 'debug-monitor';
    this.root.setAttribute('aria-live', 'off');
    this.root.hidden = true;
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      for (const m of metrics) if (saved?.shown?.includes(m.id)) this.shown.add(m.id);
      if (Number.isInteger(saved?.corner) && anchors[saved.corner]) this.corner = saved.corner;
    } catch {
      /* A blocked preference store does not block this session. */
    }
    getDomUiRoot().append(this.root);
    this.update();
    game.events.on('postrender', this.tick);
  }
  get anchor() {
    return anchors[this.corner]!;
  }
  move() {
    this.corner = (this.corner + 1) % anchors.length;
    this.save();
  }
  enabled(id: Metric) {
    return this.shown.has(id);
  }
  toggle(id: Metric | 'hud', value?: boolean) {
    const on = value ?? !(id === 'hud' ? this.shown.size : this.shown.has(id));
    for (const m of metrics)
      if (id === 'hud' || id === m.id) {
        if (on) this.shown.add(m.id);
        else this.shown.delete(m.id);
      }
    this.save();
    return on;
  }
  private save() {
    this.update();
    try {
      localStorage.setItem(key, JSON.stringify({ shown: [...this.shown], corner: this.corner }));
    } catch {
      /* Private browsing. */
    }
  }
  private tick = () => {
    if (!this.shown.size) return;
    const now = performance.now();
    this.frames++;
    if (now - this.last < 400) return;
    this.frameMs = (now - this.last) / this.frames;
    this.last = now;
    this.frames = 0;
    this.paint();
  };
  private update() {
    this.last = performance.now();
    this.frames = 0;
    this.root.hidden = !this.shown.size;
    this.root.dataset.corner = String(this.corner);
    if (this.shown.size) this.paint();
  }
  private paint() {
    const lines: string[] = [];
    const s = currentScene(this.game);
    if (this.enabled('fps')) {
      const fps = this.frameMs ? 1000 / this.frameMs : this.game.loop.actualFps;
      lines.push(Math.round(fps) + ' FPS   ' + (this.frameMs || 1000 / Math.max(fps, 1)).toFixed(1) + ' ms');
    }
    if (s) {
      const field = inRift(s) ? s.debugReadout() : undefined;
      const player = atBase(s) ? s.debugReadout() : field;
      if (this.enabled('scene')) {
        const { width, height } = this.game.canvas.getBoundingClientRect();
        lines.push(
          sceneName(s) + '  ' + Math.round(width) + '×' + Math.round(height) + (field ? '  种子 ' + field.seed : ''),
        );
      }
      if (this.enabled('pos') && player) {
        const { x, y } = player.position;
        lines.push(
          'X ' + x.toFixed(1) + '  Y ' + y.toFixed(1) + '  ' + Math.round((player.facing * 180) / Math.PI) + '°',
        );
      }
      if (this.enabled('combat') && field) {
        lines.push('生命 ' + field.hp.toFixed(1) + '   污染 ' + field.pollution.toFixed(1));
        const phase = { idle: '待机', windup: '蓄势', active: '接触', recovery: '收招' }[field.phase];
        lines.push(
          phase +
            (field.beat === undefined ? '' : ' · 第' + (field.beat + 1) + '击') +
            (field.hits === undefined ? '' : '   命中 ' + field.hits + ' / 出手 ' + field.swings),
        );
      }
      if (this.enabled('gear') && player) {
        const id = store.getEquipment().weaponId;
        const item = id && store.getItem(id);
        lines.push(
          item && item.kind === 'weapon' ? gearName(item.weapon) + '  耐久 ' + item.weapon.usesRemaining : '空手',
        );
        lines.push('负重 ' + (store.getCarryWeight() / 10).toFixed(1) + ' / ' + (store.getCapacity() / 10).toFixed(1));
      }
    }
    const text = lines.join('\n');
    if (text !== this.root.textContent) this.root.textContent = text;
  }
  destroy() {
    this.game.events.off('postrender', this.tick);
    this.root.remove();
  }
}
