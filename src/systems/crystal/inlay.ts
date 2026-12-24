import * as T from 'three';
import { grain } from './patina';

// The common shear of the exposed fibre bed, in Three's Y-up coordinates.
// Local +X follows the pull. The crystals of moving creatures turn with them.
export const fibreYaw = -0.91;

// One prism spans local y=0..1. Cleavage planes truncate the hexagonal shaft
// at unequal angles. A broad bevel carries the sky while its neighbour stays dark.
export function inlayGeometry(seed = 0, simple = false) {
  const xyz: number[] = [],
    uv: number[] = [],
    colors: number[] = [];
  const tone = (n: number) => 0.5 + 0.5 * Math.sin(seed * 47.9 + n * 2.732);
  const point = (i: number, y: number) => {
    const a = (i * Math.PI) / 3 + 0.08 * tone(i);
    const width = (0.88 + 0.12 * tone(i + 6)) * (1 - 0.095 * y);
    return new T.Vector3(Math.cos(a) * width, y, Math.sin(a) * width * 0.84);
  };
  const ring = (y: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = point(i, y);
      if (simple) return [a];
      return [
        a.clone().lerp(point((i + 5) % 6, y), 0.024 + 0.048 * tone(i + 1)),
        a.clone().lerp(point((i + 1) % 6, y), 0.047 + 0.035 * tone(i + 8)),
      ];
    }).flat();
  const bottom = ring(0),
    top = ring(1.4);
  let faces = [
    bottom,
    [...top].reverse(),
    ...bottom.map((a, i) => [a, top[i]!, top[(i + 1) % top.length]!, bottom[(i + 1) % bottom.length]!]),
  ];
  const planes = [
    [0.35, 0.125],
    [-0.11, 0.21],
    [-0.18, -0.27],
    [0.085, -0.13],
  ] as const;
  const normals = planes.map(
    ([x, z]) => new T.Vector3(x * (0.7 + 0.6 * tone(x)), 1, z * (0.73 + 0.48 * tone(z + 4))),
  );
  if (simple) {
    // Retain each shaft corner up to the first cleavage plane. A six-sided
    // cap meeting at the original tip replaces the bevels and tiny slivers.
    const peak = new T.Vector3(0, 1, 0);
    top.forEach((p, i) => {
      const base = bottom[i]!;
      const t = Math.min(...normals.map((n) => (1 - base.dot(n)) / (p.dot(n) - base.dot(n))));
      p.lerpVectors(base, p, t);
    });
    faces.splice(1, 1);
    top.forEach((p, i) => faces.push([p, peak, top[(i + 1) % top.length]!]));
  } else
    for (const n of normals) {
      const cap: T.Vector3[] = [];
      faces = faces
        .map((f) => {
          const out: T.Vector3[] = [];
          let a = f[f.length - 1]!;
          for (const b of f) {
            const da = a.dot(n) - 1,
              db = b.dot(n) - 1;
            if (da > 0 !== db > 0) {
              const p = a.clone().lerp(b, da / (da - db));
              if (!cap.some((q) => q.distanceToSquared(p) < 1e-12)) cap.push(p);
              out.push(p);
            }
            if (db <= 0) out.push(b);
            a = b;
          }
          return out;
        })
        .filter((f) => f.length >= 3);
      if (cap.length >= 3) {
        const mid = cap.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(cap.length);
        const angle = (p: T.Vector3) => Math.atan2(p.z - mid.z, p.x - mid.x);
        faces.push(cap.sort((a, b) => angle(b) - angle(a)));
      }
    }
  const root = new T.Color(0x070f1b),
    heart = new T.Color(0x0c4738),
    tip = new T.Color(0x8bd9bd);
  for (const [i, face] of faces.entries()) {
    const shaft = i > 0 && i <= bottom.length;
    const bevel = !simple && shaft && (i & 1) === 1;
    const brightness = bevel ? 1.59 : 0.36 + 0.86 * tone(i + 2);
    const across = shaft
      ? bottom[i % bottom.length]!.clone()
          .sub(bottom[i - 1]!)
          .normalize()
      : new T.Vector3(0.72, 0, 0.48);
    for (let k = 2; k < face.length; k++) {
      for (const p of [face[0]!, face[k - 1]!, face[k]!]) {
        xyz.push(p.x, p.y, p.z);
        const color = root
          .clone()
          .lerp(heart, Math.min(1, p.y * 1.42))
          .lerp(tip, Math.max(0, p.y - 0.79) * 2.85)
          .multiplyScalar(brightness);
        if (bevel) color.lerp(tip, 0.14 * p.y);
        colors.push(color.r, color.g, color.b);
        uv.push(0.5 + across.dot(p) * 0.77, p.y);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.name = '深青斜断晶';
  return g;
}

// Cloning an actor for fades must keep the finish. Use a material subclass
// instead of attaching a callback to an individual material instance.
class Inlay extends T.MeshStandardMaterial {
  override onBeforeCompile(s: T.WebGLProgramParametersWithUniforms) {
    s.vertexShader =
      'varying vec2 vPrism;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPrism=uv;');
    s.fragmentShader =
      'varying vec2 vPrism;\n' +
      grain +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 spar=vPrism;
        float height=clamp(spar.y,0.,1.);
        float polish=1.-smoothstep(.22,1.12,length(fwidth(spar*vec2(42.,4.))));
        float silk=mix(.5,noise2(spar*vec2(42.,4.)),polish);
        float depth=noise2(spar*vec2(4.,8.));
        float inclusion=smoothstep(.48,.83,depth)*(.19+.76*silk);
        vec2 fissUV=vec2(spar.x,height+.152*spar.x+.079*depth);
        float cloudy=noise2(fissUV*vec2(4.9,31.));
        float cleavage=smoothstep(.72,.9,cloudy)*polish;
        diffuseColor.rgb*=.21+.59*depth+.67*silk;
        diffuseColor.rgb+=vec3(.005,.09,.049)*inclusion*height+vec3(.16,.223,.193)*cleavage;
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        vec3 eye=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float sky=smoothstep(.27,.86,ray.y);
        float slit=smoothstep(.73,.89,dot(ray,normalize(vec3(-.64,.68,.31))));
        float crown=smoothstep(.45,.93,height);
        float glancing=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),3.);
        float sheen=smoothstep(.16,.92,height);
        float line=abs(height-.768+.087*spar.x+.04*depth);
        float fissure=(1.-smoothstep(.002,.024+fwidth(height),line))*polish;
        totalEmissiveRadiance+=sheen*(vec3(.012,.079,.054)*(.21+inclusion+fissure*.88)
        +vec3(.16,.34,.33)*(glancing*.69+sky*(.08+.31*silk))*crown)
        +vec3(.46,.57,.53)*slit*(.12+.88*crown)*(.6+.69*silk);
      `,
        );
  }
  override customProgramCacheKey() {
    return 'grove-inlay-cut';
  }
}

export function inlayMaterial(): T.MeshStandardMaterial {
  const m = new Inlay({ vertexColors: true, roughness: 0.23, metalness: 0.21, side: T.DoubleSide });
  m.name = '湿晶 · 墨绿';
  return m;
}
