import * as T from 'three';
import { Clay, type Point } from '../cinder/craft';
import { grain } from '../crystal/patina';
import { randomStream } from '../crystal/forest';
import type { Hollow } from '@/generation/world-study/crystal-space';
import type { Vector2 } from '@/types/game-types';
import { berth } from './nacre';
import { lattice, span } from './silk';
import { rope } from './calcium';

/** Fold the underside of the sea into drops and bent columns. The free
 * sections never descend to eye height. Columns end only inside an existing
 * cleft, where the physical lip is already defined by the walk grid. */
export function deluge(
  scene: T.Scene,
  ship: T.Group,
  spawn: Vector2,
  holes: Hollow[],
  seed: number,
  time: T.Uniform<number>,
  flood: number,
  tissue: T.Material,
  ropeMaterial: T.Material,
) {
  if (!flood) return;
  const high = flood === 1;
  const water = new Clay(),
    hem = new Clay(),
    silk = new Clay(),
    rng = randomStream(seed ^ 0x8ed72);
  const bubble = (x: number, z: number, y: number, r: number, h: number, bend: number, fall = false) => {
    const n = 32,
      m = 22,
      k = rng() * 6.28;
    let prev: number[] = [];
    for (let j = 0; j <= m; j++) {
      const row: number[] = [],
        v = j / m;
      const radial = fall
        ? 0.19 + 0.18 * Math.sin(6.28 * v + k) + 0.63 * v * v
        : Math.sqrt(Math.max(0, v)) * (1.52 + 0.51 * Math.cos(v * 6.7 - 0.88));
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          a = u * Math.PI * 2;
        const wave =
          r *
          (0.024 * Math.sin(a * 9 + k + v * 3) +
            0.071 * Math.sin(3 * a + v * 2.7) +
            0.08 * Math.sin(k + 5 * a - v * 4.7));
        const w = (r + wave) * radial;
        const p: Point = [
          x + Math.cos(a) * w + bend * v * v,
          y + h * v + wave * radial,
          z + 0.83 * Math.sin(a) * w + Math.sin(v * 4 + k) * v * r * 0.63,
        ];
        row.push(water.point(p, 0xffffff, u, v));
        if (i && j) water.face(prev[i - 1]!, prev[i]!, row[i]!, row[i - 1]!);
      }
      prev = row;
    }
  };
  const deck = (p: Point) => new T.Vector3(...p).applyMatrix4(ship.matrixWorld).toArray() as Point;
  const { x, y: z } = spawn;
  const port: Point = [x + 348, 204, z - 293],
    stern: Point = [x + 253, 152, z - 44],
    right: Point = [x + 286, 211, z + 220];
  const bow = deck([-98, 18, 0]),
    tail = deck([62, 4, 14]);
  span(silk, hem, rng, port, stern, high ? 24 : 9, high ? 73 : 48, 62, true);
  lattice(silk, rng, port, tail, bow, 14);
  if (high) {
    span(silk, hem, rng, stern, right, -37, 81, -47, true);
    for (let i = 0; i < 23; i++) {
      const p = deck([i * 7 - 87, 3 + rng() * 16, 15 + rng() * 6]);
      const target: Point = [x + 244 + rng() * 46, 127 + 49 * rng(), z - 91 - rng() * 138];
      rope(hem, p, target, rng() * 19, 0.23 + rng() * 0.63, 0x863146, 14);
    }
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < (high ? 8 : 4); i++) {
      const w = 11 + rng() * 18;
      const u = x + 213 + (i % 4) * 77 + (i >= 4 ? 260 : 0),
        v = z + sign * (104 + rng() * 108);
      const floor = high ? 68 + rng() * 51 : 86 + rng() * 49;
      bubble(u, v, floor, w, 140, 44 + rng() * 39);
      // Small satellite drops are part of the same skin batch.
      bubble(u + 3, v + 2, floor - 8 - rng() * 12, w * 0.116, 8, 0);
      const point: Point = [u, floor + 16, v];
      for (let j = 0; j < 6; j++) {
        const b: Point = [u + 44 + 17 * rng(), floor + 74 + rng() * 30, v + (rng() - 0.5) * 86];
        rope(
          hem,
          [u + w * (0.25 + rng() * 0.53), floor + 15, v + rng() * 9],
          b,
          11,
          0.22 + rng() * 0.7,
          0x953947,
          12,
        );
      }
      if (i < 3) lattice(silk, rng, point, sign < 0 ? port : right, [u - 74, 192, v - 32], 7);
    }
  }
  for (const [i, h] of holes.entries()) {
    if (!high && i % 3 !== 0) continue;
    // Match the closed end to the measured shaft. Narrow stems pass
    // behind, never in front of, the existing upper lip.
    bubble(h.x, h.z, 34, high ? 39 : 16, high ? 216 : 169, (rng() - 0.5) * 149, true);
  }
  const liquid = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: { time, pressure: { value: flood } },
    vertexShader: `
   uniform float time;
   varying vec3 p,N;
   varying vec2 st;
   void main(){
    st=uv;N=normal;p=position;
    float motion=smoothstep(36.,83.,p.y);
    p.x+=motion*(1.73*sin(p.z*.09+time*1.19)+sin(p.y*.19-time*2.8));
    p.z+=2.75*motion*cos(p.x*.074-p.y*.058+time*.77);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader:
      grain +
      `
   uniform float time,pressure;
   varying vec3 p,N;
   varying vec2 st;
   void main(){
     vec2 q=vec2(p.x-.72*p.z,p.y+time*31.);
     float roll=noise2(q*vec2(.062,.022));
     float curl=noise2(q*vec2(.19,.034)+roll*2.6);
     float sheet=noise2(q*vec2(.47,.056)+2.3*curl);
     float foam=pow(1.-abs(.43-.63*sheet-.37*curl),11.);
     float rim=pow(1.-abs(dot(normalize(cameraPosition-p),normalize(N))),2.2);
     vec3 c=mix(vec3(.021,.148,.152),vec3(.012,.042,.097),pressure);
     c+=vec3(.074,.24,.34)*(rim+.47*curl)+vec3(.28,.52,.63)*foam*(rim+.17+pow(roll,4.));
     float a=(.37+.45*rim+.23*sheet)*smoothstep(.01,.13,st.y)*(1.-smoothstep(.51,1.,st.y));
     gl_FragColor=vec4(c,a*(1.-smoothstep(411.,762.,distance(p,cameraPosition))));
   }`,
  });
  berth(scene, water.geometry(), liquid, 'hanging-tide', [0, 0, 0], 1, 0, false);
  berth(scene, silk.geometry(), tissue, 'split-membrane', [0, 0, 0], 1, 0, false).renderOrder = -2;
  berth(scene, hem.geometry(), ropeMaterial, 'torn-fibre', [0, 0, 0], 1, 0, false);
}
