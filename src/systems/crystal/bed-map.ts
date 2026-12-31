import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';

// Colonies and basin reflections use the expedition's read-only height samples.
// Match the bed's triangle diagonal rather than smoothing over ridges.
export function bedMap(s: RiftSurface) {
  const texture = new T.DataTexture(s.heights, s.cols, s.rows, T.RedFormat, T.FloatType);
  texture.needsUpdate = true;
  return {
    levels: { value: texture },
    gridSize: { value: new T.Vector3(s.cols, s.rows, s.unit) },
  };
}
export const bedShader = /* glsl */ `
  uniform sampler2D levels;
  uniform vec3 gridSize;
  float underfoot(vec2 xz) {
    vec2 p=clamp(xz/gridSize.z-.5,vec2(0.),gridSize.xy-1.);
    vec2 b=min(floor(p),gridSize.xy-2.), a=p-b;
    vec2 uv=(b+.5)/gridSize.xy, d=1./gridSize.xy;
    float east=texture2D(levels,uv+vec2(d.x,0.)).r;
    float south=texture2D(levels,uv+vec2(0.,d.y)).r;
    if(a.x+a.y<=1.)return texture2D(levels,uv).r*(1.-a.x-a.y)+east*a.x+south*a.y;
    return texture2D(levels,uv+d).r*(a.x+a.y-1.)+east*(1.-a.y)+south*(1.-a.x);
  }
`;
