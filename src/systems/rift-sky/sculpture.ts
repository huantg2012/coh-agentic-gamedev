import * as T from 'three';
import { grain } from '../crystal/patina';

/** Geometry is batched per moving bone. Cross sections carry both their
 * width and depth, so a keel, tendon or chisel point can use the same sweep.
 * Local axes: up is Y, +Z points out of the face. */
export type P = [number, number, number];
export type Section = [number, number, number, number, number?];
const v = (p: P | Section) => new T.Vector3(p[0], p[1], p[2]);
const TAU = Math.PI * 2;
export class Sculpture {
  private vertices: number[] = [];
  private colours: number[] = [];
  private heat: number[] = [];
  private seed: number;
  constructor(seed = 521) {
    this.seed = seed;
  }
  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private face(a: T.Vector3, b: T.Vector3, c: T.Vector3, color: T.Color, h: number, shade: number) {
    this.vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) this.colours.push(color.r * shade, color.g * shade, color.b * shade);
    this.heat.push(h, h, h);
  }
  triangle(a: P, b: P, c: P, color: number, h = 0) {
    this.face(v(a), v(b), v(c), new T.Color(color), h, 1);
  }
  quad(a: P, b: P, c: P, d: P, color: number, h = 0) {
    const col = new T.Color(color),
      x = v(a),
      y = v(b),
      z = v(c),
      w = v(d);
    this.face(x, y, z, col, h, 1);
    this.face(x, z, w, col, h, 0.94);
  }
  sweep(path: Section[], color: number, sides = 8, heat = 0, twist = 0) {
    const col = new T.Color(color);
    const points = path.map(v);
    let prior: T.Vector3[] = [],
      axis = new T.Vector3(1, 0, 0);
    for (let j = 0; j < points.length; j++) {
      const q = points[j]!,
        d = points[Math.min(j + 1, path.length - 1)]!.clone()
          .sub(points[Math.max(0, j - 1)]!)
          .normalize();
      if (Math.abs(axis.dot(d)) > 0.98)
        axis = Math.abs(d.z) > 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1);
      const depth = d.clone().cross(axis).normalize();
      axis = depth.clone().cross(d).normalize();
      const ring: T.Vector3[] = [],
        w = path[j]![3],
        h = path[j]![4] ?? w;
      for (let k = 0; k < sides; k++) {
        const a = (k * TAU) / sides + twist * j;
        ring.push(
          q
            .clone()
            .addScaledVector(axis, Math.cos(a) * w)
            .addScaledVector(depth, Math.sin(a) * h),
        );
      }
      for (let k = 0; k < sides; k++) {
        const next = (k + 1) % sides;
        const shade = 0.82 + this.rand() * 0.32;
        if (j) {
          this.face(prior[k]!, prior[next]!, ring[k]!, col, heat, shade);
          this.face(ring[k]!, prior[next]!, ring[next]!, col, heat, shade);
        } else if (w > 0) this.face(q, ring[next]!, ring[k]!, col, heat, shade);
        if (j === path.length - 1 && w > 0) this.face(q, ring[k]!, ring[next]!, col, heat, shade);
      }
      prior = ring;
    }
  }
  rod(a: P, b: P, r: number, c: number, h = 0, end = r, sides = 6) {
    this.sweep(
      [
        [...a, r],
        [...b, end],
      ],
      c,
      sides,
      h,
    );
  }
  oval([x, y, z]: P, [rx, ry, rz]: P, c: number, h = 0, n = 12) {
    const path: Section[] = [];
    for (let i = 0; i <= n / 2; i++) {
      const a = (i * TAU) / n - Math.PI / 2;
      path.push([x, y + ry * Math.sin(a), z, rx * Math.cos(a), rz * Math.cos(a)]);
    }
    this.sweep(path, c, n, h);
  }
  hoop(
    [x, y, z]: P,
    rx: number,
    ry: number,
    r: number,
    color: number,
    heat = 0,
    axis: 'xy' | 'xz' | 'zy' = 'xy',
    sides = 24,
  ) {
    const path: Section[] = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i * TAU) / sides,
        u = rx * Math.cos(a),
        w = ry * Math.sin(a);
      path.push([
        x + (axis === 'zy' ? 0 : u),
        y + (axis === 'xz' ? 0 : w),
        z + (axis === 'xy' ? 0 : axis === 'xz' ? w : u),
        r,
      ]);
    }
    this.sweep(path, color, 5, heat);
  }
  brick([x, y, z]: P, [w, h, d]: P, angle: number, col: number, heat = 0, tilt = 0) {
    const p = (u: number, v: number, t: number): P => {
      const a = u * w * 0.5,
        b = v * h * 0.5,
        c = t * d * 0.5;
      const u1 = a * Math.cos(tilt) - b * Math.sin(tilt);
      return [
        x + u1 * Math.cos(angle) - c * Math.sin(angle),
        y + a * Math.sin(tilt) + b * Math.cos(tilt),
        z + u1 * Math.sin(angle) + c * Math.cos(angle),
      ];
    };
    for (const s of [-1, 1]) {
      this.quad(p(s, 1, -1), p(s, 1, 1), p(s, -1, 1), p(s, -1, -1), col, heat);
      this.quad(p(-1, s, 1), p(1, s, 1), p(1, s, -1), p(-1, s, -1), col, heat);
      this.quad(p(-1, 1, s), p(1, 1, s), p(1, -1, s), p(-1, -1, s), col, heat);
    }
  }
  mesh(parent: T.Object3D, mat: T.Material, name: string) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3));
    g.setAttribute('heat', new T.Float32BufferAttribute(this.heat, 1));
    g.computeVertexNormals();
    const m = new T.Mesh(g, mat);
    m.name = name;
    parent.add(m);
    return m;
  }
}

