import * as T from 'three';
import { strikeSound } from '@/systems/arsenal/strike-sound';
import { outfitIcon } from '@/systems/outfit/catalog';
import type { Studio } from '../showroom/studio';
import { library, strokeVersions, type Item } from './library';
import type { WeaponStudy } from './weapon-study';
import type { PracticeHit } from './practice-contact';
import { practicePost } from './pad-post';
import { practicePlayer } from './practice-player';
import { practiceRoom } from './practice-room';
import hud from './practice.html?raw';
import './practice.css';

const get = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById('practice-' + id) as E;
const enabled = (id: string) => get(id).getAttribute('aria-pressed') === 'true';
const toggle = (id: string) => get(id).setAttribute('aria-pressed', String(!enabled(id)));
const sounds = ['player/sfx-shared-player-attack', 'system/sfx-impact-hit', 'player/sfx-shared-player-step-metal'];

export function practiceMode(studio: Studio, change: (item: Item) => void, exit: () => void) {
  const { host, renderer, orbit } = studio;
  const canvas = renderer.domElement;
  const end = new AbortController();
  const { signal } = end;
  host.insertAdjacentHTML('beforeend', hud);
  document.body.classList.add('practicing');
  orbit.enabled = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const room = practiceRoom();
  const post = practicePost();
  room.scene.add(post.root);
  const body = new T.Object3D();
  const keys = new Set<string>();
  const selector = get<HTMLSelectElement>('weapon');
  const chain = get('chain'), panel = get('pause'), feedback = get('result'), marker = get('marker');
  const dist = get('distance'), hits = get('hits'), total = get('total');
  const rules = get<HTMLButtonElement>('field');
  const clips = new Map<string, HTMLAudioElement>();
  function voice(path: string) {
    if (!clips.has(path)) {
      const clip = new Audio(import.meta.env.BASE_URL + 'assets/audio/sfx/' + path + '.mp3');
      clip.preservesPitch = false;
      clips.set(path, clip);
    }
    return clips.get(path)!;
  }
  sounds.forEach(voice);
  let strikesAudio: ReturnType<typeof strikeSound>[] = [];
  let actor: ReturnType<typeof practicePlayer> | undefined;
  let paused = false, captured = false, dragging = false, fallback = false;
  let strikes = 0, landed = 0, step = 0, stride = 0, current = -1;
  let still = 0, sinceDraw = 0, lastWidth = 0, lastHeight = 0;
  let soundPending = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || document.getElementById('impact-kick')!.getAttribute('aria-pressed') === 'false') toggle('camera');

  function play(index: number | string, volume: number, rate = 1) {
    if (!enabled('audio')) return;
    const clip = voice(typeof index === 'number' ? sounds[index]! : 'player/' + index);
    clip.volume = volume;
    clip.playbackRate = rate;
    clip.currentTime = 0;
    void clip.play().catch(() => {}); // Playback may be blocked until a user gesture.
  }
  function quiet() {
    for (const clip of clips.values()) clip.pause();
  }
  function clearInput() {
    keys.clear();
    dragging = false;
    actor?.combo.cancelInput();
  }
  function pause(on: boolean) {
    still = 0;
    paused = on;
    panel.hidden = !on;
    clearInput();
    if (on) {
      quiet();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  }
  function useDrag() {
    if (signal.aborted) return;
    fallback = true;
    get('look').textContent = '右键拖动或方向键转向';
  }
  function capture() {
    if (fallback || captured) return;
    if (!canvas.requestPointerLock) return useDrag();
    try {
      canvas.requestPointerLock()?.catch(useDrag);
    } catch { useDrag(); }
  }
  function turn(dx: number, dy: number) {
    if (dx || dy) still = 0;
    const angle = body.rotation;
    angle.set(T.MathUtils.clamp(angle.x - dy, -1.28, 1.28), angle.y - dx, 0, 'YXZ');
  }
  function move(dt: number) {
    const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));
    turn(axis('ArrowRight', 'ArrowLeft') * dt * 1.68, axis('ArrowDown', 'ArrowUp') * dt * 1.25);
    const x = axis('KeyD', 'KeyA'), z = axis('KeyS', 'KeyW');
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.35 : 1.68;
    const distance = Math.hypot(x, z), d = distance ? dt * speed / distance : 0;
    const c = Math.cos(body.rotation.y), s = Math.sin(body.rotation.y);
    const p = body.position;
    const oldX = p.x, oldZ = p.z;
    p.x += (x * c + z * s) * d;
    p.z += (-x * s + z * c) * d;
    const range = Math.hypot(p.x, p.z);
    const limit = T.MathUtils.clamp(range, .47, 5);
    p.x *= limit / range;
    p.z *= limit / range;
    const travel = Math.hypot(p.x - oldX, p.z - oldZ);
    const prev = step;
    stride = T.MathUtils.damp(stride, travel > .0001 ? 1 : 0, 16, dt);
    step += travel * 5;
    if (Math.floor(prev / Math.PI) !== Math.floor(step / Math.PI)) play(2, .13);
    const metres = limit.toFixed(2);
    if (metres !== dist.textContent) dist.textContent = metres;
  }

  function result(index: number, hit?: PracticeHit) {
    total.textContent = String(++strikes);
    feedback.dataset.hit = String(!!hit);
    feedback.textContent = '第 ' + (index + 1) + ' 击 · ' + (hit ? '命中' + hit.part : '挥空');
    feedback.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], 750);
    if (hit) {
      hits.textContent = String(++landed);
      marker.animate([{ opacity: 1, transform: 'scale(1.28)' }, { opacity: 0, transform: 'scale(.86)' }], 210);
      const cue = strikesAudio[index];
      if (cue) play(cue.hit, cue.contact.volume, cue.contact.rate);
      else play(1, index === 2 ? .9 : .56, index === 2 ? .77 : 1);
    }
  }
  function reset() {
    clearInput();
    actor?.reset();
    still = 0;
    soundPending = true;
    current = -2;
    step = stride = landed = strikes = 0;
    hits.textContent = total.textContent = '0';
    feedback.textContent = '';
    delete feedback.dataset.hit;
    for (const el of [feedback, marker]) for (const a of el.getAnimations()) a.cancel();
  }
  function clear() {
    clearInput();
    quiet();
    actor?.dispose();
    actor = undefined;
  }
  function showRules() {
    if (!actor || rules.hidden) return;
    const field = enabled('field');
    rules.textContent = field ? '实战范围 ' + actor.reach.toFixed(2) + ' m' : '轨迹判定';
    rules.title = field ? '三击共用实战范围。点击改用模型轨迹检查触靶部位。'
      : '只检测武器扫过的实物表面。点击恢复三击共用的实战范围。';
  }
  function equip(study: WeaponStudy, item: Item) {
    orbit.enabled = false;
    selector.value = item.base.id;
    get<HTMLImageElement>('icon').src = outfitIcon(item.base.id);
    get('version').textContent = item.combo?.edition?.label ?? (item.combo ? '三连击' : '单击');
    const strokes = item.combo ? strokeVersions(item, item.combo) : [];
    chain.replaceChildren(...(strokes.length ? strokes.map(v => v.short) : [item.track]).map((label, i) => {
      const el = document.createElement('span');
      el.textContent = (i + 1) + '  ' + label;
      return el;
    }));
    strikesAudio = item.combo ? ([0, 1, 2] as const).map(i => strikeSound(item.base.id, i)) : [];
    for (const cue of strikesAudio) {
      voice('player/' + cue.air);
      voice('player/' + cue.hit);
    }
    actor = practicePlayer(study, item, room.scene, body, result, () => enabled('field'));
    rules.hidden = !item.combo;
    showRules();
    reset();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  for (const type of new Set(library.map(w => w.base.type))) {
    const group = document.createElement('optgroup');
    group.label = type;
    for (const item of library.filter(w => w.base.type === type)) group.append(new Option(item.base.name, item.base.id));
    selector.append(group);
  }
  function selectWeapon() {
    const item = library.find(w => w.base.id === selector.value)!;
    selector.blur();
    change(item);
  }
  selector.onchange = selectWeapon;
  rules.onclick = () => { toggle('field'); showRules(); rules.blur(); };
  get('exit').onclick = get('back').onclick = exit;
  get('camera').onclick = () => { toggle('camera'); still = 0; };
  get('audio').onclick = () => {
    toggle('audio');
    if (!enabled('audio')) quiet();
  };
  get('reset').onclick = reset;
  get('resume').onclick = () => { pause(false); capture(); };
  document.addEventListener('pointerlockchange', () => {
    const was = captured;
    captured = document.pointerLockElement === canvas;
    if (!fallback) get('look').textContent = captured ? '鼠标转向' : '点击场地后转向';
    if (was && !captured) pause(true);
  }, { signal });
  document.addEventListener('pointerlockerror', useDrag, { signal });
  canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  canvas.addEventListener('mousedown', e => {
    if (paused || !actor) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (e.button === 2) dragging = true;
    if (e.button === 0) {
      capture();
      actor.combo.press();
    }
  }, { signal });
  window.addEventListener('mouseup', e => {
    if (e.button === 2) dragging = false;
    if (e.button === 0) actor?.combo.release();
  }, { signal });
  document.addEventListener('mousemove', e => {
    if (!paused && (captured || dragging)) turn(e.movementX * .0023, e.movementY * .0023);
  }, { signal });
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.target === selector) return;
    if (e.code === 'Escape') {
      if (!e.repeat && !captured) pause(!paused);
      return;
    }
    if (paused) return;
    if (!['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
      'ShiftLeft', 'ShiftRight', 'Space', 'KeyQ', 'KeyE', 'KeyR'].includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyR') reset();
    if (e.code === 'Space') actor?.combo.press();
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      const n = selector.options.length;
      selector.selectedIndex = (selector.selectedIndex + (e.code === 'KeyQ' ? -1 : 1) + n) % n;
      selectWeapon();
    }
  }, { signal });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'Space') actor?.combo.release();
  }, { signal });
  window.addEventListener('blur', () => { if (actor) pause(true); }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); }, { signal });

  function draw(dt: number) {
    if (!actor) return;
    if (!paused) move(dt);
    // Studio preserves its drawing buffer. Let the GPU rest when the
    // player and target have settled, but redraw a resized canvas at once.
    still = !paused && (actor.combo.active || stride > .001) ? 0 : still + dt;
    sinceDraw += dt;
    if (still > .8 && sinceDraw < .4 && (canvas.width === lastWidth && canvas.height === lastHeight)) return;
    lastWidth = canvas.width;
    lastHeight = canvas.height;
    sinceDraw = 0;
    actor.draw(renderer, paused ? 0 : dt, enabled('camera'), stride, step);
    const { active, index, take, ms } = actor.combo;
    const stage = active ? index : -1;
    if (current !== stage) {
      current = stage;
      Array.from(chain.children).forEach((el, i) => el.setAttribute('aria-current', String(i === stage)));
    }
    const remaining = take.strikes[index]!.at - ms;
    const cue = strikesAudio[index];
    const lead = cue ? index === 2 ? 112 : 86 : 94;
    if (!active || remaining > lead) soundPending = true;
    else if (!paused && soundPending) {
      if (cue) play(cue.air, cue.swing.volume, cue.swing.rate);
      else play(0, index === 2 ? .55 : .36, index === 2 ? .88 : 1.08);
      soundPending = false;
    }
  }
  function dispose() {
    end.abort();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    clear();
    room.dispose();
    post.dispose();
    orbit.enabled = true;
    renderer.shadowMap.enabled = false;
    document.getElementById('practice')!.remove();
    document.body.classList.remove('practicing');
  }
  return { clear, equip, draw, dispose };
}
