import { counts, entries, root, get, search, pathOf, type Entry } from './graph';
import { mark, reference } from './ornament';
import { orbit } from './orbit';
import { detailPane } from './details';

const el = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
for (const node of document.querySelectorAll<HTMLElement>('[data-mark]')) node.innerHTML = mark(node.dataset.mark!);
const rail = el('#rail'),
  path = el('#path'),
  hero = el('#hero'),
  caption = el('#caption'),
  layout = el('.layout'),
  siblings = el('#siblings'),
  back = el('#return-item'),
  aside = el('#details');
const sections: [string, string[]][] = [
  ['随身物品', ['weapon', 'armor', 'relic', 'breach', 'charm']],
  ['构筑搭配', ['build', 'mechanism', 'affix', 'stat', 'cost']],
  ['行前必读', ['guide']],
];
function railLink(key: string) {
  const n = get(key);
  return `<button data-to="${key}">${mark(key)}<span>${key === root ? '图谱总览' : n.name}</span>${n.section ? `<em>${counts[n.section]}</em>` : ''}</button>`;
}
rail.innerHTML =
  railLink(root) +
  sections.map(([label, keys]) => `<section><b>${label}</b>${keys.map(railLink).join('')}</section>`).join('');
const details = detailPane(aside, () => preview(current)),
  viewer = el<HTMLDialogElement>('#viewer');
let current: Entry;
const three = import('./viewer')
  .then((module) => module.gallery(hero, viewer, details.current))
  .catch((error) => {
    console.warn('三维预览不可用', error);
    return undefined;
  });
function preview(n: Entry) {
  void three.then((stage) => {
    if (current !== n) return;
    const spec = details.current();
    if (stage) stage.preview(spec);
    else hero.innerHTML = spec.id ? `<img alt="${spec.name}" src="./outfit/icons/${spec.modelId ?? spec.id}.webp">` : '';
  });
}
const map = orbit(el('main'), preview);
const form = el<HTMLFormElement>('#search'),
  query = el<HTMLInputElement>('#query'),
  results = el('#results'),
  list = el('#matches');
const facet = el('#facets'),
  found = el('#found');
let picked = -1,
  filter = '';
