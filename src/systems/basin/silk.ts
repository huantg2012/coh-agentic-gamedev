import * as T from 'three';
import { grain } from '../crystal/patina';
import { Clay, type Point, mix, sin, cos } from '../cinder/craft';
import { wrack, rope } from './calcium';

const silk =
  grain +
  /*glsl*/ `
uniform float t,waterPressure;
varying vec2 st;
varying vec3 seaPoint;
varying vec3 lens;
vec2 dye(vec2 k) {return vec2(hash(k),hash(k+71.17));}
vec3 cells(vec2 p,float rag) {
  vec2 q=fract(p),id=floor(p);
  vec2 first=vec2(9.);
  float other=9.,size=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 m=vec2(float(i),float(j));
    vec2 c=dye(id+m);
    vec2 a=m-q+.5+rag*(c-.5);
    float r=dot(a,a);
    if(r<dot(first,first)){other=dot(first,first);first=a;size=hash(id+m+52.8);}
    else other=min(other,r);
  }
  float d=length(first);
  return vec3(d,sqrt(other)-d,size);
}
float thread(float d,float width){
  float span=max(width,.59*fwidth(d));
  return (1.-smoothstep(.25*span,1.42*span,abs(d)))*width/span;
}
void main(){
  vec2 uv=st;
  float height=min(uv.y,1.-uv.y);
  float lip=min(height,1.71*min(uv.x,1.-uv.x));
  vec2 p=uv*vec2(7.61,4.31)+vec2(seaPoint.y*.001,seaPoint.x*.003);
  vec2 twist=vec2(noise2(1.72*p),noise2(p*2.67+4.88));
  vec2 q=p+.41*(twist-.5);
  vec3 lobes=cells(q,.87);
  vec3 fine=cells(q*3.+twist*.32,.96);
  float band=lobes.y+.018*(twist.x-.5);
  float edge=1.-smoothstep(.0,.071,lip);
  float crumble=noise2(q*6.47);
  float paper=noise2(q*19.56);
  float vein=thread(band,.029)+.46*thread(band,.094);
  float little=thread(fine.y,.041);
  float tatter=smoothstep(.37,.98,lobes.z);
  float hole=lobes.x-min(.43,.01+.39*tatter)*step(.52,lobes.z);
  float pin=fine.x-.29*smoothstep(.69,.99,fine.z);
  float d=min(hole+.054*(crumble-.43),pin*.63+.01*(paper-.55));
  d+=.052*edge+.19*(.5-waterPressure);
  #ifdef SCRAPS
    d=min(d,.27-band+.17*(twist.y-.5));
  #endif
  float soft=max(.002,fwidth(d));
  if(d < -soft) discard;
  float line=thread(d,.023);
  float web=smoothstep(-soft,soft,d);
  float spot=length((uv-vec2(.482,.481))*vec2(1.65,1.28));
  float scatter=pow(max(.0,1.-spot),1.4)*(.67+.82*twist.x);
  float light=pow(max(0.,noise2(q*.69+twist*.24)),2.);
  float flow=sin(uv.x*73.+cos(uv.y*14.)*2.41+twist.x*5.);
  float strands=sin(q.x*23.+q.y*32.+twist.x*4.1+flow*.73)*.5+.5;
  float knots=clamp(.68*vein+edge*.91+little*.48,0.,1.);
  vec3 tissue=mix(vec3(.123,.027,.043),vec3(.692,.21,.165),.12+.42*light+.23*crumble);
  tissue+=vec3(.15,.056,.036)*(strands-.5)*.21;
  tissue+=vec3(.71,.299,.147)*scatter*(.71+.81*crumble+light);
  tissue*=.77+.34*paper+.09*flow;
  tissue=mix(tissue,vec3(.114,.024,.048),.79*knots);
  tissue+=vec3(.63,.26,.13)*line*(.21+.56*light);
  float distanceToEye=length(cameraPosition-seaPoint);
  float fog=1.-exp(-max(0.,distanceToEye-37.)*.00081);
  float alpha=.63+knots*.24+.16*edge;
  #ifdef SCRAPS
    tissue*=.42;
    alpha+=.07;
  #endif
  tissue=mix(tissue*vec3(.97,.96,1.12)+vec3(.13,.19,.16),tissue*vec3(.83,.33,.64)+vec3(.18,.003,.024)*knots,waterPressure);
  tissue+=vec3(.79,.063,.072)*waterPressure*line;
  vec3 c=mix(tissue,mix(vec3(.103,.189,.177),vec3(.061,.039,.079),waterPressure),fog);
  alpha*=.62+.38*waterPressure;
  gl_FragColor=vec4(c*lens,clamp(alpha,0.,.99)*web*(1.-smoothstep(633.,1310.,distanceToEye)));
}`;

