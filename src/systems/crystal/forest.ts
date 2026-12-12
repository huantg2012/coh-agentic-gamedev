import { grain } from './patina';
import * as T from 'three';
import { TileType } from '@/types/game-types';
import { forestMargin, forestPressure } from '@/generation/world-study/crystal-space';
import { absences } from './absences';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

// The crystal splits along the grain. A short bevel catches a different band of sky.
export function needle() {
  const verts: number[] = [],
    colors: number[] = [];
  const ring = (i: number, r: number, h: number) => [
    r * Math.cos((i * Math.PI) / 3),
    h,
    r * Math.sin((i * Math.PI) / 3),
  ];
  const levels = [
    [1.05, 0, 0.14],
    [0.86, 0.68, 0.54],
    [0.73, 0.82, 0.95],
    [0.01, 1, 1.6],
  ];
  for (let i = 0; i < 6; i++)
    for (let j = 1; j < levels.length; j++) {
      for (const [side, layer] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const) {
        const [r, h, brightness] = levels[j - 1 + layer] as number[];
        const c = brightness! * [0.75, 1, 0.42, 0.82, 0.46, 1.1][i]!;
        verts.push(...ring(i + side, r!, h!));
        colors.push(c * (0.55 + h! * 0.45), c, c * 1.18);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// World coordinates stay in the simulation's pixels. Group by spatial cell so
// distant meadows and hanging curtains do not need to reach the vertex shader.
class Field {
  private cells = new Map<string, { matrices: T.Matrix4[]; colors: T.Color[] }>();
  private model = new T.Object3D();
  constructor(
    private name: string,
    private geo: T.BufferGeometry,
    private surface: T.Material,
    private shadow = false,
  ) {}
  add(
    x: number,
    h: number,
    z: number,
    width: number,
    height: number,
    lean: number,
    spin: number,
    color: number,
    thickness = width,
  ) {
    const key = Math.floor(x / 256) + '/' + Math.floor(z / 256);
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = { matrices: [], colors: [] }));
    const m = this.model;
    m.position.set(x, h, z);
    m.rotation.set(0, spin, lean, 'YXZ');
    m.scale.set(width, height, thickness);
    m.updateMatrix();
    cell.matrices.push(m.matrix.clone());
    cell.colors.push(new T.Color(color));
  }
  build(scene: T.Scene) {
    for (const { matrices, colors } of this.cells.values()) {
      const batch = new T.InstancedMesh(this.geo, this.surface, matrices.length);
      matrices.forEach((matrix, i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, colors[i]!);
      });
      batch.name = this.name;
      batch.castShadow = this.shadow;
      batch.receiveShadow = true;
      scene.add(batch);
    }
  }
}

// Measure a screen pixel in each noise layer's own coordinates. A layer that
// no longer fits under the pixel converges to its mean, not a random sample.
const mineralFilter = grain + `
float footprint(vec2 uv){
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  return sqrt(max(dot(dx,dx),dot(dy,dy)));
}
float resolved(float span){
  return 1.-smoothstep(.25,1.18,span);
}
float mineralNoise(vec2 uv){
  return mix(.5,noise2(uv),resolved(footprint(uv)));
}
// Widen narrow veins to the filter footprint and preserve their integrated emission.
float veinCoverage(float distanceToVein,float width,float span){
  float radius=sqrt(width*width+.32*span*span);
  return (1.-smoothstep(0.,radius,abs(distanceToVein)))*width/radius;
}
`;

