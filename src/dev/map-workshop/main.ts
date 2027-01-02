import type { PropKey } from '../showroom/rift-props';
import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import { isR100DepartureWorld } from '@/generation/world-study/r100-world-selection';
import { linkedWeatherSeed } from '@/generation/world-study/rift-climate';
import { createWeather } from '@/generation/world-study/rift-weather';
import { changeWeather, phaseTime, startAt } from './weather-panel';
import { phaseName } from './generation-timing';
import { conflictPicker } from './patrol-starts';
import { adjustWatch, patrolUnits, unitCentre } from './watch-editor';
import { compareWatches } from './compare-watches';
import { applyPatrolLine } from './patrol-changes';
import { alternateArrival, searchArrival } from './search-arrival';
import { approachRisk, canCompareSeat, type SearchReview, updateArrival } from './search-review';
import { readArchivedMap } from './archive';
import { loadWorkshopMap } from './load';
import { RiftGenerationClient } from '@/generation/rift-generation-client';
import { quantizeFacing4 } from '@/utils/math';
import { metresText } from '@/config/rift-distance';
import { deckRise, groundHeight } from '@/generation/world-study/rift-surface';
import { facilities, editFacility, type Facility } from './facilities';
import { grade as localSlope } from './plan-survey';
import { approachPoint, habitatAim } from './survey';
import { facilityRoutes } from './facility-route';
import { mountPlayback, playback, type Playback } from './rehearsal-view';
import { firstContact, watchFromEvent } from './patrol-preview';
import { bridgeView } from './vantage';
import { openTrial } from './trial';
import { reviewVisit, walkthroughs } from './walkthrough';
import { mountVisit } from './walkthrough-view';
import { routeGuide, stationGuide, type RouteGuide } from './route-guide';
import type { RiftGenerationWire } from '@/generation/rift-generation-protocol';
import type { Vector2 } from '@/types/game-types';
import {
  cell,
  center,
  distance,
  inside,
  isEnemy,
  placeRocks,
  snapColony,
  type Field,
  type Pin,
  type Source,
} from './model';
import { earlyPreview, pinLimit, readDraft, serialize, sourceOf } from './draft';
import {
  inspect,
  newId,
  regenerateRelief,
  relief,
  scatter,
  stamp,
  type Brush,
  type Inspection,
} from './terrain';
import { weatherEntry, weatherSpots, type WeatherSpot } from './weather-spots';
import { nearby, Plan, visible, type Layers, type PlanOverlays } from './plan';
import {
  brushes,
  choices,
  el,
  initial,
  initialLayers,
  legend,
  panelHTML,
  receipt,
  type PanelState,
  type Stage,
  type Tool,
} from './panel';
import type { createPreview } from './preview';

const button = (id: string) => el<HTMLButtonElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const canvas = el<HTMLCanvasElement>('map'),
  plan = new Plan(canvas);
const world = select('world'),
  grade = select('grade'),
  seed = el<HTMLInputElement>('seed');
const worlds = R100_NATIVE_WORLDS.filter(isR100DepartureWorld);
for (const w of worlds) world.add(new Option(w.label, w.id));
const args = new URLSearchParams(location.search);
world.value = args.get('world') ?? 'crystal-fibre';
grade.value = args.get('grade') ?? 'low';
seed.value = args.get('seed') ?? '156';

const state: PanelState = {
  stage: 'plan',
  tool: 'pan',
  layers: initialLayers('plan'),
  radius: 64,
  strength: 10,
  amplitude: 75,
  kind: 'cover',
  name: '掩体',
  count: 5,
  replay: 4,
  model: false,
  comparing: false,
  facilityId: 'bridge',
  sightLayer: 0,
  trace: [],
  analysis: 'routes',
  post: 0,
  itinerary: 'main',
  way: 'ground',
  tick: 0,
  routeChoice: -1,
};
const client = new RiftGenerationClient();
// Reuse module load time while a designer edits the next seed or picks a world.
// The very first generation still works on a cold worker.
let releaseIdle: (() => void) | undefined;
el('source').addEventListener('input', () => {
  if (!request) releaseIdle = client.prewarm();
});
let trialSource: RiftGenerationWire | undefined;
let request: AbortController | undefined;
let archived = false;
let base: Field, draft: Field, check: Inspection;
// A browser download request can be cancelled after the link is clicked.
// Track the exact immutable version, including after undo or redo.
const saved = new WeakSet<Field>();
const requestedDownloads = new WeakSet<Field>();
let preview: ReturnType<typeof createPreview> | undefined;
let loadingPreview = false;
let stopPlayback: (() => void) | undefined;
let routeView: Playback | undefined;
let trackPatrol = false;
let focus: Facility | undefined;
let pendingProp: PropKey | undefined;
function inspectProp(fallback = false) {
  if (!pendingProp || !preview || !state.model || state.stage !== 'static') return;
  if (!fallback && !preview.hasScenery() && !sceneryButton.hidden) {
    if (!loadingScenery) sceneryButton.click();
    return;
  }
  const key = pendingProp;
  pendingProp = undefined;
  const at = preview.focusProp(key);
  const control = document.querySelector<HTMLButtonElement>('[data-prop="'+key+'"]');
  if (!at) {
    notice('当前布景里没有找到这件地物。');
    return;
  }
  const hint = at.count > 1 ? ' · 再点近看切换' : '';
  el('readout').textContent = (control?.parentElement?.querySelector('b')?.textContent ?? '地物') + '  ' +
    at.index + ' / ' + at.count + '　X ' + at.x + '　Y ' + at.y + hint;
  control?.focus({preventScroll:true});
  el('preview').scrollIntoView({block:'nearest'});
}
let weatherSpot: WeatherSpot | undefined;
let weatherLamp = true;
const past: Field[] = [],
  future: Field[] = [];
let selected = '',
  hover: Vector2 | undefined,
  pending: Vector2 | undefined;
let drag: { x: number; y: number; last: Vector2; drawing?: Field } | undefined;
let noteTimer = 0,
  issue = 0;
function notice(text: string) {
  clearTimeout(noteTimer);
  el('notice').textContent = text;
  el('notice').hidden = false;
  noteTimer = window.setTimeout(() => (el('notice').hidden = true), 5000);
}
const shown = () => (state.comparing ? base : draft);
const unsaved = () => draft && !saved.has(draft);
const awaitingDownload = () => unsaved() && requestedDownloads.has(draft);

const approaching = () =>
  state.stage === 'enemies' && (!state.model || !!state.routeEye) && !state.comparing && !!state.searchReview?.approach;
const step = () => (state.comparing && !state.model ? state.replay : 4);
const layers = (): Layers =>
  state.comparing
    ? {
        ...initialLayers('plan'),
        objects: step() >= 3,
        enemies: step() === 4,
        blocks: step() === 0,
        access: false,
        route: true,
        main: step() === 4 && !!base.surface,
        detour: step() === 4 && !!base.surface,
      }
    : approaching()
      ? { ...state.layers, main: false, detour: false, route: false, enemies: false, structures: true }
      : state.layers;
function draw() {
  if (!draft || state.model) return;
  const f = drag?.drawing ?? shown();
  const guide = pending ?? (state.tool === 'end' ? f.pins.find((p) => p.id === selected) : undefined);
  const frame = step() < 4 ? { ...f, land: step() === 0 ? f.record.blocks : f.record.core } : f;
  const enemies = state.stage === 'enemies' && !state.comparing;
  const overlays: PlanOverlays = {
    editGroup: enemies && !approaching() ? state.editGroup : undefined,
    changes: enemies && !approaching() && state.compareWatches,
    arrival: state.searchReview?.arrival,
    search:
      enemies && state.searchReview?.index !== undefined
        ? f.record.searchReview?.[state.searchReview.index]
        : undefined,
  };
  const active = !state.comparing && state.stage === 'survey';
  if (active && state.analysis === 'walk') {
    overlays.visit = walkthroughs.get(f);
  } else if (approaching() || (active && state.analysis === 'pace')) {
    overlays.playback = playback(f, state, check);
  } else if (active && state.analysis === 'watch') {
    overlays.watch = bridgeView(f, check);
    overlays.post = state.post;
  } else if (active && state.analysis === 'routes' && state.routeChoice >= 0) {
    const pick = facilities(f).find((p) => p.id === state.facilityId);
    if (pick) overlays.via = facilityRoutes(f, check, pick)[state.routeChoice];
  }
  const zoom = plan.zoomPercent + '%';
  if (el('zoom-value').textContent !== zoom) el('zoom-value').textContent = zoom;
  plan.draw(
    frame,
    check,
    layers(),
    hover,
    !state.comparing && brushes.includes(state.tool as Brush) ? state.radius : 0,
    selected,
    guide,
    step(),
    !state.comparing && (state.stage === 'survey' || state.stage === 'static') ? state.facilityId : '',
    active && state.analysis === 'ray' ? state.trace : [],
    overlays,
  );
}

