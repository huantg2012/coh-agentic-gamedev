import type { FogExp2 } from 'three';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';

// The two extremes tint the existing, physically limited fog. The middle
// grade keeps the world's original light. The showroom uses the same colours.
export function tintFieldFog(fog: FogExp2, grade: PollutionGrade, basin: boolean, kilns: boolean, edge: number) {
  if (grade === 'low') {
    if (basin) fog.color.setRGB(.211, .305, .247);
    else if (kilns) fog.color.setRGB(.094, .112, .142);
    else fog.color.setRGB(.126, .169, .16);
  } else if (grade === 'severe') {
    if (basin) fog.color.setRGB(.026, .071 + .027 * edge, .136);
    else if (kilns) fog.color.setRGB(.139 + .07 * edge, .033, .021);
    else fog.color.setRGB(.066, .041, .129 + .027 * edge);
  }
}

// Material fog uses the simulation's effective sight radius. The separate
// depth filter in Haze only softens what this pass actually draws.
export function fieldFogDensity(reach: number, edge: number) {
  return 0.49 / Math.max(40, reach) + edge * edge * 0.005;
}

// Keep the dark cores of the solid hollows readable at their near edge.
export const hollowFog = /*glsl*/ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float depth=fogDensity*vFogDepth;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-depth*depth*.20));
    #else
      #include <fog_fragment>
    #endif
  #endif
`;
