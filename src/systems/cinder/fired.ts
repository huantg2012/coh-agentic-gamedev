import * as T from 'three';
import { grain } from '../crystal/patina';

const wear =
  grain +
  /* glsl */ `
  varying vec3 kilnP;
  varying vec2 kilnUV;
  float spanOf(vec2 p) {
    return max(length(dFdx(p)),length(dFdy(p)));
  }
  float tooth(vec2 p){
    return (noise2(p)-.5)*(1.-smoothstep(.26,1.03,spanOf(p)));
  }
  // The gap between adjacent cells describes the voids in dark slag and
  // the network of fine cracks in cooled porcelain.
  vec4 grit(vec2 p){
    vec2 id=floor(p), q=fract(p), edge=vec2(0.);
    float first=9.,next=9.;
    for(int i=-1;i<=1;i++){
      for(int j=-1;j<=1;j++){
        vec2 b=vec2(float(i),float(j));
        vec2 offset=q-(b+.12+.76*vec2(hash(id+b),hash(id+b+13.41)));
        float d=dot(offset,offset);
        if(d<first){next=first; first=d; edge=offset;}else next=min(next,d);
      }
    }
    return vec4(edge,sqrt(first),sqrt(next)-sqrt(first));
  }
`;

const sediment = /* glsl */ `
  // Two scales of wind sorting. Heavy iron sand interlocks with a narrow
  // strand of cold fly ash which breaks up across slopes.
  vec3 p=kilnP;
  vec2 bank=p.xz*mat2(.93,.37,-.37,.93);
  float dune=noise2(bank*vec2(.017,.009));
  float run=noise2(bank*.072+vec2(dune*2.,0.));
  float pit=tooth(bank*.194+p.y*.132);
  float flow=bank.x-.28*bank.y+14.6*sin(bank.y*.023+dune*3.13)+17.8*dune+3.2*run;
  float curl=noise2(vec2(flow*.184,bank.y*.021));
  float dust=tooth(vec2(flow*1.15,bank.y*.194+p.y*.23));
  float drift=sin(flow*.276+1.41*curl+run*.68)+.26*dust;
  vec2 st=p.xz+vec2(.624,-.817)*p.y;
  float clinker=tooth(st*.49);
  float coarse=tooth(st*1.53);
  float fine=tooth(st*4.17);
  float iron=smoothstep(.31,.78,dune*.69+run*.34+pit*.45+dust*.19);
  float ash=smoothstep(.42,.95,drift)*smoothstep(.41,.83,curl+pit*.37+dust*.18);
  float crest=smoothstep(.853,1.01,drift)*smoothstep(.12,.73,run+.38*coarse);
  float scour=smoothstep(.46,.82,1.-curl+.24*pit);
  vec3 powder=mix(vec3(.045,.032,.032),vec3(.324,.075,.029),iron);
  powder=mix(powder,vec3(.026,.023,.029),.64*scour);
  powder=mix(powder,vec3(.221,.188,.164),ash*.58);
  powder+=vec3(.126,.107,.094)*crest*.54;
  float wall=smoothstep(.49,3.,p.y);
  float fold=p.y*.341+6.7*dune-2.53*run+2.21*sin(flow*.079)+pit*.76;
  float band=sin(fold+.49*sin(2.*fold)+run*4.01);
  float lamina=tooth(vec2(fold*2.1+run*4.1,bank.y*.054));
  float snap=smoothstep(.69,.99,band+.44*lamina+.23*pit);
  float broken=smoothstep(.26,.83,noise2(bank*.018+vec2(.83,p.y*.028))+.33*pit);
  vec3 bankColor=mix(vec3(.036,.021,.021),vec3(.154,.047,.023),
    smoothstep(-.51,.79,.65*band+.71*pit+.77*dune-.42*run));
  bankColor=mix(bankColor,vec3(.37,.277,.219),snap*smoothstep(.43,.87,run+pit*.52)*.47*broken);
  bankColor=mix(mix(powder,vec3(.039,.026,.027),.37),bankColor,.28+.62*broken);
  bankColor*=1.+.49*lamina;
  vec3 ground=mix(powder,bankColor,wall);
  st+=vec2(noise2(st*1.18),noise2(st*1.35+.85))*.296;
  vec2 chips=mat2(1.931,.729,-.439,1.53)*st;
  float resolved=1.-smoothstep(.21,.894,spanOf(chips));
  vec4 bead=grit(chips);
  float fleck=hash(floor(chips-bead.xy))-.5;
  float gritDark=smoothstep(.017,.13,bead.w)*(1.-smoothstep(.16,.68,bead.z));
  float sampleGrit=(gritDark-.36)*resolved;
  float sand=tooth(st*8.21);
  float fineCrust=tooth(st*3.94+vec2(pit*.25,clinker*.21));
  ground*=clamp(.96+.54*clinker+1.05*coarse+.63*fine+.44*dust+.49*sampleGrit+
    resolved*fleck*.96+sand+fineCrust*.74,.13,2.21);
  ground+=vec3(.084,.074,.061)*smoothstep(.41,.59,fine+.49*coarse+.41*sand);
  vec4 slag=grit(vec2(flow*.051,bank.y*.046)+.22*vec2(run,dune));
  float hot=smoothstep(.42,.64,run+.45*pit+.27*dune+.34*kilnLift-.27);
  float line=(1.-smoothstep(.0,.035+.033*kilnLift,slag.w))*(.54+.57*run);
  float fissure=kilnLift*hot*(.055*scour+.068*iron+line*(.25+.65*kilnLift))*(1.-wall);
  ground=mix(ground,ground*vec3(.42,.47,.57),kilnLift*hot);
  diffuseColor.rgb*=ground*vec3(.73,.814,.94);
  float heightCue=.18*pit+.139*clinker+.057*coarse+.021*fine+.038*sampleGrit+
    .064*dust+.076*wall*lamina+.022*fineCrust+.033*sand;
  float glaze=clamp(.235+.27*scour-.24*clinker+.18*iron*scour-.25*ash,0.,.68);
`;