const sceneryButton = button('scenery');
let loadingScenery = false;
function sceneryState() {
  const available = import.meta.env.DEV && state.model && draft && trialSource &&
    (weatherSpot || routeView || state.siteStyle === 'field');
  if (!available) preview?.setScenery();
  sceneryButton.hidden = !available;
  sceneryButton.disabled = loadingScenery || !preview;
  sceneryButton.textContent = loadingScenery ? '正在布景…' : '实景布置';
  sceneryButton.setAttribute('aria-pressed', String(!!preview?.hasScenery()));
}

sceneryButton.onclick = async () => {
  if (!import.meta.env.DEV || !trialSource || !preview || request || loadingScenery || sceneryButton.hidden) return;
  if (preview.hasScenery()) {
    preview.setScenery();
    sceneryState();
    return;
  }
  loadingScenery = true;
  sceneryState();
  const target = preview, field = shown(), source = trialSource;
  try {
    const [module] = await Promise.all([
      import('./scenery'),
      new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    ]);
    if (request || sceneryButton.hidden || preview !== target || shown() !== field || source !== trialSource) return;
    target.setScenery(module.buildScenery(source, JSON.stringify(serialize(field))));
    if (pendingProp) inspectProp();
    else notice('已加载试玩地貌和地标。切回全图后可检查通行边界。');
  } catch (error) {
    // Even an invalid placement can be inspected and moved in the plan.
    if (pendingProp === 'looseCover') inspectProp(true);
    pendingProp = undefined;
    notice('未能加载试玩布景，仍可使用原沙盘。' + (error instanceof Error ? error.message : String(error)));
  } finally {
    loadingScenery = false;
    sceneryState();
  }
};

async function showModel() {
  if (!draft || !state.model || loadingPreview) return;
  loadingPreview = true;
  try {
    if (!preview) {
      const { createPreview } = await import('./preview');
      if (!state.model) return;
      preview = createPreview(el('preview'), () => stopPlayback?.());
    }
    const cutaway = state.siteStyle === 'cut' ? state.facilityId : undefined;
    preview.showLamp(weatherLamp);
    preview.update(shown(), weatherSpot, state.siteStyle === 'field', cutaway);
    if (routeView) preview.seekRoute(shown(), routeView, trackPatrol);
    sceneryState();
    if (pendingProp) inspectProp();
    else if (focus) {
      preview.focus(focus);
      focus = undefined;
    }
  } catch (error) {
    preview?.dispose();
    preview = undefined;
    el('preview').replaceChildren();
    state.model = false;
    refresh();
    notice('三维沙盘需要 WebGL 2。平面图仍可编辑。' + String(error));
  } finally {
    loadingPreview = false;
  }
}

