import * as T from 'three';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import { baseFieldFog } from '../crystal/field-fog';
import { setFieldLights } from '../crystal/field-light';
import { grain } from '../crystal/patina';
import { randomStream } from '../crystal/forest';

export function lightBasin(scene: T.Scene, sun: T.DirectionalLight, hands?: T.Scene, grade?: PollutionGrade) {
  const ambient = new T.HemisphereLight();
  setFieldLights(sun, ambient, 'ruptured-film', grade ?? 'medium');
  if (!grade) sun.color.set(0xfff2d9); // Original showroom key light.
  scene.add(ambient);
  if (hands) {
    const rim = hands.children.find((v) => v instanceof T.DirectionalLight);
    if (rim) {
      rim.color.set(0xe7fffa);
      rim.intensity = 3.5;
    }
    const sea = hands.children.find((v) => v instanceof T.HemisphereLight);
    if (sea) {
      sea.color.set(0xbad6dd);
      sea.groundColor.set(0xbd7978);
    }
  }
}

export function setTideLight(
  mist: T.FogExp2,
  sun: T.DirectionalLight,
  x: number,
  z: number,
  reach: number,
  edge: number,
) {
  sun.position.set(x + 130, 211, z + 37);
  sun.target.position.set(x, 0, z);
  baseFieldFog(mist, 'ruptured-film', reach, edge);
}

// Project a travelling surface above the entire basin, so the breaks in it
// have parallax against the stranded ships as well as the nearby ribs.
const sea =
  grain +
  /*glsl*/ `
varying vec3 sight;
uniform float seconds,waterPressure;
const mat2 turn=mat2(.8,.6,-.6,.8);
float swell(vec2 p){
  float n=noise2(p)*.53;
  p=turn*p*2.29;
  n+=.252*noise2(p);
  p=turn*p*2.31;
  n+=.128*noise2(p);
  return n+.09*noise2(turn*p*2.6);
}
void main(){
  vec3 ray=normalize(sight);
  float y=ray.y;
  vec3 seaLight=normalize(vec3(1.,.465,.076));
  float high=pow(max(dot(ray,seaLight),0.),8.);
  float light=pow(max(dot(ray,seaLight),0.),32.);
  vec2 point=(ray.xz/max(.046,y+.072)+cameraPosition.xz*.00127)*vec2(3.3,4.6);
  float t=seconds*.038;
  vec2 p=point+vec2(t,-t*.32);
  vec2 warp=vec2(swell(p*.86+t*.47),swell(p*.83-vec2(19.1,t*.61)));
  p+=warp*1.21;
  float field=swell(p+.45*warp);
  float fine=swell(p*3.53-t);
  float plate=field*.75+fine*.25;
  float slope=noise2(18.*p);
  float ridge=pow(max(0.,1.-abs(.597-plate)*6.7),4.);
  float flash=pow(max(0.,1.-abs(.648-.68*plate-.32*fine)*10.),3.);
  float crest=smoothstep(.464,.78,plate+.091*(slope-.5));
  vec3 deep=mix(vec3(.006,.017,.026),vec3(.029,.097,.089),smoothstep(.19,.57,plate));
  vec3 green=mix(deep,vec3(.128,.26,.224),crest*(.62+.37*high));
  green+=vec3(.102,.207,.19)*pow(crest,3.);
  green*=.60+.71*warp.x+.41*(fine-.47);
  float silver=(.6*ridge+flash)*(.12+.69*crest)*(.26+.85*high)*(.23+.77*slope);
  silver+=smoothstep(.64,.8,plate)*(.33+2.3*light);
  green+=silver*vec3(.85,1.16,1.);
  green+=vec3(.094,.185,.143)*(high*.7+light)*(.23+field);
  vec3 mist=mix(vec3(.14,.254,.237),vec3(.25,.41,.34),high);
  vec3 blue=mix(vec3(.006,.012,.044),vec3(.026,.148,.257),crest);
  blue+=vec3(.23,.51,.74)*silver+.15*vec3(.02,.11,.16)*warp.y;
  float wave=smoothstep(.29,.62,field+.27*fine);
  float shelf=mix(.29,.034,waterPressure)+.12*(wave-.6)+.043*warp.y;
  vec3 sky=mix(mist*1.51,green*1.79,smoothstep(.015,.52,y));
  // Warm light crosses the unbroken membrane. When it tears, the lower
  // lip picks up foam on the same moving surface, with the same parallax.
  sky+=vec3(.31,.145,.034)*high*(.4+crest+.25*ridge);
  vec3 surge=mix(vec3(.049,.09,.139),blue,smoothstep(shelf-.178,shelf+.063,y));
  surge+=vec3(.073,.23,.274)*pow(max(0.,1.-abs(y-shelf)),12.)*ridge;
  float lapping=4.*waterPressure*(1.-waterPressure);
  float seam=1.-smoothstep(.012,.13,abs(y-shelf));
  surge+=vec3(.047,.29,.27)*lapping*seam*(wave*.43+ridge+.78*flash);
  gl_FragColor=vec4(mix(sky,surge,waterPressure+.24*lapping),1.);
}`;

