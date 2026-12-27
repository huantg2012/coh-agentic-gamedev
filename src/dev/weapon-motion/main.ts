import '../showroom/style.css';
import '../showroom/workshop.css';
import './controls.css';
import './studio.css';
import desk from './desk.html?raw';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fieldFile, type ModelBank } from '@/systems/crystal/models';
import { outfitIcon } from '@/systems/outfit/catalog';
import { inRotation, styles } from '@/systems/arsenal/melee';
import { Studio, modes } from '../showroom/studio';
import { floorGrid } from './floor-grid';
import { weaponStudy, type WeaponStudy } from './weapon-study';
import { motionTools } from './player';
import { practiceMode } from './practice';
import { defaultItem, library, strokeVersions, type Item, type Version, type Take } from './library';

const get = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const select = (id: string) => get<HTMLSelectElement>(id);
get('desk').insertAdjacentHTML('beforeend', desk);
const studio = new Studio(get('stage'), floorGrid());
const search = get<HTMLInputElement>('search');
const category = select('category'), progress = select('progress-filter');
const mode = select('view-mode'), copy = get<HTMLButtonElement>('copy');
const params = new URLSearchParams(location.search);
const requested = library.find(w => w.base.id === params.get('weapon'));
const retired = params.get('weapon') === 'baton' ? '警棍' : params.get('weapon') === 'flail' ? '链锤' : undefined;
let current = requested ?? (retired === '警棍' ? library.find(w => w.base.id === 'crowbar') : undefined) ?? defaultItem;
let active: WeaponStudy | undefined, request = 0;
let timer = 0;

function notify(text: string) {
  const status = get('status');
  status.textContent = text;
  status.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => status.hidden = true, 4200);
}

// The motion desk needs no museum, environment, archive or game save.
// Hands loads the selected weapon through the same near kit used in play.
async function loadRig(): Promise<ModelBank> {
  const loader = new GLTFLoader();
  const ids = ['arms', 'lantern'] as const;
  return new Map(await Promise.all(ids.map(async id => {
    const path = fieldFile(id);
    const { scene, animations } = await loader.loadAsync(import.meta.env.BASE_URL + path);
    return [path, { root: scene, clips: animations }] as const;
  })));
}

const buttons = new Map<Item, HTMLButtonElement>();
const versionName = (v: Version) => v.edition ? v.edition.label + ' · ' + v.label : v.label;
function buildLibrary() {
  const nav = get('weapons');
  for (const name of new Set(library.map(w => w.base.type))) category.add(new Option(name, name));
  for (const item of library) {
    const { base, track, combo } = item;
    const button = document.createElement('button');
    button.dataset.weapon = base.id;
    button.title = base.name + ' · ' + base.type + ' · ' + (combo ? '已有三连击' : '三连击待编排');
    if (combo?.edition?.id === 'impact') button.title += '。暂停重击版或蓄势版后，切换棍类武器可对照同一帧。';
    if (combo?.edition?.id === 'cut') button.title += '。暂停后切换刀类武器，可对照同一击的相应时刻。';
    if (combo?.edition?.id === 'turn') button.title += '。暂停转体版或重刺版后，切换矛类武器可对照同一帧。';
    const icon = new Image();
    icon.alt = '';
    icon.src = outfitIcon(base.id);
    const name = document.createElement('b');
    name.textContent = base.name;
    const kind = document.createElement('small');
    kind.textContent = base.type + ' · ' + (combo?.edition?.label ?? track);
    const state = document.createElement('span');
    state.className = 'coverage';
    state.setAttribute('aria-label', combo ? '已有三连击' : '三连击待编排');
    for (const stage of item.stages) {
      const segment = document.createElement('i');
      if (stage != null) segment.className = 'done';
      state.append(segment);
    }
    button.append(icon, name, kind, state);
    button.onclick = () => openItem(item, motion.pausedReview(item));
    nav.append(button);
    buttons.set(item, button);
  }
  const empty = document.createElement('button');
  empty.id = 'empty-results';
  empty.textContent = '没有匹配项 · 清除筛选';
  empty.onclick = () => {
    category.value = progress.value = search.value = '';
    filter();
  };
  nav.append(empty);
  get('library-summary').textContent = '三连击编排　' + library.filter(w => w.combo).length + ' / ' + library.length + '  把';
  function filter() {
    let count = 0;
    const q = search.value.trim().toLowerCase();
    for (const [w, b] of buttons) {
      const { name, id, type, attack } = w.base;
      b.hidden = !!((category.value && type !== category.value) ||
        (progress.value && !!w.combo !== (progress.value === 'ready')) ||
        (q && ![name, id, type, w.track, attack, ...w.versions.map(versionName)].some(t => t.includes(q))));
      if (!b.hidden) count++;
    }
    empty.hidden = count > 0;
    get('result-count').textContent = count + ' / ' + library.length;
  }
  search.oninput = category.onchange = progress.onchange = filter;
  search.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') nav.querySelector<HTMLButtonElement>('button[data-weapon]:not([hidden])')?.click();
    if (e.key === 'Escape' && !search.value) search.blur();
  };
  filter();
}