function hint() {
  if (state.comparing) return;
  const { tool, kind, model, stage } = state;
  let msg = '';
  if (state.routeEye) msg = '拖动镜头会暂停播放。沿时间轴移动时恢复当前跟随方式。';
  else if (model) msg = '拖动查看不同角度，点「看全图」复位。';
  else if (stage === 'weather') msg = '切到三维沙盘预览天气。';
  else if (tool === 'sight')
    msg =
      '点击' +
      (state.sightLayer ? '桥面' : '地面') +
      '选取' +
      (state.trace.length === 1 ? '目标 B' : '观察点 A') +
      '，按 Esc 清除。';
  else if (tool === 'facility') msg = '点击地图移动所选设施。点击「平面定位」结束移动。';
  else if (tool === 'pan') msg = '拖动平移，用 − 和 + 缩放。鼠标悬停可查看点位。';
  else if (tool === 'add')
    msg =
      kind === 'patrol'
        ? pending
          ? '再点一处设置巡逻终点。按 Esc 取消。'
          : '依次点击巡逻起点和终点。'
        : '点击地面放置' + state.name + '。';
  else if (tool === 'remove') msg = '点击要移除的点位。';
  else if (tool === 'move' || tool === 'rock' || tool === 'end') {
    msg = selected
      ? '点击新位置，按 Esc 取消。'
      : tool === 'end'
        ? '点击巡逻起点，再指定新终点。'
        : tool === 'rock'
          ? '点击岩体，再指定新位置。'
          : '点击点位，再指定新位置。';
  } else if (tool === 'spawn' || tool === 'exit') msg = '点击地面调整位置。';
  else msg = '按住左键绘制。半径和高度均为世界像素。';
  el('hint').textContent = msg;
}
function clearSelection() {
  selected = '';
  pending = hover = drag = undefined;
}
function refresh() {
  stopPlayback?.();
  stopPlayback = undefined;
  if (!draft) return;
  const f = shown();
  // After undo or redo the arrival needs the new inspection. Never replay
  // a path or an alternate search point from the previous draft.
  if (state.searchReview && state.stage === 'enemies' && (!state.model || state.routeEye) && !state.comparing) {
    const { index } = state.searchReview;
    const row = index === undefined ? undefined : f.record.searchReview?.[index];
    const arrival = row ? searchArrival(f, check, row) : undefined;
    updateArrival(state.searchReview, arrival);
  }
  const pace = state.stage === 'survey' && state.analysis === 'pace';
  routeView = state.routeEye && state.model && !state.comparing && (pace || approaching())
    ? playback(f, state, check) : undefined;
  if (state.routeEye && !routeView && !state.comparing) state.model = false;
  const model = state.model;
  state.routeEye = !!routeView;
  if (!routeView) {
    trackPatrol = false;
    preview?.leaveRoute();
  }
  if (!model || routeView || (state.stage !== 'static' && state.stage !== 'survey')) {
    state.siteStyle = undefined;
    focus = undefined;
  } else if (!f.weather.cycle) {
    // Earlier maps can still frame a facility without the weather controls.
    state.siteStyle = undefined;
  }
  if (!state.model || state.stage !== 'static') pendingProp = undefined;
  if (state.siteStyle === 'cut') {
    const selected = facilities(f).find(p => p.id === state.facilityId);
    if (state.comparing || selected?.type !== 'building' || selected.hidden) state.siteStyle = 'plan';
  }
  canvas.hidden = model;
  el('preview').hidden = !model;
  button('eye').hidden = !model || !!routeView;
  el('map-zoom').hidden = model;
  for (const [id, active] of [
    ['plan', !model],
    ['model', model],
    ['compare', state.comparing],
  ] as const)
    button(id).setAttribute('aria-pressed', String(active));
  button('compare').textContent = state.comparing ? '返回草案' : '对照底图';
  button('undo').disabled = !past.length || state.comparing;
  button('redo').disabled = !future.length || state.comparing;
  button('save').disabled = !!request;
  const overlapping = !state.comparing && check.patrolConflicts.size > 0;
  button('trial').disabled = state.comparing || !f.surface || overlapping;
  button('trial').title = overlapping ? '请在检查面板错开巡逻起点后再试玩。' : '';
  button('trial').textContent = !f.surface
    ? '历史底图 · 仅支持编辑'
    : import.meta.env.DEV
      ? '第一人称试玩'
      : '第一人称试玩（仅开发版）';
  for (const tab of document.querySelectorAll<HTMLElement>('[data-stage]')) {
    if (tab.dataset.stage === state.stage) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
  }
  const title =
    worlds.find((w) => w.id === f.world)!.label +
    ' · ' +
    { low: '低', medium: '中', severe: '重' }[f.grade] +
    '污染';
  el('summary').innerHTML =
    '<h2>' +
    title +
    '</h2><small>种子 ' +
    f.seed +
    ' · <span>' +
    f.cols +
    ' × ' +
    f.rows +
    ' 格</span> · <span>每格 ' +
    f.unit +
    ' 像素</span></small>';
  el('download-check').hidden = !awaitingDownload();
  const exportStatus = awaitingDownload() ? '下载待确认' : unsaved() ? '尚未导出' : '已保存';
  const early = earlyPreview(f);
  el('stamp').textContent = !f.surface
    ? '历史底图　/　修订 14'
    : state.comparing
      ? early
        ? '修订 ' + f.record.revision + ' 早期预览　/　只读'
        : '正式底图　/　只读'
      : draft === base
        ? f.record.revision === 15
          ? '修订 15 底图　/　可编辑'
          : archived ? '验收底图　/　可编辑' : '正式生成　/　可编辑'
        : (early ? '修订 ' + f.record.revision + ' 早期预览' : '独立草案') + '　/　' + exportStatus;
  el('legend').innerHTML = step() < 2 ? '' : legend(layers(), model);
  el('panel').innerHTML = panelHTML(f, state, check);
  const locations = document.querySelector<HTMLSelectElement>('#front-location');
  // A read-only comparison has no picker. Resolve the same viewpoint on
  // the displayed surface so a moved room never lends the base its roof.
  if (locations || (weatherSpot && document.getElementById('front-base'))) {
    const available = weatherSpots(f, check);
    weatherSpot = available.find((place) => place.id === weatherSpot?.id);
    if (locations) {
      for (const place of available) locations.add(new Option(place.name, place.id));
      locations.value = weatherSpot?.id ?? '';
      locations.disabled = !available.length;
    }
  } else weatherSpot = undefined;
  if (weatherSpot?.layer !== undefined) {
    const lamp = document.createElement('button');
    lamp.id = 'front-lamp';
    lamp.title = '切换开场提灯，只影响预览。试玩时始终持灯。';
    lamp.setAttribute('aria-label', '预览开场提灯');
    const mark = () => {
      lamp.setAttribute('aria-pressed', String(weatherLamp));
      lamp.textContent = weatherLamp ? '预览提灯 · 亮' : '预览提灯 · 灭';
    };
    mark();
    lamp.onclick = () => {
      weatherLamp = !weatherLamp;
      preview?.showLamp(weatherLamp);
      mark();
    };
    el('front-exposure').after(lamp);
  } else weatherLamp = true;
  // On a phone the summary is directly below the canvas. Put the action
  // for the visible viewpoint before the generic trial at the draft spawn.
  const localTrial = import.meta.env.DEV && !!locations && weatherSpot?.layer !== undefined;
  button('trial').classList.toggle('primary', !localTrial);
  if (weatherSpot && locations && import.meta.env.DEV) button('trial').textContent = '从草案出生点试玩';
  if (localTrial) {
    el('summary').insertAdjacentHTML('beforeend',
      '<div id="front-start"><button id="trial-weather" class="primary row" disabled>从这里按当前天气试玩</button>' +
      '<small>临时换起点，开场进度取最近的整百分比。巡逻从头开始，草案不变。</small></div>',
    );
    button('trial-weather').onclick = () => {
      if (weatherSpot) startTrial({ spot: weatherSpot });
    };
  }
  el('legend').hidden = !!weatherSpot || !!routeView || state.siteStyle === 'field';
  const walk = !state.comparing && walkthroughs.get(f);
  const reviewing = state.stage === 'survey' && state.analysis === 'walk';
  const backToWalk = button('walk-inspect');
  backToWalk.hidden = true;
  backToWalk.onclick = null;
  const lastWalk = button('last-walk');
  lastWalk.hidden = !walk;
  if (walk) {
    lastWalk.textContent =
      '上次试走　' + metresText(walk.length) + (reviewing ? '　·　回看中' : '　·　查看轨迹');
    lastWalk.setAttribute('aria-pressed', String(reviewing));
    if (reviewing && !model) {
      mountVisit(walk, f, draw, (p) => {
        if (walk.selected !== undefined) plan.fit();
        plan.locate(p, f, walk.selected === undefined ? 2.2 : 4);
        draw();
      });
    }
  }
  if (routeView || approaching() || (!model && !state.comparing && pace)) {
    const session = routeView ?? playback(f, state, check);
    if (session) {
      const render = () => {
        if (routeView) preview?.seekRoute(f, session, trackPatrol);
        else draw();
      };
      const follow = document.getElementById('track-guard');
      if (follow) follow.onclick = () => {
        stopPlayback?.();
        trackPatrol = !trackPatrol;
        render();
      };
      stopPlayback = mountPlayback(session, f, state, render, (p) => {
        if (!routeView) {
          plan.locate(p, f, 2.4);
          clearPlanReading();
        }
      });
    }
  }
  hint();
  el('checks').hidden = step() < 4;
  const total = check.invalid.size + check.floating + check.issues.length;
  const status = check.route.length ? '出生点可达撤离点' : '撤离路线中断';
  el('checks').innerHTML =
    '<strong class="' +
    (total ? 'warning' : '') +
    '">' +
    status +
    (total ? ' · ' + total + ' 处需检查' : '') +
    '</strong>' +
    '<p class="note">高程 ' +
    check.min.toFixed(0) +
    ' 至 ' +
    check.max.toFixed(0) +
    ' 世界像素' +
    (check.upper ? ' · 桥面可达 ' + check.upper + ' 格' : '') +
    (total
      ? '。平面图用红圈标出异常点位。' +
        (check.patrolConflicts.size
          ? '有 ' + check.patrolConflicts.size + ' 名巡逻守卫与其他守卫在同一格出发，请错开起点。'
          : '') +
        (check.floating ? '另有 ' + check.floating + ' 个岩体中心悬空。' : '')
      : '') +
    '</p>' +
    '<p class="note">工坊按 20 × 20 的身体检查路径和站位。相邻地格高差超过 5 时无法通行。群落按 32 × 32 的网格对齐。试玩时还会复核翻找位置。</p>';
  if (overlapping) {
    el('checks').append(conflictPicker(f, check.patrolConflicts, (p) => {
      selectStage('enemies', draft);
      state.editGroup = undefined;
      state.searchReview = undefined;
      state.compareWatches = false;
      state.tool = 'move';
      state.layers.enemies = true;
      view(false);
      selected = p.id;
      plan.locate(p, draft, 3);
      hint();
      draw();
      canvas.scrollIntoView({ block: 'nearest' });
    }));
  }
  if (total) {
    const locate = document.createElement('button');
    locate.textContent = '定位问题';
    locate.className = 'row';
    locate.onclick = () => {
      const points = [
        ...check.issues,
        ...f.pins.filter((p) => check.invalid.has(p.id)),
        ...f.meshes
          .filter((m) => m.spec.blocking && !f.land[cell(f, m.spec)])
          .map((m) => ({ ...m.spec, name: '岩体 ' + m.spec.id })),
      ];
      const p = points[issue++ % points.length]!;
      state.layers.structures = state.layers.enemies = state.layers.objects = state.layers.access = true;
      view(false);
      plan.locate(p, f, 2.2);
      draw();
      notice(p.name + '　X ' + p.x + '　Y ' + p.y);
    };
    el('checks').append(locate);
  }
  delete el('readout').dataset.point;
  el('readout').textContent = model ? '三维示意 · 等比例高度' : '俯视 · 世界像素';
  if (matchMedia('(pointer: coarse)').matches) {
    const gestures = state.tool === 'pan' || state.comparing ? '拖动平移　− / + 缩放' : '点按使用工具';
    el('help').textContent = model ? '拖动旋转　双指缩放' : gestures;
  } else el('help').textContent = model ? '左键旋转　右键平移　滚轮缩放' : '右键平移　滚轮缩放　Esc 取消';
  if (state.siteStyle) el('readout').textContent = state.siteStyle === 'field'
    ? '设施近景 · 场景光照' : '设施近景 · 测绘标记';
  if (state.siteStyle === 'cut') el('readout').textContent = '屋内剖视 · 亮框内可避雨';
  if (routeView) {
    el('readout').textContent = '沿线视角 · 未警戒巡逻';
    el('help').textContent = '拖动转头　时间轴切换位置';
  }
  if (weatherSpot) {
    el('readout').textContent = weatherSpot.name;
    el('help').textContent = '拖动转头　看全图退出定点观察';
  }
  sceneryState();
  if (model) void showModel();
  else draw();
}
function rehearsalSite(f: Field) {
  const list = facilities(f).filter((q) => q.type !== 'supply' && !q.hidden);
  return list.find((q) => q.id === state.facilityId) ?? list[0];
}
function rehearsalLayers() {
  state.layers.structures = state.layers.districts = true;
  state.layers.main = state.layers.detour = state.layers.enemies = state.layers.route = false;
}
function display(f: Field, incident?: URLSearchParams) {
  clearSelection();
  if (state.layers.access) plan.invalidate();
  issue = 0;
  state.routeChoice = -1;
  state.post = 0;
  state.tick = 0;
  state.watchGroup = undefined;
  state.way = 'ground';
  state.trace = [];
  state.sightLayer = 0;
  draft = f;
  // Undo/redo can remove a room while its route is selected. If no sites
  // remain, retain the hidden id so the static editor can restore it.
  if (state.stage === 'survey' && state.analysis === 'pace' && !state.comparing) {
    state.facilityId = rehearsalSite(f)?.id ?? state.facilityId;
  }
  if (state.analysis === 'walk' && !walkthroughs.has(f)) state.analysis = 'routes';
  check = inspect(shown());
  if (incident) {
    const byWatch = !incident.has('contact') && incident.has('patrol');
    const way = byWatch ? 'ground' : incident.get('way');
    const book = playback(f, state, check)?.book;
    const route = book?.options.find((o) => o.way === way);
    const place = !byWatch && !incident.has('contact');
    if (place && route) state.way = route.way;
    const found = !place && book && route && (byWatch
      ? watchFromEvent(route.journey, book, incident.get('patrol'))
      : firstContact(route.journey, book, incident.get('contact')));
    if (found && route) {
      state.way = route.way;
      state.watchGroup = found.group;
      state.tick = found.tick;
    } else if (place && book?.direct && incident.has('frame')) {
      // A plate can select a sample, but only from our regenerated route.
      const frame = incident.get('frame')!;
      if (/^(0|[1-9]\d{0,4})$/.test(frame) && Number(frame) < book.direct.frames.length)
        state.tick = Number(frame);
    }
  }
  refresh();
}
function commit(f: Field) {
  if (state.comparing || draft === f) return;
  past.push(draft);
  if (past.length > 32) past.shift();
  future.length = 0;
  display(f);
}
function restoreStep(redo: boolean) {
  if (!draft || request || state.comparing) return;
  const stack = redo ? future : past,
    next = stack.pop();
  if (next) {
    (redo ? past : future).push(draft);
    display(next);
  }
}

