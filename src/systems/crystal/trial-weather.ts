import * as T from 'three';
import { deckRise, groundHeight, lintelThickness, type RiftSurface } from '@/generation/world-study/rift-surface';

/** Only a workshop draft carries weather. Authored world lighting and
 * detection ranges remain untouched on a normal departure. */
export function trialWeather(scene:T.Scene, surface:RiftSurface) {
  const weather = surface.weather;
  if (!weather) return;
  const {sky, light, fog, intensity, wind} = weather;
  for (const node of scene.children) {
    if (node instanceof T.DirectionalLight || node instanceof T.HemisphereLight)
      node.intensity *= .22 + light * .012;
  }
  const rain = sky === 'rain', ash = sky === 'ash';
  const count = sky === 'clear' ? 0 : Math.round(intensity * (rain ? 21 : 13));
  const points = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry().setAttribute('position',points);
  const material = new T.LineBasicMaterial({
    color: rain ? 0xaacbe8 : ash ? 0xffb470 : 0xf2ffff, transparent:true, depthWrite:false,
    opacity: rain ? .42 : .8, toneMapped:false,
  });
  const particles = new T.LineSegments(geometry,material);
  particles.name = 'workshop/weather';
  particles.frustumCulled = false;
  particles.visible = count > 0;
  if (count) scene.add(particles);
  const span = 510, depth = 205;
  const cycle = (n:number, size:number) => n - Math.floor(n / size) * size;
  const speed = rain ? -180 : ash ? 10 : -19;
  return {
    update(eye:T.Vector3, seconds:number, mist:T.FogExp2) {
      mist.density *= .62 + fog * .019;
      if (!count) return;
      let visible = 0;
      for (let i=0; i<count; i++) {
        // World-fixed cycles. When the camera moves, old drops leave the
        // camera volume without sliding across the ground with the player.
        const x = eye.x + cycle(i*137.217 + seconds*wind - eye.x,span) - span*.5;
        const z = eye.z + cycle(i*233.5141 - eye.z + Math.sin(i + seconds)*2,span) - span*.5;
        const y = eye.y + cycle(i*109.127 + seconds*speed - eye.y,depth) - depth*.4;
        const col = Math.floor(x/surface.unit), row = Math.floor(z/surface.unit);
        if (col < 0 || row < 0 || col >= surface.cols || row >= surface.rows) continue;
        const ceiling = surface.ceiling[row*surface.cols + col]!;
        let stop = ceiling ? ceiling + lintelThickness : 0;
        for (const deck of surface.decks) stop = Math.max(stop,deckRise(deck,x,z));
        const floor = groundHeight(surface,x,z) + stop;
        if (y < floor) continue;
        const len = rain ? .056 : .04;
        points.setXYZ(visible++,x,y,z);
        points.setXYZ(visible++,x + wind*len,Math.max(floor,y + speed*len),z);
      }
      geometry.setDrawRange(0,visible);
      points.needsUpdate = true;
    },
    dispose() {
      particles.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
