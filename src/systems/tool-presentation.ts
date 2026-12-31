import type { CatalogAbilityFamily } from '@/systems/contaminant-catalog';
import type { ToolLine } from './tool-targeting';
import type { ContaminantType, Vector2 } from '@/types/game-types';

/** Active, already revealed powers only. Never copy target snapshots, enemy
 * histories, inventory instance keys or hidden results into the renderer. */
export interface FieldPower {
  id: string;
  layer?: number;
  model: string;
  family: CatalogAbilityFamily;
  point: Readonly<Vector2>;
  line: ToolLine | null;
  radius: number;
  remainingMs: number;
  durationMs: number;
  pulseMs: number;
}
export interface FieldUse {
  slot: number;
  model: string;
  timeMs: number;
}

/** Borrowed presentation values. Rendering cannot advance or consume an ability. */
export type ToolPresentationView = {
  readonly elapsedMs: number;
  readonly powers: readonly Readonly<FieldPower>[];
  readonly uses: readonly Readonly<FieldUse>[];
  readonly loadoutTypes: readonly (ContaminantType | null)[];
  readonly seams: readonly Readonly<ToolSeamPresentation>[];
  readonly pressures: readonly Readonly<ToolPressurePresentation>[];
  readonly soundLures: readonly Readonly<ToolSoundPresentation>[];
  readonly siphonRemainingMs: number;
  readonly siphonDurationMs: number;
  readonly muffleEpisodeActive: boolean;
};

export interface ToolSeamPresentation {
  id: number; ax: number; ay: number; bx: number; by: number;
  remainingMs: number; durationMs: number; tension: number; opacity: number;
}
export interface ToolPressurePresentation {
  id: number; x: number; y: number; radius: number;
  remainingMs: number; durationMs: number; opacity: number;
}
export interface ToolSoundPresentation {
  id: number; x: number; y: number; fromX: number; fromY: number; radius: number;
  elapsedMs: number; remainingMs: number; durationMs: number; pulseElapsedMs: number; pulseIntervalMs: number;
}
export interface ToolPresentationFrame {
  elapsedMs: number;
  powers: FieldPower[];
  uses: FieldUse[];
  loadoutTypes: (ContaminantType | null)[];
  seams: ToolSeamPresentation[];
  pressures: ToolPressurePresentation[];
  soundLures: ToolSoundPresentation[];
  siphonRemainingMs: number;
  siphonDurationMs: number;
  muffleEpisodeActive: boolean;
}

export function createToolPresentationFrame(): ToolPresentationFrame {
  return { elapsedMs: 0, powers: [], uses: [], loadoutTypes: [], seams: [], pressures: [], soundLures: [],
    siphonRemainingMs: 0, siphonDurationMs: 0, muffleEpisodeActive: false };
}