const wall = /* glsl */ `
  // Corrosion streaks follow gravity. Read the masonry in its local
  // cylinder UVs and reserve world coordinates for the broad ash bloom.
  vec2 q=kilnUV;
  vec2 local=q*vec2(4.3,2.81);
  float bloom=noise2(local*.072);
  float streaks=tooth(vec2(local.x*.97,local.y*.052)+vec2(.13*bloom,.46*bloom));
  vec2 p=kilnP.xz+vec2(.73,-.64)*kilnP.y;
  float salt=tooth(p*.083);
  float chip=tooth(local*.53);
  float soot=tooth(p*.024);
  float pits=tooth(local*1.43);
  q+=.013*vec2(salt+chip,pits+chip);
  q.x+=.5*mod(floor(q.y),2.);
  vec2 edge=.5-abs(fract(q)-.5);
  float span=spanOf(kilnUV)*.51;
  float seam=1.-smoothstep(.018,.055+span,min(edge.x*1.71,edge.y));
  float offset=hash(floor(q));
  float chisel=smoothstep(.73,.99,bloom+.48*chip+.48*streaks+.22*salt);
  float clear=1.-smoothstep(.22,.87,span);
  float course=(offset-.5)*clear;
  vec3 clay=mix(diffuseColor.rgb*vec3(.24,.36,.55),diffuseColor.rgb*vec3(.89,.91,.89),
    smoothstep(-.44,.44,soot+.53*salt+.19*course+.27*streaks));
  clay=mix(clay,vec3(.379,.291,.237),chisel*(.51+.34*course));
  clay*=.53+.41*bloom+.19*streaks+.164*chip;
  diffuseColor.rgb=clay*max(.22,1.+course*.41+chip*.61+pits*.78-.51*seam*clear);
  float heightCue=.28*course-.19*seam*clear+.15*chip+.28*salt+.061*pits;
  float glaze=.16+.27*offset;
`;

