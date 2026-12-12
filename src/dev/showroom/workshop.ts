import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { collect, type Exhibit } from './catalog';
import { Studio, modes, type Mode } from './studio';
import { motionTools } from './workshop-motion';
import { workflow, verdicts, maxBytes, type Revision } from './workflow';
import template from './workshop.html?raw';
import './workshop.css';

const get = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const select = (id: string) => get<HTMLSelectElement>(id);
const button = (id: string) => get<HTMLButtonElement>(id);
const anchor = (id: string) => get<HTMLAnchorElement>(id);
const press = (node: HTMLElement, on: boolean) => node.setAttribute('aria-pressed', String(on));
const shortDate = (date: string) => new Date(date).toLocaleDateString('sv-SE');
const endpoint = './showroom-workshop.json';
const pathFor = (row: Revision, index: number) =>
  './docs/art/workshop/' + row.id + '/' + row.files[index]!.file;

async function load(): Promise<Revision[]> {
  const res = await fetch(endpoint, { cache: 'no-store' });
  if (!res.ok) throw Error('无法读取工坊记录');
  return res.json();
}

// Archived models own their resources. Catalog entries share materials and must stay alive.
async function modelFromFile(url: string, base: Exhibit) {
  const manager = new T.LoadingManager();
  const target = new URL(url, location.href).href;
  manager.setURLModifier((src) => {
    if (src === target || /^(blob:|data:)/.test(src)) return src;
    throw Error('GLB 必须内嵌所有资源');
  });
  const { scene, animations } = await new GLTFLoader(manager).loadAsync(target);

  const entry: Exhibit = {
    ...base,
    roots: [scene],
    pitch: undefined,
    motion: { root: scene, clips: animations },
    tick: undefined,
  };
  function dispose() {
    const skeletons = new Set<T.Skeleton>();
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      o.geometry.dispose();
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const v of Object.values(mat)) if (v instanceof T.Texture) v.dispose();
        mat.dispose();
      }
    });
    for (const rig of skeletons) rig.dispose();
  }
  return { entry, dispose };
}

function imageControls() {
  const holder = get('picture'),
    img = get<HTMLImageElement>('art');
  let scale = 1,
    x = 0,
    y = 0;
  function zoom(next: number) {
    scale = Math.max(1, Math.min(10, next));
    const limit = (v: number, len: number) => Math.max(-len, Math.min(len, v));
    x = limit(x, ((scale - 1) * holder.clientWidth) / 2);
    y = limit(y, ((scale - 1) * holder.clientHeight) / 2);
    img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    get('fit-image').textContent = scale === 1 ? '适配' : Math.round(scale * 100) + '%';
  }
  get('fit-image').onclick = () => zoom(1);
  get('plus').onclick = () => zoom(scale * 1.4);
  get('minus').onclick = () => zoom(scale / 1.4);
  holder.onwheel = (e) => {
    e.preventDefault();
    zoom(scale * Math.exp(-e.deltaY * 0.002));
  };
  holder.onpointerdown = (e) => holder.setPointerCapture(e.pointerId);
  holder.onpointermove = (e) => {
    if (!holder.hasPointerCapture(e.pointerId)) return;
    x += e.movementX;
    y += e.movementY;
    zoom(scale);
  };
  return (url: string, name: string) => {
    zoom(1);
    img.alt = name;
    img.onerror = () => (get('notice').textContent = '图片载入失败，请检查归档文件。');
    img.src = url;
    anchor('download').href = url;
    anchor('download').download = name;
  };
}