async function generate(source: Source, imported?: ReturnType<typeof readDraft>) {
  if (unsaved()) {
    const status = awaitingDownload() ? '还未确认草案已下载到本机。' : '当前草案尚未导出。';
    if (!confirm(status + '继续会替换草案和撤销记录，确定继续吗？')) return;
  }
  // Cancelled generation returns to the same sample.
  stopPlayback?.();
  request?.abort();
  const ticket = (request = new AbortController());
  el('waiting').hidden = false;
  el('cancel').hidden = false;
  const waiting = el('waiting').querySelector('span')!;
  const start = performance.now();
  let current = '正在加载生成器';
  const showProgress = () => {
    if (request !== ticket || ticket.signal.aborted) return;
    const seconds = Math.floor((performance.now() - start) / 1000);
    waiting.textContent = current + (seconds ? '　·　已等 ' + seconds + ' 秒' : '…');
  };
  showProgress();
  const timer = window.setInterval(showProgress, 1000);
  el('notice').hidden = true;
  for (const id of ['summary', 'panel', 'checks', 'source', 'open', 'save', 'downloaded', 'trial']) el(id).inert = true;
  document.querySelector('nav')!.inert = document.querySelector<HTMLElement>('.toolbar')!.inert = true;
  try {
    const revision = draft
      ? undefined
      : args.get('revision') === '15'
        ? 15
        : args.get('revision') === '16'
          ? 16
          : undefined;
    const key = import.meta.env.DEV && revision === 16 && !imported ? args.get('archive') : null;
    const archive = key ? await readArchivedMap(key, source, ticket.signal) : undefined;
    // A link can replay its base. Generating again draws new weather even
    // when the designer keeps the same terrain seed.
    const weatherSeed = imported || archive || revision === 15
      ? undefined
      : linkedWeatherSeed(draft ? null : args) ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
    const { wire, next, restored, load } = await loadWorkshopMap(
      client,
      source,
      ticket.signal,
      imported,
      revision,
      archive,
      ({ phase, attempt }) => {
        current = '方案 ' + (attempt + 1) + '　·　' + phaseName[phase];
        showProgress();
      },
      weatherSeed,
    );
    if (ticket.signal.aborted) return;
    archived = !!archive;
    base = next;
    state.compareWatches = false;
    state.editGroup = undefined;
    state.searchReview = undefined;
    if (import.meta.env.DEV) trialSource = wire;
    saved.add(restored);
    past.length = future.length = 0;
    world.value = source.world;
    grade.value = source.grade;
    seed.value = String(source.seed);
    const params = new URLSearchParams({ world: source.world, grade: source.grade, seed: seed.value });
    if (import.meta.env.DEV) {
      const atlas = el<HTMLAnchorElement>('atlas');
      if (next.record.revision >= 15) params.set('revision', String(next.record.revision));
      atlas.hidden = next.record.revision < 15 || earlyPreview(next);
      const group = next.record.revision === 16 ? 'rift-environment' : 'rift-space';
      const reader = next.record.watchRule === 3 ? 'exit.html' : 'index.html';
      atlas.href = './docs/qa/artifacts/' + group + '/' + reader + '#' + params;
      if (key) params.set('archive', key);
    }
    if (weatherSeed !== undefined) params.set('weatherSeed', String(weatherSeed));
    // An archive link only selects the initial view. No uploaded geometry,
    // state or edits come back through the URL.
    const pace = !draft && !imported && !!restored.surface && args.get('analysis') === 'pace';
    const review = restored.record.searchReview;
    const stations = !draft && !imported && !!review?.length && args.get('analysis') === 'stations';
    let missingStation = false;
    if (stations) {
      params.set('analysis', 'stations');
      const station = review.findIndex((row) => row.after && row.id === args.get('station'));
      if (station !== -1) params.set('station', review[station]!.id);
      missingStation = station === -1 && args.has('station');
      state.searchReview = missingStation ? {} : { index: Math.max(0, station) };
    }
    state.itinerary = pace && args.get('itinerary') === 'exit' && restored.record.revision >= 16
      ? 'exit' : pace && args.get('itinerary') === 'detour' ? 'detour' : 'main';
    if (pace) {
      params.set('analysis', 'pace');
      params.set('itinerary', state.itinerary);
    }
    state.comparing = false;
    state.model = false;
    const available = facilities(restored);
    // A shared building view always resolves the regenerated site's actual
    // id and orientation. Never take coordinates or edits from a URL.
    const inspection = !draft && !imported && restored.weather.cycle && args.get('analysis') === 'building'
      ? available.find(p => p.habitat && !p.hidden && (!args.has('facility') || args.get('facility') === p.id))
      : undefined;
    selectStage(inspection ? 'static' : pace ? 'survey' : stations ? 'enemies' : 'plan', restored);
    const buildingWay = args.get('way') === 'through' || args.get('way') === 'alternate';
    const site = pace && buildingWay && state.itinerary !== 'exit'
      ? available.find(q => q.type === 'building' && !q.hidden && (!args.has('facility') || q.id === args.get('facility')))
      : undefined;
    state.facilityId = inspection?.id ?? site?.id ?? available[0]?.id ?? '';
    if (inspection) {
      state.layers.structures = true;
      state.model = true;
      state.siteStyle = args.get('view') === 'cut' ? 'cut' : 'field';
      focus = inspection;
      params.set('analysis','building');
      params.set('view',state.siteStyle);
      params.set('facility',inspection.id);
    }
    state.analysis = pace ? 'pace' : 'routes';
    if (pace) rehearsalLayers();
    if (!restored.surface) Object.assign(state.layers, { main: false, detour: false, route: true });
    state.tool = 'pan';
    plan.fit();
    receipt(base, load);
    const contact = pace && args.has('contact');
    const byWatch = pace && archive && !contact && args.has('patrol');
    const byRoute = pace && (archive || site) && !contact && !byWatch && args.has('way');
    const byFrame = pace && archive && !contact && !byWatch && !byRoute &&
      state.itinerary === 'exit' && args.has('frame');
    display(restored, contact || byWatch || byRoute || byFrame ? args : undefined);
    if (inspection) revealFacility();
    if (byFrame && args.get('frame') === String(state.tick)) params.set('frame', String(state.tick));
    if (byRoute && state.way !== 'ground') params.set('way', state.way);
    if (site && (state.way === 'through' || state.way === 'alternate')) params.set('facility', site.id);
    const located = state.watchGroup !== undefined;
    if (located) {
      if (byWatch) params.set('patrol', String(state.watchGroup! + 1));
      else if (contact) {
        params.set('contact', args.get('contact')!);
        params.set('way', state.way);
      }
      el('guard-times').scrollIntoView({ block: 'nearest' });
    }
    window.history.replaceState(null, '', '?' + params);
    if (stations && !missingStation) selectStation(state.searchReview?.index ?? 0);
    if (contact && !located) notice('这条路上没有链接指定的接触记录，已回到原路线起点。');
    else if (byWatch) notice(located
      ? '已核对底图并选中这组守卫。时间轴按未警戒巡逻推演，原路未遇见时从起点显示。'
      : '这张图上没有链接指定的守卫组，已回到原路线起点。');
    else if (byRoute && state.way === 'ground') notice('没有可用的设施改道，已回到原路线起点。');
    else if (byFrame && !params.has('frame')) notice('指定时刻不在直达路线内，已回到起点。');
    else if (missingStation) notice('这张图上没有链接指定的翻找站位，请从列表中重新选择。');
    else if (earlyPreview(base) && base.record.revision === 16)
      notice('本稿来自巡逻复核上线前的天气预览，已恢复当时的巡逻。重新生成将采用现行规则。');
    else if (earlyPreview(base))
      notice('已核对签名并恢复修订 15 早期预览草案。用相同种子重新生成会采用当前设施规则。');
    else if ((imported || archived) && base.grade === 'severe' &&
        (base.record.watchRule === 1 || base.record.watchRule === 2))
      notice('已核对底图签名并恢复第' + base.record.watchRule + '套巡逻。重新生成时会复核两岸来路和直达撤离。');
    else if (archived) notice('已还原归档天气并核对地图签名。点击「生成底图」会重新抽取天气。');
    else if (imported) notice('已核对底图签名并恢复草案。');
  } catch (error) {
    notice(ticket.signal.aborted ? '生成已取消。' : '无法生成或导入。' + String(error));
  } finally {
    window.clearInterval(timer);
    if (request === ticket) {
      request = undefined;
      el('waiting').hidden = !!draft;
      el('cancel').hidden = true;
      el('waiting').querySelector('span')!.textContent = '调整参数后点击「生成底图」，或导入已保存的草案。';
      for (const id of ['summary', 'panel', 'checks', 'source', 'open', 'save', 'downloaded', 'trial']) el(id).inert = false;
      document.querySelector('nav')!.inert = document.querySelector<HTMLElement>('.toolbar')!.inert = false;
      button('save').disabled = !draft;
    }
  }
}
function submit() {
  try {
    void generate(sourceOf(world.value, grade.value, /^\d+$/.test(seed.value) ? Number(seed.value) : NaN));
  } catch (error) {
    notice(String(error));
  }
}
el('source').onsubmit = (e) => {
  e.preventDefault();
  submit();
};
button('roll').onclick = () => {
  seed.value = String(crypto.getRandomValues(new Uint32Array(1))[0]);
};
button('cancel').onclick = () => request?.abort();
button('undo').onclick = () => restoreStep(false);
button('redo').onclick = () => restoreStep(true);
button('compare').onclick = () => {
  if (draft) {
    state.comparing = !state.comparing;
    state.replay = 4;
    display(draft);
  }
};
function startTrial({ near, layer, guide, spot }: {
  near?: Facility;
  layer?: number;
  guide?: RouteGuide;
  spot?: WeatherSpot;
} = {}) {
  if (!import.meta.env.DEV) return notice('试玩仅在开发服务器开放。请用 npm run dev 启动并打开地图工坊。');
  if (!trialSource || !draft || request || state.comparing) return;
  if (check.patrolConflicts.size) {
    el('checks').scrollIntoView({ block: 'nearest' });
    return notice('请先错开同一格出发的巡逻守卫。');
  }
  const file = serialize(draft);
  let entry: import('./trial').TrialStart | undefined;
  if (spot) {
    if (!preview) return;
    const { clock, look } = preview.forecast();
    const opening = weatherEntry(draft, spot, clock, look);
    if (!opening) return;
    preview.seek(clock);
    file.weather = opening.weather;
    entry = opening.start;
  } else if (near) {
    const observation = layer !== undefined ? bridgeView(draft, check) : undefined;
    if (layer !== undefined && !observation) return notice('请先恢复桥上和桥下的通行。');
    const p = observation?.origin ?? approachPoint(draft, check, near);
    if (!p) return notice('设施附近没有可通行的位置。请先检查开口和附近障碍。');
    const towards = observation?.posts[state.post]?.point ?? (near.habitat ? habitatAim(near.habitat,p) : near);
    const yaw = Math.atan2(towards.y - p.y, towards.x - p.x);
    entry = {
      x: p.x,
      y: p.y,
      layer: layer === 1 ? 1 : 0,
      facing: quantizeFacing4(yaw, 'right', 0),
      ...(near.habitat ? {look:{yaw,pitch:0}} : {}),
    };
  }
  stopPlayback?.();
  const tried = draft;
  const surface = check.surface;
  openTrial(
    trialSource,
    JSON.stringify(file),
    (visit) => {
      if (draft !== tried || !surface) return;
      const start = spot && file.weather.cycle ? { name: spot.name, phase: file.weather.cycle.phase } : undefined;
      const terrain = start ? { ...surface, weather: file.weather } : surface;
      walkthroughs.set(tried, reviewVisit(terrain, visit, guide, start));
      refresh();
      if (state.analysis !== 'walk') notice('试走记录已就绪。点击「上次试走」可定位巡逻接触、受伤、翻找和换层。');
    },
    entry,
    guide ? { guide, ...plan.guideMap(tried, check, state.layers) } : undefined,
  );
}
button('trial').onclick = () => startTrial();
button('last-walk').onclick = () => {
  if (request || state.comparing || !walkthroughs.has(draft)) return;
  clearTimeout(noteTimer);
  el('notice').hidden = true;
  state.stage = 'survey';
  state.layers = initialLayers('survey');
  state.tool = 'pan';
  state.analysis = 'walk';
  if (walkthroughs.get(draft)?.guide) state.layers.main = state.layers.detour = state.layers.route = false;
  state.routeChoice = -1;
  state.trace = [];
  plan.fit();
  view(false);
  document.querySelector('aside')!.scrollTop = 0;
};
button('save').onclick = () => {
  const blob = new Blob([JSON.stringify(serialize(draft))], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rift-' + draft.world + '-' + draft.grade + '-' + draft.seed + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  if (unsaved()) {
    requestedDownloads.add(draft);
    refresh();
    el('download-check').scrollIntoView({ block: 'nearest' });
  }
};
button('downloaded').onclick = () => {
  if (request || !awaitingDownload()) return;
  saved.add(draft);
  refresh();
  button('save').focus({ preventScroll: true });
};
const file = el<HTMLInputElement>('file');
button('open').onclick = () => file.click();
file.onchange = async () => {
  const item = file.files?.[0];
  file.value = '';
  if (!item) return;
  try {
    if (item.size > 8000000) throw new Error('草案过大。');
    const imported = readDraft(await item.text());
    await generate(imported.source, imported);
  } catch (error) {
    notice('导入失败。' + String(error));
  }
};
function view(model: boolean, routeEye = false) {
  clearSelection();
  state.routeEye = routeEye;
  state.model = model;
  if (!model) focus = undefined;
  refresh();
}
button('plan').onclick = () => view(false);
button('model').onclick = () => view(true);
function revealFacility() {
  const panel = document.querySelector<HTMLElement>('#panel .facilities');
  const aside = panel?.closest('aside');
  if (!panel || !aside) return;
  if (aside.scrollHeight <= aside.clientHeight) {
    // Narrow layouts put the inspector after the canvas.
    el('preview').scrollIntoView({ block: 'center' });
  } else if (panel.offsetHeight <= aside.clientHeight) {
    // In the side column show the selector and the newly added controls together.
    panel.scrollIntoView({ block: 'nearest' });
  }
}
function clearInspection() {
  if (!weatherSpot && !state.siteStyle) return;
  state.siteStyle = undefined;
  focus = undefined;
  weatherSpot = undefined;
  refresh();
}
button('eye').onclick = () => {
  clearInspection();
  preview?.eye();
};
function zoomPlan(factor: number, cursor?: WheelEvent) {
  if (!draft || state.model || request || drag?.drawing) return;
  plan.magnify(factor, cursor);
  clearPlanReading();
  draw();
}
button('zoom-in').onclick = () => zoomPlan(1.25);
button('zoom-out').onclick = () => zoomPlan(1 / 1.25);
function clearPlanReading() {
  hover = undefined;
  delete el('readout').dataset.point;
  el('readout').textContent = '俯视 · 世界像素';
}
button('fit').onclick = () => {
  if (state.routeEye) return view(true);
  if (state.model) {
    clearInspection();
    preview?.reset();
  } else {
    plan.fit();
    clearPlanReading();
    draw();
  }
};
// A link from the atlas can enter a placement stage without clicking a tab.
// The tool must place the first item the author sees in the selector.
function selectStage(stage: Stage, field: Field) {
  if (stage !== 'enemies') state.editGroup = undefined;
  state.stage = stage;
  state.layers = initialLayers(stage);
  if (stage === 'static' || stage === 'enemies') Object.assign(state, choices(stage, field)[0]);
}
document.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach(
  (tab) =>
    (tab.onclick = () => {
      if (!draft) return;
      if (state.comparing) {
        state.comparing = false;
        check = inspect(draft);
      }
      const stage = tab.dataset.stage as Stage;
      selectStage(stage, draft);
      if (stage !== 'enemies') state.searchReview = undefined;
      else if (state.searchReview) state.searchReview.approach = false;
      if (!draft.surface) Object.assign(state.layers, { main: false, detour: false, route: true });
      state.tool = initial[stage] === 'add' && matchMedia('(pointer: coarse)').matches ? 'pan' : initial[stage];
      state.analysis = 'routes';
      state.itinerary = 'main';
      state.way = 'ground';
      state.tick = 0;
      state.routeChoice = -1;
      state.trace = [];
      view(stage === 'weather');
      document.querySelector('aside')!.scrollTop = 0;
    }),
);

