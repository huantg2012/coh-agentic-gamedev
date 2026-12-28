const details = '.decision-aside, .module-report-layout > .readout-detail';

/** Page through the right leaf without advancing the selection on the left. */
export function scrollPanelDetails(panel: HTMLElement | null, event: KeyboardEvent): boolean {
  if (!panel || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return false;
  const page = event.key === 'PageDown' || event.key === 'PageUp';
  const line = event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp');
  if (!page && !line) return false;
  const leaf = panel.querySelector<HTMLElement>(details);
  if (!leaf) return false;
  event.preventDefault();
  event.stopPropagation();
  const direction = event.key.endsWith('Up') ? -1 : 1;
  leaf.scrollTop += direction * (page ? Math.max(42, leaf.clientHeight - 34) : 42);
  return true;
}

/**
 * Preserve reading position when a panel refreshes its contents. Selection changes
 * keep the list nodes alive: replacing the hovered row can itself trigger another
 * enter event and cancel an in-progress wheel/trackpad scroll.
 */
export function renderPanelContent(
  panel: HTMLElement,
  html: string,
  selectionOnly: boolean,
  resetScroll = false,
): void {
  const scrollSelector = '.scroll-area, ' + details;
  const positions = resetScroll
    ? []
    : Array.from(panel.querySelectorAll<HTMLElement>(scrollSelector), (area) => ({
        top: selectionOnly && area.matches(details) ? 0 : area.scrollTop,
        left: area.scrollLeft,
      }));

  if (selectionOnly) {
    const next = document.createElement('template');
    next.innerHTML = html;
    const rowSelector = '.slot-cell, .item-tile, .upgrade-card, .module-report-row';
    const nextRows = next.content.querySelectorAll<HTMLElement>(rowSelector);
    panel.querySelectorAll<HTMLElement>(rowSelector).forEach((row, index) => {
      const nextRow = nextRows[index];
      if (nextRow) {
        row.className = nextRow.className;
        for (const attr of ['aria-pressed', 'aria-selected', 'tabindex']) {
          const value = nextRow.getAttribute(attr);
          if (value !== null) row.setAttribute(attr, value);
        }
      }
    });
    for (const selector of [
      '.device-illustration',
      '.decision-aside',
      '.healing-terms',
      '.module-report-layout > .readout-detail',
      '.key-hint-bar',
    ]) {
      const current = panel.querySelector<HTMLElement>(selector);
      const replacement = next.content.querySelector<HTMLElement>(selector);
      if (current && replacement) current.innerHTML = replacement.innerHTML;
    }
  } else {
    panel.innerHTML = html;
  }

  panel.querySelectorAll<HTMLElement>(scrollSelector).forEach((area, index) => {
    const position = positions[index];
    if (!position) return;
    area.scrollTop = position.top;
    area.scrollLeft = position.left;
  });
  const leaf = panel.querySelector<HTMLElement>(details);
  if (leaf && leaf.scrollHeight > leaf.clientHeight + 1) {
    const hint = document.createElement('span');
    hint.innerHTML = '<kbd>Shift + ↑ ↓</kbd> 翻阅';
    panel.querySelector('.key-hint-bar')?.lastElementChild?.before(hint);
  }
}
