import * as T from 'three';

// Leather dust, visible only in the lit view. Every fleck is a function of
// time since contact, so seeking backwards and changing speed are exact.
export function clubDust() {
  const root = new T.Group();
  root.visible = false;
  const size = 32;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x - 15.5, y - 15.5) / 16;
    pixels[(y * size + x) * 4 + 3] = 255 * (1 - T.MathUtils.smoothstep(r, .12, 1));
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const flecks = Array.from({ length: 24 }, (_, i) => {
    const angle = i * 2.4;
    const soft = i % 5 === 0;
    const material = new T.SpriteMaterial({ map, depthWrite: false, color: soft ? 0xeab17e : 0xffdb9d });
    const sprite = new T.Sprite(material);
    root.add(sprite);
    const speed = (soft ? 2 : 5) + i * 17 % 11 * (soft ? .29 : .75);
    const velocity = new T.Vector3(Math.cos(angle), Math.sin(angle), .08 + i % 4 * .09).multiplyScalar(speed);
    return { sprite, angle, velocity, soft, life: 94 + (i * 37 % 46) };
  });
  function sample(ms: number, origin: T.Vector3 | undefined) {
    root.visible = !!origin && ms >= 0 && ms < 140;
    if (!origin || !root.visible) return;
    root.position.copy(origin);
    const t = ms / 1000;
    const travel = .004 + .075 * (1 - Math.exp(-t / .075));
    for (const { sprite, angle, velocity, soft, life } of flecks) {
      sprite.position.copy(velocity).multiplyScalar(travel);
      sprite.position.y -= 19.5 * t * t;
      const fade = 1 - T.MathUtils.smoothstep(ms, 12, life);
      sprite.material.opacity = (soft ? .28 : .95) * fade;
      sprite.material.rotation = angle + (soft ? 0 : t * 6);
      if (soft) sprite.scale.setScalar(.12 + 1.7 * t);
      else sprite.scale.set(.014 + .058 * fade, .013, 1);
    }
  }
  function dispose() {
    root.removeFromParent();
    map.dispose();
    for (const { sprite } of flecks) sprite.material.dispose();
  }
  return { root, sample, dispose };
}
