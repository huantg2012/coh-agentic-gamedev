// Alpha in the opaque scene target measures the fraction of exposed shell.
// Reflect the *current* view of the spires, rigging and actors. Two depth
// corrections recover parallax. Leave a dim skylight outside the frame.
export const brineResolve = /*glsl*/ `
vec2 projectBack(vec3 dir){
  vec3 v=dir*rotation;
  return .5-.5*v.xy/(min(-.02,v.z)*lens);
}
vec3 glass(vec3 ray, float distanceToGround,vec2 p) {
  vec2 w=vec2(p.x+p.y*.65,p.y-p.x*.14);
  float r=noise2(w*vec2(.18,.049)+vec2(time*.39,.0));
  float a=noise2(w*vec2(.96,.13)-vec2(time*.63,r*.62));
  float b=noise2(p*.34+r);
  float soften=1.-smoothstep(70.,360.,distanceToGround);
  vec3 tilt=normalize(vec3((a+r-1.)*.064*soften,1.,(b-.5)*.083*soften));
  vec3 ref=reflect(ray,tilt);
  vec2 uv=projectBack(ref);
  for(int i=0;i<2;++i) {
    float hit=distanceAt(clamp(uv,.0,1.));
    vec3 offset=ray*distanceToGround+ref*max(12.,hit-distanceToGround);
    uv=projectBack(offset);
  }
  float frame=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  float hit=distanceAt(uv);
  float fade=smoothstep(.0,.08,frame)*smoothstep(2.,17.,hit-distanceToGround);
  vec3 sky=vec3(.109,.188,.176)*(.44+r*.6);
  if(fade<=0.) return sky*vec3(.76,.89,.94);
  vec2 offset=vec2(texel.x,texel.y*2.6);
  vec3 echo=(texture2D(world,uv-offset).rgb+texture2D(world,uv+offset).rgb)*.26+texture2D(world,uv).rgb*.48;
  // A nearby pool must not return an in-focus copy of a distant object.
  echo=perceive(uv,echo,hit,1.);
  return mix(sky,min(echo,vec3(1.26)),fade)*vec3(.76,.89,.94);
}
void main(){
  vec3 view=viewRay(uv0);
  vec4 raw=texture2D(world,uv0);
  float d=distanceAt(uv0);
  vec3 ray=normalize(rotation*view);
  vec3 c=raw.rgb;
  vec3 p=eye+ray*d;
  float gloss=(1.-raw.a)*(1.-spread(d));
  // Only nacre's bed writes gloss (alpha >= .031). Keep titan skin
  // (zero), its veiled silhouette above the bed, and additive light separate.
  // A pool stays ground even beyond reflection range or when viewed uphill.
  bool bed=raw.a>=.03 && raw.a<1. && abs(p.y-underfoot(p.xz))<1.95;
  if(bed && gloss>.004 && ray.y<0.) {
    vec3 shine=glass(ray,d,p.xz);
    c=mix(c,shine,gloss*(.18+.70*pow(1.+ray.y,2.)));
  }
  // The travelling sea is lit on its surface (tide.ts). A second,
  // view-direction-only scattering pass has no emitter or occlusion.
  c=perceive(uv0,c,d,bed ? 1. : raw.a);
  gl_FragColor=vec4(c,1.);
}`;
