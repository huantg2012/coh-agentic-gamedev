/** Isolated optical art study: one shoulder lamp, swallowed light and a separate
 * cold assimilation signal. This module does not alter production balance data. */
export const LIGHT_EATER_CLEAR_RADIUS = 232;
export const LIGHT_EATER_PIXEL = 2;
export const LIGHT_EATER_FRAME_MS = 50;

function clamp01(n: number): number { return Math.max(0, Math.min(1, n)); }
function smooth(n: number): number { const t = clamp01(n); return t * t * (3 - 2 * t); }
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

export interface LightEaterState {
  pollution: number;
  assimilation: number;
  lampX: number;
  lampY: number;
  bodyX: number;
  bodyY: number;
  elapsedMs: number;
  /** Explicit gameplay radii before external Host/tool multipliers. Omission
   * preserves the approved art-study radii, independent of physiology balance. */
  warmRadius?: number;
  perceptionRadius?: number;
  rangeScale?: number;
}
export interface LightEaterRadii { readonly warm: number; readonly perception: number }
export interface LightEaterSample {
  warm: number;
  cold: number;
  transmission: number;
  reaction: number;
  residue: number;
}
export function createLightEaterSample(): LightEaterSample {
  return { warm: 0, cold: 0, transmission: 0, reaction: 0, residue: 0 };
}

/** P consumes the real lamp. A never enlarges or recolours that light. */
export function lightEaterLampRadius(pollution: number): number {
  return LIGHT_EATER_CLEAR_RADIUS - 100 * smooth(pollution / 100);
}
/** DEV surface-light response. The lamp itself can remain visibly lit while
 * polluted surfaces receive less light. Kept separate from its finite extent. */
export function lightEaterReceivedLight(pollution: number): number {
  return 1 - 0.32 * smooth(pollution / 100);
}
export function lightEaterExtent(pollution: number, assimilation: number): number {
  const warm = lightEaterLampRadius(pollution);
  return warm + (LIGHT_EATER_CLEAR_RADIUS - warm) * smooth(assimilation / 100);
}
export function resolveLightEaterLampRadius(state: Readonly<LightEaterState>): number {
  return (state.warmRadius ?? lightEaterLampRadius(state.pollution)) * (state.rangeScale ?? 1);
}
export function resolveLightEaterExtent(state: Readonly<LightEaterState>): number {
  return (state.perceptionRadius ?? lightEaterExtent(state.pollution, state.assimilation)) * (state.rangeScale ?? 1);
}

/** Far intersection of the facing ray and the lamp's perception circle.
 * Only older overhead views offset the lamp from the player's body. */
export function lightEaterForwardSight(state: Readonly<LightEaterState>, facing: number): number {
  const radius = resolveLightEaterExtent(state);
  const dx = state.lampX - state.bodyX, dy = state.lampY - state.bodyY;
  if (dx === 0 && dy === 0) return radius;
  const x = Math.cos(facing), y = Math.sin(facing);
  const lateral = dx * y - dy * x;
  const square = radius * radius - lateral * lateral;
  return square < 0 ? 0 : Math.max(0, dx * x + dy * y + Math.sqrt(square));
}