function closeSearch() {
  results.hidden = true;
  query.setAttribute('aria-expanded', 'false');
  picked = -1;
}
function choose(index: number) {
  const cells = list.querySelectorAll<HTMLButtonElement>('button');
  if (!cells.length) return;
  cells[picked]?.classList.remove('picked');
  picked = (index + cells.length) % cells.length;
  cells[picked]!.classList.add('picked');
  cells[picked]!.scrollIntoView({ block: 'nearest' });
}
function resultsFor() {
  const q = query.value.trim();
  const show = !!q || !!filter;
  const hits = show
    ? search(q, filter)
    : ['base:crowbar', 'mechanism:spread', 'guide:fire', 'breach:heal', 'breach:purge', 'build:pierce'].map(get);
  const filters = ['', 'weapon', 'armor', 'affix', 'mechanism', 'build', 'relic', 'breach'];
  facet.innerHTML = filters
    .map(
      (k) =>
        `<button type="button" data-search="${k}" aria-pressed="${k === filter}">${get(k)?.name ?? '全部'}</button>`,
    )
    .join('');
  found.textContent = show ? hits.length + ' 个结果' : '常用条目';
  list.innerHTML = hits.length
    ? hits.map((n) => reference(n.key, n.name, get(n.parent).name)).join('')
    : '<p>没有匹配的条目。试试「裂伤」或「回血」，或清除分类。</p>';
  list.scrollTop = 0;
  picked = -1;
  results.hidden = false;
  query.setAttribute('aria-expanded', 'true');
}
form.onsubmit = (e) => {
  e.preventDefault();
  list.querySelector<HTMLButtonElement>('.picked')?.click();
  if (!results.hidden) list.querySelector<HTMLButtonElement>('button')?.click();
};
query.onfocus = resultsFor;
query.onclick = () => {
  if (results.hidden) resultsFor();
};
query.oninput = resultsFor;
query.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (results.hidden) resultsFor();
    choose(picked < 0 ? (e.key === 'ArrowUp' ? -1 : 0) : picked + (e.key === 'ArrowDown' ? 1 : -1));
  }
});
facet.onclick = (e) => {
  const tag = (e.target as Element).closest('button');
  if (!tag) return;
  filter = tag.dataset.search ?? '';
  query.focus();
  resultsFor();
};
document.addEventListener('pointerdown', (e) => {
  if (!form.contains(e.target as Node)) closeSearch();
});
document.addEventListener('focusin', (e) => {
  if (!form.contains(e.target as Node)) closeSearch();
});
function read() {
  try {
    return entries.get(decodeURIComponent(location.hash.slice(1))) ?? get(root);
  } catch {
    return get(root);
  }
}
function adjacent(n: Entry, step: number) {
  const group = get(n.parent).children;
  return get(group[(group.indexOf(n.key) + step + group.length) % group.length]!);
}
function context(n: Entry) {
  const base = n.kind === 'base';
  layout.classList.toggle('studying', base);
  siblings.hidden = !base;
  if (base) {
    const group = get(n.parent).children;
    const side = (step: number) => {
      const item = adjacent(n, step);
      return `<button data-to="${item.key}" title="${item.name} ${step < 0 ? '[' : ']'}" aria-label="${step < 0 ? '上一件' : '下一件'}，${item.name}">${mark(step < 0 ? 'left' : 'right')}<span>${item.name}</span></button>`;
    };
    siblings.innerHTML = side(-1) + '<em>' + (group.indexOf(n.key) + 1) + ' / ' + group.length + '</em>' + side(1);
  } else siblings.replaceChildren();
  const origin = entries.get(history.state?.origin);
  back.hidden = !(origin?.kind === 'base' && !base);
  if (!back.hidden && origin) {
    back.dataset.to = origin.key;
    back.innerHTML = mark('back') + '回到' + origin.name;
  }
}
function open(n: Entry) {
  closeSearch();
  if (viewer.open) viewer.close();
  current = n;
  context(n);
  document.title = n.key === root ? '装备系统 · Last Lamplighter' : n.name + ' · 装备系统';
  path.innerHTML = pathOf(n)
    .map(
      (v, i) =>
        `${i ? mark('right') : ''}<button data-to="${v.key}" ${n === v ? 'aria-current="page"' : ''}>${i ? v.name : '总览'}</button>`,
    )
    .join('');
  path.scrollLeft = path.scrollWidth;
  for (const button of rail.querySelectorAll('button')) {
    if (button.dataset.to === (n.section || root)) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  // Return the shared preview above the opaque dial and below its clickable caption.
  if (n.kind !== 'base' && hero.nextElementSibling !== caption) caption.before(hero);
  details.open(n, entries.get(history.state?.related));
  if (n.kind === 'base') {
    el('.mount').append(hero);
    preview(n);
  } else map(n, history.state?.origin);
  if (matchMedia('(max-width: 890px)').matches) {
    const target = rail.querySelector<HTMLElement>('[aria-current]')!;
    rail.scrollLeft = target.offsetLeft - 42;
    document.documentElement.scrollTop = 0;
  }
}
window.addEventListener('hashchange', () => open(read()));
function visit(key: string, origin?: string) {
  const n = entries.get(key);
  if (!n) return;
  query.blur();
  query.value = '';
  filter = '';
  closeSearch();
  if (n === current) {
    open(n);
    return;
  }
  const showWord =
    n.kind === 'base' &&
    (current.kind === 'mechanism' || current.kind === 'affix') &&
    n.key !== history.state?.origin &&
    n.links.some((l) => l.key === current.key);
  history.pushState(
    n.kind === 'base' ? (showWord ? { related: current.key } : null) : origin ? { origin } : null,
    '',
    '#' + encodeURIComponent(key),
  );
  open(n);
}
document.addEventListener('click', (e) => {
  const tag = (e.target as Element).closest<HTMLElement>('[data-to],[data-view]');
  if (!tag) return;
  e.preventDefault();
  if (tag.dataset.to) {
    const related = !!tag.closest('#details,#satellites');
    visit(tag.dataset.to, related ? (current.kind === 'base' ? current.key : history.state?.origin) : undefined);
  }
  if (tag.dataset.view) void three.then((stage) => stage?.open(details.current(), tag.dataset.view!));
});
document.addEventListener('keydown', (e) => {
  if (viewer.open || e.isComposing) return;
  if (
    current.kind === 'base' &&
    (e.key === '[' || e.key === ']') &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
  ) {
    e.preventDefault();
    visit(adjacent(current, e.key === '[' ? -1 : 1).key);
  } else if (e.key === 'Escape') {
    if (!results.hidden) {
      e.preventDefault();
      closeSearch();
      query.blur();
    } else if (!back.hidden && !e.repeat) visit(back.dataset.to!);
    else if (current.parent && !e.repeat) visit(current.parent);
  } else if (
    ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
    (e.key === '/' && !(e.target instanceof HTMLInputElement))
  ) {
    e.preventDefault();
    query.focus();
    query.select();
    resultsFor();
  }
});
open(read());
