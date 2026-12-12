/** Original etched symbols used by both the field instruments and the journal. */
const marks = {
  flame:
    'M16 2C19 10 28 13 25 22A10 10 0 0 1 6 20Q6 15 11 11L12 16Q17 10 16 2ZM16 15Q24 24 16 29Q9 25 16 15Z',
  waves:
    'M3 12Q7 8 12 12T22 12T30 12M3 18Q7 14 12 18T22 18T30 18M3 24Q7 20 12 24T22 24T30 24M16 2V8M13 5L16 2L19 5',
  heart: 'M16 27L4 15C-1 6 11 1 16 9C21 1 33 6 28 15ZM2 16H11L14 12L17 20L20 16H30',
  drop: 'M16 2C15 9 6 13 6 19A10 10 0 1 0 26 19C26 13 17 7 16 2ZM10 19Q10 24 15 25M14 16L16 12L18 16L16 20Z',
  lamp: 'M10 8L13 5A3 3 0 1 1 19 5L22 8M6 11L10 8H22L26 11H6ZM8 12L10 25H22L24 12M12 12L13 24M20 12L19 24M7 28L10 25H22L25 28H7ZM16 15V21',
  ledger: 'M6 6L24 3V25L6 28ZM10 6V27M14 11L21 10M14 15L21 14M24 8L27 7V28L9 30',
  pack: 'M11 7V4H21V7M8 7H24L26 12V27H6V12ZM6 12L16 17L26 12M14 15V19H18V15M6 16H3V25H6M26 16H29V25H26M10 23H22',
  wound: 'M17 2L9 13L13 17L7 29L23 15L19 11L24 3L15 12M7 8L3 15L7 22M26 10L29 16L25 24',
  core: 'M16 3A13 13 0 1 0 16.01 3M16 7A9 9 0 1 0 16.01 7M16 1V11M16 21V31M1 16H11M21 16H31M16 12L20 16L16 20L12 16Z',
  storage: 'M4 7H28V26H4ZM4 14H28M10 7V26M22 7V26M14 13V18H18V13',
  purifier: 'M16 2V23M7 12H25L21 19H11ZM5 22Q10 19 16 22T27 22M5 27Q10 24 16 27T27 27M12 6L16 2L20 6',
  growth: 'M16 29V12Q16 5 23 3Q24 10 16 12ZM16 22Q4 22 4 11Q14 11 16 22ZM16 26Q17 16 28 16Q28 26 16 26Z',
  offering: 'M4 16H28Q26 24 16 24Q6 24 4 16ZM16 24V29M10 29H22M16 2L19 8L16 14L13 8ZM6 6L9 11M26 6L23 11',
  rest: 'M4 22L28 28M4 28L28 22M15 19Q5 16 12 9L13 13L18 2Q19 8 23 12Q24 18 15 19Z',
  rift: 'M18 2L13 12L18 15L13 30M12 5Q-2 16 10 27M22 5Q34 17 20 27M10 11L6 17L10 21M22 11L26 16L22 21',
  pause: 'M10 8H13V24H10ZM19 8H22V24H19ZM16 2A14 14 0 1 0 16.01 2',
  return: 'M16 2L28 15H23V27H9V15H4ZM16 10V22M12 17L16 22L20 17',
  danger: 'M16 2L30 27H2ZM16 11V18M16 22V23',
  blade: 'M6 28L14 20M8 16L17 25M12 17L24 4L29 3L28 9L16 21M4 25L8 29',
};
export type SymbolName = keyof typeof marks;
export function glyph(name: SymbolName) {
  return `<svg aria-hidden="true" class="engraving" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="${marks[name]}"/></svg>`;
}
export function instrument(name: SymbolName, phase = '') {
  const graduations = Array.from(
    { length: 60 },
    (_, i) =>
      `<path transform="rotate(${6 * i} 50 50)" d="M50 5v${i % 5 ? 3 : 7}" stroke-width="${i % 5 ? 0.72 : 1.65}"/>`,
  ).join('');
  return `<span aria-hidden="true" class="instrument" data-phase="${phase}">
 <svg viewBox="0 0 100 100" class="bezel" fill="none" stroke="currentColor">
 <circle cx="50" cy="50" r="46.8" stroke-dasharray="68 5.51" transform="rotate(3 50 50)"/>
 <g opacity=".77">${graduations}</g>
 <circle cx="50" cy="50" r="35" stroke-width=".8"/>
 <path d="M15 50H0M85 50H100M50 15V0M50 85V100"/>
 <circle class="meter" pathLength="100" cx="50" cy="50" r="39" stroke-width="3.4" transform="rotate(-90 50 50)"/>
 <path class="index" d="M47 7L50 15L53 7Z" fill="currentColor"/>
 </svg>${glyph(name)}</span>`;
}
// The corona of the title is drawn at native resolution. It uses the same
// graduations as the much smaller health and tide indicators.
export function eclipse() {
  const rays = Array.from({ length: 176 }, (_, i) => {
    const n = i % 11 === 0 ? 49 : i % 4 === 0 ? 26 : 4 + 13 * Math.sin(i * 13.21) ** 2;
    return `<path transform="rotate(${(i * 360) / 176})" opacity="${i % 4 ? 0.52 : 0.9}" d="M0 -63v-${n.toFixed(1)}"/>`;
  }).join('');
  return `<svg class="occultation" viewBox="-150 -130 300 260" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".85">
 <defs><radialGradient id="corona"><stop stop-color="#ffc56d" stop-opacity=".78"/><stop offset=".53" stop-color="#ed9042" stop-opacity=".36"/><stop offset="1" stop-color="#f7a655" stop-opacity="0"/></radialGradient></defs>
 <circle r="103" fill="url(#corona)" stroke="none"/>
 <g class="rays">${rays}</g>
 <circle r="93" stroke-dasharray="1 4"/><circle r="56" stroke-width="1.6"/><circle r="84" opacity=".54"/>
 <circle r="51" fill="#0b1618"/><path d="M-50 0A50 50 0 0 1 50 0A52 58 0 0 0 -50 0" fill="#ffe5ae"/>
 <path d="M0 -126V-53M-145 0H-38M145 0H38M0 126V-53M-118 -4L-114 0L-118 4L-122 0ZM118 -4L114 0L118 4L122 0Z"/>
 <path d="M0 -39L-10 4L-19 22L-5 16L0 32L5 16L19 22L10 4Z" stroke-width="1.6"/>
 <path d="M0 -24L-4 4L0 13L4 4Z" fill="#fff1bf"/>
 <path d="M-54 35Q-31 30 0 36T54 35M-44 42Q-23 37 0 43T44 42M-32 49Q-14 45 0 50T32 49" stroke="#85bbb7" stroke-width="1.7"/>
 </svg>`;
}

