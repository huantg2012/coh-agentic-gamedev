import * as T from 'three';
import { hollowFog } from '../crystal/field-fog';
import { grain } from '../crystal/patina';

// A skin of dark upright seawater at the exact cut. Distance along the
// lip is continuous round every turn, including at the level of the eye.
export function sounding(time: T.Uniform<number>) {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), t: time },
    vertexShader: `varying vec2 cove;varying vec3 p;varying vec3 N;
   #include <fog_pars_vertex>
   void main(){
    cove=uv;p=(modelMatrix*vec4(position,1.)).xyz;N=normal;
    vec4 mvPosition=viewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }`,
    fragmentShader:
      grain +
      /*glsl*/ `
 #include <fog_pars_fragment>
 varying vec2 cove;
 varying vec3 p,N;
 uniform float t;
 float bubbles(vec2 q){
   vec2 k=floor(q);
   float r=hash(k+31.);
   vec2 a=vec2(hash(k),hash(k-1.83))*.71+.15;
   vec2 off=fract(q)-a;
   float d=length(off);
   float s=(.032+.057*r*r);
   float fade=max(.01,fwidth(d));
   float front=clamp(.34+5.*(-off.x+.36*off.y),0.,1.);
   float wet=1.-smoothstep(.0,fade*.62+.021,abs(d-.92*s));
   return wet*(.29+.62*front)*(1.-smoothstep(.09,.38,fade))*smoothstep(.41,.91,r);
 }
 void main(){
    vec3 view=normalize(cameraPosition-p);
    vec2 q=vec2(cove.x*.077,p.y*.016);
    vec2 k=q+vec2(.0,-.026*t);
    float f=noise2(k);
    float v=noise2(2.17*k+f*.86);
    float theta=noise2(5.53*k+v*.23);
    float swell=.61*f+.29*v+.1*theta;
    float curtain=noise2(vec2(p.x*.36+p.z*.47+v,p.y*.042-t*.076));
    float light=noise2(vec2(p.x*.11+p.z*.13+f,p.y*.02-t*.037));
    float l=pow(1.-abs(dot(normalize(N),view)),4.);
    float high=clamp(cove.y,0.,1.);
    float gleam=smoothstep(.39,.76,swell+.19*(light-.5));
    float hole=1.-smoothstep(.63,.86,swell);
    float downlight=smoothstep(.26,.93,high);
    vec3 col=mix(vec3(.0036,.002,.009),vec3(.011,.074,.068),gleam*downlight);
    col+=vec3(.016,.075,.07)*gleam*pow(theta,3.)+vec3(.007,.012,.014)*(1.-high);
    col*=.13+.87*hole;
    col*=.46+.78*curtain;
    col+=vec3(.011,.052,.044)*high*pow(curtain,3.)*light;
    float wash=1.-smoothstep(.43,.87,high);
    float rims=smoothstep(.28,.54,f)*smoothstep(.09,.62,v);
    col+=vec3(.027,.094,.071)*pow(theta,6.)*(.24+downlight)*rims;
    vec2 b=vec2(cove.x,p.y-3.51*t);
    b.x+=.45*sin(p.y*.28-cove.x*.14-t*.66);
    float flecks=bubbles(b*.48)+.45*bubbles(b*.91+vec2(.0,t*1.6));
    col+=vec3(.18,.52,.52)*flecks*(.16+.74*gleam)*(1.-.45*wash);
    float curl=noise2(cove*vec2(.64,2.)+t*.52);
    col+=vec3(.08,.17,.16)*pow(curl,4.)*smoothstep(.3,.71,v)*l;
    float edge=min(high,1.-high);
    float wave=noise2(q*vec2(.71,1.46));
    float stri=noise2(q*vec2(3.2,7.66)+swell+wave);
    float salt=noise2(q*vec2(19.16,51.18)+stri);
    float w=edge+(wave-.59)*.12+.14*(v-.48)+.06*(stri-.5)+.069*(salt-.47);
    vec3 nacre=mix(vec3(.045,.013,.024),vec3(.14,.052,.048),smoothstep(.16,.79,theta+.22*salt));
    nacre*=.38+.41*stri+.49*salt;
    float border=1.-smoothstep(.038,.064,w);
    nacre*=.43+.57*smoothstep(.0,.058,abs(w-.045));
    col=mix(col,nacre,border*.81);
    col+=vec3(.048,.063,.071)*l*(.3+.57*salt);
    col+=vec3(.02,.029,.024)*salt*pow(1.-clamp(edge*7.,0.,1.),2.);
    col*=.29+.71*smoothstep(.0,.13,edge);
    gl_FragColor=vec4(col,1.);
    ${hollowFog}
 }`,
  });
  mat.name = 'basin/sounding';
  return mat;
}
