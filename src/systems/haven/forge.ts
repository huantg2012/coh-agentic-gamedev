import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export type XYZ = [number, number, number];
export const v = (...p: XYZ) => new T.Vector3(...p);
export const tau = Math.PI * 2;
export function seed(n: number) {
  return () => ((n = (Math.imul(1664525, n) + 1013904223) | 0) >>> 0) / 4294967296;
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0, angle = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  g.rotation.y = angle;
  return g;
}
export function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function box(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(g, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
}
export function oval(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  n = 20,
) {
  const a = mesh(g, new T.SphereGeometry(1, n, n / 2), m, x, y, z);
  a.scale.set(w, h, d);
  return a;
}
export function drum(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  n = 24,
) {
  return mesh(g, new T.CylinderGeometry(top, r, h, n), m, x, y, z);
}
export function hoop(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  n = 40,
) {
  return mesh(g, new T.TorusGeometry(r, t, 8, n), m, x, y, z);
}
export function pipe(g: T.Object3D, m: T.Material, r: number, points: XYZ[], steps = 18, sides = 8) {
  return mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => v(...a))), steps, r, sides), m);
}
export function beam(g: T.Object3D, m: T.Material, a: XYZ, b: XYZ, r: number, depth?: number) {
  const t = v(...b).sub(v(...a)),
    p = v(...a).addScaledVector(t, 0.5);
  const o = depth
    ? box(g, m, p.x, p.y, p.z, r, t.length(), depth)
    : drum(g, m, p.x, p.y, p.z, r, t.length(), r, 8);
  o.quaternion.setFromUnitVectors(v(0, 1, 0), t.normalize());
  return o;
}
// Merge only the static shell of a joint. Preserve smooth indexed normals and local textile coordinates.
export function weld(g: T.Group, shadows = true) {
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  g.updateWorldMatrix(true, true);
  const inv = g.matrixWorld.clone().invert();
  g.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    let geo: T.BufferGeometry = o.geometry;
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position!.count }, (_, i) => i));
    if (!geo.attributes.uv)
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(geo.attributes.position!.count * 2), 2));
    if (!batches.has(o.material)) batches.set(o.material, []);
    batches.get(o.material)!.push(geo);
  });
  g.clear();
  batches.forEach((geos, m) => {
    const o = mesh(g, mergeGeometries(geos), m);
    o.castShadow = shadows && !m.transparent;
    o.receiveShadow = shadows;
    geos.forEach((a) => a.dispose());
  });
  return g;
}
// Periodic fBm. R is multi-scale water damage, G pigment chips, B the yarn relief.
export function grain() {
  const rand = seed(557),
    size = 512,
    bytes = new Uint8Array(size * size * 4);
  const field = new Float32Array(size * size);
  for (let n = 4; n <= 512; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => rand() - 0.5),
      freq = n / size;
    for (let i = 0; i < field.length; i++) {
      const x = (i % size) * freq,
        y = Math.floor(i / size) * freq,
        a = Math.floor(x),
        b = Math.floor(y);
      const at = (u: number, w: number) => grid[(u % n) + (w % n) * n]!;
      const u = x - a,
        t = y - b;
      field[i] =
        field[i]! +
        T.MathUtils.lerp(
          T.MathUtils.lerp(at(a, b), at(a + 1, b), u),
          T.MathUtils.lerp(at(a, b + 1), at(a + 1, b + 1), u),
          t,
        ) *
          Math.pow(4 / n, 0.44);
    }
  }
  for (let i = 0; i < field.length; i++) {
    const x = i % size,
      y = i >> 9;
    bytes[4 * i] = T.MathUtils.clamp(128 + 155 * field[i]!, 0, 255);
    bytes[4 * i + 1] = rand() * 255;
    bytes[4 * i + 2] = 128 + 58 * Math.sin(((x + y) * Math.PI) / 2) + 40 * Math.sin(((x - y) * Math.PI) / 4);
    bytes[4 * i + 3] = 255;
  }
  const t = new T.DataTexture(bytes, size, size);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipMapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
export class Foundry {
  readonly noise = grain();
  readonly materials = new Set<T.Material>();
  alloy(color: number, metal = 0.48, rough = 0.42, scale = 1, cloth = false) {
    const m = new T.MeshStandardMaterial({ color, metalness: metal, roughness: rough, side: T.DoubleSide });
    this.materials.add(m);
    m.customProgramCacheKey = () => (cloth ? 'weave' : 'wear');
    m.onBeforeCompile = (s) => {
      s.uniforms.grime = { value: this.noise };
      s.uniforms.density = { value: scale };
      s.vertexShader =
        'varying vec3 localP; varying vec3 localN;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
 localP=position;localN=normal;`,
        );
      s.fragmentShader =
        'uniform sampler2D grime; uniform float density; varying vec3 localP; varying vec3 localN;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
 vec3 axes=pow(abs(normalize(localN)),vec3(4.));axes/=max(.001,dot(axes,vec3(1.)));
 vec3 p=localP*density;
 vec3 dirt=texture2D(grime,p.xy).rgb*axes.z+texture2D(grime,p.xz).rgb*axes.y+texture2D(grime,p.yz).rgb*axes.x;
 vec2 st=vec2(p.x+p.z*.73,p.y-p.z*.61);
 vec3 fine=texture2D(grime,st*3.3).rgb;
 float chip=smoothstep(.58,.85,dirt.r*.7+fine.r*.3+dirt.g*.12);
 diffuseColor.rgb*=.44+.88*dirt.r+.48*(fine.g-.5)+.36*(fine.r-.5);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.128,.052,.021),chip*.68);
 ` + (cloth ? `diffuseColor.rgb*=.75+.55*fine.b;` : ''),
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
 roughnessFactor=clamp(roughnessFactor+.21*(dirt.r-.5)+.25*(fine.g-.5)+chip*.32,.14,1.);`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
 normal=normalize(normal+vec3(fine.g-.5,dirt.g-.5,fine.r-.5)*.29);`,
          );
    };
    return m;
  }
  lit(c: number, power = 1) {
    const m = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(power), side: T.DoubleSide });
    this.materials.add(m);
    return m;
  }
  iron = this.alloy(0x324344, 0.63, 0.4, 0.55);
  bronze = this.alloy(0xb57638, 0.7, 0.32, 1.25);
  oxide = this.alloy(0x883d22, 0.5, 0.49, 0.8);
  plaster = this.alloy(0x777568, 0.09, 0.74, 0.44);
  wood = this.alloy(0x74432e, 0.07, 0.55, 0.86);
  black = this.alloy(0x17191b, 0.24, 0.52, 1.45);
  gold = this.lit(0xff9c41, 4);
  ice = this.lit(0x62ffe4, 2);
  private soft = (() => {
    const buf = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < 128 * 128; i++) {
      const r = Math.hypot((i % 128) - 63.5, (i >> 7) - 63.5) / 64;
      buf.set([255, 255, 255, 255 * Math.max(0, Math.exp(-5 * r) - 0.007)], i * 4);
    }
    const t = new T.DataTexture(buf, 128, 128);
    t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();
  glow(g: T.Object3D, x: number, y: number, z: number, size: number, color = 0xff842c, power = 0.8) {
    const m = new T.SpriteMaterial({
      map: this.soft,
      color,
      transparent: true,
      opacity: power,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    this.materials.add(m);
    const a = new T.Sprite(m);
    a.position.set(x, y, z);
    a.scale.setScalar(size);
    g.add(a);
    return a;
  }
  dispose() {
    this.materials.forEach((m) => m.dispose());
    this.noise.dispose();
    this.soft.dispose();
  }
}
