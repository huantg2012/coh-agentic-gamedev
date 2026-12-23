import * as T from 'three';

// The simulation has already resolved light, range and line of sight. Never
// infer a hidden object's position from depth, or keep it alive across a wall.
export function coverage(transmission: number) {
  if (transmission <= 0) return 0;
  const x = Math.min(1, transmission / 0.56);
  return x * (2 - x);
}

// A stable screen-door pattern lets a partly revealed object write real depth
// without sorting translucent limbs or showing the far side of a closed mesh.
// The far-field filter integrates this subpixel coverage with its surroundings.
export const dissolve = `
  float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(reveal<threshold) discard;
`;

export function apparition(root: T.Object3D, shared = false, rim = false) {
  const amount = new T.Uniform(1);
  const materials = new Map<T.Material, T.Material>();
  const sprites: T.Sprite[] = [];
  const shadows: T.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof T.Sprite) sprites.push(node);
    if (!(node instanceof T.Mesh)) return;
    if (node.castShadow) shadows.push(node);
    const base: T.Material = node.material;
    if (!materials.has(base)) {
      const mat = shared ? base.clone() : base;
      // Landmark groups share materials. Only the reveal uniform is private.
      if (shared && mat instanceof T.ShaderMaterial && base instanceof T.ShaderMaterial)
        mat.uniforms = { ...base.uniforms };
      const previous = base.onBeforeCompile.bind(base);
      const key = base.customProgramCacheKey();
      mat.customProgramCacheKey = () => key + (rim ? '-patrol' : '-apparition');
      mat.onBeforeCompile = (shader, renderer) => {
        previous(shader, renderer);
        shader.uniforms.reveal = amount;
        // A narrow grazing reflection separates a moving silhouette from
        // a lightless hollow. Use the existing discard and depth, including
        // its instantaneous disappearance behind a solid obstacle.
        if (rim && mat instanceof T.MeshStandardMaterial) {
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            float patrolRim=pow(1.-min(1.,abs(dot(normalize(vViewPosition),normal))),2.55);
            float skyTint=smoothstep(-.56,.89,normal.y);
            outgoingLight+=mix(vec3(.108,.066,.042),vec3(.156,.225,.217),skyTint)
              *patrolRim*(.33+.63*reveal);
            #include <opaque_fragment>
          `);
        }
        shader.fragmentShader =
          'uniform float reveal;\n' +
          shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => m + dissolve);
      };
      materials.set(base, mat);
    }
    node.material = materials.get(base)!;
  });
  let last: number | undefined;
  return (transmission: number, time: number, seek = false) => {
    const target = coverage(transmission);
    // A sight line opening abruptly (such as passing a corner) can only
    // increase coverage over time. Loss of sight always wins immediately.
    const step = seek || last === undefined || time < last ? 1 : Math.max(0, time - last) * 7;
    amount.value = Math.min(target, amount.value + step);
    last = time;
    root.visible = amount.value > 0;
    for (const sprite of sprites) sprite.material.opacity = amount.value * 0.44;
    for (const mesh of shadows) mesh.castShadow = amount.value > 0.5;
    return amount.value;
  };
}
