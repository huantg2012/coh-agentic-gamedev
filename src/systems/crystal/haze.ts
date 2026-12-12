import * as T from 'three';
import { PixelFilm, sceneWidth, sceneHeight } from '../render/pixel-film';
import type { Hands } from './equipment';
import { grain } from './patina';

// The grove, the atmosphere, then the player's hands each have their own pass.
// Colour stays linear until the final pass. No previous frame is reprojected.
const vertexShader = `
  varying vec2 uv0;
  void main(){
    uv0=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;
const focus = `
  uniform sampler2D world,depth;
  uniform vec2 clipPlanes,texel,lens;
  uniform float reach,pressure;
  varying vec2 uv0;
  vec3 viewRay(vec2 uv){return vec3((2.*uv-1.)*lens,-1.);}
  float distanceAt(vec2 uv){
    float z=texture2D(depth,uv).r;
    return length(viewRay(uv))*clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,z);
  }
  float spread(float distanceToEye){
    return smoothstep(.48,1.26,distanceToEye/reach);
  }
`;

// A premultiplied pyramid excludes in-focus surfaces from all distant taps.
// A bright crystal at arm's length must not smear over the trees behind it.
const prefilter =
  focus +
  `
  vec4 gatherFar(vec2 uv){
    float weight=spread(distanceAt(uv));
    return vec4(min(texture2D(world,uv).rgb,vec3(1.8))*weight,weight);
  }
  void main(){
    vec2 s=texel*.5;
    gl_FragColor=.25*(gatherFar(uv0+s)+gatherFar(uv0-s)+
      gatherFar(uv0+vec2(s.x,-s.y))+gatherFar(uv0+vec2(-s.x,s.y)));
  }