/** One continuous field for DEV queries and the 2px mask. LOS remains external. */
export function sampleLightEater(out: LightEaterSample, x: number, y: number, state: Readonly<LightEaterState>): LightEaterSample {
  const p = clamp01(state.pollution / 100), a = smooth(state.assimilation / 100);
  // Rendering may sample this field at 20 Hz; the optical function itself has
  // no time steps, including when a continuously changing P/A value is sampled.
  const seconds = state.elapsedMs / 1000;
  const distance = Math.hypot(x - state.lampX, y - state.lampY);
  const bodyDistance = Math.hypot(x - state.bodyX, y - state.bodyY);
  const protectedBody = smooth((bodyDistance - 22) / 36);
  // Two independent world-anchored layers drift through one another. The large
  // lobes consume light; the broken fronts make the consumption readable.
  const broad = noise((x + seconds * 7.4) / 89, (y - seconds * 4.3) / 73);
  const detail = noise((x - seconds * 4.2) / 29, (y + seconds * 5.1) / 37);
  const density = smooth((broad * 0.76 + detail * 0.24 - 0.27) / 0.47);
  // Broken areas, not a noise isoline. Isolines made closed bright loops and a
  // repeating cellular wallpaper when stretched over the unknown screen.
  const fragment = smooth((detail - 0.36) / 0.39) * (1 - smooth((broad - 0.8) / 0.18));
  const pressure = 0.08 + p * 0.92;
  const lampRadius = resolveLightEaterLampRadius(state);
  // Native material lighting owns distance falloff. Pollution adds optical
  // thickness everywhere, including underfoot; it never protects a bright disc.
  // The same spatial field remains present from P=0 to P=100. Only its absorption
  // strength increases, so local details darken/reappear as broad layers drift.
  const opticalDepth = (0.012 + p * 0.7) * (0.5 + density * 0.42 + detail * 0.08);
  const surfaceTransmission = Math.exp(-opticalDepth);
  const clean = 1 - smooth((distance - lampRadius * 0.66) / (lampRadius * 0.34));
  // Severe fog and stacked veils can consume the whole lamp radius. Keep
  // the falloff width positive so denser fog cannot reveal targets again.
  const eatenRadius = Math.max(1e-6, lampRadius - (8 + p * 38) * density);
  const bitten = 1 - smooth((distance - eatenRadius * 0.64) / (eatenRadius * 0.36));
  const inward = smooth((distance - 32) / Math.max(30, lampRadius * 0.55));
  const consumption = pressure * density * inward;
  out.warm = bitten * (1 - consumption * 0.64) * surfaceTransmission;
  const coldRadius = resolveLightEaterExtent(state);
  const coldFalloff = 1 - smooth((distance - coldRadius * 0.62) / (coldRadius * 0.38));
  // Restore actual material detail, rather than drawing a bright fog in its
  // place. The native surface is already dim outside the shrunken warm lamp.
  // A restores recognition, not a clean-light exemption. Preserve enough actual
  // material to read the outer region, but it shares the moving absorption.
  // This dim signal exists throughout the medium. Delaying its onset until the
  // lamp's edge creates a dark annulus between disappearing warm and cold light.
  // The stronger warm signal naturally conceals it nearby; no additive lift.
  out.cold = a * 0.58 * coldFalloff * (0.72 + density * 0.28) * Math.sqrt(surfaceTransmission);
  // The cold signal can recover detail only within its own finite envelope.
  if (distance >= coldRadius) out.cold = 0;
  if (distance >= lampRadius) out.warm = 0;
  out.transmission = Math.max(out.warm, out.cold);
  // Reaction belongs to missing light, not the circular support boundary.
  // A rational fade keeps its response gradual as progressively dimmer light
  // disappears; a short smoothstep here made the green response fall too fast.
  out.reaction = Math.max(0, clean - out.warm) * (0.18 + fragment * 0.82) * pressure * protectedBody * out.warm / (out.warm + 0.24);
  // A very dark full-frame afterimage contains no terrain or object information.
  out.residue = pressure * smooth((broad - 0.6) / 0.28) * smooth((detail - 0.38) / 0.4) * protectedBody;
  return out;
}

export interface LightEaterPaint extends LightEaterState {
  width: number;
  worldX: number;
  worldY: number;
}

/** LOS admission is cached independently of P/A and animation. Texture contents
 * contain only an alpha/tint mask; terrain is never copied into unknown cells. */
export function paintLightEater(
  pixels: Uint8ClampedArray, admission: Float32Array, transmission: Float32Array,
  paint: Readonly<LightEaterPaint>, scratch: LightEaterSample,
): void {
  const extent = resolveLightEaterExtent(paint);
  for (let i = 0; i < admission.length; i++) {
    const x = paint.worldX + (i % paint.width + 0.5) * LIGHT_EATER_PIXEL;
    const y = paint.worldY + (Math.floor(i / paint.width) + 0.5) * LIGHT_EATER_PIXEL;
    sampleLightEater(scratch, x, y, paint);
    const offset = i * 4;
    const inEnvelope = Math.hypot(x - paint.lampX, y - paint.lampY) + Math.SQRT2 < extent;
    const visible = admission[i]! > 0 && inEnvelope ? scratch.transmission : 0;
    const opaque = 1 - visible;
    const opaqueByte = Math.round(opaque * 255);
    // Gameplay queries use the actual 8-bit mask, including fully opaque edge
    // pixels. Infinitesimal mathematical transmission must not discover a tile.
    transmission[i] = (255 - opaqueByte) / 255;
    // Colour only the recovered share. A latent cold signal beneath stronger
    // shoulder light must not recolour the protected action centre.
    const coldMix = visible > 0 ? Math.max(0, scratch.cold - scratch.warm) / Math.max(0.001, scratch.cold) * Math.sqrt(scratch.cold / 0.58) : 0;
    const reaction = visible > 0 ? scratch.reaction : 0;
    // Pixel-colour response remains below the real material. No broad green wash:
    // green is strongest in interrupted light, cold only where A admits detail.
    pixels[offset] = 1 + scratch.residue * 2 + coldMix * 8 + reaction * 28;
    pixels[offset + 1] = 2 + scratch.residue * 4 + coldMix * 16 + reaction * 86;
    pixels[offset + 2] = 2 + scratch.residue * 3 + coldMix * 18 + reaction * 59;
    pixels[offset + 3] = opaqueByte;
  }
}
