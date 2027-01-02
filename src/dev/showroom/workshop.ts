import { craftDesk } from './craft';
import { lodPicker } from './lod-picker';
import { hasMotionStudy } from '@/arsenal/motion-workshop';
import { outfitBaseId } from '@/systems/outfit/catalog';
import { creatureDetail, geometryLevels, prepareLevels } from '@/systems/crystal/creature-lod';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { categories, collect, findModel, modelKeywords, resolveModelId, type Exhibit } from './catalog';
import { Studio, modes, type Mode } from './studio';
import { motionTools } from './workshop-motion';
import { archiveRevision, workflow, verdicts, maxBytes, type Revision } from './workflow';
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
  const records: Revision[] = await res.json();
  return records.map((record) => {
    const r = archiveRevision(record);
    return r === record ? r : { ...r, model: resolveModelId(r.model) };
  });
}

// Archived models own their resources. Catalog entries share materials and must stay alive.
async function modelFromFile(url: string, base: Exhibit) {
  const manager = new T.LoadingManager();
  const target = new URL(url, location.href).href;
  manager.setURLModifier((src) => {
    if (src === target || /^(blob:|data:)/.test(src)) return src;
    throw Error('GLB 必须内嵌所有资源');
  });
  const gltf = await new GLTFLoader(manager).loadAsync(target);
  await prepareLevels(gltf);
  const { scene, animations } = gltf;

  // The production files include three interchangeable inlays. Show exactly
  // one, including when an archived copy is opened independently of the game.
  if (/^(?:(?:fauna|kilns|soundings)\/)?(?:Bearer|Choir)(?:\/|$)/.test(base.id)) {
    const grade = base.id.endsWith('/low') ? 'Low' : base.id.endsWith('/severe') ? 'Severe' : 'Medium';
    for (const tier of ['Low', 'Medium', 'Severe']) {
      const shell = scene.getObjectByName('Crystal' + tier);
      if (shell) shell.visible = grade === tier;
    }
  }
  const animal = base.id.match(/^(?:(?:fauna|kilns|soundings)\/)?(Hound|Loom)(?:\/(low|severe))?$/);
  if (animal) {
    const [, name, grade = 'medium'] = animal;
    for (const species of ['Hound', 'Loom']) {
      const rig = scene.getObjectByName(species);
      if (rig) rig.visible = species === name;
    }
    scene.traverse((o) => {
      const tier = o.userData.ashGrade ?? o.userData.basinGrade;
      if (tier) o.visible = tier === grade;
    });
  }
  scene.updateMatrixWorld(true);
  const entry: Exhibit = {
    ...base,
    roots: [scene],
    pitch: scene.getObjectByName('ArmL') && scene.getObjectByName('ArmR') ? 1.22 : undefined,
    yaw: base.id.startsWith('titan/') ? base.yaw : undefined,
    nearCamera: undefined,
    previewSeconds: undefined,
    takes: undefined,
    pivots: undefined,
    motion: { root: scene, clips: animations },
    tick: undefined,
  };
  function dispose() {
    const skeletons = new Set<T.Skeleton>();
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      const pair = geometryLevels(o.geometry);
      if (pair) pair.forEach((level) => level.dispose());
      else o.geometry.dispose();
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

function modelType(entry: Exhibit) {
  if (entry.group === '装备' && entry.id.startsWith('hands/')) return '手持组件';
  return entry.workshopType ?? entry.group;
}

function modelFilters(entries: Exhibit[], type: HTMLSelectElement) {
  const current = entries.filter((e) => e.workshopType !== '已归档' && e.workshopType !== '母型');
  if (!current.length) throw Error('没有可用的模型');
  const filters = new Map<string, Exhibit[]>();
  function add(key: string, items: Exhibit[], parent: HTMLElement = type) {
    if (!items.length) return;
    filters.set(key, items);
    parent.append(new Option(`${key || '全部类型'} · ${items.length}`, key));
  }
  add('', current);
  for (const group of categories) {
    const items = current.filter((e) => e.group === group);
    add(group, items);
    if (group !== '装备') continue;
    for (const kind of ['武器', '防具', '污染物', '在研武器', '手持组件'])
      add(kind, items.filter((e) => modelType(e) === kind));
  }
  for (const kind of ['武器', '防具']) {
    const parts = new Map<string, Exhibit[]>();
    for (const e of filters.get(kind) ?? []) {
      const section = e.workshopSection;
      if (!section) continue;
      if (!parts.has(section)) parts.set(section, []);
      parts.get(section)!.push(e);
    }
    if (!parts.size) continue;
    const group = document.createElement('optgroup');
    group.label = kind === '武器' ? '武器类型' : '防具部位';
    for (const [part, items] of parts) add(kind + ' · ' + part, items, group);
    type.append(group);
  }
  type.disabled = false;
  return filters;
}

function modelSearch(entries: Exhibit[], choose: (entry: Exhibit) => void) {
  const input = get<HTMLInputElement>('model-search');
  const popup = get('model-popup');
  const list = get('model-results');
  function index(entry: Exhibit) {
    return {
      entry,
      names: [entry.name, entry.id].map((s) => s.toLowerCase()),
      text: modelKeywords(entry) + ' ' + modelType(entry),
    };
  }
  const catalog = new Map(entries.map((entry) => [entry, index(entry)]));
  let scope: ReturnType<typeof index>[] = [];
  let matches: Exhibit[] = [];
  let active = -1;

  function highlight(index: number) {
    list.children[active]?.setAttribute('aria-selected', 'false');
    active = index;
    const option = list.children[index];
    if (!option) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }
  function close() {
    popup.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    highlight(-1);
    matches = [];
    list.replaceChildren();
  }
  function commit(index: number) {
    const entry = matches[index];
    if (!entry) return;
    input.blur();
    choose(entry);
  }
  function filter() {
    const query = input.value.trim().toLowerCase();
    if (!query) return close();
    const terms = query.split(/\s+/);
    // Prefer the model itself over its parts and matches in shared file paths.
    function rank(names: string[]) {
      if (names.includes(query)) return 0;
      if (names.some((name) => name.startsWith(query))) return 1;
      return names.some((name) => name.includes(query)) ? 2 : 3;
    }
    matches = scope
      .filter(({ text }) => terms.every((term) => text.includes(term)))
      .map(({ entry, names }) => ({ entry, rank: rank(names) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ entry }) => entry);
    list.replaceChildren(
      ...matches.map((entry, i) => {
        const option = document.createElement('div');
        option.id = 'model-match-' + i;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const name = document.createElement('span');
        name.textContent = entry.name;
        const group = document.createElement('small');
        group.textContent = modelType(entry);
        const id = document.createElement('code');
        id.textContent = entry.id;
        option.title = [entry.name, entry.context, entry.source].join(' · ');
        option.append(name, group, id);
        option.onmousedown = (event) => event.preventDefault();
        option.onclick = () => commit(i);
        return option;
      }),
    );
    get('model-count').textContent = matches.length
      ? `找到 ${matches.length} 个模型`
      : '没有找到模型，请更换类型或关键词';
    popup.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    list.scrollTop = 0;
    highlight(matches.length ? 0 : -1);
  }
  input.disabled = false;
  input.oninput = filter;
  input.onblur = () => {
    input.value = '';
    close();
  };
  input.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      input.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commit(active);
    } else if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      highlight((active + delta + matches.length) % matches.length);
    }
  };
  return {
    input,
    scope(items: Exhibit[]) {
      scope = items.map((entry) => catalog.get(entry)!);
      filter();
    },
  };
}

