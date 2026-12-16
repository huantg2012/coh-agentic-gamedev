/** A torn impression of an inverted wharf. The three exposures are fixed
 * illustrations of risk. No procedural map, destination or game RNG is read. */
const impressions = new Map<string, string>();
function repeat(n: number, draw: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => draw(i)).join('');
}
function grain(i: number) {
  const x = Math.sin(23.5 + i * 511.317) * 1413.15;
  return x - Math.floor(x);
}

export function riftPrint(grade: string): string {
  const cached = impressions.get(grade);
  if (cached) return cached;
  const depth = grade === 'severe' ? 2 : grade === 'medium' ? 1 : 0;
  const moon = [26, 33, 41][depth]!;
  const breakwater = (offset: number, base: number, width: number, seed: number, flip = 1) => {
    const silhouettes = repeat(width, (i) => {
      const k = i + seed;
      const x = i * 9,
        w = 6 + Math.floor(grain(k) * 11);
      const h = Math.floor((8 + grain(k * 3) * 42) * (1 - i / width) + 3);
      const roof = i % 4 === 0 ? `M${x - 1} -${h}l${w * 0.45} -6 ${w * 0.7} 6Z` : '';
      const panes = repeat(Math.floor(h / 9), (j) =>
        grain(k + j + seed) > 0.45 ? `<path fill="#10191b" d="M${x + 3} -${6 + j * 8}h2v4h-2z"/>` : '',
      );
      return `<path d="M${x} 2v-${h + 2}h${w}v${h + 2}Z${roof}"/>${panes}`;
    });
    return `<g transform="translate(${offset} ${base}) scale(${flip} 1)">${silhouettes}
      <path d="M-20 0H${width * 9 + 16}l-8 4-42 2-12 5-64-2-10 7H-20z"/>
      <path d="M19 -10V-68M15 -67h9M21 -59Q111 24 125 -31M29 -49Q85 12 154 -11M109 -8v-51l48 19-43 -13v29M146 -43v20" fill="none" stroke="currentColor" stroke-width="1.2"/>
      <path d="M105 -26v-8h12v8zm2-18v-10h7v10zM104 -40h14l9 43h-6l-8 -32h-4l-3 32h-5z"/>
    </g>`;
  };
  const rays = repeat(114, (i) => {
    const l = Math.floor(3 + grain(i) * 28);
    return `<path transform="rotate(${((i * 360) / 114).toFixed(2)})" opacity="${(0.2 + grain(3 * i) * 0.49).toFixed(2)}" d="M0 -45v-${l}"/>`;
  });
  const sea = repeat(145, (i) => {
    const mid = 260 + (grain(i) * 2 - 1) * (50 + i * 1.5);
    const w = 5 + grain(i * 13) * (i * 0.63 + 6);
    const y = 119 + Math.floor((i / 145) ** 1.4 * 50);
    return `<path opacity="${(0.72 * (1 - i / 145)).toFixed(2)}" d="M${Math.round(mid - w / 2)} ${y}l${Math.round(w)} -1 -${Math.round(0.43 * w)} 2Z"/>`;
  });
  const chains = repeat(7 + depth * 5, (i) => {
    const x = Math.floor(38 + grain(3 + 7 * i) * 438);
    const y = Math.round(grain(i + 39) * 39) + 4 + depth * 7;
    return `<path d="M${x} -2v${y}l5 6-4 3-5-6Z" stroke-width=".65" stroke="currentColor"/>`;
  });
  const cut = repeat(10 + depth * 8, (i) => {
    const x = Math.floor(grain(i + 19) * 480),
      h = Math.floor(10 + grain(i) * 54);
    return `<path d="M${x} -3v${h}l4 4 3-5 2-7 4 -3V-3Z"/>`;
  });
  const print = `<svg viewBox="0 0 520 176" class="rift-print" aria-hidden="true" fill="currentColor">
    <defs>
      <radialGradient id="undertow-${depth}"><stop stop-color="currentColor" stop-opacity=".5"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
      <mask id="wear-${depth}"><rect width="520" height="176" fill="white"/>
        ${repeat(43, (i) => `<path d="M${Math.round(grain(i) * 350)} ${Math.round(grain(i + 413) * 143)}l${35 + Math.floor(grain(i * 7) * 113)} -1 -41 2Z" fill="black" opacity=".53"/>`)}
      </mask>
    </defs>
    <g mask="url(#wear-${depth})">
    <circle cx="260" cy="71" r="94" fill="url(#undertow-${depth})"/>
    <g transform="translate(260 71)">
      <circle r="54" stroke="currentColor" stroke-width=".65" fill="none" opacity=".52"/>
      <g stroke="currentColor" stroke-width=".75">${rays}</g>
      <circle r="42"/><circle r="${moon}" cx="${depth === 2 ? -1 : 5}" fill="#10191a"/>
      <path d="M-1 -32L4 -17 -3 -5 5 8 -4 18 0 36 -1 25 -9 18 0 9 -7 -6 1 -17Z" opacity="${0.15 + 0.33 * depth}"/>
    </g>
    <g opacity=".3">${breakwater(76, 110, 18, 14)}${breakwater(431, 110, 18, 71, -1)}</g>
    <g opacity=".83">${breakwater(7, 117, 19, 77)}${breakwater(503, 117, 20, 41, -1)}</g>
    <path d="M119 101H221V112H218V105H207V111H204V104H145V112H138ZM292 108H412V116H304V111H296V116Z"/>
    <path d="M-6 120L127 114 232 117 214 119 384 117 323 112 498 119 525 146 365 128 217 122 19 135Z"/>
    ${sea}
    <g opacity="${0.21 + depth * 0.14}">${chains}${cut}</g>
    </g>
  </svg>`;
  impressions.set(grade, print);
  return print;
}
