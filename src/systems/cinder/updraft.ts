import { drapeGeometry, terrainLift } from '../crystal/terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import * as T from 'three';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { randomStream } from '../crystal/forest';
import { grain } from '../crystal/patina';
import { Clay, TAU, cos, paint, sin, seat, type Point } from './craft';
import { fired } from './fired';
import { ledge, shale } from './shale';
import { throat } from './works';

export function flueHeight(h: Hollow, large: boolean) {
  return 35 + (h.height - 35) * (large ? 0.937 : 0.66 + 0.165 * Math.sin(h.phase));
}

// Missing floor is a volume, rather than a decorative smoke plane. Preserve
// the exact directed cell edges both on the ground and across the eye strip.
export function throatField(h: Hollow, height: number) {
  const mesh = new Clay(),
    seams = new Map<string, number[]>();
  const cap = mesh.point([h.x, height + 3, h.z], 0xffffff, 0, 1);
  const area = Math.abs(h.edges.reduce((s, [x, z, X, Z]) => s + x * Z - X * z, 0) * 0.5);
  const radius = Math.sqrt(area / Math.PI);
  const levels = [-1, 0, 3, 6, 10, 14, 19, 23, 26, 29, 32];
  for (let i = 1; i <= 32; i++) levels.push(32 + ((height - 32) * i) / 32);
  const lift = (x: number, z: number) => {
    const key = x + ',' + z;
    const previous = seams.get(key);
    if (previous) return previous;
    const a = Math.atan2(x - h.x, z - h.z);
    const r = Math.hypot(x - h.x, z - h.z);
    const line = levels.map((y) => {
      const f = Math.max(0, (y - 32) / (height - 32));
      let p: Point = [x, y, z];
      if (y > 0 && y < 29) {
        const rise = sin((Math.PI * y) / 29);
        const t = a + 0.01 * rise;
        const d =
          r * (1 - rise * (0.065 + 0.025 * cos(a * 6 + h.phase) + 0.037 * cos(a * 13 + h.phase + y * 0.27)));
        p = [h.x + sin(t) * d, y, h.z + cos(t) * d];
      } else if (y > 32) {
        const squeeze = T.MathUtils.smoothstep(f, 0, 0.276);
        const opening = sin(f * Math.PI);
        const neck = 0.487 - 0.291 * opening - 0.077 * f + 0.047 * cos(f * 8 + a * 2);
        const twist = a + f * 0.21;
        const wave =
          0.041 * sin(a * 7 + f * 8) +
          0.061 * sin(a * 11 - f * 11) +
          0.059 * sin(a * 3 - f * 16) +
          0.014 * cos(a * 17 + f * 21);
        const d = r * (1 - squeeze) + radius * squeeze * Math.max(0.051, neck + wave);
        p = [
          h.x + sin(twist) * d + opening * 11 * sin(h.phase + f * 3),
          y + opening * (2.2 * cos(a * 5 + f * 4) + 2.1 * sin(a * 3 - f * 8)),
          h.z + cos(twist) * d + opening * 13 * sin(h.phase * 3 + f * 4),
        ];
      }
      return mesh.point(p, 0xffffff, a, y / height);
    });
    seams.set(key, line);
    return line;
  };
  for (const [x, z, X, Z] of h.edges) {
    const a = lift(x, z),
      b = lift(X, Z);
    for (let j = 1; j < levels.length; j++) mesh.face(a[j - 1]!, b[j - 1]!, b[j]!, a[j]!);
    mesh.face(a[a.length - 1]!, b[b.length - 1]!, cap);
  }
  return mesh.geometry();
}

