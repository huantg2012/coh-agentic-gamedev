import type { ModuleType } from '@/managers/game-state';

/** Pump hall elevation prints. The same plates are used at two scales: the
 * notebook has room for the scoring, the smaller station views read by silhouette.
 * Geometry follows tide-device-metal, tide-device-upper and tide-devices. */
const repeat = (n: number, draw: (index: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('');
const pair = (draw: string) => `<g>${draw}</g><g transform="scale(-1 1)">${draw}</g>`;
const bronze = 'var(--figure-ink)';
const dark = '#152323';

function flange(x: number, y: number, width: number, screws = 8) {
  return `<g transform="translate(${x} ${y})">
    <path d="M0 0h${width}v7H0Z" fill="${dark}" stroke-width="1.5"/>
    <path d="M2 2H${width - 2}" opacity=".38"/>
    ${repeat(screws, (i) => `<circle cx="${4 + ((width - 8) * i) / (screws - 1)}" cy="4" r="1.25" fill="${bronze}" stroke="none"/>`)}
   </g>`;
}
function pipe(d: string, width = 7) {
  return `<path d="${d}" stroke-width="${width}"/><path d="${d}" stroke-width="${width - 2.6}" stroke="${dark}"/><path d="${d}" stroke-width=".9" transform="translate(-1 .6)" opacity=".55"/>`;
}
function dial(x: number, y: number, r: number, angle: number, wheel = false) {
  return `<g transform="translate(${x} ${y}) scale(${r / 15})" stroke="${bronze}">
    <circle r="15" fill="${dark}" stroke-width="2"/>
    <circle r="12" stroke-width="1.2"/>
    ${
      wheel
        ? repeat(7, (i) => `<path transform="rotate(${(i * 360) / 7})" d="M0 0V12" stroke-width="2"/>`)
        : repeat(
            17,
            (i) => `<path transform="rotate(${i * 15 - 120})" d="M0 -11V-${i % 4 === 0 ? 7 : 9}"/>`,
          ) + `<path transform="rotate(${angle})" d="M0 -10L-1.1 5H1Z" fill="${bronze}"/>`
    }
    <circle r="2.5" fill="${bronze}"/>
  </g>`;
}
function lamp(x: number, y: number) {
  return `<g transform="translate(${x} ${y})">
    <path d="M-12 0H12V-4H9L8 -27H11L6 -32H3A5 5 0 1 0 -3 -32H-6L-11 -27H-8L-9 -4H-12Z" fill="${dark}"/>
    <path d="M-9 -26H9M-9 -5H9M-7 -23L6 -6M7 -23L-6 -6"/>
    <path d="M-4 -22H4L5 -7H-5Z" stroke="${bronze}" fill="${bronze}" fill-opacity=".58"/>
  </g>`;
}

function core() {
  return `<g transform="translate(169 0)">
    ${pipe('M16 30 C16 4 75 6 75 55V134Q75 166 45 177', 9)}
    ${pipe('M25 30 Q64 8 64 68V156', 5)}
    <path d="M69 45h12M70 137h11M66 47h14M70 140h11" stroke-width="2.4"/>
    <path d="M-68 211V176Q-67 164 -48 160L-40 145H40L48 160Q67 164 68 176V211Z" fill="${dark}"/>
    ${flange(-70, 170, 140, 12)}${flange(-72, 204, 144, 12)}
    ${pair(`<path d="M51 177V204H55V177M23 179V202M26 180V202M62 181V200M34 156L57 166" opacity=".7"/>`)}
    <path d="M-64 216H66V212H-64Z M-37 207V169Q-37 162 -50 160H-69V186" stroke-width="1.8"/>
    ${dial(0, 190, 12, -32)}${dial(-35, 192, 8, 0, true)}${dial(35, 192, 9, 0, true)}
    <path d="M-43 153V47Q-42 31 -18 25H-11V15H11V25H18Q42 31 43 47V153Z" fill="${dark}"/>
    <path d="M-15 14H15V26H-15Z M-21 27H21 M-38 36H38" stroke-width="1.4"/>
    <path opacity=".6" d="M-25 32Q-19 25 0 27H22M-30 38H32M-8 17V24M6 17V23"/>
    ${flange(-48, 41, 96)}${flange(-48, 53, 96)}${flange(-48, 132, 96)}${flange(-48, 146, 96)}
    ${pair(`<path d="M23 60V132H42V60ZM27 63V127M36 62V129M43 80H48V113H43"/>
     ${repeat(15, (i) => `<path d="M29 ${66 + i * 4}l5 -3" opacity=".48"/>`)}
     <path d="M19 49V142M22 51V143M46 62V78M46 115V129" stroke-width="1.5"/>
     <path d="M18 61L23 67M19 126L24 119" stroke-width="2.5"/>`)}
    <g stroke="${bronze}">
      <path d="M-17 60H17V132H-17Z" fill="${bronze}" stroke="none" fill-opacity=".09"/>
      ${repeat(13, (i) => {
        const r = 7 + 8 * Math.sqrt(1 - ((i - 6) / 6) ** 2);
        return `<path transform="translate(${Math.sin(i * 5.4)} ${69 + i * 4.45})" d="M-${r} 0L-${r * 0.68} -1H${r}L${r - 1} 1H-${r * 0.7}Z" opacity=".78"/>`;
      })}
      <path stroke-width="1.9" d="M-3 62C18 78 -25 104 4 130M5 62C-19 83 22 116 -1 130"/>
      <path d="M0 64V127" stroke-width="2.4"/>
    </g>
  </g>`;
}

function storage() {
  // The third row is missing a drawer. Two rings and a broken brace cross its opening.
  const rows = [4, 4, 3, 3]
    .map((count, row) => {
      const w = 192 / count;
      return repeat(count, (i) => {
        const mid = w / 2;
        if (row === 2 && i === 0)
          return `<g transform="translate(0 62)">
        <path opacity=".62" d="M3 7Q40 -4 61 13M5 12Q36 1 60 17M0 5v22H62V4"/>
        ${repeat(3, (k) => `<circle cx="${14 + k * 16}" cy="19" r="6" stroke="${bronze}"/>`)}
        <path d="M0 21L61 6 62 11 0 27Z" fill="${dark}" stroke-width="1.7"/></g>`;
        return `<g transform="translate(${w * i} ${row * 31})${i === 1 && row === 1 ? ' rotate(-2 24 16)' : ''}">
        <path d="M1 1H${w - 1}V29H1ZM4 3H${w - 4}V26H4Z" fill="${dark}"/>
        <path opacity=".63" d="M2 26H${w - 3}M4 7V23M${w - 5} 7V21"/>
        <g transform="translate(${mid} 0)" stroke="${bronze}">
          <path d="M-10 6H10V12H-10Z" fill="${bronze}" fill-opacity="${row === 1 && i === 2 ? 0.72 : 0.23}"/>
          <path d="M-8 17V19Q-8 24 0 24T8 19V17" stroke-width="1.6"/>
          <circle cx="-8" cy="17" r="1.4"/><circle cx="8" cy="17" r="1.4"/>
        </g></g>`;
      });
    })
    .join('');
  return `<g transform="translate(175 0)">
    <path d="M-99 46h44v32H-99ZM-106 51h57v5h-57ZM-69 22h45v24h-45ZM-66 27h37M-58 25v20M-35 25v20" fill="${dark}"/>
    ${lamp(-30, 72)}
    <path d="M-7 71V38H57V70 M-9 41H60V47H-9Z M-4 64H55M4 47V65M49 47V64" fill="${dark}"/>
    ${repeat(3, (i) => `<g transform="translate(${69 + i * 12} ${[48, 37, 45][i]})"><path d="M-2 0H3V8L6 11V${[23, 34, 26][i]}H-5V11L-2 8Z" fill="${dark}"/><path d="M-4 3H4M-2 12V22"/></g>`)}
    <path d="M-105 75H105V208H-105Z" fill="${dark}" stroke-width="2"/>
    ${flange(-111, 72, 222, 12)}
    <g transform="translate(-96 80)">${rows}</g>
    ${flange(-111, 204, 222, 12)}
    ${pair(`<path d="M81 212V216H104V212M106 116H114V128H106M109 129Q123 161 115 153Q107 157 109 140Z"/>`)}
  </g>`;
}

function purifier() {
  return `<g transform="translate(175 0)">
    <path d="M-126 215V25L-131 21M-122 214V27M126 215V21L131 16M122 214V27" stroke-width="2"/>
    <path d="M-133 18Q-30 56 126 15L119 37L113 35 110 45Q77 55 63 51L59 59 52 52Q-16 70 -78 45L-91 46 -99 36 -127 31Z" fill="${dark}"/>
    <path d="M-128 22Q-41 66 121 20M-119 27Q-14 61 116 28" opacity=".68"/>
    <path opacity=".8" stroke="${bronze}" stroke-dasharray="3 2" d="M-106 30Q3 79 106 34M-90 30L-78 45M51 33L41 56"/>
    ${pipe('M-44 97V78Q-44 67 -33 67H33Q44 67 44 78V97', 11)}
    <path d="M-55 81H-34M-55 85H-34M34 81H55M34 85H55" stroke-width="2"/>
    ${pair(`<path d="M12 202V114C12 73 83 73 83 114V202Z" fill="${dark}" stroke-width="1.5"/>
      <path d="M20 191V109Q21 95 41 90 M69 191V112Q65 90 51 89 M47 89V190 M75 112V191" opacity=".73"/>
      ${flange(10, 107, 75, 7)}${flange(10, 191, 75, 7)}
      ${dial(46, 133, 13, 32)}${dial(46, 171, 16, 0, true)}
      ${pipe('M82 143h11v35q0 10 -11 10', 5)}
      <path d="M12 201H84V209H12Z" fill="${dark}"/>
      ${flange(8, 206, 80, 7)}
    `)}
    <rect x="-6" y="72" width="12" height="118" fill="${dark}"/>
    <g stroke="${bronze}">
      <path d="M-10 98H10V187H-10ZM-7 104H7V180H-7ZM-12 96H12V102H-12ZM-12 182H12V189H-12Z" fill="${dark}"/>
      <path d="M-3 113V174H3V113Z" fill="${bronze}" fill-opacity=".36"/>
      ${repeat(11, (i) => `<path d="M4 ${116 + i * 5}H${i % 5 === 0 ? -4 : 0}"/>`)}
    </g>
    <path d="M-110 212H111V216H-110Z M103 49V86M101 50V84"/>
    ${lamp(102, 122)}
  </g>`;
}
function conservatory() {
  return `<g transform="translate(172 0)">
    ${pipe('M-29 63C-46 -6 -108 25 -108 77V157Q-108 176 -81 176', 6)}
    ${pipe('M25 55C48 3 107 12 101 74L95 166', 8)}
    <path d="M-90 196V77Q-89 48 -68 45L-23 36V23H21V36L69 46Q90 52 90 79V196Z" fill="${dark}"/>
    <path d="M-24 27H24M-24 34H24 M-80 57Q-19 43 81 56M-67 50Q-84 58 -78 83M68 49Q81 58 79 81"/>
    ${flange(-93, 65, 186, 14)}
    <g stroke-width="1.1">
    ${repeat(4, (i) => `<path transform="translate(${-75 + 50 * i} 0)" d="M-10 181q-6 -26 8 -41q8 10 5 31M-1 155q14 -27 18 -19q-3 10 -16 18M-1 167q16 -18 21 -8q-4 6 -21 8" fill="${bronze}" fill-opacity=".17"/>`)}
    <path d="M-83 92H83M-84 140H84M-80 159H-30M30 159H82" opacity=".6"/>
    ${repeat(6, (i) => `<path transform="translate(${[-83, -64, -35, 35, 64, 83][i]} 0)" d="M-2 72V184H2V72ZM-4 75H4V80H-4ZM-4 171H4V177H-4Z" fill="${dark}"/>`)}
    <path d="M-82 111L-65 99 -58 109 -40 88M-59 108l-4 17M41 93l22 19 13 -10M42 125l15 -6 7 -7" opacity=".52"/>
    </g>
    <path d="M-27 164V84H27V164Q0 175 -27 164Z" fill="${dark}"/>
    ${flange(-29, 83, 58, 6)}${flange(-29, 160, 58, 6)}
    <path d="M-20 94V158 M19 96V158 M-17 102V135M23 73V81" opacity=".52"/>
    <g stroke="${bronze}" stroke-width="1.55">
      <path d="M-4 95C23 112 -25 135 3 155M7 94C-23 113 19 138 -7 154"/>
      <path d="M6 101L0 106 -8 98M-3 107L6 113 13 108M-10 137L0 146 10 138M3 130L-4 136 -14 131"/>
      <path d="M-6 123Q0 113 5 123Q1 136 -6 123Z" fill="${bronze}"/>
    </g>
    <path d="M-81 181H81M-86 191H86V208L74 215H-73L-86 208Z" fill="${dark}"/>
    ${flange(-93, 184, 186, 14)}${flange(-90, 201, 180, 14)}
  </g>`;
}
function balance() {
  return `<g transform="translate(175 0)">
    <path d="M-92 163H92V212H-92Z" fill="${dark}"/>
    ${repeat(8, (i) => `<path d="M${-83 + 21 * i} 168h18v36h-18Z" opacity=".7"/>`)}
    ${pair(`<path d="M75 171V203M81 171V203" stroke-width="1.8"/><circle cx="78" cy="176" r="1.6"/><circle cx="78" cy="198" r="1.6"/>`)}
    ${flange(-98, 159, 196, 14)}${flange(-96, 207, 192, 14)}
    <path d="M21 158L40 93V47H63V136L73 154V157Z M48 50V141H44V50ZM55 57V117M27 151L40 108" fill="${dark}"/>
    <path d="M12 158V150H82V158Z" stroke-width="1.6"/>
    <path d="M-43 36L86 24V39L-43 47Z M-34 40L73 31M77 26V40" fill="${dark}" stroke-width="1.45"/>
    <path d="M-47 34L-17 33V50L-47 52Z M71 27V42M84 41V61M81 43V59" fill="${dark}"/>
    ${dial(50, 35, 15, -29, true)}
    <path d="M74 61H91V94H74ZM71 62H94V68H71ZM71 88H94V94H71Z" fill="${dark}"/>
    <path d="M-38 51V58A6 6 0 1 0 -26 58V51 M-31 63L-66 119M-30 63L3 119M-29 65L-29 124" stroke="${bronze}" stroke-width="1.8"/>
    <path d="M-68 118Q-30 144 7 118Q-1 143 -31 143Q-54 143 -68 118ZM-55 152H-8L-19 158H-45Z" fill="${dark}"/>
    <g stroke="${bronze}">
      <ellipse cx="-31" cy="118" rx="38" ry="8" stroke-width="2"/>
      <ellipse cx="-31" cy="118" rx="32" ry="5" stroke-width="1" fill="${bronze}" fill-opacity=".43"/>
      ${repeat(15, (i) => `<path transform="rotate(${i * 8 - 56} -31 117)" d="M-31 102V${i % 3 === 0 ? 89 : 95}" opacity=".73"/>`)}
    </g>
    ${lamp(-80, 158)}
  </g>`;
}

type Station = ModuleType | 'GROWTH' | 'OFFERING';
const plates: Record<Station, () => string> = {
  CORE: core,
  STORAGE: storage,
  PURIFIER: purifier,
  GROWTH: conservatory,
  OFFERING: balance,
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
