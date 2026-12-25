import { affixes } from '@/systems/arsenal/catalog';
import { icon, get, counts, type Entry } from './graph';

const paths: Record<string, string> = {
  upRight: 'M5 19 19 5M5 5H19V19',
  resetAll: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  trial: 'M2 6h4m6 0h10M2 12h12m6 0h2M2 18h6m6 0h8M6 6l3-3 3 3-3 3-3-3Zm8 6 3-3 3 3-3 3-3-3Zm-6 6 3-3 3 3-3 3-3-3Z',
  // Give related game concepts the same silhouette throughout the index.
  spread: 'M12 21V3m-3 3 3-3 3 3M12 18 3 9m0 5V9h5m4 9 9-9m-5 0h5v5',
  point: 'M3 12h18M6 9l-3 3 3 3m10-9 6 6-6 6M14 2v4m0 12v4',
  unload: 'M4 8V4l8-2 8 2v5M4 13q2 6 8 9 6-3 8-9M3 3l18 18M4 15 15 4',
  hood: 'M2 10h4l6-5v14l-6-5H2Zm14-1 6 6m0-6-6 6',
  wade: 'M4 3h7l-1 7 8 3v3H4zM2 20q3-2 5 0t5 0 5 0 5 0',
  cut: 'M3 19 16 3 9 18l-7 3Zm9-1L22 6l-5 12-6 2Z',
  nick: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12M14 13l6-9m-3 0h3v3',
  stagger: 'M3 10l9-8 4 4-9 8ZM10 11l10 10M3 16l2 3 3 1m-2-5 3 1',
  retort: 'M12 2 3 6l1 8q1 4 8 8 7-4 8-8l1-8-9-4ZM8 14l4-6 4 6m-4-5v8',
  rend: 'M3 17 9 3 8 15l-6 7 15-9 4-11M11 21l10-7m-5-8-3 5',
  clot: 'M12 2q-8 9-8 13a8 7 0 0 0 16 0q0-4-8-13ZM8 14h8m-4-4v8',
  pin: 'M13 2l9 9-4 1-3-3L4 21l3-8 5-7ZM4 4l3 3m-5 0 3 3M15 18l4 4',
  bloodprice: 'M12 2q-4 6-4 8a4 4 0 0 0 8 0l-4-8ZM2 12q2 6 10 6t10-6M12 18v4m-5 0h10',
  divide: 'M12 2v20M9 4 2 7l2 9 5 4M15 4l7 3-2 9-5 4M7 9l-2 3 2 2m10-5 2 3-2 2',
  overflow: 'M2 16 16 2l6 6-14 14-6-6ZM7 11l6 6m4-10-4 4m0-4 4 4',
  harvest: 'M12 2v9M8 5l4 6 4-6M2 10l6 5h8l6-5-4 10H6Z',
  supply: 'M4 7h16v13H4ZM2 4h20v3H2ZM10 10h4v3h-4Zm-3 7h10',
  reap: 'M5 5q8-7 14 1t-5 13Q24 6 5 5Zm9 3L3 21m-1-3 4 4',
  echo: 'M2 10h4l6-5v14l-6-5H2Zm14-2q4 4 0 8m3-11q7 7 0 14',
  feed: 'M12 2q-4 4-4 6a4 4 0 0 0 8 0q0-2-4-6ZM3 11l3 7 6 4 6-4 3-7M12 16v5',
  brace: 'M4 5l8-3 8 3v7q0 5-8 10-8-5-8-10ZM13 5l-5 8h4l-1 5 5-8h-4Z',
  extract: 'M5 21Q0 15 9 8l1 4q5-5 4-10 11 13 5 19ZM9 21l4-6 2 6',
  thrust: 'M4 21 18 7l-1 6 5-11-11 5 6-1M4 13l7 7M7 4l1 4M2 8l3 1',
  cover: 'M12 2 3 6l1 8q1 4 8 8 7-4 8-8l1-8-9-4ZM7 11h10m-5-5v10',
  haste: 'M11 2h6l-5 8h8L7 22l4-9H4ZM3 6h4M1 9h5',
  save: 'M7 2h10v4H7Zm1 4L4 10v10l2 2h12l2-2V10l-4-4m-4 4 4 5-4 4-4-4Z',
  porter: 'M9 6V3h6v3M6 6h12l3 15H3ZM8 12h8m-8 4h8',
  ward: 'M2 12q10-12 20 0-10 12-20 0Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 3l14 18',
  sight: 'M2 12q10-13 20 0-10 13-20 0Zm6 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  force: 'M4 4l16 16m-1-7-6 6M3 3l1 5 10 8M21 3l-5 1-4 4m-4 6-5 7m0-8 8 8',
  life: 'M4 20 15 9m-6-4 4-3 9 9-4 4ZM3 16l4 5M7 9l-5 5m13 0-6 7',
  shell: 'M12 2 3 6l1 8q1 4 8 8 7-4 8-8l1-8-9-4ZM9 9l-2 5 5 3 5-3-2-5-3-2z',
  move: 'M3 19h7l8-7-2-4-4 3-5-3-1 5-4 3ZM16 4h6m-3 4h3M8 22l10-8',
  focus: 'M6 2h12M6 22h12M7 2v5l10 10v5M17 2v5L7 17v5M9 7h6M9 18h6',
  clean: 'M3 20 18 5m-1 8 4-11-11 4 7-1M3 12l9 9M16 15l-2 3 3 3 2-3Z',
  slow: 'M12 1v22M3 6l18 12M3 18 21 6M9 3l3 3 3-3m-6 18 3-3 3 3M3 9l4-1-1-4m12 16-1-4 4-1',
  light: 'M3 21 18 6M5 19l2-9 8-8h7l-1 6-5 5h-4l2 2-6 4Z',
  hide: 'M1 12q11-13 22 0-11 13-22 0Zm3 9L20 3',
  seal: 'M2 17h20M4 21h16M12 2q-5 6-5 8a5 5 0 0 0 10 0q0-2-5-8Z',
  soft: 'M2 12h3l3-7 4 14 3-11 2 4h5M5 20 19 3',
  tread: 'M3 3h9l-1 8 10 4v4H3zM3 22h3m3 0h3m3 0h3',
  load: 'M9 3h6v4H9ZM7 7h10l4 14H3ZM9 14h6m-3-3v6',
  weapon: 'M4 20l5-5m-6-1 7 7m-3-7L18 3l3-.3-.3 3L10 17M4 18l2 2M11 13l7-7',
  armor: 'M12 2 3 6l1 8q1 4 8 8 7-4 8-8l1-8-9-4Zm0 3v14m-4-8h8M7 8l-1 4m11-4 1 4',
  relic: 'M9 2h6l-1 6 5 5q4 8-2 8H7q-6 0-2-8l5-5-1-6ZM4 14q3-2 8 0t8 0M8 5h8m-5 12 1 1 1-1-1-1Z',
  breach: 'M3 6l6-3 2 6-4 3 4 3-2 6-6-4ZM21 6l-6-3 2 5-4 4 4 3-2 6 6-4Z',
  charm: 'M10 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 5l8 8-8 9-8-9Zm0 4 4 4-4 5-4-5Z',
  build:
    'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0m14 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M4 14l6-9m4 0 6 9M8 18h8M12 7v5m-5 3 5-3 5 3',
  mechanism:
    'M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm4 0 3-4 3 4-3 4Z',
  affix: 'M3 10V3h7l11 11-7 7Zm3-3a1 1 0 1 0 2 0 1 1 0 1 0-2 0m7 5-3 3m5-1-3 3',
  stat: 'M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20M3 7l6-5 6 7 6-5',
  cost: 'M1 12q11-13 22 0-11 13-22 0ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 3V1m0 20v2M5 5 3 3m16 2 2-2M5 19l-2 2m16-2 2 2',
  guide: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2Zm0 0v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  all: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm4 5 3-7 7-3-3 7-7 3Zm3-7 4 4M12 0v5m0 14v5M0 12h5m14 0h5',
  left: 'M15 5l-7 7 7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  find: 'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14m5 12 6 6',
  reset: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  close: 'M5 5l14 14M5 19 19 5',
  list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  graph: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 4v16M4 12h16M6 6l12 12M6 18 18 6',
  play: 'M6 3v18l14-9Z',
  pause: 'M7 4v16M17 4v16',
  share: 'M9 7H5v14h14v-5M12 12l9-9m-7 0h7v7',
  model: 'M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10',
};
export function mark(key: string) {
  return `<svg viewBox="0 0 24 24" class="glyph" aria-hidden="true"><path d="${paths[key] ?? paths.all}"/></svg>`;
}
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (q) => '&#' + q.charCodeAt(0) + ';');
const equivalents: Record<string, string> = { guard: 'armor', quiet: 'hood', carry: 'porter' };
export function symbol(n: Entry) {
  const id = n.kind === 'affix' ? affixes[n.id]!.stat : n.kind === 'mechanism' || n.kind === 'stat' ? n.id : '';
  return mark(id ? (equivalents[id] ?? id) : n.section || 'all');
}
export function stamp(n: Entry) {
  return n.image ? `<img draggable="false" alt="" loading="lazy" src="${icon(n)}">` : symbol(n);
}
export function count(n: Entry) {
  return n.kind === 'section' && n.section ? counts[n.section] : n.children.length || n.links.length;
}
export function reference(key: string, label?: string, info?: string) {
  const n = get(key);
  return `<button data-to="${key}" class="ref">${stamp(n)}<span>${label ?? n.name}</span>${info ? `<small>${info}</small>` : ''}${mark('right')}</button>`;
}
export function dial() {
  // Fine divisions, heavier cardinal points and engraved stars are independent
  // of navigation. The links themselves remain ordinary accessible buttons.
  const at = (r: number, t: number) => [r * Math.sin(t), -r * Math.cos(t)].map((v) => v.toFixed(1)).join(' ');
  const rings = [100, 105, 127, 190, 230, 284, 292, 317]
    .map((r) => `<circle r="${r}" ${r === 190 ? 'stroke-dasharray="1 6"' : ''}/>`)
    .join('');
  const ticks = Array.from({ length: 180 }, (_, i) => {
    const t = (i * Math.PI) / 90;
    return (
      'M' +
      at(284, t) +
      'L' +
      at(i % 15 === 0 ? 308 : i % 5 === 0 ? 297 : 289, t) +
      (i % 2 ? '' : 'M' + at(105, t) + 'L' + at(i % 10 ? 110 : 118, t))
    );
  }).join('');
  const points = Array.from(
    { length: 8 },
    (_, i) => `<g transform="rotate(${i * 45})">
    <path d="M-10 -121L0 -${i % 2 ? 166 : 193} 10 -121Z M0 -${i % 2 ? 166 : 193}V-123"/><path d="M-5 -317 0 -326 5 -317 0 -308Z" fill="#887147"/>
    <path d="M0 -312V-416M-58 -290Q0 -333 58 -290" opacity=".5"/></g>`,
  ).join('');
  const sparks = Array.from(
    { length: 110 },
    (_, i) =>
      `<circle cx="${307 * Math.sin(i * 7.86)}" cy="${330 * Math.cos(i * 2.789)}" r="${0.421 + 0.99 * Math.sin(i * 0.82) ** 4}" opacity="${0.133 + 0.641 * Math.sin(i) ** 2}"/>`,
  ).join('');
  return `<svg viewBox="-340 -340 680 680" fill="none" stroke="currentColor" stroke-width=".8"><g opacity=".61">${rings}${points}</g><path d="${ticks}"/><g fill="#edd6a3" stroke="none">${sparks}</g></svg>`;
}
