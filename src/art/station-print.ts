import type { ModuleType } from '@/managers/game-state';

/** Section drawings of the pump hall. The silhouettes follow the flue,
 * nine-drawer store, coupled settling tanks and gimbal in the actual room.
 * Small cuts are drawn as groups, never as a new filter per control. */
const repeat = (count: number, draw: (n: number) => string) =>
  Array.from({ length: count }, (_, n) => draw(n)).join('');

function rim(cx: number, cy: number, r: number, n: number) {
  return `<g transform="translate(${cx} ${cy})">
    <circle r="${r}" stroke-width="1.8"/><circle r="${r - 4}" opacity=".6"/>
    ${repeat(n, (i) => `<path transform="rotate(${(i * 360) / n})" d="M0 -${r - 1}v3" stroke-width="1.6"/>`)}
  </g>`;
}
function wheel(x: number, y: number, r: number) {
  return `<g transform="translate(${x} ${y})">
    ${rim(0, 0, r, 16)}
    <g stroke-width="2">${repeat(8, (i) => `<path transform="rotate(${45 * i})" d="M0 0V${r - 5}"/>`)}</g>
    <circle r="5" fill="currentColor"/><circle r="2" fill="var(--ink)"/>
  </g>`;
}
function cylinder(x: number, y: number, w: number, h: number) {
  return `<g transform="translate(${x} ${y})">
    <path fill="#142324" d="M0 0Q0 -${w * 0.36} ${w / 2} -${w * 0.36}T${w} 0V${h}Q${w / 2} ${h + 6} 0 ${h}Z"/>
    <path d="M3 -2Q6 -${w * 0.32} ${w * 0.54} -${w * 0.32}M4 5V${h - 5}" opacity=".7"/>
    <g opacity=".44" stroke-width=".8">${repeat(10, (i) => `<path d="M${w - 2 - i * w * 0.033} 3v${h - 5}"/>`)}</g>
    ${[0, 10, h - 13, h - 2]
      .map(
        (y) => `<g transform="translate(0 ${y})">
      <path d="M-2 0h${w + 4}v5h-${w + 4}z" fill="#132324"/>
      <path stroke-dasharray="1 8" stroke-width="1.7" d="M1 2.5H${w - 1}"/></g>`,
      )
      .join('')}
    </g>`;
}
function core() {
  return `<g transform="translate(175 0)">
    <path d="M-23 61V15h46v46M-21 17Q0 -3 21 17" fill="#122123"/>
    ${repeat(4, (i) => `<path transform="translate(0 ${16 + i * 9})" d="M-24 0H24L29 4V6H-29V4Z" fill="#122123"/>`)}
    <path stroke-width="6" d="M-79 145V87Q-79 56 -35 54H35Q79 56 79 87V145"/>
    <path stroke="#122123" stroke-width="3" d="M-79 145V87Q-79 56 -35 54H35Q79 56 79 87V145"/>
    <path d="M-72 213L-62 197H62L72 213Z" fill="#152023"/>
    ${cylinder(-60, 72, 120, 127)}
    ${[-1, 1].map((d) => cylinder(d * 74 - 17, 111, 34, 95)).join('')}
    <g transform="translate(0 140)">
      <circle r="56" fill="#142021"/><circle r="49" stroke-width="3"/>
      ${rim(0, 0, 55, 32)}
      <g stroke="var(--figure-ink)" fill="var(--figure-ink)">
        ${repeat(8, (i) => `<path transform="rotate(${45 * i})" d="M-1 -12Q-13 -28 -10 -41Q0 -44 10 -41L4 -12Z" fill-opacity=".32"/>`)}
        <circle r="43" fill="none" stroke-width="1.8"/><circle r="14" fill-opacity=".46"/><circle r="9"/>
      </g>
    </g>
    <path d="M-77 215H75M-61 76H61M-72 209H72M-57 69Q-46 49 -18 48" opacity=".66"/>
  </g>`;
}
function storage() {
  return `<g transform="translate(78 22)">
    <path d="M0 21L114 0 194 26V183L79 201 0 172Z" fill="#142324"/>
    <path d="M0 21L79 46 194 26M79 46V201M4 24L77 48V192L4 167Z"/>
    <path stroke="var(--figure-ink)" stroke-width="2" d="M2 25L80 49 191 30M84 49V193M7 30V164M40 39V179"/>
    ${[0, 1]
      .map(
        (i) => `<g transform="translate(${8 + 35 * i} ${32 + 11 * i}) skewY(17)">
      <path d="M0 0H30V134H0Z M0 85H30"/>
      ${repeat(6, (n) => `<path d="M3 ${13 + n * 5}h24" stroke-width="2"/>`)}
      <path d="M5 58h20v4H5zM7 69H23V75H7Z" fill="var(--figure-ink)"/>
      ${repeat(6, (n) => `<path opacity=".4" d="M${12 + n * 3} 88v44"/>`)}
    </g>`,
      )
      .join('')}
    <g transform="translate(86 52) skewY(-9)">
      ${repeat(
        9,
        (i) => `<g transform="translate(${(i % 3) * 35} ${Math.floor(i / 3) * 46})">
        <path d="M0 0H32V43H0ZM2 3H30M2 4V39M16 4V8"/>
        <path stroke="var(--figure-ink)" d="M9 9h14v4H9ZM5 21H27V26H5Z" fill="currentColor" fill-opacity=".45"/>
        <path opacity=".4" stroke-dasharray="1 2" d="M2 41H31V1"/>
      </g>`,
      )}
    </g>
    ${repeat(21, (n) => `<path opacity=".38" d="M${9 + n * 3.1} ${21 + n * 0.96}l101 -17"/>`)}
    <path d="M26 6V-1L47 -5 58 0V7L36 11ZM47 -5V3L26 6M66 3V-4L86 -8 96 -3V4L76 7Z" fill="#142324"/>
  </g>`;
}
function purifier() {
  return `<g transform="translate(175 0)">
    ${[-1, 1]
      .map(
        (d) => `<g transform="scale(${d} 1)">
      <path d="M0 96V55Q8 17 48 21T72 88" stroke-width="10"/>
      <path d="M0 96V55Q8 17 48 21T72 88" stroke="#122123" stroke-width="6"/>
      <path d="M16 21L24 37M60 14L52 31" stroke-width="3"/>
      ${cylinder(32, 79, 83, 129)}
      ${wheel(73, 137, 26)}
      <path d="M35 212h77M53 215h40M115 99h10v57h-10M122 100v47"/>
    </g>`,
      )
      .join('')}
    ${cylinder(-35, 143, 70, 74)}
    <g stroke="var(--figure-ink)">
      <path d="M-27 159V68H27V159ZM-32 68H32V63H-32ZM-11 61V50H11V61" fill="#142426"/>
      ${repeat(8, (i) => `<path d="M-31 ${72 + i * 11}h62v6H-31Z" fill="var(--figure-ink)" fill-opacity="${0.12 + 0.48 * Math.sin(i * 0.42)}"/>`)}
      <path d="M-21 69V151M-15 69V151M22 69V151" opacity=".7"/>
    </g>
    <path d="M-106 63V31H-93M-94 32h-30m15 4v17"/>
  </g>`;
}

