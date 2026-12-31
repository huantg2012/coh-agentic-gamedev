import { drapeGeometry, terrainLift } from './terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import * as T from 'three';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { inlayGeometry, inlayMaterial } from './inlay';
import { hollowFog } from './field-fog';
import { grain } from './patina';

/** Height of the neck where the solid shell closes beneath its floating cap. */
export function hollowPeak(h: Hollow) {
  return h.height * (0.82 + 0.095 * Math.cos(h.phase * 3));
}

// Build one continuous skin over the exposed edges of the actual missing cells.
// The profile bends above the sight line. No camera-relative billboards.
function shell(h: Hollow) {
  const g = new T.BufferGeometry(),
    points: number[] = [],
    indices: number[] = [];
  const corners = new Map<string, number>();
  const radius = Math.sqrt(
    Math.abs(h.edges.reduce((sum, [x, z, X, Z]) => sum + x * Z - X * z, 0)) / (2 * Math.PI),
  );
  const lift = 32,
    peak = hollowPeak(h),
    rings = 28;
  const levels = [-6, 0, 3, 6, 10, 14, 18, 22, 26, 29, lift];
  const axis = Array.from({ length: rings }, (_, i) => {
    const f = (i + 1) / rings;
    return new T.Vector3(
      h.x + radius * (0.31 * Math.sin(f * 3) * Math.cos(h.phase) + 0.42 * f * f * Math.sin(h.phase)),
      lift + f * (peak - lift),
      h.z + radius * (0.31 * Math.sin(f * 3) * Math.sin(h.phase) - 0.42 * f * f * Math.cos(h.phase)),
    );
  });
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
    for (const y of levels) {
      const waist = Math.sin(Math.PI * T.MathUtils.clamp(y / 29, 0, 1));
      if (y <= 0 || y >= 29) {
        points.push(x, y, z);
        continue;
      }
      const d = r * (1 - waist * (0.18 + 0.065 * Math.sin(a * 4 + h.phase) + 0.042 * Math.cos(a * 9)));
      const sweep = a + 0.097 * waist;
      points.push(h.x + d * Math.cos(sweep), y, h.z + d * Math.sin(sweep));
    }
    for (let j = 1; j <= rings; j++) {
      const f = j / rings,
        c = axis[j - 1]!;
      const warp = T.MathUtils.smoothstep(f, 0, 0.24);
      const spin = a + f * f * (1.13 + 0.65 * Math.sin(h.phase));
      const flank =
        1 +
        0.124 * Math.sin(a * 3 + h.phase + f * 6) +
        0.059 * Math.cos(a * 7 - f * 5) +
        0.038 * Math.sin(a * 13 + f * 11) +
        0.13 * Math.pow(0.5 + 0.5 * Math.cos(a * 6 - f * 4), 5);
      // A swollen lip turns inward, then opens into a second, narrower crest.
      // The dip climbs a spiral instead of following a horizontal ring.
      const dip = (f - 0.68 - 0.056 * Math.sin(a * 2 + h.phase)) / 0.134;
      const bulge =
        Math.pow(1 - f, 0.48) * (1 + 0.22 * Math.sin(f * 5.8) - 0.34 * Math.exp(-dip * dip) + 0.31 * f * f);
      const d = T.MathUtils.lerp(r, radius * flank, warp * 0.94) * bulge;
      const twist =
        Math.min(radius * 0.21, (peak - lift) * 0.25) * Math.sin(spin + h.phase) * Math.sin(Math.PI * f);
      points.push(c.x + d * Math.cos(spin), c.y + twist, c.z + d * Math.sin(spin));
    }
    return start;
  }
  for (const [x, z, X, Z] of h.edges) {
    // Interpolate on the real straight segments. This doubles angular
    // resolution in the twisted upper skin without rounding a single corner
    // out of the actual collision / sight contour.
    const a = meridian(x, z),
      m = meridian((x + X) / 2, (z + Z) / 2),
      b = meridian(X, Z);
    for (let j = 0; j < rings + levels.length - 1; j++) {
      const l = a + j,
        c = m + j,
        r = b + j;
      indices.push(l, l + 1, c, c, l + 1, c + 1, c, c + 1, r, r, c + 1, r + 1);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.name = '吞光壁';
  currents(g, h, radius, peak);
  return { g, radius, tip: axis[rings - 1]!, peak };
}

// Each sine/cosine pair advances a travelling wave across the *same* closed
// mesh. Three uses these offsets for depth, directional shadows and raycasts
// as well as colour. Only eight weights per hollow change during a frame.
function currents(g: T.BufferGeometry, h: Hollow, radius: number, peak: number) {
  const points = g.getAttribute('position');
  const modes = Array.from({ length: 8 }, () => new T.BufferAttribute(new Float32Array(points.count * 3), 3));
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    // Anchor the ground seam and the whole eye band, including head bob.
    if (y <= 0 || (y >= 29 && y <= 32)) continue;
    const high = y > 32;
    const f = high ? T.MathUtils.clamp((y - 32) / (peak - 32), 0, 1) : y / 29;
    const u = (points.getX(i) - h.x) / radius,
      v = (points.getZ(i) - h.z) / radius;
    const a = Math.atan2(v, u),
      x = Math.cos(a),
      z = Math.sin(a);
    const root = Math.sin(f * Math.PI);
    const envelope = high ? T.MathUtils.smoothstep(f, 0, 0.23) : root;
    const local = high ? envelope * Math.sqrt(Math.max(0, 1 - f * f)) : root * 0.48;
    const width = Math.min(68, radius) * local;
    // No moving point can pierce the anchored layers, even on a squat hollow.
    const clearance = high ? y - 32 : Math.min(y, 29 - y);
    const lift = Math.min(Math.min(peak - 32, radius) * local, clearance * 3.2);
    // Smooth, common displacement near the pole keeps the cap sewn shut.
    const drift = high ? radius * envelope * (0.045 + 0.21 * f) : 0;
    const path = 5.1 * f + h.phase;
    modes[0]!.setXYZ(
      i,
      drift * Math.cos(path),
      Math.min(drift * 0.47, clearance * 0.33),
      drift * Math.sin(path),
    );
    modes[1]!.setXYZ(i, drift * Math.sin(path), 0, -drift * Math.cos(path));
    const crest = 2 * a - 8.2 * f + 0.83 * Math.sin(a * 3 + 5 * f) + h.phase;
    const roll = 3 * a + 11 * f + 1.2 * Math.sin(3 * u - 2 * v);
    const ripple = 5.7 * u + 4.9 * v - 17 * f + 1.1 * Math.sin(3 * a + 6 * f);
    // Offset vertical and radial motion by a quarter turn: the leading lip
    // rolls over, then folds inward as the next bulge rises underneath.
    for (let j = 0; j < 2; j++) {
      const q = j * Math.PI * 0.5;
      const swell = 0.226 * width * Math.sin(crest + q);
      modes[2 + j]!.setXYZ(i, x * swell, 0.095 * lift * Math.cos(crest + q), z * swell);
      const pull = 0.122 * width * Math.sin(roll + q),
        shear = 0.11 * width * Math.cos(roll + q);
      modes[4 + j]!.setXYZ(i, x * pull - z * shear, 0.041 * lift * Math.sin(roll + q), z * pull + x * shear);
      const chop = 0.061 * width * Math.cos(ripple + q);
      modes[6 + j]!.setXYZ(i, x * chop, 0.034 * lift * Math.sin(ripple + q), z * chop);
    }
  }
  g.translate(-h.x, 0, -h.z);
  g.computeBoundingSphere();
  g.boundingSphere!.radius += radius * 0.85;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = modes;
}