export async function workshop() {
  document.body.className = 'workshop';
  document.body.innerHTML = template;
  const params = new URLSearchParams(location.search);
  const studio = new Studio(get('stage'));
  const [{ entries, errors }, initial] = await Promise.all([collect(), load()]);
  if (!entries.length) throw Error('没有可用的模型');
  const writable = import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const subject = select('subject'),
    revision = select('revision'),
    mode = select('view-mode');
  const dialog = get<HTMLDialogElement>('editor'),
    form = dialog.querySelector('form')!;
  const files = get<HTMLInputElement>('files'),
    snap = get<HTMLInputElement>('snapshot');
  const picture = imageControls();
  const motion = motionTools(studio);
  const returnMode = modes.find((m) => m === params.get('mode')) ?? '光照';
  let rows = initial;
  let model =
    entries.find((e) => e.id === params.get('model') || e.name === params.get('model')) ?? entries[0]!;
  let step = 0,
    row: Revision | undefined,
    reference: { row: Revision; index: number } | undefined,
    index = 0,
    live = false;
  let rendering = false,
    request = 0,
    release: (() => void) | undefined;
  let timeout = 0;
  function notify(text: string) {
    get('status').textContent = text;
    get('status').hidden = false;
    clearTimeout(timeout);
    timeout = window.setTimeout(() => (get('status').hidden = true), 3800);
  }
  if (params.has('model') && ![model.name, model.id].includes(params.get('model')!))
    notify('未找到该模型，已打开模型库首项。');
  if (errors.length) notify(errors.join(' · '));
  for (const e of entries) subject.add(new Option(e.name + ' · ' + e.group, e.id));
  for (const m of modes) mode.add(new Option(m));
  for (const v of verdicts) select('decision').add(new Option(v));
  if (!writable) {
    button('create').disabled = true;
    button('create').textContent = '只读 · 本机开发服务可记录';
    button('review').hidden = true;
  }
  let stages: ReturnType<typeof workflow>['sequence'];
  let steps: HTMLButtonElement[];
  function sequence(key?: string | null) {
    const route = workflow({ id: model.id, group: model.group, animated: !!model.motion }, rows, key);
    get('profile').textContent = route.name + '流程';
    stages = route.sequence;
    get('sequence').replaceChildren();
    steps = stages.map((s, i) => {
      const b = document.createElement('button');
      b.innerHTML = '<span></span><b></b><small></small>';
      b.dataset.stage = s[0];
      b.children[0]!.textContent = String(i + 1).padStart(2, '0');
      b.children[1]!.textContent = s[1];
      b.onclick = () => open(i);
      get('sequence').append(b);
      return b;
    });
    const latest = rows.find((r) => r.model === model.id);
    const fallback = latest?.stage;
    return Math.max(
      0,
      stages.findIndex((s) => s[0] === (key || fallback)),
    );
  }
  function url() {
    const q = new URLSearchParams({
      study: 'workshop',
      model: model.id,
      stage: stages[step]![0],
      mode: returnMode,
    });
    if (row) q.set('revision', row.id);
    if (index) q.set('item', String(index));
    if (live) q.set('view', 'live');
    history.replaceState(null, '', '?' + q);
    anchor('back').href = '?' + new URLSearchParams({ model: model.id, mode: returnMode });
  }
  function open(i: number, id?: string | null, item = 0, current = false) {
    step = i;
    const stage = stages[i]!;
    const all = rows.filter((r) => r.model === model.id);
    const history = all.filter((r) => r.stage === stage[0]);
    row = history.find((r) => r.id === id) ?? history[0];
    index = Number.isInteger(item) && row?.files[item] ? item : 0;
    reference = undefined;
    if (!row && stage[0] === 'rig') {
      const body = all.find((r) => r.stage === 'body' && !r.legacy);
      const glb = body?.files.findIndex((f) => /\.glb$/i.test(f.file)) ?? -1;
      if (body && glb >= 0) reference = { row: body, index: glb };
    }
    live = current || !(row || reference);
    document.title = model.name + ' · ' + stage[1] + ' · 建模工坊';
    subject.value = model.id;
    const progress = new Set(all.filter((r) => !r.legacy).map((r) => r.stage)).size;
    get('progress').textContent = progress + ' / ' + stages.length + ' 已留档';
    steps.forEach((b, n) => {
      const latest = all.find((r) => r.stage === stages[n]![0]);
      const status = latest?.legacy
        ? '旧版参考'
        : (latest?.reviews.slice(-1)[0]?.status ?? (latest ? '待评审' : '待制作'));
      b.dataset.status = status;
      b.children[2]!.textContent = status;
      press(b, n === i);
    });
    steps[i]!.scrollIntoView({ block: 'nearest' });
    get('heading').textContent = stage[1];
    get('goal').textContent = stage[2];
    get('need').textContent =
      '可记录' +
      stage[3] +
      '。' +
      (reference ? '可先透视检查上一步的素模，参考文件不计入本阶段。' : '当前模型仅供参考。');
    get('missing').hidden = !!row;
    get('history').hidden = get('comments').hidden = !row;
    button('archive').disabled = !row && !reference;
    button('archive').textContent = reference ? '素模参考' : row?.legacy ? '旧版参考' : '归档产出';
    get('ledger').scrollTop = 0;
    if (row) {
      get('versions').textContent = history.length + ' 版';
      revision.replaceChildren(
        ...history.map((r, n) => new Option('V' + (history.length - n) + '　' + r.title, r.id)),
      );
      revision.value = row.id;
      revision.title = row.title;
      get('date').textContent = shortDate(row.date);
      const status = row.reviews.slice(-1)[0]?.status ?? '待评审';
      get('verdict').textContent = status;
      get('verdict').dataset.status = status;
      get('memo').textContent = row.note;
      const assets = get('assets');
      assets.replaceChildren();
      row.files.forEach((file, n) => {
        const b = document.createElement('button');
        b.title = file.name;
        if (/\.glb$/i.test(file.file)) b.textContent = '3D';
        else {
          const thumb = new Image();
          thumb.src = pathFor(row!, n);
          thumb.alt = '';
          b.append(thumb);
        }
        const name = document.createElement('span');
        name.textContent = file.name;
        b.append(name);
        b.onclick = () => {
          index = n;
          show(false);
        };
        assets.append(b);
      });
      const feedback = get('feedback');
      feedback.textContent = row.reviews.length ? '' : '暂无评审意见';
      for (const review of [...row.reviews].reverse()) {
        const box = document.createElement('article'),
          label = document.createElement('strong'),
          p = document.createElement('p');
        label.dataset.status = review.status;
        label.textContent = review.status + '　' + shortDate(review.date);
        p.textContent = review.note;
        box.append(label, p);
        feedback.append(box);
      }
    }
    show(live);
  }

  async function show(current: boolean) {
    live = current;
    url();
    const token = ++request;
    rendering = false;
    motion.clear();
    release?.();
    release = undefined;
    press(button('live'), live);
    press(button('archive'), !live);
    Array.from(get('assets').children).forEach((b, n) => press(b as HTMLElement, !live && index === n));
    const source = row ?? reference?.row;
    const item = reference?.index ?? index;
    const file = live ? undefined : source?.files[item];
    const label =
      live && model.id === 'keeper'
        ? '当前模型 · 程序动作采样'
        : live && !row
          ? '当前模型 · 仅供参考'
          : !live && reference
            ? '素模参考 · ' + reference.row.title
            : '';
    get('source-label').textContent = label;
    get('source-label').hidden = !label;
    const image = file && !/\.glb$/i.test(file.file);
    get('notice').textContent = '';
    get('picture').hidden = get('image-tools').hidden = !image;
    get('model-tools').hidden = !!image;
    studio.renderer.domElement.hidden = !!image;
    for (const id of ['reset', 'turn', 'play']) button(id).disabled = true;
    if (image) {
      picture(pathFor(source!, item), file.name);
      return;
    }
    let entry = model;
    anchor('file3d').hidden = !file;
    if (file) {
      const url = pathFor(source!, item);
      anchor('file3d').href = url;
      anchor('file3d').download = file.name;
      get('notice').textContent = '正在载入模型…';
      studio.renderer.domElement.hidden = true;
      try {
        const asset = await modelFromFile(url, model);
        if (token !== request) {
          asset.dispose();
          return;
        }
        release = asset.dispose;
        entry = asset.entry;
      } catch {
        if (token === request)
          get('notice').textContent = '模型载入失败，请检查 GLB 是否包含所需的贴图和几何体。';
        return;
      }
    }
    get('notice').textContent = '';
    studio.renderer.domElement.hidden = false;
    const stage = stages[step]![0];
    motion.select(entry, stage === 'rig', token === 1 ? params : undefined);
    mode.value = studio.mode =
      stage === 'surface' ? '纹理' : ['body', 'rig', 'clothes'].includes(stage) ? '白模' : '光照';
    studio.spinning = false;

    press(button('turn'), false);
    button('reset').disabled = button('turn').disabled = false;

    rendering = true;
  }

  subject.onchange = () => {
    model = entries.find((e) => e.id === subject.value)!;
    open(sequence());
  };
  revision.onchange = () => open(step, revision.value);
  button('archive').onclick = () => show(false);
  button('live').onclick = () => show(true);
  button('reset').onclick = () => studio.reset();
  mode.onchange = () => (studio.mode = mode.value as Mode);
  button('turn').onclick = () => press(button('turn'), (studio.spinning = !studio.spinning));

  button('copy').onclick = async () => {
    const link = new URL(location.href);
    if (rendering) motion.bookmark(link.searchParams);
    try {
      await navigator.clipboard.writeText(link.href);
      notify(link.searchParams.has('at') ? '已复制当前动作帧链接' : '已复制当前阶段链接');
    } catch {
      notify(link.href);
    }
  };
  document.addEventListener('keydown', (e) => {
    if (
      dialog.open ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLInputElement ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (e.key === 'ArrowLeft' && step > 0) open(step - 1);
    if (e.key === 'ArrowRight' && step < steps.length - 1) open(step + 1);
    if (e.key.toLowerCase() === 'f' && rendering) studio.reset();
  });
  let reviewing = false;
  function edit(review: boolean) {
    reviewing = review;
    form.reset();
    files.disabled = false;
    get('error').textContent = '';
    get('editor-title').textContent = review ? '写评审' : '记录产出';
    get('note-label').textContent = review ? '评审意见' : '制作说明';
    get('target').textContent = [model.name, stages[step]![1], ...(review ? [row!.title] : [])].join('　/　');
    get<HTMLFieldSetElement>('upload').disabled = get('upload').hidden = review;
    get('judgement').hidden = !review;
    get('capture').hidden = !rendering;
    dialog.showModal();
  }
  snap.onchange = () => (files.disabled = snap.checked);
  button('review').onclick = () => edit(true);
  button('create').onclick = () => edit(false);
  button('cancel').onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (button('submit').disabled) e.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button('submit').disabled) return;
    button('submit').disabled = button('cancel').disabled = true;
    get('error').textContent = '';
    let saved = false;
    try {
      const body = new FormData(form);
      if (!String(body.get('note')).trim()) throw Error('请填写说明或意见。');
      if (reviewing) body.set('revision', row!.id);
      else {
        if (!String(body.get('title')).trim()) throw Error('请填写版本名称。');
        body.set('model', model.id);
        body.set('stage', stages[step]![0]);
        if (snap.checked) {
          const capture = motion.snapshot();
          const blob = await new Promise<Blob | null>((resolve) => capture.toBlob(resolve));
          if (!blob) throw Error('截图失败，请重试。');
          body.set('file', blob, model.name + '-' + studio.mode + '.png');
        }
        const list = body.getAll('file') as File[];
        if (list.length > 12 || list.reduce((n, f) => n + f.size, 0) > maxBytes)
          throw Error('请选择最多 12 件文件，总计不超过 64 MB。');
      }
      const result = await fetch(endpoint, { method: 'POST', headers: { 'X-COH-Workshop': 'append' }, body });
      const data = await result.json();
      if (!result.ok) throw Error(data.error);
      saved = true;
      rows = await load();
      dialog.close();
      open(step, data.id, reviewing ? index : 0);
      notify(reviewing ? '评审已记录' : '已保存新版本');
    } catch (err) {
      if (saved) {
        dialog.close();
        notify('已经保存，请刷新页面查看记录。');
      } else get('error').textContent = err instanceof Error ? err.message : '保存失败，请重试。';
    } finally {
      button('submit').disabled = button('cancel').disabled = false;
    }
  };
  open(
    sequence(params.get('stage')),
    params.get('revision'),
    Number(params.get('item')),
    params.get('view') === 'live',
  );
  let last = performance.now();
  function loop(now: number) {
    if (rendering) motion.draw(Math.min(0.05, (now - last) * 0.001));
    last = now;
    requestAnimationFrame(loop);
  }
  loop(last);
}
