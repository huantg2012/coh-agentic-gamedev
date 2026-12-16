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
  echo=perceive(uv,echo,hit);
  return mix(sky,min(echo,vec3(1.26)),fade)*vec3(.76,.89,.94);
}
float shaft(vec2 p) {
  float d=noise2(p);
  return d*.55+.32*noise2(p*3.41+vec2(.0,time*.045))+.13*noise2(p*12.7);
}
void main(){
  vec3 view=viewRay(uv0);
  vec4 raw=texture2D(world,uv0);
  float d=distanceAt(uv0);
  vec3 ray=normalize(rotation*view);
  vec3 c=raw.rgb;
  vec3 p=eye+ray*d;
  float gloss=(1.-raw.a)*(1.-spread(d));
  if(gloss>.004 && abs(p.y)<1.95 && ray.y<0.) {
    vec3 shine=glass(ray,d,p.xz);
    c=mix(c,shine,gloss*(.18+.70*pow(1.+ray.y,2.)));
  }
  c=perceive(uv0,c,d);
  // The suspended sea adds light only. Never blend raw geometry back in.
  if(d>16.){
    float front=smoothstep(16.,420.,d);
    float side=dot(ray,normalize(vec3(.745,.6,.22)));
    float sun=max(0.,side);
    float key=pow(sun,8.);
    float glare=pow(sun,27.);
    vec3 q=ray-vec3(.72,1.,.15)*ray.y;
    vec2 u=normalize(q.xz+.0001);
    vec2 stripe=u*vec2(17.,5.1)+eye.xz*.009+vec2(.041,-.018)*time;
    float n=shaft(stripe);
    float rays=smoothstep(.46,.88,n)*(.58+.42*noise2(3.19*stripe));
    float light=.35+.65*key;
    c+=vec3(.109,.161,.133)*front*(rays*light*1.45+glare*.67+key*.14)*(.39+.61*smoothstep(-.17,.23,ray.y));
    c+=vec3(.037,.055,.045)*rays*key*front*noise2(stripe*19.+n);
  }
  gl_FragColor=vec4(c,1.);
}`;
