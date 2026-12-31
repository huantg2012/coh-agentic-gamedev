/** One physical scale for the full keeper rig, its shadow, and the horizontal
 * plane of a rift. Grid resolution, camera pitch and display size do not enter
 * the conversion. The first-person arms use a separate projection. */
export const keeperEyeHeight = 31.375;
/** Aim at a searchable pile. Loose items use a separate, lower mark. */
export const searchTargetHeight = 12;
export const riftUnitsPerMetre = keeperEyeHeight / 1.62;

export const riftMetres = (units: number) => units / riftUnitsPerMetre;
export const metresText = (units: number) => riftMetres(units).toFixed(1) + ' 米';

/** Unsupported legacy views omit this reading. Zero is a valid sight distance. */
export function sightText(radius?: number) {
  return radius !== undefined && Number.isFinite(radius) && radius >= 0 ? metresText(radius) : undefined;
}