function placeTool(tool: Tool) {
  state.tool = tool;
  if (state.stage === 'enemies') state.layers.enemies = true;
  if (state.stage === 'static') state.layers.objects = true;
  view(false);
}
function locateStation(row: SearchReview) {
  if (!row.after) return;
  const pair = state.searchReview?.compare;
  const seat = pair?.chosen === 'nearby' && 'points' in pair.nearby
    ? pair.nearby.points[pair.nearby.points.length - 1]! : row.after.seat;
  const p = row.position;
  plan.locate({ x: (p.x + seat.x) / 2, y: (p.y + seat.y) / 2 }, draft, 5);
}

function selectStation(index: number) {
  const row = draft.record.searchReview?.[index];
  if (!state.searchReview || !row?.after) return;
  const top = document.getElementById('search-rows')?.scrollTop ?? 0;
  if (index !== state.searchReview.index) state.searchReview.compare = undefined;
  state.searchReview.index = index;
  state.searchReview.approach = false;
  state.tool = 'pan';
  locateStation(row);
  view(false);
  const list = el('search-rows');
  list.scrollTop = top;
  const current = list.querySelector<HTMLButtonElement>('[aria-pressed=true]');
  if (current) {
    const bounds = list.getBoundingClientRect();
    const selected = current.getBoundingClientRect();
    if (selected.bottom > bounds.bottom) list.scrollTop += selected.bottom - bounds.bottom;
    if (selected.top < bounds.top) list.scrollTop += selected.top - bounds.top;
    current.focus({ preventScroll: true });
  }
  canvas.scrollIntoView({ block: 'nearest' });
}
function chooseUnit(group: number | undefined, focusId: string) {
  state.editGroup = group;
  if (group !== undefined) {
    state.compareWatches = false;
    state.searchReview = undefined;
    state.tool = 'pan';
    state.layers.enemies = true;
    const team = patrolUnits(draft).find((t) => t.group === group);
    const p = team && unitCentre(team);
    if (p) plan.locate(p, draft, 2.5);
  }
  view(false);
  el(focusId).focus({ preventScroll: true });
}
el('panel').onclick = (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (state.searchReview && !state.comparing && (b.id === 'compare-seat' || b.dataset.seat)) {
    const selection = state.searchReview;
    const row = selection.index === undefined ? undefined : draft.record.searchReview?.[selection.index];
    if (!row?.after) return;
    if (b.id === 'compare-seat') {
      const original = selection.arrival;
      if (!original || !canCompareSeat(original)) return;
      const nearby = alternateArrival(draft, check, row);
      // Run each route only once on request. Keep totals until the
      // inspection changes, leaving the long timeline with the player.
      selection.compare = {
        original, nearby,
        chosen: 'reason' in nearby ? 'original' : 'nearby',
        risk: 'reason' in nearby ? undefined : {
          original: approachRisk(draft, check, original),
          nearby: approachRisk(draft, check, nearby),
        },
      };
    } else if (selection.compare && (b.dataset.seat === 'original' || b.dataset.seat === 'nearby')) {
      selection.compare.chosen = b.dataset.seat;
    }
    state.tool = 'pan';
    locateStation(row);
    view(false);
    document.querySelector<HTMLButtonElement>('[data-seat][aria-pressed=true]')?.focus({ preventScroll: true });
    el('seat-result').scrollIntoView({ block: 'nearest' });
    return;
  }
  if (state.searchReview && !state.comparing && (b.id === 'approach-station' || b.id === 'back-station')) {
    state.tick = 0;
    state.watchGroup = undefined;
    state.tool = 'pan';
    if (b.id === 'back-station') selectStation(state.searchReview.index ?? 0);
    else {
      state.searchReview.approach = true;
      plan.fit();
      view(false);
      document.querySelector('aside')!.scrollTop = 0;
      button('back-station').focus({ preventScroll: true });
    }
    return;
  }
  if (b.id === 'edit-group' && !state.comparing) {
    const units = patrolUnits(draft);
    const initial = units.find((t) => t.complete && t.members.length > 1) ?? units[0];
    chooseUnit(state.editGroup === undefined ? initial?.group : undefined, b.id);
    return;
  }
  if (state.editGroup !== undefined && !state.comparing) {
    if (b.id === 'find-unit') {
      chooseUnit(state.editGroup, b.id);
      return;
    }
    if (b.dataset.unit) {
      const team = patrolUnits(draft).find((t) => t.group === state.editGroup);
      if (!team) return;
      const { field, error } = adjustWatch(draft, team, b.dataset.unit, check);
      if (error) return notice(error);
      state.layers.enemies = true;
      state.tool = 'pan';
      commit(field);
      el('unit-controls').querySelector<HTMLButtonElement>('[data-unit="' + b.dataset.unit + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
    if (b.dataset.unitProbe !== undefined) {
      const report = el('unit-probe');
      if (report.hidden) report.innerHTML = compareWatches(draft, check, state.editGroup, true);
      report.hidden = !report.hidden;
      b.setAttribute('aria-expanded', String(!report.hidden));
      b.textContent = report.hidden ? '比较第 ' + (state.editGroup + 1) + ' 组沿途观察' : '收起沿途观察';
      return;
    }
  }
  if (b.id === 'toggle-search-review' && !state.comparing) {
    state.editGroup = undefined;
    state.searchReview = state.searchReview ? undefined : {};
    refresh();
    button('toggle-search-review').focus({ preventScroll: true });
    return;
  }
  if (b.dataset.searchRow !== undefined && state.searchReview && !state.comparing) {
    selectStation(Number(b.dataset.searchRow));
    return;
  }
  if (b.id === 'toggle-changes' && !state.comparing) {
    state.editGroup = undefined;
    state.compareWatches = !state.compareWatches;
    if (state.compareWatches) {
      state.layers.enemies = true;
      state.tool = 'pan';
      plan.fit();
    }
    view(false);
    button('toggle-changes').focus({ preventScroll: true });
    return;
  }
  if (b.dataset.watchProbe && !state.comparing) {
    const group = Number(b.dataset.watchProbe);
    const report = el('watch-probe-' + group);
    if (report.hidden) report.innerHTML = compareWatches(draft, check, group);
    report.hidden = !report.hidden;
    b.setAttribute('aria-expanded', String(!report.hidden));
    b.textContent = report.hidden ? '对比沿途观察' : '收起路线对照';
    return;
  }
  if (b.dataset.contactUnit !== undefined && !state.comparing) {
    const group = Number(b.dataset.contactUnit);
    selectStage('enemies',draft);
    chooseUnit(group, 'unit-id');
    el('unit-id').scrollIntoView({block: 'nearest'});
    return;
  }
  if ((b.dataset.watchJump || b.id === 'check-exit') && !state.comparing) {
    const route = b.id === 'check-exit' ? 'exit' : b.dataset.watchRoute;
    if (route !== 'main' && route !== 'detour' && route !== 'exit') return;
    selectStage('survey', draft);
    state.tool = 'pan';
    state.searchReview = undefined;
    state.analysis = 'pace';
    state.trace = [];
    state.facilityId = rehearsalSite(draft)?.id ?? state.facilityId;
    state.watchGroup = b.id === 'check-exit' ? undefined : Number(b.dataset.watchJump);
    state.itinerary = route;
    state.way = 'ground';
    state.tick = b.id === 'check-exit' ? 0 : Number(b.dataset.moment);
    state.routeChoice = -1;
    rehearsalLayers();
    plan.fit();
    view(false);
    (document.getElementById('clock') ?? el('destination')).focus();
    return;
  }
  if (b.dataset.watchChange && !state.comparing && (b.dataset.path === 'before' || b.dataset.path === 'after')) {
    const group = Number(b.dataset.watchChange);
    const next = applyPatrolLine(draft, group, b.dataset.path);
    // Keep exactly the same framing when comparing either formation.
    state.layers.enemies = true;
    state.tool = 'pan';
    if (draft !== next) commit(next);
    else view(false);
    el('panel').querySelector<HTMLButtonElement>(
      '[data-watch-change="' + group + '"][data-path="' + b.dataset.path + '"]',
    )?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.siteWeather && state.siteStyle && !state.comparing) {
    const spot = weatherSpots(draft, check, state.facilityId).find(p => p.id === b.dataset.siteWeather);
    if (!spot) return notice('当前草案没有这个观察位置。');
    weatherSpot = spot;
    document.querySelector<HTMLButtonElement>('[data-stage=weather]')!.click();
    select('front-location').focus({ preventScroll: true });
    const aside = document.querySelector('aside')!;
    if (aside.scrollHeight <= aside.clientHeight) el('preview').scrollIntoView({ block: 'center' });
    return;
  }
  if (b.id === 'roll-weather' && !state.comparing && draft.weather.cycle) {
    const weather = createWeather(draft.world, draft.grade, crypto.getRandomValues(new Uint32Array(1))[0]!);
    preview?.seek(0, preview.forecast().playing);
    commit({ ...draft, weather });
    button('roll-weather').focus({ preventScroll: true });
    notice('已重抽本次草案的天气，地图和守卫保持不变。可撤销或恢复底图天气。');
    return;
  }
  if (b.id === 'front-toggle' && preview) {
    const { clock, playing } = preview.forecast();
    preview.seek(clock, !playing);
    return;
  }
  if (b.dataset.front) {
    preview?.seek(phaseTime(draft.weather, b.dataset.front));
    return;
  }
  if (b.id === 'front-use' && preview) {
    const weather = startAt(draft.weather, preview.forecast().clock);
    preview.seek(0);
    commit({ ...draft, weather });
    notice('草案试玩将从这个时刻开始。');
    return;
  }
  if (b.id === 'front-reset') {
    if (base.weather.cycle) preview?.seek(0);
    commit({ ...draft, weather: structuredClone(base.weather) });
    return;
  }
  if (b.id === 'trial-route') {
    const selectedRoute = playback(draft, state, check);
    if (selectedRoute && approaching()) {
      const index = state.searchReview?.index;
      const station = index === undefined ? undefined : draft.record.searchReview?.[index];
      if (station) {
        const nearby = state.searchReview?.compare?.chosen === 'nearby';
        startTrial({ guide: stationGuide(station.name + (nearby ? ' · 附近站位' : ''), selectedRoute.path) });
      }
      return;
    }
    const option = selectedRoute?.book.options.find((o) => o.journey === selectedRoute.path);
    if (option) startTrial({ guide: routeGuide(state.itinerary, option.way, option.journey) });
    return;
  }
  if (b.id === 'route-eye') {
    const next = !state.routeEye;
    if (routeView) plan.locate(routeView.path.samples[routeView.index]!, draft, 2.4);
    view(next, next);
    el('clock').focus({ preventScroll: true });
    const viewport = el('viewport');
    if (next && document.querySelector('aside')!.clientWidth === document.documentElement.clientWidth)
      viewport.scrollIntoView({ block: 'start' });
    else viewport.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (b.id === 'edit-facility') {
    document.querySelector<HTMLButtonElement>('[data-stage=static]')!.click();
    el('facility').scrollIntoView({ block: 'center' });
    return;
  }
  if (b.id === 'fit-route') {
    plan.fit();
    view(false);
    return;
  }
  if (b.dataset.way) {
    state.way = b.dataset.way as PanelState['way'];
    state.tick = 0;
    view(!!state.routeEye, state.routeEye);
    return;
  }
  if (b.dataset.analysis || b.id === 'centre-watch') {
    const mode = (b.dataset.analysis ?? 'watch') as PanelState['analysis'];
    state.analysis = mode;
    state.trace = [];
    state.sightLayer = 0;
    if (mode === 'pace') {
      const site = rehearsalSite(draft);
      const choice =
        site && state.routeChoice >= 0 ? facilityRoutes(draft, check, site)[state.routeChoice] : undefined;
      // With all destinations hidden, keep the current part selectable so
      // the static editor can still restore it after a ground-only run.
      if (site) state.facilityId = site.id;
      if (choice) {
        state.itinerary = choice.route;
        state.way = choice.way;
      }
      state.tick = 0;
      state.routeChoice = -1;
      rehearsalLayers();
    } else if (mode === 'watch') {
      state.facilityId = 'bridge';
      state.layers.structures = true;
      state.layers.main = state.layers.detour = state.layers.districts = false;
    } else if (mode === 'routes') {
      state.layers.main = state.layers.detour = state.layers.districts = true;
    }
    if (mode !== 'ray') plan.fit();
    placeTool(mode === 'ray' ? 'sight' : 'pan');
    if (mode === 'watch') {
      const v = bridgeView(draft, check);
      if (v) {
        plan.locate(v.origin, draft, Math.max(1, canvas.clientHeight / (v.radius * 2.5 * plan.scale)));
        draw();
      }
    }
    return;
  }
  if (b.dataset.itinerary !== undefined) {
    const n = Number(b.dataset.itinerary);
    state.routeChoice = state.routeChoice === n ? -1 : n;
    plan.fit();
    placeTool('pan');
    return;
  }
  if (b.dataset.observe !== undefined) {
    const pick = facilities(draft).find((p) => p.deck);
    if (pick) startTrial({ near: pick, layer: Number(b.dataset.observe) });
    return;
  }
  if (b.dataset.siteStyle && state.model && state.siteStyle) {
    const style = b.dataset.siteStyle;
    if ((style === 'cut') !== (state.siteStyle === 'cut')) {
      focus = facilities(draft).find(p => p.id === state.facilityId && !p.hidden && p.habitat);
    }
    state.siteStyle = style === 'field' || style === 'cut' ? style : 'plan';
    refresh();
    document.querySelector<HTMLButtonElement>('[data-site-style][aria-pressed=true]')?.focus({ preventScroll: true });
    revealFacility();
    return;
  }
  if (b.dataset.prop) {
    if (request) return;
    state.layers.structures = true;
    state.siteStyle = 'field';
    focus = undefined;
    pendingProp = b.dataset.prop as PropKey;
    view(true);
    return;
  }
  if (b.dataset.facility) {
    commit(editFacility(draft, state.facilityId, b.dataset.facility as 'turn' | 'toggle' | 'reset'));
    return;
  }
  if (['locate-facility', 'look-facility', 'section-facility', 'trial-near'].includes(b.id)) {
    const pick = facilities(draft).find((p) => p.id === state.facilityId);
    if (!pick) return;
    if (b.id === 'trial-near') return startTrial({ near: pick });
    state.layers.structures = true;
    if (b.id === 'look-facility' || b.id === 'section-facility') {
      pendingProp = undefined;
      focus = pick;
      state.siteStyle = draft.weather.cycle ? b.id === 'section-facility' ? 'cut' : 'field' : undefined;
      view(true);
      (b.id === 'section-facility' ? document.querySelector<HTMLButtonElement>('[data-site-style=cut]') : button('look-facility'))?.focus({ preventScroll: true });
      revealFacility();
    } else {
      placeTool('pan');
      plan.locate(pick, draft, 2.4);
      draw();
    }
    return;
  }
  if (b.dataset.plane !== undefined) {
    state.sightLayer = Number(b.dataset.plane);
    placeTool('sight');
    return;
  }
  if (b.id === 'clear-probe') {
    state.trace = [];
    placeTool('sight');
    return;
  }
  if (b.id === 'probe-bridge') {
    const bridge = check.surface?.decks[0];
    if (!bridge || !check.accessible(bridge, 0) || !check.accessible(bridge, 1))
      return notice('这座桥的双层通道尚未连通。');
    state.layers.structures = true;
    state.facilityId = 'bridge';
    state.trace = [1, 0].map((layer) => ({ x: bridge.x, y: bridge.y, layer }));
    placeTool('sight');
    plan.locate(bridge, draft, 2.75);
    draw();
    return;
  }
  if (b.dataset.replay) {
    state.replay = Number(b.dataset.replay);
    refresh();
  }
  if (b.dataset.tool) placeTool(b.dataset.tool as Tool);
  if (b.id === 'regenerate-relief') {
    try {
      commit(regenerateRelief(draft, check));
    } catch (error) {
      notice(error instanceof Error ? error.message : String(error));
    }
    return;
  }
  if (b.dataset.shape) commit(relief(draft, b.dataset.shape as 'ridge' | 'bowl' | 'flat', state.amplitude));
  if (b.id === 'back') button('compare').click();
  if (b.id === 'edit') view(false);
  if (b.id === 'scatter') {
    const n = draft.pins.length;
    if (n + state.count > pinLimit) return notice('请减少放置数量，每张图最多支持 ' + pinLimit + ' 个点位。');
    const next = scatter(draft, check, state.kind, state.name, state.count);
    state.layers[state.stage === 'enemies' ? 'enemies' : 'objects'] = true;
    if (next.pins.length > n) commit(next);
    notice('已放置 ' + (next.pins.length - n) + ' / ' + state.count + ' 个' + state.name + '。');
  }
};
el('panel').oninput = (e) => {
  const target = e.target as HTMLInputElement;
  if (target.type !== 'range' || target.id === 'clock') return;
  const { id, valueAsNumber: n } = target;
  if (id === 'front-clock') {
    preview?.seek(n * 1000);
    return;
  }
  target.nextElementSibling!.textContent = String(n);
  if (id === 'radius' || id === 'strength' || id === 'amplitude' || id === 'count') state[id] = n;
  else if (state.model && state.stage === 'weather') {
    if (id === 'phase') preview?.seek(0);
    preview?.update({ ...draft, weather: changeWeather(draft.weather, id, n) }, weatherSpot);
  }
};
el('panel').onchange = (e) => {
  const target = e.target as HTMLInputElement;
  const { id, value, dataset } = target;
  if (id === 'unit-id' && !state.comparing) {
    chooseUnit(Number(value), id);
  } else if (dataset.layer) {
    state.layers[dataset.layer as keyof Layers] = target.checked;
    clearSelection();
    refresh();
  } else if (id === 'front-location') {
    weatherSpot = weatherSpots(draft, check).find((place) => place.id === value);
    refresh();
    select(id).focus({ preventScroll: true });
  } else if (id === 'post') {
    state.post = Number(value);
    view(false);
    el('post').focus({ preventScroll: true });
  } else if (id === 'destination') {
    state.itinerary = value as PanelState['itinerary'];
    if (state.itinerary === 'exit') state.way = 'ground';
    state.watchGroup = undefined;
    state.tick = 0;
    view(!!state.routeEye, state.routeEye);
    el(id).focus({ preventScroll: true });
  } else if (id === 'facility') {
    state.way = 'ground';
    state.tick = 0;
    state.routeChoice = -1;
    if (state.siteStyle === 'cut') state.siteStyle = 'plan';
    state.facilityId = value;
    if (state.siteStyle) focus = facilities(draft).find((p) => p.id === value && !p.hidden);
    state.layers.structures = true;
    clearSelection();
    refresh();
    el(id).focus({ preventScroll: true });
    if (state.siteStyle) revealFacility();
  } else if (id === 'choice') {
    Object.assign(state, choices(state.stage, draft)[Number(value)]);
    placeTool('add');
  } else if (state.stage === 'weather') {
    if (id === 'front-clock') return;
    if (id === 'phase') preview?.seek(0);
    commit({ ...draft, weather: changeWeather(draft.weather, id, value) });
    el(id).focus({ preventScroll: true });
  }
};

function clickAt(p: Vector2) {
  const { tool, stage, kind, name, layers } = state;
  const q = center(draft, cell(draft, p));
  const pins = draft.pins;
  if (tool === 'facility') {
    state.layers.structures = true;
    commit(editFacility(draft, state.facilityId, p));
    return;
  }
  if (tool === 'sight') {
    const layer = state.sightLayer;
    if (!check.surface) return notice('历史底图不含高度和桥面。');
    if (!check.accessible(q, layer))
      return notice(layer ? '请在可达的桥面上取点。' : '此处地面无法站立，请另选一点。');
    if (state.trace.length >= 2) state.trace = [];
    state.trace.push({ ...q, layer });
    refresh();
    return;
  }
  if (tool === 'remove' || (!selected && (tool === 'move' || tool === 'end'))) {
    const pin = nearby(
      p,
      pins.filter(
        (a) =>
          visible(a, layers) &&
          a.kind !== 'spawn' &&
          a.kind !== 'exit' &&
          (tool === 'end' ? a.kind === 'patrol' : isEnemy(a.kind) === (stage === 'enemies')),
      ),
      14 / plan.scale,
    );
    if (!pin) return notice('请点击这一层的点位。');
    if (tool === 'remove') commit({ ...draft, pins: pins.filter((a) => a !== pin) });
    else {
      selected = pin.id;
      hint();
      draw();
    }
    return;
  }
  if (tool === 'rock' && !selected) {
    const found = draft.meshes
      .filter(
        (m) =>
          m.spec.blocking &&
          p.x >= m.bounds.minX - 12 &&
          p.x <= m.bounds.maxX + 12 &&
          p.y >= m.bounds.minY - 12 &&
          p.y <= m.bounds.maxY + 12,
      )
      .sort((a, b) => distance(a.spec, p) - distance(b.spec, p))[0];
    if (!found) return notice('请点击有阻挡作用的浅色岩体。');
    selected = 'rock-' + found.spec.id;
    hint();
    draw();
    return;
  }
  if (!draft.land[cell(draft, p)]) return notice('此处是虚空，请先补地。');
  if (tool === 'rock') {
    commit(placeRocks(base, draft, new Map([[Number(selected.slice(5)), q]])));
    return;
  }
  if (tool === 'add') {
    if (pins.length >= pinLimit) return notice('点位已满，请先移除一些对象。');
    if (kind === 'patrol' && !pending) {
      pending = q;
      hint();
      draw();
      return;
    }
    if (pending && distance(q, pending) < draft.unit) return notice('终点不能与起点重合。');
    state.layers[isEnemy(kind) ? 'enemies' : 'objects'] = true;
    const pin: Pin = { id: newId(pins), name, kind, ...(pending ? { ...pending, end: q } : q) };
    const aligned = snapColony(draft, pin);
    if (!inside(draft, aligned)) return notice('群落中心超出地图，请向内移动。');
    commit({ ...draft, pins: [...pins, aligned] });
  } else if (tool === 'spawn' || tool === 'exit') {
    commit({ ...draft, pins: pins.map((a) => (a.kind === tool ? { ...a, ...q } : a)) });
  } else if (selected) {
    const pin = pins.find((a) => a.id === selected)!;
    const end = tool === 'end' ? q : pin.end && { x: pin.end.x + q.x - pin.x, y: pin.end.y + q.y - pin.y };
    const moved = snapColony(draft, { ...pin, ...(tool === 'end' ? {} : q), end });
    if (!inside(draft, moved)) return notice('群落中心超出地图，请向内移动。');
    if (end && !inside(draft, end)) return notice('巡逻终点会超出地图。');
    commit({ ...draft, pins: pins.map((a) => (a === pin ? moved : a)) });
  }
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onwheel = (e) => {
  e.preventDefault();
  zoomPlan(Math.exp(-e.deltaY * 0.002), e);
};
canvas.onpointerdown = (e) => {
  if (!draft || drag || request || !e.isPrimary) return;
  const p = plan.at(e);
  canvas.setPointerCapture(e.pointerId);
  if (e.button !== 0 || state.tool === 'pan' || state.comparing || approaching()) {
    drag = { x: e.clientX, y: e.clientY, last: p };
    return;
  }
  if (!inside(draft, p)) return;
  if (brushes.includes(state.tool as Brush)) {
    const drawing = {
      ...draft,
      land: draft.land.slice(),
      heights: draft.heights.slice(),
      locks: draft.locks.slice(),
    };
    drag = { x: e.clientX, y: e.clientY, last: p, drawing };
    stamp(drawing, state.tool as Brush, p, state.radius, state.strength);
    draw();
  } else clickAt(p);
};
canvas.onpointermove = (e) => {
  if (!draft || !e.isPrimary) return;
  if (drag && !drag.drawing) {
    plan.pan(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  const p = plan.at(e);
  hover = inside(draft, p) ? p : undefined;
  if (drag?.drawing && hover) {
    const step = Math.max(4, state.radius * 0.35);
    const from = drag.last,
      d = distance(from, p);
    for (let n = step; n <= d; n += step) {
      drag.last = { x: from.x + ((p.x - from.x) * n) / d, y: from.y + ((p.y - from.y) * n) / d };
      stamp(drag.drawing, state.tool as Brush, drag.last, state.radius, state.strength);
    }
    // The same arrays are being painted until pointerup commits a single undo step.
    plan.invalidate();
  }
  const f = drag?.drawing ?? shown();
  if (hover) {
    const i = cell(f, p);
    const ground = step() < 4 ? (step() === 0 ? f.record.blocks : f.record.core) : f.land;
    const bridge = check.surface?.decks[0];
    const rise = bridge && step() === 4 ? deckRise(bridge, p.x, p.y) : 0;
    const elevation = groundHeight(f, p.x, p.y);
    el('readout').dataset.point = '';
    el('readout').textContent =
      'X ' +
      Math.round(p.x) +
      '　Y ' +
      Math.round(p.y) +
      '　' +
      (ground[i]
        ? '地面 ' +
          metresText(elevation).replace(/^-0\.0 /, '0.0 ') +
          '　坡度 ' +
          ((Math.atan(localSlope(f, i)) * 180) / Math.PI).toFixed(1) +
          '°' +
          (rise ? '　桥面 ' + metresText(elevation + rise) : '')
        : '虚空') +
      (f.locks[i] ? '　已锁定' : '');
  }
  draw();
};
canvas.onpointerup = (e) => {
  if (!e.isPrimary) return;
  const edit = drag?.drawing;
  drag = undefined;
  if (edit) commit(edit);
};
canvas.onpointercancel = () => {
  clearSelection();
  draw();
};
canvas.onpointerleave = () => {
  hover = undefined;
  draw();
};
window.addEventListener('keydown', (e) => {
  if (el<HTMLDialogElement>('trial-window').open) return;
  if (e.key === 'Escape') {
    if (request) request.abort();
    else if (draft) {
      if (state.comparing) button('compare').click();
      else if (state.model) view(false);
      else {
        clearSelection();
        state.trace = [];
        if (state.tool === 'facility') state.tool = 'pan';
        refresh();
      }
    }
  }
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    restoreStep(e.shiftKey);
  }
});
window.addEventListener('beforeunload', (e) => {
  if (unsaved()) {
    e.preventDefault();
    e.returnValue = true;
  }
});
window.addEventListener('pagehide', (e) => {
  releaseIdle?.();
  if (!e.persisted) {
    request?.abort();
    preview?.dispose();
  }
});
new ResizeObserver(draw).observe(canvas);
submit();
