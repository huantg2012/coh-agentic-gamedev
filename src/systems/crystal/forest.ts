import { crownRock } from '@/systems/crystal/sites/install';
import { bindSiteWear } from './site-wear';
import { dressingRadius, habitatClearance } from './habitat-ground';
import { drapeGeometry, drapeInstance, terrainBed, terrainLift } from './terrain-drape';
import { rockVerticalScale, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherAt, type RiftWeather } from '@/generation/world-study/rift-weather';
import { fieldBounds, FieldBatch, fieldCellSize } from './forest-batch';
import { saltDrift } from './drift';
import { fordModels, type FordModel } from './ford';
import { fibreYaw, inlayGeometry, inlayMaterial } from './inlay';
import { arch, rush, shard } from './nacre';
import { crystalCanopy } from './canopy';
import { cloudBreak } from './cloud-break';
import { grain } from './patina';
import * as T from 'three';
import { TileType } from '@/types/game-types';
import { forestMargin, forestPressure } from '@/generation/world-study/crystal-space';
import { absences, hollowPeak } from './absences';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export function needle() {
  return shard();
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
    if (!width) return;
    const key = Math.floor(x / fieldCellSize) + '/' + Math.floor(z / fieldCellSize);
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
  build(scene: T.Scene, groundBatches: GroundBatch[], terrain?: RiftSurface) {
    const followSlope = ['stone', 'ford/shelf', 'ford/steps', 'ford/seam'].includes(this.name);
    const box = fieldBounds(this.name, this.geo);
    const transformed = new T.Box3();
    for (const [cell, { matrices, colors }] of this.cells) {
      const batch = new FieldBatch(this.geo, this.surface, matrices.length);
      batch.matrixAutoUpdate = false;
      batch.name = this.name;
      batch.castShadow = this.shadow;
      batch.receiveShadow = true;
      if (box && !this.shadow && matrices.length > 8) batch.enableTiles();
      matrices.forEach((matrix, i) => {
        if (terrain) drapeInstance(matrix, terrain, followSlope);
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, colors[i]!);
        if (box) batch.include(i, transformed.copy(box).applyMatrix4(matrix).expandByScalar(0.001), matrix);
      });
      if (['stone', 'grass', 'ford/fern', 'ford/shelf', 'ford/steps', 'ford/seam'].includes(this.name)) {
        const [x, z] = cell.split('/').map(Number);
        groundBatches.push({ batch, x: (x! + 0.5) * fieldCellSize, z: (z! + 0.5) * fieldCellSize });
      }
      scene.add(batch);
    }
  }
}
interface GroundBatch {
  batch: T.InstancedMesh;
  x: number;
  z: number;
}

// Measure a screen pixel in each noise layer's own coordinates. A layer that
// no longer fits under the pixel converges to its mean, not a random sample.
const mineralFilter =
  grain +
  `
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

/** The ground and rocks share one material. The live weather clock is
 * independent of the water current, which can also run inside a shelter.
 * Legacy surfaces have no front and retain their original tidal rings. */
export function groundRain(surface?: RiftSurface) {
  const climate = surface?.weather;
  if (!surface || !climate?.cycle) return;
  const amount = new T.Uniform(0);
  const covers = surface.structures
    .filter((b) => b.kind === 'roof')
    .map((b) => new T.Vector4(b.x, b.y, b.sizeX / 2, b.sizeY / 2));
  for (const d of surface.decks) {
    const alongX = d.axis === 'x';
    const x = alongX ? d.halfLength : d.halfWidth;
    const z = alongX ? d.halfWidth : d.halfLength;
    covers.push(new T.Vector4(d.x, d.y, x, z));
  }
  return {
    amount,
    covers,
    update(seconds: number, preview?: Pick<RiftWeather, 'sky' | 'intensity'>) {
      // The workshop can freeze motion while scrubbing the front or editing its sky.
      amount.value = (preview ?? climate).sky === 'rain'
        ? (preview ?? weatherAt(climate, seconds * 1000)).intensity * 0.01
        : 0;
    },
  };
}

export function groundMaterial(
  tide: T.Uniform<number>, crust: number, shaped: boolean, rain?: ReturnType<typeof groundRain>,
) {
  const material = new T.MeshStandardMaterial({ roughness: 0.56, metalness: 0.18, side: T.DoubleSide });
  if (shaped) material.customProgramCacheKey = () => rain ? 'forest/rain/' + rain.covers.length : 'forest/terrain';
  material.onBeforeCompile = (s) => {
    s.uniforms.fordTide = tide;
    s.uniforms.crystalCover=new T.Uniform(crust);
    if (rain) {
      s.uniforms.fordRain = rain.amount;
      if (rain.covers.length) s.uniforms.fordCovers = { value: rain.covers };
    }
    s.vertexShader =
      (shaped ? 'attribute float reliefHeight;\n' : '') + 'varying vec3 vRock;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock=position;' +
        (shaped ? 'vRock.y=reliefHeight;' : ''));
    s.fragmentShader =
      (rain ? '#define FORD_COVERS ' + rain.covers.length + '\nuniform float fordRain;\n' : '') +
      'varying vec3 vRock; uniform float fordTide,crystalCover;\n' +
      mineralFilter +
      `
