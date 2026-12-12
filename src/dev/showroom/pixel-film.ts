import * as T from 'three';

const fragment = `
varying vec2 st;
uniform sampler2D source,depthMap;
uniform vec2 grid,clipPlanes;
uniform float split, strength, fogDensity;
uniform bool pattern;
float viewDepth(float d) {
  return clipPlanes.x/(1.-d*(1.-clipPlanes.x/clipPlanes.y));
}
float depthAt(vec2 uv) {return viewDepth(texture2D(depthMap,uv).r);}
vec3 getColor(vec2 uv){return min(texture2D(source,uv).rgb,vec3(6.));}
vec3 grade(vec3 c,vec2 uv){
  vec2 q=uv-.5;
  c*=1.-.73*smoothstep(.025,.48,dot(q,q));
  return ACESFilmicToneMapping(c);
}
float patternAt(ivec2 coord){
  const int bayer[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return float(bayer[(coord.x&3)+4*(coord.y&3)])/16.-.46875;
}
// Work in perceptual lightness, after the shared film curve but before sRGB encoding.
// Cube-root LMS expressed as Oklab separates tone steps from the colour of each material.
vec3 toLab(vec3 rgb) {
  vec3 lms = mat3(
    .41222147, .21190350, .08830246,
    .53633254, .68069955, .28171884,
    .05144599, .10739696, .62997870
  ) * rgb;
  return mat3(
    .21045426, 1.97799850, .02590404,
    .79361779, -2.42859221, .78277177,
    -.00407205, .45059371, -.80867577
  ) * pow(max(lms,vec3(0.)),vec3(1./3.));
}
vec3 fromLab(vec3 lab) {
  vec3 v = lab.x + vec3(
    .39633778*lab.y+.21580376*lab.z,
    -.10556135*lab.y-.06385417*lab.z,
    -.08948418*lab.y-1.29148555*lab.z
  );
  return mat3(
    4.07674166, -1.26843800, -.00419609,
    -3.30771159, 2.60975740, -.70341861,
    .23096993, -.34131940, 1.70761470
  ) * (v*v*v);
}
vec3 ink(vec3 c,float noise,float shade){
  vec3 lab=toLab(c);
  // Keep the ordered pattern achromatic. Do not black out thin structures in shadow.
  const float steps=16.;
  float shadow=shade*smoothstep(.0,.36,lab.x);
  lab.x=clamp(floor(lab.x*steps+.5+noise*strength-shadow)/steps,0.,1.);
  lab.yz=round(lab.yz*64.)/64.;
  return clamp(fromLab(lab),0.,1.);
}
void main(){
  bool pixel=st.x>=split;
  vec2 dp=1./grid;
  vec2 uv=pixel?(floor(st*grid)+.5)*dp:st;
  vec4 sampleColor=texture2D(source,uv);
  vec3 c=min(sampleColor.rgb,vec3(6.));
  float depth=texture2D(depthMap,uv).r;
  float z=viewDepth(depth);
  float edge=0.;
  if(pixel){
    // Integrate subpixel glints, keeping samples on the same side of the silhouette.
    vec3 total=c*2.;
    float w=2.;
    for(int i=0;i<4;i++){
      vec2 dir=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);
      vec2 d=dir*dp;
      float dz=(depthAt(uv+d)-z)/z;
      edge=max(edge,smoothstep(.025,.13,dz));
      float k=1.-smoothstep(.02,.1,abs(depthAt(uv+d*.36)-z)/z);
      total+=getColor(uv+d*.36)*k;
      w+=k;
    }
    c=total/w;
  }
  vec3 glow=vec3(0.);
  for (int i=0;i<8;i++){
    float a=float(i)*2.4;
    vec2 d=vec2(cos(a),sin(a))*vec2(grid.y/grid.x,1.)*.003*float(i+1);
    glow+=max(vec3(0.),getColor(uv+d)-.85);
  }
  vec3 col=grade(c+.058*glow,uv);
  float grain=0.;
  if(pixel){
    float noise=pattern?patternAt(ivec2(st*grid)):0.;
    float dark=edge*1.35*(1.-smoothstep(.20,.84,max(max(col.r,col.g),col.b)));
    // A clear depth belongs to the sky. For distant geometry use the
    // scene's exponential fog, not a colour cutoff that also catches skin.
    float fog=1.-exp(-fogDensity*fogDensity*z*z);
    float air=depth == 1. ? 1. : smoothstep(.48,.94,fog);
    // Additive sprites accumulate alpha above the opaque base of 1 in
    // this floating-point target. Preserve silhouettes through the halo.
    float halo=smoothstep(.01,.25,sampleColor.a-1.)*(1.-edge);
    float continuous=max(air,halo);
    col=mix(ink(col,noise,dark),col,continuous);
    grain=noise*continuous/255.;
  }
  gl_FragColor=sRGBTransferOETF(vec4(col,1.));
  gl_FragColor.rgb+=grain;
}`;

export const pixelHeights = [720, 480, 360, 240] as const;

export class PixelFilm {
  private target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  });
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms = {
    source: { value: this.target.texture },
    depthMap: { value: this.target.depthTexture },
    grid: { value: new T.Vector2() },
    clipPlanes: { value: new T.Vector2() },
    split: { value: 0 },
    pattern: { value: true },
    strength: { value: 0.78 },
    fogDensity: { value: 0 },
  };
  private screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: fragment,
    }),
  );
  height: (typeof pixelHeights)[number] = pixelHeights[0];
  split = 0;
  dither = true;
  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    const h = this.height,
      w = Math.round(h * camera.aspect);
    this.uniforms.grid.value.set(w, h);
    this.uniforms.clipPlanes.value.set(camera.near, camera.far);
    this.uniforms.fogDensity.value = scene.fog instanceof T.FogExp2 ? scene.fog.density : 0;
    this.uniforms.split.value = this.split;
    this.uniforms.pattern.value = this.dither;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.screen, this.camera);
  }
  resize(width: number, height: number) {
    this.target.setSize(width, height);
  }
}