function groundMaterial() {
  const material = new T.MeshStandardMaterial({ roughness: 0.56, metalness: 0.18, side: T.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vRock;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock=position;');
    s.fragmentShader =
      'varying vec3 vRock;\n' +
      mineralFilter +
      `
// Analytic derivatives of the interpolated value noise. The slope stays
// attached to the rock as the camera moves, even at grazing angles.
vec2 rockSlope(vec2 p){
  vec2 a=floor(p),u=fract(p);
  vec2 f=u*u*(3.-2.*u);
  float a0=hash(a),a1=hash(a+vec2(1.,0.)),b0=hash(a+vec2(0.,1.)),b1=hash(a+1.);
  return 6.*u*(1.-u)*vec2(mix(a1-a0,b1-b0,f.y),mix(b0-a0,b1-a1,f.x));
}
` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      // Measure on the unwarped rock to avoid differentiating filtered noise.
      vec2 baseUV=mat2(.8,-.6,.6,.8)*(vRock.xz+vRock.yy*.4);
      vec2 p=baseUV;
      float cloud=mineralNoise(p*.036)+.5*mineralNoise(p*.082);
      p.y+=cloud*6.3+1.12*mineralNoise(p*.26);
      vec2 fineScale=vec2(.083,.62),broadScale=vec2(.021,.26);
      vec2 fine=p*fineScale,broad=p*broadScale;
      float fineSpan=footprint(baseUV*fineScale),broadSpan=footprint(baseUV*broadScale);
      float stripe=mix(.5,noise2(fine),resolved(fineSpan))*.54
                  +mix(.5,noise2(broad),resolved(broadSpan))*.46;
      float flake=mix(.5,noise2(p*1.3),resolved(footprint(baseUV)*1.3));
      float salt=smoothstep(.64,.91,stripe)*.49;
      vec3 earth=mix(vec3(.018,.009,.009),vec3(.072,.088,.058),cloud*.76);
      diffuseColor.rgb=earth*(.38+stripe*.79+flake*.46)+vec3(.23,.34,.237)*salt;
      vec2 oreScale=vec2(.015,.094);
      float ore=veinCoverage(noise2(p*oreScale)-.46,.033,footprint(baseUV*oreScale));
      ore*=smoothstep(.55,.84,cloud)*smoothstep(.25,.54,flake);
      diffuseColor.rgb+=vec3(.092,.376,.283)*ore;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      float detail=resolved(fineSpan*1.6);
      vec2 slope=rockSlope(broad)*vec2(.014,.049)*resolved(broadSpan)
                 +rockSlope(fine)*vec2(.018,.055)*detail;
      slope=mat2(.8,.6,-.6,.8)*slope;
      vec3 tilt=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
      normal=normalize(normal-tilt+normal*dot(tilt,normal));
      // Unresolved facets broaden the specular lobe rather than producing white pinpricks.
      float rough=clamp(.66-.45*stripe+.1*(flake-.5),.32,.82);
      roughnessFactor=sqrt(rough*rough+.052*(1.-detail));
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      totalEmissiveRadiance+=vec3(.019,.15,.124)*ore;
    `,
        );
  };
  return material;
}

function sky() {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { fringe: new T.Uniform(0) },
    depthWrite: false,
    vertexShader: `varying vec3 d;
      void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      grain +
      `
    varying vec3 d;
    uniform float fringe;
    void main(){
      vec3 dir=normalize(d);
      // A wound in the cloud deck. Vertical streaks take the same path as
      // the suspended threads in the canopy and the torn seams on a face.
      vec2 uv=dir.xz/(.24+max(.0,dir.y));
      vec2 skyP=vec2(atan(dir.z,dir.x), dir.y);
      float drift=noise2(uv*1.5)+.58*noise2(uv*3.2)+.23*noise2(uv*11.2);
      float thread=noise2(dir.xz*63.+drift*1.3);
      float dust=noise2(uv*32.)+.43*noise2(uv*81.)+.28*noise2(uv*210.);
      float ink=drift+.35*dust+.11*thread;
      vec3 haze=mix(vec3(.004,.019,.021),vec3(.053,.164,.136),smoothstep(.59,1.61,ink));
      vec3 c=mix(haze,vec3(.004,.009,.008),smoothstep(.19,.85,dir.y+.08*thread));
      vec3 moon=normalize(vec3(1.,.31,-.31));
      vec3 delta=dir-moon;
      float r=length(delta);
      float a=atan(delta.y,dot(delta,normalize(cross(moon,vec3(0,1,0)))));
      vec2 bend=vec2(cos(a),sin(a));
      float filament=noise2(bend*72.+r*9.)*.57+noise2(bend*13.+r*4.)*.73;
      filament=mix(filament,.47+.14*dust,smoothstep(.21,.72,r));
      float limb=.148+.009*noise2(bend*13.)+.005*filament;
      float shell=abs(r-limb);
      float cloud=smoothstep(.56,1.56,ink);
      float rays=smoothstep(.35,1.18,filament);
      c+=vec3(.69,.084,.021)*exp(-r*3.8)*(.13+1.71*cloud)*(.24+rays);
      c+=vec3(.93,.25,.047)*(.012/(shell+.004))*(.19+1.42*rays);
      c+=vec3(1.7,.84,.38)*(.53+rays)*exp(-shell*200.);
      float wake=skyP.x+.30+.04*sin(dir.y*7.);
      float silk=noise2(vec2(wake*391.,dir.y*3.1));
      float curtain=smoothstep(.19,.72,thread*.7+silk*.53)*smoothstep(.0,.24,.24-abs(wake));
      if(r<limb) {
        c=vec3(.0042,.0024,.0023)*(.18+ink)+vec3(.31,.033,.002)*exp(-shell*95.)*rays;
      }
      c*=1.-.74*curtain*(1.-smoothstep(.02,.35,dir.y));
      c+=vec3(.73,.19,.054)*pow(silk,9.)*curtain*(1.-smoothstep(.09,.29,dir.y));
      c*=.68+.36*dust;
      float skyline=.067*noise2(dir.xz*7.)+.083*noise2(dir.xz*14.)+.044*noise2(dir.xz*88.);
      float tide=smoothstep(.018,.22,dir.y+.03*thread);
      c=mix(vec3(.009,.035,.029),c,tide);
      float coast=1.-smoothstep(-.004,.014,dir.y-skyline);
      c=mix(c, vec3(.014,.051,.046)*(.65+.23*thread),coast*.74);
      float scatter=pow(max(0.,dot(dir,moon)),9.)*exp(-abs(dir.y-.08)*10.);
      c+=vec3(.172,.081,.029)*scatter*(.69+thread*.5);
      // Linear light. The horizon and the distant grove enter the same haze pass.
      float shelf=smoothstep(-.023,.14,dir.y+.036*(ink-.85));
      vec3 low=vec3(.011,.038,.041)*(.68+.41*drift+.16*thread);
      low+=vec3(.066,.029,.008)*scatter*(.26+.56*dust);
      c=mix(low,c,shelf);
      gl_FragColor=vec4(mix(c,vec3(.03,.08,.069),fringe*(1.-smoothstep(.06,.66,dir.y))),1.);
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(820, 40, 28), material);
  dome.renderOrder = -10;
  return dome;
}

export function forestRock(mesh: MasterWorld['meshes'][number]) {
  // Use exactly the triangles supplied to nativeBodyCollision for the bases.
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    const z = positions[i + 1]!;
    positions[i + 1] = Math.max(0, positions[i + 2]!) * 1.4;
    positions[i + 2] = z;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setIndex(new T.BufferAttribute(mesh.indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function growForest(scene: T.Scene, world: MasterWorld) {
  const random = randomStream(world.layout.seed ^ 0x28993);
  const map = world.layout.tileMap,
    tile = map.tileSize;
  const ground = groundMaterial();
  const dome = sky();
  scene.add(dome);
  const shard = needle();
  const surface = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.31,
    metalness: 0.32,
    side: T.DoubleSide,
  });
  surface.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vLocal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal=position;');
    shader.fragmentShader =
      'varying vec3 vLocal;\n' +
      mineralFilter +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      vec2 uv=vec2(vLocal.x+vLocal.z*.672,vLocal.y);
      float edge=1.-abs(dot(normal,normalize(vViewPosition)));
      vec2 bandUV=uv*vec2(52.,4.),riftUV=uv*vec2(4.,12.);
      // Keep broad striations and the average seam coverage as fine bands recede.
      float bandWeight=resolved(footprint(bandUV));
      float grainBand=mineralNoise(uv*vec2(8.,3.));
      float band=mix(.5+.52*(grainBand-.5),noise2(bandUV),bandWeight);
      float rift=noise2(riftUV);
      float span=footprint(riftUV);
      float mask=mix(.32,smoothstep(.46,.83,band),bandWeight);
      float seam=veinCoverage(rift-.41,.033,span)*mask;
      rift=mix(.5,rift,resolved(span));
      float gold=smoothstep(.87,1.,band)*smoothstep(.23,.56,rift);
      totalEmissiveRadiance+=vec3(.003,.065,.048)*(.2+pow(edge,3.)*2.)*(.23+band)
        +vec3(.105,.48,.315)*(gold+.36*seam);
      diffuseColor.rgb*=.25+band*.72+rift*.32;
      vec2 ringUV=uv*vec2(43.,36.);
      float ring=mix(.5,noise2(ringUV+band*.23),resolved(footprint(ringUV)));
      diffuseColor.rgb*=.35+1.1*ring;
      totalEmissiveRadiance+=vec3(.094,.135,.084)*smoothstep(.82,.98,ring)*band;
    `,
      );
  };
  const crystal = new Field('crystal', shard, surface, true);
  const grass = new Field('grass', shard, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  const cords = new Field('cords', shard, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  const silk = new Field('silk', shard, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  const stone = new Field(
    'stone',
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ roughness: 0.7, flatShading: true }),
    true,
  );
  const space = world.crystalSpace!;
  const margin = (x: number, z: number) => forestMargin(space, x, z);
  const clearance = (x: number, z: number, radius: number) => margin(x, z) < -radius * 1.24 - 6;
  const firstHollow = scene.children.length;
  const pulse = absences(scene, space.hollows, randomStream(world.layout.seed ^ 0x93b2));
  const hollowParts = scene.children.slice(firstHollow);
  const sprout = randomStream(world.layout.seed ^ 0x481ab);
  function spire(x: number, z: number, size: number, solid = false) {
    const tilt = 0.09 + random() * 0.18;
    // A buried knot pins a suspended stand to its base even when the broadest
    // individual shard failed the edge clearance check.
    const radius = Math.min(12, size * 0.06);
    if (solid || clearance(x, z, radius + 4)) {
      crystal.add(x, solid ? 0 : -56, z, radius, size * 0.81 + (solid ? 0 : 56), 0.025, 0.82, 0x264b43);
    }
    for (let i = 0; i < 9; i++) {
      const h = size * (i ? 0.18 + random() * 0.71 : 1);
      const r = h * (0.035 + random() * 0.066);
      const dx = i ? (random() - 0.5) * size * 0.21 : 0;
      const y = z + (random() - 0.5) * 12,
        spin = 0.59 + random() * 0.4;
      const slope = tilt - (dx / size) * 2;
      if (!solid && !clearance(x + dx, y, r * 1.16 + Math.abs(Math.tan(slope)) * 54)) continue;
      const start = solid ? 40 : -6;
      // Keep the crown on the central trunk instead of starting in mid-air.
      crystal.add(
        solid ? x + dx * 0.32 : x + dx,
        start,
        solid ? z + (y - z) * 0.32 : y,
        r,
        h,
        slope,
        spin,
        [0x284445, 0x496852, 0x1b514f, 0x54433e, 0x7d573f][i % 5]!,
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = random() * Math.PI * 2,
        h = size * (0.53 + random() * 0.36);
      const len = size * (0.25 + random() * 0.45);
      const lean = 0.78 + random() * 0.53;
      const bx = x - tilt * (h - (solid ? 40 : 0)) * 0.72,
        bz = z + tilt * (h - (solid ? 40 : 0)) * 0.72;
      crystal.add(bx, h, bz, size * 0.027, len, lean, a, 0x436655);
      // Secondary branches and hanging bundles stay clear of travel height.
      // Their growth follows the slope of the parent rather than the world axes.
      for (let j = 0; j < 12; j++) {
        const t = 0.25 + 0.73 * sprout();
        const cx = bx - Math.cos(a) * Math.sin(lean) * len * t;
        const cz = bz + Math.sin(a) * Math.sin(lean) * len * t;
        const cy = h + Math.cos(lean) * len * t;
        const shoot = j % 3 === 0;
        const l = size * (0.06 + sprout() * 0.28);
        const spread = a + (sprout() - 0.5) * 1.6;
        cords.add(
          cx,
          cy,
          cz,
          (shoot ? 0.014 : 0.006) * size,
          shoot ? l : Math.max(1, Math.min(l, cy - 53)),
          shoot ? 0.46 + sprout() * 0.53 : Math.PI + 0.13 * sprout(),
          spread,
          0x436c58,
        );
      }
      for (let k = 0; k < 22; k++) {
        const t = 0.22 + random() * 0.7;
        const tx = bx - Math.cos(a) * Math.sin(lean) * len * t;
        const tz = bz + Math.sin(a) * Math.sin(lean) * len * t;
        const y = h + Math.cos(lean) * len * t;
        const drop = Math.min(y - 63, (0.11 + random() * 0.35) * size);
        if (drop < 5) continue;
        cords.add(tx, y, tz, random() * 0.82 + 0.12, drop, Math.PI + 0.12 * sprout(), 0.9, k % 2 ? 0x6da393 : 0x799479);
        if (k % 3 === 0)
          silk.add(tx + drop * 0.037, y - drop, tz - drop * 0.047, 0.42, 2.2, 0, 0, k % 2 ? 0xffca80 : 0x4ebc98);
      }
    }
  }
  // Walkable ground continues into distant swells. Rise only beyond the
  // playable margin; the underlying physics surface stays exactly level.
  const land: number[] = [],
    faces: number[] = [];
  function rise(x: number, z: number) {
    const d = Math.max(0, -margin(x, z) - 24);
    const swell = Math.sin(x * 0.044 + Math.cos(z * 0.028)) + Math.cos(z * 0.072 + x * 0.041);
    return Math.min(d, 190) * (0.27 + swell * 0.085 + 0.087 * Math.sin(z * 0.025 - x * 0.014));
  }
  const span = tile * 2,
    pad = 480;
  const width = Math.ceil((map.cols * tile + 2 * pad) / span) + 1;
  for (let z = -pad; z <= map.rows * tile + pad; z += span) {
    for (let i = 0; i < width; i++) {
      const x = i * span - pad,
        k = land.length / 3;
      land.push(x, rise(x, z), z);
      if (i && k >= width) faces.push(k - width - 1, k - 1, k, k - width - 1, k, k - width);
    }
  }
  const verge = randomStream(world.layout.seed ^ 0x3df27);
  for (let j = -16; j < map.rows + 16; j++)
    for (let i = -16; i < map.cols + 16; i++) {
      const x = i * tile,
        z = j * tile,
        edge = margin(x + 4, z + 4);
      if (edge < 68) {
        const thick = T.MathUtils.smoothstep(68 - edge, 0, 100);
        const tuft = thick * (0.61 + 0.36 * Math.sin(x * 0.097 + Math.cos(z * 0.05)) + 0.21 * Math.cos(z * 0.13));
        if (edge < -42 && verge() < 0.006 && clearance(x, z, 34)) spire(x, z, 112 + verge() * 175);
        if (edge > -108 && tuft > 0.08)
          for (let k = 0; k < 6; k++) {
            const a = x + verge() * tile,
              b = z + verge() * tile;
            const h = 2 + tuft * (4 + verge() * (edge > 0 ? 12 : 31));
            grass.add(
              a,
              rise(a, b) - 1,
              b,
              0.22 + verge() * 0.62,
              h,
              0.14 + verge() * 0.69,
              1.28 + Math.sin(x * 0.04 + z * 0.02),
              k % 3 ? 0x659984 : 0xba7948,
              0.32,
            );
            if (!k) silk.add(a, rise(a, b), b, 0.16, h, 0.35, 1.25, 0xffb368);
          }
      }
      if (edge < 0 || map.tiles[j]?.[i] === TileType.VOID) continue;
      const density = Math.sin(x * 0.075 + Math.cos(z * 0.09)) + Math.sin(z * 0.086 + x * 0.041);
      if (density > 0.03 || random() < 0.065) {
        for (let k = 0; k < 9; k++) {
          const a = x + random() * tile,
            b = z + random() * tile;
          const h = 1.2 + random() * (3 + density * 3);
          grass.add(
            a,
            0,
            b,
            0.075 + random() * 0.36,
            h,
            0.08 + random() * 0.77,
            0.21 + random() * 0.91,
            k % 4 ? 0x648172 : 0xac6545,
            0.17,
          );
          if (k === 0 && random() < 0.34) silk.add(a, 0.25, b, 0.14, h * 0.82, 0.35, 0.7, 0xffbb6c);
        }
      }
      if (random() < 0.31)
        stone.add(x + 3, -0.9, z + 2, 1 + random() * 4, 1 + random() * 2, 0.17, 0.76, 0x494038, 1 + random() * 2);
    }
  const floor = new T.BufferGeometry();
  floor.setAttribute('position', new T.Float32BufferAttribute(land, 3));
  floor.setIndex(faces);
  floor.computeVertexNormals();
  const bed = new T.Mesh(floor, ground);
  bed.name = 'continuous-forest';
  bed.receiveShadow = true;
  scene.add(bed);
  for (const mesh of world.meshes) {
    if (!mesh.spec.blocking) continue;
    const geometry = forestRock(mesh);
    const positions = geometry.attributes.position!.array;
    const rock = new T.Mesh(geometry, ground);
    rock.castShadow = rock.receiveShadow = true;
    rock.name = mesh.spec.shapeProfile ?? mesh.spec.family;
    scene.add(rock);
    for (let i = 0; i < 3; i++) {
      let idx = 0;
      for (let k = 0; k < 32; k++) {
        const next = 3 * Math.floor((random() * positions.length) / 3);
        if (positions[next + 1]! > positions[idx + 1]!) idx = next;
      }
      const x = positions[idx]!,
        z = positions[idx + 2]!;
      crystal.add(x, 0, z, 7, 84, 0.07, 0.6, 0x546853);
      spire(x, z, 122 + random() * 103, true);
    }
  }
  // Trunks beyond the trail form a second, staggered skyline.
  for (let j = -160; j < map.rows * tile + 160; j += 82)
    for (let i = -160; i < map.cols * tile + 160; i += 82) {
      if (!clearance(i, j, 110) || random() < 0.63) continue;
      crystal.add(i, -112, j, 16 + random() * 21, 239 + random() * 280, 0.15 + random() * 0.22, 0.75, 0x324c4a);
    }
  // A buried belt of thin spires separates the real edge from the sky dome.
  for (let j = -170; j < map.rows * tile + 170; j += 45) {
    for (let i = -170; i < map.cols * tile + 170; i += 45) {
      if (!clearance(i, j, 66) || sprout() < 0.26) continue;
      const h = 144 + sprout() * 94;
      for (let k = 0; k < 5; k++)
        crystal.add(
          i + sprout() * 14,
          -107,
          j + sprout() * 14,
          2 + sprout() * 5,
          h * (0.77 + 0.32 * sprout()),
          sprout() * 0.36 - 0.18,
          1.1,
          0x264540,
        );
    }
  }
  for (const field of [crystal, grass, silk, stone, cords]) field.build(scene);
  return {
    dome,
    bed,
    hollowParts,
    update(x: number, z: number, time: number) {
      pulse(time);
      const edge = forestPressure(space, x, z);
      dome.material.uniforms.fringe!.value = edge;
      return edge;
    },
  };
}
