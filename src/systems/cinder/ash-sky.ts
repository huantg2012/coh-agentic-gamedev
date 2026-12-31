import * as T from 'three';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import { baseFieldFog } from '../crystal/field-fog';
import { setFieldLights } from '../crystal/field-light';
import { grain } from '../crystal/patina';
import { randomStream } from '../crystal/forest';

// The gap in the storm, the long ground shadows and the illuminated side of
// the ash columns all share this direction, even from the return road.
const west = 'normalize(vec3(1.,.418,-.42))';
export function lightKilns(scene: T.Scene, sun: T.DirectionalLight, hands?: T.Scene, grade?: PollutionGrade) {
  const ambient = new T.HemisphereLight();
  setFieldLights(sun, ambient, 'cinder-ridge', grade ?? 'medium');
  if (!grade) { // Original showroom key light.
    sun.color.set(0xffcf9c);
    sun.intensity = 2.54;
  }
  scene.add(ambient);
  if (hands) {
    const keys = hands.children.filter((item) => item instanceof T.DirectionalLight);
    const rim = keys[0];
    if (rim) {
      rim.color.set(0xffdeb2);
      rim.intensity = 3.88;
    }
    const overcast = hands.children.find((item) => item instanceof T.HemisphereLight);
    if (overcast) {
      overcast.color.set(0xdae0e7);
      overcast.groundColor.set(0xcd7555);
    }
  }
}

export function setAshLight(
  fog: T.FogExp2,
  sun: T.DirectionalLight,
  x: number,
  z: number,
  reach: number,
  edge: number,
) {
  sun.position.set(x + 233, 97.4, z - 97.86);
  sun.target.position.set(x, 0, z);
  baseFieldFog(fog, 'cinder-ridge', reach, edge);
}

const clouds =
  grain +
  /* glsl */ `
  varying vec3 ray;
  uniform float seconds, fringe,lift;
  float band(vec2 pos) {
    mat2 twist=mat2(1.86,1.01,-1.01,1.86);
    float value=0., k=.51;
    for(int i=0;i<6;i++) {
      value+=k*noise2(pos);
      pos=twist*pos+vec2(4.74,7.12);
      k*=.514;
    }
    return value;
  }
  void main() {
    vec3 d=normalize(ray);
    vec3 sun=${west};
    float u=max(.0,d.y);
    float forward=max(.0,dot(sun,d));
    float bloom=pow(forward,5.);
    float halo=pow(forward,37.);
    float core=pow(forward,1024.);
    vec2 uv=(d.xz+vec2(.024,-.01))/(.27+u);
    vec2 wind=vec2(seconds*.003,seconds*.008);
    vec2 p=mat2(1.07,-.63,.36,1.23)*uv;
    float base=band(p*1.55-wind);
    vec2 fold=p*3.+base*vec2(1.62,.7)+vec2(7.78,4.63);
    float edge=band(fold-wind*1.61);
    float seam=band(fold*2.9+vec2(edge*.7,base*.9)-wind*1.17);
    float detail=band(p*17.+vec2(edge,base)*2.-wind*3.4);
    float cloud=.43*base+.37*edge+.13*seam+.07*detail;
    cloud+=smoothstep(.11,.73,u)*.203-.057*bloom-.059*halo;
    float mask=smoothstep(.422,.54,cloud);
    float crest=1.-smoothstep(.42,.68,cloud);
    float broken=noise2(fold*2.-vec2(0.,seconds*.037));
    vec3 horizon=mix(vec3(.278,.227,.209),vec3(.711,.467,.307),bloom);
    vec3 sky=mix(vec3(.295,.308,.39),vec3(.051,.076,.127),smoothstep(.14,.81,u));
    sky+=vec3(.364,.276,.182)*bloom+vec3(.67,.415,.251)*halo+vec3(3.1,2.6,1.85)*core;
    vec3 cover=mix(vec3(.115,.133,.17),vec3(.026,.033,.053),smoothstep(.53,.84,cloud));
    cover*=.55+1.37*detail;
    cover+=vec3(.12,.143,.15)*crest+vec3(.48,.308,.207)*bloom*(.14+1.12*crest);
    cover+=vec3(.48,.394,.34)*halo*crest*broken;
    sky=mix(sky,cover,mask);
    float seamLight=smoothstep(.414,.452,cloud)*(1.-smoothstep(.452,.487,cloud));
    sky+=vec3(.84,.59,.366)*seamLight*(.09+.7*bloom)*(.28+seam);
    // A second, lower storm front hangs over the off-map works.
    float squall=band(d.xz*2.22-wind*1.6+14.3+vec2(0.,d.y*6.));
    float lip=.04+(squall-.26)*.35+.08*(1.-bloom);
    float torn=smoothstep(lip-.034,lip+.025,d.y+detail*.07);
    sky=mix(horizon*(.41+.49*squall),sky,torn);
    float veil=1.-smoothstep(-.11,.26+(.5-base)*.085,u);
    sky=mix(sky,horizon,veil*.86);
    sky*=1.-.6*fringe;
    sky=mix(vec3(.19,.119,.094),sky,smoothstep(-.17,.016,d.y));
    float rim=smoothstep(.0,.61,u)*(1.-smoothstep(.44,.83,u));
    float convection=band(uv*vec2(2.2,3.6)+vec2(-.018,.052)*seconds+seam*1.5);
    vec3 winter=sky*vec3(.63,.86,1.12);
    vec3 dusk=sky*vec3(1.11,.52,.23)+vec3(.15,.027,.005)*(1.-mask);
    vec3 fire=sky*vec3(.38,.077,.047)+vec3(.035,.003,.008);
    fire+=vec3(1.09,.124,.009)*(.3+1.3*rim)*smoothstep(.32,.68,convection)*(.3+1.7*seamLight+.53*bloom);
    fire+=vec3(.71,.047,.008)*pow(max(0.,1.-abs(d.y-.137)),8.)*(.51+detail);
    sky=mix(mix(winter,dusk,min(lift*2.,1.)),fire,max(0.,lift*2.-1.));
    gl_FragColor=vec4(sky,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function stormDeck(lift = 0) {
  const dome = new T.Mesh(
    new T.SphereGeometry(840, 40, 24),
    new T.ShaderMaterial({
      uniforms: { seconds: new T.Uniform(0), fringe: new T.Uniform(0), lift: new T.Uniform(lift) },
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 ray;
      void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w;}`,
      fragmentShader: clouds,
    }),
  );
  dome.name = 'kilns/storm';
  dome.frustumCulled = false;
  return dome;
}

