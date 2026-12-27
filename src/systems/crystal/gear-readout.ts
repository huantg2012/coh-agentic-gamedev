import { Vector3, type Camera } from 'three';
import { CREATURE_BOUNDS } from '@/generated/rift-creature-bounds';
import type { RiftPresentationView as Frame } from '@/dev/spatial-study/stage/bridge';
import type { Hands } from './equipment';
const make = (cls: string) => {
  const div = document.createElement('div');
  div.className = cls;
  return div;
};
const set = (node: HTMLElement, s: string) => {
  if (node.textContent !== s) node.textContent = s;
};
const show = (node: HTMLElement, on: boolean) => {
  if (node.hidden === on) node.hidden = !on;
};
const move = (node: HTMLElement, x: number, y: number) =>
  (node.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`);
const point = new Vector3();
const sec = (ms: number) => (Math.ceil(ms / 100) / 10).toFixed(1) + ' 秒';

/** This readout only sees the borrowed presentation frame. Target cues must
 * pass the world's visibility test, the forward camera and the clip rectangle. */
export class EquipmentReadout {
  readonly root = make('field-gear');
  private aim = make('gear-aim');
  private notice = make('gear-signals');
  private change = make('gear-change');
  private strike = make('gear-strike');
  private stamp = make('gear-response');
  private sound = make('gear-noise');
  private progress = make('gear-channel');
  private fill = document.createElement('i');
  private detail = document.createElement('span');
  private fire = make('gear-embers');
  private search = make('gear-search');
  private trace = document.createElement('canvas');
  private ctx = this.trace.getContext('2d')!;
  private flags: HTMLDivElement[] = [];
  constructor() {
    this.trace.width = 1920;
    this.trace.height = 1280;
    this.ctx.scale(2, 2);
    this.progress.append(this.fill, this.detail);
    this.notice.append(this.strike, this.stamp, this.sound, this.change);
    this.root.append(this.trace, this.aim, this.search, this.progress, this.fire, this.notice);
    this.root.hidden = true;
  }
  update(frame: Frame, camera: Camera, hands: Hands, visible: (p: { x: number; y: number }) => number, lockedId?: string) {
    const info = frame.equipment;
    show(this.root, !!info && !frame.ended);
    if (!info || frame.ended) return;
    camera.updateMatrixWorld();
    const { aim, use, fire, search, traceMs, notices, coverage } = info;
    const { gate, cost, sound, cue, strike } = notices ?? {};
    show(this.strike, !!strike);
    if (strike) set(this.strike, '✧　' + strike.text);
    show(this.change, !!(gate || cost));
    if (gate || cost) set(this.change, gate ?? cost!);
    show(this.stamp, !!cue);
    if (cue) {
      const mark = { strike: '✧', hurt: '▼', ground: '△', ward: '◇', tool: '✚', fire: '◆' }[cue.code];
      set(this.stamp, mark + '　' + cue.text);
      if (this.stamp.dataset.code !== cue.code) this.stamp.dataset.code = cue.code;
    }
    show(this.sound, !!sound);
    if (sound) {
      const { facing, position } = frame.player;
      const dx = sound.x - position.x,
        dy = sound.y - position.y;
      const angle = Math.atan2(dy, dx) - facing;
      const direction =
        Math.hypot(dx, dy) < 6 ? '◎' : '↑↗→↘↓↙←↖'[((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8];
      set(
        this.sound,
        direction + '　' + sound.label + '　' + (sound.level === 'alert' ? '警声' : '疑声') + ' ' + sound.radius,
      );
      this.sound.classList.toggle('loud', sound.level === 'alert');
    }
    if (search) set(this.search, search);
    const active = use?.outcome === 'holding';
    show(this.progress, active);
    if (active) {
      this.fill.style.transform = 'scaleX(' + use.progress + ')';
      set(this.detail, use.detail + '　' + sec(use.duration - use.elapsed));
    }
    show(this.fire, fire !== undefined);
    if (fire !== undefined) {
      const count = info.reserved ? ' ◈' + (fire > 1 ? ' ◆' : ' ◇') : ' ' + '◆'.repeat(fire) + '◇'.repeat(2 - fire);
      set(this.fire, (info.reserved ? '预留' : '余火') + count);
      point.copy(hands.leftArm.anchor.position).project(hands.eye);
      move(
        this.fire,
        Math.max(100, Math.min(365, 480 * (1 + point.x) + 63)),
        Math.min(452, Math.max(137, 320 * (1 - point.y) - 25)),
      );
    }
    let count = 0,
      aimed = 0;
    const places: { x: number; y: number }[] = [];
    const listeners: Frame['enemies'][number]['position'][] = [];
    const noises: { x: number; y: number; radius: number }[] = [];
    let displaced = false;
    for (const enemy of frame.enemies) {
      if (!enemy.hp || enemy.visibility <= 0) continue;
      const hit = aim?.targets.find((h) => h.id === enemy.id);
      if (!enemy.wound && !enemy.gearSlow && !aim) continue;
      const pos = enemy.position,
        height = CREATURE_BOUNDS['crystal-fibre/' + enemy.substrate + '/' + enemy.coverage]?.[0][4] ?? 27;
      point.set(pos.x, Math.min(18, height * 0.7), pos.y).project(camera);
      if (point.z <= -1 || point.z >= 1 || Math.abs(point.x) > 0.994 || Math.abs(point.y) > 0.99) continue;
      if (enemy.id === aim?.intercept?.enemy) displaced = true;
      if (hit?.alertRadius) noises.push({ x: pos.x, y: pos.y, radius: hit.alertRadius });
      if (aim && !hit && enemy.state !== 'chase' && enemy.state !== 'alert') listeners.push(pos);
      if (!enemy.wound && !enemy.gearSlow && !hit) continue;
      const x = Math.max(115, Math.min(845, (1 + point.x) * 480));
      point.set(pos.x, height + 2, pos.y).project(camera);
      // Leave room for the face and telegraph as a biped bends forward.
      const ceiling = frame.player.melee && Math.abs(x - 480) < 146 ? 211 : 432;
      let y = Math.min(ceiling, Math.max(104, (1 - point.y) * 320 - (frame.player.melee ? 18 : 0)));
      for (const prev of places) if (Math.abs(prev.x - x) < 216 && Math.abs(prev.y - y) < 35) y = prev.y + 38;
      places.push({ x, y });
      if (!this.flags[count]) {
        const el = make('gear-enemy');
        this.flags[count] = el;
        this.root.append(el);
      }
      const el = this.flags[count++]!;
      const health = hit && enemy.id !== lockedId ? '　生命 ' + Math.ceil(hit.hp) : '';
      const damage = hit ? (hit.lethal ? '一击可杀' : '预计伤害 ' + hit.low + '–' + hit.high + health) : '';
      if (hit) aimed++;
      const line = [enemy.wound ? '◈ 裂伤' : '', enemy.gearSlow ? '缓 ' + enemy.gearSlow + '%' : '', damage].filter(
        Boolean,
      );
      show(el, true);
      move(el, x, y);
      el.classList.toggle('wounded', !!enemy.wound);
      set(el, line.join('　'));
    }
    for (let i = count; i < this.flags.length; i++) show(this.flags[i]!, false);
    const core = aim?.intercept;
    if (core && displaced) {
      point.set(core.position.x, 6, core.position.y).project(camera);
      displaced = point.z > -1 && point.z < 1 && Math.abs(point.x) <= 0.994 && Math.abs(point.y) <= 0.99 &&
        visible(core.position) > 0;
      if (displaced && core.alertRadius) noises.push({ ...core.position, radius: core.alertRadius });
    }
    const ready = aim && aimed === aim.targets.length && (aimed > 0 || displaced);
    show(this.search, !!search && !ready);
    show(this.aim, !!ready);
    if (aim && ready) {
      const risk = noises.some(n => listeners.some(p => Math.hypot(p.x - n.x, p.y - n.y) <= n.radius));
      set(this.aim, aim.detail + (displaced && aimed ? '　核心占位' : '') + (risk ? '　可能惊动旁敌' : ''));
      this.aim.classList.toggle('risk', aim.warn || risk || displaced);
    }
    const attack = frame.player.attack;
    const combo = attack.plan?.combo;
    const indicator = coverage && (attack.phase === 'windup' || aimed > 0);
    show(this.trace, !!indicator || !!combo || traceMs > 0);
    if (indicator || combo || traceMs > 0) this.ctx.clearRect(0, 0, 960, 640);
    if (traceMs > 0) this.markTrail(frame, camera, visible);
    if (indicator) this.markReach(coverage, !!aim && aimed > 0);
    if (combo) this.markCombo(combo.index, attack.buffered ?? 0);
  }
  // Above the sight: current beat in ivory, queued beats in amber.
  // Below it the gauge continues to describe reach and target count.
  private markCombo(beat: number, buffer: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = '#030b0e';
    ctx.shadowBlur = 3;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * .51;
      ctx.beginPath();
      ctx.lineWidth = i === beat ? 3 : 1.7;
      ctx.strokeStyle = i === beat ? (i === 2 ? '#ffb276' : '#fff3d8') :
        i < beat ? '#dfd5bd99' : i <= beat + buffer ? '#f2ba76' : '#e4ded85c';
      ctx.arc(480, 320, 19, a - .197, a + .197);
      ctx.stroke();
    }
    ctx.restore();
  }
  /** A miniature reticle gauge. It only describes the equipped weapon.
   * Projecting targets outside the screen or querying covered terrain here
   * would turn a passive sight into a detector. */
  private markReach(a: { mode: string; reach: number; width: number; targets: number }, lit: boolean) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(480, 320);
    ctx.shadowColor = '#030e12';
    ctx.shadowBlur = 3;
    ctx.strokeStyle = lit ? '#bfeadd' : '#dad3bd';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.globalAlpha = lit ? 0.87 : 0.65;
    ctx.beginPath();
    if (a.mode === 'fan') {
      const half = (a.width * Math.PI) / 360;
      ctx.arc(0, 0, 22, Math.PI / 2 - half, Math.PI / 2 + half);
      for (const sign of [-1, 1]) {
        const sn = Math.sin(half) * sign,
          cs = Math.cos(half);
        ctx.moveTo(19 * sn, 19 * cs);
        ctx.lineTo(25 * sn, 25 * cs);
      }
    } else {
      const inner = 7 + a.width * 0.48;
      for (const d of [-1, 1]) {
        ctx.moveTo(d * inner, 10);
        ctx.lineTo(d * (inner + 4), 22);
        ctx.lineTo(d * (inner + 8), 22);
      }
      if (a.mode === 'shot') {
        ctx.moveTo(-3, 17);
        ctx.lineTo(0, 13);
        ctx.lineTo(3, 17);
      }
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = ctx.strokeStyle;
    for (let i = 0; i < a.targets; i++) {
      const dx = (i - (a.targets - 1) / 2) * 7;
      ctx.moveTo(dx, 26);
      ctx.lineTo(dx + 2, 28);
      ctx.lineTo(dx, 30);
      ctx.lineTo(dx - 2, 28);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }
  private markTrail(frame: Frame, camera: Camera, visible: (p: { x: number; y: number }) => number) {
    const { trace, traceMs } = frame.equipment!,
      ctx = this.ctx;
    ctx.save();
    const origin = frame.player.position,
      cs = Math.cos(frame.player.facing),
      sn = Math.sin(frame.player.facing);
    ctx.shadowBlur = 4;
    ctx.shadowColor = '#080c15';
    ctx.strokeStyle = '#85efdf';
    ctx.fillStyle = '#affbea';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    let end = false;
    ctx.beginPath();
    for (const p of trace) {
      if (visible(p) <= 0) {
        end = false;
        continue;
      }
      point.set(p.x, 1.75, p.y).project(camera);
      if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) {
        end = false;
        continue;
      }
      const x = (1 + point.x) * 480,
        y = (1 - point.y) * 320;
      if (end && !p.split) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      end = true;
    }
    ctx.setLineDash([5, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
    // A heading-up strip of remembered steps also works when looking away.
    // There is deliberately no map geometry, unknown exit or enemy layer.
    ctx.translate(82, 163);
    ctx.fillStyle = '#0b191cd4';
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7ab2af88';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#d5eee4';
    ctx.textAlign = 'center';
    ctx.font = '600 13px sans-serif';
    ctx.fillText('回迹　' + sec(traceMs), 0, 70);
    let extent = 54;
    for (const p of trace) extent = Math.max(extent, Math.hypot(p.x - origin.x, p.y - origin.y));
    const scale = 44 / extent;
    ctx.strokeStyle = '#95daca';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [i, p] of trace.entries()) {
      const dx = p.x - origin.x,
        dy = p.y - origin.y,
        x = (dy * cs - dx * sn) * scale,
        y = (-dx * cs - dy * sn) * scale;
      if (i && !p.split) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#e7bd8e';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 5);
    ctx.fill();
    ctx.restore();
  }
}
