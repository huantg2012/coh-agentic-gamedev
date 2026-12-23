import * as T from 'three';
import { dustHash } from '../dust-flow';

// One seamless four-channel map for all eighteen living materials. The
// distance to two neighbouring nuclei gives a cell wall, not a painted
// square grid. Build once on the CPU, filter the smaller veins with mipmaps.
export function colonyGrain() {
  const n = 256,
    cells = 12;
  const field = new Uint8Array(n * n * 4);
  const cx = new Float32Array(cells * cells);
  const cy = new Float32Array(cells * cells);
  for (let i = 0; i < cx.length; i++) {
    cx[i] = 0.08 + 0.84 * dustHash(8731 + i);
    cy[i] = 0.08 + 0.84 * dustHash(682 + i);
  }
  const clamp = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const u = (i / n) * Math.PI * 2,
        v = (j / n) * Math.PI * 2;
      const x = (i * cells) / n + 0.17 * Math.sin(v * 4 + u) + 0.061 * Math.cos(11 * u - 3 * v);
      const y = (j * cells) / n + 0.13 * Math.cos(3 * u - v) + 0.062 * Math.sin(v * 12);
      const fixedX = Math.floor(x),
        fixedY = Math.floor(y);
      let d = 9,
        d2 = 9,
        nearest = 0;
      for (let r = fixedY - 1; r <= fixedY + 1; r++)
        for (let c = fixedX - 1; c <= fixedX + 1; c++) {
          const key = ((r + cells) % cells) * cells + ((c + cells) % cells);
          const dx = x - c - cx[key]!,
            dy = y - r - cy[key]!;
          const q = dx * dx + dy * dy;
          if (q < d) {
            d2 = d;
            d = q;
            nearest = key;
          } else if (q < d2) d2 = q;
        }
      const grain = dustHash(k + 99),
        edge = Math.sqrt(d2) - Math.sqrt(d);
      field[k * 4] = clamp(1 - edge * 9.1);
      field[k * 4 + 1] = clamp(
        0.029 +
          0.64 * dustHash(nearest + 41) +
          0.19 * grain +
          0.15 * Math.sin(u * 31 + 4.2 * Math.sin(v + u * 3) + y * 0.2),
      );
      field[k * 4 + 2] = clamp((1 - Math.sqrt(d) * 1.45) * (0.52 + 0.46 * grain));
      field[k * 4 + 3] = clamp(
        0.42 +
          0.24 * Math.sin(u * 47 + Math.sin(v * 3 + u * 6) * 3.5) +
          0.18 * Math.sin(u * 93 + Math.cos(v * 4)) +
          0.21 * grain,
      );
    }
  const map = new T.DataTexture(field, n, n);
  map.name = '菌丝、釉裂与盐斑';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}
let shared: T.DataTexture | undefined;
export function tissueMap() {
  return (shared ??= colonyGrain());
}