// Runs in the linear colour pass, before the hand layer and the common film.
// The bright stripe follows a low slab of dusty air in world space. Its
// intersections with the player's sight ray are bounded by the real depth.
export const dustResolve =
  grain +
  /* glsl */ `
  uniform sampler2D layers;
  uniform float time,edge;
  uniform mat3 rotation;
  uniform vec3 eye;
  float dunes(vec3 p,float phase){
    vec2 skew=vec2(p.x*.023-.029*p.z+p.y*.021,p.y*.039+p.z*.023);
    skew-=vec2(.052,.208)*phase;
    float coarse=noise2(skew*.56);
    float ridge=noise2(skew*vec2(2.,3.71)+coarse*vec2(.7,1.83));
    return .59*coarse+.31*ridge+.1*noise2(skew*vec2(4.,11.)+ridge+phase*.13);
  }
  void main(){
    vec4 raw=texture2D(world,uv0);
    vec3 view=viewRay(uv0);
    vec3 ray=normalize(rotation*view);
    float dist=distanceAt(uv0);
    float sky=step(.99975*clipPlanes.y*length(view),dist);
    float exposed=dist/reach;
    float harm=clamp(.84*pressure+edge*.63,0.,1.);
    float light=pow(max(.0,dot(${west},ray)),9.);
    float raised=smoothstep(.006,.243,ray.y);
    float sustained=1.-sky;
    float extent=smoothstep(.43,1.6,exposed);
    vec3 source=raw.rgb;
    vec3 color=source;
    if(exposed>.38 && sky==0.){
      float width=(2.4+harm*8.)*(1.-raised*.65);
      float level=log2(width);
      vec2 s=texel*width;
      vec4 a=textureLod(layers,uv0+s*vec2(.53,.08),level);
      vec4 b=textureLod(layers,uv0-s*vec2(.47,-.13),level);
      color=mix(color,(a.rgb+b.rgb)/max(.001,a.a+b.a),
        min(1.,extent*(.73+harm*.26))*(1.-.67*raised)*smoothstep(.01,.15,a.a+b.a));
    }
    if(dist>17. && ray.y<.52){
      vec3 front=eye+ray*min(dist*.91,84.);
      vec3 back=eye+ray*min(184.,dist*.89);
      float first=dunes(front,time), second=dunes(back,time*.69+37.);
      float drift=smoothstep(.431,.776,.68*first+.32*second);
      float bank=(1.-smoothstep(2.,15.,abs(front.y-3.-first*4.)))*
        smoothstep(49.,118.,dist)*(1.-smoothstep(.018,.127,ray.y));
      float body=smoothstep(.0013,.052,dot(color,vec3(.25,.62,.13)));
      float veils=(.64+.36*drift)*(1.-smoothstep(.046,.333,ray.y));
      float stripe=pow(clamp(first,0.,1.),4.);
      float shafts=noise2(vec2(dot(front.xz,vec2(.411,.92))*.047+time*.028,first*.8));
      vec3 scatter=mix(vec3(.131,.093,.077),vec3(.288,.212,.166),drift);
      scatter=mix(scatter,vec3(.101,.051,.042),.83*harm);
      float air=sustained*extent*veils*(.29-.23*raised+harm*.29);
      color=mix(color,scatter,(air+.14*bank*drift)*(.28+.72*body));
      color+=vec3(.123,.084,.053)*bank*(drift*.36+stripe)*(.26+.74*body);
      color+=vec3(.083,.066,.049)*light*shafts*veils*sustained*body*extent*(1.-harm);
      color+=vec3(.047,.033,.027)*pow(second,6.)*extent*veils;
    }
    color*=1.-.41*harm*extent;
    float titan=titanCoverage(raw.a,eye.y+dist*ray.y);
    gl_FragColor=vec4(mix(color,source,.8*titan),raw.a);
  }`;

