import type { GearInstance } from '@/types/inventory-types';
import { qualities, breach } from '@/generated/arsenal-data';
import {
  catalog,
  gearName,
  gearOf,
  isWeapon,
  legalRoll,
  groups,
  mechanics,
  type Base,
} from '@/systems/arsenal/catalog';
import { caseRun, encounters, example, experiments, metricNames, outfits, specimen } from '@/systems/arsenal/cases';
import { get } from './graph';
import { mark, stamp } from './ornament';
import { fmt } from './presentation';

// "收录" always uses the same default variant as graph.ts. Other items in
// the same slot are alternatives for comparison, never extra recorded builds.
const sources = [
  ...experiments.map((x) => ({
    ...example(x, 3),
    id: x.id,
    title: x.name,
    focus: x.goal,
    topic: x.ask,
    scene: '两件合用',
  })),
  ...outfits.map((x) => ({
    id: x.id,
    title: x.name,
    focus: 'kills',
    topic: x.text,
    specs: x.settings,
    scenario: encounters[0]!.settings,
    scene: encounters[0]!.name,
  })),
].map((x) => ({ ...x, pieces: x.specs.map((k) => gearOf(specimen(k))!) }));
const sameSlot = (a: Base, b: Base) => (isWeapon(a) ? isWeapon(b) : !isWeapon(b) && a.slot === b.slot);
export function examples(b: Base) {
  return sources
    .flatMap((x) => {
      const index = x.pieces.findIndex((o) => sameSlot(b, catalog[o.definitionId]!));
      if (index < 0) return [];
      const original = x.pieces[index]!;
      const exact = b.id === original.definitionId;
      const sample = legalRoll(b, original.roll!) ? { ...original, definitionId: b.id } : undefined;
      return [{ ...x, index, original, exact, sample }];
    })
    .sort(
      (a, c) =>
        Number(c.exact) - Number(a.exact) || Number(!!c.sample?.roll?.mechanism) - Number(!!a.sample?.roll?.mechanism),
    );
}
type Recipe = ReturnType<typeof examples>[number];

export function compare(x: Recipe, current: GearInstance) {
  const base = catalog[current.definitionId]!;
  const change = x.pieces.map((piece, j) => (j === x.index ? current : piece));
  if (!sameSlot(base, catalog[x.original.definitionId]!)) throw Error('试配部位与案例不符');
  const before = caseRun(x.specs, x.scenario);
  try {
    return { before, after: caseRun(change, x.scenario), message: '' };
  } catch (error) {
    if (error instanceof Error) {
      const text = error.message;
      if (text.startsWith('构筑超重'))
        return { before, message: '换装后超过负重上限。换一件更轻的装备，或试试减重、扩容。' };
      if (text.includes('互斥') || text.includes('每趟最多启用'))
        return { before, message: text + '。请更换后缀再试。' };
    }
    throw error;
  }
}

const showName = (g: GearInstance) => qualities[g.roll!.rank]!.display_name + ' ' + gearName(g);
function members(x: Recipe) {
  return x.pieces
    .map((piece, j) => {
      const item = get('base:' + piece.definitionId);
      const mechanism = piece.roll?.mechanism && mechanics[piece.roll.mechanism];
      const role = mechanism ? groups[mechanism.group] : piece.roll?.rank ? '数值词缀' : '基础物品';
      return `<button data-to="${item.key}" class="member ${x.index === j ? 'key-item' : ''}">
      ${stamp(item)}<span>${gearName(piece)}</span><small>${role}</small></button>`;
    })
    .join('<span class="connector" aria-hidden="true">＋</span>');
}

