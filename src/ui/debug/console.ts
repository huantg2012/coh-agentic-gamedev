import type Phaser from 'phaser';
import { qualities, power } from '@/generated/arsenal-data';
import { CATALOG_QUALITIES } from '@/generated/contaminant-catalog-data';
import { audioManager } from '@/managers/audio-manager';
import { saveManager } from '@/managers/save-manager';
import { inventoryStore as store } from '@/systems/inventory-store';
import { charms, isWeapon, statDefs, type Affix, type Mechanism } from '@/systems/arsenal/catalog';
import { publicItemName } from '@/systems/arsenal/manifest';
import { gradedModelId, outfitIcon } from '@/systems/outfit/catalog';
import { grantEntries, grantOptions, maxBatch, type GrantRequest, type GrantEntry } from '@/systems/debug-grant';
import { inventoryPanel } from '../dom/inventory-panel';
import { pauseMenu } from '../dom/pause-menu';
import { getDomUiRoot } from '../dom/panel-styles';
import { inventoryError } from '../inventory-presenter';
import { grantLine, grantQualityName, parseCommand, matches, metrics, destinations, suggestion, type Metric } from './commands';
import { atBase, currentScene, inRift, Monitor, sceneName } from './monitor';
import './console.css';

const tabs = ['发放物品', '调试信息', '命令帮助'];
const filters = ['全部', '武器', '防具', '污染物', '灯饰'];
const examples = [
  ['grant 长矛', '发放沾染长矛，存进净化室仓库'],
  ['grant 羊角锤 尽染 2', '发放两把尽染羊角锤，分别生成词缀'],
  ['grant 钢盔 侵染 equip', '在净化室发放并戴上钢盔'],
  ['grant 琥珀甲虫 精良 bag', '在裂隙发到随身背包，计入负重'],
  ['fps on', '在游戏画面显示帧率和帧耗时'],
  ['hud off', '关闭全部调试信息'],
];
const tpl = `
<header><h2><span>›_</span> 调试控制台</h2><nav>${tabs.map((t, i) => `<button data-tab="${i}">${t}</button>`).join('')}</nav>
  <button data-close aria-label="关闭调试控制台">Esc　×</button></header>
<div class="dc-bar"><b>›</b><input type="text" aria-label="搜索物品或输入命令" autocomplete="off" spellcheck="false" maxlength="180"
 placeholder="输入中文名、编号或命令，例如 长矛、grant 长矛 尽染、fps on"><button data-clear aria-label="清空输入">×</button><button data-enter>执行 ↵</button></div>
<section class="dc-grant"><div class="dc-pick">
  <div class="dc-filters">${filters.map((t) => `<button data-filter="${t}">${t}</button>`).join('')}<small></small></div>
  <div class="dc-items" aria-label="选择物品"></div></div>
  <div class="dc-detail"></div>
</section>
<section class="dc-stats" hidden></section>
<section class="dc-help" hidden>
<h3>点选示例填入命令，按 Enter 执行</h3>
<div>${examples.map(([line, text], i) => `<button data-example="${i}"><code>${line}</code><span>${text}</span><b>↗</b></button>`).join('')}</div>
<p>grant　物品名或编号　受染档或品质　数量　去向　前后缀</p>
<p>只指定物品时，默认发放最低档 1 件入库。武器和防具也接受旧品质名。</p>
<p>用 ↑ ↓ 选物品，Tab 补全。输入框为空时按 ↑ 查找已执行的命令。F2 或反引号开关控制台。</p>
</section>
<footer><strong></strong><span role="status"></span></footer>`;

function describe(e: GrantEntry, rank: GrantRequest['rank']) {
  const b = e.base;
  if (b && isWeapon(b)) {
    const range = power[b.power - 1]![rank];
    return '基础伤害 ' + range.join('–') + '　距离 ' + b.reach + '　目标 ' + b.targets;
  }
  if (b) return '重量 ' + (b.weight_tenths / 10).toFixed(1) + '　' + b.shape;
  if (charms[e.id]) return charms[e.id]!.hint;
  return e.relic!.description + ' · ' + (e.relic!.baseUses + CATALOG_QUALITIES[qualities[rank].id]!.extraUses) + ' 次';
}
function choices(options: readonly (Affix | Mechanism)[], label: string, value?: string) {
  return (
    '<option value="">' +
    label +
    '</option>' +
    options
      .map((a) => {
        const note = 'side' in a ? statDefs[a.stat]!.name : '机制';
        return `<option value="${a.id}" ${a.id === value ? 'selected' : ''}>${a.name} · ${note}</option>`;
      })
      .join('')
  );
}