function blackAir(h: Hollow, time: T.Uniform<number>,lift:number, shaped: boolean) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clock: time, kilnLift:{value:lift}, origin: new T.Uniform(new T.Vector3(h.x, h.phase, h.z)) },
    vertexShader: `
      ${shaped ? 'attribute float reliefHeight;' : ''}
      uniform float clock,kilnLift; uniform vec3 origin;
      varying vec3 p,n,e; varying float height;
      void main() {
        p=position-vec3(origin.x,0.,origin.z);
        ${shaped ? 'p.y=reliefHeight;' : ''}
        height=uv.y;
        vec3 pt=position;
        float motion=smoothstep(32.,52.,p.y)*(1.-smoothstep(.83,1.,height));
        float wave=sin(p.x*.13+p.z*.12+p.y*.19-clock*1.42)+.52*sin(p.x*.38-p.y*.58+clock*2.13);
        pt.xz+=motion*(vec2(2.,1.)*wave+sin(clock+pt.y*.072)*vec2(-1.7,1.3));
        e=cameraPosition-pt;
        n=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
      }`,
    fragmentShader:
      grain +
      `
      uniform float clock,kilnLift; uniform vec3 origin;
      varying vec3 p,n,e; varying float height;
      void main() {
        vec2 axis=p.xz/max(.001,length(p.xz));
        float t=clock+origin.y;
        float az=atan(axis.x,axis.y);
        float arc=az+.13*sin(height*5.+origin.y)+.032*sin(height*7.14+t*.31)+.091*sin(height*14.+origin.y);
        float turn=arc+origin.y+sin(height*11.+t*.48)*.039;
        vec2 radial=vec2(sin(turn),cos(turn));
        // Use two radial projections. A single diagonal slice stretches
        // into a shiny ribbon wherever its tangent meets a straight wall.
        vec2 bed=vec2((p.x*.027+p.z*.011),p.y*.043-t*.32);
        vec2 bias=vec2((p.z*.028-p.x*.014),p.y*.059-t*.42);
        float base=noise2(bed*.76);
        float folds=noise2(bias*3.34+vec2(base*3.21,base*1.4));
        float fleck=noise2(bed*12.86+base*.86+folds*1.26);
        vec2 stipple=vec2(p.x+sin(p.z*1.67),p.y-.77*p.z);
        float mote=noise2(stipple*vec2(3.77,1.91)-vec2(0.,t*14.3));
        float grainy=noise2(bias*vec2(51.,32.)+.07*fleck);
        float border=pow(abs(1.-clamp(height,.0,1.)*2.),5.);
        vec2 sandCoord=vec2((radial.x+.28*radial.y)*11.+folds*.32+base*.56,p.y*.107-t*1.74);
        float fine=noise2(sandCoord*vec2(7.67,6.32)+mote*.36);
        float web=noise2(sandCoord*vec2(3.27,1.39)+fine*.29);
        float flow=smoothstep(.61,.88,noise2(sandCoord*vec2(.97,1.28)+.29*web));
        float filament=abs(sin(turn*2.+.184*base+.13*folds+.017*fleck));
        float stream=pow(filament,28.);
        float slip=pow(filament,451.);
        float broken=smoothstep(.18,.74,.47*grainy+.43*fine+.35*mote);
        float dune=(.38*stream+.073*flow)*(.138*web+2.46*web*pow(mote,4.)+.27*fine);
        float dust=smoothstep(.27,.94,folds+.23*fleck)*(.16+.83*base);
        vec3 dark=vec3(.0017,.0013,.0023)+vec3(.029,.019,.019)*dust*(.22+fleck);
        dark+=vec3(.104,.048,.024)*border*pow(fleck+.19*base,3.);
        dark+=vec3(.626,.477,.339)*(dune+1.01*slip*pow(fine,2.))*(.08+broken);
        dark+=vec3(.42,.33,.265)*pow(mote,7.)*(.91*flow+.26*border+.22*web);
        float rising=1.-smoothstep(0.,8.+2.6*folds,p.y);
        dark+=vec3(.23,.148,.092)*rising*(.26+stream+slip)*(.06+grainy*mote);
        // The first grains at the bed are in the lee of the clinker.
        // Let the streaks start at uneven heights instead of tracing the grid.
        float pickup=smoothstep(.1,3.72+3.9*folds+2.4*grainy,p.y+.64*mote);
        dark*=mix(vec3(.042,.023,.021),vec3(1.),pickup);
        float rim=1.-abs(dot(normalize(n),normalize(e)));
        float lose=smoothstep(.44,1.,rim)*smoothstep(29.,46.,p.y)*(1.-smoothstep(.83,.99,height));
        if(.54*grainy+.26*mote+.21*base<.58*lose) discard;
        dark*=mix(vec3(.7,.91,1.07),vec3(1.,.62,.48),kilnLift);
        dark+=vec3(.69,.057,.008)*kilnLift*kilnLift*(.67*border+.53*slip+.27*flow)*(.38+broken);
        gl_FragColor=vec4(mix(dark,vec3(.243,.184,.169),
          1.-exp(-pow(length(e)*.00127,2.))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A granular curtain runs up the outside of the flue. The particles are
// seeded in world space and advected along several converging helical paths.
function sand(h: Hollow, height: number, time: T.Uniform<number>, large: boolean) {
  const n = large ? 4598 : 2057;
  const seed = randomStream(Math.floor(h.phase * 58013) + 91);
  const pts = new Float32Array(n * 3);
  // Seed the dust against the actual footprint. Choosing a constant radius
  // starts entire threads of ash in mid-air beside a narrow hollow.
  const base = new Float32Array(n * 2);
  const step = TAU / 5;
  for (let i = 0; i < n; i++) {
    const [x, z, X, Z] = h.edges[i % h.edges.length]!;
    const u = seed(),
      lift = (0.6 + seed() ** 2 * 5.3) / Math.hypot(X - x, Z - z);
    const sx = x + (X - x) * u + (Z - z) * lift - h.x;
    const sz = z + (Z - z) * u - (X - x) * lift - h.z;
    base[i * 2] = sx;
    base[i * 2 + 1] = sz;
    const branch = Math.round((Math.atan2(sx, sz) - h.phase) / step);
    pts[i * 3] = branch * step + h.phase + seed() ** 2 * 0.31;
    pts[i * 3 + 1] = seed();
    pts[i * 3 + 2] = seed() ** 2;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pts, 3));
  g.setAttribute('sourceXZ', new T.BufferAttribute(base, 2));
  const radius = Math.sqrt(
    Math.abs(h.edges.reduce((s, [x, z, X, Z]) => s + x * Z - X * z, 0)) / (2 * Math.PI),
  );
  g.boundingSphere = new T.Sphere(new T.Vector3(0, height * 0.5, 0), height * 0.51 + radius + 17);
  const material = new T.ShaderMaterial({
    uniforms: {
      clock: time,
      r: new T.Uniform(radius),
      high: new T.Uniform(height),
      phase: new T.Uniform(h.phase),
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float clock,r,high,phase; varying vec4 particle;
      attribute vec2 sourceXZ;
      void main(){
        float k=position.z;
        float t=fract(position.y+clock*(.113+.092*k));
        float y=t*high*(.4+.6*smoothstep(0.,.39,t));
        float f=clamp((y-32.)/(high-32.),.0,1.);
        float wave=sin(f*3.141593);
        float a=position.x+.35*t+.11*sin(4.*t+clock*.48)+k*.07*cos(t*18.);
        float radius=r*(1.03-.46*wave-.29*f-.257*smoothstep(.0,.275,f)+.092*sin(3.*t+a*2.))+k*14.+7.*exp(-14.*t);
        vec3 p=vec3(sin(a)*radius+wave*11.*sin(phase+f*3.),y,cos(a)*radius+wave*13.*sin(phase*3.+f*4.));
        p.xz=mix(sourceXZ,p.xz,smoothstep(0.,71.,y));
        p.xz+=k*vec2(sin(t*61.+clock*.43),cos(t*51.+clock*.69))*2.7;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((184.+k*125.)/max(.1,-mv.z),1.1,6.);
        float fade=smoothstep(0.,.085,t)*(1.-smoothstep(.87,1.,t))*(1.-smoothstep(175.,417.,length(mv.xyz)));
        float powder=smoothstep(.71,.98,k)*(1.-smoothstep(7.,19.,y));
        gl_PointSize*=1.+powder*9.;
        fade*=mix(.33,1.,smoothstep(.5,24.,y))*(1.-.89*powder);
        particle=vec4(mix(vec3(1.63,1.23,.91),vec3(.867,.523,.311),k),fade*(.62-.26*k));
      }`,
    fragmentShader: `varying vec4 particle;
      void main(){
        vec2 q=(gl_PointCoord-.5)*vec2(3.6,2.);
        gl_FragColor=vec4(particle.rgb,particle.a*(1.-smoothstep(.13,1.,length(q))));
      }`,
  });
  const drift = new T.Points(g, material);
  drift.name = 'kilns/rising-ash';
  drift.position.set(h.x, 0, h.z);
  return drift;
}