/** World-wrapped ash. Near flakes crawl sideways, coarse particles skip. */
export function looseAsh(seed: number,lift=0) {
  const rand = randomStream(seed ^ 0x161c6);
  const seeds = new Float32Array(3 * (1030+lift*2360));
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const wind = new T.Uniform(0),
    pressure = new T.Uniform(0);
  const mat = new T.ShaderMaterial({
    uniforms: { wind, pressure, lift: new T.Uniform(lift) },
    vertexShader: `uniform float wind,pressure,lift; varying vec4 flake; varying vec2 trail;
      void main(){
        float k=position.z;
        float glow=step(.976-lift*.43,fract(position.y*41.7));
        // Heavy flakes fall through a countercurrent of sparks. Only when
        // the hoists have inverted does the draft lift all of the cold ash.
        float rise=mix(-5.,10.+18.*lift,max(glow,smoothstep(.5,1.,lift)));
        vec3 flow=vec3(4.41,rise,14.21-lift*8.);
        vec3 span=vec3(327.,112.,327.);
        vec3 off=position*span+flow*(wind*(.43+position.y));
        vec3 p=mod(off-cameraPosition+span*.5,span)-span*.5;
        float h=mod(off.y+sin(wind*2.3+position.x*70.)*1.16,span.y);
        p.y=h-cameraPosition.y;
        vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((65.+k*62.+glow*(76.+62.*lift))/max(.1,-mv.z),1.,6.4);
        vec2 axis=(mat3(viewMatrix)*flow).xy;
        trail=vec2(-axis.y,axis.x)*glow/max(length(axis),1.);
        float alpha=smoothstep(18.,49.,-mv.z)*(1.-smoothstep(86.,156.,length(p)));
        alpha*=smoothstep(0.,8.,h)*(1.-smoothstep(93.,112.,h));
        flake=vec4(mix(vec3(.796,.655,.537),vec3(2.1,.47,.077),glow),alpha*(.16+.19*k+.20*glow+.17*pressure));
      }`,
    fragmentShader: `varying vec4 flake; varying vec2 trail;
      void main(){
        vec2 q=(2.*gl_PointCoord-1.)*vec2(1.,-1.);
        float side=dot(q,trail);
        gl_FragColor=vec4(flake.rgb,flake.a*(1.-smoothstep(.08,1.,dot(q,q)+2.8*side*side)));
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const cloud = new T.Points(g, mat);
  cloud.frustumCulled = false;
  cloud.name = 'kilns/crosswind';
  return {
    cloud,
    update(time: number, edge: number) {
      wind.value = time;
      pressure.value = edge;
    },
  };
}