export async function workshop() {
  document.body.className = 'workshop';
  document.body.innerHTML = template;
  const params = new URLSearchParams(location.search);
  const studio = new Studio(get('stage'));
  const [{ entries, errors }, initial] = await Promise.all([collect(), load()]);
  const writable = import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const type = select('model-type'),
    subject = select('subject'),
    revision = select('revision'),
    mode = select('view-mode');
  const dialog = get<HTMLDialogElement>('editor'),
    form = dialog.querySelector('form')!;
  const files = get<HTMLInputElement>('files'),
    snap = get<HTMLInputElement>('snapshot');
  const picture = imageControls();
  const craft = craftDesk(initial, url);
  const motion = motionTools(studio);
  const lod = lodPicker(studio, params, url);
  let hasLiveLevels = false;
  const returnMode = modes.find((m) => m === params.get('mode')) ?? '光照';
  let rows = initial;
  const filters = modelFilters(entries, type);
  const current = filters.get('')!;
  const query = params.get('model') ?? '';
  // Old review links and the motion desk still target the original model by ID.
  const requested = findModel(current, query) ?? findModel(entries, query);
  const key = params.get('type') ?? '';
  const preset = filters.get(key);
  if (preset && (!requested || preset.includes(requested))) type.value = key;
  const scoped = () => filters.get(type.value)!;
  let model = requested ?? scoped()[0]!;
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
  if (params.has('model') && !requested) notify('未找到该模型，已打开模型库首项。');
  if (errors.length) notify(errors.join(' · '));
  const search = modelSearch(current, selectModel);
  function listModels() {
    const items = scoped();
    search.scope(items);
    subject.replaceChildren(
      ...items.map((e) => {
        const label = !type.value || type.value === '装备' ? e.name + ' · ' + modelType(e) : e.name;
        return new Option(label, e.id);
      }),
    );
  }
  listModels();
  if (!current.includes(model)) {
    const reference = new Option(model.name + ' · ' + model.workshopType, model.id);
    reference.hidden = reference.disabled = true;
    subject.prepend(reference);
  }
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
    const route = workflow(
      {
        id: model.id,
        group: model.group,
        workshopKind: model.workshopKind,
        animated:
          !!model.workshopKind ||
          !!model.motion ||
          (!!model.tick && /^(晶化林床|余烬脊|破膜盆地)/.test(model.context)),
      },
      rows,
      key,
    );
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
    const fallback = model.group === '怪物' ? 'concept' : latest?.stage;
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
    if (type.value) q.set('type', type.value);
    if (craft.dialog.open) q.set('craft', craft.page);
    lod.save(q, hasLiveLevels);
    if (rendering && hasLiveLevels) q.set('viewMode', studio.mode);
    if (row) q.set('revision', row.id);
    if (index) q.set('item', String(index));
    // A missing archive temporarily falls back to the actor. Only persist
    // an actual comparison choice, so a first upload can replace the fallback.
    if (live && (row || reference)) q.set('view', 'live');
    history.replaceState(null, '', '?' + q);
    anchor('explore').hidden = !['station', 'grove', 'kilns', 'soundings'].includes(model.id);
    anchor('explore').href =
      '?' +
      new URLSearchParams({
        study: model.id === 'station' ? 'tide' : model.id,
        stage: stages[step]![0],
        return: q.toString(),
      });
    const back = new URLSearchParams({ model: model.id, mode: returnMode });
    lod.save(back, hasLiveLevels);
    anchor('back').href = '?' + back;
  }
  function open(i: number, id?: string | null, item = 0, view?: string | null) {
    step = i;
    const stage = stages[i]!;
    hasLiveLevels = creatureDetail(model.roots).available;
    button('live').textContent = hasLiveLevels ? '当前模型 · LOD' : '当前模型';
    const sharedLabel = (r: Revision) =>
      r.stage === 'concept' ? '共用设定' : r.stage === 'views' ? '共用画稿' : '共用模型';
    const shared = (r: Revision) => r.model !== model.id && !!r.alsoFor?.includes(model.id);
    // A model-specific study takes precedence over a family reference.
    const own = rows.filter((r) => r.model === model.id);
    // A newly baked shared file supersedes older one-grade snapshots.
    // Explicit version links still resolve to the original archive.
    const all =
      model.group === '怪物'
        ? rows
            .filter((r) => r.model === model.id || shared(r))
            .sort((a, b) => Number(!!a.legacy) - Number(!!b.legacy))
        : [...own.filter((r) => !r.legacy), ...rows.filter(shared), ...own.filter((r) => r.legacy)];
    const history = all.filter((r) => r.stage === stage[0]);
    row = history.find((r) => r.id === id) ?? history[0];
    index = Number.isInteger(item) && row?.files[item] ? item : 0;
    reference = undefined;
    if (!row && stage[0] === 'rig') {
      const body = all.find((r) => r.stage === 'body' && !r.legacy);
      const glb = body?.files.findIndex((f) => /\.glb$/i.test(f.file)) ?? -1;
      if (body && glb >= 0) reference = { row: body, index: glb };
    }
    // Opening the action stage should show today's playable takes. A link
    // to an explicit archived revision must still open that exact file.
    const inspectMotion =
      stage[0] === 'animation' && !id && !item && (model.takes?.length || model.id === 'keeper');
    // Pre-archive creature links carried view=live without a revision. New
    // comparison links include the artwork revision and must keep their view.
    const oldPreview =
      !id && !params.has('lod') && model.group === '怪物' && (stage[0] === 'concept' || stage[0] === 'views');
    const inspectFinish = hasLiveLevels && stage[0] === 'review' && !id && !item;
    const current = (view === 'live' && !oldPreview) || !!inspectMotion || inspectFinish || !(row || reference);
    document.title = model.name + ' · ' + stage[1] + ' · 建模工坊';
    subject.value = model.id;
    const progress = new Set(own.filter((r) => !r.legacy).map((r) => r.stage));
    const sharedStages = new Set(
      all
        .filter(shared)
        .map((r) => r.stage)
        .filter((id) => !progress.has(id)),
    );
    get('progress').textContent =
      progress.size +
      sharedStages.size +
      ' / ' +
      stages.length +
      ' 已留档' +
      (sharedStages.size ? '（含共用 ' + sharedStages.size + ' 项）' : '');
    steps.forEach((b, n) => {
      const latest = all.find((r) => r.stage === stages[n]![0]);
      const status =
        latest && shared(latest)
          ? sharedLabel(latest)
          : latest?.legacy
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
    if (stage[0] === 'concept' || stage[0] === 'views')
      get('need').textContent += '\n' + craft.placeholder(stage[0]);
    get('missing').hidden = !!row;
    get('history').hidden = get('comments').hidden = !row;
    button('archive').disabled = !row && !reference;
    const groupReference = row && shared(row);
    const archived = model.workshopType === '已归档';
    button('create').hidden = archived;
    if (archived) get('need').textContent = '此模型已归档，仅供查阅。';
    button('review').hidden =
      archived ||
      !writable ||
      !!groupReference ||
      (!!row?.legacy && /^(grove|rift|titan|kilns|soundings)-/.test(row.id));
    button('archive').textContent = reference
      ? '素模参考'
      : groupReference
        ? sharedLabel(row!)
        : row?.legacy
          ? '旧版参考'
          : '归档产出';
    get('ledger').scrollTop = 0;
    if (row) {
      // The pre-rebuild station is reference material. Count pump-house revisions
      // consistently with the other nine stages, even when a reference is present.
      const referenceOnly = (r: Revision) =>
        shared(r) ||
        (r.legacy && (model.id === 'station' || /^(grove|rift|titan|kilns|soundings)-/.test(r.id)));
      const total = history.filter((r) => !referenceOnly(r)).length;
      get('versions').textContent =
        total +
        ' 版' +
        (history.some(shared) ? ' ＋ 共用' : '') +
        (history.some((r) => r.legacy && referenceOnly(r)) ? ' ＋ 旧版' : '');
      let version = total;
      revision.replaceChildren(
        ...history.map(
          (r) =>
            new Option(
              (shared(r) ? '共用' : referenceOnly(r) ? '历史' : 'V' + version--) + '　' + r.title,
              r.id,
            ),
        ),
      );
      revision.value = row.id;
      revision.title = row.title;
      get('date').textContent = shortDate(row.date);
      const status = groupReference
        ? sharedLabel(row)
        : row.legacy && /^(grove|rift|titan|kilns|soundings)-/.test(row.id)
          ? '旧版参考'
          : (row.reviews.slice(-1)[0]?.status ?? '待评审');
      get('verdict').textContent = status;
      get('verdict').dataset.status = status;
      get('memo').textContent =
        (groupReference ? '本项沿用同一模型的原始记录，评审保存在原条目。' : '') + row.note;
      const parent = all.find((r) => r.id === row!.basedOn);
      const based = anchor('based-on');
      based.hidden = !parent;
      if (parent) {
        based.textContent = '制作依据 · ' + parent.title;
        based.href =
          '?' +
          new URLSearchParams({
            study: 'workshop',
            model: model.id,
            stage: parent.stage,
            revision: parent.id,
            ...(type.value && { type: type.value }),
          });
        based.onclick = (event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          const target = stages.findIndex((stage) => stage[0] === parent.stage);
          if (target < 0) return;
          event.preventDefault();
          open(target, parent.id);
        };
      }
      const project = anchor('source-project');
      project.hidden = !row.project;
      if (row.project) {
        project.href = './docs/art/workshop/' + row.id + '/' + row.project;
        project.download = row.project;
      }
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
          show('archive');
        };
        assets.append(b);
      });
      const feedback = get('feedback');
      feedback.textContent = groupReference
        ? '此处展示共用资料，独立评审请前往原条目。'
        : row.reviews.length
          ? ''
          : '暂无评审意见';
      for (const review of groupReference ? [] : [...row.reviews].reverse()) {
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
    const weaponId = outfitBaseId(model.id.slice('outfit/'.length));
    const weapon = model.workshopKind === 'weapon' && hasMotionStudy(weaponId);
    const link = anchor('attack');
    link.hidden = !weapon;
    if (weapon) link.href = './weapon-motion.html?weapon=' + encodeURIComponent(weaponId);
    else link.removeAttribute('href');
    show(current ? 'live' : 'archive');
  }

  async function show(view: 'live' | 'archive') {
    live = view === 'live';
    const stageInfo = stages[step]!;
    let goal = stageInfo[2];
    const titan = model.id.startsWith('titan/');
    const creatureArt = model.group === '怪物' && (stageInfo[0] === 'concept' || stageInfo[0] === 'views');
    if (creatureArt) {
      goal = live
        ? '当前显示游戏模型。点击左侧的画稿按钮可以返回原图。'
        : stageInfo[0] === 'concept'
          ? '从原画确认体型、色彩和材质，再切到「三视图」核对各个方向的轮廓。'
          : row?.legacy
            ? '这是旧版模型的对照资料。选择新版可以查看造型设计稿。'
            : '依次核对正面、侧面和背面的比例。点击「当前模型」可旋转查看游戏里的造型。';
    }
    if (live && stageInfo[0] === 'animation') {
      if (model.id === 'keeper' && model.source.endsWith('.glb')) {
        goal = '选择动作片段，查看行走、转身和举灯。全身演练供对照第一人称动作，净化点内没有战斗。';
      } else if (model.id === 'hands') {
        goal =
          '选择「连击」对比四次命中与全部空挥。用 0.25 倍速查看手腕回弹、提灯惯性和横扫经过两个目标的时刻。';
      } else if (titan && model.takes?.length) {
        goal = '切换「巡游」和「' + model.takes[0]!.name + '」，观察蓄势、落击和回稳时的姿态。';
      } else if (model.takes?.length && model.group === '怪物') {
        goal = model.pivots?.length
          ? '切换追逐、三种攻击与左右受击。倒地片段保留落姿，选择「倒地与碎裂」可看完整退场。'
          : '查看受击时的回弹与消散时的收缩。危险区域随群落消失，残余组织只保留短暂的退场动作。';
      }
    }
    if (hasLiveLevels && stageInfo[0] === 'review') {
      if (live) goal = '选择细节等级查看模型。打开「左右对照」后，选择要比较的两档，拖动分界线查看同一帧的差异。';
      if (titan) {
        const wake = model.roots[0]?.getObjectByName('巨兽 · 余流');
        if (!live) goal = '归档 GLB 显示巨兽本体。成品投影和实机截图可用来核对轮廓和入场构图。';
        if (wake instanceof T.Mesh) {
          const count = (wake.geometry.index?.count ?? wake.geometry.getAttribute('position').count) / 3;
          goal += '「当前模型」包含游戏额外绘制的 ' + count.toLocaleString('zh-CN') + ' 面尾流特效。';
        }
      }
    }
    get('goal').textContent = goal;
    const token = ++request;
    rendering = false;
    url();
    motion.clear();
    lod.hide();
    release?.();
    release = undefined;
    press(button('live'), live);
    press(button('archive'), !live);
    Array.from(get('assets').children).forEach((b, n) => press(b as HTMLElement, !live && index === n));
    const source = row ?? reference?.row;
    const item = reference?.index ?? index;
    const file = live ? undefined : source?.files[item];
    const label =
      live && model.id === 'keeper' && model.source.endsWith('.glb')
        ? '当前模型 · 泵站正式版'
        : live && (model.id === 'keeper-legacy' || model.id === 'keeper')
          ? '备用模型 · 程序动作采样'
          : live && !row
            ? '当前模型 · 仅供参考'
            : !live && reference
              ? '素模参考 · ' + reference.row.title
              : '';
    const sourceLabel = live && creatureArt && row ? '当前模型 · 造型对照' : label;
    get('source-label').textContent = sourceLabel;
    get('source-label').hidden = !sourceLabel;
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
    if (!file && entry.load) {
      get('notice').textContent = '正在载入行装…';
      try {
        await entry.load();
      } catch {
        if (token === request) get('notice').textContent = '行装载入失败，请重新选择。';
        return;
      }
      if (token !== request) return;
    }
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
    lod.show();
    const savedMode = token === 1 ? modes.find((v) => v === params.get('viewMode')) : undefined;
    mode.value = studio.mode =
      savedMode ??
      (stage === 'surface' ? '纹理' : ['body', 'rig', 'clothes'].includes(stage) ? '白模' : '光照');
    studio.spinning = false;

    press(button('turn'), false);
    button('reset').disabled = button('turn').disabled = false;

    rendering = true;
    url();
  }

  function selectModel(entry: Exhibit) {
    if (entry === model) return;
    subject.querySelector('option[hidden]')?.remove();
    model = entry;
    open(sequence());
  }
  type.onchange = () => {
    listModels();
    if (scoped().includes(model)) {
      subject.value = model.id;
      url();
    } else selectModel(scoped()[0]!);
  };
  subject.onchange = () => selectModel(scoped().find((e) => e.id === subject.value)!);
  revision.onchange = () => open(step, revision.value);
  button('archive').onclick = () => show('archive');
  button('live').onclick = () => show('live');
  button('reset').onclick = motion.resetView;
  mode.onchange = () => {
    studio.mode = mode.value as Mode;
    url();
  };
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
  button('open-craft').onclick = () => craft.open(stages[step]![0]);
  document.addEventListener('keydown', (e) => {
    if (
      dialog.open ||
      craft.dialog.open ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLInputElement ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (e.key === '/' && !e.isComposing) {
      e.preventDefault();
      search.input.focus();
    }
    if (e.key === 'ArrowLeft' && step > 0) open(step - 1);
    if (e.key === 'ArrowRight' && step < steps.length - 1) open(step + 1);
    if (e.key.toLowerCase() === 'f' && rendering) motion.resetView();
  });
  const basis = select('basis');
  const basisNote = get('basis-note');
  function offerSources(review: boolean) {
    const previous = stages[step - 1];
    const choices =
      previous && !review
        ? rows.filter(
            (r) =>
              r.stage === previous[0] &&
              !r.legacy &&
              (r.model === model.id || r.alsoFor?.includes(model.id)),
          )
        : [];
    // The adopted drawing may predate the latest revision. Only link an explicit choice.
    get('basis-field').hidden = basis.disabled = !choices.length;
    basisNote.hidden = true;
    basisNote.textContent = '';
    basis.replaceChildren(new Option('暂不关联', ''));
    if (!previous || !choices.length) return;
    get('basis-label').textContent = '制作依据 · ' + previous[1] + '（可选）';
    let version = choices.filter((r) => r.model === model.id).length;
    for (const r of choices) {
      const label = r.model === model.id ? 'V' + version-- : '共用';
      const choice = new Option(label + '　' + r.title + ' · ' + shortDate(r.date), r.id);
      choice.title = r.id;
      basis.add(choice);
    }
    basis.onchange = () => {
      const source = choices.find((r) => r.id === basis.value);
      basisNote.hidden = !source;
      basisNote.textContent = source ? source.note : '';
    };
  }
  let reviewing = false;
  function edit(review: boolean) {
    reviewing = review;
    form.reset();
    offerSources(review);
    files.disabled = false;
    get('error').textContent = '';
    form.querySelector('textarea')!.placeholder = review ? '' : craft.placeholder(stages[step]![0]);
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
    params.get('view'),
  );
  const handout = params.get('craft');
  if (handout) craft.open(handout);
  let last = performance.now();
  function loop(now: number) {
    if (rendering) motion.draw(Math.min(0.05, (now - last) * 0.001));
    last = now;
    requestAnimationFrame(loop);
  }
  loop(last);
}
