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
  select.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key))
      return;
    if (CSS.supports('selector(:open)') && select.matches(':open')) return;
    e.preventDefault();
    e.stopPropagation();
    const last = select.options.length - 1;
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? last
          : Math.min(last, Math.max(0, select.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1)));
    if (to === select.selectedIndex) return;
    select.selectedIndex = to;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return select;
}
export function directPicker(options: NonNullable<InventoryPanelItem['direct']>, select: (id: string) => void) {
  const root = node('div'),
    title = node('strong', '供奉前改造'),
    detail = node('p'),
    confirm = node('button', '确认替换 · 需 4 点');
  const choices = picker('选择替换效果', [['', '保留原词缀 · 需 3 点'], ...options.map((f) => [f.id, f.name])], '');
  root.className = 'gear-choose';
  confirm.type = 'button';
  confirm.hidden = true;
  choices.addEventListener('change', () => {
    const entry = options.find((f) => f.id === choices.value);
    detail.textContent = entry?.explanation ?? '供奉进度达到 1 点后，就不能再改造词缀。';
    confirm.hidden = !entry;
  });
  detail.textContent = '供奉进度达到 1 点后，就不能再改造词缀。';
  confirm.addEventListener('click', () => {
    if (choices.value) select(choices.value);
  });
  root.append(title, choices, detail, confirm);
  return root;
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
`;
