import { cross, dot, sub, unit, type V3 } from '../../../docs/art/demos/purification-last-light/model.ts';
import { LAST_LIGHT_PLAYER_CAMERA, RIFT_PLAYER_PRESENTATION_SCALE } from '../../entities/player-last-light-math.ts';
import { resolveEnemyWorldAdaptation, type EnemyWorldColor } from '../../entities/form-renderers/d/world-adaptation.ts';
import type { JointFrame, JointSurface, StudyFamily } from './protocol.ts';

export type RenderMode='material'|'gray'|'markers';
export type StudyLighting='rift'|'haven';
export const STUDY_CAMERA={...LAST_LIGHT_PLAYER_CAMERA,scale:LAST_LIGHT_PLAYER_CAMERA.scale*RIFT_PLAYER_PRESENTATION_SCALE};
const back=unit(STUDY_CAMERA.direction),right=unit(cross([0,1,0],back)),up=unit(cross(back,right));
const W=STUDY_CAMERA.width,H=STUDY_CAMERA.height,N=W*H;
const clamp=(n:number,a=0,b=1):number=>Math.min(b,Math.max(a,n));
const mix=(a:EnemyWorldColor,b:EnemyWorldColor,t:number):V3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const frac=(n:number):number=>n-Math.floor(n);
const hash=(x:number,y:number,z:number):number=>frac(Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453);
const profiles={ 'gel-flow':resolveEnemyWorldAdaptation('gel-rafts')!, 'folded-slab':resolveEnemyWorldAdaptation('ash-strata')! };
if(!profiles['gel-flow']||!profiles['folded-slab'])throw new Error('Joint study requires the admitted world material profiles');
export function projectStudy(p:V3):V3{return [32+dot(p,right)*STUDY_CAMERA.scale,66-dot(p,up)*STUDY_CAMERA.scale,dot(p,back)];}

/** All pattern coordinates are immutable REFERENCE coordinates, never the
 * current vertex, screen pixel, frame counter, or a freshly sampled seed. */
export function sampleJointSurface(family:StudyFamily,surface:JointSurface,p:V3,mode:RenderMode,paletteOverride?:{dark:EnemyWorldColor;mid:EnemyWorldColor;light:EnemyWorldColor}):{color:V3;roughness:number;emission:number}{
  if(mode==='gray')return {color:[157,164,158],roughness:.95,emission:0};
  if(mode==='markers'){
    const cell=Math.floor(p[0]*9)+Math.floor(p[1]*9)+Math.floor(p[2]*9);
    const stripe=frac(p[1]*4)<.15;
    return {color:stripe?[210,128,71]:cell%2===0?[160,186,172]:[47,72,69],roughness:1,emission:0};
  }
  const grain=hash(Math.floor(p[0]*33),Math.floor(p[1]*33),Math.floor(p[2]*33));
  if(surface.kind==='human'){
    // Accepted A actor material values, retained here as an offline palette adapter.
    const base:Record<string,V3>={cloth:[70,57,42],iron:[83,86,84],steel:[116,121,119],bronze:[103,79,51],black:[12,17,19],lamp:[237,209,158],wood:[73,58,44]};
    const raw=base[surface.material??'cloth']??base.cloth!;
    const color=raw.map(v=>v*(surface.tint??1)*(.94+grain*.1)) as unknown as V3;
    if(surface.material==='lamp')return {color,roughness:.3,emission:.35};
    const amount=surface.infection??0,field=.22+.5*(.5+.5*Math.sin(p[1]*7+p[0]*5-p[2]*6));
    const take=clamp((amount-field)/.28);
    if(take===0)return {color,roughness:.9,emission:0};
    const adopted=sampleJointSurface(family,{kind:'body',part:'adopted'},p,mode,paletteOverride);
    return {color:mix(color,adopted.color,take),roughness:.9+(adopted.roughness-.9)*take,emission:0};
  }
  if(surface.kind==='tool')return surface.material==='cloth'
    ?{color:mix([49,40,28],[108,84,50],.25+grain*.25),roughness:.95,emission:0}
    :{color:mix([155,160,149],[204,206,188],.55+grain*.2),roughness:.43,emission:0};
  if(surface.kind==='pack')return {color:mix([49,40,28],[108,84,50],.25+grain*.35),roughness:.96,emission:0};
  if(surface.kind==='lamp')return {color:mix([115,92,48],[221,186,110],.45+grain*.4),roughness:.55,emission:.25};
  const palette=paletteOverride??profiles[family];
  if(family==='folded-slab'){
    // Uneven lamination is fixed to the original slab, so it rotates rigidly.
    const band=frac(p[1]*15+.16*Math.sin(p[0]*8)+.12*Math.sin(p[2]*11));
    const seam=surface.kind==='seam';
    const tone=band<.12?.05:band<.24?.76:.40+grain*.15;
    return {color:seam?mix(palette.dark,palette.mid,.15+grain*.25):mix(palette.dark,palette.light,tone),roughness:seam?.85:.94,emission:0};
  }
  // The cloudy inclusions belong to tissue. Wet broad highlights come from
  // posed normals below; no moving noise is used to impersonate liquid motion.
  const vein=Math.sin(p[0]*17+Math.sin(p[1]*8)*1.1+p[2]*9);
  const cloud=.5+.5*Math.sin(p[0]*7-p[1]*5+p[2]*11);
  const tone=clamp(.40+cloud*.22+grain*.08-(vein>.83?.21:0));
  return {color:mix(palette.dark,palette.light,tone),roughness:surface.kind==='seam'?.68:.32,emission:0};
}

