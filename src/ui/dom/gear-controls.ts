import type { GearDiscovery } from '@/types/inventory-types';
import { categoryPools, groupPool, knownGroup, missesBeforeLock, type GearKind } from '@/systems/arsenal/loot';
import { catalog } from '@/systems/arsenal/catalog';
import type { InventoryPanelItem, InventoryPanelAction } from './inventory-panel';

function node<T extends keyof HTMLElementTagNameMap>(tag: T, text = '') {
  const x = document.createElement(tag);
  x.textContent = text;
  return x;
}
function picker(label: string, choices: string[][], initial: string) {
  const select = node('select');
  select.setAttribute('aria-label', label);
  for (const [key, name] of choices) select.add(new Option(name, key, false, initial === key));
  // A captured arrow in the engine (or the platform's native menu) must not
  // send Enter to the offering tile while the player is choosing an effect.
  select.addEventListener('keydown', (e) => moveChoice(select, e));
  return select;
}
function moveChoice(select: HTMLSelectElement, e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key))
    return;
  if (CSS.supports('selector(:open)') && select.matches(':open')) return;
  e.preventDefault();
  e.stopPropagation();
  const last = select.options.length - 1;
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? last
    : Math.min(last, Math.max(0, select.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1)));
  if (to === select.selectedIndex) return;
  select.selectedIndex = to;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
type Offering = Pick<InventoryPanelItem, 'direct' | 'offering' | 'quality'>;
export function directPicker(item: Offering, select: (id: string) => void) {
  const options = item.direct!;
  const root = node('div'),
    title = node('strong', '改造'),
    detail = node('div'),
    commit = node('div'),
    terms = node('span'),
    confirm = node('button', '确认替换');
  const choices = picker('选择替换效果', [['', '保留原词缀'], ...options.map((f) => [f.id, f.name])], '');
  root.className = 'gear-choose gear-direct';
  choices.setAttribute('aria-keyshortcuts', 'R');
  title.append(node('kbd', 'R'));
  detail.className = 'direct-preview';
  detail.setAttribute('aria-live', 'polite');
  commit.className = 'direct-commit';
  commit.append(terms, confirm);
  confirm.type = 'button';
  function refresh() {
    const entry = options.find((f) => f.id === choices.value);
    commit.hidden = !entry;
    confirm.disabled = !entry;
    root.classList.toggle('has-proposal', !!entry);
    detail.replaceChildren();
    if (!entry) {
      detail.append(node('p', '首次得点前可替换一次，受染档不变。'));
      return;
    }
    const line = (cls: string, text: string) => {
      const p = node('p', text);
      p.className = cls;
      detail.append(p);
    };
    line('direct-name', `改为 ${entry.result}` + (entry.retained ? `，保留${entry.retained}` : ''));
    line('direct-loss', '失去 ' + entry.loss);
    line('direct-gain', entry.gain);
    if (entry.warning) line('direct-loss', entry.warning);
    terms.textContent = `供奉 ${item.offering!.need} → ${entry.need} 点 · 不可撤销`;
    confirm.setAttribute('aria-label', `确认替换为${entry.result}，仍为${item.quality}，${terms.textContent}`);
  }
  choices.addEventListener('change', refresh);
  refresh();
  confirm.addEventListener('click', () => {
    if (choices.value) select(choices.value);
  });
  root.append(title, choices, detail, commit);
  return root;
}

/** Both the report and altar reserve Tab/Esc for the surrounding panel.
 * A proposal has its own two focus stops and can always be backed out. */
export function directKey(event: KeyboardEvent, panel: HTMLElement, restore: () => void) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  const root = panel.querySelector<HTMLElement>('.gear-direct');
  const choices = root?.querySelector('select');
  const confirm = root?.querySelector('button');
  if (!root || !choices || !confirm) return false;
  if (event.key.toLowerCase() === 'r' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    choices.focus();
  } else if (!root.contains(target)) return false;
  else if (target === choices && CSS.supports('selector(:open)') && choices.matches(':open')) {
    event.stopImmediatePropagation();
    return true;
  } else if (event.key === 'Escape') {
    event.preventDefault();
    if (!event.repeat) {
      choices.selectedIndex = 0;
      choices.dispatchEvent(new Event('change'));
      restore();
    }
  } else if (event.key === 'Tab') {
    event.preventDefault();
    if (target === confirm) choices.focus();
    else if (confirm.disabled || event.shiftKey) restore();
    else confirm.focus();
  } else if (target === confirm && event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault();
  else if (target === choices && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
    // In the inventory this listener runs during capture. Forward the
    // movement to the same native select behaviour as the altar.
    moveChoice(choices, event);
  }
  event.stopImmediatePropagation();
  return true;
}

