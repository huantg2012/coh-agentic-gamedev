/** Field readings use the same type and baseline as equipment durability. */
const REST = [179, 186, 174] as const;
const COST = { burden: [189, 104, 94], assimilation: [140, 153, 115] } as const;

/** ratio is weight/capacity or persistent assimilation/100. No gameplay thresholds. */
export function pressureReadoutColor(kind: keyof typeof COST, ratio: number): string {
  const finite = Number.isFinite(ratio) ? ratio : 0;
  const t = Math.max(0, Math.min(1, kind === 'burden' ? (finite - 0.5) * 2 : finite));
  const blend = t * t * (3 - 2 * t);
  return (
    '#' +
    REST.map((value, i) =>
      Math.round(value + (COST[kind][i]! - value) * blend)
        .toString(16)
        .padStart(2, '0'),
    ).join('')
  );
}

type NumberRun = { text: string; color: string };

export class FieldReadout {
  constructor(private readonly host: HTMLSpanElement) {
    host.classList.add('field-value');
  }
  set(text: string, runs: readonly NumberRun[]): void {
    this.host.setAttribute('aria-label', text);
    this.host.replaceChildren(
      ...runs.map((run) => {
        const segment = document.createElement('span');
        segment.style.color = run.color;
        segment.textContent = run.text;
        return segment;
      }),
    );
  }
}
