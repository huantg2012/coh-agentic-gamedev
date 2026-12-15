import * as T from 'three';

// r186 still evaluates the full standard-material lighting equation when a
// point light contributes exactly zero. Keep the shader's own attenuation,
// colours and shadows. In particular, a warning can brighten immediately
// without adding/removing a light and recompiling at the instant of a strike.
const original = T.ShaderChunk.lights_fragment_begin;
const localLights = original.replace(
  /getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?RE_Direct\( directLight,[^;]+;/,
  (body) => `
    if (pointLight.color != vec3(0.) &&
        (pointLight.distance <= 0. || distance(pointLight.position, geometryPosition) < pointLight.distance)) {
      ${body}
    }`,
);

const installed = new WeakSet<T.Material>();

function limitLightWork(material: T.Material) {
  if (!(material instanceof T.MeshStandardMaterial) || installed.has(material)) return;
  installed.add(material);
  // Three's default key includes onBeforeCompile.toString(). Capture the
  // original before wrapping so different authored finishes never collide.
  const key = material.customProgramCacheKey();
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', localLights);
  };
  material.customProgramCacheKey = () => key + '/local-lights';
}

/** Apply only to the assembled level. Never mutate Three's shared chunks. */
export function useLocalLights(scene: T.Scene) {
  if (localLights === original) return;
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    if (Array.isArray(node.material)) node.material.forEach(limitLightWork);
    else limitLightWork(node.material);
  });
}