${rain?.covers.length ? 'uniform vec4 fordCovers[FORD_COVERS];' : ''}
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
      mat2 warp=mat2(${Math.cos(fibreYaw)},${Math.sin(fibreYaw)},${-Math.sin(fibreYaw)},${Math.cos(fibreYaw)});
      vec2 baseUV=warp*(vRock.xz+vRock.yy*.4);
      vec2 p=baseUV;
      float cloud=mineralNoise(p*.036)+.5*mineralNoise(p*.082);
      p.y+=cloud*6.3+1.12*mineralNoise(p*.26);
      vec2 fineScale=vec2(.083,.62),broadScale=vec2(.021,.26);
      vec2 fine=p*fineScale,broad=p*broadScale;
      float fineSpan=footprint(baseUV*fineScale),broadSpan=footprint(baseUV*broadScale);
      float stripe=mix(.5,noise2(fine),resolved(fineSpan))*.54
                  +mix(.5,noise2(broad),resolved(broadSpan))*.46;
      float flake=mix(.5,noise2(p*1.3),resolved(footprint(baseUV)*1.3));
      float salt=smoothstep(.64,.91,stripe)*.19*flake;
      // A sheared cellular field cuts the strata into tilted slate plates.
      vec2 fault=(p+vec2(cloud,flake)*1.6)*vec2(.057,.173);
      vec2 cell=floor(fault),part=fract(fault);
      vec2 nearest=vec2(0.);
      float first=10.,second=10.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec2 id=vec2(float(i),float(j));
        vec2 delta=id-part+.16+.68*vec2(hash(cell+id),hash(cell+id+4.17));
        float rr=dot(delta,delta);
        if(rr<first){second=first;first=rr;nearest=cell+id;}
        else second=min(rr,second);
      }
      float lip=second-first;
      float scale=resolved(footprint(fault));
      float split=(1.-smoothstep(.0,.081,lip))*scale;
      float glint=(1.-smoothstep(.0,.044,abs(lip-.11)))*scale;
      float shade=mix(.5,hash(nearest),scale);
      vec3 earth=mix(vec3(.033,.022,.027),vec3(.122,.154,.179),cloud*.71);
      earth*=.43+.92*shade;
      earth*=1.-.77*split;
      earth+=vec3(.047,.048,.046)*glint*flake;
      diffuseColor.rgb=earth*(.38+stripe*.79+flake*.46)+vec3(.31,.29,.25)*salt;
      vec2 oreScale=vec2(.015,.094);
      float ore=veinCoverage(noise2(p*oreScale)-.46,.033,footprint(baseUV*oreScale));
      ore*=smoothstep(.55,.84,cloud)*smoothstep(.25,.54,flake);
      diffuseColor.rgb+=vec3(.15,.264,.257)*ore;
      // Broken, shallow runnels. Terrain above the tide line remains dry.
      float basin=mineralNoise(baseUV*vec2(.012,.023))+.23*cloud;
      float water=(1.-smoothstep(.09,.57,vRock.y))*smoothstep(.797,.866,basin+.061*flake);
      float strand=veinCoverage(basin-.801,.013,footprint(baseUV*.021));
      float ripple=0.;
      #ifdef FORD_COVERS
      if(fordRain>0.){
      #endif
        vec2 pool=baseUV/32.;
        vec2 drop=floor(pool);
        vec2 centre=.25+.5*vec2(hash(drop),hash(drop+9.));
        float age=fract(fordTide*.46+hash(drop+3.));
        float front=length(fract(pool)-centre)-.245*sqrt(age);
        ripple=(veinCoverage(front,.007,footprint(pool))+.32*veinCoverage(front+.053,.005,footprint(pool)))*
          (1.-age)*smoothstep(.0,.08,age);
      #ifdef FORD_COVERS
        ripple*=fordRain;
        #if FORD_COVERS > 0
        if(water*ripple>0.){
          // Invert the grain rotation. Do not spawn a ring under a canopy
          // or let the visible crest of an outside strike cross its lip.
          vec2 impact=((drop+centre)*32.)*warp-vRock.yy*.4;
          float gap=4.;
          for(int i=0;i<FORD_COVERS;i++){
            vec4 roof=fordCovers[i];
            vec2 edge=abs(vRock.xz-roof.xy)-roof.zw;
            vec2 hit=abs(impact-roof.xy)-roof.zw;
            gap=min(gap,min(max(edge.x,edge.y),max(hit.x,hit.y)));
          }
          ripple*=smoothstep(0.,4.,gap);
        }
        #endif
      }
      #endif
      float wake=mineralNoise(p*vec2(.077,.53)+vec2(.009,-.17)*fordTide);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.32+vec3(.008,.024,.026),water*.96);
      diffuseColor.rgb+=vec3(.088,.074,.048)*strand*smoothstep(.22,.87,stripe);
      float moss=smoothstep(.73,1.,cloud)*smoothstep(.37,.69,flake)*(1.-water);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.089,.048),moss*.47);
      // Ripples run across, rather than along, the local warp of the fibre bed.
      // Exposed pale fibres stop at fractures, leaving the low water black.
      vec2 fibreUV=baseUV*vec2(.032,1.18)+vec2(0.,cloud*3.+2.28*stripe);
      float fibre=mix(.5,noise2(fibreUV),resolved(footprint(baseUV*vec2(.032,1.18))*1.4));
      float wisp=smoothstep(.68,.9,fibre)*smoothstep(.49,.71,cloud)*(1.-water)*(1.-split);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.196,.159)*(.43+flake),wisp*.62);
      // Fibres refract under single planes as the bed vitrifies.
      float veinZone=smoothstep(.71-.43*crystalCover,.83-.43*crystalCover,
        .62*mineralNoise(p*.022)+.38*shade);
      float pane=veinZone*(1.-smoothstep(.2,4.,vRock.y));
      vec3 glassTint=mix(vec3(.022,.148,.154),vec3(.082,.049,.174),crystalCover*crystalCover);
      float rootWave=abs(sin(baseUV.x*.11+3.64*cloud+1.87*stripe));
      float rootLine=veinCoverage(rootWave-.26,.082,footprint(baseUV)*.184);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.81,1.,.83),glassTint*(.4+shade+.53*fibre),pane*.87);
      diffuseColor.rgb+=pane*glassTint*(glint+rootLine*.79);
      // A receding waterline exposes pleated layers of slate. The bands
      // run continuously across neighbouring faces and fade below the silt.
      float cliff=smoothstep(2.4,12.,vRock.y);
      float sheet=vRock.y*.104+baseUV.y*.041+baseUV.x*.017;
      vec2 bed=vec2(.027*baseUV.x+.016*baseUV.y,.026*vRock.y);
      float upheaval=mineralNoise(bed);
      float planes=sheet+1.42*upheaval+.41*cloud+.32*stripe;
      float pitch=max(.0001,fwidth(sheet));
      float mica=veinCoverage(fract(planes)-.44,.04,pitch);
      float trace=veinCoverage(fract(planes*2.13-.14)-.42,.115,pitch*2.13);
      float slit=veinCoverage(fract(planes*.53-.04)-.21,.08,pitch*.53);
      float wash=smoothstep(.25,.74,.68*upheaval+.19*cloud+.13*flake);
      vec3 schist=mix(vec3(.037,.024,.019),vec3(.015,.054,.071),wash);
      vec3 slate=schist*(.24+cloud)*(.21+stripe+.42*flake);
      vec3 seam=(vec3(.071,.119,.13)*trace+vec3(.2,.21,.18)*mica)*wash;
      diffuseColor.rgb=mix(diffuseColor.rgb,
        (slate+diffuseColor.rgb*.56+seam*(.04+.93*flake))*(1.-.64*slit),cliff);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      float detail=resolved(fineSpan*1.6);
      vec2 slope=rockSlope(broad)*vec2(.014,.049)*resolved(broadSpan)
                 +rockSlope(fine)*vec2(.018,.055)*detail;
      slope+=(vec2(shade,hash(nearest+27.))-.5)*scale*(.28+.29*glint);
      slope+=.17*rockSlope(p*1.16)*resolved(footprint(baseUV)*1.32);
      slope=slope*warp;
      slope=mix(slope,vec2(wake-.5,ripple-.31)*.12,water);
      vec3 tilt=mat3(viewMatrix)*vec3(slope.x,cliff*(.18*trace+.16*mica-.21*slit),slope.y);
      normal=normalize(normal-tilt+normal*dot(tilt,normal));
      // Unresolved facets broaden the specular lobe rather than producing white pinpricks.
      float rough=clamp(.79-.42*stripe+.39*(flake-.5)+.14*split,.37,.97);
      roughnessFactor=mix(sqrt(rough*rough+.052*(1.-detail)),.15+.19*wake,water);
      roughnessFactor=mix(roughnessFactor,.19+.09*shade,pane);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float window=smoothstep(.19,.68,refl.y+.26*wake)*(.12+.8*mineralNoise(refl.xz*6.+p*.015));
      float reflection=smoothstep(.39,.71,noise2(refl.xz*vec2(11.,3.4)+wake*.35));
      totalEmissiveRadiance+=vec3(.007,.025,.026)*ore+water*vec3(.098,.179,.213)*
        (.04+window*(.11+reflection)+.71*ripple+.16*wake);
      vec3 cold=mix(vec3(.049,.37,.29),vec3(.31,.147,.64),crystalCover*crystalCover);
      // A moving highlight follows broken veins in the partly vitrified bed.
      // It disappears as the purple canopy seals the bed.
      float current=smoothstep(.44,.83,wake)*rootLine;
      float partial=4.*crystalCover*(1.-crystalCover);
      totalEmissiveRadiance+=pane*cold*(.21*ore+glint*.38+.24*split+.62*rootLine+.26*window);
      totalEmissiveRadiance+=pane*partial*vec3(.044,.39,.27)*(.29*rootLine+.81*current);
      totalEmissiveRadiance+=vec3(.013,.027,.032)*cliff*(.13+wash*(.71*mica+.54*trace))*(.16+flake);
    `,
        );
  };
  return material;
}

function splitSlate() {
  const slate = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.13,
    side: T.DoubleSide,
  });
  slate.customProgramCacheKey = () => 'tide-shale';
  slate.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 fault;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      fault=position;
      #ifdef USE_INSTANCING
        fault.xz+=instanceMatrix[3].xz*.023;
      #endif
    `,
      );
    s.fragmentShader =
      'varying vec3 fault;\n' +
      mineralFilter +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 sheet=vec2(fault.x+.36*fault.z,fault.z+fault.y*.83-.51*fault.x);
      float cut=mineralNoise(sheet*vec2(1.28,3.7));
      float frost=mineralNoise(sheet*vec2(4.3,12.7)+cut*.39);
      float chalk=veinCoverage(cut-.53,.034,footprint(sheet*2.2));
      float chip=mineralNoise(sheet*29.);
      float tide=smoothstep(.29,.93,fault.y-.09*cut);
      diffuseColor.rgb*=mix(vec3(.38,.48,.53),vec3(.94,.88,.81),tide)*(.14+.45*cut+.39*frost+.57*chip);
      diffuseColor.rgb+=vec3(.083,.114,.107)*chalk*(.19+.81*frost);
      diffuseColor.rgb+=vec3(.21,.19,.15)*smoothstep(.65,.8,.42*chip+.58*frost)*tide;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      float roughnessFactor=.26+.47*tide-.16*cut+.14*chip;
    `,
        );
  };
  return slate;
}

export function forestRock(mesh: MasterWorld['meshes'][number]) {
  // Use exactly the triangles supplied to nativeBodyCollision for the bases.
  const positions = mesh.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    const z = positions[i + 1]!;
    positions[i + 1] = Math.max(0, positions[i + 2]!) * rockVerticalScale;
    positions[i + 2] = z;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setIndex(new T.BufferAttribute(mesh.indices, 1));
  // Split each supporting triangle inward. Shared borders stay untouched,
  // including the entire collision silhouette and every ground contact.
  const g = geometry.toNonIndexed(),
    p = g.attributes.position!;
  const cuts: number[] = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let k = 0; k < p.count; k += 3) {
    a.fromBufferAttribute(p, k);
    b.fromBufferAttribute(p, k + 1);
    c.fromBufferAttribute(p, k + 2);
    const inset = a.clone().lerp(b, 0.57).lerp(c, 0.34);
    const size = Math.min(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c));
    const relief = Math.sin(inset.z * 0.91 + inset.x * 0.61 + inset.y * 1.57);
    inset.y -= Math.min(2.8, 0.25 * inset.y, 0.29 * size) * (0.59 + 0.41 * relief);
    cuts.push(
      ...a.toArray(),
      ...b.toArray(),
      ...inset.toArray(),
      ...b.toArray(),
      ...c.toArray(),
      ...inset.toArray(),
      ...c.toArray(),
      ...a.toArray(),
      ...inset.toArray(),
    );
  }
  const relief = new T.BufferGeometry();
  relief.setAttribute('position', new T.Float32BufferAttribute(cuts, 3));
  // Low deposits are walkable in the simulation. Bake the actual shallow
  // relief here so the viewer and the strata shader see the same heights.
  if (!mesh.spec.blocking) {
    relief.scale(1, Math.min(0.44, 1.19 / Math.max(1, mesh.bounds.maxZ * rockVerticalScale)), 1);
    relief.translate(0, -0.13, 0);
  }
  relief.computeVertexNormals();
  return relief;
}

// Samples of a cleaved crest and the live level share the exact same binding.
// Each crystal starts just below one of the native rock vertices.
export function mineralVein(
  mesh: MasterWorld['meshes'][number],
  geometry: T.BufferGeometry,
  density: number,
  emit: Field['add'],
  terrain?: RiftSurface,
) {
  const random = randomStream(mesh.spec.seed ^ Math.imul(mesh.spec.id, 0x8f4a3));
  const positions = geometry.attributes.position!.array;
  let top = 0;
  for (let k = 0; k < positions.length; k += 3) if (positions[k + 1]! > positions[top + 1]!) top = k;
  const x = positions[top]!,
    z = positions[top + 2]!;
  const summit = positions[top + 1]!;
  const yaw = mesh.spec.rotation;
  // Crests follow the native topology. Roots land on actual rock vertices;
  // do not plant rings of spikes around an arbitrary centroid.
  const main = Math.min(46, Math.max(16, summit * 0.81)) * density;
  const facets = 4 + Math.floor(3 * density);
  for (let i = 0; i < facets; i++) {
    const along = mesh.spec.length * (i / facets - 0.44) * 0.74;
    const aimX = x + Math.cos(yaw) * along,
      aimZ = z + Math.sin(yaw) * along;
    let chosen = top,
      score = Infinity;
    for (let j = 0; j < positions.length; j += 9) {
      const h = positions[j + 1]!;
      if (h < Math.min(12, summit * 0.55)) continue;
      const v = (positions[j]! - aimX) ** 2 + (positions[j + 2]! - aimZ) ** 2 - 0.115 * h * h;
      if (v < score) {
        score = v;
        chosen = j;
      }
    }
    const len = main * (i === 3 ? 1 : 0.28 + 0.38 * random()),
      r = len * (0.114 + 0.078 * random());
    // Set the socket a quarter of a shaft into the crest along the cutting
    // axis. The centreline now crosses the chosen vertex even on a steep wall.
    const lean = -0.54 - 0.42 * random(),
      spin = fibreYaw + 0.29 * (random() - 0.5),
      inset = len * 0.25;
    const ax = positions[chosen]!, az = positions[chosen + 2]!;
    const bx = ax + Math.cos(spin) * Math.sin(lean) * inset;
    const bz = az - Math.sin(spin) * Math.sin(lean) * inset;
    // Field.build lifts the instance at its origin. Compensate for the offset
    // so a leaning crystal still passes through its actual rock socket.
    const correction = terrainLift(terrain, ax, az) - terrainLift(terrain, bx, bz);
    emit(
      bx,
      positions[chosen + 1]! - Math.cos(lean) * inset + correction,
      bz,
      r,
      len,
      lean,
      spin,
      0xf8f5ea,
      r * 0.78,
    );
  }

  return { x, z, summit };
}

export function growForest(scene: T.Scene, world: MasterWorld) {
  const spawn = world.layout.spawnPoint;
  const map = world.layout.tileMap,
    tile = map.tileSize;
  const tide = new T.Uniform(0);
  const crust=world.definition?.grade==='severe'?1:world.definition?.grade==='medium'?.5:0;
  const terrain = world.surface;
  const rain = groundRain(terrain);
  const ground = groundMaterial(tide, crust, !!terrain, rain);
  const drift = saltDrift(
    randomStream(world.layout.seed),
    384 - 84 * crust,
    128 - 39 * crust,
    270 + 440 * crust,
    crust,
  );
  const dome = cloudBreak(crust);
  scene.add(dome, drift.cloud);
  const quartz = inlayGeometry(3),
    surface = inlayMaterial();
  const models = fordModels(tide);
  const clearance = habitatClearance(terrain);
  const radii = new Map<FordModel, number>();
  if (clearance) {
    for (const model of [models.fern, models.shelf, models.seam, models.steps]) {
      const radius = Math.max(...model.parts.map((part) => dressingRadius(part.geometry)));
      radii.set(model, radius + (model === models.fern ? 1.21 : 0));
    }
  }
  const accents = new Map<FordModel, Field[]>();
  const sights = new Map<
    string,
    { x: number; y: number; z: number; angle: number; size: number; vertical: number }
  >();
  function place(
    model: FordModel,
    x: number,
    y: number,
    z: number,
    angle: number,
    size = 1,
    tint = 0xffffff,
    vertical = size,
  ) {
    if (!size) return;
    const radius = radii.get(model);
    if (radius && clearance && clearance(x, z) < size * radius) return;
    if (!accents.has(model))
      accents.set(
        model,
        model.parts.map(
          (part) =>
            new Field(
              'ford/' + model.id,
              part.geometry,
              part.material,
              !model.distant && part.finish !== 'fern' && part.finish !== 'shingle',
            ),
        ),
      );
    const old = sights.get(model.id);
    if (
      !old ||
      (spawn && Math.hypot(x - spawn.x, z - spawn.y) < Math.hypot(old.x - spawn.x, old.z - spawn.y))
    )
      sights.set(model.id, { x, y: y + terrainLift(terrain, x, z), z, angle, size, vertical });
    for (const field of accents.get(model)!) field.add(x, y, z, size, vertical, 0, angle, tint);
  }
  const detail = randomStream(world.layout.seed ^ 0x538fb2);
  const density =
    world.definition?.grade === 'severe' ? 1.47 : world.definition?.grade === 'medium' ? 1.21 : 1;
  const crystal = new Field('crystal', quartz, surface, true);
  const blades = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  blades.onBeforeCompile = (s) => {
    s.uniforms.tide = tide;
    s.uniforms.freedom=new T.Uniform(1-.975*crust);
    s.vertexShader =
      'uniform float tide,freedom;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      float current=sin(dot(root,vec2(.06,-.032))-tide*1.61);
      transformed.x+=freedom*position.y*position.y*(.48*current+.14*sin(current*3.+tide*2.+root.y));
    `,
      );
  };
  const grass = new Field('grass', rush(false), blades);
  const heads = new Field('grass', rush(true), blades);
  const stone = new Field('stone', shard(true), splitSlate());
  const pearl = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const bark = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.47,
    metalness: 0.19,
  });
  bark.onBeforeCompile = (s) => {
    s.uniforms.crystalCover=new T.Uniform(crust);
    s.vertexShader =
      'varying vec2 growth;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngrowth=uv;');
    s.fragmentShader =
      'varying vec2 growth; uniform float crystalCover;\n' +
      mineralFilter +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 surfaceUV=growth*vec2(17.,9.);
      float whorl=mineralNoise(surfaceUV*.53);
      surfaceUV+=vec2(.57,.89)*whorl;
      float layer=mineralNoise(surfaceUV);
      vec2 threadUV=surfaceUV*vec2(6.7,3.4);
      float flakes=mix(.5,noise2(threadUV+layer),resolved(footprint(threadUV)));
      float grainV=mineralNoise(surfaceUV*11.);
      vec2 cut=surfaceUV*vec2(1.77,14.);
      float crust=mix(.5,noise2(cut+vec2(whorl,layer*4.)),resolved(footprint(cut)));
      float salt=smoothstep(.49,.86,layer*.48+crust*.52)*(.3+.7*grainV);
      float band=veinCoverage(layer-.64,.061,footprint(surfaceUV))*(.1+flakes);
      float edge=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
      diffuseColor.rgb*=.11+.62*layer+.83*flakes*grainV+.41*crust;
      diffuseColor.rgb+=mix(vec3(.077,.178,.19),vec3(.29,.266,.21),whorl)*salt;
      diffuseColor.rgb+=vec3(.34,.27,.197)*band+vec3(.052,.125,.122)*smoothstep(.72,1.,layer)*flakes;
      diffuseColor.rgb+=vec3(.053,.095,.099)*pow(edge,3.)*flakes;
      float coat=smoothstep(.74-.57*crystalCover,.96-.58*crystalCover,whorl+.13*layer);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.,.93,.71),
        mix(vec3(.061,.23,.19),vec3(.19,.13,.31),crystalCover*crystalCover)*(.48+layer),coat*.86);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.32+.21*crust+.22*grainV-.14*flakes-.26*coat,.14,.81);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      totalEmissiveRadiance+=diffuseColor.rgb*(.12+.16*layer)+vec3(.022,.055,.063)*edge*band;
      totalEmissiveRadiance+=mix(vec3(.079,.38,.26),vec3(.26,.13,.41),crystalCover*crystalCover)*coat*band;
    `,
        );
  };
  const beard = bark.clone();
  beard.onBeforeCompile = (s, r) => {
    bark.onBeforeCompile(s, r);
    wind(s);
  };
  function wind(s: T.WebGLProgramParametersWithUniforms) {
    s.uniforms.tide = tide;
    s.uniforms.freedom=new T.Uniform(1-.975*crust);
    s.vertexShader =
      'attribute float drift; uniform float tide,freedom;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=dot(position.xz,vec2(6.,3.2))-tide*1.26;
      transformed.xz+=vec2(.087*sin(phase),.033*cos(phase*1.3))*drift*freedom;
    `,
      );
  }
  pearl.onBeforeCompile = wind;
  const trees = [0, 1, 2].map((i) => arch(i, randomStream(1543 + i)));
  const specimens = trees.map((body) => {
    return [
      new Field('crystal', body.crystal, bark, true),
      new Field('cords', body.cords, beard),
      new Field('silk', body.silk, pearl),
      new Field('graft', body.graft, surface, true),
    ];
  });
  const canopy = trees.map((tree, i) => ({ tree, materials: [bark, beard, pearl, surface], variant: i }));
  const space = world.crystalSpace!;
  const margin = (x: number, z: number) => forestMargin(space, x, z);
  const firstHollow = scene.children.length;
  const pulse = absences(scene, space.hollows, randomStream(world.layout.seed ^ 0x93b2),crust,terrain);
  const hollowParts = scene.children.slice(firstHollow);
  const branches = spawn ? crystalCanopy(scene, spawn, space.hollows, world.layout.seed, crust, terrain) : undefined;
  const sprout = randomStream(world.layout.seed ^ 0x481ab);
  function spire(x: number, z: number, size: number, angle: number, foot: number, variant: number) {
    const tint = [0xfff2db, 0xe2edff, 0xc0d6d2][Math.floor(3 * sprout())]!;
    const width = size * (0.79 + 0.36 * sprout());
    for (const part of specimens[variant]!) part.add(x, foot, z, width, size, 0, angle, tint, size);
  }
  // Keep the distant swells separate from the playable height field.
  const land: number[] = [],
    faces: number[] = [];
  function rise(x: number, z: number) {
    const d = Math.max(0, -margin(x, z) - 24);
    const sweep = x * 0.014 - z * 0.009 + Math.sin(z * 0.021);
    const headland = Math.sin(sweep) + 0.58 * Math.cos(x * 0.021 + z * 0.017);
    const shelf = Math.cos(z * 0.037 + 1.41 * Math.sin(x * 0.025) - x * 0.026);
    const step = Math.min(d, 225) * (0.184 + 0.067 * headland) + Math.min(d, 62) * 0.077 * shelf;
    const reef = 8.6 * Math.floor(step / 8.6);
    return 0.48 * step + 0.52 * (reef + 8.6 * T.MathUtils.smoothstep(step - reef, 5.6, 8.6));
  }
  const span = tile * 2,
    pad = 480;
  const width = Math.ceil((map.cols * tile + 2 * pad) / span) + 1;
  if (!terrain) for (let z = -pad; z <= map.rows * tile + pad; z += span) {
    for (let i = 0; i < width; i++) {
      const x = i * span - pad,
        k = land.length / 3;
      land.push(x, rise(x, z), z);
      if (i && k >= width) faces.push(k - width - 1, k - 1, k, k - width - 1, k, k - width);
    }
  }
  const verge = randomStream(world.layout.seed ^ 0x3df27);
  // Legacy rooms have a single straight aisle. Keep the plants in the
  // shelter of the posts, tapering back to full growth outside each door.
  const aisles = (terrain?.structures ?? [])
    .filter((b) => b.kind === 'roof' && !b.habitat)
    .map((b) => ({
      x: b.x,
      z: b.y,
      halfX: b.sizeX >= b.sizeY ? b.sizeX / 2 + 8 : 16,
      halfZ: b.sizeX >= b.sizeY ? 16 : b.sizeY / 2 + 8,
    }));
  const scatterScale = (x: number, z: number) => {
    for (const aisle of aisles) {
      const dx = Math.abs(x - aisle.x) - aisle.halfX;
      if (dx >= 12) continue;
      const dz = Math.abs(z - aisle.z) - aisle.halfZ;
      if (dz < 12) return 0.18 + 0.82 * T.MathUtils.smoothstep(Math.max(dx, dz), 0, 12);
    }
    return 1;
  };
  // Islands of sedge, seed heads and calved shale. Keep exposed stretches
  // between islands so the strata and the route underfoot stay legible.
  for (let j = -8; j < map.rows + 8; j++)
    for (let i = -8; i < map.cols + 8; i++) {
      const x = (i + verge()) * tile,
        z = (j + verge()) * tile,
        edge = margin(x, z);
      if (edge < -88 || (edge >= 0 && map.tiles[j]?.[i] === TileType.VOID)) continue;
      const y = rise(x, z);
      const shoal =
        Math.sin(0.055 * x + 1.9 * Math.sin(0.087 * z)) +
        0.63 * Math.cos(z * 0.051 - x * 0.032) +
        0.46 * Math.sin(x * 0.27 + z * 0.16);
      const tuft = shoal + T.MathUtils.smoothstep(74 - edge, 0, 120);
      // Scale whole clumps at their roots. Do not skip a random draw and
      // shift the rest of the seed's vegetation or the shoreline accents.
      // Leave room for the displaced chips (up to 4 by 3 units) as
      // well as the tips of the sedge. Keep all the seed draws below.
      const room = clearance ? T.MathUtils.smoothstep(clearance(x, z), 5, 24) : 1;
      const growth = Math.min(room, scatterScale(x, z));
      if (tuft > 1.34 && detail() < 0.19)
        place(models.fern, x, y - 0.27, z, detail() * 6.28, (0.48 + detail() * 0.89) * growth);
      if (shoal < -0.88 && detail() < 0.049 * density)
        place(models.shelf, x, y - 0.43, z, fibreYaw + (detail() - 0.5) * 0.35, (0.71 + 0.54 * detail()) * growth);
      if (tuft > 1.28 || verge() < 0.019) {
        const h = (3.5 + verge() * 8) * (edge < 0 ? 1.44 : 1) * growth;
        const spin = verge() * 6.28;
        for (let k = 0; k < 7; k++) {
          const height = h * (0.48 + verge() * 0.6),
            a = spin + 2.4 * k;
          const seed = k === 0 && verge() < 0.67;
          (seed ? heads : grass).add(
            x + verge() * 1.5,
            y - 0.45,
            z + verge() * 1.5,
            (seed ? 0.16 : 0.105) * height,
            seed ? h * 1.37 : height,
            -0.18 - verge() * 0.66,
            a,
            seed ? 0xffdead : k % 3 ? 0xb28253 : 0x898f75,
            height * 0.16,
          );
        }
      }
      if (shoal < -0.88 || verge() < 0.14) {
        const size = (1 + verge() ** 2 * 3.4) * Math.min(room, Math.max(0.45, growth));
        const vein = verge() < 0.055 * density;
        for (let k = 0; k < 3; k++) {
          const h = size * (1 - 0.22 * k);
          const a = x + verge() * 4,
            b = z + verge() * 3;
          stone.add(
            a,
            y - 0.47,
            b,
            h,
            0.45 + h * 0.31,
            0.24 * verge(),
            0.54 + verge() * 0.88,
            k % 2 ? 0x999d9f : 0x667387,
          );
          if (vein)
            crystal.add(
              a,
              y - 0.28,
              b,
              h * 0.32,
              h * 1.65,
              -0.28 - verge() * 0.69,
              fibreYaw + (verge() - 0.5) * 0.42,
              k % 3 ? 0xe1f5f7 : 0xafcac1,
            );
        }
      }
    }

  // Short discontinuous paved reaches follow a contour. Never bridge a missing
  // section or imply a route through a hollow. Only the paving lip clears y=0.
  const open = (x: number, z: number) =>
    map.tiles[Math.floor(z / tile)]?.[Math.floor(x / tile)] === TileType.FLOOR;
  // The aligned strips harden in short reaches. Check the entire footprint so
  // none can grow across a void, through an interaction, or out over the shore.
  const seamSeed = randomStream(world.layout.seed ^ 0x48b375);
  const seats = (world.searchSites ?? []).map((site) => site.position);
  const strips: Array<{ x: number; z: number }> = [];
  const seam = (x: number, z: number) => {
    if (
      margin(x, z) < 28 ||
      seats.some((p) => Math.hypot(p.x - x, p.y - z) < 34) ||
      strips.some((p) => Math.hypot(p.x - x, p.z - z) < 38)
    )
      return;
    const yaw = fibreYaw + 0.23 * (seamSeed() - 0.5);
    const dx = Math.cos(yaw),
      dz = -Math.sin(yaw);
    for (let j = -24; j <= 24; j += 4)
      for (const side of [-5, 0, 5]) if (!open(x + j * dx - side * dz, z + j * dz + side * dx)) return;
    strips.push({ x, z });
    place(models.seam, x, -0.38, z, yaw, 0.58 + 0.45 * seamSeed(), 0xc5cfca);
  };
  if (spawn) for (const sign of [-1, 1]) seam(spawn.x + 82, spawn.y + sign * 48);
  for (let i = 0; i < (map.cols * map.rows) / 135; i++)
    seam(seamSeed() * map.cols * tile, seamSeed() * map.rows * tile);
  const trail = (x: number, z: number, dir: number, steps: number) => {
    for (let i = 0; i < steps; i++) {
      if (margin(x, z) < 8 || !open(x, z)) break;
      if ([-8, 0, 8].every((dx) => [-8, 0, 8].every((dz) => open(x + dx, z + dz))) && detail() > 0.18)
        place(
          models.steps,
          x,
          -0.23,
          z,
          dir + 0.13 * detail(),
          0.89 + 0.18 * detail(),
          detail() > 0.5 ? 0xe9e4d9 : 0xb8c6c9,
        );
      dir += 0.23 * Math.sin(0.64 * i) + 0.07 * (detail() - 0.5);
      x += Math.sin(dir) * 11.8;
      z += Math.cos(dir) * 11.8;
    }
  };
  if (spawn) trail(spawn.x - 6, spawn.y, 1.36, 10);
  for (let n = 0; n < (map.cols * map.rows) / 1034; n++)
    trail(detail() * map.cols * tile, detail() * map.rows * tile, detail() * 6.28, 6 + detail() * 12);
  const floor = terrain ? terrainBed(terrain, pad, rise) : new T.BufferGeometry();
  if (!terrain) {
    floor.setAttribute('position', new T.Float32BufferAttribute(land, 3));
    floor.setIndex(faces);
    floor.computeVertexNormals();
  }
  const weathering = bindSiteWear(terrain, floor, ground, true);
  const bed = new T.Mesh(floor, ground);
  bed.name = 'continuous-forest';
  bed.receiveShadow = true;
  scene.add(bed);
  for (const mesh of world.meshes) {
    const geometry = forestRock(mesh);
    const rock = new T.Mesh(geometry, ground);
    rock.receiveShadow = true;
    rock.castShadow = !!mesh.spec.blocking;
    rock.name = mesh.spec.shapeProfile ?? mesh.spec.family;
    scene.add(rock);
    const vein = mesh.spec.blocking ? mineralVein(mesh, geometry, density, crystal.add.bind(crystal), terrain) : null;
    drapeGeometry(geometry, terrain, 0, 0, true);
    if (!vein) continue;
    const { x, z, summit } = vein;
    crownRock(scene, 'grove', terrain, mesh.spec, x, z, summit);
    if (summit > 75) {
      const size = 137 + sprout() * 69;
      spire(x, z, size, sprout() * 6.28, Math.max(33 + 0.16 * size, summit - 12), 1);
    }
  }
  // Root tips meet the upper lip of the hollow, above its black aperture.
  // A fixed eye-level offset would let long roots poke out through the core
  // of taller hollows. The arch extends 16% of its scale below its origin.
  for (const [i, h] of space.hollows.entries()) {
    const sign = i % 2 ? 1 : -1;
    const size = h.height * (1.29 + sprout() * 0.3);
    const foot = Math.max(33, 0.69 * hollowPeak(h)) + 0.16 * size;
    spire(h.x, h.z + sign * 0.08 * h.height, size, sign * 1.69 + 0.32 * sprout(), foot, i % 3);
  }
  // Ruined measuring posts straddle the inaccessible shore. The readable side
  // faces back towards the trail. Use a dedicated stream so extra details cannot
  // perturb spawn, enemies or the outline.
  const banks = randomStream(world.layout.seed ^ 0x287e3);
  const outside = (x: number, z: number) =>
    Math.atan2(margin(x + 7, z) - margin(x - 7, z), margin(x, z + 7) - margin(x, z - 7));
  // The bank is a bilinear field between tile centres. Bound the complete
  // rotated prop, including the projecting crystal, then check all corners
  // of the field cells inside that rectangle. The base alone is insufficient
  // at an inlet, where the margin can change direction under one post.
  const banksBounds = new Map<FordModel, T.Box3>();
  const offshore = (model: FordModel, x: number, z: number, dir: number, size: number) => {
    let bounds = banksBounds.get(model);
    if (!bounds) {
      bounds = new T.Box3();
      for (const { geometry } of model.parts) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox!);
      }
      banksBounds.set(model, bounds);
    }
    const box = bounds
      .clone()
      .applyMatrix4(new T.Matrix4().makeRotationY(dir).scale(new T.Vector3(size, 1, size)));
    const cuts = (lo: number, hi: number) => {
      const out = [lo, hi];
      for (let v = (Math.ceil(lo / tile - 0.5) + 0.5) * tile; v < hi; v += tile) out.push(v);
      return out;
    };
    const xs = cuts(x + box.min.x, x + box.max.x),
      zs = cuts(z + box.min.z, z + box.max.z);
    return xs.every((a) => zs.every((b) => margin(a, b) < -1));
  };
  const stations: Array<{ x: number; z: number }> = [];
  for (let j = 0; j < map.rows; j += 2)
    for (let i = 0; i < map.cols; i += 2) {
      const x = (i + 0.5) * tile,
        z = (j + 0.5) * tile,
        d = margin(x, z);
      if (
        d > -9 ||
        d < -23 ||
        banks() < 0.42 ||
        stations.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < 118 ** 2)
      )
        continue;
      stations.push({ x, z });
      const model = stations.length % 3 === 1 ? models.stump : models.ruler;
      const dir = outside(x, z),
        size = 0.81 + banks() * 0.24;
      for (let setback = 0; setback <= 20; setback += 2) {
        const a = x - setback * Math.sin(dir),
          b = z - setback * Math.cos(dir);
        if (!offshore(model, a, b, dir, size)) continue;
        place(model, a, rise(a, b) - 0.36, b, dir, size);
        break;
      }
    }
  // Arches run across contour tangents. Keep all masonry outside the walkable
  // fringe, even where it folds sharply inwards.
  const towers: Array<{ x: number; z: number }> = [];
  const masonry: Array<{ x: number; z: number }> = [];
  const pumps: Array<{ x: number; z: number }> = [];
  for (let j = -140; j < map.rows * tile + 210; j += 58)
    for (let i = -140; i < map.cols * tile + 210; i += 58) {
      const x = i + 19 * banks(),
        z = j + 19 * banks(),
        depth = -margin(x, z);
      if (depth < 151 || depth > 225 || towers.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < 374 ** 2))
        continue;
      const dir = outside(x, z),
        u = Math.cos(dir),
        v = -Math.sin(dir);
      const h = 1.02 + 0.37 * banks();
      const run = towers.length;
      towers.push({ x, z });
      for (let slot = -1; slot <= 1; slot++) {
        const a = x + slot * u * 148,
          b = z + slot * v * 148;
        if (margin(a, b) > -132 || masonry.some((p) => Math.hypot(a - p.x, b - p.z) < 132)) continue;
        const model = (run + slot) % 3 === 0 ? models.breach : models.span;
        if (!offshore(model, a, b, dir, 1)) continue;
        masonry.push({ x: a, z: b });
        place(model, a, 0, b, dir, 1, 0xffffff, h);
      }
      if (run % 2 === 0) {
        const a = x + Math.sin(dir) * 77 - u * 69,
          b = z + Math.cos(dir) * 77 - v * 69;
        if (margin(a, b) < -72) {
          const size = 0.95 + 0.33 * banks();
          if (!offshore(models.pump, a, b, dir, size)) continue;
          pumps.push({ x: a, z: b });
          place(models.pump, a, rise(a, b) - 16, b, dir, size);
        }
      }
    }
  // Stagger the outer wall. At eye level the widest part of a buttress
  // stays beyond the playable margin, even for a sideways hook.
  for (let z = -190; z < map.rows * tile + 220; z += 98)
    for (let x = -190; x < map.cols * tile + 220; x += 98) {
      const a = x + sprout() * 94,
        b = z + sprout() * 94;
      const depth = -margin(a, b);
      if (depth < 26) continue;
      const size = Math.min(277, depth * 1.43);
      if (
        size > 111 &&
        sprout() < 0.43 &&
        !masonry.some((p) => Math.hypot(a - p.x, b - p.z) < 0.26 * size + 47) &&
        !pumps.some((p) => Math.hypot(a - p.x, b - p.z) < 0.26 * size + 51)
      ) {
        const dx = margin(a + 8, b) - margin(a - 8, b),
          dz = margin(a, b + 8) - margin(a, b - 8);
        spire(a, b, size, -Math.atan2(dz, dx) + sprout() * 1.9 - 0.95, rise(a, b), Math.floor(sprout() * 3));
      }
      const scale = Math.min(depth * 0.45, 88) * (0.55 + sprout());
      for (let k = 0; k < 4; k++) {
        const height = scale * (0.64 + sprout());
        crystal.add(
          a + (sprout() - 0.5) * 10,
          -5,
          b + (sprout() - 0.5) * 10,
          3 + height * 0.061,
          height,
          -0.15 - sprout() * 0.29,
          fibreYaw + (sprout() - 0.5) * 0.36,
          [0x849b91, 0xc1d2c3, 0x879080][k % 3]!,
        );
      }
    }
  const groundBatches: GroundBatch[] = [];
  for (const field of [crystal, grass, heads, stone, ...specimens.flat(), ...[...accents.values()].flat()])
    field.build(scene, groundBatches, terrain);
  return {
    dome,
    bed,
    hollowParts,
    drift,
    models,
    canopy,
    sights,
    update(x: number, z: number, time: number, walkingCamera = false,
      preview?: Pick<RiftWeather, 'sky' | 'intensity'>) {
      // Only ankle-height dressing already behind the far-field filter.
      // Keep tall silhouettes, actors, shadows and gameplay visibility independent.
      if (walkingCamera)
        for (const group of groundBatches) {
          const dx = Math.max(0, Math.abs(group.x - x) - fieldCellSize * 0.5);
          const dz = Math.max(0, Math.abs(group.z - z) - fieldCellSize * 0.5);
          group.batch.visible = dx * dx + dz * dz < 390 * 390;
        }
      // Keep the buried current moving even after airborne shards almost freeze.
      pulse(time * (1 - .84 * crust));
      branches?.(time);
      tide.value = time;
      rain?.update(time, preview);
      weathering?.(time, preview);
      dome.material.uniforms.seconds!.value = time;
      const edge = forestPressure(space, x, z);
      drift.update(x, z, time*(1-.96*crust), edge);
      dome.material.uniforms.fringe!.value = edge;
      return edge;
    },
  };
}