/** Weathering lives in local space. Use the same custom key light on
 * distant animated silhouettes and their much smaller metal fittings. */
export function patina(rim: number, fog: number, falloff = 0.0025) {
  const pulse = new T.Uniform(0);
  const surface = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: {
      rim: { value: new T.Color(rim) },
      fogTone: { value: new T.Color(fog) },
      falloff: { value: falloff },
      pulse,
    },
    vertexShader: `
   attribute float heat;
   varying vec3 albedo,localPoint,n,eye;
   varying float glow;
   void main(){
    localPoint=position;
    albedo=color;
    glow=heat;
    vec4 p=modelMatrix*vec4(position,1.);
    n=normalize(mat3(modelMatrix)*normal);
    eye=cameraPosition-p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
   }`,
    fragmentShader:
      grain +
      `
   varying vec3 albedo,localPoint,n,eye;
   varying float glow;
   uniform vec3 rim,fogTone;
   uniform float falloff,pulse;
   void main(){
    vec2 p=localPoint.xy+vec2(.741,-.522)*localPoint.z;
    float vein=noise2(p*.27+noise2(p*1.27));
    float worn=noise2(p*vec2(1.18,3.66)+vein*3.);
    float scratch=noise2(p*vec2(6.1,.41)+vein*4.);
    vec3 N=normalize(n),V=normalize(eye);
    if(dot(N,V)<0.)N=-N;
    vec3 L=normalize(vec3(.22,.81,-.46));
    float soft=.28+.88*max(0.,dot(N,L))+.19*max(0.,N.y);
    float edge=pow(max(0.,1.-abs(dot(N,V))),2.6);
    float abrasion=smoothstep(.57,.94,vein*.4+worn*.35+scratch*.4);
    vec3 body=albedo*soft*(.54+vein*.43+.54*worn);
    body+=rim*(.024*abrasion+edge*(.055+.28*abrasion+.08*pulse));
    body+=rim*pow(max(0.,dot(N,normalize(V+L))),22.)*(.08+.6*abrasion);
    // Occlusion in pits and a cooler contour against the bright sky.
    float pits=smoothstep(.20,.46,.55*vein+.45*scratch);
    body*=.63+.37*pits;
    body+=rim*edge*(.078+.145*pulse)*smoothstep(-.6,.3,N.y);
    body+=glow*albedo*(.81+.36*scratch+2.7*pulse);
    float f=length(eye)*falloff;
    gl_FragColor=vec4(mix(fogTone,body,exp(-f*f)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  });
  return { surface, pulse };
}
