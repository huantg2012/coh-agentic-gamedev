import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Studio } from '../studio';
import type { WeaponStudy } from '../../weapon-motion/weapon-study';
import { zones, mm } from './contact';
import type { Hand } from './controller';

const color = (gap: number) => gap < -1 ? '#ff907e' : gap > 2 ? '#f5c074' : '#86e8c7';
const control = (id: string) => document.getElementById(id)!;

export function gripInspection(studio: Studio) {
  const readout = control('grip-readout'), distances = control('grip-distances'), stats = control('grip-stats');
  stats.title = '前臂转角按肘的弯曲平面估算。扣除腕部弯折后，比较小指根指向食指根的方向与肘部指向肩的方向。';
  let selected = -1;
  function highlight(index: number) {
    selected = index;
    labels.forEach(({ label }, i) => label.setAttribute('aria-pressed', String(i === index)));
  }
  const labels = zones.map((zone, i) => {
    const label = document.createElement('button');
    label.title = '单独标出' + zone + '的最近点，再点一次查看全部';
    label.innerHTML = '<span></span><b></b>';
    label.onclick = () => highlight(selected === i ? -1 : i);
    distances.append(label);
    return { label, name: label.firstElementChild!, value: label.lastElementChild as HTMLElement };
  });
  const panel = control('contacts');
  const local = new T.PerspectiveCamera();
  const previous = new T.PerspectiveCamera(), oldTarget = new T.Vector3();
  const temp = new T.Vector3();
  let side: Hand | undefined;
  let orbit: OrbitControls | undefined;
  let data: ReturnType<WeaponStudy['grip']['R']['contacts']> | undefined;
  let palmSide = false;

  function orient() {
    if (!orbit || !side) return;
    const sign = (side === 'R' ? 1 : -1) * (palmSide ? -1 : 1);
    orbit.target.set(0, .04, .16);
    local.position.set(2.2 * sign, .23, -.42).add(orbit.target);
    orbit.update();
    control('flip-hand').textContent = palmSide ? '看手背' : '看掌心';
  }
  control('flip-hand').onclick = () => { palmSide = !palmSide; orient(); };

  // Orbit in the moving grip frame, so scrubbing never loses the hand or
  // resets the reviewer's zoom. Keep the original free camera for exit.
  function focus(hand?: Hand, inner = false) {
    side = hand;
    palmSide = inner;
    control('focus-right').setAttribute('aria-pressed', String(hand === 'R'));
    control('focus-left').setAttribute('aria-pressed', String(hand === 'L'));
    control('flip-hand').hidden = !hand;
    data = undefined;
    if (hand) {
      if (!orbit) {
        previous.copy(studio.camera);
        oldTarget.copy(studio.orbit.target);
        studio.orbit.enabled = false;
        orbit = new OrbitControls(local, studio.renderer.domElement);
        orbit.minDistance = .46;
        orbit.maxDistance = 9;
      }
      orient();
    } else if (orbit) {
      orbit.dispose();
      orbit = undefined;
      studio.orbit.enabled = true;
      studio.renderer.domElement.style.touchAction = 'none';
      const aspect = studio.camera.aspect;
      studio.camera.copy(previous);
      studio.camera.aspect = aspect;
      studio.camera.updateProjectionMatrix();
      studio.orbit.target.copy(oldTarget);
      studio.orbit.update();
      if (studio.atPlayerEye) studio.reset();
    }
  }
  function follow(study: WeaponStudy, dt: number) {
    if (!orbit || !side) return;
    const frame = study.grip[side].frame;
    orbit.autoRotate = studio.spinning;
    orbit.update(dt);
    const camera = studio.camera;
    camera.position.copy(local.position).applyQuaternion(frame.quaternion).add(frame.position);
    camera.quaternion.copy(frame.quaternion).multiply(local.quaternion);
    const available = studio.host.clientHeight - (readout.hidden ? 48 : 96);
    camera.fov = 31 * T.MathUtils.clamp(190 / Math.max(1, available), 1, 1.65);
    // Keep the close-up out from underneath the measurement strip.
    if (!readout.hidden) {
      temp.set(0, -Math.max(0, 325 - studio.host.clientHeight) * .001, 0);
      camera.position.add(temp.applyQuaternion(camera.quaternion));
    }
    camera.near = .012;
    camera.far = 24;
    camera.updateProjectionMatrix();
  }
  function contacts(on: boolean) {
    panel.setAttribute('aria-pressed', String(on));
    readout.hidden = !on;
    highlight(-1);
    data = undefined;
  }
  function measure(study: WeaponStudy) {
    if (readout.hidden) return;
    const hand = study.grip[side ?? 'R'];
    const [wrist, grip] = hand.angles();
    const name = side === 'L' ? '左腕' : '右腕';
    const object = side === 'L' ? '掌与提梁' : '掌与柄';
    const turn = hand.forearmTurn();
    stats.textContent = name + ' ' + wrist!.toFixed(1) + '° · 前臂转角 ' +
      (turn === undefined ? '—' : turn.toFixed(1) + '°') + ' · ' + object + ' ' + grip!.toFixed(1) + '° · 间距 mm';
    data = hand.contacts(study.preview);
    data.forEach(({ gap, finger }, i) => {
      const { name, value } = labels[i]!;
      name.textContent = finger ? '拇→指' : zones[i]!;
      value.style.color = color(gap);
      value.textContent = Number.isFinite(gap) ? (Math.abs(gap) < .05 ? 0 : gap).toFixed(1) : '—';
    });
  }
  function draw(ctx: CanvasRenderingContext2D, w: number, h: number, study: WeaponStudy) {
    if (readout.hidden) return;
    if (!data) measure(study);
    const hand = study.grip[side ?? 'R'];
    hand.readArm();
    function pixel(p: T.Vector3) {
      p.project(studio.camera);
      p.x = (p.x + 1) * w * .5;
      p.y = (1 - p.y) * h * .5;
      return Math.abs(p.z) <= 1;
    }
    function axis(origin: T.Vector3, dir: T.Vector3, a: number, b: number, tint: string) {
      if (!pixel(temp.copy(origin).addScaledVector(dir, mm * a))) return;
      ctx.beginPath();
      ctx.moveTo(temp.x, temp.y);
      if (!pixel(temp.copy(origin).addScaledVector(dir, mm * b))) return;
      ctx.lineTo(temp.x, temp.y);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#10202cc7';
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = tint;
      ctx.stroke();
    }
    ctx.save();
    axis(hand.w, hand.fore, -110, 0, '#74bdff');
    axis(hand.w, hand.palm, 0, 123, '#fff5d9');
    axis(hand.frame.position, hand.shaft, -66, 106, '#ffb45e');
    for (const [i, m] of data!.entries()) {
      if (selected >= 0 && selected !== i) continue;
      if (!Number.isFinite(m.gap) || !pixel(temp.copy(m.point))) continue;
      if (selected === i) {
        ctx.beginPath();
        ctx.arc(temp.x, temp.y, 9, 0, 2 * Math.PI);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(temp.x, temp.y, side ? 4 : 3, 0, 2 * Math.PI);
      ctx.fillStyle = color(m.gap);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#142329';
      ctx.stroke();
    }
    ctx.restore();
  }
  function bookmark(params: URLSearchParams) {
    if (side) params.set('hand', side);
    if (side && palmSide) params.set('palm', '1');
    if (!readout.hidden) params.set('contacts', '1');
  }
  return { focus, follow, contacts, measure, draw, bookmark, get side() { return side; } };
}
