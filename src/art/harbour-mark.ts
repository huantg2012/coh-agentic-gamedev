/** The launcher and menu display the same hand-lettered gold leaf mark.
 * The heading supplies its searchable, accessible name. */
export function harbourMark(): string {
  return '<img class="harbour-mark" src="/assets/art/last-lamplighter.svg" width="1008" height="234" alt="" draggable="false">';
}

/** A brass sun over the waterline. */
export function tideSeal(): string {
  const ticks = Array.from(
    { length: 48 },
    (_, i) => `<path transform="rotate(${i * 7.5})" d="M0 -19V-${i % 6 === 0 ? 27 : i % 2 ? 21 : 23}"/>`,
  ).join('');
  return `<svg class="tide-seal" viewBox="-141 -40 282 80" stroke="currentColor" fill="none" aria-hidden="true">
    <g stroke-width=".85">${ticks}</g>
    <circle r="16"/><circle r="13" opacity=".5"/>
    <path stroke-width="1.5" d="M-12 0A12 12 0 0 1 12 0" />
    <path d="M-140 1H-44L-40 -2L-36 1H36L40 -2L44 1H140M-10 5H10M-6 9H6M0 -35V-19M0 24V35"/>
    <path fill="currentColor" d="M0 -12L2 0H-2ZM-41 1L-40 0L-39 1L-40 2ZM39 1L40 0L41 1L40 2Z"/>
  </svg>`;
}
