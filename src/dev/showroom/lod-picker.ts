import type { Studio } from './studio';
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
  counter.title = '可见网格的三角面数，已计入重复实例。';
  let preferred: CreatureLevel = params.get('lod') === '1' ? 1 : 0;
  const initial = Number(params.get('lodSplit'));
  let split = initial >= 0.04 && initial <= 0.96;
  let cut = split ? initial : 0.5;

  const buttons = ([0, 1] as const).map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.lod = String(i);
    b.textContent = i ? 'LOD 1 · 远景' : 'LOD 0 · 近景';
    b.title = (i ? '远景简化网格' : '近景精细网格') + '，保持当前视角、姿势和材质';
    b.onclick = () => {
      preferred = i;
      split = false;
      studio.setLevel(i);
      display();
      changed();
    };
    box.append(b);
    return b;
  });

  const compare = document.createElement('button');
  compare.type = 'button';
  compare.className = 'lod-compare';
  compare.title = '在同一帧左右对照近景和远景，拖动分界线检查轮廓';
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
  seam.setAttribute('aria-label', '左右对照分界线，左侧近景，右侧远景');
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
  box.append(counter, compare);
  studio.host.append(box, seam);

  function display() {
    for (const [index, b] of buttons.entries())
      b.setAttribute('aria-pressed', String(!split && index === preferred));
    compare.setAttribute('aria-pressed', String(split));
    compare.textContent = split ? '退出对照' : '左右对照';
    seam.hidden = !split;
    place(cut);
    const count = (i: CreatureLevel) => studio.facesAt(i).toLocaleString('zh-CN');
    counter.textContent = split
      ? '左 ' + count(0) + ' · 右 ' + count(1) + ' 面'
      : count(preferred) + ' 三角面';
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
      if (split) query.set('lodSplit', cut.toFixed(3));
    },
  };
}