export function oversea(time: T.Uniform<number>,waterPressure=.5) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 36, 20),
    new T.ShaderMaterial({
      uniforms: { seconds: time,waterPressure:{value:waterPressure} },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 sight;
      void main(){sight=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
      fragmentShader: sea,
    }),
  );
  dome.name = 'basin/oversea';
  dome.frustumCulled = false;
  dome.renderOrder = 3;
  return dome;
}

export function spindrift(seed: number, time: T.Uniform<number>, flood: number) {
  const rng = randomStream(seed ^ 0x1ed23);
  const g = new T.BufferGeometry();
  const count = 480 + 1296 * flood;
  g.setAttribute('position', new T.Float32BufferAttribute(Float32Array.from({ length: 3 * count }, rng), 3));
  const m = new T.ShaderMaterial({
    uniforms: { seconds: time, flood: new T.Uniform(flood) },
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float seconds,flood; varying vec4 pearl; varying float stretch;
    void main(){
      vec3 cell=vec3(346.,119.,346.);
      float rise=sin(position.x*57.+seconds*1.29);
      // Salt spray is drawn back into the torn sea. Fade each drop out
      // before recycling it, including when the player looks straight up.
      float speed=(.44+position.y)*(3.2+18.*flood);
      vec3 off=position*cell+vec3(1.61,speed,.71)*seconds+vec3(2.2*rise,1.21*rise,cos(rise*2.)*2.);
      vec3 p=mod(off-cameraPosition+cell*.5,cell)-cell*.5;
      float h=mod(off.y,cell.y);
      p.y=h-cameraPosition.y;
      vec4 v=viewMatrix*vec4(p+cameraPosition,1.);
      gl_Position=projectionMatrix*v;
      stretch=flood*abs(viewMatrix[1].y);
      gl_PointSize=clamp((75.+115.*position.z+5.4*speed*stretch)/max(1.,-v.z),1.,7.);
      float fade=smoothstep(19.,47.,-v.z)*(1.-smoothstep(92.,164.,length(p)));
      fade*=smoothstep(0.,11.,h)*(1.-smoothstep(93.,119.,h));
      vec3 tint=mix(vec3(.46,.77,.68),vec3(.31,.74,1.12),flood);
      pearl=vec4(mix(tint,vec3(.78,.45,.41),step(.91,position.x)),(.37+.19*rise)*fade);
    }`,
    fragmentShader: `varying vec4 pearl; varying float stretch;
    void main(){
      vec2 p=(gl_PointCoord-.5)*2.;
      p.x*=1.+stretch*(1.05+.48*p.y);
      gl_FragColor=vec4(pearl.rgb,pearl.a*(1.-smoothstep(.17,1.,dot(p,p)))*(.86-.38*p.y));
    }`,
  });
  const cloud = new T.Points(g, m);
  cloud.frustumCulled = false;
  cloud.name = 'basin/spindrift';
  return { cloud };
}