const stamp = (ms: number) => Number(ms.toFixed(2)) + ' ms';
const angles = Array.from(document.querySelectorAll<HTMLOutputElement>('#live-angles output'));
let selectedStrike = -1;
let eventRows: HTMLButtonElement[] = [];

function changed(version: Version, take: Take, time: number) {
  selectedStrike = -1;
  const style = styles[current.base.id];
  const live = style ? (current.base.type === '锤' ? [6, 7, 8, 9, 10] : [21, 22, 23, 24, 25]).includes(version.draft)
    : inRotation(current.base) && version.draft === 0;
  const scope = live ? '裂隙已采用' : version.draft ? '仅工坊' : '历史对照';
  get('approval').textContent = live && version.status === '动作试作' ? scope : version.status + ' · ' + scope;
  get('approval').classList.toggle('approved', version.status === '已验收');
  get('track').textContent = current.base.type + ' / ' + (version.name ?? (version.strokes ? version.label : current.track));
  get('version-name').textContent = versionName(version);
  get('version-note').textContent = version.note;
  get('version-count').textContent = current.versions.length + ' 个版本';
  get('duration').textContent = stamp(take.seconds * 1000);
  const names = strokeVersions(current, version);
  const approach = take.approachAt(time);
  eventRows = take.strikes.map((s, i) => {
    const row = document.createElement('button');
    const name = document.createElement('b'), at = document.createElement('span'), result = document.createElement('small');
    const speed = document.createElement('small');
    speed.textContent = '末速 ' + approach[i]!.toFixed(2) + ' m/s';
    name.textContent = names[i]?.name ?? current.track;
    at.textContent = stamp(s.at);
    const followThrough = take.cut || take.followAt(i);
    result.textContent = s.point.label + ' · ' + (s.hit ? (followThrough ? '承力 ' : '停顿 ') + stamp(s.hold) : '挥空');
    row.title = s.point.detail;
    row.append(name, at, result, speed);
    row.onclick = () => motion.seek(s.at / 1000);
    return row;
  });
  get('events').replaceChildren(...eventRows);
  // A URL copied from the address bar should also resolve after switching weapon/version.
  const query = new URLSearchParams({ weapon: current.base.id, draft: String(version.draft) });
  motion.bookmark(query);
  query.set('mode', studio.mode);
  history.replaceState(null, '', '?' + query);
}

function frame(index: number, study: WeaponStudy) {
  if (selectedStrike !== index) {
    selectedStrike = index;
    eventRows.forEach((row, i) => row.setAttribute('aria-current', String(i === index)));
    const point = study.takes[select('clip').selectedIndex]!.strikes[index]!.point;
    get('point-name').textContent = point.label;
    get('point-detail').textContent = point.detail;
  }
  const values = [...study.grip.R.angles(), ...study.grip.L.angles()];
  angles.forEach((el, i) => {
    const next = values[i]!.toFixed(1) + '°';
    if (el.value !== next) el.value = next;
  });
}

const motion = motionTools(studio, { changed, frame });
let rig: Promise<ModelBank> | undefined;
const enter = get<HTMLButtonElement>('enter-practice');
let practice: ReturnType<typeof practiceMode> | undefined;

function enterPractice() {
  const before = current;
  const review = new URLSearchParams({ mode: studio.mode });
  if (active) motion.bookmark(review);
  practice = practiceMode(studio, item => void openItem(item), () => {
    practice?.dispose();
    practice = undefined;
    void openItem(current, current === before ? review : undefined);
  });
  void openItem(current);
}
enter.onclick = enterPractice;

