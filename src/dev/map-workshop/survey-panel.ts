import { metresText, riftMetres } from '@/config/rift-distance';
import { facilities } from './facilities';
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
  return `<section class="facilities">
    <label class="row">设施<select id="facility">${options}</select></label>
    <small>${description}　${pick.turns * 90}°</small>
    ${problem ? '<p class="error">' + problem.name + '</p>' : ''}
    <div class="tools">
      <button id="locate-facility">平面定位</button><button id="look-facility" ${pick.hidden ? 'disabled' : ''}>沙盘近看</button>
      <button data-tool="facility" aria-pressed="${s.tool === 'facility'}">移到地图上</button><button data-facility="turn">转动 90°</button>
      <button data-facility="toggle">${pick.hidden ? '放回设施' : '移除设施'}</button><button data-facility="reset" ${f.edits.some((p) => p.id === pick.id) ? '' : 'disabled'}>恢复原位</button>
    </div>
    ${import.meta.env.DEV && !pick.hidden ? '<button class="near" id="trial-near">从设施旁试玩</button>' : ''}
  </section>`;
}

export function surveyPanel(f: Field, s: PanelState, check: Inspection) {
  if (!check.surface) return '<p>旧底图不含分层数据。请生成新版底图后检查视线和路线。</p>';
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
    itinerary(check) +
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
  </section>` +
    facilityPanel(f, s, check)
  );
}
