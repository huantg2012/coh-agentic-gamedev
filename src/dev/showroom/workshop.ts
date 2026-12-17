import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { collect, findModel, modelKeywords, resolveModelId, type Exhibit } from './catalog';
import { Studio, modes, type Mode } from './studio';
import { motionTools } from './workshop-motion';
import { workflow, verdicts, maxBytes, type Revision } from './workflow';
import manual from '../../../docs/dev/robot-v2.md?raw';
import { sourceView } from './robot-sources';
import { mainStage, robotMethods, stageRequirements, armorLevels, evidenceOnly, observations, type Grade, approvalBlocked, acceptanceCriteria, inspectionStatus, isAcceptance, structureGrades, robotBookmark, robotCheckPlan, robotPipelines, robotWorkflow } from './robot-workflow';
import { inspectRobot } from './robot-parts';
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

function setupManual() {
  const dialog = get<HTMLDialogElement>('robot-methods');
  // The handbook uses level-two headings followed by plain paragraphs.
  for (const section of manual.split(/^## /m).slice(1)) {
    const [heading, ...paragraphs] = section.trim().split(/\n\n+/);
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = heading!;
    details.append(summary);
    for (const text of paragraphs) {
      const p = document.createElement('p');
      p.textContent = text;
      details.append(p);
    }
    get('methods-body').append(details);
  }
  button('open-methods').onclick = () => dialog.showModal();
  button('close-methods').onclick = () => dialog.close();
}

function displayChecks(pipeline: string | undefined, stage: string, row: Revision | undefined, rows: Revision[], view: (i: number) => void) {
  const plan = robotCheckPlan(pipeline, stage);
  const guide = get<HTMLDetailsElement>('stage-guide');
  guide.hidden = !plan;
  guide.open = false;
  get('stage-inputs').hidden = !plan;
  get('agent-check').hidden = !plan;
  if (!plan) return;
  const line = (label: string, text: string, p: HTMLElement = document.createElement('p')) => {
    const b = document.createElement('b');
    b.textContent = label;
    p.replaceChildren(b, text);
    return p;
  };
  const sequence = robotPipelines[0].sequence;
  const inputs = stageRequirements(stage).inputs;
  const names = sequence.flatMap(([id, name], i) =>
    inputs.some((input) => input === id) ? [String(i + 1).padStart(2, '0') + ' ' + name] : []);
  line('输入', names.length ? names.join('、') : '原始设计图与制作人约束', get('stage-inputs'));
  const methods = robotMethods(stage);
  const caption = document.createElement('summary');
  caption.textContent = '执行方法与核对规范';
  guide.replaceChildren(caption);
  for (const { method: [name, goal, output], checks: [compare, repair, standard] } of methods) {
    const part = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = name;
    part.append(title, line('方法', goal), line('留证', output), line('对照', compare),
      line('标准', standard), line('纠偏', repair));
    guide.append(part);
  }
  const evidenceLink = (entry: HTMLElement, name: string) => {
    if (!row) return;
    const [source, file] = name.split('/');
    const owner = file ? rows.find((r) => r.id === source && r.model === row.model && r.pipeline === pipeline) : row;
    if (!owner) return;
    const i = owner.files.findIndex((f) => f.file === (file ?? source));
    if (i < 0) return;
    const link = document.createElement('button');
    link.textContent = '查看证据 · ' + owner.files[i]!.name;
    link.onclick = () => {
      if (owner === row) return view(i);
      const q = new URLSearchParams({ study: 'workshop', model: owner.model, pipeline: pipeline!,
        stage: owner.stage, revision: owner.id, item: String(i) });
      window.open('?' + q, '_blank', 'noopener');
    };
    entry.append(link);
  };
  const art = evidenceOnly(stage);
  const classification = (item: { grade?: Grade; observation?: string }) =>
    item.grade ? item.grade + ' ' + structureGrades[item.grade] : item.observation;
  const structures = row?.structures;
  const list = get<HTMLDetailsElement>('structure-list');
  list.open = false;
  const gradeSummary = document.createElement('summary');
  gradeSummary.textContent = structures
    ? (art ? '图像证据' : '模型特征') + ' · ' + structures.items.length + ' 项'
    : art ? '图像证据 · 观察记录' : '模型结构来源 · 六类标注';
  list.replaceChildren(gradeSummary);
  if (structures) {
    list.append(line('范围', structures.scope), line('制作', structures.maker));
    list.append(line('原始依据', structures.origin), line('基准稿', structures.upstream.join('、') || '初始分析'));
    const records = (title: string) => {
      const group = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = title;
      group.append(summary);
      list.append(group);
      return group;
    };
    if (structures.prompts?.length) {
      const group = records('生成记录与提示词');
      for (const prompt of structures.prompts)
        group.append(line(prompt.views, prompt.inputs), line('提示词', prompt.prompt));
    }
    if (structures.dimensions?.length) {
      const group = records('参数化尺寸表');
      for (const d of structures.dimensions)
        group.append(line(d.name, d.value + ' ' + d.unit + ' · ' + d.basis), line('驱动', d.drives));
    }
    for (const item of structures.items) {
      const box = document.createElement('article');
      box.dataset.feature = item.id;
      box.append(line(item.id + ' · ' + classification(item), item.location + ' · ' + item.basis),
        line('基准', item.baseline), line('容差依据', item.tolerance));
      if (item.reference) evidenceLink(box, item.reference);
      list.append(box);
    }
    for (const change of structures.changes) list.append(line('变更 ' + change.id, change.reason));
  } else if (art) {
    list.append(line('记录内容', '来源、视角、编号、图中位置与读数范围。原件与分析标注分开保存。'),
      line('观察状态', observations.join('、')), line('使用限制', '生成图属于派生资料。模型特征从 03 起独立定级。'));
  } else {
    for (const [code, label] of Object.entries(structureGrades)) list.append(line(code, label));
  }
  const checks = row?.checks ?? [];
  const status = get('check-status');
  status.textContent = status.dataset.status = (row && inspectionStatus(row)) ?? (row ? structures ? '待核对' : '待标注' : '产出后核对');
  line('对照', plan[0], get('check-compare'));
  line('结构标准', plan[2], get('check-standard'));
  line('有偏差时', plan[1], get('check-repair'));
  const log = get('check-log');
  log.replaceChildren();
  const dual = isAcceptance({ pipeline, stage });
  if (dual) {
    for (const [id, label, track, rule] of acceptanceCriteria) {
      const report = checks.find((c) => c.acceptance?.track === track)?.acceptance;
      const decision = report?.criteria.find((r) => r.id === id)?.outcome ?? '待核对';
      log.append(line(label + ' · ' + decision, rule));
    }
  }
  if (!row) return;
  if (row.inspectionIssues?.length) log.append(line('依据缺口', row.inspectionIssues.join('、')));
  if (!checks.length) {
    log.append(structures ? '等待独立 Agent 核对。' : art ? '本稿缺少图像证据记录。' : '本稿缺少模型特征标注。');
    return;
  }
  const older = document.createElement('details');
  const summary = document.createElement('summary');
  const current = dual ? 2 : 1;
  summary.textContent = '此前的核对记录（' + (checks.length - current) + '）';
  older.append(summary);
  checks.forEach((check, n) => {
    const entry = document.createElement('article');
    entry.append(shortDate(check.date) + ' · ' + check.status, line('核对者', check.reviewer),
      line('依据', check.reference), line('独立初判', check.finding), line('冲突审查', check.conflicts),
      line('跨稿核对', check.continuity));
    if (check.audit) {
      for (const [id, label] of acceptanceCriteria) entry.append(line(label, check.audit[id]));
    }
    if (check.acceptance) {
      if (check.acceptance.layers) {
        for (const key of Object.keys(armorLevels) as (keyof typeof armorLevels)[])
          entry.append(line(armorLevels[key], check.acceptance.layers[key]));
      }
      entry.append(line('方向', check.acceptance.track === 'visual' ? '外观' : '机械'));
      for (const result of check.acceptance.criteria) {
        const criterion = acceptanceCriteria.find(([id]) => id === result.id)!;
        entry.append(line(criterion[1] + ' · ' + result.outcome, result.finding));
      }
    }
    const results = document.createElement('details');
    const label = document.createElement('summary');
    label.textContent = '逐项对照 · ' + check.results.length + ' 项';
    results.append(label);
    for (const r of check.results)
      results.append(line(r.id + ' · ' + classification(r) + ' · ' + r.outcome, r.comparison),
        line('相对上游', r.delta));
    for (const r of check.omissions)
      results.append(line('漏项 ' + r.id + ' · ' + classification(r), r.location + ' · ' + r.basis));
    if (check.omissions.length) label.textContent += '，另有 ' + check.omissions.length + ' 项遗漏';
    entry.append(results, line('处理意见', check.action));
    for (const name of check.evidence) evidenceLink(entry, name);
    (n >= current ? older : log).append(entry);
  });
  if (checks.length > current) log.append(older);
}

async function load(): Promise<Revision[]> {
  const res = await fetch(endpoint, { cache: 'no-store' });
  if (!res.ok) throw Error('无法读取工坊记录');
  const records: Revision[] = await res.json();
  return records.map((r) => {
    if (!/^(grove|rift)-.*-01$/.test(r.id)) return r;
    // The first archive bundled recoloured model renders with some paintings.
    // Identify those exports at display time. Never rewrite a reviewed record.
    const old = { ...r, model: resolveModelId(r.model), legacy: true };
    if (r.stage !== 'concept' || !r.files.some((f) => f.file === 'concept.webp')) return old;
    old.title = r.files.length === 1 ? '模型分色图 · 技术参考' : '旧设计与模型分色图';
    old.note = '旧版分色图由模型画面生成，仅用于检查外轮廓。' + r.note.replace('轮廓推演采用分色剪影。', '');
    old.files = r.files.map((f) => (f.file === 'concept.webp' ? { ...f, name: '模型分色图 · 技术参考' } : f));
    return old;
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
  const { scene, animations } = await new GLTFLoader(manager).loadAsync(target);

  // The production files include three interchangeable inlays. Show exactly
  // one, including when an archived copy is opened independently of the game.
  if (/^(?:(?:fauna|kilns|soundings)\/)?(?:Bearer|Choir)(?:\/|$)/.test(base.id)) {
    const grade = base.id.endsWith('/low') ? 'Low' : base.id.endsWith('/severe') ? 'Severe' : 'Medium';
    for (const tier of ['Low', 'Medium', 'Severe']) {
      const shell = scene.getObjectByName('Crystal' + tier);
      if (shell) shell.visible = grade === tier;
    }
  }
  const animal = base.id.match(/^(?:kilns|soundings)\/(Hound|Loom)(?:\/(low|severe))?$/);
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
  const robot = robotWorkflow(base.id);
  const entry: Exhibit = {
    ...base,
    roots: [scene],
    pitch: robot ? 0.155 : scene.getObjectByName('ArmL') && scene.getObjectByName('ArmR') ? 1.22 : undefined,
    yaw: robot ? 0.37 : undefined,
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
    frame = get('art-window'),
    panels = get('panels'),
    img = get<HTMLImageElement>('art');
  const overlay = get<HTMLImageElement>('overlay-art');
  const compare = get('compare-art');
  const opacity = compare.querySelector('input')!;
  opacity.oninput = () => (overlay.style.opacity = String(opacity.valueAsNumber / 100));
  overlay.onerror = () => (compare.hidden = overlay.hidden = true);
  let scale = 1,
    x = 0,
    y = 0;
  function zoom(next: number) {
    scale = Math.max(1, Math.min(10, next));
    const limit = (v: number, len: number) => Math.max(-len, Math.min(len, v));
    x = limit(x, Math.max(0, (frame.clientWidth * scale - holder.clientWidth) / 2));
    y = limit(y, Math.max(0, (frame.clientHeight * scale - holder.clientHeight) / 2));
    frame.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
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
  function focusPanel(left = 0, right = img.naturalWidth) {
    frame.removeAttribute('style');
    const width = right - left;
    if (left || right !== img.naturalWidth) {
      // The two full-resolution sheets share a viewport, even while zooming.
      frame.style.width = 'min(100%, ' + (100 * width) / img.naturalHeight + 'cqh)';
      frame.style.height = 'min(100%, ' + (100 * img.naturalHeight) / width + 'cqw)';
      frame.style.setProperty('--sheet-width', (100 * img.naturalWidth) / width + '%');
      frame.style.setProperty('--sheet-left', (-100 * left) / width + '%');
    }
    zoom(1);
  }
  return (url: string, file: Revision['files'][number], paired?: string, initialPanel = 0) => {
    panels.hidden = true;
    panels.replaceChildren();
    focusPanel();
    img.alt = file.name;
    img.onload = () => {
      if (!file.panels?.length || holder.hidden) return;
      const columns: typeof file.panels = [['整张', 0, img.naturalWidth], ...file.panels];
      panels.hidden = false;
      const buttons = columns.map(([label], i) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => choose(i);
        panels.append(b);
        return b;
      });
      function choose(i: number) {
        const [, left, right] = columns[i]!;
        focusPanel(left, right);
        buttons.forEach((b, n) => press(b, n === i));
        const link = new URL(location.href);
        if (i) link.searchParams.set('panel', String(i));
        else link.searchParams.delete('panel');
        history.replaceState(null, '', link);
      }
      choose(columns[initialPanel] ? initialPanel : 0);
    };
    img.onerror = () => (get('notice').textContent = '图片载入失败，请检查归档文件。');
    img.src = url;
    compare.hidden = overlay.hidden = !paired;
    opacity.value = overlay.style.opacity = '0';
    if (paired) overlay.src = paired;
    anchor('download').href = url;
    anchor('download').download = file.name;
  };
}

function modelSearch(entries: Exhibit[], choose: (entry: Exhibit) => void) {
  const input = get<HTMLInputElement>('model-search');
  const popup = get('model-popup');
  const list = get('model-results');
  const catalog = entries.map((entry) => {
    const { name, id } = entry;
    return {
      entry,
      names: [name, id].map((s) => s.toLowerCase()),
      text: modelKeywords(entry),
    };
  });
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
    matches = catalog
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
        group.textContent = entry.group;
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
      : '没有找到模型，请换个名称或编号';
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
  return input;
}

export async function workshop() {
  document.body.className = 'workshop';
  document.body.innerHTML = template;
  setupManual();
  const params = new URLSearchParams(location.search);
  const studio = new Studio(get('stage'));
  const [{ entries, errors }, initial] = await Promise.all([collect(), load()]);
  // A robot can enter the workshop before it has a playable model. A later
  // catalog exhibit with the same ID inherits its archive and enables live view.
  const drafts = new Set<Exhibit>();
  const known = new Set(entries.map((entry) => entry.id));
  // Keep the pipeline accessible before the first local robot study is archived.
  const subjects = new Set(initial.map((row) => row.model));
  subjects.add('robot/01');
  for (const model of subjects) {
    if (known.has(model) || !robotWorkflow(model)) continue;
    known.add(model);
    drafts.add({
      id: model,
      name: '机器人 ' + model.slice('robot/'.length),
      group: '角色',
      context: '机器人建模试验',
      source: 'docs/art/workshop',
      roots: [],
    });
  }
  entries.splice(1, 0, ...drafts);
  if (!entries.length) throw Error('没有可用的模型');
  const writable = import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const subject = select('subject'),
    pipelineVersion = select('pipeline-version'),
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
  const requested = findModel(entries, params.get('model') ?? '');
  let model = requested ?? entries[0]!;
  let step = 0,
    row: Revision | undefined,
    reference: { row: Revision; index: number } | undefined,
    index = 0,
    live = false;
  let sources: ReturnType<typeof sourceView> | undefined;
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
  for (const e of entries) subject.add(new Option(e.name + ' · ' + e.group, e.id));
  for (const p of robotPipelines) pipelineVersion.add(new Option(p.version + ' · ' + p.status, p.id));
  for (const m of modes) mode.add(new Option(m));
  for (const v of verdicts) select('decision').add(new Option(v, v));
  if (!writable) {
    button('create').disabled = true;
    button('create').textContent = '只读 · 本机开发服务可记录';
    button('review').hidden = true;
  }
  let stages: ReturnType<typeof workflow>['sequence'];
  let steps: HTMLButtonElement[];
  let pipeline: ReturnType<typeof robotWorkflow>;
  const inPipeline = (r: Revision) => r.pipeline === pipeline?.id;
  const stageOf = (r: Revision) => mainStage(r.pipeline, r.stage);
  const owns = (r: Revision) => r.model === model.id && inPipeline(r);
  function sequence(key?: string | null, version?: string) {
    const route = workflow(
      {
        id: model.id,
        group: model.group,
        animated: !!model.wearable || !!model.motion || (!!model.tick && /^(晶化林床|余烬脊|破膜盆地)/.test(model.context)),
      },
      rows,
      key,
      version,
    );
    get('profile').textContent = route.name + '流程';
    pipeline = route.pipeline;
    get('pipeline').hidden = !pipeline;
    if (pipeline) pipelineVersion.value = pipeline.id;
    get('sources').hidden = drafts.has(model);
    stages = route.sequence;
    get('sequence').replaceChildren();
    get('sequence').style.setProperty('--stage-count', String(stages.length));
    steps = stages.map((s, i) => {
      const b = document.createElement('button');
      b.innerHTML = '<span></span><b></b><small></small>';
      b.dataset.stage = s[0];
      b.children[0]!.textContent = String(i + 1).padStart(2, '0');
      b.children[1]!.textContent = s[1];
      b.title = s[1];
      b.onclick = () => open(i);
      get('sequence').append(b);
      return b;
    });
    const latest = rows.find(owns);
    const fallback = latest ? stageOf(latest) : '';
    const selected = mainStage(pipeline?.id, key || fallback);
    return Math.max(
      0,
      stages.findIndex((s) => s[0] === selected),
    );
  }
  function url() {
    const q = new URLSearchParams({
      study: 'workshop',
      model: model.id,
      stage: stages[step]![0],
      mode: returnMode,
    });
    if (pipeline) q.set('pipeline', pipeline.id);
    if (row) q.set('revision', row.id);
    if (index) q.set('item', String(index));
    if (live) q.set('view', 'live');
    history.replaceState(null, '', '?' + q);
    anchor('explore').hidden = !['station', 'grove', 'kilns', 'soundings'].includes(model.id);
    anchor('explore').href =
      '?' +
      new URLSearchParams({
        study: model.id === 'station' ? 'tide' : model.id,
        stage: stages[step]![0],
        return: q.toString(),
      });
    const back = new URLSearchParams({ mode: returnMode });
    if (!drafts.has(model)) back.set('model', model.id);
    anchor('back').href = '?' + back;
  }
  function open(i: number, id?: string | null, item = 0, current = false) {
    step = i;
    const stage = stages[i]!;
    const sharedLabel = (r: Revision) => (r.stage === 'concept' ? '共用设定' : '共用模型');
    const shared = (r: Revision) => inPipeline(r) && r.model !== model.id && !!r.alsoFor?.includes(model.id);
    // A model-specific study takes precedence over a family reference.
    const own = rows.filter(owns);
    const all = [...own.filter((r) => !r.legacy), ...rows.filter(shared), ...own.filter((r) => r.legacy)];
    const history = all.filter((r) => stageOf(r) === stage[0]);
    row = history.find((r) => r.id === id) ?? history[0];
    index = Number.isInteger(item) && row?.files[item] ? item : 0;
    reference = undefined;
    const draft = drafts.has(model);
    if (!row && draft) {
      // Only the original artwork can be borrowed across pipelines. It never becomes a revision.
      const concept = own.find((r) => ['survey', 'analysis'].includes(r.stage) && !r.legacy) ??
        rows.find((r) => r.model === model.id && r.stage === 'concept' && !r.legacy);
      const image = concept?.files.findIndex((f) => !/\.glb$/i.test(f.file)) ?? -1;
      if (concept && image >= 0) reference = { row: concept, index: image };
    }
    if (!row && stage[0] === 'rig') {
      const body = all.find((r) => r.stage === 'body' && !r.legacy);
      const glb = body?.files.findIndex((f) => /\.glb$/i.test(f.file)) ?? -1;
      if (body && glb >= 0) reference = { row: body, index: glb };
    }
    // Opening the action stage should show today's playable takes. A link
    // to an explicit archived revision must still open that exact file.
    const inspectMotion = stage[0] === 'animation' && !id && !item && (model.takes?.length || model.id === 'keeper');
    live = !draft && (current || !!inspectMotion || !(row || reference));
    document.title = model.name + ' · ' + stage[1] + ' · 建模工坊';
    subject.value = model.id;
    const progress = new Set(own.filter((r) => !r.legacy).map(stageOf));
    const sharedStages = new Set(
      all
        .filter(shared)
        .map(stageOf)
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
      const latest = all.find((r) => stageOf(r) === stages[n]![0]);
      const checked = latest && inspectionStatus(latest);
      const pending = latest?.checks && checked !== '可继续' ? checked ?? (latest.structures ? '待核对' : '待标注') : '待评审';
      const status =
        latest && shared(latest)
          ? sharedLabel(latest)
          : latest?.legacy
            ? '旧版参考'
            : (latest?.reviews.slice(-1)[0]?.status ?? (latest ? pending : '待制作'));
      const unresolved = pending !== '待评审' && !!latest?.reviews.length && !shared(latest);
      b.dataset.status = unresolved ? pending : status;
      b.children[2]!.textContent = unresolved ? pending + '\n' + status : status;
      press(b, n === i);
    });
    steps[i]!.scrollIntoView({ block: 'nearest' });
    get('heading').textContent = stage[1];
    get('goal').textContent = stage[2];
    const viewFile = (n: number) => {
      index = n;
      show(false);
    };
    displayChecks(pipeline?.id, stage[0], row, rows, viewFile);
    get('need-title').textContent = row ? '建议产出' : '尚无产出';
    get('need').textContent = '可记录' + stage[3] + '。' +
      (pipeline ? '' : reference ? '可先透视检查上一步的素模，参考文件不计入本阶段。' : '当前模型仅供参考。');
    get('missing').hidden = !!row && !pipeline;
    get('history').hidden = get('comments').hidden = !row;
    button('archive').disabled = !row && !reference;
    const groupReference = row && shared(row);
    button('review').hidden =
      !writable || !!groupReference || (!!row?.legacy && /^(grove|rift)-/.test(row.id));
    button('archive').textContent = reference
      ? draft ? '原画参考' : '素模参考'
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
        shared(r) || (r.legacy && (model.id === 'station' || /^(grove|rift)-/.test(r.id)));
      const archiveTitle = (r: Revision) => {
        if (r.pipeline !== 'robot-v2') return r.title;
        const name = r.title.replace(/^\d{2}\s*·\s*/, '');
        if (r.stage === 'analysis') return '原画 · ' + name;
        if (r.stage === 'camera') return '机位 · ' + name;
        return name;
      };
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
              (shared(r) ? '共用' : referenceOnly(r) ? '历史' : 'V' + version--) + '　' + archiveTitle(r),
              r.id,
            ),
        ),
      );
      revision.value = row.id;
      revision.title = row.title;
      if (pipeline?.id === 'robot-v2') {
        for (const option of revision.options) option.title = history[option.index]!.title;
      }
      get('date').textContent = shortDate(row.date);
      const status = groupReference
        ? sharedLabel(row)
        : row.legacy && /^(grove|rift)-/.test(row.id)
          ? '旧版参考'
          : (row.reviews.slice(-1)[0]?.status ?? '待评审');
      get('verdict').textContent = status;
      get('verdict').dataset.status = status;
      get('memo').textContent =
        (groupReference ? '本项沿用同一模型的原始记录，评审保存在原条目。' : '') + row.note;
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
        b.onclick = () => viewFile(n);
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
    show(live);
  }

  async function show(current: boolean) {
    live = current;
    const stageInfo = stages[step]!;
    let goal = stageInfo[2];
    if (live && stageInfo[0] === 'animation') {
      if (model.id === 'keeper' && model.source.endsWith('.glb')) {
        goal = '选择动作片段，查看行走、转身和举灯。全身演练供对照第一人称动作，净化点内没有战斗。';
      } else if (model.id === 'hands') {
        goal = '选择「连击」对比四次命中与全部空挥。用 0.25 倍速查看手腕回弹、提灯惯性和横扫经过两个目标的时刻。';
      } else if (model.takes?.length && model.group === '怪物') {
        goal = model.pivots?.length
          ? '切换追逐、三种攻击与左右受击。倒地片段保留落姿，选择「倒地与碎裂」可看完整退场。'
          : '查看受击时的回弹与消散时的收缩。危险区域随群落消失，残余组织只保留短暂的退场动作。';
      }
    }
    get('goal').textContent = goal;
    url();
    const token = ++request;
    rendering = false;
    motion.clear();
    const part = select('robot-part'), bare = button('bare');
    part.onchange = bare.onclick = null;
    part.hidden = bare.hidden = true;
    sources?.dispose();
    sources = undefined;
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
              ? drafts.has(model) ? '原画参考 · 不计入本阶段' : '素模参考 · ' + reference.row.title
              : '';
    get('source-label').textContent = label;
    get('source-label').hidden = !label;
    const image = !!file && !/\.glb$/i.test(file.file);
    get('notice').textContent = '';
    get('picture').hidden = get('image-tools').hidden = !image;
    get('panels').hidden = true;
    get('model-tools').hidden = !!image;
    studio.renderer.domElement.hidden = !!image;
    for (const id of ['reset', 'turn', 'play']) button(id).disabled = true;
    if (!file && drafts.has(model)) {
      get('model-tools').hidden = studio.renderer.domElement.hidden = true;
      get('notice').textContent = '本阶段尚无产出';
      return;
    }
    if (image) {
      const firstImage = source?.files.findIndex((f) => !/\.glb$/i.test(f.file));
      const proofs = source?.structures?.proofs;
      const analysis = source?.pipeline === 'robot-v2' && ['survey', 'analysis'].includes(source.stage) &&
        file.file === proofs?.original && proofs.annotated;
      const pair = analysis ? { revision: source!.id, file: analysis } : item === firstImage ? source?.overlay : undefined;
      const plate = pair && rows.find((r) => r.id === pair.revision && r.model === model.id);
      const slot = plate?.files.findIndex((f) => f.file === pair?.file) ?? -1;
      const paired = plate && slot >= 0 ? pathFor(plate, slot) : undefined;
      if (paired) {
        const frame = source?.stage === 'frame';
        get('compare-base').textContent = analysis ? '原件' : frame ? '内架' : '模型';
        get('compare-reference').textContent = analysis ? '标注' : frame ? '整机' : '原画';
      }
      picture(pathFor(source!, item), file, paired, token === 1 ? Number(params.get('panel')) : 0);
      return;
    }
    let entry = model;
    if (!file && entry.load) {
      get('notice').textContent = '正在载入行装…';
      try { await entry.load(); } catch {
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
    const bookmark = new URLSearchParams(token === 1 ? params : undefined);
    const whiteModel = pipeline?.id === 'robot-v2';
    if ((whiteModel || (pipeline && ['blockout', 'structure', 'binding'].includes(stage))) &&
        !bookmark.has('clip') && !bookmark.has('at')) {
      bookmark.set('at', '0');
    }
    motion.select(entry, stage === 'rig' || stage === 'kinematics', bookmark);
    if (pipeline && (whiteModel || ['structure', 'armor', 'binding'].includes(stage))) {
      inspectRobot(entry, studio, part, bare, bookmark, motion.focusJoints);
    }
    if (whiteModel && !evidenceOnly(stage) && row?.structures) {
      sources = sourceView(entry, studio, row.structures.items, get('source-controls'), mode, (id) => {
        const list = get<HTMLDetailsElement>('structure-list');
        list.open = true;
        for (const box of list.querySelectorAll<HTMLElement>('[data-feature]')) {
          box.classList.toggle('selected', box.dataset.feature === id);
          if (box.dataset.feature === id) box.scrollIntoView({ block: 'nearest' });
        }
      });
    }
    const unpainted = whiteModel || ['body', 'rig', 'clothes'].includes(stage) ||
      (stage === 'blockout' && pipeline);
    studio.angle = -38;
    button('rotate-light').hidden = !whiteModel;
    mode.value = studio.mode = unpainted ? '白模' : stage === 'surface' ? '纹理' : '光照';
    studio.spinning = false;

    press(button('turn'), false);
    button('reset').disabled = button('turn').disabled = false;

    rendering = true;
  }

  function selectModel(entry: Exhibit) {
    if (entry === model) return;
    model = entry;
    open(sequence());
  }
  subject.onchange = () => selectModel(entries[subject.selectedIndex]!);
  pipelineVersion.onchange = () => open(sequence(undefined, pipelineVersion.value));
  const search = modelSearch(entries, selectModel);
  revision.onchange = () => open(step, revision.value);
  button('archive').onclick = () => show(false);
  button('live').onclick = () => show(true);
  button('reset').onclick = () => studio.reset();
  button('rotate-light').onclick = () => {
    sources?.reset();
    if (studio.running) button('play').click();
    studio.spinning = false;
    press(button('turn'), false);
    studio.angle = (studio.angle + 45) % 360;
    mode.value = studio.mode = '白模';
  };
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
      dialog.open || get<HTMLDialogElement>('robot-methods').open ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLInputElement ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (e.key === '/' && !e.isComposing) {
      e.preventDefault();
      search.focus();
    }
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
    get('target').textContent = [model.name, pipeline?.version, stages[step]![1], review && row!.title]
      .filter(Boolean).join('　/　');
    get<HTMLFieldSetElement>('upload').disabled = get('upload').hidden = review;
    get('judgement').hidden = !review;
    const approval = Array.from(select('decision').options).find((o) => o.value === '已通过')!;
    const blocked = !!row && approvalBlocked(row);
    approval.disabled = blocked;
    approval.textContent = blocked ? '已通过（需先完成本阶段核对）' : '已通过';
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
        if (pipeline) body.set('pipeline', pipeline.id);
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
  const requestedRevision = rows.find((r) => r.model === model.id && r.id === params.get('revision'));
  const key = params.get('stage') ?? requestedRevision?.stage;
  const version = robotBookmark(params.get('pipeline'), requestedRevision?.pipeline, params.get('stage'));
  if (robotWorkflow(model.id) && !robotWorkflow(model.id, version)) notify('未找到该流程版本，已打开默认版本。');
  const prior = version === 'robot-v2' && (key === 'analysis' || key === 'camera')
    ? rows.find((r) => r.model === model.id && r.pipeline === version && r.stage === key) : undefined;
  open(
    sequence(key, version),
    params.get('revision') ?? prior?.id,
    Number(params.get('item')),
    params.get('view') === 'live',
  );
  let last = performance.now();
  function loop(now: number) {
    if (rendering) {
      motion.draw(Math.min(0.05, (now - last) * 0.001));
      sources?.draw();
    }
    last = now;
    requestAnimationFrame(loop);
  }
  loop(last);
}
