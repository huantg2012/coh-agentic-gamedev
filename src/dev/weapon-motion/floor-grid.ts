import * as T from 'three';
import { handScale } from '@/systems/crystal/gear-hand';

// The near rig uses handScale world units per metre. Keep the grid out
// of the model bounds and let the same camera render it and the arms.
export const floorRadius = 8 * handScale;

export function floorGrid() {
  const plane = new T.PlaneGeometry(2 * floorRadius, 2 * floorRadius).rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    uniforms: { units: { value: handScale } },
    vertexShader: `
      uniform float units;
      varying vec2 metres;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        metres = world.xz / units;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 metres;
      // Measure line width in pixels. Fade each direction separately
      // when perspective packs the lines too closely to resolve.
      float lines(vec2 p, float width) {
        vec2 footprint = max(fwidth(p), vec2(0.00001));
        vec2 d = abs(fract(p + 0.5) - 0.5) / footprint;
        vec2 strength = (1.0 - smoothstep(vec2(0.0), vec2(width), d))
                      * (1.0 - smoothstep(vec2(0.08), vec2(0.24), footprint));
        return max(strength.x, strength.y);
      }
      void main() {
        float minor = lines(metres * 4.0, 1.05);
        float major = lines(metres, 1.45);
        float fade = 1.0 - smoothstep(1.6, 8.0, length(metres));
        gl_FragColor = vec4(0.34, 0.60, 0.62, fade * max(0.31 * minor, 0.56 * major));
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(plane, material);
}
