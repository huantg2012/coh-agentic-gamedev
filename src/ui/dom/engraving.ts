// Profile of the three phases, independent of the forecast (which may still be uncertain).
export function tidePlate(phase: 'rise' | 'crest' | 'ebb') {
  const [x, y] = { rise: [60, 115], crest: [160, 77], ebb: [260, 115] }[phase];
  const swell = Array.from(
    { length: 14 },
    (_, i) =>
      `<path opacity="${0.95 - i * 0.055}" transform="translate(0 ${i * 5})" d="M8 113Q34 125 60 115C100 99 126 77 160 77S220 99 260 115Q286 125 312 113"/>`,
  ).join('');
  const rays = Array.from(
    { length: 61 },
    (_, i) =>
      `<path transform="rotate(${i * 3 - 90} 160 80)" d="M160 41V${i % 5 === 0 ? 5 : 17 + (i % 3) * 5}"/>`,
  ).join('');
  return `<svg class="tide-plate" aria-hidden="true" viewBox="0 0 320 200" fill="none" stroke-width="1">
 <g stroke="var(--patina)"><g opacity=".48">${rays}</g><path d="M126 82a34 34 0 1 1 68 0M134 80a26 26 0 1 1 52 0"/>
 <path opacity=".6" d="M12 99H308M60 60V170M260 60V170" stroke-dasharray="2 5"/></g>
 <g stroke="var(--sea)">${swell}</g>
 <g stroke="var(--patina)"><path d="M${x} 34V166"/><circle cx="${x}" cy="${y}" r="8" fill="var(--ink)"/><circle cx="${x}" cy="${y}" r="3" fill="var(--patina)"/></g></svg>`;
}
