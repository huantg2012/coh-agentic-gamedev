import { coverage, dissolve } from './reveal';
import * as T from 'three';
import type { CrystalPopulation, Species } from '@/generation/world-study/crystal-fauna';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import { sampleVolumeDensity, type VolumePresenceFrame } from '../volume-presence';
import { needle, randomStream } from './forest';
import { grain, weather } from './patina';

type Position = { x: number; y: number };
function pigment(row: Species) {
  return { t: { value: 0 }, tint: { value: new T.Color('#' + row.crystal) }, strength: { value: 1 } };
}
const vertex = `
  varying vec3 pos;
  void main(){
    pos=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`;

// Sample the same moving lobes used by the Host. A ray inside the local box
// integrates density along its length, including when the camera is in fog.
function cloud(row: Species) {
  const w = 72,
    h = 48,
    data = new Uint8Array(w * h);
  const texture = new T.DataTexture(data, w, h, T.RedFormat);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  const u = {
    ...pigment(row),
    field: { value: texture },
    lo: { value: new T.Vector3() },
    span: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: u,
    vertexShader: vertex,
    fragmentShader:
      grain +
      `
    uniform sampler2D field;
    uniform vec3 tint,lo,span;
    uniform float t,strength;
    varying vec3 pos;
    void main(){
      vec3 d=normalize(pos-cameraPosition);
      vec3 a=(lo-cameraPosition)/d, b=(lo+span-cameraPosition)/d;
      vec3 nearP=min(a,b), farP=max(a,b);
      float start=max(0.,max(nearP.x,max(nearP.y,nearP.z)));
      float end=min(farP.x,min(farP.y,farP.z));
      if(end<=start)discard;
      float stepLen=(end-start)/20.;
      float dist=start+stepLen*hash(floor(gl_FragCoord.xy));
      float alpha=0.;
      vec3 rgb=vec3(0.);
      for(int i=0;i<20;i++){
        vec3 p=cameraPosition+dist*d;
        vec3 q=(p-lo)/span;
        float density=texture2D(field,q.xz).r;
        if(density>.018){
          vec2 uv=p.xz*.092+vec2(.028,-.053)*p.y;
          float fold=noise2(uv+vec2(.12*t,-t*.21))+.53*noise2(uv*2.71+t*.32);
          float fibre=noise2(uv*6.1+vec2(fold*2.,t*.69));
          float middle=.395+.13*sin(t+uv.y*1.63)+fold*.08;
          float profile=1.-smoothstep(.05,.5,abs(q.y-middle)+.22*(.65-density));
          float smoke=profile*sqrt(density)*smoothstep(.23,1.2,fold+.31*fibre);
          float opacity=(1.-exp(-smoke*stepLen*.098))*(1.-alpha);
          rgb+=opacity*(vec3(.018,.021,.026)+tint*(.019+.16*fold+1.22*pow(fibre,6.))*(.34+q.y));
          alpha+=opacity;
        }
        dist+=stepLen;
      }
      if(alpha<.008)discard;
      gl_FragColor=vec4(rgb/alpha,alpha*strength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), material);
  mesh.name = 'mist-' + row.id;
  const p = { x: 0, y: 0 };
  return {
    mesh,
    texture,
    update(
      frame: Readonly<VolumePresenceFrame>,
      player: Position,
      context: RiftDevRuntimeContext,
      time: number,
      held: boolean,
    ) {
      const r = frame.rect;
      const height = row.id === 'Cinder' ? 35 : row.id === 'Veil' ? 58 : 46;
      u.lo.value.set(r.x, 3, r.y);
      u.span.value.set(r.w, height, r.h);
      mesh.position.set(r.x + r.w / 2, 3 + height / 2, r.y + r.h / 2);
      mesh.scale.copy(u.span.value);
      const inside = player.x >= r.x && player.x <= r.x + r.w && player.y >= r.y && player.y <= r.y + r.h;
      material.side = inside ? T.BackSide : T.FrontSide;
      material.depthTest = !inside;
      u.t.value = time;
      u.strength.value = held ? 0.26 : 1;
      let visible = false;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          p.x = r.x + ((i + 0.5) * r.w) / w;
          p.y = r.y + ((j + 0.5) * r.h) / h;
          const d = sampleVolumeDensity(frame, p.x, p.y);
          const k = i + j * w;
          data[k] = d > 0 ? Math.round(255 * d * coverage(context.visibilityAt(p))) : 0;
          if (data[k]) visible = true;
        }
      texture.needsUpdate = true;
      mesh.visible = visible;
    },
  };
}

// Adjacent cells share world-space displacement. Only the exposed edges
// contract into the ground. Removing a nucleus opens the actual cleared lane.
function mat(row: Species) {
  const u = pigment(row);
  const geo = new T.PlaneGeometry(32, 32, 28, 28).rotateX(-Math.PI / 2);
  const border = new T.InstancedBufferAttribute(new Float32Array(25 * 4), 4);
  geo.setAttribute('border', border);
  const light = new T.InstancedBufferAttribute(new Float32Array(25), 1);
  geo.setAttribute('transmission', light);
  const material = new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...u },
    fog: true,
    side: T.DoubleSide,
    defines: { RESIN: Number(row.id === 'Resin'), MOSS: Number(row.id === 'Moss') },
    vertexShader:
      grain +
      `
     #include <fog_pars_vertex>
     attribute vec4 border;
     attribute float transmission;
     uniform float t,strength;
     varying vec3 pos;
     varying float wet, reveal;
     void main(){
       reveal=transmission;
       pos=(instanceMatrix*vec4(position,1.)).xyz;
       vec4 b=vec4(position.xz,-position.xz)+16.+border*32.;
       float rim=min(min(b.x,b.y),min(b.z,b.w));
       vec2 flow=pos.xz*.086;
       float clump=noise2(flow+vec2(.19*t,.32*sin(t+flow.x)));
       float rope=noise2(flow*2.43+clump+.24*t);
       float crease=max(0.,11.-min(b.x,b.z))*max(0.,11.-min(b.y,b.w));
       wet=smoothstep(.0,8.,rim+rope*5.5-2.-crease*.065);
       pos.xz+=vec2(clump-.5,rope-.5)*(1.-wet)*2.;
       pos.y=.14+wet*strength*(.96+clump*1.89+rope*1.56);
       #if RESIN
         pos.y+=wet*strength*pow(clump,3.)*8.;
       #elif MOSS
         pos.y+=wet*strength*rope*2.8;
       #else
         pos.y*=.66;
       #endif
       vec4 mvPosition=viewMatrix*vec4(pos,1.);
       gl_Position=projectionMatrix*mvPosition;
       #include <fog_vertex>
     }`,
    fragmentShader:
      grain +
      `
     #include <fog_pars_fragment>
     uniform vec3 tint;
     uniform float t,strength;
     varying vec3 pos;
     varying float wet, reveal;
     void main(){
       ${dissolve}
       vec2 uv=pos.xz*.104;
       float drift=noise2(uv*.83+t*.23);
       uv+=.6*vec2(drift,noise2(uv-.14*t));
       float fleck=noise2(uv*23.);
       if(wet<.07+.105*fleck)discard;
       float fold=noise2(uv-vec2(.24,.17)*t)+.43*noise2(uv*2.85+.14*t);
       float grainy=noise2(uv*9.+fold);
       float vein=1.-smoothstep(.004,.037,abs(fold+.09*grainy-.68));
       float strands=noise2(uv*vec2(15.,2.3)+fold*4.);
       float grainMix=.25*fleck+.48*grainy+.42*strands;
       float tide=.56+.42*sin(fold*21.+t*1.85);
       vec3 eye=normalize(cameraPosition-pos);
       vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
       n=normalize(n+vec3(dFdx(grainMix),0.,dFdy(grainMix))*.91);
       float spec=pow(abs(dot(reflect(-eye,n),normalize(vec3(.42,.72,-.37)))),24.);
       float sheen=pow(1.-abs(dot(n,eye)),3.);
       vec3 c=tint*(.007+.095*tide*fold+.52*vein*(.08+grainy)+.023*sheen)*wet;
       c*=.08+1.46*grainMix*grainMix;
       c+=vec3(.036,.069,.047)*pow(strands,4.);
       c+=vec3(.42,.77,.63)*(.48*spec+.054*sheen)*(.1+grainy)*grainMix;
       c+=tint*(1.-wet)*.23*grainy*grainy;
       gl_FragColor=vec4(mix(vec3(.016,.065,.083),c,strength),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
       #include <fog_fragment>
     }`,
  });
  const mesh = new T.InstancedMesh(geo, material, 25);
  mesh.name = 'paint-' + row.id;
  mesh.frustumCulled = false;
  const mx = new T.Matrix4();
  return {
    mesh,
    update(tiles: (Position & { light: number })[], time: number, held: boolean) {
      u.t.value = time;
      u.strength.value = held ? 0.2 : 1;
      mesh.count = 0;
      for (const { x, y, light: amount } of tiles) {
        light.setX(mesh.count, amount);
        const has = (dx: number, dz: number) => Number(tiles.some((p) => p.x === x + dx && p.y === y + dz));
        border.setXYZW(mesh.count, has(-32, 0), has(0, -32), has(32, 0), has(0, 32));
        mesh.setMatrixAt(mesh.count++, mx.makeTranslation(x, 0, y));
      }
      mesh.visible = !!mesh.count;
      mesh.instanceMatrix.needsUpdate = border.needsUpdate = light.needsUpdate = true;
    },
  };
}

export class Colonies {
  private mats = new Map<string, ReturnType<typeof mat>>();
  private clouds = new Map<string, ReturnType<typeof cloud>>();
  private buds = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 2),
    weather(new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.34 }), false),
    4096,
  );
  private stalks = new T.InstancedMesh(
    needle(),
    weather(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.28 }), false),
    32768,
  );
  private glow = new T.InstancedMesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial(), 4096);
  private model = new T.Object3D();
  private color = new T.Color();
  constructor(
    scene: T.Scene,
    private context: RiftDevRuntimeContext,
    private family: CrystalPopulation,
  ) {
    for (const [id, row] of Object.entries(family)) {
      if (row.kind === 'paint') {
        const m = mat(row);
        this.mats.set(id, m);
        scene.add(m.mesh);
      }
      if (row.kind === 'volume') {
        const m = cloud(row);
        this.clouds.set(id, m);
        scene.add(m.mesh);
      }
    }
    for (const batch of [this.buds, this.stalks, this.glow]) {
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.setColorAt(0, this.color);
      batch.instanceColor!.setUsage(T.DynamicDrawUsage);
      batch.frustumCulled = false;
      batch.count = 0;
      scene.add(batch);
    }
  }
  dispose() {
    for (const m of this.clouds.values()) m.texture.dispose();
  }
  private place(
    batch: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    lean: number,
    az: number,
    color: number,
  ) {
    const o = this.model;
    if (batch.count >= batch.instanceMatrix.count) return;
    o.position.set(x, y, z);
    o.scale.set(w, h, w);
    o.rotation.set(0, az, lean, 'YXZ');
    o.updateMatrix();
    batch.setMatrixAt(batch.count, o.matrix);
    batch.setColorAt(batch.count++, this.color.set(color));
  }
  update(frame: RiftPresentationView, time: number) {
    for (const m of [...this.mats.values(), ...this.clouds.values()]) m.mesh.visible = false;
    this.buds.count = this.stalks.count = this.glow.count = 0;
    const { hosts, range } = this.context.crystal!,
      p = frame.player.position;
    for (const host of hosts.getSubjects()) {
      const id = host.id,
        row = this.family[id]!;
      if (Math.hypot(host.position.x - p.x, host.position.y - p.y) > range() + 224) continue;
      const held = !!hosts.getToolVisualControl(id);
      const color = held ? 0x4684a9 : parseInt(row.crystal, 16);
      const volume = hosts.getVolumePresenceFrame(id);
      if (volume?.hasPresence) {
        this.clouds.get(id)!.update(volume, p, this.context, time, held);
        const r = volume.rect,
          rand = randomStream(875);
        for (let i = 0; i < 270; i++) {
          const x = r.x + rand() * r.w,
            z = r.y + rand() * r.h,
            f = rand(),
            spin = rand() * 6.28;
          const density = sampleVolumeDensity(volume, x, z);
          if (density < 0.12) continue;
          const light = coverage(this.context.visibilityAt({ x, y: z }));
          if (!light) continue;
          const y = 6 + f * 27 + 4 * Math.sin(time + spin);
          this.place(
            this.glow,
            x,
            y,
            z,
            (0.07 + density * 0.22) * light,
            density * (row.id === 'Brume' ? 4 : 1.48),
            time + spin,
            spin,
            color,
          );
        }
        for (let i = 0; i < volume.partCount; i++) {
          const a = volume.parts[i]!;
          if (sampleVolumeDensity(volume, a.cx, a.cy) < volume.dangerThreshold) continue;
          const fade =
            coverage(this.context.visibilityAt({ x: a.cx, y: a.cy })) *
            T.MathUtils.smoothstep(Math.hypot(a.cx - p.x, a.cy - p.y), 9, 33);
          if (fade < 0.03) continue;
          for (let j = 0; j < 9; j++) {
            const spin = time * 0.42 + j * 2.4 + i;
            this.place(
              this.stalks,
              a.cx + Math.cos(spin) * 2,
              21 + 3 * Math.sin(time + i) + j * 0.42,
              a.cy + Math.sin(spin) * 2,
              0.97 * fade,
              (4.3 + j * 0.4) * fade,
              spin * 1.5,
              spin,
              color,
            );
          }
        }
      } else if (row.kind === 'paint') {
        const tiles = hosts
          .getColonyTiles(id)
          .map((q) => ({ ...q, light: coverage(this.context.visibilityAt(q)) }))
          .filter((q) => q.light > 0);
        this.mats.get(id)!.update(tiles, time, held);
        for (const q of tiles) {
          const rand = randomStream(q.x * 771 + q.y);
          const moss = row.id === 'Moss',
            resin = row.id === 'Resin';
          for (let i = 0; i < (moss ? 68 : 28); i++) {
            const x = q.x + rand() * 30 - 15,
              z = q.y + rand() * 30 - 15;
            const spin = rand() * 6.28;
            const wriggle = Math.sin(time * 1.31 + x * 0.17 + z * 0.073);
            const size = q.light * (held ? 0.43 : 1) * (0.53 + Math.pow(rand(), 1.62) * 1.57);
            if (resin && i % 3 !== 0) {
              this.place(
                this.buds,
                x,
                4,
                z,
                1.62 * size,
                (2.55 + wriggle) * size,
                0.4 * wriggle,
                spin,
                i % 2 ? 0x985328 : 0x632d1a,
              );
            } else {
              const lean = 0.46 * wriggle + (moss ? 0.27 : 0.61);
              const length = size * (moss ? 5.6 : 8.5);
              if (!resin && i % 3) {
                // Strand follows a travelling bend. Its luminous tip uses the same
                // last segment as the dark stem, even during a contraction.
                let px = x,
                  py = 1,
                  pz = z;
                for (let l = 0; l < 5; l++) {
                  const dir = spin + Math.sin(time * 0.92 + l * 0.72 + spin) * 0.75;
                  const bend = lean + Math.cos(l * 0.73 + time * 1.45 + spin) * 0.57;
                  const seg = length / 5;
                  this.place(
                    this.stalks,
                    px,
                    py,
                    pz,
                    (moss ? 0.45 : 0.64) * (1 - l * 0.138),
                    seg * 1.63,
                    bend,
                    dir,
                    i % 2 ? 0x3b2a24 : color,
                  );
                  px -= seg * Math.sin(bend) * Math.cos(dir);
                  py += seg * Math.cos(bend);
                  pz += seg * Math.sin(bend) * Math.sin(dir);
                }
                if (i % 5 === 1)
                  this.place(this.glow, px, py, pz, 0.29 * size, 0.46 * size, lean, spin, color);
                continue;
              }
              this.place(
                this.stalks,
                x,
                1,
                z,
                moss ? 0.46 : 0.94,
                length,
                lean,
                spin,
                i % 4 ? color : 0x371e19,
              );
              if (i % 4) continue;
              const d = -length * Math.sin(lean);
              this.place(
                this.glow,
                x + d * Math.cos(spin),
                1 + length * Math.cos(lean),
                z - d * Math.sin(spin),
                moss ? 0.36 : 0.32,
                moss ? 0.56 : 1.12,
                lean,
                spin,
                color,
              );
            }
          }
        }
      }
    }
    // Upload only the visible fragments of the colonies.
    for (const m of [this.buds, this.stalks, this.glow]) {
      if (!m.count) continue;
      for (const attr of [m.instanceMatrix, m.instanceColor!]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, attr.itemSize * m.count);
        attr.needsUpdate = true;
      }
    }
  }
}