// Ash is light enough to lift. Spent pieces of clay and denser iron beads
// collect along the advancing edge. Stay low even at a re-entrant corner.
function clinker(h: Hollow) {
  const dst = new Clay();
  const random = randomStream(Math.floor(h.phase * 21173) + 171);
  for (const [x, z, X, Z] of h.edges) {
    const span = Math.hypot(X - x, Z - z);
    const nx = (Z - z) / span,
      nz = (x - X) / span;
    const bank = 0.52 + 0.29 * cos(x * 0.072 + z * 0.155 + h.phase) + 0.18 * sin(x * 0.048 - z * 0.079);
    const flakes = 2 + Math.floor(bank * 2.5);
    for (let i = 0; i < flakes; i++) {
      const u = (i + random()) / flakes;
      const drift = random() ** 3 * 4.68;
      const r = ((1.24 + random() * 2.13) * (0.75 + bank * 0.67)) / (1 + 0.25 * drift);
      const rise = r * (0.12 + random() * 0.21);
      const tone = paint(
        random() < 0.13 ? 0x987962 : random() < 0.39 ? 0x6f3825 : 0x31232a,
        0.49 + 0.82 * random(),
      );
      shale(
        dst,
        random,
        [x + (X - x) * u + nx * drift, -rise * 0.18, z + (Z - z) * u + nz * drift],
        0.33 + random() * 0.61,
        r,
        rise,
        (random() - 0.5) * 0.26,
        tone,
      );
    }
  }
  return dst.geometry();
}

