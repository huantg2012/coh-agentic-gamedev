/** The four characters were drawn for this title, on a 100-unit brush grid.
 * Keep the real name in the heading for selection and speech. */
const letters = [
  // 那
  'M7 18L47 13L51 10L59 16L55 20Q54 64 48 79Q46 89 35 90Q34 83 22 78L23 76L37 78Q44 75 45 19L11 23Z ' +
    'M5 37L33 33L37 29L44 35L9 41Z M2 55L30 51L35 46L42 53L6 59Z ' +
    'M22 20L34 21L31 26C29 57 22 79 0 93C18 71 22 52 22 20Z ' +
    'M63 12L69 14L87 9L91 5L101 13L96 16L80 41Q101 53 98 68Q96 77 83 79Q84 73 73 69L74 67Q91 71 88 60Q86 49 76 42L85 15L71 18L71 89L66 99L61 94L62 80Z',
  // 天
  'M15 19L69 13L76 6L88 15L20 23Z M4 44L76 37L84 29L97 39L8 48Z ' +
    'M44 18L59 20L55 25Q53 83 -2 97Q44 75 44 18Z ' +
    'M52 42Q72 77 104 81L103 83L91 85L83 91Q61 78 50 46Z',
  // 之
  'M34 4Q60 8 55 23Q50 30 45 21Q43 13 34 4Z ' +
    'M14 37L71 28L78 23L89 33L82 36Q64 54 36 68L33 67Q58 48 69 33L20 42Z ' +
    'M-2 82L5 83Q20 58 35 65C66 80 82 83 108 79L107 81L94 86L83 93Q61 91 35 71Q24 64 11 92L6 94Z',
  // 后
  'M19 21Q51 15 73 1L86 10L78 11L30 23Q29 77 1 94Q21 64 19 21Z ' +
    'M24 40L81 33L88 25L101 35L24 44Z ' +
    'M34 55L44 57L78 52L84 47L94 54L90 58L86 81L91 85L46 88L43 95L37 96Z ' +
    'M45 61L46 83L76 80L79 57Z',
];

export function harbourMark(): string {
  const glyphs = letters
    .map((d, i) => `<path transform="translate(${[0, 108, 218, 323][i]} ${[3, 2, 5, 0][i]})" d="${d}"/>`)
    .join('');
  // Minute voids in the foil, graded over the gold leaf.
  return `<svg class="harbour-mark" viewBox="-6 -4 441 111" aria-hidden="true">
    <defs>
      <linearGradient id="foil" x1=".1" y1="0" x2=".15" y2="1">
        <stop stop-color="#fffbe7"/><stop offset=".45" stop-color="#f3dfba"/>
        <stop offset=".8" stop-color="#dab585"/><stop offset="1" stop-color="#b58c5b"/>
      </linearGradient>
      <filter id="weathered" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" seed="21" baseFrequency=".45 .72" numOctaves="3" result="grain"/>
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.65" xChannelSelector="R" yChannelSelector="G" result="rough"/>
        <feColorMatrix in="grain" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  4 0 0 0 -.67"/>
        <feComposite in="rough" operator="in"/>
      </filter>
    </defs>
    <g fill="url(#foil)" filter="url(#weathered)">${glyphs}</g>
  </svg>`;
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
