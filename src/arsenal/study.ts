import { catalog, type Base } from '@/systems/arsenal/catalog';
import type { GearRank } from '@/types/inventory-types';
import { baseWear, type Showcase } from './presentation';
import {
  grade,
  choose,
  empty,
  project,
  pageFor,
  fromGear,
  sections,
  slotFor,
  toggleTier,
  wordOf,
  type Fitting,
  type Position,
  type Page,
} from './fitting';
import { examples, pairing } from './pairings';
import { profile, groupsFor, choices, result, qualified } from './sheet-parts';
import type { Entry } from './graph';
import { mark } from './ornament';

interface Selection {
  fit: Fitting;
  trace?: string;
  page: Page;
  example: number;
  expanded: boolean;
  top: number;
  right: number;
}
const fresh = (): Selection => ({ fit: empty(), page: 'pre', example: 0, expanded: false, top: 0, right: 0 });

export function itemSheet(host: HTMLElement, onModelChange?: () => void) {
  const memory = new Map<string, Selection>();
  const mobile = () => matchMedia('(max-width:890px)').matches;
  const el = (q: string) => host.querySelector<HTMLElement>(q)!;
  let b: Base, s: Selection, show: Showcase, recipes: ReturnType<typeof examples>;
  let timer = 0;

  function paint(message = '', pageChange = false, opening = false) {
    const p = project(b, s.fit);
    const previous = show?.modelId;
    show = { name: qualified(p), id: b.id, ...baseWear(b, p.z.rank.quality_rank), plan: p.plan };
    if (opening) el('.profile').innerHTML = profile(b, show);
    if (opening || previous !== show.modelId) {
      const model = encodeURIComponent('outfit/' + (show.modelId ?? b.id));
      el('[data-workshop]').setAttribute('href', './model-showroom.html?study=workshop&model=' + model + '&stage=review');
    }
    if (!opening && previous !== show.modelId) onModelChange?.();
    const sheet = el('.sheet-result'),
      pool = el('#pool-content'),
      btn = el('.peek');
    const oldPanels = [...sheet.querySelectorAll('details')].map((d) => d.open);
    const oldNotes = pool.querySelector('details')?.open;
    sheet.innerHTML = result(b, s.fit, p, recipes);
    sheet.querySelectorAll('details').forEach((d, i) => (d.open = !!oldPanels[i]));
    const title = qualified(p);
    btn.innerHTML = `<span>试配</span><b>${title}</b><small>${s.expanded ? '收起' : '查看试配'} ${mark('right')}</small>`;
    btn.setAttribute('aria-expanded', String(s.expanded));
    el('.study').classList.toggle('expanded', s.expanded);
    for (const tab of host.querySelectorAll<HTMLElement>('[data-page]'))
      tab.setAttribute('aria-pressed', String(tab.dataset.page === s.page));
    const examplesPage = s.page === 'matches';
    el('.study').classList.toggle('show-matches', examplesPage);
    el('.pool-heading').textContent = examplesPage ? '搭配与取舍' : '可选词缀';
    el('.pool-guide').textContent = examplesPage
      ? '用当前试配替换一件装备，对比同一场景的结果。'
      : '最多一个前缀和一个后缀。条件后缀与机制后缀只能选一个。';
    const top = pageChange ? 0 : s.top;
    const right = opening ? s.right : pageChange ? sheet.scrollTop : 0;
    pool.innerHTML = s.page === 'matches' ? pairing(recipes, s.example, p.g) : choices(b, s.page, s.fit);
    if (s.trace) {
      const card = el('[data-pick="' + s.trace + '"]')?.closest('.choice');
      if (card) {
        card.classList.add('traced');
        card.parentElement?.prepend(card);
      }
    }
    if (!pageChange && oldNotes && pool.querySelector('details')) pool.querySelector('details')!.open = true;
    pool.scrollTop = top;
    sheet.scrollTop = right;
    if (message) {
      const feedback = el('.receipt');
      clearTimeout(timer);
      feedback.textContent = message;
      feedback.classList.add('visible');
      timer = window.setTimeout(() => feedback.classList.remove('visible'), 2080);
    }
  }
  function focus(target: string) {
    el(target)?.focus({ preventScroll: true });
  }
  function page(page: Page) {
    s.page = page;
    s.expanded = false;
    paint('', true);
    const tab = `.pool-tabs [data-page="${page}"]`;
    focus(tab);
    if (
      mobile() &&
      (el('.pool').getBoundingClientRect().top < 0 || el('.pool').getBoundingClientRect().top > innerHeight * 0.64)
    )
      el('.pool').scrollIntoView({ block: 'start' });
  }
  function pick(id: string, origin: string) {
    const slot = slotFor(id),
      last = s.fit[slot];
    const original = s.fit.rank;
    choose(b, s.fit, id);
    const tag = wordOf(id).name;
    const text =
      last === id
        ? '已移除「' + tag + '」'
        : last
          ? '「' + tag + '」替换了「' + wordOf(last).name + '」'
          : '已试配「' + tag + '」';
    const update = s.fit.rank !== original ? ' · ' + qualified(project(b, s.fit)) : '';
    paint(text + update);
    focus(origin);
  }

  host.addEventListener('click', (event) => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!btn || !btn.closest('.study')) return;
    const data = btn.dataset,
      change = data.change,
      i = Number(data.i);
    if (data.page && sections.includes(data.page as Page)) page(data.page as Page);
    else if (data.pick) pick(data.pick, `[data-pick="${data.pick}"]`);
    else if (data.remove) pick(s.fit[data.remove as Position], '#' + data.remove);
    else if (data.clear !== undefined) {
      s.fit = empty();
      paint('已恢复沾染预览。');
      focus('[data-change=rank][data-i="0"]');
    } else if (data.sample !== undefined) {
      const sample = recipes[s.example]?.sample;
      if (!sample) return;
      s.fit = fromGear(sample);
      paint('已试配示例中的词缀 · ' + qualified(project(b, s.fit)));
      focus('#recipe');
    } else if (data.peek !== undefined) {
      const peek = el('.peek');
      s.expanded = !s.expanded;
      paint();
      if (peek.getBoundingClientRect().top < 1 || peek.getBoundingClientRect().bottom > innerHeight / 2)
        peek.scrollIntoView({ block: 'start' });
    } else if (change === 'rank') {
      const previous = Number(!!s.fit.pre) + Number(!!s.fit.post);
      grade(b, s.fit, i as GearRank);
      paint(
        i > previous && previous < 2
          ? '已按预览档位补齐示例词缀，可以逐条替换。'
          : i === 1 && previous > 1
            ? '侵染预览只保留最后选择的词缀。'
            : '',
      );
      focus(`[data-change=rank][data-i="${i}"]`);
    } else if (change === 'test') {
      s.fit.active = !!i;
      paint();
      focus(`[data-change=test][data-i="${i}"]`);
    } else if (change === 'pt' || change === 'st') {
      toggleTier(b, s.fit, change === 'pt' ? 'pre' : 'post');
      paint();
      focus(`[data-change="${change}"]`);
    }
  });
  host.addEventListener('change', (event) => {
    const field = event.target;
    if (!(field instanceof HTMLSelectElement) || !field.closest('.study')) return;
    const { id, value } = field;
    if (id === 'recipe') {
      s.example = Number(value);
      paint('', true);
      focus('#recipe');
    } else if (id === 'pre' || id === 'post') {
      const pickId = value || s.fit[id];
      if (!pickId || value === s.fit[id]) return;
      if (s.page !== 'matches' && value) s.page = pageFor(value);
      pick(pickId, '#' + id);
    }
  });
  return {
    current: () => show,
    open(n: Entry, related?: Entry) {
      clearTimeout(timer);
      b = catalog[n.id]!;
      s = memory.get(b.id) ?? fresh();
      memory.set(b.id, s);
      recipes = examples(b);
      const target =
        related &&
        n.links.some((l) => l.key === related.key) &&
        (related.kind === 'affix' || related.kind === 'mechanism')
          ? related.id
          : '';
      if (target) {
        s.trace = target;
        s.page = pageFor(target);
        s.expanded = false;
        s.top = 0;
      }
      host.innerHTML = `<div class="study">
        <section class="profile" aria-label="基础物品"></section>
        <button class="peek" data-peek aria-controls="trial-body"></button>
        <section class="sheet-result" id="trial-body" aria-label="单件试配"></section>
        <section class="pool" aria-label="候选词缀与搭配">
          <div class="pool-bar"><h3 class="pool-heading"></h3><p class="pool-guide"></p></div>
          ${groupsFor(b, recipes)}
          <div id="pool-content" tabindex="0"></div>
        </section>
        <div class="receipt" role="status" aria-live="polite" aria-atomic="true"></div>
      </div>`;
      paint('', false, true);
      const pool = el('#pool-content'),
        sheet = el('.sheet-result');
      const selection = s;
      pool.onscroll = () => {
        selection.top = pool.scrollTop;
      };
      sheet.onscroll = () => {
        selection.right = sheet.scrollTop;
      };
    },
  };
}
