import * as T from 'three';
import { PixelFilm, sceneWidth, sceneHeight } from '../render/pixel-film';

// Retain bright radiance until after the glass/air pass. The depth image is
// sampled at full resolution so the shoulder does not bleed into the skyline.
export function optics(renderer: T.WebGLRenderer) {
  const w = sceneWidth,
    h = sceneHeight;
  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const depth = new T.DepthTexture(w, h, T.UnsignedIntType);
  const pixels = new PixelFilm({ depth, type });
  const target = new T.WebGLRenderTarget(w, h, {
    type,
    depthTexture: depth,
    samples: 4,
  });
  const bright = new T.WebGLRenderTarget(w / 4, h / 4, {
    type,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  });
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new T.PlaneGeometry(2, 2);
  const vertexShader = `varying vec2 st;void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`;
  const uniforms = { source: { value: target.texture }, pixel: { value: new T.Vector2(1 / w, 1 / h) } };
  const downsample = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: `
 varying vec2 st;uniform sampler2D source;uniform vec2 pixel;
 void main(){
 vec3 radiance=vec3(0.);
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
 radiance+=min(vec3(6.),texture2D(source,st+pixel*vec2(float(i),float(j))*1.32).rgb);
 gl_FragColor=vec4(radiance/9.,1.);
 }`,
    }),
  );
  const film = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { ...uniforms, depthMap: { value: target.depthTexture }, soft: { value: bright.texture } },
      vertexShader,
      fragmentShader: `
 varying vec2 st;
 uniform sampler2D source,depthMap,soft;
 uniform vec2 pixel;
 float depth(vec2 p){
 return .05/(1.-texture2D(depthMap,p).r*(1.-.05/180.));
 }
 vec3 bright(vec3 c){return max(c-.56,vec3(0.));}
 void main(){
 float d=depth(st);
 float ao=0.;
 // The horizon term below fades to exactly zero at 21 m.
 if(d<21.){
 float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
 vec2 dir=vec2(cos(rand*6.28),sin(rand*6.28));
 // Paired horizon samples reject a continuous plane, even on the ramp.
 for(int i=0;i<6;i++){
 float radius=.017+.036*float(i);
 vec2 delta=dir*vec2(.60,.90)*radius/max(d,.95);
 float a=d-depth(st+delta),b=d-depth(st-delta);
 float occ=max(a,b);
 ao+=smoothstep(.06,.62,(a+b)/radius)*(1.-smoothstep(.19,.81,occ));
 dir=mat2(-.737,.676,-.676,-.737)*dir;
 }
 }
 vec4 base=texture2D(source,st);
 vec3 rgb=base.rgb;
 vec3 nearGlow=textureLod(soft,st,1.).rgb;
 vec3 farGlow=textureLod(soft,st,4.).rgb;
 rgb=mix(rgb,nearGlow,.37*smoothstep(12.,47.,d));
 rgb*=1.-.68*ao/6.*(1.-smoothstep(6.,21.,d));
 rgb+=.23*bright(nearGlow)+.23*bright(textureLod(soft,st,2.7).rgb)+.26*bright(farGlow);
 float vapour=smoothstep(7.,40.,d);
 rgb+=vapour*vec3(.007,.014,.017);
 rgb=mix(vec3(dot(rgb,vec3(.26,.64,.1))),rgb,.82);
 gl_FragColor=vec4(rgb*vec3(.92,.98,.99),base.a);
 }`,
    }),
  );
  return {
    render: (scene: T.Scene, eye: T.PerspectiveCamera) => {
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
      renderer.setRenderTarget(bright);
      renderer.render(downsample, camera);
      renderer.setRenderTarget(pixels.target);
      renderer.render(film, camera);
      pixels.present(renderer, scene, eye);
    },
    dispose: () => {
      pixels.dispose();
      geo.dispose();
      downsample.material.dispose();
      film.material.dispose();
      target.dispose();
      bright.dispose();
    },
  };
}
