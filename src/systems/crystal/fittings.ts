import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain } from './patina';

export type Point = [number, number, number];
type Profile = [number, number][];
export const leather = 0x664537,
  burnish = 0x895940,
  welt = 0x2b2020,
  wax = 0x364850,
  brass = 0xb07745,
  aged = 0x805239,
  edge = 0xd39f62,
  thread = 0xb49672,
  iron = 0x454348,
  oxide = 0x47716a,
  crimson = 0x883326,
  kelp = 0x203131;

// Keep the wear in rigid local space. Cloth, leather, and metal have distinct
// highlight widths, but share a single draw call per moving part.
export function rainSkin(scale: number) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.customProgramCacheKey = () => 'rift-salt';
  mat.onBeforeCompile = (s) => {
    s.uniforms.riftScale = { value: scale };
    s.vertexShader =
      'attribute float finish; varying float vFinish; varying vec3 vSurface;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFinish=finish; vSurface=position;',
      );
    s.fragmentShader =
      grain +
      'varying float vFinish; varying vec3 vSurface; uniform float riftScale;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec2 uvWear=(vSurface.xy+vSurface.z*vec2(.82,-.43))*riftScale;
        float span=length(fwidth(uvWear));
        float patina=noise2(uvWear*.39+2.);
        float worn=noise2(uvWear*1.96+patina);
        float scratch=mix(noise2(uvWear*vec2(12.,2.)+2.*worn),.5,smoothstep(.04,.18,span));
        float grit=mix(noise2(uvWear*9.),.5,smoothstep(.04,.19,span));
        float salt=smoothstep(.66,.83,.35*patina+.3*worn+.35*grit);
        float metal=smoothstep(.23,.52,vFinish);
        float dry=smoothstep(.58,.78,.43*patina+.29*worn+.28*scratch);
        vec3 tint=diffuseColor.rgb;
        vec3 tarnish=tint.r>1.5*tint.b && tint.g>.3*tint.r ? vec3(.039,.137,.107) : vec3(.148,.047,.022);
        diffuseColor.rgb=mix(tint,tarnish,dry*metal*.93)*(.56+.34*worn+.41*grit+.25*scratch);
        diffuseColor.rgb+=salt*mix(vec3(.086,.063,.043),vec3(.176,.137,.098),metal);
        float pit=smoothstep(.63,.85,.5*worn+.5*grit);
        diffuseColor.rgb*=1.-.64*pit;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=clamp(.62-.21*metal+.17*dry-.16*patina+.16*pit+.13*(grit-.5),.29,.84);`,
        )
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor=vFinish*(1.-.82*dry);`);
  };
  return mat;
}

/** Offline assembly within a constructor. Each geometry is consumed exactly once. */
export class Fittings {
  private pieces: T.BufferGeometry[] = [];
  get vertexCount() {
    return this.pieces.reduce((n, piece) => n + piece.getAttribute('position').count, 0);
  }
  part(g: T.BufferGeometry, color: number, p: Point = [0, 0, 0], metal = 0, turn: Point = [0, 0, 0]) {
    g.rotateX(turn[0])
      .rotateY(turn[1])
      .rotateZ(turn[2])
      .translate(...p);
    const count = g.getAttribute('position').count;
    const rgb = new Float32Array(count * 3),
      tint = new T.Color(color);
    for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    g.setAttribute('finish', new T.BufferAttribute(new Float32Array(count).fill(metal), 1));
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
    this.pieces.push(g);
  }
  oval(p: Point, r: Point, c: number, m = 0, a: Point = [0, 0, 0]) {
    this.part(new T.SphereGeometry(1, 10, 7).scale(...r), c, p, m, a);
  }
  box(p: Point, r: Point, c: number, m = 0, a: Point = [0, 0, 0]) {
    this.part(new T.BoxGeometry(...r), c, p, m, a);
  }
  turned(profile: Profile, c: number, m = 0, p: Point = [0, 0, 0], a: Point = [0, 0, 0], sides = 20) {
    this.part(
      new T.LatheGeometry(
        profile.map((pair) => new T.Vector2(...pair)),
        sides,
      ),
      c,
      p,
      m,
      a,
    );
  }
  hoop(y: number, r: number, w: number, c: number, m = 0.55, x = 0, z = 0) {
    this.part(new T.TorusGeometry(r, w, 5, 22), c, [x, y, z], m, [Math.PI / 2, 0, 0]);
  }
  // The profile is sampled along arc length, not the knot index. Short,
  // tightly bent paths keep rounded knuckles and creases of constant width.
  line(path: Point[], r: number | number[], c: number, m = 0, segments = path.length * 2, sides = 6) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
    const g = new T.TubeGeometry(curve, segments, typeof r === 'number' ? r : 1, sides);
    if (typeof r !== 'number') {
      const position = g.getAttribute('position'),
        normal = g.getAttribute('normal');
      const center = new T.Vector3();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments,
          f = t * (r.length - 1),
          k = Math.min(Math.floor(f), r.length - 2);
        const radius = T.MathUtils.lerp(r[k]!, r[k + 1]!, f - k);
        curve.getPointAt(t, center);
        for (let j = i * (sides + 1); j < (i + 1) * (sides + 1); j++)
          position.setXYZ(
            j,
            center.x + normal.getX(j) * radius,
            center.y + normal.getY(j) * radius,
            center.z + normal.getZ(j) * radius,
          );
      }
      g.computeVertexNormals();
    }
    this.part(g, c, [0, 0, 0], m);
  }
  geometry() {
    const merged = mergeGeometries(this.pieces);
    this.pieces = [];
    return merged;
  }
  mount(parent: T.Group, material: T.Material, shadow = false) {
    const mesh = new T.Mesh(this.geometry(), material);
    mesh.castShadow = shadow;
    parent.add(mesh);
    return mesh;
  }
}
