/** Keep the closing action visible while a long receipt scrolls by wheel,
 * trackpad or keys. Hints only appear when there is actually more to read. */
export function bindReportScroll(panel: HTMLElement): () => void {
  const area = panel.querySelector<HTMLElement>('.scroll-area');
  const hint = panel.querySelector<HTMLElement>('[data-report-scroll]');
  if (!area || !hint) return () => {};
  const update = () => {
    const limit = area.scrollHeight - area.clientHeight;
    hint.hidden = limit <= 1;
    area.classList.toggle('more-below', area.scrollTop < limit - 1);
    area.classList.toggle('more-above', area.scrollTop > 1);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || hint.hidden) return;
    const page = Math.max(area.clientHeight - 30, 44);
    const targets: Record<string, number> = {
      PageDown: area.scrollTop + page,
      PageUp: area.scrollTop - page,
      ArrowUp: area.scrollTop - 42,
      ArrowDown: area.scrollTop + 42,
      Home: 0,
      End: area.scrollHeight,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    area.scrollTop = next;
  };
  const observer = new ResizeObserver(update);
  observer.observe(area);
  const contents = area.firstElementChild;
  if (contents) observer.observe(contents);
  area.addEventListener('scroll', update, { passive: true });
  document.addEventListener('keydown', onKey);
  update();
  return () => {
    observer.disconnect();
    area.removeEventListener('scroll', update);
    document.removeEventListener('keydown', onKey);
  };
}
