import * as T from 'three';
import { type Foundry, beam, box, drum, group, hoop, mesh, pipe, seed, tau, weld, type XYZ } from './forge';
const common = `
 uniform float time;
 uniform sampler2D fogBank;
 float cloud(vec2 p){
 float a=texture2D(fogBank,p*.51+time*.0016).r;
 float b=texture2D(fogBank,p*1.83-a*.23-vec2(time*.003,0.)).r;
 return .66*a+.34*b;
 }
`;
const output = `
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
// An occultation behind two independently advecting strata. Directions stay
// fixed in the sky even when the camera changes floor.
const sky =
  common +
  `
 varying vec3 dir;
 void main(){
 vec3 d=normalize(dir);
 vec3 sun=normalize(vec3(-.41,.149,-1.));
 float r=length(d-sun);
 vec2 p=d.xz/(.12+abs(d.y))*.29;
 float mist=cloud(p+vec2(0.,-.008*time));
 float curl=cloud(d.xy*vec2(1.,4.)+mist*.16);
 float horizon=exp(-abs(d.y)*4.);
 vec3 bg=mix(vec3(.009,.025,.046),vec3(.14,.25,.28),horizon);
 bg*=.38+mist*.96;
 vec3 ember=vec3(1.,.385,.112);
 bg+=ember*(.073/(r+.085)+.29*exp(-r*3.))*(.38+curl);
 vec2 q=(d-sun).xy;
 float flare=cloud(normalize(q+vec2(.00001))*.75+time*.002);
 float rad=.103+.007*(flare-.5);
 bg+=ember*pow(.018/(.008+abs(r-rad)),1.46)*(.25+flare*2.);
 bg+=vec3(3.,2.,1.3)*(1.-smoothstep(.001,.005,abs(r-rad)));
 bg=mix(vec3(.038,.035,.039)+vec3(.09,.042,.02)*mist,bg,smoothstep(rad-.004,rad,r));
 float veil=smoothstep(.42,.73,curl*.56+mist*.44)*.85;
 bg=mix(bg,vec3(.07,.123,.145)+ember*.1/(r+.19),veil);
 bg+=vec3(.08,.14,.13)*exp(-abs(d.y+.04)*12.)*mist;
 gl_FragColor=vec4(bg,1.);
` +
  output;
const tide =
  common +
  `
 varying vec3 pos;
 void main(){
 vec2 p=pos.xz;
 float current=cloud(p*vec2(.08,.26)+vec2(0.,time*.04));
 float foam=cloud(p*vec2(.29,1.)+current*.42-time*.021);
 vec3 eye=normalize(pos-cameraPosition);
 float scatter=pow(max(0.,dot(normalize(eye.xz),normalize(vec2(-.44,-1.)))),24.);
 vec3 c=mix(vec3(.006,.028,.043),vec3(.15,.31,.3),smoothstep(.25,.77,current)*foam);
 c+=vec3(.22,.62,.57)*smoothstep(.64,.75,foam);
 c+=vec3(1.,.36,.11)*scatter*smoothstep(.25,.74,foam);
 gl_FragColor=vec4(mix(c,vec3(.086,.183,.214),smoothstep(16.,64.,distance(cameraPosition,pos))),1.);
` +
  output;
export function drownedCity(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const random = seed(3579);
  const atmosphere = (vertexShader: string, fragmentShader: string) =>
    new T.ShaderMaterial({
      uniforms: { time: clock, fogBank: { value: f.noise } },
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
    });
  const dome = mesh(
    scene,
    new T.SphereGeometry(145, 48, 32),
    atmosphere(
      `varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); }`,
      sky,
    ),
  );
  dome.name = 'sky';
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  const water = mesh(
    scene,
    new T.PlaneGeometry(204, 204, 180, 180),
    atmosphere(
      `varying vec3 pos;uniform float time;
 void main(){pos=(modelMatrix*vec4(position,1.)).xyz;pos.y+=.28*sin(pos.z*.68+time)+.12*cos(pos.x*.7+time*.77);
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
      tide,
    ),
    0,
    -4.1,
    0,
  );
  water.name = 'tide';
  water.rotation.x = -Math.PI / 2;
  const slate = new T.MeshLambertMaterial({ color: 0x21343b }),
    rust = new T.MeshLambertMaterial({ color: 0x513c34 }),
    dark = new T.MeshLambertMaterial({ color: 0x111920 });
  const lit = f.lit(0xf98750, 1.8);
  // Facades face the safe island. Use instanced masonry for deep window bays.
  const blocks = new Map<T.Material, T.Matrix4[]>(),
    dummy = new T.Object3D();
  function slab(g: T.Group, m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    if (!blocks.has(m)) blocks.set(m, []);
    blocks.get(m)!.push(new T.Matrix4().multiplyMatrices(g.matrixWorld, dummy.matrix));
  }
  const ruins = group(scene),
    inverted = group(scene);
  for (let i = 0; i < 89; i++) {
    const a = (tau * (i + random() * 0.45)) / 89,
      r = 19 + random() * 47;
    const up = i % 6 === 1;
    const w = 3 + random() * 6,
      h = up ? 5 + random() * 14 : 5 + random() * (r * 0.48);
    const g = group(
      up ? inverted : ruins,
      5 + Math.sin(a) * r,
      up ? h + 7 + r * 0.18 : -6,
      Math.cos(a) * r,
      Math.PI + a + random() * 0.42,
    );
    g.rotation.z = (random() - 0.5) * 0.64 + (up ? Math.PI : 0);
    g.rotation.x = (random() - 0.5) * 0.42;
    if (Math.abs(a - 3.56) < 0.22) g.position.y += up ? 7 : -h * 0.8;
    g.updateWorldMatrix(true, false);
    slab(g, slate, 0, h * 0.5, 0, w, h, w * 0.7);
    const trim = random() < 0.45 ? slate : rust;
    if (i % 3 !== 0) {
      const u = w * (random() - 0.5) * 0.61;
      slab(g, trim, u, h, 0.02, w * 0.53, random() * 5, w * 0.49);
      slab(g, dark, u, h - 0.26, w * 0.31, w * 0.59, 0.32, 0.73);
    }
    if (i % 2 === 0)
      for (let k = 0; k < 4; k++)
        slab(g, dark, w * 0.27 + k * 0.24, h * 0.51, w * 0.38, 0.11, h * (1 + random() * 0.13), 0.16);
    for (let j = 0; j < 4; j++) {
      const u = w * (random() - 0.5);
      slab(g, trim, u, h * 0.35, w * 0.345, 0.21, h * (0.66 + random() * 0.55), 0.32);
    }
    for (const s of [-1, 1]) slab(g, rust, s * w * 0.46, h * 0.5, 0, 0.33, h + 0.47, w * 0.76);
    for (let y = h; y > 1; y -= 2.25) {
      slab(g, trim, 0, y, 0, w + 0.4, 0.19, w * 0.75);
      if (random() < 0.43) slab(g, dark, 0.28 * w, y - 0.18, w * 0.35, w * 0.46, 0.34, 0.55);
      for (let x = -w * 0.5 + 0.85; x < w * 0.5 - 0.42; x += 1.43) {
        if (random() < 0.14) continue;
        slab(g, random() < 0.029 ? lit : dark, x, y - 1.15, w * 0.354, 0.72, 1.36, 0.13);
        slab(g, slate, x, y - 1.79, w * 0.37, 0.99, 0.135, 0.26);
        if (random() < 0.7) slab(g, trim, x, y - 1.15, w * 0.354 + 0.08, 0.07, 1.36, 0.07);
      }
    }
    if (random() < 0.51) {
      drum(g, rust, 0, h + 1, 0, 0.39, 4, 0.28, 10);
      drum(g, dark, 0, h + 3, 0, 0.37, 0.27, 0.37, 10);
    }
    for (let k = 0; k < 5; k++)
      slab(g, dark, (random() - 0.5) * w, h, (random() - 0.5) * w * 0.65, 0.18, 0.5 + random() * 3, 0.18);
    if (up)
      for (let j = 0; j < 4; j++) {
        const x = (random() - 0.5) * w,
          tail = 3 + random() * 6;
        pipe(
          g,
          dark,
          0.06,
          [
            [x, h, 0],
            [x + 0.7, h + 2, 0],
            [x - 0.3, h + tail * 0.8, 0.6],
            [x + 1, h + tail, 1],
          ],
          9,
          5,
        );
      }
  }
  ruins.name = 'ruins';
  weld(ruins, false);
  inverted.name = 'inverted';
  weld(inverted, false);
  blocks.forEach((array, m) => {
    const inst = new T.InstancedMesh(new T.BoxGeometry(), m, array.length);
    array.forEach((matrix, i) => inst.setMatrixAt(i, matrix));
    inst.name = 'windows';
    scene.add(inst);
  });
  // Remains of the gigantic tide engines, ribs, suspended service walks
  // and seized flywheels repeated at different stages of submersion.
  const bones = group(scene);
  for (const [x, z, size, a] of [
    [-15, -18, 1, 0.62],
    [23, -11, 0.78, -0.8],
    [-15, 8, 0.78, 1.96],
    [13, 26, 1.45, 3.54],
  ] as const) {
    const g = group(bones, x, -5, z, a);
    g.scale.setScalar(size);
    g.rotation.z = 0.25;
    for (let i = 0; i < 8; i++) {
      const y = 17 - i * 0.96;
      const rib: XYZ[] = [
        [0, -1, -2 * i],
        [0, y * 0.45, -2 * i],
        [1, y * 0.77, -2 * i],
        [4, y * 0.93, -2 * i],
        [8 - i * 0.44, y, -2 * i],
      ];
      pipe(g, slate, 0.55, rib, 18, 9);
      pipe(
        g,
        rust,
        0.17,
        rib.map(([u, b, c]) => [u - 0.86, b + 0.31, c]),
        18,
      );
      for (let j = 1; j < 5; j++) {
        const [u, b, c] = rib[j]!;
        beam(g, dark, [u, b, c], [u - 0.86, b + 0.31, c], 0.19, 0.54);
        if (j === 4) beam(g, rust, [u, b, c], [u + 0.22, b - 2 - random() * 4, c + 0.22], 0.038);
      }
    }
    hoop(g, rust, 6, 8, 0, 4.4, 0.41, 76);
    hoop(g, dark, 6, 8, 0, 3.8, 0.23, 76);
    for (let j = 0; j < 18; j++) {
      const t = (tau * j) / 18;
      beam(g, slate, [6, 8, 0], [6 + 4.5 * Math.sin(t), 8 + 4.5 * Math.cos(t), 0], 0.11, 0.42);
    }
    for (let i = 0; i < 6; i++)
      pipe(
        g,
        dark,
        0.084 + i * 0.013,
        [
          [0, 9 - i * 0.5, 0],
          [6, 6 - i * 0.6, 2],
          [15, 5 - i * 0.61, 3],
          [22, 13 - i * 0.2, 0],
        ],
        24,
        6,
      );
  }
  bones.name = 'bones';
  weld(bones, false);
  // A slow undertow orbits debris above the waterline.
  const debris = group(scene, 4, 0, 0);
  for (let i = 0; i < 510; i++) {
    const a = random() * tau,
      r = 13 + random() * 33;
    const s = 0.03 + random() ** 4 * 0.8;
    box(
      debris,
      dark,
      r * Math.sin(a),
      random() ** 2 * 21 - 3,
      r * Math.cos(a),
      s,
      s * 0.53,
      s * 0.72,
    ).rotation.set(a, a * 3, random() * 6);
  }
  debris.name = 'debris';
  weld(debris, false);
  return () => {
    const t = clock.value;
    debris.rotation.y = t * 0.006;
    debris.position.y = Math.sin(t * 0.61) * 0.39;
  };
}
