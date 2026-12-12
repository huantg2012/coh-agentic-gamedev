import * as T from 'three';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { grain } from './patina';

// Build one continuous skin over the exposed edges of the actual missing cells.
// The profile bends above the sight line. No camera-relative billboards.
function shell(h: Hollow) {
  const g = new T.BufferGeometry(),
    points: number[] = [],
    indices: number[] = [];
  const corners = new Map<string, number>();
  const radius = Math.sqrt(Math.abs(h.edges.reduce((sum, [x, z, X, Z]) => sum + x * Z - X * z, 0)) / (2 * Math.PI));
  const lift = 32,
    peak = h.height * (0.66 + 0.16 * Math.cos(h.phase * 3)),
    rings = 34;
  const axis = (f: number) =>
    new T.Vector3(
      h.x + radius * (0.38 * Math.sin(f * 3) * Math.cos(h.phase) + 0.35 * f * Math.sin(h.phase)),
      lift + f * (peak - lift),
      h.z + radius * (0.38 * Math.sin(f * 3) * Math.sin(h.phase) - 0.35 * f * Math.cos(h.phase)),
    );
  function meridian(x: number, z: number) {
    const key = x + ',' + z;
    const existing = corners.get(key);
    if (existing !== undefined) return existing;
    const start = points.length / 3;
    corners.set(key, start);
    const a = Math.atan2(z - h.z, x - h.x);
    const r = Math.hypot(z - h.z, x - h.x);
    // Keep the contact and the whole eye band exact. A scalloped underside
    // pinches inward between them, taking the stair steps out of the profile.
    for (const y of [-6, 0, 3, 6, 10, 14, 18, 22, 26, 29, 32]) {
      const waist = Math.sin(Math.PI * T.MathUtils.clamp(y / 29, 0, 1));
      const d = r * (1 - Math.pow(waist, 1.32) * (0.39 + 0.18 * Math.sin(a * 4 + h.phase) + 0.085 * Math.cos(a * 13)));
      const sweep = a + 0.24 * waist;
      points.push(h.x + d * Math.cos(sweep), y, h.z + d * Math.sin(sweep));
    }
    for (let j = 1; j <= rings; j++) {
      const f = j / rings,
        c = axis(f);
      const warp = T.MathUtils.smoothstep(f, 0, 0.28);
      const spin = a + f * f * (1.22 + Math.sin(h.phase));
      const flank =
        1 +
        0.106 * Math.sin(a * 3 + h.phase + f * 6) +
        0.074 * Math.cos(a * 7 - f * 5) +
        0.032 * Math.sin(a * 13 + f * 11);
      const bulge =
        Math.sqrt(1 - f * f) * (1 + 0.13 * Math.sin(f * 4.7) + 0.14 * Math.cos(h.phase * 4) * Math.sin(f * 6.28));
      const d = T.MathUtils.lerp(r, radius * flank, warp * 0.94) * bulge;
      const twist = Math.min(radius * 0.21, (peak - lift) * 0.25) * Math.sin(spin + h.phase) * Math.sin(Math.PI * f);
      points.push(c.x + d * Math.cos(spin), c.y + twist, c.z + d * Math.sin(spin));
    }
    return start;
  }
  for (const [x, z, X, Z] of h.edges) {
    const a = meridian(x, z),
      b = meridian(X, Z);
    for (let j = 0; j < rings + 10; j++) indices.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return { g, radius, axis, peak };
}

function ink() {
  const t = new T.Uniform(0);
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), t },
    vertexShader: `
      varying vec3 p,n;
      #include <fog_pars_vertex>
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:
      grain +
      `
      #include <fog_pars_fragment>
      varying vec3 p,n;
      uniform float t;
      void main(){
        vec3 eye=normalize(cameraPosition-p);
        float fall=clamp(1.-abs(dot(normalize(n),eye)),0.,1.);
        vec2 uv=vec2(p.x*.81+p.z*.63,p.y-.3*t);
        float wave=noise2(uv*.062)+.43*noise2(uv*.16);
        float tear=noise2(uv*vec2(.47,.059)+wave*1.8);
        float ragged=noise2(uv*vec2(1.2,.08)+.58*wave);
        float root=exp(-abs(p.y)*.095);
        float dust=noise2(uv*vec2(1.49,.54));
        fall*=.63+.31*dust+.08*tear;
        float rim=pow(fall,3.)+.82*exp(-abs(p.y)*.39);
        float thread=pow(fall,8.)*2.7+pow(tear,6.)*(.08+root*.47);
        // Distant flecks move at a different parallax than the frayed skin.
        vec3 stars=eye*112.+p*.026;
        vec2 sky=stars.xy+stars.z*vec2(.71,.27)+wave*.18;
        float spark=smoothstep(.956,.999,hash(floor(sky)))*(1.-smoothstep(.01,.19,length(fract(sky)-.5)));
        vec3 c=vec3(.0016,.00058,.0017)*(.39+.77*wave)+vec3(.71,.53,.41)*spark;
        c+=vec3(.049,.15,.128)*rim*(.18+wave*.71)*(.24+tear);
        c+=vec3(.95,.26,.042)*thread*(.02+smoothstep(.55,1.2,wave))*(dust+.18);
        c+=vec3(.49,.126,.037)*root*pow(ragged,4.)*(tear+dust);
        c+=vec3(.65,.39,.21)*pow(1.-smoothstep(.0,.076,abs(wave-.66)),3.)*rim*ragged;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float depth=fogDensity*vFogDepth;
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-depth*depth*.20));
      }`,
  });
  return { material, t };
}

export function absences(scene: T.Scene, hollows: Hollow[], random: () => number) {
  if (!hollows.length) return () => {};
  const { material, t } = ink();
  const orbits: T.Group[] = [];
  const splinter = new T.OctahedronGeometry(1);
  const stone = new T.MeshStandardMaterial({ color: 0x422d28, metalness: 0.49, roughness: 0.61, flatShading: true });
  const thread = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const transform = new T.Object3D();
  for (const h of hollows) {
    const { g, radius, axis, peak } = shell(h);
    const missing = new T.Mesh(g, material);
    missing.name = 'crystal-absence';
    missing.castShadow = true;
    scene.add(missing);
    const ash = new T.InstancedMesh(splinter, stone, h.edges.length * 3);
    for (let i = 0; i < ash.count; i++) {
      const [x, z, X, Z] = h.edges[Math.floor(i / 3)]!;
      const u = random(),
        lift = random();
      const a = T.MathUtils.lerp(x, X, u),
        b = T.MathUtils.lerp(z, Z, u);
      const spin = Math.atan2(b - h.z, a - h.x);
      const width = 0.19 + random() * 0.92,
        length = 1.3 + 5 * random();
      transform.position.set(a + Math.cos(spin) * random() * 5, lift * 22 + 1, b + Math.sin(spin) * random() * 5);
      transform.rotation.set(0, -spin + 0.8, 0.18 + lift * 0.65, 'YXZ');
      transform.scale.set(width, length, width * 0.67);
      transform.updateMatrix();
      ash.setMatrixAt(i, transform.matrix);
    }
    scene.add(ash);
    // The highest fragment is physically separate. Sky and branches are
    // visible through the split from below, with different parallax on each side.
    const tip = axis(1);
    for (let j = 0; j < 4; j++) {
      const shell = new T.IcosahedronGeometry(1, 4);
      const v = shell.getAttribute('position');
      const angle = h.phase + j * 2.4;
      const size = j === 0 ? radius * 0.49 : radius * (0.18 - 0.035 * j);
      const gap = j === 0 ? size * 0.68 : size;
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i),
          y = v.getY(i),
          z = v.getZ(i);
        const l = size * (0.95 + 0.16 * Math.sin(4 * x + 3 * y + angle) + 0.12 * Math.cos(5 * z - 3 * y));
        v.setXYZ(i, (x * 1.24 + y * 0.91) * l, y * 0.78 * l, z * l * 0.69);
      }
      shell.rotateY(angle);
      shell.computeVertexNormals();
      const rock = new T.Mesh(shell, material);
      rock.position.set(
        tip.x + Math.cos(angle) * radius * (j ? 0.86 : 0.38),
        peak + gap + 7 + j * 2,
        tip.z + Math.sin(angle) * radius * (j ? 0.86 : 0.38),
      );
      scene.add(rock);
    }
    const orbit = new T.Group();
    orbit.position.copy(axis(0.64));
    orbit.position.y = Math.max(peak - 5, 42 + radius * 0.75);
    orbit.rotation.order = 'YXZ';
    orbit.rotation.x = 0.21 + 0.08 * Math.sin(h.phase);
    scene.add(orbit);
    orbits.push(orbit);
    // Split the wake into broken, eccentric filaments and entrained fragments.
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (let j = 0; j < 58; j++) {
      const from = random() * 6.28,
        length = 0.26 + random() * 3.1;
      const r = radius * (1.12 + random() * 0.61);
      const y = (random() - 0.5) * radius * 0.41;
      const width = 0.053 + Math.pow(random(), 3) * 0.43;
      const color = new T.Color([0xffc372, 0xb15a35, 0x66ac96, 0x502622][j % 4]!);
      const start = positions.length / 3;
      for (let i = 0; i <= 48; i++) {
        const f = i / 48,
          a = from + length * f,
          w = width * Math.sin(f * Math.PI) * (0.25 + random());
        const d = r * (1 - 0.22 * f + 0.043 * Math.sin(a * 3 + h.phase));
        for (const side of [-1, 1]) {
          positions.push(
            Math.cos(a) * (d + w * side),
            y * (1 - f) + 0.073 * d * Math.cos(a * 2) + side * w,
            Math.sin(a) * (d + w * side),
          );
          const grain = 0.22 + random() * 1.15;
          colors.push(color.r * grain, color.g * grain, color.b * grain);
        }
        const k = start + i * 2;
        if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
    const ribbons = new T.BufferGeometry();
    ribbons.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    ribbons.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    ribbons.setIndex(indices);
    orbit.add(new T.Mesh(ribbons, thread));
    const debris = new T.InstancedMesh(splinter, stone, 170);
    for (let j = 0; j < debris.count; j++) {
      const a = random() * Math.PI * 2,
        d = radius * (1.16 + random() * 0.62);
      const size = 0.25 + Math.pow(random(), 4) * 3.5;
      transform.position.set(d * Math.cos(a), (random() - 0.5) * radius * 0.54, d * Math.sin(a));
      transform.rotation.set(random(), -a, random() * 0.6);
      transform.scale.set(size, size * 0.56, size * (1 + random() * 2.7));
      transform.updateMatrix();
      debris.setMatrixAt(j, transform.matrix);
    }
    orbit.add(debris);
  }
  return (time: number) => {
    t.value = time;
    orbits.forEach((o, i) => {
      o.rotation.y = hollows[i]!.phase + time * 0.126;
    });
  };
}