export function veil(time: T.Uniform<number>, torn = false, pressure=.5) {
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    uniforms: { t: time, waterPressure: {value:pressure} },
    defines: torn ? { SCRAPS: 1 } : {},
    vertexShader: `uniform float t;
      varying vec2 st;
      varying vec3 seaPoint;
      varying vec3 lens;
      void main(){
        st=uv;
        vec3 p=position;
        float span=16.*uv.x*(1.-uv.x)*uv.y*(1.-uv.y);
        #ifdef SCRAPS
         span*=.11;
        #endif
        p.y+=sin(p.z*.053+t*.53+p.x*.061)*1.31*span;
        p.x+=cos(p.x*.022+t*.45)*.73*span;
        seaPoint=(modelMatrix*vec4(p,1.)).xyz;
        lens=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(seaPoint,1.);
      }`,
    fragmentShader: silk,
  });
  m.forceSinglePass = true;
  m.name = 'basin/' + (torn ? 'strands' : 'silk');
  return m;
}

export function span(
  g: Clay,
  hem: Clay,
  rng: () => number,
  a: Point,
  b: Point,
  sag: number,
  chord: number,
  bulge: number,
  hero = false,
) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2];
  const len = Math.max(0.001, Math.hypot(dx, dz)),
    phase = rng() * 6.28;
  const n = hero ? 72 : 31,
    h = hero ? 19 : 9;
  const surface = (u: number, v: number): Point => {
    const f = 4 * u * (1 - u),
      a0 = mix(a, b, u);
    const pull = (v * 0.91 + 0.38 * Math.sin(Math.PI * v)) * f;
    const shift = bulge * pull + f * (1.3 * sin(phase + u * 36 + v * 6) + 2.1 * sin(u * 10 - v * 3 + phase));
    const span = Math.pow(f, 0.82);
    a0[1] -= f * sag + chord * span * v;
    a0[1] += f * (sin(u * 17 + phase) * 0.029 * chord + sin(u * 44 - v * 2.36) * 1.27);
    a0[0] -= (dz / len) * shift;
    a0[2] += (dx / len) * shift;
    return a0;
  };
  let prev: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      row: number[] = [];
    for (let j = 0; j <= h; j++) {
      const v = j / h;
      const p = surface(u, v);
      row.push(g.point(p, hero ? 0xffefec : 0xdbb8bf, u, v));
      if (i && j) g.face(prev[j - 1]!, prev[j]!, row[j]!, row[j - 1]!);
    }
    prev = row;
    if (i) {
      const u0 = (i - 1) / n;
      for (const j of [0, 1])
        hem.rod(surface(u0, j), surface(u, j), hero ? 0.59 : 0.39, 0x9e5955, 4, 0.41, false);
      if (i % 4 === 1 && hero)
        rope(hem, surface(u0, 1), surface(Math.min(1, u + 0.071), 1), 3 + rng() * 10, 0.19, 0x694133, 6);
      if (rng() < 0.57) {
        const p = surface(u, 1);
        const height = Math.max(0, Math.min(p[1] - 54, (7 + 46 * rng() ** 3) * Math.min(1, len / 317)));
        if (height > 1) wrack(hem, rng, p, height, 0.45 + rng() ** 2 * 1.17, 0x6b423a, 7);
      }
    }
  }
}
export function lattice(g: Clay, rand: () => number, a: Point, b: Point, c: Point, scale = 1) {
  const n = 14;
  const phase = rand() * 5;
  let prev: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      row: number[] = [];
    for (let j = 0; j <= n; j++) {
      const v = j / n;
      const top = mix(a, b, u),
        tail = mix(a, c, u);
      top[1] -= u * (1 - u) * 2.37 * scale;
      const p = mix(top, tail, v);
      p[1] += sin(v * 3.14) * u * 2.2 * scale;
      p[0] += sin(v * 3.14) * u * cos(phase) * 0.61 * scale;
      row.push(g.point(p, 0xf6c9c7, u, v));
      if (i && j) g.face(prev[j - 1]!, prev[j]!, row[j]!, row[j - 1]!);
    }
    prev = row;
  }
}
