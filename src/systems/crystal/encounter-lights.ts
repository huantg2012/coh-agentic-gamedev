import * as T from 'three';

// Three includes the number of visible point lights in every program key.
// A patrol entering or leaving sight used to recompile the entire forest,
// even if the light on its eye was completely dark. Keep the carried lamp
// separate, and mirror the exit and attack flashes into fixed scene slots.
const slots = 4;

function shown(light: T.PointLight, scene: T.Scene) {
  for (let node: T.Object3D | null = light; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

export function encounterLights(scene: T.Scene) {
  const sources: T.PointLight[] = [];
  scene.traverse((node) => {
    if (node instanceof T.PointLight && node.parent !== scene && !node.castShadow && node.layers.mask === 1) {
      sources.push(node);
      node.layers.disableAll();
    }
  });
  const pool = Array.from({ length: Math.min(slots, sources.length) }, () => new T.PointLight(0, 0));
  for (const light of pool) scene.add(light);
  const position = new T.Vector3();
  const weights = new Float64Array(pool.length);

  function update(eye: T.Vector3) {
    for (const light of pool) light.intensity = 0;
    let used = 0;
    for (const source of sources) {
      if (!source.intensity || !shown(source, scene)) continue;
      source.getWorldPosition(position);
      const weight = source.parent?.name === 'exit'
        ? Infinity
        : source.intensity / (1 + position.distanceToSquared(eye));
      // Only overlapping flashes compete for reflected light. Eye sprites,
      // glow on the body, silhouettes and attack timing stay per creature.
      let index = used;
      if (used === pool.length) {
        index = 0;
        for (let i = 1; i < used; i++) if (weights[i]! < weights[index]!) index = i;
        if (weight <= weights[index]!) continue;
      } else used++;
      weights[index] = weight;
      const light = pool[index]!;
      light.position.copy(position);
      light.color.copy(source.color);
      light.intensity = source.intensity;
      light.distance = source.distance;
      light.decay = source.decay;
    }
  }

  function dispose() {
    for (const source of sources) source.layers.set(0);
    for (const light of pool) light.removeFromParent();
    sources.length = pool.length = 0;
  }
  return { update, dispose };
}
