import * as T from 'three';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { uploadInstances } from './instances';
import { tissueMap } from './colony-grain';
import { livingSurface } from './colony-surface';
import { firedSurface } from '../cinder/colony-surface';
import { current, iridescence } from '../basin/iridescence';
import {
  basinSpecies,
  kilnSpecies,
  type CrystalPopulation,
  type Species,
} from '@/generation/world-study/crystal-fauna';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import { sampleVolumeDensity, type VolumePresenceFrame } from '../volume-presence';
import { dustHash } from '../dust-flow';
import { pairLevels } from './creature-lod';
import { CreatureSelection, type CreatureView } from './creature-screen';
import { colonyShell } from './colony-shell';
import { grain } from './patina';
import { coverage, dissolve } from './reveal';
import { collapse } from './cast-motion';
import { arc, ease } from '../motion/phrasing';

type Position = { x: number; y: number };
const MAX_TILES = 25;
const GROWTHS = 5;

// Every colony on this map shares the expedition's read-only height samples.
// Match the bed's triangle diagonal rather than smoothing over ridges.
function bedMap(s: RiftSurface) {
  const texture = new T.DataTexture(s.heights, s.cols, s.rows, T.RedFormat, T.FloatType);
  texture.needsUpdate = true;
  return {
    levels: { value: texture },
    gridSize: { value: new T.Vector3(s.cols, s.rows, s.unit) },
  };
}
const bedShader = /* glsl */ `
  uniform sampler2D levels;
  uniform vec3 gridSize;
  float underfoot(vec2 xz) {
    vec2 p=clamp(xz/gridSize.z-.5,vec2(0.),gridSize.xy-1.);
    vec2 b=min(floor(p),gridSize.xy-2.), a=p-b;
    vec2 uv=(b+.5)/gridSize.xy, d=1./gridSize.xy;
    float east=texture2D(levels,uv+vec2(d.x,0.)).r;
    float south=texture2D(levels,uv+vec2(0.,d.y)).r;
    if(a.x+a.y<=1.)return texture2D(levels,uv).r*(1.-a.x-a.y)+east*a.x+south*a.y;
    return texture2D(levels,uv+d).r*(a.x+a.y-1.)+east*(1.-a.y)+south*(1.-a.x);
  }
`;

function pigment(row: Species) {
  return {
    t: { value: 0 },
    tint: { value: new T.Color('#' + row.crystal) },
    grainMap: { value: tissueMap() },
    strength: { value: 1 },
    recoil: { value: new T.Vector4(0, 0, 0, 0) },
  };
}
type Field = {
  field: { value: T.DataTexture };
  lo: { value: T.Vector3 };
  span: { value: T.Vector3 };
};

