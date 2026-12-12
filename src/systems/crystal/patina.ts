import type { MeshStandardMaterial } from 'three';

export const grain = `
float hash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
`;

// Work in the space of each rigid bone. Fibres and cavities must move with the
// skin, including through recoil. The near pass uses metres, unlike the grove.
export function weather(material: MeshStandardMaterial, organic: boolean) {
  material.customProgramCacheKey = () => (organic ? 'remnant' : 'patina');
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vSkin;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position;');
    s.fragmentShader =
      'varying vec3 vSkin;\n' +
      grain +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
        #include <color_fragment>
        vec3 flesh=vSkin*${organic ? '1.' : '15.'};
        vec2 cut=flesh.xy+flesh.z*vec2(.703,-.576);
        float swell=noise2(.72*cut)+.42*noise2(2.47*cut+16.);
        vec2 warp=cut+vec2(.38*swell,.48*noise2(cut*1.4));
        float tendon=noise2(warp*vec2(12.4,1.58));
        float grainFine=mix(noise2(22.6*cut),.5,smoothstep(.021,.084,length(fwidth(cut))));
        float etch=noise2(cut*7.1+vec2(0.,swell*3.1));
        float moss=smoothstep(.51,.87,.72*swell+.36*etch);
        float pit=smoothstep(.62,.85,.37*grainFine+.63*etch);
        float split=abs(noise2(warp*vec2(2.4,1.24))-.51);
        float crack=(1.-smoothstep(.005,.055,split)) * smoothstep(.24,.69,etch);
        float fibre=abs(fract(warp.x*6.4+warp.y*.68+.18*etch)-.5);
        float score=(1.-smoothstep(.018,.14,fibre))*smoothstep(.23,.76,tendon)*(1.-smoothstep(.07,.21,length(fwidth(cut))));
        float raw=.18+.33*etch+.48*tendon+.48*grainFine;
        float heightField=.52*etch+.33*tendon+.24*grainFine-.5*pit-.37*crack;
        ${
          organic
            ? `
        vec3 base=diffuseColor.rgb;
        diffuseColor.rgb=base*raw*mix(vec3(.28,.19,.18),vec3(.95,1.08,1.),moss);
        diffuseColor.rgb*=1.-.92*pit-.48*crack;
        diffuseColor.rgb+=vec3(.106,.116,.097)*score*etch*vColor.r;
        diffuseColor.rgb+=vec3(.09,.12,.09)*smoothstep(.74,.89,grainFine)*moss*vColor.r;
        diffuseColor.rgb=max(vec3(.00012),diffuseColor.rgb);
        `
            : `
        diffuseColor.rgb*=mix(.24,1.09,smoothstep(.22,.7,etch+.29*grainFine))*(1.-.72*pit);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04,.064,.052),moss*etch*.81);
        diffuseColor.rgb+=vec3(.21,.162,.101)*score*etch*.24;
        `
        }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*.89+.33*pit-.26*moss+.22*(grainFine-.5),.24,.97);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 du=normalize(dFdx(-vViewPosition)),dv=normalize(dFdy(-vViewPosition));
        vec3 u=cross(dv,normal),v=cross(normal,du);
        float det=dot(du,u);
        vec3 grad=dFdx(heightField)*u+dFdy(heightField)*v;
        float relief=${organic ? '1.04' : '.48'}*(1.-smoothstep(.09,.42,length(fwidth(flesh))));
        normal=normalize(max(abs(det),.24)*normal-relief*grad*sign(det));
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        ${
          organic
            ? `
        totalEmissiveRadiance*=(.49+.31*etch+.29*grainFine)*(.48+.52*vColor.r);
        totalEmissiveRadiance+=vec3(.009,.166,.109)*crack*smoothstep(.48,.91,tendon)*moss;
        totalEmissiveRadiance+=vec3(.019,.091,.088)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*vColor.r;
        `
            : ''
        }
      `,
        );
  };
  return material;
}