`;

const resolve =
  focus +
  grain +
  `
  uniform sampler2D layers;
  uniform float time,edge;
  uniform mat3 rotation;
  uniform vec3 eye;

  // Two depths of airborne resin. These coordinates travel with the forest
  // as the eye rotates. Fine filaments follow the folds of the larger clouds.
  vec2 vapour(vec3 p,float t){
    vec2 st=(p.xz+vec2(.43,-.69)*p.y)*vec2(.019,.024);
    st+=vec2(.057,-.023)*t;
    float billow=noise2(st)+.47*noise2(2.23*st+vec2(.12,.046)*t);
    vec2 fold=vec2(.023*p.x-.019*p.z,p.y*.037)+vec2(.63,-.88)*billow;
    float curl=noise2(fold*2.8+vec2(t*.081,-t*.052));
    float lace=noise2(vec2(fold.x*9.+curl*1.7,fold.y*6.+billow+.8*curl)+t*.092);
    float fibre=noise2(vec2(st.x-st.y,fold.y)*vec2(32.,14.)+2.6*curl+1.51*lace+t*.14);
    return vec2(billow*.72+.38*curl+.16*lace+.12*fibre, mix(fibre,lace,.55));
  }

  void main(){
    vec4 layer=texture2D(world,uv0);
    vec3 source=layer.rgb;
    float dist=distanceAt(uv0);
    float rel=dist/reach;
    float blur=spread(dist);
    vec3 color=source;
    if(rel>.39){
      vec3 ray=normalize(rotation*viewRay(uv0));
      float air=1.-smoothstep(.08,.69,ray.y);
      float light=pow(max(0.,dot(ray,normalize(vec3(1.,.31,-.31)))),9.);
      float sky=smoothstep(.10,.46,ray.y)*smoothstep(1.07,2.8,rel);
      vec2 nearMist=vapour(eye+ray*min(dist*.81,132.),time);
      vec2 farMist=vapour(eye+ray*min(dist*.97,291.),time*.67+62.);
      float cloud=smoothstep(.45,1.36,mix(nearMist.x,farMist.x,.47));
      float sickness=clamp(.12+pressure*.88+edge*.45,0.,1.);
      float amount=smoothstep(.39,1.35,rel);
      float mist=amount*amount*(.17+.83*cloud);
      float diffusion=smoothstep(.49,1.39,rel+.16*(cloud-.5))*(1.-.24*sky);

      // Four trilinear taps follow a slightly refracted, anisotropic footprint.
      float footprint=(2.+blur*(6.8+8.*sickness))*(.63+.72*cloud)*(1.-.75*sky);
      float lod=max(0.,log2(footprint*.42));
      vec2 drift=vec2(nearMist.x-farMist.x,nearMist.y-.5);
      vec2 sampleAt=uv0+texel*drift*diffusion*(3.7+14.*sickness);
      vec2 u=texel*footprint*vec2(.43,.18);
      vec2 v=texel*footprint*vec2(-.13,.37);
      vec4 sum=textureLod(layers,sampleAt+u,lod)+textureLod(layers,sampleAt-u,lod)
              +textureLod(layers,sampleAt+v,lod)+textureLod(layers,sampleAt-v,lod);
      vec3 soft=sum.rgb/max(sum.a,.0001);
      color=mix(source,soft,diffusion*smoothstep(.001,.05,sum.a));

      float shaft=light*(.32+.68*air);
      float thread=pow(nearMist.y,5.)*smoothstep(.28,.83,farMist.x);
      vec3 cold=mix(vec3(.006,.018,.023),vec3(.039,.113,.095),cloud);
      cold=mix(cold,vec3(.016,.036,.034)+vec3(.091,.064,.014)*cloud,sickness*.68);
      vec3 radiance=cold*(.59+.55*air)+vec3(.20,.06,.009)*shaft*(.48+cloud);
      radiance+=vec3(.043,.084,.051)*thread*(.47+sickness);
      float veil=(.25+.28*air+.27*sickness)*mist*(1.-.84*sky);
      color=mix(color,radiance,veil);
      // A broken secondary edge where light scatters in mineral fibres.
      vec3 field=ray*279.+eye*.53+nearMist.xyx*3.;
      float motes=mix(noise2(field.xy+time*.36),noise2(field.zy-time*.32),ray.x*ray.x);
      color+=vec3(.028,.052,.032)*amount*air*(thread+pow(motes,7.)*.41)*(.58+pressure);
      color*=1.+amount*.099*(motes-.5);
    }
    gl_FragColor=vec4(color,layer.a);
  }`;

export class Haze {
  private world;
  private layers;
  private uniforms;
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad;
  private prepare;
  private composite;

  private film: PixelFilm;
  constructor(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    private hands: Hands,
  ) {
    const w = sceneWidth,
      h = sceneHeight;
    const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
    const depth = new T.DepthTexture(w, h, T.UnsignedIntType);
    this.world = new T.WebGLRenderTarget(w, h, { type, depthTexture: depth, samples: 4 });
    this.layers = new T.WebGLRenderTarget(w / 2, h / 2, {
      type,
      depthBuffer: false,
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
    });
    const projection = camera.projectionMatrix.elements;
    const uniforms = (this.uniforms = {
      world: { value: this.world.texture },
      depth: { value: depth },
      layers: { value: this.layers.texture },
      texel: { value: new T.Vector2(1 / w, 1 / h) },
      lens: { value: new T.Vector2(1 / projection[0]!, 1 / projection[5]!) },
      clipPlanes: { value: new T.Vector2(camera.near, camera.far) },
      rotation: { value: new T.Matrix3() },
      eye: { value: camera.position },
      time: { value: 0 },
      reach: { value: 0 },
      pressure: { value: 0 },
      edge: { value: 0 },
    });
    this.film = new PixelFilm({
      depth,
      type,
      nearPass: { camera: hands.eye, lens: uniforms.lens, reach: uniforms.reach },
    });
    const config = { uniforms, vertexShader, depthWrite: false, depthTest: false };
    this.prepare = new T.ShaderMaterial({ ...config, fragmentShader: prefilter, toneMapped: false });
    this.composite = new T.ShaderMaterial({ ...config, fragmentShader: resolve });
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.composite);
    this.quad.frustumCulled = false;
  }

  render(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    time: number,
    range: number,
    pressure: number,
    edge: number,
  ) {
    const u = this.uniforms;
    u.reach.value = Math.max(68, range * (1 - 0.42 * edge * edge));
    u.time.value = time;
    u.pressure.value = T.MathUtils.clamp(pressure / 100, 0, 1);
    u.edge.value = edge;
    try {
      renderer.setRenderTarget(this.world);
      renderer.clear();
      renderer.render(scene, camera);
      u.rotation.value.setFromMatrix4(camera.matrixWorld);
      this.quad.material = this.prepare;
      renderer.setRenderTarget(this.layers);
      renderer.render(this.quad, this.camera);
      renderer.setRenderTarget(this.film.target);
      renderer.clear();
      this.quad.material = this.composite;
      renderer.render(this.quad, this.camera);
      renderer.render(this.hands.scene, this.hands.eye);
      this.film.present(renderer, scene, camera);
    } finally {
      renderer.setRenderTarget(null);
    }
  }

  dispose() {
    this.film.dispose();
    this.world.dispose();
    this.layers.dispose();
    this.prepare.dispose();
    this.composite.dispose();
    this.quad.geometry.dispose();
  }
}
