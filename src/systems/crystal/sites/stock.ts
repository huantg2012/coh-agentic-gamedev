import { stocks, type Stock } from './design';
import type { Cast } from './model';

/** World units covered by one repeat and the amount of edge polishing.
 * Columns in the texture sheets follow stocks, not a filename sort. */
export const surfaces: Record<Stock, readonly [number, number, string]> = {
  iron: [21, 0.53, '轧铁与浮锈'],
  bronze: [14, 0.71, '青铜与铜绿'],
  brick: [15, 0.29, '烧结耐火砖'],
  ceramic: [13, 0.28, '开片釉陶'],
  wood: [29, 0.4, '浸水舷木'],
  bark: [19, 0.26, '挤压木纤维'],
  rope: [6, 0.26, '捻绳'],
  cloth: [12, 0.2, '旧帆布'],
  stone: [20, 0.38, '渗水混凝土'],
  slate: [18, 0.35, '劈裂板岩'],
  coal: [9, 0.64, '玻化焦炭'],
  moss: [8, 0.16, '地衣'],
  shell: [9, 0.27, '层状钙壳'],
  membrane: [25, 0.27, '血色筋膜'],
  jade: [17, 1.02, '晶化纤维'],
  glass: [8, 0.71, '旧表玻璃'],
};
const transfer = Float32Array.from({ length: 256 }, (_, i) =>
  i < 11 ? i / (255 * 12.92) : ((i / 255 + 0.055) / 1.055) ** 2.4,
);
const stockInfo = stocks.map((k) => surfaces[k]);
export interface Pigment {
  color: Float32Array;
  uv: Float32Array;
}
/** The glTF and the game share all three PBR images and these coefficients.
 * The renderer only adds environmental light, frost, water or ash. */
export type Place = 'grove' | 'ridge' | 'inlet';
const sat = (x: number) => Math.min(1, Math.max(0, x));

/** A stain follows the particular object, not a repeating tile or map
 * coordinates. A rotated sill retains its water mark and drips. */
export function colour(part: Cast, place: Place): Pigment {
  const color = new Float32Array(part.pos.length),
    uv = new Float32Array(part.uv.length);
  for (let i = 0; i < part.stock.length; i++) {
    const n = part.stock[i]!,
      [repeat, buff] = stockInfo[n]!;
    const paint = part.tint[i]!,
      edge = part.edge[i]! / 255;
    const h = part.pos[3 * i + 2]!,
      dry = Math.min(1, Math.max(0, h * 0.19));
    const occlusion = part.light[i]!;
    const gain = (0.86 + dry * 0.14) * occlusion * (1.42 + buff * edge);
    const glint = edge * 0.067 * buff;
    color[i * 3] = Math.min(1, transfer[paint >>> 16]! * gain + glint);
    color[i * 3 + 1] = Math.min(1, transfer[(paint >> 8) & 255]! * gain + glint * 0.91);
    color[i * 3 + 2] = Math.min(1, transfer[paint & 255]! * gain + glint * 0.84);
    uv[i * 2] = part.uv[i * 2]! / repeat;
    uv[i * 2 + 1] = part.uv[i * 2 + 1]! / repeat;
    const name = stocks[n]!,
      u = part.pos[3 * i]!,
      v = part.pos[3 * i + 1]!;
    const d =
      Math.sin(0.63 * u + 0.33 * v) +
      0.67 * Math.cos(0.53 * v - u * 0.21) +
      0.5 * Math.sin(0.19 * h + 0.21 * u);
    const low = sat((9 + 2.38 * d - h) / 8);
    const up = part.normal[3 * i + 2]!;
    const band = sat(0.52 + 0.29 * d + 0.19 * Math.cos(0.25 * h + u));
    const stain = (r: number, g: number, b: number, t: number) => {
      const a = sat(t);
      const k = 3 * i;
      color[k] = Math.min(1, color[k]! * (1 - a) + a * r);
      color[k + 1] = Math.min(1, color[k + 1]! * (1 - a) + a * g);
      color[k + 2] = Math.min(1, color[k + 2]! * (1 - a) + a * b);
    };
    if (place === 'grove') {
      if (name === 'wood' || name === 'bark' || name === 'slate' || name === 'stone') {
        // Dark water has risen through the grain. Lichen thrives where
        // mats touch the slate and at the root feet, well above the water.
        const mat = part.section === 'roof' ? 0.36 * sat((Math.abs(v) - 31) * 0.1) * band ** 3 : 0;
        stain(0.034, 0.049, 0.038, 0.47 * low + 0.13 * band);
        stain(0.127, 0.149, 0.032, mat + 0.61 * low * band ** 2);
        stain(0.22, 0.254, 0.236, 0.22 * band ** 3 * (name === 'stone' ? 1 : 0.31));
      }
    } else if (place === 'ridge') {
      if (name === 'iron' || name === 'bronze' || name === 'brick' || name === 'ceramic') {
        const burn = part.section === 'roof' ? sat((h - 73) * 0.035) : 0.13;
        stain(0.017, 0.016, 0.016, 0.53 * burn * (0.31 + 0.69 * band));
        // Ash clings to sheltered lips from underneath in the updraft.
        stain(0.42, 0.358, 0.291, (0.28 + 0.55 * edge) * band ** 2 * sat(0.26 - up));
        stain(0.039, 0.029, 0.025, low * 0.44);
      }
    } else if (name === 'wood' || name === 'iron' || name === 'rope' || name === 'bronze') {
      const line = sat(1 - Math.abs(h - 6.4 - 0.78 * d) / 1.8);
      stain(0.023, 0.078, 0.07, 0.54 * low);
      stain(0.47, 0.424, 0.284, (0.28 + 0.55 * band) * line + 0.18 * edge * band);
      if (name === 'wood') stain(0.032, 0.11, 0.112, 0.24 * band);
    }
  }
  return { color, uv };
}
