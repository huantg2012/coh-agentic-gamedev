import { habitatPlan } from '@/generation/world-study/rift-habitats';
import { RIFT_DISTRICTS } from '@/generated/rift-districts';
import { propNames, type PropKey } from '../showroom/rift-props';
import { wayName } from './rehearsal';
import { rehearsalPanel } from './rehearsal-view';
import { walkthroughs } from './walkthrough';
import { visitPanel } from './walkthrough-view';
import { metresText, riftMetres } from '@/config/rift-distance';
import { facilityRoutes, type FacilityRoute } from './facility-route';
import { bridgeView, sightCutoff, vantageColors } from './vantage';
import { facilities } from './facilities';
import { roomContents } from './room-shelter';
import { weatherSpots } from './weather-spots';
import type { Field } from './model';
import type { PanelState } from './panel';
import { sightRadius, traceSight } from './survey';
import type { Inspection } from './terrain';

function itinerary(check: Inspection) {
  const d = check.districts;
  if (!d) return '';
  const rows = [
    ['main', '补给短线', d.main],
    ['detour', '深入支路', d.detour],
  ] as const;
  const max = Math.max(0, ...rows.map(([, , r]) => r?.highest ?? 0));
  const min = Math.min(0, ...rows.map(([, , r]) => r?.lowest ?? 0));
  const length = Math.max(1, d.main?.length ?? 0, d.detour?.length ?? 0);
  const y = (h: number) => (65 - ((h - min) / Math.max(1, max - min)) * 54).toFixed(1);
  const profiles = rows
    .map(([key, , r]) => {
      if (!r) return '';
      const points = r.profile
        .map((p) => (37 + (p.length / length) * 241).toFixed(1) + ',' + y(p.height))
        .join(' ');
      return '<polyline class="' + key + '" points="' + points + '"/>';
    })
    .join('');
  const plot = !profiles
    ? ''
    : `<svg class="profiles" viewBox="0 0 284 87" role="img" aria-label="两条地面路线使用相同的距离和海拔刻度">
    <path d="M37 8V66H279 M37 ${y(0)}H279"/>
    <text x="0" y="13">${riftMetres(max).toFixed(1)}</text><text x="0" y="66">${riftMetres(min).toFixed(1)}</text>
    <text x="37" y="82">起点</text><text x="279" y="82" text-anchor="end">${metresText(length)}</text>${profiles}</svg>`;
  const routes = rows
    .map(
      ([key, label, r]) =>
        '<div class="itinerary ' +
        key +
        '"><b>' +
        label +
        '</b><span>' +
        (r ? metresText(r.length) + '　爬升 ' + metresText(r.climb) : '缺少地点或路径中断') +
        '</span></div>',
    )
    .join('');
  return '<h4>' + d.name + ' · 地面路线</h4>' + routes + plot;
}

const propRoles: Record<PropKey, string> = {
  outcrop: '阻挡岩冠',
  cradle: '翻找点托座',
  apron: '撤离信标基座',
  looseCover: '独立矮掩体',
};

export function propPanel(f: Field) {
  const place =
    f.surface?.districts.archetype ?? RIFT_DISTRICTS.find((d) => d.worldId === f.world)?.archetype;
  if (!place) return '';
  const region = { grove: 'grove', ridge: 'kilns', inlet: 'soundings' }[place];
  const atlas = import.meta.env.DEV
    ? `<a id="prop-atlas" target="_blank" rel="noopener" href="./docs/qa/artifacts/rift-environment/props.html#${region}/surface">本地域静物图册 ↗</a>`
    : '';
  const rows = (Object.keys(propRoles) as PropKey[]).map((key) => {
    const name = propNames[place][key];
    const workshop = './model-showroom.html?study=workshop&amp;model=rift-sites/' + f.world + '/' + key;
    const missing = key === 'looseCover' && !f.pins.some((p) => p.kind === 'cover');
    const supported = !!f.surface && (import.meta.env.DEV || key === 'looseCover');
    const hint = missing ? '先在平面图中放置掩体' : '在沙盘中近看' + name;
    return `<div class="facility-art" role="group" aria-label="${propRoles[key]} · ${name}">
      <span style="flex:1"><b>${name}</b><br><span style="color:var(--muted)">${propRoles[key]}</span></span>
      <a target="_blank" rel="noopener" aria-label="${name}模型" href="${workshop}&amp;stage=review&amp;view=live">模型 ↗</a>
      <a target="_blank" rel="noopener" aria-label="${name}三视图" href="${workshop}&amp;stage=views">三视图 ↗</a>
      <button type="button" ${supported ? '' : 'hidden'} style="padding:2px 7px" data-prop="${key}" aria-label="${hint}" title="${hint}" ${missing ? 'disabled' : ''}>近看</button>
    </div>`;
  });
  return `<section class="facilities" aria-label="地物模型">
    <h4 class="facility-art" style="justify-content:space-between">建模工坊 ${atlas}</h4>
    ${rows.join('')}
  </section>`;
}

