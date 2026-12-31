import * as T from 'three';
import { grain } from '../crystal/patina';
import type { Point } from '../cinder/craft';

const tide =
  grain +
  /*glsl*/ `
varying vec3 shoal;
varying vec2 sail;
uniform float flood,waterLevel;
float pinch(float x,float width) {
  float w=max(width,.54*fwidth(x));
  return (1.-smoothstep(w*.52,w*1.48,abs(x)))*width/w;
}
float sand(vec2 p) {
  float s=max(length(dFdx(p)),length(dFdy(p)));
  return (noise2(p)-.5)*(1.-smoothstep(.22,1.1,s));
}
float tideLine(vec2 p){
  vec2 q=vec2(noise2(p*.68),noise2(p*.94-27.1));
  p+=q*1.46;
  return noise2(p)*.58+noise2(2.39*p+.62*q)*.26+.113*noise2(5.4*p)+.047*noise2(13.6*p);
}
float glint(vec2 p){
  vec2 w=p+vec2(.59,-.33)*flood;
  vec2 t=vec2(w.x-w.y*.7,w.y+w.x*.6)*.082;
  vec2 off=vec2(noise2(t-1.8),noise2(t+19.13));
  float lines=abs(noise2(t+off*1.6)-.5);
  return (1.-smoothstep(.01,.068,lines))*(.44+.56*noise2(p*.066));
}`;

const mud = /*glsl*/ `
vec2 p=shoal.xz + shoal.y*vec2(.61,-1.18);
vec2 q=vec2(.019*p.x+.011*p.y,.029*p.y-.013*p.x);
float m=tideLine(q*.84+.21*vec2(noise2(q.yx*1.4),noise2(q+17.9)));
float grit=sand(p*1.9)+sand(p*4.5);
float furrow=sand(q*vec2(6.,12.)+m*6.)+.38*sand(q*vec2(9.,43.)+m*8.);
float base=m+furrow*.094+.018*grit;
float low=m+grit*.007+furrow*.018;
float tideLevel=.375+.196*waterLevel;
float pool=1.-smoothstep(tideLevel-.017,tideLevel+.017,low);
float isBed=1.-smoothstep(.81,2.52,abs(shoal.y));
pool*=isBed;
float brow=smoothstep(.522,.56,base)*(1.-smoothstep(.601,.633,base));
float strata=pinch(base-.566,.006)+.62*pinch(base-.632,.005)+.36*pinch(base-.461,.006);
float dull=noise2(q*.38);
float glaze=clamp(.12+pool*.72+strata*.3+.09*grit+.21*dull,.04,1.);
float lift=( .31*furrow+.23*grit+.31*brow+.15*strata+base*3.47)*(1.-.97*pool)+pool*1.5;
vec3 mulberry=mix(vec3(.035,.009,.018),vec3(.217,.041,.059),clamp(.36+.48*furrow+.48*(m-.47)+grit*.21,0.,1.));
mulberry=mix(mulberry,vec3(.062,.033,.037),smoothstep(.53,.76,dull));
vec3 slate=mix(vec3(.039,.059,.068),vec3(.169,.212,.232),.32+.45*furrow+.39*grit);
vec3 tint=mix(mulberry,slate,clamp(.86*brow+.62*smoothstep(.67,.81,base),0.,1.));
tint=mix(tint,vec3(.379,.295,.223),.67*strata*(.61+grit*.5));
tint=mix(tint,mix(vec3(.025,.048,.041),vec3(.006,.012,.033),waterLevel),pool*.89);
tint=mix(tint,tint*vec3(1.21,1.19,1.11),1.-waterLevel);
tint+=.017*(1.-pool)*pinch(low-tideLevel-.018,.007);
tint*=mix(.46,.995,noise2(q*1.61));
tint*=.86+(.76*furrow+.64*grit)*(1.-pool)+.12*base;
tint+=glint(p)*vec3(.015,.027,.025)*(.3+.7*isBed);
diffuseColor.rgb*=max(vec3(.003),tint);`;

