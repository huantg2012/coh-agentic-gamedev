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