export function facilityPanel(f: Field, s: PanelState, check: Inspection) {
  const list = facilities(f);
  const pick = list.find((p) => p.id === s.facilityId);
  if (!pick) return '';
  const options = list
    .map(
      (p) =>
        '<option value="' +
        p.id +
        '" ' +
        (pick === p ? 'selected' : '') +
        '>' +
        p.name +
        (p.hidden ? '（已移除）' : '') +
        '</option>',
    )
    .join('');
  const problem = check.issues.find((p) => p.id === pick.id);
  const description = pick.deck
    ? '桥面抬高 ' + metresText(pick.deck.rise) + ' · 净空 ' + metresText(pick.deck.rise - pick.deck.thickness)
    : '占地 ' + riftMetres(pick.spanX).toFixed(1) + ' × ' + metresText(pick.spanY);
  const part = pick.type === 'deck' ? 'crossing' : pick.type === 'building' ? 'shelter' : 'supply';
  const subject = 'rift-sites/' + f.world + '/' + part;
  const showroom = './model-showroom.html?model=' + subject;
  const workshop = showroom + '&amp;study=workshop&amp;stage=';
  const inspectRoutes = s.stage === 'survey' && !pick.hidden && pick.type !== 'supply';
  const lines = inspectRoutes ? facilityRoutes(f, check, pick) : [];
  const stocked = pick.type === 'building' && !pick.hidden
    ? roomContents(check.surface, pick.id, f.pins) : '';
  const weather = s.siteStyle && s.model && !pick.hidden && pick.type !== 'supply'
    ? weatherSpots(f, check, pick.id).map(spot =>
        `<button data-site-weather="${spot.id}">${spot.name.split(' · ')[0]}天气</button>`,
      ).join('')
    : '';
  const goods = stocked ? ' · ' + stocked : '';
  const plan = pick.habitat && habitatPlan(pick.habitat.site);
  return (
    `<section class="facilities">` +
    (s.stage === 'survey' ? '<h4>经过所选设施</h4>' : '') +
    `
    <label class="row">设施<select id="facility">${options}</select></label>
    <small>${description}　旋转 ${pick.turns * 90}°${pick.hidden ? '' : ' · 参考端 ' + '→↓←↑'[pick.heading]}${goods}</small>
    ${plan ? `<details><summary>${plan.paths[0].name}与${plan.paths[1].name}</summary>
      <p>${plan.use}</p><p>${plan.junction}</p></details>` : ''}
    <div class="facility-art">
      <a id="site-model" target="_blank" rel="noopener" href="${showroom}">陈列室 ↗</a>
      <a id="site-concept" target="_blank" rel="noopener" href="${workshop}concept">原画 ↗</a>
      <a id="site-views" target="_blank" rel="noopener" href="${workshop}views">三视图 ↗</a>
      <a id="site-art" target="_blank" rel="noopener" href="${workshop}surface">材质 ↗</a>
      <a id="site-review" target="_blank" rel="noopener" href="${workshop}review">模型评审 ↗</a>
      ${plan && import.meta.env.DEV ? '<a id="site-compare" target="_blank" rel="noopener" href="./docs/qa/artifacts/rift-environment/sites.html#buildings">三地对照 ↗</a>' : ''}
    </div>
    ${inspectRoutes ? alternates(lines, s.routeChoice) : ''}
    ${problem ? '<p class="error">' + problem.name + '</p>' : ''}
    <div class="tools">
      <button id="locate-facility">平面定位</button><button id="look-facility" ${pick.hidden ? 'disabled' : ''}>沙盘近看</button>
      ${plan && !pick.hidden && !s.siteStyle && f.weather.cycle ? '<button id="section-facility">剖视通道</button>' : ''}
      ${
        s.stage === 'static'
          ? `<button data-tool="facility" aria-pressed="${s.tool === 'facility'}">移动设施</button><button data-facility="turn">转动 90°</button>
      <button data-facility="toggle">${pick.hidden ? '放回设施' : '移除设施'}</button><button data-facility="reset" ${f.edits.some((p) => p.id === pick.id) ? '' : 'disabled'}>恢复原位</button>`
          : '<button id="edit-facility">编辑设施</button><button id="fit-route">查看全图</button>'
      }
    </div>
    ${s.siteStyle && s.model ? `<div class="tools site-styles" role="group" aria-label="设施近景">
      <button data-site-style="field" aria-pressed="${s.siteStyle === 'field'}">场景光照</button>
      <button data-site-style="plan" aria-pressed="${s.siteStyle === 'plan'}">测绘标记</button>
      ${pick.type === 'building' && !pick.hidden
        ? `<button data-site-style="cut" title="${plan ? '沿人物眼高剖开建筑，显示两条路线。青色底表示可避雨的区域' : '隐藏屋顶，青色标出实际遮雨范围'}" aria-pressed="${s.siteStyle === 'cut'}">屋内剖视</button>`
        : ''}
    </div>` : ''}
    ${plan && s.siteStyle === 'cut' ? `<small>青色实线 · ${plan.paths[0].name}　橙色虚线 · ${plan.paths[1].name}</small><p>${plan.junction}</p>` : ''}
    ${weather || (import.meta.env.DEV && !pick.hidden) ? `<div class="site-actions">
      ${weather}
      ${import.meta.env.DEV && !pick.hidden ? '<button class="near" id="trial-near">从设施旁试玩</button>' : ''}
    </div>` : ''}
  </section>`
  );
}