// Horizontal growth bands in the native rock expose successive deposits
// of warm, thin shell. Keep the toe the same colour as the tidal flat.
const reef = /*glsl*/ `
vec2 p=shoal.xz;
float y=shoal.y;
vec2 st=p*.084+y*vec2(.016,.061);
float grain0=tideLine(st*.77);
float salt=sand(p*2.1+vec2(y,-y));
float dot0=sand(p*.45+vec2(-.92*y,y*.83));
float layer=.126*y+grain0*1.94+.78*noise2(st*.41)+.027*salt+.14*dot0;
float rim=pinch(fract(layer)-.5,.059);
float layer2=pinch(fract(layer*3.1)-.52,.076);
float streak=pow(.5+.5*cos(layer*6.283),5.);
float fluted=sand(st*vec2(11.,1.7)+vec2(.71*y,.11*y));
float green=smoothstep(.31,.67,noise2(st.yx*.23)+.21*dot0);
float shell=mix(.12,.46,smoothstep(2.,22.,y));
vec3 russet=mix(vec3(.102,.029,.036),vec3(.259,.071,.063),grain0);
vec3 c=mix(russet,vec3(.14,.133,.104),.71*green);
float flare=.39*streak+.58*rim+.17*layer2+.21*cos(1.74*layer);
c=mix(c,vec3(.46,.33,.236),clamp(.54*shell+flare,0.,.97));
c*=.61+.67*fluted+.29*salt+.33*dot0+.16*grain0;
c=mix(vec3(.059,.027,.041),c,smoothstep(-2.,6.,y));
c+=glint(p+vec2(.32*y,y))*.032*vec3(.6,1.,.86);
float lift=2.3*grain0+.38*rim+.29*layer2+.21*salt+.31*fluted+.24*dot0;
float glaze=.17+.23*grain0+.24*rim+.12*streak;
diffuseColor.rgb*=max(vec3(.011,.006,.006),c);`;

const shell = /*glsl*/ `
vec2 s=shoal.xz+vec2(-.61,.83)*shoal.y;
s+=.46*vec2(sin(shoal.z*1.68),cos(shoal.x*1.06));
vec2 p=s*.097;
float salt=sand(s*2.36)+sand(shoal.xy*4.6+shoal.z*.41);
float algae=tideLine(.39*p);
float growth=noise2(1.74*p+algae);
float pock=sand(6.8*p);
float ribs=sand(sail*vec2(62.,2.)+algae*.94);
float iris=sand(sail*vec2(132.,4.6)+ribs*.38);
float groove=pinch(fract(5.27*algae+growth*.37)-.5,.042);
float rim=pinch(pock-.26,.052);
float glaze=clamp(.31+.68*(algae-.34)+.14*ribs-groove*.19-.27*pock,.06,.88);
float lift=algae*1.19+.34*pock+.21*salt+.26*ribs+.19*iris+.14*groove+.11*rim;
vec3 tint=diffuseColor.rgb;
float tideFade=smoothstep(21.,57.,shoal.y)*(1.-smoothstep(61.,153.,shoal.y));
tint+=vec3(.061,.029,.021)*tideFade*(.49+ribs+.51*algae);
tint*=max(.16,.99+.55*pock+.34*salt+.49*ribs+.54*iris+.49*(algae-.41)+.44*groove);
tint=mix(tint,tint*vec3(.31,.34,.34),smoothstep(.54,.81,algae+pock*.13)*.91);
tint*=1.-.59*smoothstep(.26,.41,pock)*smoothstep(.42,.67,growth);
tint+=.011*rim*vec3(.96,.88,.78);
tint+=glint(s)*vec3(.013,.027,.025)*(.12+.8*growth);
diffuseColor.rgb=tint;`;