function ink(t: T.Uniform<number>,cover:number, radius = 0, height = 0, lean = 0, shaped = false) {
  // The centre and inverse radii are constant for the entire life of a
  // hollow. A zero horizontal extent selects the detached crown material.
  const basin = new T.Vector3(
    radius ? 1 / (0.793 * radius) : 0,
    1 / Math.max(24, 0.468 * height),
    Math.max(29, 0.387 * height),
  );
  const slope = new T.Vector3(0.49 * Math.cos(lean), 0.49 * Math.sin(lean), lean);
  return new T.ShaderMaterial({
    name: radius ? '吞光壁 · 向内回流' : '浮冠 · 背光薄壳',
    side: T.DoubleSide,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      t,
      crystalCover:new T.Uniform(cover),
      basin: new T.Uniform(basin),
      slope: new T.Uniform(slope),
    },
    vertexShader: `
      ${shaped ? 'attribute float reliefHeight;' : ''}
      varying vec3 p,n,heart;
      #include <fog_pars_vertex>
      #include <morphtarget_pars_vertex>
      void main(){
        #include <begin_vertex>
        #include <morphtarget_vertex>
        heart=modelMatrix[3].xyz;
        ${shaped ? 'heart.y+=position.y-reliefHeight;' : ''}
        p=(modelMatrix*vec4(transformed,1.)).xyz;n=mat3(modelMatrix)*normal;
        vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:
      grain +
      `
      #include <fog_pars_fragment>
      varying vec3 p,n,heart;
      uniform float t;
      uniform vec3 basin,slope;
      uniform float crystalCover;
      // Closest approach to the tilted ellipsoid inside the volume. Only
      // the skin is shaded. The mesh continues to write solid depth.
      vec2 aperture(vec3 eye){
        vec3 offset=p-heart-vec3(0.,basin.z,0.);
        offset.xz-=slope.xy*offset.y;
        vec3 ray=normalize((eye-vec3(slope.x,0.,slope.y)*eye.y)*basin.xyx);
        vec3 samplePoint=offset*basin.xyx;
        vec3 closest=samplePoint-ray*max(0.,dot(samplePoint,ray));
        float toe=dot(closest.xz,vec2(-slope.y,slope.x));
        float pinch=sin(5.1*closest.y+6.2*toe+.53*t+slope.z);
        float cut=sin(7.6*toe-2.4*closest.y-1.18*t+slope.z);
        return vec2(length(closest)-.65+.076*pinch+.053*cut,cut);
      }
      void main(){
        vec3 eye=normalize(cameraPosition-p);
        vec3 grad=cross(dFdx(p),dFdy(p));
        vec3 face=grad*inversesqrt(max(1.e-13,dot(grad,grad)));
        float fall=1.-clamp(.57*abs(dot(face,eye))+.43*abs(dot(n,eye)),0.,1.);
        float localY=basin.x>0.?p.y-heart.y:p.y;
        float root=exp(-abs(localY)*.095);
        // Two crossing currents travel through the skin. Sample the second
        // one deeper along the view ray so that the dark core has parallax.
        // In the neck, look into the volume instead of tracing the hard
        // steps in the collision contour. Neither the depth nor the mask moves.
        vec3 centre=heart+vec3(0.,30.,0.);
        float core=basin.x>0.?1.-smoothstep(3.,27.,abs(localY-30.)):0.;
        vec3 layer=p-eye*max(0.,dot(p-centre,eye));
        vec3 q=mix(p,layer,.37*core);
        vec3 inner=q-eye*(18.+9.*core);
        fall*=1.-.86*core;
        vec2 deep=vec2(inner.x*.049-inner.z*.053,inner.y*.067)+vec2(-.21,-.46)*t;
        float under=noise2(deep+.7*noise2(deep*1.83+t*.29));
        vec2 uv=vec2(q.x*.81+q.z*.63,q.y)*.048;
        vec2 flow=uv+vec2(.28,-.64)*t;
        float wave=noise2(flow+under*.9)+.48*noise2(flow*2.07+vec2(.36,.27)*t);
        vec2 curl=uv+vec2(.94,-1.15)*wave+vec2(.13,-.48)*t;
        float whirl=noise2(curl*1.65+under*.8);
        float fold=noise2(curl*vec2(2.4,1.14)+vec2(.84,-.46)*whirl+vec2(-.36,.22)*t);
        float tear=noise2(curl*vec2(6.1,2.24)+1.42*fold);
        float ragged=noise2(curl*vec2(14.,4.2)+.83*tear);
        float dust=noise2(uv*vec2(29.,14.)+wave*1.8);
        float curlEdge=abs(.62*fold+.34*whirl+.12*tear-.54);
        float seam=1.-smoothstep(.002,.022+min(.052,fwidth(curlEdge)*.29),curlEdge);
        float plume=smoothstep(.53,.94,whirl+.17*under)*(.23+.77*tear);
        float rim=pow(fall,2.5)+.46*exp(-abs(localY)*.41);
        float thread=pow(fall,6.)*1.64+pow(tear,6.)*(.056+root*.34);
        vec3 c=vec3(.00038,.00057,.0012)*wave;
        c+=vec3(.014,.069,.087)*plume*(.22+under)*whirl;
        c+=vec3(.052,.24,.28)*rim*(.32+wave*.67)*(.37+tear);
        c+=vec3(.39,.38,.28)*thread*(.08+smoothstep(.61,1.24,wave))*(dust+.18);
        c+=vec3(.29,.177,.101)*root*pow(ragged,4.)*(tear+dust);
        c+=mix(vec3(.11,.49,.42),vec3(.8,.63,.47),smoothstep(.51,1.16,wave))*seam
           *(.094+plume+rim*.83)*(.13+ragged)*(.09+tear);
        // Amber striations caught in the returning current.
        float vein=noise2(curl*vec2(5.,17.)+vec2(tear,fold*2.2)+t*.31);
        float lace=pow(max(0.,1.-abs(vein-.54)*9.),3.);
        c+=vec3(.64,.245,.082)*lace*pow(ragged,3.)*(rim+.38*plume)*dust;
        c*=(.71+.52*dust)*mix(.045,1.,smoothstep(.018,.56,fall+root+plume*.83));
        // Fine, slipping lamellae trace only the outer current. The centre
        // absorbs both the lamp and the moving highlights around it.
        float tide=smoothstep(.24,.72,whirl+.22*under);
        float shell=smoothstep(.03,.31,fall+root+.17*plume+.29*(1.-core));
        float lip=smoothstep(31.,43.,localY)*(1.-smoothstep(72.,113.,localY))*smoothstep(.22,.71,wave);
        c+=vec3(.051,.164,.171)*lip*ragged*whirl;
        c+=vec3(.27,.49,.46)*lip*seam*(fold+.13)*dust;
        c+=vec3(.028,.119,.147)*shell*tide*(.23+.77*fold)*(.21+.79*ragged);
        if(basin.x>0.){
          vec2 gap=aperture(eye);
          float cut=gap.y;
          float ring=gap.x+.105*(under-.5)+.056*(wave-.7);
          float ramp=smoothstep(-.086,.34,ring);
          float edge=abs(ring);
          float feather=clamp(fwidth(ring)*.63,.001,.06);
          float curlRim=1.-smoothstep(.005,.016+feather,edge);
          float caustic=exp(-edge*10.);
          float glint=.026+.974*smoothstep(.38,.81,.61*tear+.52*whirl+.17*cut);
          float dustLine=exp(-abs(ring-.047-.049*fold)*95.);
          vec3 absent=vec3(.00013,.00026,.00057)*(.31+under);
          float gate=smoothstep(2.,13.,localY);
          vec3 film=c*(.39+.42*ramp);
          film+=vec3(.028,.151,.136)*caustic*(.28+wave)*(.24+fold)*(.26+glint);
          vec3 silver=mix(vec3(.165,.47,.422),vec3(.79,.53,.26),smoothstep(.72,.94,under));
          film+=silver*glint*(curlRim+.37*dustLine)*(.22+ragged);
          film+=vec3(.62,.33,.156)*caustic*lace*tear*ragged;
          c=mix(c*.48,mix(absent,film,smoothstep(-.17+.076*cut,.036,ring)),gate);
          c+=vec3(.014,.056,.051)*smoothstep(.57,.89,fall)*wave*ramp;
          // Fade the exposed grid seam to wet shadow. A few veins leak out
          // between the embedded splinters, several units above the floor.
          float foot=smoothstep(-.32,8.+8.*fold,localY+2.*(tear-.5));
          c=mix(vec3(.0012,.0042,.0051),c,foot);
          c+=vec3(.035,.16,.129)*seam*(.19+under)*ragged*(1.-foot)*foot;
        } else {
          c*=.57+.42*fall;
        }
        float facet=abs(fract(dot(p.xz,vec2(.032,.023))+p.y*.047+floor(p.y*.013)*.17)-.5);
        float rimLight=(1.-smoothstep(.0,.031,facet))*smoothstep(.12,.7,fold);
        vec3 dye=mix(vec3(.48,1.13,.96),vec3(1.29,.49,1.82),crystalCover*crystalCover);
        c=mix(c*vec3(.73,.78,.91)+vec3(.008,.014,.009)*fall,c*dye,crystalCover);
        c+=vec3(.24,.137,.42)*crystalCover*crystalCover*(min(.82,thread)+rimLight)*smoothstep(.003,.06,c.b);
        if(crystalCover<.9){
          // Folded bark catches the winter light. The sap and moss stay
          // on the wood while the tide moves underneath the split skin.
          vec2 grainUV=vec2(dot(p.xz,vec2(.67,-.57)),p.y);
          float bend=noise2(grainUV*vec2(.044,.022));
          float base=grainUV.x*.38+3.9*bend+1.7*sin(.091*p.y+.3*bend);
          float fib=noise2(vec2(base*.74,.046*p.y));
          float ribs=.5+.5*sin(2.34*base+1.8*fib);
          float torn=noise2(vec2(base*1.76,p.y*.12+fib)*2.);
          float gap=smoothstep(.26,.47,.49*fib+.38*ribs+.28*torn);
          float slopeLight=.42+.46*max(0.,dot(n,vec3(.38,.81,-.42)))+.23*fall;
          float moss=smoothstep(.5,.88,bend+.36*torn-.17*gap+.07*n.y);
          vec3 shellTint=mix(vec3(.068,.047,.037),vec3(.056,.123,.066),moss);
          vec3 bark=shellTint*slopeLight*(.21+gap*(.46+fib)+.56*torn);
          bark+=vec3(.046,.058,.035)*pow(ribs,4.)*slopeLight*gap;
          float barkCover=(1.-smoothstep(.68,.87, .53*bend+.47*fib+crystalCover*.68))
              *(.18+.82*smoothstep(.09,.45,fall+.14+.093*torn));
          c=mix(c,bark+vec3(.011,.026,.021)*fall,barkCover*(1.-.68*crystalCover));
        }
        gl_FragColor=vec4(c,1.);
        ${hollowFog}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function absences(scene: T.Scene, hollows: Hollow[], random: () => number,cover=.5, terrain?: RiftSurface) {
  if (!hollows.length) return () => {};
  const t = new T.Uniform(0);
  const crown = ink(t,cover);
  const flows: ((seconds: number) => void)[] = [];
  const splinter = inlayGeometry(31).translate(0, -0.43, 0);
  const stone = inlayMaterial();
  // Lift each chip along its own tilted axis. Keep the original generated
  // instance transforms immutable (they are part of the frozen layout check).
  const suspended = inlayMaterial();
  const finish = suspended.onBeforeCompile.bind(suspended);
  suspended.customProgramCacheKey = () => stone.customProgramCacheKey() + (terrain ? '-suspended-hill' : '-suspended');
  suspended.onBeforeCompile = (shader, renderer) => {
    finish(shader, renderer);
    shader.uniforms.currentTime = t;
    shader.vertexShader =
      (terrain ? 'attribute float floatingChip;\n' : '') + 'uniform float currentTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      float phase=dot(base.xz,vec2(.624,.952));
      float drag=currentTime*(1.8+.63*sin(phase)) + phase;
      // The embedded chips have a buried centre. They share the draw but
      // never leave the seam when the fragments above them start to drift.
      if(${terrain ? 'floatingChip' : 'base.y'}>0.){
        transformed.y+=.31+1.12*sin(drag)+.38*sin(1.61*drag);
        transformed.x+=1.45*cos(drag);
      }
    `,
      );
  };
  const thread = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const transform = new T.Object3D();
  for (const h of hollows) {
    const { g, radius, tip, peak } = shell(h);
    drapeGeometry(g, terrain, h.x, h.z, true);
    if (terrain) g.boundingSphere!.radius += radius * 0.85;
    const capLift = terrainLift(terrain, tip.x, tip.z);
    const missing = new T.Mesh(g, ink(t,cover, radius, peak, h.x * 0.017 + h.z * 0.031, !!terrain));
    missing.position.set(h.x, 0, h.z);
    missing.updateMatrixWorld();
    missing.name = 'crystal-absence';
    missing.castShadow = true;
    scene.add(missing);
    const loose = h.edges.length * 3;
    const chips = terrain ? splinter.clone() : splinter;
    const ash = new T.InstancedMesh(chips, suspended, loose + h.edges.length * 2);
    if (terrain) {
      // Height alone cannot distinguish airborne chips from embedded ones on a hill.
      const airborne = new Float32Array(ash.count).fill(1, 0, loose);
      chips.setAttribute('floatingChip', new T.InstancedBufferAttribute(airborne, 1));
    }
    ash.name = 'absence-drift';
    for (let i = 0; i < loose; i++) {
      const [x, z, X, Z] = h.edges[Math.floor(i / 3)]!;
      const u = random(),
        lift = random();
      const a = T.MathUtils.lerp(x, X, u),
        b = T.MathUtils.lerp(z, Z, u);
      const spin = Math.atan2(b - h.z, a - h.x);
      const width = 0.19 + random() * 0.92,
        length = 1.3 + 5 * random();
      transform.position.set(
        a + Math.cos(spin) * random() * 5,
        lift * 22 + 1,
        b + Math.sin(spin) * random() * 5,
      );
      transform.rotation.set(0, -spin + 0.8, 0.18 + lift * 0.65, 'YXZ');
      transform.scale.set(width, length, width * 0.67);
      transform.position.y += terrainLift(terrain, transform.position.x, transform.position.z);
      transform.updateMatrix();
      ash.setMatrixAt(i, transform.matrix);
    }
    // Pairs of unequal tips share a fracture. Follow the actual tangent,
    // including concave edges where a radial guess would bury both tips.
    for (let i = loose; i < ash.count; i++) {
      const [x, z, X, Z] = h.edges[Math.floor((i - loose) / 2)]!;
      const lead = (i - loose) % 2 === 0;
      const lean = Math.sin(i * 7.56 + h.phase);
      const tilt = Math.cos(i * 4.16 - h.phase);
      const fracture = Math.cos(x * 0.17 + z * 0.094 - h.phase);
      const u = 0.5 + 0.31 * fracture + (lead ? -0.1 : 0.09) + lean * 0.066;
      const a = T.MathUtils.lerp(x, X, u);
      const b = T.MathUtils.lerp(z, Z, u);
      const angle = Math.atan2(Z - z, X - x);
      const size = (lead ? 2.6 : 1.55) * (0.94 + 0.34 * lean + 0.24 * tilt);
      const outward = 1.4 + fracture;
      transform.position.set(a + Math.sin(angle) * outward, -0.28, b - Math.cos(angle) * outward);
      transform.rotation.set(0, -angle - 0.54 * tilt, (lead ? 0.82 : -0.56) + 0.32 * tilt, 'YXZ');
      transform.scale.set(size, 4.3 + 3.8 * size + 2.9 * fracture, size * 0.74);
      transform.position.y += terrainLift(terrain, transform.position.x, transform.position.z);
      transform.updateMatrix();
      ash.setMatrixAt(i, transform.matrix);
    }
    ash.computeBoundingSphere();
    ash.boundingSphere!.radius += 14;
    scene.add(ash);
    const crowns: T.Mesh[] = [];
    // The highest fragment is physically separate. Sky and branches are
    // visible through the split from below, with different parallax on each side.
    for (let j = 0; j < 4; j++) {
      const shell = new T.IcosahedronGeometry(1, j ? 3 : 7);
      const v = shell.getAttribute('position');
      const churn = [
        new T.BufferAttribute(new Float32Array(3 * v.count), 3),
        new T.BufferAttribute(new Float32Array(3 * v.count), 3),
      ];
      const angle = h.phase + j * 2.4;
      const size = j === 0 ? radius * 0.49 : radius * (0.18 - 0.035 * j);

      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i),
          y = v.getY(i),
          z = v.getZ(i);
        const l = size * (0.95 + 0.16 * Math.sin(4 * x + 3 * y + angle) + 0.12 * Math.cos(5 * z - 3 * y));
        for (let k = 0; k < 2; k++) {
          const turn = 3.3 * x - 2.2 * y + 3.4 * z + angle + k * Math.PI * 0.5;
          const surge = 0.24 * l * Math.sin(turn);
          churn[k]!.setXYZ(i, x * surge, y * surge + 0.16 * l * Math.cos(turn), z * surge);
        }
        v.setXYZ(i, (x * 1.52 + y * 0.82) * l, (y * 0.51 + x * x * 0.86 + x * 0.53) * l, z * l * 0.54);
      }
      shell.rotateY(angle);
      const rotation = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(angle));
      for (const offset of churn) offset.applyMatrix3(rotation);
      shell.morphAttributes.position = churn;
      shell.morphTargetsRelative = true;
      shell.computeVertexNormals();
      const rock = new T.Mesh(shell, crown);
      rock.name = 'absence-crown';
      crowns.push(rock);
      scene.add(rock);
    }
    const orbit = new T.Group();
    orbit.name = 'absence-wake';
    scene.add(orbit);

    // Split the wake into broken, eccentric filaments and entrained fragments.
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (let j = 0; j < 33; j++) {
      const from = random() * 6.28,
        length = 0.18 + random() * 1.17;
      const r = radius * (0.84 + random() * 0.54);
      const y = (random() - 0.5) * radius * 0.41;
      const width = 0.054 + Math.pow(random(), 2) * 0.55;
      const color = new T.Color([0x86b5c5, 0x80624c, 0xd8cdab, 0x4e938d][j % 4]!);
      const start = positions.length / 3;
      for (let i = 0; i <= 48; i++) {
        const f = i / 48,
          a = from + length * f,
          w = width * Math.sin(f * Math.PI) * (0.25 + random());
        const d = r * (1 - 0.22 * f + 0.043 * Math.sin(a * 3 + h.phase));
        for (const side of [-1, 1]) {
          positions.push(
            Math.cos(a) * (d + w * side),
            y * (1 - f) + 0.17 * d * Math.cos(a * 3) + side * w * 1.6 + radius * 0.61 * (f - 0.5),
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
    const stream = new T.Mesh(ribbons, thread);
    stream.name = 'absence-filaments';
    orbit.add(stream);
    const debris = new T.InstancedMesh(splinter, stone, 170);
    debris.name = 'absence-prisms';
    for (let j = 0; j < debris.count; j++) {
      const a = random() * Math.PI * 2,
        d = radius * (0.79 + random() * 0.64);
      const size = 0.37 + Math.pow(random(), 3) * 4.9;
      transform.position.set(d * Math.cos(a), (random() - 0.5) * radius * 0.54, d * Math.sin(a));
      transform.rotation.set(random(), -a, random() * 0.6);
      transform.scale.set(size, size * (1 + random() * 2.8), size * 0.51);
      transform.updateMatrix();
      debris.setMatrixAt(j, transform.matrix);
    }
    orbit.add(debris);
    const orbitY = capLift + Math.max(peak - 5, 42 + radius * 0.75);
    const weights = missing.morphTargetInfluences!;
    const speed = 1.04 + 0.095 * Math.cos(3 * h.phase);
    const speeds = [0.89, 2.06, -1.53, 2.83];
    flows.push((seconds) => {
      const clock = seconds * speed + h.phase;
      for (let k = 0; k < speeds.length; k++) {
        const angle = clock * speeds[k]! + 0.41 * Math.sin(clock * 0.72 + k * 1.83);
        weights[k * 2] = Math.cos(angle);
        weights[k * 2 + 1] = Math.sin(angle);
      }
      // The torn crown follows the heave with a delay. Separate pieces
      // stretch, counter-rotate, and close the opening at different rates.
      const drift = clock * 0.89 + 0.41 * Math.sin(clock * 0.72) - 0.36;
      const dx = radius * 0.23 * Math.cos(5.1 + h.phase - drift);
      const dz = radius * 0.23 * Math.sin(5.1 + h.phase - drift);
      for (let j = 0; j < crowns.length; j++) {
        const part = crowns[j]!;
        const phase = clock * (1.24 + j * 0.19) + j * 2.4;
        const angle = h.phase + j * 2.4 + 0.31 * Math.sin(phase * 0.64);
        part.morphTargetInfluences![0] = Math.cos(phase * 1.54);
        part.morphTargetInfluences![1] = Math.sin(phase * 1.54);
        const d = radius * (j ? 0.84 : 0.34) * (1 + 0.24 * Math.sin(phase + 0.36));
        part.position.set(
          tip.x + dx + d * Math.cos(angle),
          peak + capLift +
            radius * (j ? 0.22 : 0.365) +
            9 +
            j * 2 +
            radius * (0.145 * Math.cos(phase) + 0.09 * Math.cos(drift)),
          tip.z + dz + d * Math.sin(angle),
        );
        part.rotation.set(
          0.3 * Math.sin(phase),
          0.52 * Math.sin(phase * 0.81),
          0.18 * Math.cos(phase * 1.26),
        );
        const stretch = 1 + 0.27 * Math.sin(phase + 0.83);
        part.scale.set(1 / stretch, stretch, 1 + 0.16 * Math.cos(phase));
      }
      orbit.position.set(tip.x + dx * 0.8, orbitY + radius * 0.14 * Math.cos(drift), tip.z + dz * 0.8);
      orbit.rotation.set(0.47 + 0.14 * Math.sin(clock), clock * 0.248, 0.17 * Math.cos(clock * 1.23), 'YXZ');
      orbit.scale.set(
        1 + 0.1 * Math.sin(clock * 1.4),
        1 + 0.26 * Math.cos(clock * 1.72),
        1 + 0.09 * Math.cos(clock * 1.4),
      );
      debris.rotation.y = -0.66 * clock;
    });
  }
  const advance = (time: number) => {
    t.value = time;
    for (const flow of flows) flow(time);
  };
  advance(0);
  return advance;
}