export function breath(
  scene: T.Scene,
  hollows: Hollow[],
  time: T.Uniform<number>,
  spawn: { x: number; y: number },
  lift=0,
  terrain?: RiftSurface,
) {
  const pieces: T.Object3D[] = [];
  const rings = [throat(0), throat(1)];
  const ceramic = fired('kiln');
  const motions: { mesh: T.Mesh; angle: number; y: number; ground: number }[] = [];
  const first = [...hollows].sort(
    (a, b) => Math.hypot(a.x - spawn.x, a.z - spawn.y) - Math.hypot(b.x - spawn.x, b.z - spawn.y),
  )[0];
  for (const [index, h] of hollows.entries()) {
    const rand = randomStream(Math.round(10491 * h.phase) + 395);
    const big = h === first || index % 3 === 0;
    const height = flueHeight(h, big);
    const ground = terrainLift(terrain,h.x,h.z);
    const shape = drapeGeometry(throatField(h, height), terrain, 0, 0, true);
    const core = seat(scene, shape, blackAir(h, time, lift, !!terrain), 'flue');
    const column = sand(h, height, time, big);
    column.position.y = ground;
    scene.add(column);
    const litter = seat(scene, drapeGeometry(clinker(h), terrain), ceramic, 'clinker', 0, 0, 0, 1, 0, false);
    pieces.push(core, column, litter);
    const ring = rings[index % 2]!;
    if (big) {
      const hoop = seat(scene, ring, ceramic, 'throat', h.x, height + ground, h.z, 1.09 + rand() * 0.14, h.phase);
      hoop.rotation.z = lift*Math.PI + 0.084 + 0.147 * rand();
      hoop.updateMatrix();
      pieces.push(hoop);
    }
    const grit = new Clay(),
      ledgeBank = new Clay();
    for (let j = 0; j < (big ? 62 : 37); j++) {
      const u = rand(),
        y = height * (0.094 + 0.753 * u);
      const x = h.phase + u * 4.89 + rand() * 2.93 + (j % 2) * Math.PI;
      const r = 59 + rand() * 22 - 19.3 * u;
      const size = 1.08 + rand() ** 1.88 * 6.8;
      const a = 1.21 + rand() * TAU,
        b = rand() - 0.39;
      const tone = paint(j % 7 === 1 ? 0xd2ad86 : 0x8c4024, 0.58 + rand() * 0.66);
      const radial = r * (1.1 - 0.54 * sin(u * 3.14));
      const center: Point = [radial * sin(x), y, radial * cos(x)];
      if (j % 7 === 0) {
        grit.brick(x, x + (size / r) * 1.65, y, y + size * 0.68, r + 1.4, r + 0.68, size * 0.81, tone);
      }
      for (let i = 0; i < 3; i++)
        shale(
          grit,
          rand,
          [center[0] + rand() * 3.2, center[1] + i * 0.21 * size, center[2] + rand() * 2.71],
          a + 0.34 * rand(),
          size * (0.63 + rand() * 0.54),
          size * 0.12,
          b,
          tone,
        );
    }
    // Loose chips peel away where the granular column contracts.
    for (let j = 0; j < 213; j++) {
      const u = rand() * 0.93,
        a = rand() * TAU;
      const y = height * u + 4,
        f = Math.max(0, (y - 32) / (height - 32)),
        wave = sin(f * Math.PI);
      const r = 48 * (1.02 - 0.69 * wave - 0.32 * f + rand() * 0.23);
      const k = 2.2 + rand() ** 1.66 * 8.6;
      const t = paint(j % 11 ? 0x372022 : 0x9d492e, 0.25 + rand());
      const x = r * sin(a),
        z = r * cos(a);
      const at: Point = [x, y, z];
      const along: Point = [x + k * cos(a), y + k * (0.41 + rand()), z - k * sin(a)];
      const toe: Point = [x - k * cos(a + 0.87), y - k * rand(), z + k * sin(a + 0.87)];
      const tip: Point = [x - 0.07 * k, y + k * 0.71, z + k * 0.51];
      grit.face(grit.point(at, t), grit.point(along, t), grit.point(tip, t));
      grit.face(grit.point(at, t), grit.point(tip, t), grit.point(toe, t));
    }
    if (!big) {
      const rim = h.phase;
      for (let j = 0; j < 15; j++) {
        const t = rim + j * 0.19;
        ledgeBank.brick(
          t,
          t + 0.187,
          height - 8 * rand(),
          height + 2 + rand() * 5,
          41,
          46,
          7.6,
          paint(0x85412c, 0.62 + rand() * 0.74),
        );
      }
      ledgeBank.band(height - 2, 1.68, 46, 2.16, 0x38282a, 13, rim, rim + 3.05);
    }
    // Eroded pressure ridges pile up against the missing floor. Their
    // bases stay inside the edge. Only the low flakes reach beyond it.
    for (let i = 0; i < h.edges.length; i += 4 + Math.floor(rand() * 6)) {
      const [x, z, X, Z] = h.edges[i]!;
      const a = Math.atan2((X + x) * 0.5 - h.x, (Z + z) * 0.5 - h.z);
      const n = 3 + Math.floor(rand() * 4);
      const u = 0.53 + rand() * 0.87;
      const k = rand();
      const center: Point = [x - h.x - 5 * sin(a), 0, z - h.z - 5 * cos(a)];
      ledge(ledgeBank, rand, center, -a, 16 * u, 10 * u, 6 * u + 5 * k, n);
      for (let j = 0; j < 9; j++) {
        const offset = 6 + rand() ** 1.3 * 19;
        const pt: Point = [
          center[0] + sin(a) * offset + rand() * 7,
          0,
          center[2] + cos(a) * offset + rand() * 8,
        ];
        const color = paint(j % 6 === 1 ? 0xb69878 : 0x793b2b, 0.48 + 0.69 * rand());
        const scale = 0.41 + rand() ** 1.38 * 5.51;
        shale(ledgeBank, rand, pt, -a + rand() - 0.41, scale, scale * 0.21, 0.11 * rand(), color);
      }
    }
    // A short, discontinuous retaining course exposes the actual foot.
    for (const [i, [x, z, X, Z]] of h.edges.entries()) {
      const dx = X - x,
        dz = Z - z;
      const angle = Math.atan2(-dz, dx);
      const k = sin(0.29 * i + h.phase) * 0.53 + rand() * 0.55;
      if (k < 0.25) continue;
      const size = 1.51 + Math.pow(k, 2) * 4.3;
      ledgeBank.slab(
        (x + X) * 0.5 - h.x,
        size * 0.5 - 0.35,
        (z + Z) * 0.5 - h.z,
        7.77,
        size,
        6.5,
        paint(i % 6 ? 0x86402a : 0xa47e60, 0.47 + rand() * 0.78),
        angle,
      );
    }
    pieces.push(seat(scene, drapeGeometry(ledgeBank.geometry(), terrain, h.x, h.z), ceramic, 'sill', h.x, 0, h.z));
    const flecks = seat(scene, grit.geometry(), ceramic, 'suspended', h.x, ground, h.z, 1, h.phase, false);
    pieces.push(flecks);
    motions.push({ mesh: flecks, angle: h.phase, y: h.height, ground });
  }
  return {
    pieces,
    animate(t: number) {
      for (const { mesh, angle, y, ground } of motions) {
        mesh.rotation.y = angle + 0.078 * sin(t * 0.424 + angle);
        mesh.position.y = ground + sin(t * 0.75 + y) * (1.17+lift*6.1)+lift*6;
        mesh.updateMatrix();
      }
    },
  };
}