const finish = /* glsl */ `
  vec3 p=kilnP;
  vec2 st=vec2(p.x*.89+p.z*.47,p.y+p.z*.71-p.x*.32);
  float salt=tooth(st*.161);
  float crust=tooth(st*.57);
  float specks=tooth(st*2.76);
  float pores=tooth(st*7.3);
  float age=clamp(.96+salt*.76+crust*.52+specks*.57+pores*.54,.29,1.7);
  float glaze=clamp(.31+crust+.39*salt,.02,.91);
  float heightCue=salt*.087+crust*.133+specks*.048+pores*.022;
  #ifdef CRAQUELURE
    vec2 u=kilnUV*vec2(8.15,6.42)+vec2(salt,crust)*.23;
    float w=spanOf(u);
    vec4 split=grit(u);
    float fracture=(1.-smoothstep(.018,.048+w*.37,split.w))/(1.+w*5.);
    float worn=1.-smoothstep(.0,.10,min(kilnUV.x,1.-kilnUV.x));
    age+=.37*worn-.77*fracture;
    heightCue-=fracture*.084;
    glaze=.86-fracture*.67-crust*.25;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.241,.071,.022),fracture*.44);
  #endif
  diffuseColor.rgb*=age;
`;

// Cap grazing-angle slopes and let the relief fade beyond the hand lamp.
const slope = /* glsl */ `
  vec3 dpdx=dFdx(-vViewPosition), dpdy=dFdy(-vViewPosition);
  vec3 sx=cross(dpdy,normal), sy=cross(normal,dpdx);
  float det=dot(dpdx,sx);
  vec3 bump=(sx*dFdx(heightCue)+sy*dFdy(heightCue))*sign(det)/max(.000001,abs(det));
  float slopeWeight=(1.-smoothstep(74.,198.,length(vViewPosition)))*.67;
  normal=normalize(normal-slopeWeight*bump/(1.+length(bump)*.61));
`;

export type Finish = 'sediment' | 'brick' | 'porcelain' | 'iron' | 'kiln' | 'chips';
export function fired(kind: Finish, distant = false, lift=0, shaped=false) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: kind !== 'sediment' && kind !== 'chips',
    side: T.DoubleSide,
    roughness: kind === 'iron' ? 0.66 : 0.93,
    metalness: kind === 'iron' ? 0.47 : 0.03,
  });
  mat.name = 'Cinder/' + kind;
  mat.customProgramCacheKey = () => kind + ':' + Number(distant) + ':' + lift + (shaped ? '/terrain' : '');
  mat.onBeforeCompile = (s) => {
    s.uniforms.kilnLift=new T.Uniform(lift);
    // Three passes material.defines by reference after generating the key.
    // Changing it in place would miss the warmed program on the first kill.
    if (kind === 'porcelain') s.defines = { ...s.defines, CRAQUELURE: 1 };
    s.vertexShader =
      (shaped ? 'attribute float reliefHeight;\n' : '') + 'varying vec3 kilnP;\nvarying vec2 kilnUV;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 anchor=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        anchor=instanceMatrix*anchor;
      #endif
      kilnP=(modelMatrix*anchor).xyz;
      ${shaped ? 'kilnP.y=reliefHeight;' : ''}
      kilnUV=uv;
      #include <project_vertex>`,
      );
    s.fragmentShader =
      'uniform float kilnLift;\n' + wear +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' + (kind === 'sediment' ? sediment : kind === 'brick' ? wall : finish),
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-glaze*.48,.32,.97);',
        )
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + slope);
    if(kind==='sediment') s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.93,.083,.014)*fissure*(.44+.66*curl+.36*pit);
    `);
    if (distant)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        `
      #ifdef USE_FOG
        float hazeT=1.-exp(-max(0.,vFogDepth-51.)*.00179);
        float cold=smoothstep(42.,267.,kilnP.y);
        vec3 horizon=mix(vec3(.232,.18,.165),vec3(.108,.115,.143),cold);
        float fade=smoothstep(717.,925.,vFogDepth);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,horizon,hazeT);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.284,.219,.21),fade*.58);
      #endif`,
      );
  };
  return mat;
}
