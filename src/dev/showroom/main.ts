import './style.css';
import type * as T from 'three';
import { collect, categories, meshes, findModel, modelKeywords, type Exhibit } from './catalog';
import { lodPicker } from './lod-picker';
import { Studio, modes, type Mode } from './studio';

const paths: Record<string, string> = {
  link: 'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 1 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  focus: 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  fit: 'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M8 8h8v8H8z',
  rotate: 'M7 8C0 9 0 16 11 16h4m-3-3 3 3-3 3M17 8c6 2 6 5 2 7M12 4v6',
  motion: 'M6 4v16l14-8z',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  split: 'M4 4h16v16H4zM12 2v20M7 10v4',
};
for (const i of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[i.dataset.icon!]}"/></svg>`;
}
const el = (id: string) => document.getElementById(id)!;
const button = (label: string, parent: HTMLElement, action: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = action;
  parent.append(b);
  return b;
};
const pressed = (b: Element, on: boolean) => b.setAttribute('aria-pressed', String(on));
let timer = 0;
function notify(msg: string, persist = false) {
  const status = el('status');
  status.textContent = msg;
  status.hidden = false;
  clearTimeout(timer);
  if (!persist) timer = window.setTimeout(() => (status.hidden = true), 3000);
}

async function main() {
  const landscape = new URLSearchParams(location.search).get('study');
  if (landscape === 'soundings' || landscape === 'grove' || landscape === 'kilns') {
    const { groveStudy } = await import('./grove-study');
    return groveStudy(
      landscape === 'soundings' ? 'ruptured-film' : landscape === 'kilns' ? 'cinder-ridge' : 'crystal-fibre',
    );
  }
  if (new URLSearchParams(location.search).get('study') === 'tide') {
    const { tideStudy } = await import('./tide-study');
    return tideStudy();
  }
  if (new URLSearchParams(location.search).get('study') === 'workshop') {
    // Preserve shared first-person review links without loading the model archive.
    const query = new URLSearchParams(location.search);
    const id = query.get('model')?.match(/^outfit\/([a-z0-9_]+)$/)?.[1];
    if (id && (query.get('view') === 'attack' || (query.get('stage') === 'animation' && query.has('draft') && !query.has('view')))) {
      for (const key of ['study', 'stage', 'model', 'view', 'revision', 'item', 'mode']) query.delete(key);
      query.set('weapon', id);
      // No draft in an old bookmark means the original game motion.
      if (!query.has('draft')) query.set('draft', '0');
      const draft = Number(query.get('draft'));
      if (!query.has('bones')) query.set('bones', draft < 7 ? '1' : '0');
      if (!query.has('speed') && draft === 0) query.set('speed', '0.25');
      if (!query.has('angles') && !query.has('velocity') && (draft === 5 || draft === 6)) query.set('angles', '1');
      location.replace('./weapon-motion.html?' + query);
      return;
    }
    const { workshop } = await import('./workshop');
    return workshop();
  }
  if (new URLSearchParams(location.search).get('study') === 'pixel') {
    const { study } = await import('./pixel-study');
    return study().catch((error) => {
      const message = document.getElementById('loading');
      if (message) message.textContent = '小样载入失败 · ' + error;
      console.error(error);
    });
  }
  const studio = new Studio(el('stage'));
  const { entries, errors } = await collect();
  if (!entries.length) throw new Error(errors.join(' · ') || '没有找到模型');
  const search = document.querySelector<HTMLInputElement>('input[type=search]')!;
  const params = new URLSearchParams(location.search);
  const lod = lodPicker(studio, params, () => {
    if (studio.lodSplit !== null) closeMaterialComparison();
    report();
    syncURL();
  });
  function closeMaterialComparison() {
    studio.compare = false;
    pressed(el('compare'), false);
    el('split').hidden = true;
  }
  let selected: Exhibit,
    group = '全部';
  const cards = new Map<Exhibit, HTMLButtonElement>();
  const visible = new Set<Exhibit>();
  const queue = new Set<Exhibit>();
  const lookup = new Map<Element, Exhibit>();
  const observer = new IntersectionObserver(
    (changes) => {
      for (const change of changes) {
        const entry = lookup.get(change.target)!;
        if (change.isIntersecting && !cards.get(entry)!.dataset.ready) queue.add(entry);
        else queue.delete(entry);
      }
    },
    { root: el('results') },
  );
  entries.sort((a, b) => Number(b.id === 'keeper') - Number(a.id === 'keeper'));
  for (const e of entries) {
    const card = document.createElement('button');
    const canvas = document.createElement('canvas');
    canvas.width = 228;
    canvas.height = 180;
    const name = document.createElement('span');
    name.textContent = e.name;
    card.title = e.context + ' · ' + e.name;
    card.dataset.model = e.id;
    card.append(canvas, name);
    card.onclick = () => select(e);
    el('results').append(card);
    cards.set(e, card);
    lookup.set(card, e);
    if (e.thumbnail) {
      const icon = new Image();
      icon.onload = () => {
        canvas.getContext('2d')?.drawImage(icon, 24, 0, 180, 180);
        card.dataset.ready = '1';
      };
      icon.src = e.thumbnail;
    } else observer.observe(card);
  }
  const empty = document.createElement('p');
  empty.textContent = '没有找到匹配的模型';
  el('results').append(empty);
  function filter() {
    const terms = search.value.trim().toLowerCase().split(/\s+/);
    visible.clear();
    for (const [e, card] of cards) {
      const keywords = modelKeywords(e);
      const show = (group === '全部' || e.group === group) && terms.every((term) => keywords.includes(term));
      card.style.display = show ? '' : 'none';
      if (show) visible.add(e);
    }
    el('count').textContent = visible.size + ' / ' + entries.length;
    empty.hidden = !!visible.size;
    el('results').scrollTop = 0;
    for (const b of el('groups').children) pressed(b, b.textContent === group);
  }
  for (const name of ['全部', ...categories]) {
    button(name, el('groups'), () => {
      group = name;
      filter();
    });
  }
  search.oninput = filter;
  search.onkeydown = (event) => {
    if (event.key === 'Enter' && visible.size) {
      select([...visible][0]!);
      search.blur();
    }
    if (event.key === 'Escape') {
      search.value = '';
      search.blur();
      filter();
    }
  };
  filter();
  function syncURL() {
    const query = new URLSearchParams({ model: selected.id, mode: studio.mode });
    lod.save(query);
    history.replaceState(null, '', '?' + query);
    query.set('study', 'workshop');
    if (studio.lodSplit !== null || query.has('lodDistance')) query.set('stage', 'review');
    (el('workshop') as HTMLAnchorElement).href = '?' + query;
  }
  let selection = 0;
  async function select(e: Exhibit) {
    const token = ++selection;
    if (e.load) {
      try {
        await e.load();
      } catch {
        if (token === selection) notify('无法载入' + e.name + '，请重新选择。', true);
        return;
      }
    }
    if (token !== selection) return;
    selected = e;
    for (const [item, card] of cards) pressed(card, item === e);
    cards.get(e)?.scrollIntoView({ block: 'nearest' });
    el('crumb').textContent = e.context + '　/　' + e.group;
    el('title').textContent = e.name;
    el('identifier').textContent = e.id;
    document.title = e.name + ' · 模型陈列室';
    el('path').textContent = e.source;
    el('outfit-try').hidden = !e.tryOn;
    el('outfit-try').onclick = e.tryOn ?? null;
    (el('motion') as HTMLButtonElement).disabled = !e.tick;
    pressed(el('motion'), !!e.tick && studio.running);
    activate(e);
    syncURL();
    const tree = el('parts');
    tree.replaceChildren();
    let index = 0;
    const visit = (root: T.Object3D, depth: number) => {
      if (!meshes([root]).length) return;
      const label =
        root.name || ((root as T.Mesh).isMesh ? '网格 ' : '分组 ') + String(++index).padStart(2, '0');
      const b = button(label, tree, () => {
        activate({ ...e, roots: [root] });
        for (const part of tree.children) pressed(part, part === b);
      });
      b.style.paddingLeft = 8 + depth * 11 + 'px';
      b.title = '单独查看 ' + label;
      for (const child of root.children) visit(child, depth + 1);
    };
    for (const root of e.roots) visit(root, 0);
  }
  function activate(entry: Exhibit) {
    studio.select(entry);
    lod.show();
    if (studio.lodSplit !== null) closeMaterialComparison();
    report();
  }
  function report() {
    const b = studio.stats;
    const [left, right] = studio.lodPair;
    el('stats').replaceChildren();
    const geometry: Record<string, number> =
      studio.lodSplit === null
        ? { 三角面: b.faces, 顶点: b.vertices }
        : {
            ['左 · LOD ' + left + ' 三角面']: studio.facesAt(left),
            ['右 · LOD ' + right + ' 三角面']: studio.facesAt(right),
            ['左 · LOD ' + left + ' 有效顶点']: studio.verticesAt(left),
            ['右 · LOD ' + right + ' 有效顶点']: studio.verticesAt(right),
          };
    for (const [key, val] of Object.entries({
      ...geometry,
      网格: b.parts.length,
      实例: b.instances,
      材质: b.mats.size,
      '含 UV 的网格': b.uv + ' / ' + b.parts.length,
    })) {
      const dt = document.createElement('dt'),
        dd = document.createElement('dd');
      dt.textContent = key;
      dd.textContent = val.toLocaleString('en-US');
      el('stats').append(dt, dd);
    }
    describe();
  }
  function describe() {
    const mode = studio.mode;
    const custom = [...studio.stats.mats].some((m) => m.type === 'ShaderMaterial');
    el('note').textContent =
      mode === 'UV'
        ? '棋盘格检查纹理拉伸。暗红表示缺少 UV。'
        : custom
          ? mode === '光照' || mode === '纹理'
            ? '自定义着色器保留动态效果。'
            : '特效在此模式下显示承载几何体。'
          : mode === '纹理'
            ? '显示基础色与程序纹理，不计入场景光照。'
            : mode === '法线'
              ? '颜色表示相机空间中的表面朝向。'
              : '';
    el('note').hidden = !el('note').textContent;
    el('split').querySelector('span')!.textContent = mode === '白模' ? '光照' : '白模';
    for (const b of el('modes').children) pressed(b, b.textContent === mode);
    for (const id of ['angle', 'exposure'])
      (el(id) as HTMLInputElement).disabled = mode !== '光照' && mode !== '白模' && !studio.compare;
  }
  function mode(value: Mode) {
    studio.mode = value;
    describe();
    syncURL();
  }
  modes.forEach((name, i) => {
    const b = button(name, el('modes'), () => mode(name));
    b.prepend(document.createElement('i'));
    b.title = name + '（' + (i + 1) + '）';
  });
  el('all').onclick = () => select(selected);
  el('fit').onclick = () => studio.reset();
  el('front').onclick = () => studio.reset(0, 0);
  el('side').onclick = () => studio.reset(Math.PI / 2, 0);
  el('top').onclick = () => studio.reset(0, Math.PI / 2 - 0.0001);
  el('focus').onclick = () => pressed(el('focus'), document.querySelector('main')!.classList.toggle('focus'));
  el('spin').onclick = () => pressed(el('spin'), (studio.spinning = !studio.spinning));
  el('motion').onclick = () => pressed(el('motion'), (studio.running = !studio.running));
  el('floor').onclick = () => pressed(el('floor'), (studio.showGrid = !studio.showGrid));
  const split = el('split');
  el('compare').onclick = () => {
    if (studio.lodSplit !== null) {
      lod.closeComparison();
      report();
      syncURL();
    }
    pressed(el('compare'), (studio.compare = !studio.compare));
    split.hidden = !studio.compare;
    describe();
  };
  split.onpointerdown = (event) => split.setPointerCapture(event.pointerId);
  split.onpointermove = (event) => {
    if (!split.hasPointerCapture(event.pointerId)) return;
    const rect = studio.host.getBoundingClientRect();
    studio.divider = Math.max(0.06, Math.min(0.94, (event.clientX - rect.left) / rect.width));
    split.style.left = 100 * studio.divider + '%';
  };
  const angle = el('angle') as HTMLInputElement,
    exposure = el('exposure') as HTMLInputElement;
  function lighting() {
    el('deg').textContent = angle.value + '°';
    el('ev').textContent = Number(exposure.value).toFixed(2) + ' EV';
    studio.angle = Number(angle.value);
    studio.exposure = 2 ** Number(exposure.value);
  }
  angle.oninput = exposure.oninput = lighting;
  const swatches = el('swatches');
  for (const [title, back, center] of [
    ['石墨', '#202629', '#475259'],
    ['纯黑', '#020304', '#020304'],
    ['暖灰', '#4a3f3a', '#99877a'],
    ['白色', '#ededed', '#fff'],
  ] as const) {
    const b = button('', swatches, () => {
      for (const c of swatches.children) pressed(c, c === b);
      studio.host.style.setProperty('--back', back);
      studio.host.style.setProperty('--center', center);
    });
    b.title = title;
    b.setAttribute('aria-label', title);
    b.style.background = center;
  }
  el('restore').onclick = () => {
    angle.value = '-38';
    exposure.value = '0';
    (swatches.firstChild as HTMLElement).click();
    lighting();
  };
  el('restore').click();
  el('share').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      notify('模型链接已复制');
    } catch {
      notify(location.href);
    }
  };
  el('snap').onclick = async () => {
    const image = studio.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = image.width;
    out.height = image.height;
    const ctx = out.getContext('2d')!;
    const style = studio.host.style;
    const grad = ctx.createRadialGradient(
      out.width * 0.48,
      out.height * 0.43,
      0,
      out.width * 0.48,
      out.height * 0.43,
      Math.hypot(out.width * 0.52, out.height * 0.57) * 0.78,
    );
    grad.addColorStop(0, style.getPropertyValue('--center'));
    grad.addColorStop(1, style.getPropertyValue('--back'));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, out.width, out.height);
    studio.draw(0);
    ctx.drawImage(image, 0, 0);
    const a = document.createElement('a');
    const variant = new URL(location.href).searchParams.get('lod');
    const suffix = studio.lodSplit !== null ? '-LOD对照' : studio.hasLevels ? '-LOD' + variant : '';
    a.download = selected.name + '-' + studio.mode + suffix + '.png';
    a.href = out.toDataURL();
    a.click();
  };
  document.addEventListener('keydown', (event) => {
    if (
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.target === search ||
      document.querySelector('dialog[open]')
    )
      return;
    if (event.key === '/') {
      event.preventDefault();
      search.focus();
      return;
    }
    if (event.key === 'Escape' && document.querySelector('.focus')) el('focus').click();
    if (event.key.toLowerCase() === 'f') studio.reset();
    if (event.key.toLowerCase() === 'z') el('focus').click();
    if (modes[Number(event.key) - 1]) mode(modes[Number(event.key) - 1]!);
    if (event.target instanceof HTMLInputElement) return;
    if (visible.size && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const list = [...visible];
      const n = list.indexOf(selected);
      select(list[n < 0 ? 0 : (n + (event.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length]!);
    }
  });
  const id = params.get('model')?.toLowerCase() ?? '';
  const initial = findModel(entries, id) || entries.find((e) => id && e.name.includes(id));
  studio.mode = modes.find((name) => name === params.get('mode')) ?? '光照';
  await select(initial ?? entries[0]!);
  if (id && !initial) notify('未找到该模型，已返回模型库首项');
  if (errors.length) notify(errors.join(' · '), true);
  let last = performance.now();
  function loop(now: number) {
    const next = queue.values().next().value;
    if (next) {
      queue.delete(next);
      const card = cards.get(next)!;
      studio.preview(next, card.querySelector('canvas')!);
      card.dataset.ready = '1';
    }
    if (!document.querySelector('.outfit-view[open]')) studio.draw(Math.min(0.05, (now - last) * 0.001));
    last = now;
    requestAnimationFrame(loop);
  }
  loop(last);
}
main().catch((err) => {
  notify('陈列室载入失败 · ' + err, true);
  console.error(err);
});
