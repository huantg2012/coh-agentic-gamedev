import { earlyPreview } from './draft';
import { unitPanel } from './watch-editor';
import { changesPanel } from './patrol-changes';
import { searchReviewPanel, type SearchSelection } from './search-review';
import { duration, generationScopes, type generationTiming } from './generation-timing';
import { generationReport } from './generation-report';
import { colors, isEnemy, labels, type Field, type Kind } from './model';
import { publishPanel } from './weather-publish';
import { weatherControls } from './weather-panel';
import type { Layers } from './plan';
import type { Brush, Inspection } from './terrain';
import type { TracePoint } from './survey';
import { facilityPanel, surveyPanel } from './survey-panel';
import { rehearsalPanel } from './rehearsal-view';

export type Stage = 'plan' | 'terrain' | 'static' | 'enemies' | 'weather' | 'survey';
export type Tool =
  | Brush
  | 'pan'
  | 'move'
  | 'remove'
  | 'rock'
  | 'spawn'
  | 'exit'
  | 'add'
  | 'end'
  | 'sight'
  | 'facility';
export const tools: Record<Tool, string> = {
  pan: '查看 / 平移',
  lock: '锁定地形',
  unlock: '解除锁定',
  sight: '量测视线',
  facility: '移动设施',
  fill: '补地',
  cut: '挖空',
  spawn: '设出生点',
  exit: '设撤离点',
  raise: '抬高',
  lower: '压低',
  level: '归零',
  add: '放置',
  move: '移动',
  remove: '移除',
  rock: '移动岩体',
  end: '改巡逻终点',
};
export const brushes: Brush[] = ['fill', 'cut', 'raise', 'lower', 'level', 'lock', 'unlock'];
export const initial: Record<Stage, Tool> = {
  plan: 'pan',
  terrain: 'raise',
  static: 'add',
  enemies: 'add',
  weather: 'pan',
  survey: 'pan',
};
const layerLabels: Record<keyof Layers, string> = {
  districts: '地点',
  main: '补给短线',
  detour: '深入支路',
  structures: '设施',
  route: '直达撤离',
  objects: '静物',
  enemies: '怪物',
  access: '地面禁行',
  slope: '坡度',
  locks: '锁定区',
  blocks: '原始地块',
};
export const stages: Record<Stage, string> = {
  plan: '地块与出入口',
  terrain: '地形高度',
  static: '地面物件',
  enemies: '怪物与巡逻线',
  weather: '天气与光照',
  survey: '空间验证',
};
export const initialLayers = (stage: Stage): Layers => ({
  blocks: false,
  route: stage === 'terrain' || stage === 'enemies',
  districts: stage === 'plan' || stage === 'survey',
  main: stage === 'plan' || stage === 'survey',
  detour: stage === 'plan' || stage === 'survey',
  structures: true,
  locks: true,
  slope: false,
  objects: stage !== 'terrain',
  enemies: stage === 'enemies' || stage === 'weather',
  access: false,
});
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export function legend(l: Layers, model: boolean) {
  const glyphs = {
    spawn: '▲',
    exit: '◆',
    fuel: '■',
    loot: '◆',
    cover: '■',
    patrol: '▲',
    paint: '●',
    mist: '●',
  };
  return (
    (!model && l.main ? '<span class="main">━ 补给短线</span>' : '') +
    (!model && l.detour ? '<span class="detour">┅ 深入支路</span>' : '') +
    (Object.keys(labels) as Kind[])
      .filter((k) => model || k === 'spawn' || k === 'exit' || (isEnemy(k) ? l.enemies : l.objects))
      .map((k) => '<span><b style="color:' + colors[k] + '">' + glyphs[k] + '</b>' + labels[k] + '</span>')
      .join('')
  );
}

export const slider = (label: string, key: string, value: number, min = 0, max = 100, step = 1) =>
  '<label class="row">' +
  label +
  '<input type="range" id="' +
  key +
  '" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  value +
  '" step="' +
  step +
  '"><output>' +
  value +
  '</output></label>';

