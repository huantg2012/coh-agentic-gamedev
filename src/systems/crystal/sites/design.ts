/** Coordinates read from the working drawing. From the front U points
 * right, V towards the viewer, H up. The renderer maps (U,V,H) to (x,y,z)
 * only when an assembly is installed. Distances use map units throughout. */
export type V = [u: number, v: number, h: number];
export const stocks = [
  'iron',
  'bronze',
  'brick',
  'ceramic',
  'wood',
  'bark',
  'rope',
  'cloth',
  'stone',
  'slate',
  'coal',
  'moss',
  'shell',
  'membrane',
  'jade',
  'glass',
] as const;
export type Stock = (typeof stocks)[number];
export type P = readonly [Stock, number]; // material slot and sRGB hex, ignored in clay
export type Normal = 'u' | 'v' | 'h';
export interface SiteTool {
  tri(a: V, b: V, c: V, material: P): void;
  quad(a: V, b: V, c: V, d: V, material: P): void;
  /** Full dimensions and a clipped edge radius. */
  box(centre: V, size: V, material: P, bevel?: number): void;
  /** Width across on plan, depth normal to the span. For vertical beams
   * width is along U, depth along V. */
  beam(a: V, b: V, width: number, depth: number, material: P, bevel?: number): void;
  tube(points: V[], radius: number | number[], material: P, sides?: number, capped?: boolean): void;
  ring(
    centre: V,
    normal: Normal,
    radius: number,
    wire: number,
    material: P,
    count?: number,
    sides?: number,
  ): void;
  oval(centre: V, radii: V, material: P, count?: number, bands?: number): void;
}
export type WallPart = 'left' | 'right' | 'wall' | 'cover' | 'roof';
export interface Room {
  part: WallPart;
  /** Wall length and total roof depth. The outer roof length can stay
   * unchanged when the nominal wall is shortened by the placement pass. */
  length: number;
  roofLength: number;
  depth: number;
  height: number;
  sill: number;
}
export type FieldPart = 'outcrop' | 'cradle' | 'apron';
export type Fixture = (base: SiteTool, top: SiteTool) => void;
export const partLabels = {
  looseCover: ['承重座', '制动件'],
  outcrop: ['原岩', '附生物'],
  cradle: ['托架', '收口'],
  apron: ['基座', '接头'],
};
export interface SiteDesign extends Record<FieldPart, Fixture> {
  cover: Fixture;
  habitat?: import('./habitat-tools').HabitatDrawing;
  /** The whole room has its origin at ground level under the roof centre.
   * Back wall spans [-depth/2,-depth/2+16]. Posts and sill occupy the
   * opposite strip. Build each part in the same common coordinate system. */
  room(s: SiteTool, room: Room): void;
  /** Both ramps and span in one coordinate system. The bridge foot is at
   * ground height h=0, the horizontal span at h=46. */
  bridge(frame: SiteTool, deck: SiteTool): void;
  /** Centred on ground, half extents 24 × 8. */
  supply(frame: SiteTool, load: SiteTool): void;
}
export const rise = (u: number) => Math.max(0, Math.min(46, ((144 - Math.abs(u)) * 46) / 96));
