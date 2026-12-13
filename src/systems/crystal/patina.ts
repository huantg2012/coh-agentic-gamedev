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

// Use the continuous slope of value noise for the relief. Screen-space
// differences of the pits and cracks turn a polished facet into white specks.
const skinFilter = /* glsl */ `
varying vec3 vCutU, vCutV;
uniform float skinRelief;
vec3 skinNoise(vec2 p) {
  vec2 a=floor(p),u=fract(p),f=u*u*(3.-2.*u);
  float l=hash(a),r=hash(a+vec2(1.,0.)),b=hash(a+vec2(0.,1.)),t=hash(a+1.);
  vec2 slope=6.*u*(1.-u)*vec2(mix(r-l,t-b,f.y),mix(b-l,t-r,f.x));
  return vec3(mix(mix(l,r,f.x),mix(b,t,f.x),f.y),slope);
}
float skinSpan(vec2 p) {
  return max(length(dFdx(p)),length(dFdy(p)));
}
float skinDetail(float span) {
  return 1.-smoothstep(.22,1.08,span);
}
float skinLine(float d,float halfWidth,float span) {
  float w=sqrt(halfWidth*halfWidth+.36*span*span);
  return (1.-smoothstep(0.,w,d))*halfWidth/w;
}
`;

// The cut axes follow each rigid bone, including the instanced fragments
// left on death. Project the slope onto each facet in view space below.
const skinAxes = /* glsl */ `
mat3 bone=mat3(modelViewMatrix);
#ifdef USE_INSTANCING
  bone=bone*mat3(instanceMatrix);
#endif
vCutU=normalize(bone*vec3(1.,0.,.703));
vCutV=normalize(bone*vec3(0.,1.,-.576));
`;

const skinLayers = /* glsl */ `
float span=skinSpan(cut);
vec3 body=skinNoise(.72*cut),ridge=skinNoise(2.47*cut+16.);
float bodyWeight=skinDetail(.72*span),ridgeWeight=skinDetail(2.47*span);
float swell=mix(.5,body.x,bodyWeight)+.42*mix(.5,ridge.x,ridgeWeight);
// Take derivatives only of unfiltered coordinates, before warping.
vec2 warp=cut+vec2(.38*swell,.48*mix(.5,noise2(cut*1.4),skinDetail(1.4*span)));
vec2 striation=vec2(12.4,1.58);
float tendon=mix(.5,noise2(warp*striation),skinDetail(skinSpan(cut*striation)+span*3.));
float grainFine=mix(.5,noise2(22.6*cut),skinDetail(span*22.6));
float detail=skinDetail(span*7.1);
float etch=mix(.5,noise2(cut*7.1+vec2(0.,swell*3.1)),detail);
float moss=smoothstep(.51,.87,.72*swell+.36*etch);
float pit=smoothstep(.62,.85,.37*grainFine+.63*etch);
float split=abs(noise2(warp*vec2(2.4,1.24))-.51);
float crack=skinLine(split,.06,span*2.4)*smoothstep(.24,.69,etch)*ridgeWeight;
float fibre=abs(fract(warp.x*6.4+warp.y*.68+.18*etch)-.5);
float score=skinLine(fibre,.16,span*6.4)*smoothstep(.23,.76,tendon)*detail;
float raw=.18+.33*etch+.48*tendon+.48*grainFine;
vec3 base=diffuseColor.rgb;
diffuseColor.rgb=base*raw*mix(vec3(.28,.19,.18),vec3(.95,1.08,1.),moss);
diffuseColor.rgb*=1.-.92*pit-.48*crack;
diffuseColor.rgb+=vec3(.106,.116,.097)*score*etch*vColor.r;
diffuseColor.rgb+=vec3(.09,.12,.09)*smoothstep(.74,.89,grainFine)*moss*vColor.r;
diffuseColor.rgb=max(vec3(.00012),diffuseColor.rgb);
`;

const skinRoughness = /* glsl */ `
// Unresolved microfacets scatter the highlight across a broader lobe.
float polished=clamp(roughnessFactor*.89+.24*pit-.19*moss+.12*(grainFine-.5),.34,.94);
roughnessFactor=sqrt(polished*polished+.056*(1.-detail)+.041*(1.-ridgeWeight));
`;

const skinNormal = /* glsl */ `
vec2 slope=(.11*body.yz*bodyWeight+.17*ridge.yz*skinDetail(span*4.2))*skinRelief;
vec3 tilt=vCutU*slope.x+vCutV*slope.y;
normal=normalize(normal-tilt+normal*dot(normal,tilt));
#ifndef FLAT_SHADED
  // A pixel spanning both sides of a rounded fibre sees their mean,
  // closer to the facing normal than either rim of the strand.
  float curvature=length(fwidth(nonPerturbedNormal));
  float strand=smoothstep(.27,1.12,curvature);
  normal=normalize(mix(normal,normalize(vViewPosition),.62*strand));
#endif
`;