export interface PanelState {
  stage: Stage;
  tool: Tool;
  radius: number;
  strength: number;
  amplitude: number;
  count: number;
  replay: number;
  name: string;
  kind: Kind;
  layers: Layers;
  model: boolean;
  routeEye?: boolean;
  comparing: boolean;
  trace: TracePoint[];
  sightLayer: number;
  facilityId: string;
  siteStyle?: 'field' | 'plan' | 'cut';
  analysis: 'routes' | 'ray' | 'watch' | 'pace' | 'walk';
  itinerary: import('./rehearsal').RouteKind;
  way: import('./rehearsal').Travel;
  tick: number;
  watchGroup?: number;
  compareWatches?: boolean;
  editGroup?: number;
  searchReview?: SearchSelection;
  routeChoice: number;
  post: number;
}
export function choices(stage: Stage, f: Field) {
  return stage === 'enemies'
    ? f.choices
    : (['cover', 'fuel', 'loot'] as const).map((kind) => ({ kind, name: labels[kind] }));
}

export function panelHTML(f: Field, s: PanelState, check: Inspection) {
  if (s.comparing) {
    const steps = [
      [
        '拼接地块',
        f.surface
          ? '生成器按世界选择陆块的比例和侧枝。虚线标出本次实际采用的地块。'
          : '旧版生成器把两翼接到中央地块，出生点在左翼。',
      ],
      ['切出岸线和孔洞', '生成器保留连接处和出生空间，再切出岸线和内部孔洞。这一步显示扩展外围之前的地形。'],
      ['放置岩体与出入口', '生成器检查容身空间、通道宽度和视线，再从可用位置中选出撤离点。'],
      ['布置翻找点', '生成器沿路线安排薪柴和污染物，同时考虑绕行距离与周围材料。'],
      [
        '查看完整部署',
        f.surface
          ? '地形、桥梁与建筑已经就位。金线经过补给点，蓝线深入腹地，浅绿线标出直接撤离路径。'
          : '最终布局包含外围通道、巡逻线和两类群落。浅绿线标出直接撤离路径。',
      ],
    ];
    const link =
      f.record.revision === 16 && !earlyPreview(f) && import.meta.env.DEV && f.surface
        ? '<p><a class="play" href="./r100-gym.html?world=' +
          f.world +
          '&amp;grade=' +
          f.grade +
          '&amp;seed=' +
          f.seed +
          '" target="_blank" rel="noopener">在练习场按当前配置重新生成 ↗</a></p><p>练习场沿用世界、污染档和种子。要保留归档天气或手工修改，请返回草案试玩。</p>'
        : '';
    const replay = s.model
      ? '<p>沙盘显示完整的生成地形。切回平面图可分步查看生成过程。</p>'
      : '<div class="steps">' +
        steps
          .map(
            ([name], i) =>
              '<button data-replay="' +
              i +
              '" aria-pressed="' +
              (s.replay === i) +
              '">' +
              (i + 1) +
              '　' +
              name +
              '</button>',
          )
          .join('') +
        '</div><p>' +
        steps[s.replay]![1] +
        '</p>';
    return (
      '<h3>' +
      (earlyPreview(f) ? '早期预览' : f.surface ? '正式' : '历史') +
      '底图 · 只读</h3>' +
      replay +
      (s.model && s.stage === 'weather' && f.weather.cycle
        ? '<h3>底图天气</h3><p id="front-base"></p><p id="front-exposure" hidden></p>' +
          '<p>沿用当前预览时刻。若两图周期不同，各自从开场计时取样。</p>'
        : '') +
      link +
      '<button class="row" id="back">返回草案</button>'
    );
  }
  if (s.stage === 'enemies' && s.searchReview?.approach) {
    const row = f.record.searchReview?.[s.searchReview.index ?? 0];
    const destination = s.searchReview.compare?.chosen === 'nearby' ? ' · 附近站位' : '';
    const title = '<h3>来路 · ' + row?.name + destination + '</h3>';
    if (s.model && !s.routeEye)
      return title +
        '<p>沙盘显示草案中的初始站位。切回平面图可继续预演，返回翻找站位后可编辑怪物。</p>' +
        '<button id="edit">回到平面图继续预演</button><button id="back-station">返回翻找站位</button>' +
        '<p class="hint" id="hint"></p>';
    return title + rehearsalPanel(f, s, check) + '<p class="hint" id="hint"></p>';
  }
  const toolGroup = (items: Tool[]) =>
    '<div class="tools">' +
    items
      .map(
        (k) =>
          '<button data-tool="' + k + '" aria-pressed="' + (s.tool === k) + '">' + tools[k] + '</button>',
      )
      .join('') +
    '</div>';
  const brush = slider('笔刷半径', 'radius', s.radius, 16, 200, 8);
  let html = '<h3>' + stages[s.stage] + '</h3>';
  if (s.stage === 'plan') {
    html +=
      (f.surface
        ? '<p>' +
          f.surface.districts.name +
          '。金线经过补给点，蓝线通往深区。切换到「空间验证」可比较两条路线。</p>'
        : '<p>旧版底图仍可编辑、导出。生成新版底图后可分层试玩。</p>') +
      toolGroup(['fill', 'cut', 'spawn', 'exit', 'lock', 'unlock', 'pan']) +
      brush;
  } else if (s.stage === 'terrain') {
    html +=
      (f.surface
        ? '<button id="regenerate-relief" class="near">按当前地点重算' +
          f.surface.districts.name +
          '地形</button><p>沿用正式地貌算法，重新对齐地标、深区和坡道。</p>'
        : '') +
      slider('起伏幅度', 'amplitude', s.amplitude, 10, 150, 5) +
      '<div class="tools"><button data-shape="ridge">生成山脊</button><button data-shape="bowl">生成盆地</button></div><p>笔刷和整图生成都会保留锁定区。等高线每 20 单位一条，约 1 米。</p>' +
      toolGroup(['raise', 'lower', 'level', 'pan', 'lock', 'unlock']) +
      brush +
      slider('笔刷强度', 'strength', s.strength, 1, 40) +
      '<button data-shape="flat">恢复平地</button>';
  } else if (s.stage === 'survey') {
    html += surveyPanel(f, s, check);
  } else if (s.stage === 'weather') {
    html += weatherControls(f.weather, slider, s.model);
    if (import.meta.env.DEV && !s.comparing) html += publishPanel(f);
  } else {
    const enemy = s.stage === 'enemies';
    const list = choices(s.stage, f);
    const n = (kind: Kind) => f.pins.filter((p) => p.kind === kind).length;
    html +=
      '<p>' +
      (enemy
        ? '巡逻 ' +
          n('patrol') +
          ' · 附地 ' +
          n('paint') +
          ' · 漂浮 ' +
          n('mist') +
          (f.record.titan ? ' · 巨兽 ' + f.record.titan : '')
        : '阻挡岩体 ' +
          f.meshes.filter((m) => m.spec.blocking).length +
          ' · 掩体 ' +
          n('cover') +
          ' · 薪柴 ' +
          n('fuel') +
          ' · 污染物 ' +
          n('loot')) +
      '</p>' +
      (enemy && !s.model && !s.comparing ? unitPanel(f, s.editGroup) : '') +
      (enemy && !s.model ? changesPanel(f, !!s.compareWatches) : '') +
      (enemy && !s.model && f.record.revision >= 16 ? '<button type="button" id="check-exit">查看直达撤离路线</button>' : '') +
      (enemy && !s.model ? searchReviewPanel(f, s.searchReview) : '') +
      '<label class="row">放置<select id="choice">' +
      list
        .map(
          (p, i) =>
            '<option value="' +
            i +
            '" ' +
            (s.name === p.name ? 'selected' : '') +
            '>' +
            (enemy ? labels[p.kind] + ' · ' : '') +
            p.name +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      toolGroup(['add', 'move', 'remove', enemy ? 'end' : 'rock', 'pan']) +
      slider('批量个数', 'count', s.count, 1, 20) +
      '<button id="scatter">在可达区域布置</button>' +
      (enemy
        ? '<p>巡逻用线段表示，群落只标中心。巨兽按时间袭击，没有固定出生点。</p>'
        : '<p>手放掩体的底面为 24 × 24，高 23 个单位。岩体沿用正式模型的阻挡轮廓。</p>');
    if (!enemy) html += facilityPanel(f, s, check);
  }
  if (s.model && !s.routeEye && s.stage !== 'weather')
    html += '<button id="edit" class="row primary">返回平面图编辑</button>';
  if (!s.model) {
    html +=
      '<h4>平面图层</h4><div class="toggles">' +
      (Object.keys(layerLabels) as (keyof Layers)[])
        .filter((k) => f.surface || !['main', 'detour', 'districts', 'structures'].includes(k))
        .map(
          (k) =>
            '<label><input type="checkbox" data-layer="' +
            k +
            '" ' +
            (s.layers[k] ? 'checked' : '') +
            '>' +
            layerLabels[k] +
            '</label>',
        )
        .join('') +
      '</div>' +
      (s.layers.slope ? '<small>坡度从青到黄逐渐增大，红色代表超过通行上限。</small>' : '') +
      (s.layers.locks && f.locks.some(Boolean)
        ? '<p class="note">紫色网纹标出 ' + f.locks.reduce((n, v) => n + v, 0) + ' 格锁定区。</p>'
        : '');
  }
  return html + '<p class="hint" id="hint"></p>';
}

export function receipt(
  f: Field,
  load: {
    requests: number;
    elapsed: number;
    identity: string;
    timing: ReturnType<typeof generationTiming>;
  },
) {
  const report = generationReport(f.record);
  const { meta, spatial, revision, ms, area } = f.record;
  const rows = [
    ['算法', 'R100 · 修订 ' + revision + (earlyPreview(f) ? ' 早期预览' : '')],
    ['请求种子', f.seed],
    ['地形种子', spatial.automaticConstruction.geometrySeed],
    ['内容种子', spatial.automaticConstruction.contentSeed],
    ['目标通行面积', area.toLocaleString()],
    ['实测通行面积', spatial.gates.geometry.metrics.walkAreaPx2.toLocaleString()],
    ['地块 / 预设孔洞', spatial.positiveLandRects.length + ' / ' + spatial.holes.length],
    ['撤离路程', Math.round(meta.extractionRoutePx) + ' 世界像素'],
    ['生成线程', (ms / 1000).toFixed(2) + ' 秒'],
    ['本次载入', (load.elapsed / 1000).toFixed(2) + ' 秒'],
    ...(load.requests > 1 ? [['核对配方', load.requests + ' 份']] : []),
    ['重试', meta.attempt + ' 次'],
    ...(report
      ? [
          ['地形提案', report.proposals + ' 张'],
          ['同图重排', report.rerolls + ' 次'],
        ]
      : []),
    ['底图签名', meta.signature],
    ['完整签名', load.identity],
  ];
  el('receipt').innerHTML =
    '<dl>' +
    rows.map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('') +
    '</dl><p>面积按外缘扩展前的可通行区域计算，单位为世界像素²。记录保留正式生成时的数值。</p>';
  const hint = document.createElement('p');
  hint.textContent =
    '生成线程只计匹配底图的计算。本次载入还包括启动、传输和草案还原，兼容旧稿时可能核对两份配方。';
  el('receipt').append(hint);
  const timing = load.timing;
  if (timing && ms > 0) {
    const chart = document.createElement('div');
    chart.className = 'phase-times';
    const scopes = generationScopes(timing, report?.steps ?? []);
    const head = document.createElement('b');
    head.textContent = '生成线程分项';
    chart.append(head);
    const note = document.createElement('p');
    note.setAttribute('role', 'status');
    if (scopes.length > 1) {
      const picker = document.createElement('select');
      picker.id = 'cost-scope';
      picker.setAttribute('aria-label', '统计哪些生成尝试');
      scopes.forEach(({ label }, i) => picker.add(new Option(label, String(i))));
      picker.onchange = () => showScope(picker.selectedIndex);
      chart.append(picker);
    }
    chart.append(note);
    function showScope(index: number) {
      const { phases, note: detail } = scopes[index]!;
      const total = phases.reduce((n, part) => n + part.ms, 0);
      note.textContent = duration(total) + ' · 占生成时间 ' + ((total / ms) * 100).toFixed(1) + '%。' + detail;
      chart.querySelectorAll('div').forEach((bar) => bar.remove());
      for (const { title, ms: elapsed } of phases) {
        const bar = document.createElement('div');
        const value = document.createElement('span');
        value.textContent = duration(elapsed);
        bar.style.setProperty('--share', (total ? (elapsed / total) * 100 : 0).toFixed(2) + '%');
        bar.append(title, value);
        chart.append(bar);
      }
    }
    showScope(0);
    el('receipt').append(chart);
  }
  if (report) {
    const log = document.createElement('ol');
    for (const [index, step] of report.steps.entries()) {
      const row = document.createElement('li');
      const line = document.createElement('strong');
      line.textContent = (step.reuse ? '同图重排' : '新地形') + ' · ' + step.message;
      const seeds = document.createElement('div');
      seeds.textContent =
        '地形 ' + step.geometry + (step.content === undefined ? '' : '　内容 ' + step.content);
      if (timing?.attempts.length === report.steps.length) {
        const elapsed = document.createElement('span');
        elapsed.textContent = duration(timing.attempts[index]!);
        line.append(elapsed);
      }
      row.append(line, seeds);
      if (step.reason) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = '原始诊断';
        details.append(summary, step.reason);
        row.append(details);
      }
      log.append(row);
    }
    el('receipt').append(log);
    return;
  }
  for (const { seed, reason } of meta.rejected) {
    const p = document.createElement('p');
    p.textContent = seed + ' · ' + reason;
    el('receipt').append(p);
  }
}
