import { get, root, type Entry } from './graph';
import { relations, legend, qualifier } from './relations';
import { mark, dial, stamp, count, symbol } from './ornament';

export function orbit(host: HTMLElement, preview: (n: Entry) => void) {
  const el = (q: string) => host.querySelector<HTMLElement>(q)!;
  const pane = el('#window'),
    circle = el('#chart'),
    filters = el('#filters'),
    explanation = el('#relation'),
    pages = el('#pages'),
    toggle = el('#toggle');
  const satellites = el('#satellites'),
    lines = el('#lines'),
    label = el('#caption'),
    focus = el('#focus');
  el('#dial').innerHTML = dial();
  let scale = 1,
    panX = 0,
    panY = 0;
  let page = 0,
    node = get(root),
    filter = '',
    list = false,
    groups = relations(node),
    origin = '',
    width = 0;
  function reposition() {
    const dx = pane.clientWidth * 0.44 * scale,
      dy = pane.clientHeight * 0.44 * scale;
    panX = Math.max(-dx, Math.min(panX, dx));
    panY = Math.max(-dy, Math.min(panY, dy));
    circle.style.transform = `translate(-50%,-50%) translate(${panX}px,${panY}px) scale(${scale})`;
    el('#zoom').textContent = Math.round(scale * 100) + '%';
  }
  const fit = () => {
    scale = 1;
    panX = panY = 0;
    reposition();
  };
  function magnify(delta: number, x = 0, y = 0) {
    const previous = scale;
    scale = Math.max(0.63, Math.min(2.5, Math.round((scale + delta) * 100) / 100));
    panX = x + ((panX - x) * scale) / previous;
    panY = y + ((panY - y) * scale) / previous;
    reposition();
  }
  let drag: { x: number; y: number; dx: number; dy: number; id: number } | undefined;
  pane.addEventListener('pointerdown', (e) => {
    if (list || e.button !== 0 || (e.target as Element).closest('button,#hero')) return;
    pane.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, dx: panX, dy: panY, id: e.pointerId };
  });
  pane.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    panX = drag.dx + e.clientX - drag.x;
    panY = drag.dy + e.clientY - drag.y;
    reposition();
  });
  pane.addEventListener('lostpointercapture', () => {
    drag = undefined;
  });
  pane.addEventListener(
    'wheel',
    (e) => {
      if (list || e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      const r = pane.getBoundingClientRect();
      magnify(-0.11 * Math.sign(e.deltaY), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    },
    { passive: false },
  );
  function draw() {
    if (host.closest('.studying')) return;
    width = Math.min(pane.clientWidth, pane.clientHeight);
    const size = width < 414 ? 6 : width < 509 ? 8 : width < 573 || !node.children.length ? 10 : 12;
    const slice = groups.get(filter) ?? [];
    explanation.textContent = legend(node, filter);
    const all = Math.max(1, Math.ceil(slice.length / size));
    page = Math.max(0, Math.min(all - 1, page));
    const group = list ? slice : slice.slice(page * size, (page + 1) * size);
    host.classList.toggle('listing', list);
    circle.style.setProperty('--unit', width + 'px');
    circle.style.setProperty('--nodes', String(group.length));
    circle.classList.toggle(
      'annotated',
      group.some((r) => !!qualifier(node, get(r.key))),
    );
    toggle.innerHTML = list ? mark('graph') + '图谱' : mark('list') + '列表';
    pages.innerHTML =
      all > 1 && !list
        ? `<button data-action="prev" aria-label="上一页" ${page === 0 ? 'disabled' : ''}>‹</button>${page + 1} / ${all}<button data-action="next" aria-label="下一页" ${page === all - 1 ? 'disabled' : ''}>›</button>`
        : list
          ? group.length + ' 个条目'
          : node.kind === 'root'
            ? '拖动画布 · 滚轮缩放'
            : '共 ' + slice.length + ' 条关联';
    const paths: string[] = [];
    const arc = group.length;
    // On a small dial, keep the two long side labels away from the caption below the model.
    const phase = arc === 1 || (arc === 3 && width < 320) ? 0.5 : arc === 2 ? 0.25 : arc === 4 ? 0.125 : 0;
    satellites.innerHTML = group
      .map(({ key, label }, i) => {
        const n = get(key),
          a = (i / arc + phase) * 2 * Math.PI,
          s = Math.sin(a),
          c = -Math.cos(a);
        const x = 230 * s,
          y = 230 * c;
        const number = node.children.includes(key) ? count(n) : 0;
        const caption = qualifier(node, n);
        const info = caption || (number && (n.kind === 'section' || n.children.length) ? number + ' 项' : label);
        const type = ['异化代价', '代价来源', '使用代价', '原能力代价', '破封来源'].includes(label)
          ? 'bad'
          : label.includes('机制') || label.includes('构筑')
            ? 'special'
            : '';
        const u = 165 * s,
          v = 165 * c;
        paths.push(
          `<g class="${type}"><path d="M${s * 106} ${c * 106} L${x} ${y}"/><circle cx="${u}" cy="${v}" r="2.85"/><circle cx="${x}" cy="${y}" r="37" opacity=".5"/></g>`,
        );
        return `<button class="orb ${type} ${key === origin ? 'traced' : ''}" data-to="${key}" style="--x:${50 + x / 6.8}%;--y:${50 + y / 6.8}%" title="${n.name} · ${n.desc}">
          <i>${stamp(n)}</i><span>${n.name}${number && n.kind === 'section' ? `<em>${number}</em>` : ''}</span>
          ${list ? `<small>${info} · ${n.desc}</small>` : caption ? `<small>${caption}</small>` : ''}
        </button>`;
      })
      .join('');
    lines.innerHTML = `<svg viewBox="-340 -340 680 680" fill="none">${paths.join('')}</svg>`;
    if (list) pane.scrollTop = 0;
    reposition();
  }
  const observer = new ResizeObserver(() => {
    if (Math.abs(width - Math.min(pane.clientWidth, pane.clientHeight)) > 1) draw();
  });
  observer.observe(pane);
  host.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    if (button.dataset.filter !== undefined) {
      filter = button.dataset.filter;
      for (const item of filters.querySelectorAll('button'))
        item.setAttribute('aria-pressed', String(item.dataset.filter === filter));
      page = 0;
      fit();
      draw();
      return;
    }
    switch (button.dataset.action) {
      case 'fit':
      case 'reset':
        fit();
        break;
      case 'in':
        magnify(0.15);
        break;
      case 'out':
        magnify(-0.15);
        break;
      case 'prev':
        page--;
        fit();
        draw();
        break;
      case 'next':
        page++;
        fit();
        draw();
        break;
      case 'list':
        list = !list;
        fit();
        draw();
        if (!list) preview(node);
        break;
    }
  });
  return (n: Entry, source?: string) => {
    origin = source ?? '';
    page = 0;
    node = n;
    filter = '';
    fit();
    groups = relations(n);
    for (const items of groups.values()) {
      const at = items.findIndex((r) => r.key === origin);
      if (at > 0) items.unshift(items.splice(at, 1)[0]!);
    }
    filter = groups.keys().next().value ?? '';
    filters.innerHTML =
      groups.size <= 1
        ? ''
        : [...groups]
            .map(
              ([name, rows]) =>
                `<button data-filter="${name}" aria-pressed="${filter === name}">${name} <em>${rows.length}</em></button>`,
            )
            .join('');
    filters.scrollLeft = 0;
    const picture = n.image || n.key === root;
    focus.classList.toggle('symbol', !picture);
    label.innerHTML = picture
      ? `<button data-view="object" title="旋转查看实物">${n.key === root ? '三叉戟' : n.name} ${mark('reset')}</button>`
      : `<div>${symbol(n)}<strong>${n.name}</strong></div>`;
    draw();
    preview(n);
  };
}
