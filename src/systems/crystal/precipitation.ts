import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherAt } from '@/generation/world-study/rift-weather';
import { crossesCanopy, precipitationFloor, rainContact } from './rift-roof';

type Front = ReturnType<typeof weatherAt>;
const wrap = (v: number, width: number) => v - Math.floor(v / width) * width;
const slots = 3600;

/** One draw call. Particle offsets live in the world, not on the camera.
 * There is a single weather height query for the production view and the
 * workshop. The same roof that keeps a character dry clips the streaks. */
export function precipitation(scene: T.Scene, model = false) {
  const seeds = new Float32Array(slots * 4);
  let seed = 17;
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds[i] = seed / 4294967296;
  }
  const points = new T.BufferAttribute(new Float32Array(slots * 12), 3).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry().setAttribute('position', points);
  const material = new T.LineBasicMaterial({
    transparent: true,
    depthWrite: false,
    fog: !model,
    toneMapped: false,
  });
  const particles = new T.LineSegments(geometry, material);
  particles.name = 'rift/precipitation';
  particles.frustumCulled = false;
  particles.visible = false;
  scene.add(particles);
  return {
    update(
      frame: Front,
      origin: T.Vector3,
      seconds: number,
      surface: RiftSurface | undefined,
      width = 535,
      reduced = false,
      firstPerson = !model,
    ) {
      // The workshop can switch to the same fog pass as a real departure.
      if (firstPerson !== material.fog) {
        material.fog = firstPerson;
        material.needsUpdate = true;
      }
      const { sky, wind, intensity } = frame;
      const ash = sky === 'ash',
        rain = sky === 'rain';
      const far = model && width > 850;
      const count = sky === 'clear' ? 0 : Math.round(intensity * (far ? 36 : rain ? 25 : 16));
      const n = reduced ? Math.round(count * 0.42) : count;
      particles.visible = n > 0;
      if (!n) {
        geometry.setDrawRange(0, 0);
        return;
      }
      material.color.set(rain ? 0xbde2fe : ash ? 0xffb277 : 0xd3fffa);
      material.opacity = (rain ? 0.4 : ash ? 0.74 : 0.82) * (reduced ? 0.65 : 1);
      const t = reduced ? 0 : seconds;
      const depth = far ? 360 : 213;
      const drift = reduced ? 0 : frame.drift;
      let used = 0;
      for (let i = 0; i < n; i++) {
        const off = i * 4;
        const q = seeds[off + 3]!;
        const tau = 6.283185307179586 * q;
        const v = (rain ? -188 : ash ? 14 : -21) * (0.76 + 0.48 * q);
        const sway = rain ? 0 : Math.sin(t * (ash ? 1.5 : 0.78) + tau) * 4;
        const x =
          origin.x +
          wrap(seeds[off]! * width + drift * (0.78 + 0.4 * q) - origin.x + sway, width) -
          width * 0.5;
        const z = origin.z + wrap(seeds[off + 1]! * width - origin.z + sway * 0.65, width) - width * 0.5;
        const y = origin.y + wrap(seeds[off + 2]! * depth + v * t - origin.y, depth) - depth * 0.4;
        const floor = surface ? precipitationFloor(surface, x, z) : -Infinity;
        if (y <= floor) continue;
        const dt = (far ? 1.55 : 1) * (rain ? 0.052 : ash ? 0.085 : 0.045);
        const tailX = x + wind * dt * (0.78 + 0.4 * q);
        const tailFloor = surface ? precipitationFloor(surface, tailX, z) : -Infinity;
        // Never stretch a segment through the lip of a deck, a cliff or a lintel.
        if (y <= tailFloor) continue;
        const falling = y + dt * v;
        let hit = Math.max(floor, tailFloor);
        const clipped = rain && !far && falling < hit;
        const settle = clipped && surface !== undefined && !!surface.weather?.cycle;
        let splash = clipped;
        if (settle) {
          const contact = rainContact(surface, x, tailX, z, floor, tailFloor);
          if (contact === undefined) splash = false;
          else {
            if (y <= contact) continue;
            hit = contact;
            splash = falling < contact;
          }
        }
        const tailY = Math.max(hit + 0.05, falling);
        // Keep the wind angle even on the last fraction of the streak.
        // Sliding the free end leaves the tested contact point in place.
        if (settle && tailY >= y) continue;
        const head = settle ? tailX + (x - tailX) * (y - tailY) / (y - falling) : x;
        if (surface && crossesCanopy(surface, head, y, z, tailX, tailY, z)) continue;
        points.setXYZ(used++, head, y, z);
        points.setXYZ(used++, tailX, tailY, z);
        if (splash && q < 0.68) {
          // Brief crown at the impact, attached to this very drop.
          const bx = tailX + Math.sin(tau) * 1.15, by = tailY + 0.7 + q, bz = z + Math.cos(tau) * 1.15;
          if (surface && crossesCanopy(surface, tailX, tailY, z, bx, by, bz)) continue;
          points.setXYZ(used++, tailX, tailY, z);
          points.setXYZ(used++, bx, by, bz);
        } else if (!rain && !ash && q < 0.48) {
          // Two glints on a turning crystal flake.
          const r = Math.cos(t * 1.8 + tau) * 0.83;
          if (surface && crossesCanopy(surface, x - r, y, z, x + r, y, z)) continue;
          points.setXYZ(used++, x - r, y, z);
          points.setXYZ(used++, x + r, y, z);
        }
      }
      geometry.setDrawRange(0, used);
      points.clearUpdateRanges();
      if (used) points.addUpdateRange(0, used * 3);
      points.needsUpdate = true;
    },
    dispose() {
      particles.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