const skinEmission = /* glsl */ `
totalEmissiveRadiance*=(.49+.31*etch+.29*grainFine)*(.48+.52*vColor.r);
totalEmissiveRadiance+=vec3(.009,.166,.109)*crack*smoothstep(.48,.91,tendon)*moss;
totalEmissiveRadiance+=vec3(.019,.091,.088)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*vColor.r;
`;

// Equipment and landmarks are authored at a different scale.
const propLayers = /* glsl */ `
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
diffuseColor.rgb*=mix(.24,1.09,smoothstep(.22,.7,etch+.29*grainFine))*(1.-.72*pit);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04,.064,.052),moss*etch*.81);
diffuseColor.rgb+=vec3(.21,.162,.101)*score*etch*.24;
`;

const propNormal = /* glsl */ `
vec3 du=normalize(dFdx(-vViewPosition)),dv=normalize(dFdy(-vViewPosition));
vec3 u=cross(dv,normal),v=cross(normal,du);
float det=dot(du,u);
vec3 grad=dFdx(heightField)*u+dFdy(heightField)*v;
float relief=.48*(1.-smoothstep(.09,.42,length(fwidth(flesh))));
normal=normalize(max(abs(det),.24)*normal-relief*grad*sign(det));
`;

// Work in the space of each rigid bone. Fibres and cavities must move with the
// skin, including through recoil. The near pass uses metres, unlike the grove.
export function weather(material: MeshStandardMaterial, organic: boolean) {
  material.customProgramCacheKey = () => (organic ? 'remnant' : 'patina');
  material.onBeforeCompile = (s) => {
    if (organic) s.uniforms.skinRelief = { value: material.name === 'Glass' ? 0.64 : 1 };
    s.vertexShader =
      (organic ? 'varying vec3 vCutU, vCutV;\n' : '') +
      'varying vec3 vSkin;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSkin = position;\n' + (organic ? skinAxes : ''),
      );
    s.fragmentShader =
      'varying vec3 vSkin;\n' +
      grain +
      (organic ? skinFilter : '') +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
        #include <color_fragment>
        vec3 flesh=vSkin*${organic ? '1.' : '15.'};
        vec2 cut=flesh.xy+flesh.z*vec2(.703,-.576);
        ${organic ? skinLayers : propLayers}
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n' +
            (organic
              ? skinRoughness
              : 'roughnessFactor=clamp(roughnessFactor*.89+.33*pit-.26*moss+.22*(grainFine-.5),.24,.97);'),
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + (organic ? skinNormal : propNormal),
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n' + (organic ? skinEmission : ''),
        );
  };
  return material;
}

// Keep the four bodies on the same cavity/reveal path as the rest of the
// grove. Only their exposed shells carry curved accretion bands. The worn
// cloth beneath the mineral has a coarse orthogonal weave instead.
export function remnantSurface(material: MeshStandardMaterial) {
  const shell = ['Nacre', 'Glass', 'Chalk', 'Salt'].includes(material.name);
  const cloth = material.name === 'Sailcloth';
  weather(material, true);
  if (!shell && !cloth) return material;
  const prepare = material.onBeforeCompile.bind(material);
  material.customProgramCacheKey = () => (shell ? 'remnant-nacre' : 'remnant-weave');
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    const detail = shell
      ? /* glsl */ `
        // Project in joint space: the fans, plates and eye sockets keep
        // their rings as the view changes and the underlying joint turns.
        float growth = length(cut*vec2(1.04,.77)+vec2(.41,1.67));
        float band = growth*2.21 + .54*swell + .12*etch + .31*sin(.84*cut.y);
        float rim = skinLine(abs(fract(band)-.52),.14,span*3.2);
        float glint = skinLine(abs(fract(.52*band)-.36),.11,span*1.8);
        vec3 pearl = mix(vec3(.79,1.04,1.17), vec3(1.31,1.,.71),.5+.5*cos(2.71*band)*ridgeWeight);
        diffuseColor.rgb = mix(diffuseColor.rgb, base*pearl*(1.14-.33*pit-.57*crack),.46);
        diffuseColor.rgb *= 1.-.46*rim;
        diffuseColor.rgb += vec3(.14,.17,.17)*glint*vColor.r;
      `
      : /* glsl */ `
        float weave = sin(32.*cut.x+2.*swell)*sin(28.*cut.y-1.7*tendon);
        float stain = smoothstep(.49,.73,mix(.5,noise2(.42*cut),bodyWeight));
        diffuseColor.rgb *= 1.13+.29*weave*skinDetail(6.*span)-.56*stain;
      `;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      detail + '\n#include <roughnessmap_fragment>',
    );
  };
  return material;
}