export interface JointRender {rgba:Uint8ClampedArray;width:number;height:number;albedo:Uint8ClampedArray;normal:Uint8ClampedArray;roughSpec:Uint8ClampedArray;depth:Float32Array;coverage:number;toolCoverage:number;}
/** Local 64×80 CPU probe. Same visibility buffer drives every derived channel. */
export function renderJointFrame(frame:JointFrame,family:StudyFamily,mode:RenderMode,lighting:StudyLighting,lampEnabled=true,options?:{scale?:number;surface?:(s:JointSurface,p:V3)=>ReturnType<typeof sampleJointSurface>}):JointRender {
  const project=(p:V3):V3=>{const scale=options?.scale??STUDY_CAMERA.scale;return [32+dot(p,right)*scale,66-dot(p,up)*scale,dot(p,back)];};
  const depth=new Float32Array(N).fill(-Infinity),ids=new Int32Array(N).fill(-1);
  const bary=new Float32Array(N*2);
  for(let id=0;id<frame.model.triangles.length;id++){
    const t=frame.model.triangles[id]!,a=project(t.a),b=project(t.b),c=project(t.c);
    const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(det)<1e-8)continue;
    const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/det;
      const v=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/det,w=1-u-v;
      if(Math.min(u,v,w)<-1e-6)continue;
      const z=u*a[2]+v*b[2]+w*c[2],i=y*W+x;if(z<=depth[i]!)continue;
      depth[i]=z;ids[i]=id;bary[i*2]=u;bary[i*2+1]=v;
    }
  }
  const rgba=new Uint8ClampedArray(N*4),albedo=new Uint8ClampedArray(N*4),normal=new Uint8ClampedArray(N*4),roughSpec=new Uint8ClampedArray(N*4);
  const key=unit(lighting==='rift'?[-.7,1.5,1.0]:[-1.4,1.7,.9]);
  const half=unit([key[0]+back[0],key[1]+back[1],key[2]+back[2]]);
  const warmth:V3=lighting==='rift'?[.89,.96,1.07]:[1.12,1.03,.87];let coverage=0,toolCoverage=0;
  for(let i=0;i<N;i++){
    const id=ids[i]!;if(id<0)continue;coverage++;if(frame.surfaces[id]!.kind==='tool')toolCoverage++;
    const tri=frame.model.triangles[id]!,rest=frame.restTriangles[id]!;
    const u=bary[i*2]!,v=bary[i*2+1]!,w=1-u-v;
    const p:V3=[u*rest.a[0]+v*rest.b[0]+w*rest.c[0],u*rest.a[1]+v*rest.b[1]+w*rest.c[1],u*rest.a[2]+v*rest.b[2]+w*rest.c[2]];
    const surface=options?.surface?options.surface(frame.surfaces[id]!,p):sampleJointSurface(family,frame.surfaces[id]!,p,mode),n=tri.normal;
    const pos:V3=[u*tri.a[0]+v*tri.b[0]+w*tri.c[0],u*tri.a[1]+v*tri.b[1]+w*tri.c[1],u*tri.a[2]+v*tri.b[2]+w*tri.c[2]];
    const lampVector=sub(frame.anchors.lamp,pos),lampDistance=Math.hypot(...lampVector);
    const lamp=(lampEnabled?.10:0)*Math.max(0,dot(n,unit(lampVector)))/(1+lampDistance*lampDistance*7);
    const diffuse=.32+.67*Math.max(0,dot(n,key));
    const spec=(1-surface.roughness)*.30*Math.pow(Math.max(0,dot(n,half)),12);
    for(let k=0;k<3;k++){
      const o=i*4+k;albedo[o]=surface.color[k]!;normal[o]=127.5*(n[k]!+1);
      rgba[o]=mode==='markers'?surface.color[k]!:surface.color[k]!*(diffuse*warmth[k]!+lamp+(lampEnabled?surface.emission:0))+spec*180;
    }
    roughSpec[i*4]=surface.roughness*255;roughSpec[i*4+1]=(1-surface.roughness)*255;roughSpec[i*4+2]=(lampEnabled?surface.emission:0)*255;
    rgba[i*4+3]=albedo[i*4+3]=normal[i*4+3]=roughSpec[i*4+3]=255;
  }
  return {rgba,width:W,height:H,albedo,normal,roughSpec,depth,coverage,toolCoverage};
}