async function openItem(item: Item, bookmark = new URLSearchParams()) {
  const token = ++request;
  current = item;
  const { id, name, type, grip, lamp, attack, on_hit, on_miss } = item.base;
  const model = 'outfit/' + id;
  document.title = name + ' · 武器动作工坊';
  get('heading').textContent = name;
  get('track').textContent = type;
  get('approval').textContent = '';
  get<HTMLAnchorElement>('archive').href = './model-showroom.html?' + new URLSearchParams({ study: 'workshop', model, stage: 'animation' });
  get<HTMLAnchorElement>('equipment').href = './equipment.html#' + encodeURIComponent('base:' + id);
  for (const [w, b] of buttons) b.setAttribute('aria-pressed', String(item === w));
  const button = buttons.get(item)!;
  const list = get('weapons');
  if (!button.hidden && list.clientHeight && (button.offsetTop < list.scrollTop ||
    button.offsetTop + button.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = button.offsetTop - (list.clientHeight - button.offsetHeight) / 2;
  }
  get('brief').replaceChildren();
  for (const [label, text] of Object.entries({ 持握: grip, 出手: attack, 命中: on_hit, 挥空: on_miss, 提灯: lamp })) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = text;
    get('brief').append(dt, dd);
  }
  copy.disabled = enter.disabled = true;
  practice?.clear();
  motion.clear();
  selectedStrike = -1;
  active?.dispose();
  active = undefined;
  get('ledger').hidden = get('model-tools').hidden = studio.renderer.domElement.hidden = true;
  get('notice').textContent = '正在装配双臂与武器…';
  studio.spinning = false;
  get('turn').setAttribute('aria-pressed', 'false');
  let next: WeaponStudy | undefined;
  try {
    const bank = await (rig ??= loadRig().catch(error => { rig = undefined; throw error; }));
    if (token !== request) return;
    next = await weaponStudy(item.base, bank);
    if (token !== request) {
      next.dispose();
      return;
    }
    if (practice) {
      practice.equip(next, item);
      active = next;
      get('notice').textContent = '';
      studio.renderer.domElement.hidden = false;
      document.title = name + ' · 体验模式 · 武器动作工坊';
      history.replaceState(null, '', '?' + new URLSearchParams({ weapon: id, practice: '1' }));
      return;
    }
    get('ledger').hidden = get('model-tools').hidden = studio.renderer.domElement.hidden = false;
    mode.value = studio.mode = modes.find(m => m === bookmark.get('mode')) ?? '光照';
    motion.select(next, current, bookmark);
    active = next;
    get('notice').textContent = '';
    copy.disabled = enter.disabled = false;
    if (bookmark.has('draft') && !item.versions.some(v => String(v.draft) === bookmark.get('draft'))) {
      notify('这件武器没有该版本，已打开默认动作。');
    }
  } catch (error) {
    next?.dispose();
    if (token !== request) return;
    console.error(error);
    motion.clear();
    get('ledger').hidden = get('model-tools').hidden = studio.renderer.domElement.hidden = true;
    get('notice').textContent = name + '装配失败，请重新选择或刷新页面。';
  }
}

buildLibrary();
for (const m of modes) mode.add(new Option(m));
mode.onchange = () => studio.mode = modes[mode.selectedIndex]!;
get('turn').onclick = () => get('turn').setAttribute('aria-pressed', String(studio.spinning = !studio.spinning));
get('reset').onclick = motion.resetView;
copy.onclick = async () => {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ weapon: current.base.id, mode: studio.mode }).toString();
  motion.bookmark(url.searchParams);
  try {
    await navigator.clipboard.writeText(url.href);
    notify(url.searchParams.has('at') ? '已复制当前帧链接' : '已复制动作链接');
  } catch {
    notify(url.href);
  }
};
document.addEventListener('keydown', e => {
  if (practice || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.target === search) return;
  if (e.key === '/') {
    e.preventDefault();
    if (document.querySelector('main.focus')) get('expand').click();
    search.focus();
  }
  if (!active || motion.shortcut(e) || e.target instanceof HTMLSelectElement) return;
  if (e.key.toLowerCase() === 'f') motion.resetView();
});

if (!requested && params.has('weapon')) notify((retired ? retired + '已从动作工坊移除' : '未找到武器') + '，已打开' + current.base.name + '。');
if (params.get('practice') === '1') enterPractice();
else void openItem(current, !requested && params.has('weapon') ? new URLSearchParams() : params);
let last = performance.now();
function draw(now: number) {
  const dt = Math.min(0.05, (now - last) * .001);
  if (practice) practice.draw(dt);
  else if (active) motion.draw(dt);
  last = now;
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