// Both paint and the living tissue above it are drawn once per visible host.
// XZ for volume bodies is normalized to the host's live ellipse. Clip even
// moving tips to the same texture as the vapour to preserve the traversable gap.
function tissue(row: Species, grade: MasterGrade, u: ReturnType<typeof pigment>, field?: Field) {
  const geo = colonyShell(row, grade);
  const capacity = field ? 5 : MAX_TILES * GROWTHS;
  const motion = new T.InstancedBufferAttribute(new Float32Array(3 * capacity), 3);
  motion.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('motion', motion);
  const far = colonyShell(row, grade, 1);
  const distant = colonyShell(row, grade, 2);
  far.setAttribute('motion', motion);
  distant.setAttribute('motion', motion);
  pairLevels(geo, far, distant);
  const material = new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...u, ...field },
    fog: true,
    side: T.DoubleSide,
    defines: {
      BASIN: Number(basinSpecies(row)),
      KILN: Number(kilnSpecies(row)),
      [row.id.toUpperCase()]: 1,
      IN_AIR: Number(!!field),
    },
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float t, strength;
      uniform vec4 recoil;
      attribute vec3 layers;
      attribute vec4 anchor;
      attribute vec3 motion;
      varying vec3 worldPoint, tissueColor, tissueNormal;
      varying float rootLevel;
      varying vec2 grainUv;
      varying float reveal, phase, mineral, anchorFilm;
      void main() {
        reveal=motion.x;
        phase=motion.y;
        mineral=step(.5,anchor.w);
        anchorFilm=step(.5,-anchor.w);
        vec3 p=mix(position,anchor.xyz,step(.5,abs(anchor.w)));
        vec3 offset=position-p;
        // The root deforms with the tissue, but the faces above it move
        // together. Small differences in length break repeated silhouettes.
        #if IN_AIR
          offset*=mix(1.,.93+.14*cos(anchor.w*2.4+phase),mineral);
        #else
          offset*=.81+.23*cos(.73*phase+anchor.w)*cos(3.11*phase)+.13*sin(phase);
        #endif
        vec3 n=normal;
        grainUv=uv; tissueColor=layers;
        float rise=p.y*.08;
        #if BASIN
          ${current}
        #elif defined(RESIN)
          float swell=sin(phase+1.63*t-2.4*rise);
          p.xz*=1.+.117*swell*rise;
          p.y*=1.-.074*swell;
        #elif defined(MOSS)
          float tilt=sin(t*1.37+phase-rise*.83);
          p.x+=1.57*tilt*rise;
          p.y+=rise*(.52*sin(p.x*.6+t*2.11+phase)-tilt*.27*p.x);
          p.z+=.83*rise*sin(t*.86-phase);
        #elif defined(SLICK)
          p.x+=rise*.94*sin(t*2.48+phase-rise*1.6+p.z*.29);
          p.z+=rise*.63*cos(t*1.23+phase);
        #elif defined(BRUME)
          #if KILN
            float curl=t*1.42+phase+.14*sin(2.1*t+p.y*.16);
            p.xz=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*p.xz;
            p.y+=1.23*sin(t*2.-.29*p.y);
          #else
          float tide=phase+t*1.58-p.y*.19+p.x*4.;
          p.x+=.088*sin(tide);
          p.y+=1.75*sin(tide*.66);
          p.z+=.14*cos(tide);
          #endif
        #elif defined(CINDER)
          if(anchorFilm>.5){
            float flutter=sin(t*16.4+phase+2.81*p.y);
            float wing=length(offset.xz);
            offset.y+=wing*8.2*flutter;
            offset.xz*=1.-.17*abs(flutter);
          }
          float angle=phase+.57*t+.51*sin(.13*p.y+phase+1.19*t);
          mat2 swirl=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
          p.xz=swirl*p.xz;
          offset.xz=swirl*offset.xz;
          n.xz=swirl*n.xz;
          p.y+=2.15*cos(phase+2.16*t+p.x*4.)+1.6*sin(1.2*t-p.z*3.);
        #else
          float drop=clamp((36.-p.y)/31.,0.,1.);
          float pulse=sin(t*1.57+phase+rise*.62);
          p.xz*=1.+.102*pulse;
          p.y+=2.1*pulse-.81*sin(t*3.14+phase);
          p.xz+=drop*vec2(.19*sin(.15*p.y+2.05*t),.123*cos(.23*p.y-1.7*t));
        #endif
        // A brief compression and a separate rebound. Use the same anchor
        // for the mineral and its socket. All six hosts keep their own
        // characteristic collapse instead of sharing a uniform scale.
        float k=recoil.z, death=recoil.w;
        float fold=smoothstep(.126+.12*sin(phase),.89,death);
        #ifdef RESIN
          p.xz*=1.+.21*k+.36*fold;
          p.y*=1.-.32*k-.94*fold;
        #elif defined(MOSS)
          p.x+=rise*(2.8*k+4.1*fold)*cos(phase);
          p.z+=rise*(2.8*k+4.1*fold)*sin(phase);
          p.y*=1.-.13*k-.89*fold;
        #elif defined(SLICK)
          p.xz*=1.-.31*k-.76*fold;
          p.y*=1.+.23*k-.94*fold;
        #elif defined(BRUME)
          p.xz+=vec2(.21,-.23)*sin(phase)*k;
          p.xz*=1.+.37*fold;
          p.y*=1.-.31*k-.67*fold;
        #elif defined(CINDER)
          p.xz*=1.-.29*k+.58*fold;
          p.y+=k*4.8+fold*(9.+4.*sin(phase));
        #else
          p.xz*=1.+.17*k-.63*fold;
          p.y*=1.-.19*k-.87*fold;
        #endif
        offset*=1.-.9*fold;
        reveal*=1.-smoothstep(.55,1.,death);
        mat3 basis=mat3(instanceMatrix);
        vec3 scale2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        tissueNormal=basis*(n/scale2);
        rootLevel=motion.z;
        worldPoint=(instanceMatrix*vec4(p+offset,1.)).xyz;
        worldPoint.xz+=recoil.xy*k*clamp((worldPoint.y-rootLevel)*.28,0.,4.);
        vec4 mvPosition=viewMatrix*vec4(worldPoint,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:
      grain +
      `
      #include <fog_pars_fragment>
      uniform vec3 tint;
      uniform sampler2D grainMap;
      uniform float t, strength;
      uniform vec4 recoil;
      varying vec3 worldPoint,tissueColor,tissueNormal;
      varying float rootLevel;
      varying vec2 grainUv;
      varying float reveal, phase, mineral, anchorFilm;
      #if IN_AIR
        uniform sampler2D field;
        uniform vec3 lo,span;
      #endif
      void main() {
        vec3 pos=worldPoint;
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 eye=normalize(cameraPosition-pos);
        if(mineral<.5 && dot(tissueNormal,tissueNormal)>.000001) {
          vec3 fibreNormal=normalize(tissueNormal);
          n=normalize(mix(n,faceforward(fibreNormal,-eye,fibreNormal),.76));
        }
        float rim=pow(1.-min(1.,abs(dot(n,eye))),2.);
        vec2 g=grainUv*vec2(13.,6.)+phase;
        float screenScale=length(fwidth(g));
        float detail=1.-smoothstep(.16,1.21,screenScale);
        ${dissolve}
        #if IN_AIR
          vec2 st=(pos.xz-lo.xz)/span.xz;
          if(any(lessThan(st,vec2(0.)))||any(greaterThan(st,vec2(1.))))discard;
          float density=texture2D(field,st).r;
          float closeFade=smoothstep(6.,22.,length(cameraPosition-pos));
          if(threshold>=smoothstep(.1,.35,density)*closeFade)discard;
        #endif
        pos.y-=rootLevel;
        vec4 scaleMap=texture2D(grainMap,grainUv*vec2(1.96,1.36)+phase*.093);
        vec4 fine=texture2D(grainMap,grainUv*vec2(6.,3.7)+scaleMap.b*.03);
        float layer=noise2(g*.57);
        float flake=noise2(g*vec2(2.1,1.2)+layer);
        float fibre=noise2(g*vec2(3.1,.68)-flake*.13);
        float pore=mix(.5,noise2(g*9.3),detail);
        float crust=.18+.33*layer+.37*flake+.25*pore+.36*scaleMap.g;
        vec3 graze=normalize(vec3(.28,.58,.78));
        float wrap=.5+.5*dot(n,graze);
        float band=mix(.45,fibre,detail);
        float wet=pow(max(0.,dot(reflect(-eye,n),normalize(vec3(.26,.76,.41)))),29.);
        float light=.24+.72*max(0.,n.y)+.29*abs(n.z);
        float pulse=.78+.22*sin(t*2.12+phase+grainUv.y*7.);
        float cut=tissueColor.z*(.3+band*.88)*pulse;
        float lacquer=tissueColor.x;
        #ifdef RESIN
          float bubbles=1.-smoothstep(.07,.26,length(fract(g*.89)-.5));
          cut+=detail*bubbles*smoothstep(.45,.72,flake)*lacquer*1.04;
          cut+=rim*.13*lacquer;
          lacquer*=.63+.6*layer;
        #elif defined(SLICK)
          cut*=1.37;
          wet+=pow(.5+.5*sin(7.2*reflect(-eye,n).y+1.37),15.)*.5;
        #elif defined(CINDER)
          cut*=1.16+.68*sin(t*4.+pos.y);
        #endif
        vec3 c=vec3(0.);
        #if !BASIN && !KILN
          ${livingSurface}
        #endif
        if(mineral>.5) {
          // Match the emerald cleavages on the articulated hosts. The same
          // density and reveal test above clips even the brightest summit.
          float h=clamp(grainUv.y,0.,1.);
          float silk=mix(.5,noise2(grainUv*vec2(42.,4.)),detail);
          vec3 ray=reflect(-eye,n);
          float sky=smoothstep(.27,.86,ray.y);
          float slit=smoothstep(.73,.89,dot(ray,normalize(vec3(-.64,.68,.31))));
          float sheen=smoothstep(.16,.92,h);
          c=tissueColor*(.52+.44*layer+.51*silk)*light;
          c+=sheen*vec3(.009,.093,.069)*(.23+.73*band);
          c+=sheen*vec3(.16,.34,.33)*(rim*.61+sky*(.08+.31*silk));
          c+=vec3(.46,.57,.53)*slit*(.12+.88*smoothstep(.45,.93,h))*(.6+.69*silk);
          c+=tint*(1.-sheen)*.04*pulse;
        }
        #if BASIN
          ${iridescence}
        #elif KILN
          ${firedSurface}

        #endif
        #if !IN_AIR
          float under=.13+.87*smoothstep(.02,5.47,pos.y);
          float polish=pow(max(.0,dot(normalize(eye+graze),n)),38.);
          float flakes=max(0.,fine.b-.31)*scaleMap.g;
          c*=under*(.54+.59*wrap)*(.36+.52*scaleMap.g+.41*fine.a+.37*fine.g);
          c+=pow(fine.b,4.)*vec3(.581,.489,.387)*(.4+polish)*under;
          c+=vec3(.659,.579,.476)*polish*(.23+.32*scaleMap.a+.36*flakes);
        #else
          c*=.46+.54*smoothstep(0.,7.,pos.y);
        #endif
        c+=max(0.,recoil.z)*vec3(.28,.12,.062);
        c*=1.-.83*recoil.w;
        gl_FragColor=vec4(mix(vec3(.012,.045,.057)+c*.08,c,strength),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new T.InstancedMesh(geo, material, capacity);
  mesh.name = 'tissue-' + row.id;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  const pose = new T.Object3D();
  return {
    mesh,
    place(
      x: number,
      y: number,
      z: number,
      rx: number,
      h: number,
      rz: number,
      angle: number,
      light: number,
      phase: number,
      elevation: number,
    ) {
      pose.position.set(x, elevation + y, z);
      pose.scale.set(rx, h, rz);
      pose.rotation.y = angle;
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count, pose.matrix);
      motion.setXYZ(mesh.count++, light, phase, elevation);
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      uploadInstances(motion, mesh.count);
      uploadInstances(mesh.instanceMatrix, mesh.count);
    },
  };
}
// Sample the same moving lobes used by the Host. A ray inside the local box
// integrates density along its length, including when the camera is in fog.
function cloud(row: Species, grade: MasterGrade, surface?: RiftSurface) {
  const w = 72,
    h = 48,
    channels = surface ? 2 : 1,
    data = new Uint8Array(w * h * channels);
  // Cache the bed in the density texture's spare channel. The lobes move
  // within a fixed rect, so ray marching still costs one fetch per step.
  const heights = surface && new Float32Array(w * h);
  const floor = (x: number, z: number) => surface ? groundHeight(surface, x, z) : 0;
  const texture = new T.DataTexture(data, w, h, surface ? T.RGFormat : T.RedFormat);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  const u = {
    ...pigment(row),
    field: { value: texture },
    lo: { value: new T.Vector3() },
    span: { value: new T.Vector3() },
    plumeHeight: { value: row.id === 'Cinder' ? 35 : row.id === 'Veil' ? 58 : 46 },
  };
  const body = tissue(row, grade, u, u);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: u,
    defines: { BASIN: Number(basinSpecies(row)), KILN: Number(kilnSpecies(row)), [row.id.toUpperCase()]: 1 },
    vertexShader: `
      varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:
      grain +
      `
    uniform sampler2D field;
    uniform vec3 tint,lo,span;
    uniform float plumeHeight;
    uniform float t,strength;
    varying vec3 pos;
    void main(){
      vec3 d=normalize(pos-cameraPosition);
      vec3 a=(lo-cameraPosition)/d, b=(lo+span-cameraPosition)/d;
      vec3 nearP=min(a,b), farP=max(a,b);
      float start=max(0.,max(nearP.x,max(nearP.y,nearP.z)));
      float end=min(farP.x,min(farP.y,farP.z));
      if(end<=start)discard;
      float stepLen=(end-start)/18.;
      float dist=start+stepLen*hash(floor(gl_FragCoord.xy));
      float alpha=0.;
      vec3 rgb=vec3(0.);
      for(int i=0;i<18;i++){
        vec3 p=cameraPosition+dist*d;
        vec3 q=(p-lo)/span;
        vec2 sampleRG=texture2D(field,q.xz).rg;
        float density=sampleRG.r;
        ${surface ? `
        float bed=sampleRG.g*(span.y-plumeHeight);
        q.y=(p.y-lo.y-bed)/plumeHeight;
        p.y-=lo.y-3.+bed;` : ''}
        if(density>.018){
          vec2 wind=p.xz*.092;
          float profile;
          #ifdef BRUME
            wind+=vec2(sin(p.y*.23+t*.81),cos(p.y*.15-t*.53))*.61;
            profile=.52+.11*sin(p.x*.13+t);
          #elif defined(CINDER)
            wind+=vec2(.24*t,-.31*t)+vec2(sin(p.y*.26),cos(p.y*.24))*.86;
            profile=.38+.19*noise2(wind+t*.28);
          #else
            wind+=vec2(.09*t,-.08*t)+.29*sin(p.y*.17+t*.86+wind.y);
            profile=.48+.2*density-.12*sin(1.57*t);
          #endif
          float fold=noise2(wind+.12*t)+.48*noise2(wind*2.1+vec2(-p.y*.18,.31*t));
          float fleck=noise2(wind*4.+vec2(fold+t*.27,p.y*.13));
          float plume=1.-smoothstep(.07,.54,abs(q.y-profile)+.16*(.6-density));
          float low=.4*(1.-smoothstep(.04,.24,q.y));
          float edge=smoothstep(0.,.13,q.y)*(1.-smoothstep(.89,1.,q.y));
          float smoke=(plume+low)*edge*sqrt(density)*smoothstep(.14,1.26,fold+.26*fleck);
          #if KILN
            #ifdef BRUME
              float h=q.y;
              vec2 axis=q.xz-.5-vec2(.084*sin(7.*h+t),.069*cos(8.*h-t));
              float sweep=atan(axis.x,axis.y)+h*9.12-t*2.2;
              float cyclone=abs(length(axis)-.063-.27*h+.034*cos(3.*sweep));
              float wrap=1.-smoothstep(.003,.092+.14*h,cyclone);
              float curl=.56+.44*sin(3.*sweep+p.y*.38);
              smoke=smoke*.43+wrap*(.63+.72*curl)*edge*density;
            #elif defined(CINDER)
              smoke*=.47+.42*low;
            #else
              smoke*=.86+.42*fold;
            #endif
          #endif
          #ifdef VEIL
            vec2 billow=q.xz-.5-vec2(.137*sin(q.y*6.7+t*.61),.086*cos(q.y*7.-t*.72));
            float lobe=1.-smoothstep(.04,.29+.18*q.y,length(billow)+.13*(fleck-.41));
            smoke*=.19+1.11*lobe;
          #endif
          #ifdef BRUME
            smoke*=.52;
          #endif
          float opacity=(1.-exp(-smoke*stepLen*.064))*(1.-alpha);
          vec3 body=vec3(.012,.021,.026)+tint*(.044+.18*fold+.61*pow(fleck,6.))*(.34+q.y);
          #if BASIN
            #ifdef BRUME
              body=mix(vec3(.011,.073,.069),vec3(.21,.431,.346),fleck*fold);
              opacity*=.47;
            #elif defined(CINDER)
              body=vec3(.186,.027,.012)*(.68+.38*fold)+pow(fleck,8.)*vec3(.481,.162,.034);
              opacity*=.58;
            #else
              body=vec3(.098,.069,.198)*(.43+.51*fleck)+vec3(.297,.11,.193)*pow(fleck,5.);
              opacity*=.71;
            #endif
          #elif KILN && defined(BRUME)
            body+=vec3(.27,.183,.098)*(curl*.41+wrap*.73);
          #elif KILN && defined(VEIL)
            float lit=smoothstep(.29,1.13,fold+.13*fleck-.22*lobe);
            body=mix(vec3(.017,.032,.053),vec3(.18,.34,.43),lit*(.46+q.y*.54));
            body+=vec3(.091,.17,.23)*pow(fleck,4.)+vec3(.16,.082,.027)*low;
          #endif
          rgb+=opacity*body;
          alpha+=opacity;
        }
        dist+=stepLen;
      }
      if(alpha<.008)discard;
      #if KILN && defined(VEIL)
        float ratio=.54+.46*(1.-smoothstep(0.,23.,start));
      #elif defined(VEIL)
        float ratio=.31+.69*(1.-smoothstep(0.,23.,start));
      #else
        float ratio=.48+.32*(1.-smoothstep(0.,23.,start));
      #endif
      gl_FragColor=vec4(rgb/alpha,alpha*strength*ratio);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), material);
  mesh.name = 'mist-' + row.id;
  mesh.userData.densityEnvelope = true;
  const p = { x: 0, y: 0 };
  return {
    mesh,
    tissue: body.mesh,
    u,
    texture,
    recede(context: RiftDevRuntimeContext) {
      // The vapour itself has already gone. A fading shell can only lose
      // pixels from the last live density mask, including behind occluders.
      for (let i = 0; i < w * h; i++) {
        const k = i * channels;
        if (!data[k]) continue;
        p.x = u.lo.value.x + (((i % w) + 0.5) * u.span.value.x) / w;
        p.y = u.lo.value.z + ((Math.floor(i / w) + 0.5) * u.span.value.z) / h;
        data[k] = Math.min(data[k]!, Math.round(255 * coverage(context.visibilityAt(p))));
      }
      texture.needsUpdate = true;
    },
    update(
      frame: Readonly<VolumePresenceFrame>,
      player: Position,
      context: RiftDevRuntimeContext,
      time: number,
      held: boolean,
    ) {
      const r = frame.rect;
      const lo = u.lo.value, span = u.span.value;
      if (lo.x !== r.x || lo.z !== r.y || span.x !== r.w || span.z !== r.h) {
        let min = 0, max = 0;
        if (heights) {
          min = Infinity; max = -Infinity;
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const y = floor(r.x + (i + .5) * r.w / w, r.y + (j + .5) * r.h / h);
            heights[i + j * w] = y;
            min = Math.min(min, y); max = Math.max(max, y);
          }
          const scale = 255 / Math.max(.001, max - min);
          for (let i = 0; i < heights.length; i++) data[i * channels + 1] = Math.round((heights[i]! - min) * scale);
        }
        lo.set(r.x, 3 + min, r.y);
        span.set(r.w, u.plumeHeight.value + max - min, r.h);
        mesh.position.copy(span).multiplyScalar(.5).add(lo);
        mesh.scale.copy(span);
      }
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
          const k = (i + j * w) * channels;
          data[k] = d > 0 ? Math.round(255 * d * coverage(context.visibilityAt(p))) : 0;
          if (data[k]) visible = true;
        }
      mesh.visible = visible;
      if (!visible) return;
      texture.needsUpdate = true;

      // Centre the main bell or plume on the actual moving lobes. The
      // separate fluid mask still determines every opening in the cloud.
      body.mesh.count = 0;
      if (row.id === 'Veil') {
        let x = 0,
          z = 0,
          rx = 0,
          rz = 0;
        const n = frame.partCount;
        for (let i = 0; i < n; i++) {
          const a = frame.parts[i]!;
          x += a.cx;
          z += a.cy;
          rx += a.rx;
          rz += a.ry;
        }
        body.place(x / n, 4, z / n, rx / n, 1, rz / n, 0, 1, 0, floor(x / n, z / n));
      } else if (row.id === 'Brume') {
        // The midpoint of the mist bank is a walkable gap. A plume needs
        // a real moving root on either side, even when the centre opens.
        const across = r.h > r.w;
        const kiln = kilnSpecies(row),
          basin = basinSpecies(row);
        for (let i = 0; i < frame.partCount; i++) {
          if (kiln && i !== 1 && i !== 2) continue;
          const a = frame.parts[i]!;
          const half = kiln && i === 2,
            dir = (across ? -Math.PI / 2 : 0) + (i % 2) * Math.PI;
          const lift = kiln ? 4 : basin ? 4 + i : 5 + 11 * (i === 3 ? 1.36 : i);
          const size = half ? 0.56 : 1;
          body.place(
            a.cx,
            lift,
            a.cy,
            (across ? a.ry : a.rx) * size,
            size,
            (across ? a.rx : a.ry) * size,
            dir,
            1,
            i * 2.61,
            floor(a.cx, a.cy),
          );
        }
      } else {
        for (let i = 0; i < frame.partCount; i++) {
          const a = frame.parts[i]!;
          body.place(a.cx, 4, a.cy, a.rx, 1, a.ry, -a.angle, 1, i * 2.61, floor(a.cx, a.cy));
        }
      }

      body.flush();
      return inside;
    },
  };
}
// Shared boundaries use the same world-space displacement. Only exposed
// margins recede, so a destroyed nucleus leaves an actual break in the film.
function mat(row: Species, grade: MasterGrade, bed?: ReturnType<typeof bedMap>) {
  const u = pigment(row);
  const body = tissue(row, grade, u);
  const segments = bed ? 16 : 14;
  const geo = new T.PlaneGeometry(32, 32, segments, segments).rotateX(-Math.PI / 2);
  const border = new T.InstancedBufferAttribute(new Float32Array(MAX_TILES * 4), 4);
  const diagonal = new T.InstancedBufferAttribute(new Float32Array(MAX_TILES * 4), 4);
  const transmission = new T.InstancedBufferAttribute(new Float32Array(MAX_TILES), 1);
  geo.setAttribute('border', border);
  geo.setAttribute('diagonal', diagonal);
  geo.setAttribute('transmission', transmission);
  const material = new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...u, ...bed },
    fog: true,
    side: T.DoubleSide,
    defines: { BASIN: Number(basinSpecies(row)), KILN: Number(kilnSpecies(row)), [row.id.toUpperCase()]: 1 },
    vertexShader:
      grain +
      `
      #include <fog_pars_vertex>
      ${bed ? bedShader : ''}
      attribute vec4 border, diagonal;
      attribute float transmission;
      uniform float t,strength;
      varying vec3 pos;
      varying float wet,reveal;
      void main(){
        reveal=transmission;
        pos=(instanceMatrix*vec4(position,1.)).xyz;
        // Distance to the nearest missing neighbour, including inside
        // corners. The edge vertices of adjacent tiles get identical heights.
        vec4 edge=vec4(position.xz,-position.xz)+16.;
        vec4 b=edge+border*32.;
        float rim=min(min(b.x,b.y),min(b.z,b.w));
        vec4 corner=sqrt(edge.xzxz*edge.xzxz+edge.yyww*edge.yyww)+diagonal*32.;
        rim=min(rim,min(min(corner.x,corner.y),min(corner.z,corner.w)));
        // Round exposed convex corners without detaching the shared edge.
        vec2 nearest=min(b.xy,b.zw);
        rim=min(rim,9.6-length(max(9.6-nearest,0.)));
        vec2 flow=pos.xz*.1;
        float clump=noise2(flow+.19*sin(t+flow.x));
        float rope=noise2(flow*2.43+clump+.14*t);
        float lobe=noise2(flow*1.63+clump);
        wet=smoothstep(-.3,5.2,rim+rope*5.3+lobe*4.9-6.23)*smoothstep(0.,2.4,rim);
        #if BASIN
          // Fray the fringe inside the live host tiles. All neighbours
          // evaluate noise at the same world coordinates, including corners.
          float cuts=noise2(1.78*flow+clump)*2.73 + noise2(.89*flow.yx+1.9)*1.52;
          wet=smoothstep(-.16,5.1,rim-cuts+.81+.64*rope)*smoothstep(.0,1.14,rim);
        #endif
        #ifdef RESIN
          float h=.64+pow(clump,2.)*2.76+.67*rope;
        #elif defined(MOSS)
          float h=.74+.9*clump+rope*1.61;
        #else
          float h=.58+.43*clump+rope*.81;
        #endif
        pos.y=.064+strength*h*.61*wet*wet${bed ? '+underfoot(pos.xz)' : ''};
        vec4 mvPosition=viewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:
      grain +
      `
      #include <fog_pars_fragment>
      uniform vec3 tint;
      uniform sampler2D grainMap;
      uniform float t,strength;
      varying vec3 pos;
      varying float wet,reveal;
      void main(){
        vec3 eye=normalize(cameraPosition-pos);
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        float atDistance=smoothstep(.4,3.9,length(fwidth(pos.xz)));
        ${dissolve}
        vec2 flow=pos.xz*.134;
        float bulge=noise2(flow*.76+t*.093);
        vec2 uv=flow+.61*vec2(bulge,noise2(flow*.71-.11*t));
        float fleck=noise2(uv*17.);
        vec4 skin=texture2D(grainMap,pos.xz*.063+uv*.018);
        vec4 grit=texture2D(grainMap,pos.xz*.161+uv*.021);
        #if BASIN
          float margin=.12+.38*fleck+.24*noise2(pos.xz*.39);
          if(wet<margin)discard;
        #else
          if(wet<.063+.28*fleck+.18*noise2(uv*2.31))discard;
        #endif
        float scar=noise2(uv*1.61+bulge);
        float grainMix=mix(noise2(uv*7.1+scar),.5,atDistance);
        float strands=noise2(uv*vec2(12.,1.6)+bulge*3.);
        float split=1.-smoothstep(.002,.054,abs(scar+grainMix*.082-.55));
        float glint=pow(abs(dot(reflect(-eye,n),normalize(vec3(.39,.62,-.42)))),22.);
        float sheen=pow(1.-min(1.,abs(dot(n,eye))),3.);
        float tide=.6+.37*sin(bulge*14.+t*1.25);
        vec3 c=vec3(.009,.015,.018);
        #ifdef RESIN
          float meniscus=1.-smoothstep(.013,.11,abs(scar-.68));
          c+=tint*(.13*bulge+.12*scar*scar+tide*(.14*split+.27*meniscus));
          glint+=.26*meniscus*grainMix;
        #elif defined(MOSS)
          float curl=.5+.5*sin(scar*27.+grainMix*1.5+t*.37);
          c+=tint*(.032+.11*strands+.12*pow(curl,4.)+.08*tide*split);
          glint*=.37;
        #else
          float cut=1.-smoothstep(.01,.06,abs(strands-.48));
          c+=tint*(.025+.057*scar+.34*split+.15*cut*tide);
          glint+=.095*pow(.5+.5*sin(12.*reflect(-eye,n).y+bulge*5.),3.);
        #endif
        #if BASIN
          c+=mix(vec3(.039,.006,.014),vec3(.173,.069,.077),bulge*scar);
          float fibre=abs(.5-noise2(flow*2.77+vec2(.59*strands,1.11*bulge)));
          float ridge=1.-smoothstep(.007,.052+min(.076,fwidth(fibre)),fibre);
          c+=tint*(.051*pow(grainMix,3.)+.09*ridge*ridge+.11*split*tide);
          c+=vec3(.047,.023,.021)*glint;
          c+=mix(tint,vec3(.46,.31,.27),.39)*.31*(1.-wet)*fleck;
          grainMix=.11+.72*grainMix;
        #elif KILN
          c+=mix(vec3(.012,.009,.012),vec3(.215,.045,.014),bulge*scar);
          c+=vec3(.118,.073,.047)*pow(grainMix,4.);
        #endif
        float veins=1.-smoothstep(.013,.074,abs(.48-noise2(uv*vec2(2.17,4.61)+.27*grainMix)));
        c*=.123+.43*grainMix*grainMix+.136*fleck;
        c+=tint*.084*veins*(.26+.74*grainMix);
        c+=vec3(.31,.37,.34)*(.19*glint+.047*sheen)*(.21+grainMix);
        c=mix(c*.46+tint*.051*split,c,wet);
        float groove=skin.r*(.36+skin.g);
        float nodule=smoothstep(.32,.85,skin.b+grit.b*.32);
        c=c*(.16+.67*skin.g+.32*grit.a)+tint*.063*groove;
        c+=vec3(.149,.084,.041)*nodule*(.13+grit.g);
        c+=vec3(.227,.157,.084)*pow(grit.b,4.)*(.51+.43*skin.g);
        c+=tint*.12*(1.-smoothstep(.04,.43,wet))*(.36+.64*strands);
        gl_FragColor=vec4(mix(vec3(.016,.042,.051)+c*.14,c,strength),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new T.InstancedMesh(geo, material, MAX_TILES);
  mesh.name = 'paint-' + row.id;
  for (const attribute of [mesh.instanceMatrix, border, diagonal, transmission])
    attribute.setUsage(T.DynamicDrawUsage);
  // Both batches use world-space matrices. Include a whole extra half-tile
  // around each visible tile for bending, recoil and the final collapse.
  const envelope = new T.Box3();
  const tileCenter = new T.Vector3();
  const intersectsFrustum = (frustum: T.Frustum) => frustum.intersectsBox(envelope);
  for (const batch of [mesh, body.mesh]) {
    batch.frustumCulled = true;
    Object.assign(batch, { intersectsFrustum });
  }
  const mx = new T.Matrix4();
  const last = { x: 0, y: 0 };
  return {
    mesh,
    tissue: body.mesh,
    u,
    recede(context: RiftDevRuntimeContext) {
      const opacity = body.mesh.geometry.getAttribute('motion');
      for (let i = 0; i < body.mesh.count; i++) {
        body.mesh.getMatrixAt(i, mx);
        last.x = mx.elements[12];
        last.y = mx.elements[14];
        opacity.setX(i, Math.min(opacity.getX(i), coverage(context.visibilityAt(last))));
      }
      opacity.needsUpdate = true;
    },
    update(tiles: Position[], player: Position, context: RiftDevRuntimeContext, time: number, held: boolean) {
      let inside = false;
      envelope.makeEmpty();
      u.t.value = time;
      u.strength.value = held ? 0.2 : 1;
      mesh.count = body.mesh.count = 0;
      for (const tile of tiles) {
        const amount = coverage(context.visibilityAt(tile));
        if (!amount) continue;
        const { x, y } = tile;
        const floorAt = context.crystal?.floorAt;
        envelope.expandByPoint(tileCenter.set(x, floorAt?.(x, y) ?? 0, y));
        if (Math.abs(player.x - x) <= 16 && Math.abs(player.y - y) <= 16) inside = true;
        let west = 0,
          north = 0,
          east = 0,
          south = 0;
        let nw = 0,
          ne = 0,
          sw = 0,
          se = 0;
        for (const neighbor of tiles) {
          if (neighbor.y === y) {
            if (neighbor.x === x - 32) west = 1;
            if (neighbor.x === x + 32) east = 1;
          } else if (neighbor.x === x) {
            if (neighbor.y === y - 32) north = 1;
            if (neighbor.y === y + 32) south = 1;
          } else if (neighbor.x === x - 32) {
            if (neighbor.y === y - 32) nw = 1;
            if (neighbor.y === y + 32) sw = 1;
          } else if (neighbor.x === x + 32) {
            if (neighbor.y === y - 32) ne = 1;
            if (neighbor.y === y + 32) se = 1;
          }
        }
        transmission.setX(mesh.count, amount);
        border.setXYZW(mesh.count, west, north, east, south);
        diagonal.setXYZW(mesh.count, nw, ne, sw, se);
        mesh.setMatrixAt(mesh.count++, mx.makeTranslation(x, 0, y));

        // Alternate low, sparse stretches with taller tufts along the flow.
        // Sample only world space so a destroyed neighbour never moves a root.
        const seed = x * 771 + y;
        const roll = dustHash(seed) * Math.PI * 2;
        const band = Math.sin(x * 0.058 + y * 0.037 + 1.1 * Math.cos(y * 0.065));
        const vigour = 0.48 + 0.24 * band + 0.28 * dustHash(seed + 63);
        const count = Math.round(3 + (GROWTHS - 3) * vigour);
        for (let i = 0; i < count; i++) {
          const key = seed + i * 7;
          const a = roll + i * 2.4 + dustHash(key + 5) * 0.72;
          const reach = i === 0 ? 0.63 + dustHash(key + 1) * 2.77 : 5.29 + dustHash(key + 1) * 4.61;
          const px = x + Math.cos(a) * reach,
            pz = y + Math.sin(a) * reach;
          const turn = dustHash(key + 2) * 6.283;
          const az =
            row.id === 'Slick' ? -0.41 + 0.52 * Math.sin(px * 0.039 + pz * 0.052) + turn * 0.076 : turn;
          const size = i === 0 ? 0.76 + vigour * 0.52 : 0.42 + vigour * 0.29 + 0.17 * Math.sin(3.72 * i);
          const width = Math.min((16 - reach) / 8.8, size + dustHash(key + 3) * 0.18);
          const h = (held ? 0.28 : 1) * width * (0.47 + vigour * 0.39 + dustHash(key + 4) * 0.32);
          const phase = px * 0.13 + pz * 0.094 + turn * 0.18;
          body.place(px, 0.21, pz, width, h, width, az, amount, phase, floorAt?.(px, pz) ?? 0);
        }
      }
      mesh.visible = mesh.count > 0;
      envelope.expandByScalar(32);
      uploadInstances(mesh.instanceMatrix, mesh.count);
      uploadInstances(border, mesh.count);
      uploadInstances(diagonal, mesh.count);
      uploadInstances(transmission, mesh.count);
      body.flush();
      return inside;
    },
  };
}

export class Colonies {
  private readonly bed?: ReturnType<typeof bedMap>;
  private readonly detail = new Map<string, CreatureSelection>();
  private readonly mats = new Map<string, ReturnType<typeof mat>>();
  private readonly clouds = new Map<string, ReturnType<typeof cloud>>();
  private readonly events = new Map<string, RiftPresentationView['events'][number]>();
  private readonly bodies = new Map<string, ReturnType<typeof cloud> | ReturnType<typeof mat>>();
  constructor(
    scene: T.Scene,
    private readonly context: RiftDevRuntimeContext,
    private readonly family: CrystalPopulation,
    grade: MasterGrade = 'medium',
    automaticDetail = true,
  ) {
    const surface = context.crystal?.surface;
    for (const [id, row] of Object.entries(family)) {
      if (row.kind === 'paint') {
        if (surface && !this.bed) this.bed = bedMap(surface);
        const m = mat(row, grade, this.bed);
        this.mats.set(id, m);
        this.bodies.set(id, m);
        scene.add(m.mesh, m.tissue);
        if (automaticDetail) this.detail.set(id, new CreatureSelection(row.kind, m.tissue));
      } else if (row.kind === 'volume') {
        const m = cloud(row, grade, surface);
        this.clouds.set(id, m);
        this.bodies.set(id, m);
        scene.add(m.mesh, m.tissue);
        if (automaticDetail) this.detail.set(id, new CreatureSelection(row.kind, m.tissue));
      }
    }
  }
  dispose() {
    this.bed?.levels.value.dispose();
    for (const m of this.clouds.values()) m.texture.dispose();
    if (this.bodies.size) tissueMap().dispose();
  }
  update(frame: RiftPresentationView, time: number, view?: CreatureView) {
    for (const event of frame.events ?? []) {
      if (event.kind !== 'player-hit' && this.bodies.has(event.id)) this.events.set(event.id, event);
    }
    for (const [id, m] of this.bodies) {
      const seen = m.tissue.visible && m.tissue.count > 0;
      m.mesh.visible = m.tissue.visible = false;
      const recoil = m.u.recoil.value.set(0, 0, 0, 0);
      const event = this.events.get(id);
      if (!event) continue;
      const age = (frame.elapsedMs - event.elapsedMs) * 0.001;
      const fatal = event.kind === 'enemy-death';
      const duration = fatal ? collapse(this.family[id]!.id) : 0.4;
      if (age < 0 || age >= duration) {
        this.events.delete(id);
        continue;
      }
      const kick = arc(age, 0, 0.062, 0.094, 0.245) - 0.38 * arc(age, 0.113, 0.198, 0.212, 0.383);
      const push = event.impact ?? event.direction;
      recoil.set(push.x, push.y, kick, fatal ? ease(age, 0, duration) : 0);
      if (fatal && seen) {
        m.u.t.value = time;
        m.u.strength.value = 0.49;
        m.recede(this.context);
        m.tissue.visible = true;
      }
    }
    const { hosts, range } = this.context.crystal!;
    const p = frame.player.position;
    for (const host of hosts.getSubjects()) {
      const id = host.id;
      if (this.events.get(id)?.kind === 'enemy-death') continue;
      const distance = Math.hypot(host.position.x - p.x, host.position.y - p.y);
      const detail = this.detail.get(id);
      if (distance > range() + 224) {
        detail?.reset();
        continue;
      }
      const held = !!hosts.getToolVisualControl(id);
      const volume = hosts.getVolumePresenceFrame(id);
      const inside = volume?.hasPresence
        ? this.clouds.get(id)?.update(volume, p, this.context, time, held)
        : this.mats.get(id)?.update(hosts.getColonyTiles(id), p, this.context, time, held);
      if (!detail) continue;
      const tissue = this.bodies.get(id)!.tissue;
      if (!tissue.visible) {
        detail.reset();
        continue;
      }
      detail.follow(
        view,
        view?.colony(tissue),
        distance,
        frame.elapsedMs,
        inside || held || this.events.has(id),
      );
    }
  }
}