export function surveyPanel(f: Field, s: PanelState, check: Inspection) {
  if (!check.surface) return '<p>旧底图不含分层数据。请生成新版底图后检查视线和路线。</p>';
  const tabs =
    '<div class="analysis">' +
    (
      [
        ['routes', '路线试算'],
        ['pace', '沿线观察'],
        ['watch', '桥上视野'],
        ['ray', '两点遮挡'],
      ] as const
    )
      .map(
        ([key, label]) =>
          '<button data-analysis="' +
          key +
          '" aria-pressed="' +
          (s.analysis === key) +
          '">' +
          label +
          '</button>',
      )
      .join('') +
    '</div>';
  if (s.analysis === 'walk') {
    const record = walkthroughs.get(f);
    if (record) return tabs + visitPanel(record, s.model, f);
  }
  if (s.analysis === 'routes') return tabs + itinerary(check) + facilityPanel(f, s, check);
  if (s.analysis === 'pace') return tabs + rehearsalPanel(f, s, check);
  if (s.analysis === 'watch') return tabs + observation(f, s, check);
  const [a, b] = s.trace;
  const result = a && b ? traceSight(check.surface, a, b, f.sightScale) : undefined;
  const read = (ok: boolean) => (ok ? '<b>通</b>' : '<b class="error">阻</b>');
  const probe = (id: string, p: typeof a) =>
    id + ' · ' + (p ? (p.layer ? '桥面' : '地面') + ' ' + Math.round(p.x) + ', ' + Math.round(p.y) : '待选');
  const details = result
    ? '<div class="result">' +
      result.text +
      '　' +
      (result.visible ? '可辨认' : result.sight ? '吞光后难辨' : '视线被挡') +
      '<br>眼高 ' +
      read(result.sight) +
      '　腰高 ' +
      read(result.waist) +
      '　肩高 ' +
      read(result.high) +
      '</div>'
    : '<p>在地图上依次点选观察点 A 和目标 B。每次落点前可切换所在层。</p>';
  return (
    tabs +
    `<section class="probe">
    <h4>两点视线与遮挡</h4>
    <div class="tools">
      <button data-plane="0" aria-pressed="${s.tool === 'sight' && !s.sightLayer}">选地面</button>
      <button data-plane="1" aria-pressed="${s.tool === 'sight' && !!s.sightLayer}" ${check.upper ? '' : 'disabled'}>选桥面</button>
      <button id="probe-bridge" ${check.upper ? '' : 'disabled'}>比较桥上桥下</button><button id="clear-probe">清除两点</button>
    </div>
    <small>${probe('A', a)}　${probe('B', b)}</small>
    ${details}
    <small>初始污染 15，无装备，视距 ${metresText(sightRadius(a ?? { x: 0, y: 0 }, f))}。腰、肩射线仅测遮挡，命中还要检查武器距离和层差。</small>
  </section>`
  );
}