export function pairing(rows: Recipe[], index: number, current: GearInstance) {
  const x = rows[index];
  if (!x) return `<button data-to="build">查看全部构筑 ${mark('right')}</button>`;
  const { before, after, message } = compare(x, current);
  const label = x.exact ? '收录案例' : '同部位换装';
  const option = (exact: boolean) => {
    const entries = rows
      .map((z, i) =>
        z.exact === exact
          ? `<option value="${i}" ${i === index ? 'selected' : ''}>${z.title} · ${gearName(z.original)}</option>`
          : '',
      )
      .join('');
    return entries ? `<optgroup label="${exact ? '使用这件装备的案例' : '换入同一部位'}">${entries}</optgroup>` : '';
  };
  const select =
    rows.length === 1
      ? `<b>${x.title}</b>`
      : `<select id="recipe" aria-label="选择比较案例">${option(true)}${option(false)}</select>`;
  const offered = x.sample?.roll;
  const currentRoll = current.roll!;
  const same =
    offered &&
    offered.rank === currentRoll.rank &&
    offered.mechanism === currentRoll.mechanism &&
    (['prefix', 'suffix'] as const).every(
      (k) => offered[k]?.id === currentRoll[k]?.id && offered[k]?.tier === currentRoll[k]?.tier,
    );
  const copy =
    offered && offered.rank > 0
      ? `<button data-sample ${same ? 'disabled' : ''}>${same ? '已用示例词缀' : '套用该件词缀'}</button>`
      : '';
  const metricKeys = [...new Set([x.focus, x.focus === 'hp' ? 'damage' : 'hp', 'p'])];
  const value = (r: typeof before, id: string) =>
    fmt(id === 'p' ? r.p : r.metrics[id]!) + (['interval', 'search'].includes(id) ? ' 毫秒' : '');
  const results = (label: string, r: typeof before) =>
    `<tr><th>${label}</th>${metricKeys.map((k) => `<td>${value(r, k)}</td>`).join('')}</tr>`;
  const table = after
    ? `<table class="compare"><thead><tr><th>${x.scene} · 伤害下限</th>${metricKeys.map((k) => `<th>${metricNames[k] ?? '最终污染'}</th>`).join('')}</tr></thead>
      <tbody>${results('原搭配', before)}${results('换装后', after)}</tbody></table>`
    : `<p class="cannot">${message}</p>`;
  const scenario: Parameters<typeof caseRun>[1] = x.scenario;
  const kit = scenario.tools
    ?.map(
      ([id, mode]) =>
        '<button class="word" data-to="relic:' +
        id +
        '">' +
        get('relic:' + id).name +
        (typeof mode === 'number' ? ' · ' + breach[mode]!.name : '') +
        '</button>',
    )
    .join('、');
  function play(label: string, row?: (typeof before.timeline)[number]) {
    if (!row) return `<p>${label}　已结束</p>`;
    return `<p>${label}　${row.text}<small>生命 ${fmt(row.hp)} · 污染 ${fmt(row.p)} · 余火 ${row.fire} · 代伤 ${row.shield}</small></p>`;
  }
  const recorded = after
    ? Array.from({ length: Math.max(before.timeline.length, after.timeline.length) }, (_, i) => {
        const first = before.timeline[i],
          changed = after.timeline[i];
        return `<div><b>${i + 1} · ${first?.step ?? changed!.step}</b>${play('原搭配', first)}${play('换装后', changed)}</div>`;
      }).join('')
    : '';
  return `<section class="pairing">
    <div class="case-heading"><label>${label} ${select}</label><button data-to="build:${x.id}">查看原构筑 ${mark('right')}</button></div>
    <p>${x.topic}</p>
    <div class="members" role="group" aria-label="原搭配">${members(x)}</div>
    ${kit ? `<p>携带 ${kit}</p>` : ''}
    <div class="substitute"><span>${showName(x.original)} <span aria-label="换成">→</span> <b>${showName(current)}</b></span>${copy}</div>
    ${table}
    <p class="rules">只替换标出的物件。条件按案例中的负重、追击和污染判定。</p>
    ${after ? `<details class="run-notes"><summary>对照每一步</summary>${recorded}</details>` : ''}
  </section>`;
}