export function installConsole(game: Phaser.Game) {
  const monitor = new Monitor(game);
  const modal = document.createElement('dialog');
  modal.id = 'debug-console';
  modal.setAttribute('aria-label', '调试控制台');
  modal.innerHTML = tpl;
  const get = <T extends HTMLElement = HTMLElement>(q: string) => modal.querySelector<T>(q)!;
  const input = get<HTMLInputElement>('.dc-bar input');
  const log = get('footer span');
  const detail = get('.dc-detail');
  const list = get('.dc-items');
  let owner: Phaser.Scene | undefined,
    pausedHere = false,
    tab = 0;
  let filter = filters[0]!,
    results = grantEntries,
    selected = results[0]!;
  let request: GrantRequest = { id: selected.id, rank: 0, quantity: 1, dest: 'stash' };
  const history: string[] = [];
  let index = -1;
  const report = (message: string, error = false) => {
    log.textContent = message;
    log.classList.toggle('dc-error', error);
  };
  function allowed() {
    if (!owner || saveManager.hasPendingSave() || saveManager.hasUncommittedNewRecord()) return false;
    if (atBase(owner))
      return !!owner.debugReadout() && !store.hasFrameTransaction() && store.getRun()?.status !== 'active';
    return (
      inRift(owner) && !!owner.debugReadout() && store.hasFrameTransaction() && store.getRun()?.status === 'active'
    );
  }
  function resetLine(line = '') {
    index = -1;
    input.value = line;
    get('[data-clear]').hidden = !line;
  }
  function selectItem(e: GrantEntry) {
    if (request.id !== e.id) request = { ...request, id: e.id, prefix: undefined, suffix: undefined };
    selected = e;
    for (const item of list.querySelectorAll<HTMLElement>('[data-item]')) {
      const active = item.dataset.item === e.id;
      item.setAttribute('aria-pressed', String(active));
      item.tabIndex = active ? 0 : -1;
      if (active) item.scrollIntoView({ block: 'nearest' });
    }
    renderDetail();
  }
  function renderItems(query = '') {
    results = matches(query).filter((e) => filter === '全部' || e.group === filter);
    get('.dc-filters small').textContent = results.length + ' 件';
    modal
      .querySelectorAll<HTMLElement>('[data-filter]')
      .forEach((b) => b.setAttribute('aria-pressed', String(filter === b.dataset.filter)));
    list.innerHTML = results
      .map(
        (e) =>
          `<button data-item="${e.id}"><img src="${outfitIcon(e.id)}" alt="" loading="lazy"><span>${e.name}<code>${e.id}</code></span><small>${e.kind}</small></button>`,
      )
      .join('');
    if (results.length) selectItem(results.includes(selected) ? selected : results[0]!);
    else {
      list.innerHTML = '<p>没有匹配的物品</p>';
      detail.innerHTML = '<p>试试「矛」「手部」或「主动」。<br>用命令帮助查看可执行的示例。</p>';
    }
  }
  function renderDetail() {
    const { base, id, name, group, kind } = selected;
    const { rank, quantity, dest, prefix, suffix } = request;
    const pools = base && grantOptions(base, rank, prefix);
    const alternative = owner && inRift(owner) ? 'bag' : 'equip';
    const affix = pools && rank > 0;
    const hint =
      dest === 'bag'
        ? '计入负重，撤离后可装配。阵亡会遗失。'
        : dest === 'equip'
          ? kind === '主动'
            ? '优先使用空槽，已满时替换首个主动道具。'
            : '替换同部位的装备，原件退回仓库。'
          : '存入净化室仓库，不占本趟负重。';
    const model = base ? gradedModelId(id,rank+1) : id;
    detail.innerHTML = `<div class="dc-art"><figure><img src="${outfitIcon(model)}" alt=""></figure>
      <div><small>${group}　/　${kind}</small><h3>${name}</h3><p>${describe(selected, rank)}</p></div></div>
      ${group === '灯饰' ? '' : `<div class="dc-row"><label>${base ? '受染' : '品质'}</label><div class="dc-buttons">${qualities.map((_, i) => `<button data-rank="${i}" aria-pressed="${i === rank}">${grantQualityName(selected, i as GrantRequest['rank'])}</button>`).join('')}</div></div>`}
      ${
        affix
          ? `<div class="dc-row"><label>词缀</label><select aria-label="前缀" data-affix="prefix">${choices(pools.first, rank === 1 && suffix ? '无前缀' : '随机前缀', prefix)}</select>
      <select aria-label="后缀" data-affix="suffix" ${pools.second.length ? '' : 'disabled'}>${pools.second.length ? choices(pools.second, '随机后缀', suffix) : '<option>无后缀</option>'}</select></div>`
          : `<div class="dc-explain">${base ? '侵染及以上档位可以选取词缀。' : group === '灯饰' ? '发放后即可在提灯上选择此灯饰。' : '已鉴定，可在出发前装入道具槽。'}</div>`
      }
      <div class="dc-row"><label>数量</label><div class="dc-step">
      <button data-step="-1" aria-label="减少一件" ${quantity === 1 ? 'disabled' : ''}>−</button>
      <input aria-label="发放数量" value="${quantity}" type="number" min="1" max="${maxBatch}" ${dest === 'equip' ? 'disabled' : ''}>
      <button data-step="1" aria-label="增加一件" ${quantity === maxBatch || dest === 'equip' ? 'disabled' : ''}>+</button></div>
      <div class="dc-buttons">${(['stash', alternative] as const).map((k) => `<button data-dest="${k}" aria-pressed="${k === dest}">${k === 'stash' ? '存入仓库' : k === 'bag' ? '随身携带' : '立即装配'}</button>`).join('')}</div></div>
      <small class="dc-note">${hint}</small>
      <button class="dc-preview" title="把这条命令填入输入框" data-fill><code></code>↗</button>
      <button data-grant ${allowed() ? '' : 'disabled'}>${allowed() ? '发放 ' + name + '　× ' + quantity : '进入净化室或裂隙后可发放'}</button>`;
    get('[data-fill] code').textContent = grantLine(request);
  }

  function showStats() {
    get('.dc-stats').innerHTML =
      `<div><h3>游戏内显示</h3><button data-corner>位置 · ${monitor.anchor} ↻</button><button data-off>全部关闭</button></div>` +
      metrics
        .map(
          (m) => `<button data-toggle="${m.id}" role="switch" aria-checked="${monitor.enabled(m.id)}">
      <b>${m.name}</b><span>${m.hint}</span><code>${m.id} ${monitor.enabled(m.id) ? 'on' : 'off'}</code><i></i></button>`,
        )
        .join('') +
      '<p>开关和位置保存在本机。战斗数据只在裂隙中显示。</p>';
  }
  function switchTab(next: number) {
    tab = next;
    modal
      .querySelectorAll<HTMLElement>('[data-tab]')
      .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tab) === tab)));
    modal.querySelectorAll('section').forEach((s, i) => (s.hidden = i !== tab));
    if (tab === 1) showStats();
    report(
      ['点选物品和参数即可发放，操作会写入当前存档。', '点击开关，合上控制台后即可查看。', '选择示例只会填入命令。'][
        tab
      ]!,
    );
  }
  function remember(line: string) {
    if (history[0] !== line) history.unshift(line);
    history.length = Math.min(20, history.length);
    index = -1;
  }
  function grant(r: GrantRequest) {
    if (!owner || !allowed()) return report('请先进入净化室或裂隙，等待场景和保存完成。', true);
    const result = store.grantForDebug(r);
    if (!result.ok) {
      const reason = result.error;
      return report(
        reason === 'run-active'
          ? '裂隙中不能换装，请改选入库或随身。'
          : reason === 'overweight'
            ? '超过负重上限，未发放。可改选存入仓库。'
            : reason === 'incompatible'
              ? '装配冲突，未发放。可改选存入仓库。'
              : inventoryError(reason),
        true,
      );
    }
    if (inRift(owner) && !owner.flushRuntimeCheckpoint()) {
      pauseMenu.discard();
      close(false);
      return;
    }
    const item = store.getItem(result.value[0]!)!;
    remember(grantLine(r));
    resetLine();
    if (inventoryPanel.isOpen()) inventoryPanel.update();
    report(
      (r.dest === 'bag' ? '已放入随身背包' : '已' + destinations[r.dest]) +
        '　' +
        (selected.group === '灯饰' ? '' : grantQualityName(selected, r.rank) + ' · ') +
        (r.quantity === 1 ? publicItemName(item) : selected.name) +
        ' × ' +
        r.quantity +
        '　已保存',
    );
  }
  function toggle(id: Metric | 'hud', value?: boolean) {
    const on = monitor.toggle(id, value);
    remember(id + ' ' + (on ? 'on' : 'off'));
    resetLine();
    switchTab(1);
    report((metrics.find((m) => m.id === id)?.name ?? '全部调试信息') + (on ? '已开启' : '已关闭'));
    input.focus();
  }
  function preview() {
    const cmd = parseCommand(input.value);
    get('[data-clear]').hidden = !input.value;
    if (cmd.kind === 'monitor') {
      switchTab(1);
      report('按 Enter 执行，或直接点选开关。');
      return;
    }
    if (cmd.kind === 'help') {
      switchTab(2);
      return;
    }
    if (cmd.kind === 'error' && cmd.query === undefined) {
      switchTab(1);
      report(cmd.message, true);
      return;
    }
    const hint = cmd.kind === 'search' && suggestion(input.value);
    if (hint) {
      switchTab(hint.id === 'grant' ? 0 : hint.id === 'help' ? 2 : 1);
      if (tab === 0) {
        filter = filters[0]!;
        renderItems();
      }
      report('按 Tab 补全「' + hint.id + '」 · ' + hint.name + '，或直接点选。');
      return;
    }
    switchTab(0);
    filter = filters[0]!;
    if (cmd.kind === 'grant') {
      request = cmd.request;
      renderItems(request.id);
      report('按 Enter 发放，或在右侧调整参数。');
    } else if (cmd.kind === 'error') {
      renderItems(cmd.query ?? '');
      report(cmd.message, !results.length || input.value.trim().split(/\s+/).length > 2);
      const button = detail.querySelector('button[data-grant]');
      if (button && input.value.trim().split(/\s+/).length > 2) button.setAttribute('disabled', '');
    } else renderItems(cmd.query);
  }
  function fill(line: string) {
    resetLine(line);
    preview();
    input.focus();
    input.setSelectionRange(line.length, line.length);
  }
  function execute() {
    const cmd = parseCommand(input.value);
    const hint = cmd.kind === 'search' && suggestion(input.value);
    if (hint) return fill(hint.id + ' ');
    if (cmd.kind === 'monitor') toggle(cmd.id, cmd.value);
    else if (cmd.kind === 'grant') {
      request = cmd.request;
      selectItem(grantEntries.find((e) => e.id === request.id)!);
      grant(request);
    } else if (cmd.kind === 'search' && results.length && tab === 0) fill('grant ' + selected.id + ' ');
    else preview();
  }
  function change(r: Partial<GrantRequest>) {
    request = { ...request, ...r };
    if (request.dest === 'equip') request.quantity = 1;
    if (input.value) resetLine(grantLine(request));
    renderDetail();
    report('操作会写入当前存档。');
  }
  modal.onclick = (event) => {
    const button = (event.target as Element).closest('button');
    if (!button || button.disabled) return;
    const d = button.dataset;
    if ('close' in d) close();
    else if ('clear' in d) fill('');
    else if ('enter' in d) execute();
    else if ('tab' in d) {
      resetLine();
      switchTab(Number(d.tab));
      if (!tab) renderItems();
    } else if (d.filter) {
      filter = d.filter;
      resetLine();
      renderItems();
    } else if (d.item) {
      selectItem(results.find((e) => e.id === d.item)!);
      resetLine();
      report('选择发放参数，确认后发放。');
    } else if (d.rank) change({ rank: Number(d.rank) as GrantRequest['rank'], prefix: undefined, suffix: undefined });
    else if (d.dest) change({ dest: d.dest as GrantRequest['dest'] });
    else if (d.step) change({ quantity: request.quantity + Number(d.step) });
    else if ('fill' in d) fill(grantLine(request));
    else if ('grant' in d) grant(request);
    else if (d.example) fill(examples[Number(d.example)]![0]!);
    else if (d.toggle) toggle(d.toggle as Metric);
    else if ('off' in d) toggle('hud', false);
    else if ('corner' in d) {
      monitor.move();
      showStats();
      get('[data-corner]').focus();
    }
  };
  modal.onchange = (e) => {
    const control = e.target;
    if (control instanceof HTMLSelectElement) {
      if (control.dataset.affix === 'prefix') change({ prefix: control.value || undefined, suffix: undefined });
      else change({ suffix: control.value || undefined });
    }
  };
  detail.oninput = (e) => {
    const control = e.target;
    if (!(control instanceof HTMLInputElement) || control.type !== 'number') return;
    // Keep the input and action button mounted through focus changes.
    const valid = control.checkValidity() && !!control.value;
    const button = get<HTMLButtonElement>('[data-grant]');
    button.disabled = !valid || !allowed();
    get<HTMLButtonElement>('[data-fill]').disabled = !valid;
    if (!valid) return report('数量请填 1 至 ' + maxBatch + ' 的整数。', true);
    request.quantity = control.valueAsNumber;
    get<HTMLButtonElement>('[data-step="-1"]').disabled = request.quantity === 1;
    get<HTMLButtonElement>('[data-step="1"]').disabled = request.quantity === maxBatch;
    if (input.value) resetLine(grantLine(request));
    get('[data-fill] code').textContent = grantLine(request);
    if (!button.disabled) button.textContent = '发放 ' + selected.name + '　× ' + request.quantity;
    report('操作会写入当前存档。');
  };
  input.oninput = () => {
    index = -1;
    preview();
  };
  function open() {
    const scene = currentScene(game);
    if (
      !scene ||
      modal.open ||
      document.querySelector('#inventory-settlement-retry') ||
      (pauseMenu.isOpen() && !document.querySelector('.pause-menu-panel[data-mode=root]'))
    )
      return;
    if (inRift(scene) || atBase(scene)) {
      if (!scene.debugReadout()) return;
    } else if (scene.scene.key !== 'MainMenuScene') return;
    if (inRift(scene) && !pauseMenu.isOpen() && !scene.prepareForPause()) return;
    owner = scene;
    pausedHere = !pauseMenu.isOpen() && scene.sys.isActive();
    scene.input.keyboard?.resetKeys();
    if (pausedHere) {
      scene.sys.pause();
      audioManager.pauseAll();
    }
    scene.events.once('shutdown', shutdown);
    if (!modal.isConnected) getDomUiRoot().append(modal);
    modal.showModal();
    get('footer strong').textContent = sceneName(scene);
    if (request.dest !== 'stash') request.dest = 'stash';
    resetLine();
    filter = filters[0]!;
    switchTab(atBase(scene) || inRift(scene) ? 0 : 1);
    renderItems();
    input.focus({ preventScroll: true });
  }
  function shutdown() {
    close(false);
  }
  function close(resume = true) {
    if (!owner) return;
    const scene = owner;
    owner = undefined;
    scene.events.off('shutdown', shutdown);
    modal.close();
    scene.input.keyboard?.resetKeys();
    if (resume && pausedHere && scene.sys.isPaused() && !pauseMenu.isOpen()) {
      scene.sys.resume();
      audioManager.resumeAll();
    }
  }
  modal.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  function key(e: KeyboardEvent) {
    const shortcut =
      (e.code === 'Backquote' || e.code === 'F2') && !e.altKey && !e.metaKey && !e.ctrlKey && !e.isComposing;
    if (!modal.open && !shortcut) return;
    e.stopImmediatePropagation();
    if (e.type === 'keyup' || e.isComposing || e.keyCode === 229) return;
    if (shortcut || e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) {
        if (modal.open) close();
        else open();
      }
      return;
    }
    if (e.target !== input) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) execute();
    } else if (e.key === 'Tab' && !e.shiftKey && input.value) {
      const cmd = parseCommand(input.value);
      const hint = cmd.kind === 'search' && suggestion(input.value);
      if (hint) {
        e.preventDefault();
        fill(hint.id + ' ');
      } else if (tab === 0 && results.length && cmd.kind !== 'grant') {
        e.preventDefault();
        fill('grant ' + selected.id + ' ');
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      if (!input.value || index >= 0) {
        index = Math.max(-1, Math.min(history.length - 1, index - step));
        input.value = history[index] ?? '';
        preview();
      } else if (results.length && tab === 0) {
        selectItem(results[(results.indexOf(selected) + step + results.length) % results.length]!);
      }
    }
  }
  const abort = new AbortController();
  for (const name of ['keydown', 'keyup'] as const)
    window.addEventListener(name, key, { capture: true, signal: abort.signal });
  pauseMenu.setConsoleOpener(open);
  game.events.once('destroy', () => {
    close(false);
    abort.abort();
    pauseMenu.setConsoleOpener();
    monitor.destroy();
    modal.remove();
  });
}