function alternates(lines: FacilityRoute[], selected: number) {
  if (!lines.length) return '<p>未找到穿过设施又能完成搜撤的路线。</p>';
  const options = lines.map((l, i) => {
    const name = (l.route === 'main' ? '短线' : '支路') + ' · ' + (l.passage?.name ?? wayName[l.way]);
    const cost = l.length - l.baseline;
    return (
      '<button data-itinerary="' +
      i +
      '" aria-pressed="' +
      (selected === i) +
      '"><span>' +
      name +
      '</span><b>' +
      (cost > 0 ? '+' : '') +
      metresText(cost) +
      '</b><span>' +
      metresText(l.climb) +
      '</span></button>'
    );
  });
  const pick = lines[selected];
  return `<div class="routes"><div><span>经过方式</span><span>路程变化</span><span>总爬升</span></div>${options.join('')}</div>
  <small>${pick ? '绿色路线全长 ' + metresText(pick.length) + '。再点一次隐藏。' : '点选一行，在地图上比较。'}保留各地点顺序，替换其中一段。结果可能包含折返。</small>`;
}

function observation(f: Field, s: PanelState, c: Inspection) {
  const v = bridgeView(f, c);
  if (!v) return '<p>当前地图没有可供比较的双层通道。请先恢复桥梁，或处理设施冲突。</p>';
  const keys = ['均不可辨', '仅桥下', '仅桥上', '两层均可辨'];
  const sample = v.posts[s.post];
  const badge = (state: number, area: number) =>
    '<span style="color:' +
    vantageColors[state] +
    '">■ ' +
    keys[state] +
    '　' +
    area.toFixed(1) +
    ' ㎡</span>';
  const selector = !sample
    ? '<p>当前没有可用的巡逻起点。</p>'
    : `<label class="row">观察目标<select id="post">${v.posts
        .map(
          (p, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === s.post ? 'selected' : '') +
            '>' +
            p.name +
            ' · ' +
            keys[p.state] +
            '</option>',
        )
        .join('')}</select></label>
    <div class="result">桥上 ${sample.state & 2 ? '可辨认' : '不可辨认'}　桥下 ${sample.state & 1 ? '可辨认' : '不可辨认'}<br>相距 ${metresText(Math.hypot(sample.point.x - v.origin.x, sample.point.y - v.origin.y))}</div>`;
  return `<h4>同一位置 · 两层视野</h4>
    <div class="swatches">${badge(2, v.gained)}${badge(1, v.lost)}${badge(3, v.common)}</div>
    <p>从桥心向四周取样，比较 ${metresText(sightCutoff)} 外可达地面上的人形目标。上桥后可辨认的巡逻起点新增 ${v.posts.filter((p) => p.state === 2).length} 处，减少 ${v.posts.filter((p) => p.state === 1).length} 处。</p>
    ${selector}
    ${import.meta.env.DEV ? '<div class="tools"><button data-observe="1">桥上试玩</button><button data-observe="0">桥下试玩</button></div>' : ''}
    <button id="centre-watch" class="near">定位观察点</button>
    <p class="note">初始污染 15，视距 ${metresText(v.radius)}，无装备。彩色区域按静止巡逻位的眼高计算。试玩时敌人会移动，吞光范围也会变化。</p>`;
}