function gyroscope() {
  return `<g transform="translate(175 103)">
    ${cylinder(-55, 74, 110, 33)}
    <path d="M-57 74L-77 66V62H77V66L53 74M-38 58V48H-30V60M30 58V48H38V60"/>
    <circle r="19" stroke-width="2" fill="var(--figure-ink)" fill-opacity=".48"/>
    <circle r="12" fill="var(--figure-ink)"/>
    <g stroke="var(--figure-ink)">${repeat(45, (i) => `<path transform="rotate(${i * 8})" d="M0 23V${i % 3 ? 27 + (i % 5) * 3 : 47}" opacity=".65"/>`)}</g>
    ${[18, 91, 145]
      .map(
        (a, i) => `<g transform="rotate(${a})">
      <ellipse rx="96" ry="30" stroke-width="1.7"/>
      <ellipse rx="92" ry="27" opacity=".6"/>
      <ellipse rx="102" ry="35" stroke-dasharray="1 4"/>
      <path d="M-101 -3H-90V3H-101Z M90 -3H101V3H90Z" stroke-width="2"/>
      <circle cx="${i === 2 ? -41 : 54}" cy="${i === 2 ? 27 : -25}" r="4" fill="currentColor"/>
    </g>`,
      )
      .join('')}
  </g>`;
}
/** Five organ pipes behind the ring, four votives on the rail. */
function altar() {
  return `<g transform="translate(175 0)">
    ${repeat(5, (i) => {
      const height = [92, 121, 144, 121, 92][i]!;
      return `<g transform="translate(${(i - 2) * 30} ${160 - height})">
        <path fill="#152120" d="M-12 0H12V${height}H-12Z"/>
        <path stroke-width="1.8" d="M-13 2H13V9H-13ZM-12 ${height - 10}H12"/>
        <path opacity=".63" d="M-7 12V${height - 2}M-5 14V${height * 0.78}M9 13V${height - 4}"/>
      </g>`;
    })}
    <g stroke="var(--figure-ink)" stroke-width="1.7">${rim(0, 87, 61, 36)}</g>
    <path fill="#122022" stroke-width="1.5" d="M-99 158H99V164H92V211H-92V164H-99Z"/>
    <path d="M-92 164H92M-91 204H91"/>
    ${repeat(
      4,
      (i) => `<g transform="translate(${(i - 1.5) * 44} 0)">
      <path fill="#182526" d="M-17 151H17L11 158H-11ZM-4 137H4V151H-4Z"/>
      <path fill="var(--figure-ink)" d="M0 135Q-8 130 2 119Q1 123 4 128Q5 133 0 135"/>
      <path d="M-22 165V204M22 165V204"/><circle r="10" cy="184"/><circle r="8" cy="184"/>
    </g>`,
    )}
  </g>`;
}
type Station = ModuleType | 'GROWTH' | 'OFFERING';
const plates: Record<Station, () => string> = {
  CORE: core,
  STORAGE: storage,
  PURIFIER: purifier,
  GROWTH: gyroscope,
  OFFERING: altar,
};
const cache = new Map<Station, string>();

export function stationPrint(id: Station) {
  let plate = cache.get(id);
  if (!plate) {
    plate = `<svg class="station-print" data-figure="${id}" viewBox="0 0 350 236" aria-hidden="true"
      stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <g opacity=".52" stroke-width=".8">
      <path stroke-dasharray="6 4 1 4" d="M175 2V232M12 131H336M60 22H297M30 203H319"/>
      <path d="M16 218H331M51 221H295M30 69V215M320 55V215M25 69H60M28 214H106M254 54H324M249 216H323"/>
      <path d="M27 76L30 69 33 76 M27 207L30 214 33 207 M317 61L320 54 323 61 M317 209L320 216 323 209" fill="currentColor"/>
      ${repeat(27, (n) => `<path d="M${45 + n * 10} 223v${n % 5 ? 2 : 6}"/>`)}
      <circle cx="175" cy="117" r="109" stroke-dasharray="1 5"/></g>
      ${plates[id]()}
      <path opacity=".7" stroke-width=".8" d="M41 116L64 93H93M320 21H301L265 57M62 185H26L15 198"/>
    </svg>`;
    cache.set(id, plate);
  }
  return plate;
}