/** Only a confirmed selection resets the old counter. Switching a base keeps the category streak. */
export function wishPicker(d: GearDiscovery, kind: GearKind, dispatch: (a: InventoryPanelAction) => void) {
  const root = node('div'),
    w = d[kind],
    title = kind === 'weapon' ? '武器' : '防具';
  const group = picker(title + '偏好', [['', '不指定'], ...categoryPools(kind, true).map((x) => [x, x])], w?.group ?? '');
  const current = node('p'),
    conditions = node('p'),
    confirm = node('button', '保存偏好'),
    line = node('div');
  let base: HTMLSelectElement;
  root.className = 'gear-choose';
  confirm.type = 'button';
  current.textContent = w
    ? `${w.group} · 连续未找到 ${w.missed} / 3 次${w.base ? '　' + catalog[w.base]!.name + ' · 同类中未找到 ' + w.missedInGroup + ' / ' + missesBeforeLock(kind) + ' 次' : ''}`
    : '尚未指定';
  function refresh() {
    const id = group.value,
      all = groupPool(id, true),
      allowed = id && knownGroup(d, id, true);
    const previous = id === w?.group ? w?.base : undefined;
    base = picker(
      title + '具体物品',
      [['', '不限物品'], ...(allowed ? all.map((b) => [b.id, b.name]) : [])],
      previous ?? '',
    );
    base.disabled = !allowed;
    line.replaceChildren(group, base);
    function detail() {
      const moving = w && w.group !== group.value,
        changing = w?.base && base.value !== w.base;
      const reason = moving
        ? '更换或取消类别会清空这项进度。'
        : changing
          ? '更换物品将清空物品进度，类别进度保留。'
          : '';
      const done = all.filter((x) => d.seen.includes(x.id)).length;
      conditions.textContent =
        (id
          ? `已发现 ${done} / ${all.length} 件。连续 3 件${title}都不属于这类时，下一件必属这类。` +
            (allowed
              ? `指定物品后，连续 ${missesBeforeLock(kind)} 件同类都没找到它，下一件同类必定是它。`
              : '找到这类的每件装备后，可以指定其中一件。')
          : '') + reason;
      confirm.hidden = (w?.group ?? '') === id && (w?.base ?? '') === base.value;
    }
    base.addEventListener('change', detail);
    detail();
  }
  refresh();
  group.addEventListener('change', refresh);
  confirm.addEventListener('click', () =>
    dispatch({ type: 'wish', kind, group: group.value || null, base: base.value || undefined }),
  );
  root.append(node('strong', title), current, line, conditions, confirm);
  return root;
}
export const gearControlStyles = `
.gear-choose{margin:10px 0;padding:10px 0;border-block:1px solid #a8b6ac55;clear:both;font:14px/1.5 var(--ui-title);color:#cacfc5}
.gear-choose strong{font:600 15px/22px var(--ui-title);margin-right:13px;color:var(--sea,#acccc4)}
#dom-ui-root .gear-choose select{min-width:110px;border:1px solid #8c968669;border-radius:2px;margin:3px 7px 3px 0;color:#e5e3d6;background:#1b2627;padding:4px;font:13px/1.3 var(--ui-font);cursor:pointer}
#dom-ui-root .gear-choose p{white-space:pre-line;font:13px/1.6 var(--ui-font);margin:4px 0 7px}
#dom-ui-root .gear-choose button{cursor:pointer;background:#bf977028;color:#ebbf9e;letter-spacing:1px;border-bottom:1px solid #a47559;padding:5px 8px;font:600 13px/19px var(--ui-title)}
.gear-choose button[hidden]{display:none!important}
#dom-ui-root .gear-choose button:focus-visible,#dom-ui-root .gear-choose button:hover{color:#fff}
.gear-direct {margin:8px 0;padding:6px 0 5px;border-block-color:var(--line)}
#dom-ui-root .gear-direct strong {margin-right:10px;color:var(--ivory)}
#dom-ui-root .gear-direct kbd {margin-left:6px;color:var(--fog);font-size:11px}
#dom-ui-root .gear-direct select {max-width:calc(100% - 68px);margin-right:0}
#dom-ui-root .gear-direct p {margin:4px 0;font:13px/19px var(--ui-font);color:var(--fog);letter-spacing:0;text-wrap:balance}
#dom-ui-root .gear-direct .direct-name {font:600 14px/21px var(--ui-title);color:var(--ivory)}
#dom-ui-root .gear-direct .direct-loss {color:#e9aa95}
#dom-ui-root .gear-direct .direct-gain {color:#acd4c9}
.direct-commit {display:flex;align-items:center;justify-content:space-between;gap:5px;
  margin:7px 0 3px;font:500 13px/19px var(--ui-font);color:var(--ivory)}
.direct-commit button {flex:none}
/* A pending replacement has its own gain, loss and price. Keep the item
   header and native flaw, without the unrelated discard action or old stats. */
#inventory-panel .inventory-detail .gear-direct.has-proposal ~ *,
#inventory-panel .inventory-detail:has(.gear-direct.has-proposal) ~ .inventory-actions,
#defense-inspect-dock .gear-offer:has(.has-proposal) ~ .readout-copy {display:none}
#dom-ui-root .direct-locked {color:var(--fog);font:13px/20px var(--ui-font);letter-spacing:0}
`;