const cable = /*glsl*/ `
vec2 s=shoal.xz+vec2(-.63,1.36)*shoal.y;
float grain0=sand(s*vec2(3.1,.26))+.53*sand(s*4.3);
float damp=noise2(.21*s);
float glaze=.27+.38*damp;
float lift=.22*grain0+.48*damp;
diffuseColor.rgb*=max(.1,.66+.51*damp+.61*grain0);
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.27,.49,.44),smoothstep(.56,.86,damp+grain0*.21));`;

// Surface gradient of a filtered height field. It is defined in world
// space even on rock that doesn't carry authored tangent frames.
const normal = /*glsl*/ `
vec3 dx=dFdx(-vViewPosition);
vec3 dy=dFdy(-vViewPosition);
vec3 cx=cross(dy,normal);
vec3 cy=cross(normal,dx);
float det=dot(dx,cx);
float span=max(length(dx),length(dy));
vec3 slopes=(cx*dFdx(lift)+cy*dFdy(lift))*sign(det);
float fade=1.-smoothstep(.32,2.6,span);
normal=normalize(normal-fade*slopes/max(abs(det),.00001)*.55);`;

export type Finish = 'bed' | 'bank' | 'ivory' | 'timber' | 'pearl';
export function nacre(kind: Finish, time: T.Uniform<number>, waterLevel=.32, shaped=false) {
  const water = kind === 'bed' || kind === 'bank';
  const m = new T.MeshStandardMaterial({
    vertexColors: !water,
    side: kind === 'bed' ? T.FrontSide : T.DoubleSide,
    roughness: 0.72,
    metalness: kind === 'timber' ? 0.21 : 0.064,
  });
  m.name = 'basin/' + kind;
  m.customProgramCacheKey = () => m.name + (shaped ? '/terrain' : '');
  m.onBeforeCompile = (s) => {
    s.uniforms.flood = time;
    s.uniforms.waterLevel=new T.Uniform(waterLevel);
    s.vertexShader =
      (shaped ? 'attribute float reliefHeight;\n' : '') + 'varying vec3 shoal;\nvarying vec2 sail;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 anch=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      anch=instanceMatrix*anch;
      #endif
      shoal=(modelMatrix*anch).xyz;
      ${shaped ? 'shoal.y=reliefHeight;' : ''}
      sail=uv;
      #include <project_vertex>`,
      );
    s.fragmentShader =
      tide +
      '\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' +
            (kind === 'bank' ? reef : water ? mud : kind === 'timber' ? cable : shell),
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-glaze*.56,.195,.91);',
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal);
    if (kind === 'bed')
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.a=1.-.93*pool-.039*glaze;',
      );
    if (kind === 'ivory' || kind === 'timber')
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        `
      #ifdef USE_FOG
        // Only the overhead wrecks keep their long aerial perspective.
        // The bed and eye-height reefs use the live fog, including at the verge.
        float h=smoothstep(43.,133.,shoal.y);
        vec3 beforeMist=gl_FragColor.rgb;
        #include <fog_fragment>
        float spanFog=length(vViewPosition);
        float saltFog=max(.0,spanFog-64.);
        float bankHaze=1.-exp(-saltFog*(${kind === 'timber' ? '.00036' : '.00151'}+.00000078*saltFog));
        vec3 waterLight=mix(vec3(.17,.283,.25),vec3(.06,.135,.132),h);
        vec3 aerial=mix(beforeMist,waterLight,bankHaze);
        aerial=mix(aerial,waterLight,smoothstep(869.,1463.,spanFog));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,aerial,h);
      #endif`,
      );
  };
  return m;
}

export function berth(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  mat: T.Material,
  id: string,
  p: Point = [0, 0, 0],
  scale = 1,
  yaw = 0,
  shadow = true,
) {
  const m = new T.Mesh(geometry, mat);
  m.name = 'basin/' + id;
  m.position.fromArray(p);
  m.scale.setScalar(scale);
  m.rotation.y = yaw;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  parent.add(m);
  return m;
}