/** More of the dial is swallowed by ink at each departure grade. */
export function gradeSign(grade: string) {
  const count = grade === 'low' ? 1 : grade === 'medium' ? 2 : 3;
  const segments = [0, 1, 2]
    .map(
      (i) =>
        `<circle cx="24" cy="24" r="19" pathLength="120" transform="rotate(${i * 120 - 87} 24 24)" stroke-dasharray="38 82" stroke-width="2.2" opacity="${i < count ? 1 : 0.18}"/>`,
    )
    .join('');
  return `<svg aria-hidden="true" class="grade-sign" viewBox="0 0 48 48" fill="none" stroke="currentColor">
 ${segments}<circle cx="24" cy="24" r="14" opacity=".6"/>
 <path d="M24 8V40M8 24H40" opacity=".4"/>
 <path d="M24 12C22 19 16 22 16 27A8 8 0 0 0 32 27C32 22 26 19 24 12Z" fill="currentColor" fill-opacity="${count * 0.225}"/>
 <path d="M19 27Q20 31 23 31"/><circle cx="24" cy="24" r="23" stroke-dasharray="1 3" opacity=".72"/>
 </svg>`;
}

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
 <g stroke="var(--gold)"><g opacity=".48">${rays}</g><path d="M126 82a34 34 0 1 1 68 0M134 80a26 26 0 1 1 52 0"/>
 <path opacity=".6" d="M12 99H308M60 60V170M260 60V170" stroke-dasharray="2 5"/></g>
 <g stroke="var(--sea)">${swell}</g>
 <g stroke="var(--gold)"><path d="M${x} 34V166"/><circle cx="${x}" cy="${y}" r="8" fill="var(--ink)"/><circle cx="${x}" cy="${y}" r="3" fill="var(--gold)"/></g></svg>`;
}
