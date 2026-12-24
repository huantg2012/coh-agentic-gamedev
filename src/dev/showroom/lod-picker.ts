import type { Studio } from './studio';
import { lodPreview } from './lod-preview';
import type { CreatureLevel } from '@/systems/crystal/creature-lod';
import './lod.css';

// Switch only geometry on the live hierarchy. Selecting the entry again
// would rewind its animation and change the camera.
export function lodPicker(studio: Studio, params: URLSearchParams, changed: () => void) {
  const box = document.createElement('div');
  box.className = 'lod-picker';
  box.hidden = true;
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', '模型细节等级');
  const counter = document.createElement('output');
  counter.title = '三角面和有效顶点计入重复实例。绘制调用来自本帧模型渲染，包含光斑，排除地面标尺。';
  counter.setAttribute('aria-live', 'off');
  let preferred: CreatureLevel = params.get('lod') === '2' ? 2 : params.get('lod') === '1' ? 1 : 0;
  const calls = new Map<CreatureLevel, number>();
  let preview: ReturnType<typeof lodPreview>;
  const distance = document.createElement('input');
  distance.type = 'range';
  distance.min = '20';
  distance.max = '720';
  distance.step = '1';
  distance.setAttribute('aria-label', '模拟游戏距离，单位为世界像素');
  distance.value = String(Number(params.get('lodDistance')) || 130);
  let simulating = params.has('lodDistance');
  let side = params.get('lodSide') === '1';
  const initial = Number(params.get('lodSplit'));
  let split = initial >= 0.04 && initial <= 0.96;
  let cut = split ? initial : 0.5;

  const levels = document.createElement('div');
  levels.className = 'lod-levels';
  box.append(levels);
  const buttons = ([0, 1, 2] as const).map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.lod = String(i);
    b.textContent = ['LOD 0 · 近景', 'LOD 1 · 远景', 'LOD 2 · 极远'][i]!;
    b.title = '固定此档，保持当前视角、姿势和材质';
    b.onclick = () => {
      simulating = false;
      simulate();
      preferred = i;
      split = false;
      studio.setLevel(i);
      display();
      changed();
    };
    levels.append(b);
    return b;
  });

  const compare = document.createElement('button');
  compare.type = 'button';
  compare.className = 'lod-compare';
  compare.title = '在同一帧左右对照两档模型，拖动分界线检查轮廓';
  const pair = document.createElement('select');
  pair.setAttribute('aria-label', '选择左右对照的细节等级');
  const pairs = [
    [0, 1],
    [0, 2],
    [1, 2],
  ] as const;
  for (const [a, b] of pairs) pair.add(new Option('左 ' + a + ' · 右 ' + b, '' + a + b));
  pair.value = pairs.find(([a, b]) => '' + a + b === params.get('lodPair'))?.join('') ?? '01';
  pair.onchange = () => {
    display();
    changed();
  };
  compare.onclick = () => {
    split = !split;
    display();
    changed();
  };
  const seam = document.createElement('div');
  seam.hidden = true;
  seam.className = 'lod-seam';
  seam.tabIndex = 0;
  seam.setAttribute('role', 'slider');
  seam.setAttribute('aria-label', '左右对照分界线');
  seam.setAttribute('aria-valuemin', '4');
  seam.setAttribute('aria-valuemax', '96');
  seam.innerHTML = '<i aria-hidden="true">‹ ›</i>';
  function place(value: number) {
    cut = Math.max(0.04, Math.min(0.96, value));
    studio.lodSplit = split ? cut : null;
    seam.style.left = 100 * cut + '%';
    seam.setAttribute('aria-valuenow', String(Math.round(100 * cut)));
  }
  seam.onpointerdown = (e) => {
    seam.setPointerCapture(e.pointerId);
  };
  seam.onpointermove = (e) => {
    if (!seam.hasPointerCapture(e.pointerId)) return;
    const bounds = studio.host.getBoundingClientRect();
    place((e.clientX - bounds.left) / bounds.width);
  };
  seam.onlostpointercapture = () => changed();
  seam.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    place(e.key === 'Home' ? 0.04 : e.key === 'End' ? 0.96 : cut + (e.key === 'ArrowLeft' ? -0.04 : 0.04));
    changed();
  };
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = '模拟游戏距离';
  toggle.title = '用游戏镜头估算无战斗时的推荐档位。调整距离可应用建议，点击档位按钮可手动固定。';
  const panel = document.createElement('div');
  panel.className = 'lod-distance';
  const angle = document.createElement('button');
  angle.type = 'button';
  angle.title = '切换模拟镜头的正面与侧面';
  const hint = document.createElement('span');
  panel.append(angle, hint, distance);
  const actions = document.createElement('div');
  actions.className = 'lod-actions';
  actions.append(compare, pair, toggle);
  box.append(counter, actions, panel);
  studio.host.append(box, seam);

  function simulate() {
    panel.hidden = !simulating || !preview;
    toggle.hidden = !preview;
    toggle.setAttribute('aria-pressed', String(!panel.hidden));
    if (!preview || panel.hidden) return;
    const { size, level } = preview(distance.valueAsNumber, side);
    angle.textContent = side ? '侧面' : '正面';
    const share = size < 0 ? '视野外' : (size * 100).toFixed(1) + '%';
    hint.textContent = distance.value + ' 像素 · ' + share + ' · 建议 LOD ' + level;
    distance.setAttribute('aria-valuetext', hint.textContent);
    preferred = level;
    studio.setLevel(preferred);
  }
  function adjust() {
    simulate();
    display();
    changed();
  }
  angle.onclick = () => {
    side = !side;
    adjust();
  };
  toggle.onclick = () => {
    simulating = !simulating;
    adjust();
  };
  // A long drag can produce hundreds of input events. Persist only the
  // committed position so the browser's history rate limit never stalls it.
  distance.oninput = () => {
    simulate();
    display();
  };
  distance.onchange = changed;
  const format = (n: number) => n.toLocaleString('zh-CN');
  function counts() {
    const row = (i: CreatureLevel, label: string) =>
      label +
      format(studio.facesAt(i)) +
      ' 面 · ' +
      format(studio.verticesAt(i)) +
      ' 有效顶点 · ' +
      (calls.get(i) ?? '…') +
      ' 次绘制';
    counter.textContent = split
      ? row(studio.lodPair[0], '左 ' + studio.lodPair[0] + '　') +
        '\n' +
        row(studio.lodPair[1], '右 ' + studio.lodPair[1] + '　')
      : row(preferred, '');
  }
  studio.onLodDraw = (i, n) => {
    if (box.hidden || calls.get(i) === n) return;
    calls.set(i, n);
    counts();
  };
  function display() {
    pair.hidden = !split || studio.maxLevel < 2;
    studio.lodPair = pair.hidden ? pairs[0] : pairs[pair.selectedIndex]!;
    seam.setAttribute(
      'aria-label',
      '左右对照分界线，左侧 LOD ' + studio.lodPair[0] + '，右侧 LOD ' + studio.lodPair[1],
    );
    for (const [index, b] of buttons.entries())
      b.setAttribute('aria-pressed', String(!split && index === preferred));
    compare.setAttribute('aria-pressed', String(split));
    compare.textContent = split ? '退出对照' : '左右对照';
    seam.hidden = !split;
    place(cut);
    counts();
    box.classList.toggle('split', split);
  }
  function hide() {
    seam.hidden = box.hidden = true;
    studio.lodSplit = null;
  }
  return {
    hide,
    show() {
      if (!studio.hasLevels) return hide();
      box.hidden = false;
      calls.clear();
      for (const [i, b] of buttons.entries()) b.hidden = i > studio.maxLevel;
      if (preferred > studio.maxLevel) preferred = studio.maxLevel;
      preview = lodPreview(studio);
      simulate();
      studio.setLevel(preferred);
      display();
    },
    closeComparison() {
      split = false;
      if (!box.hidden) display();
    },
    save(query: URLSearchParams, available = studio.hasLevels) {
      if (!available) return;
      query.set('lod', String(preferred));
      if (split) {
        query.set('lodSplit', cut.toFixed(3));
        if (studio.lodPair[1] === 2) query.set('lodPair', pair.value);
      }
      if (simulating) {
        query.set('lodDistance', distance.value);
        if (side) query.set('lodSide', '1');
      }
    },
  };
}
