import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { bedMap, bedShader } from './bed-map';
import { PixelFilm, sceneWidth, sceneHeight } from '../render/pixel-film';
import type { Hands } from './equipment';
import { dustResolve } from '../cinder/ash-sky';
import { brineResolve } from '../basin/refraction';
import { grain } from './patina';
import { apparition } from './reveal';
import { rigidProgramSamples } from '../outfit/assets';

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
  // Titan skin writes zero alpha into the opaque colour target. The resolve
  // already contains only the nearest depth-tested surface. Preserve partial
  // MSAA coverage and any transparent curtain between the animal and the eye.
  // The basin resolves ground gloss before passing alpha into this test.
  float titanCoverage(float alpha,float height){
    return smoothstep(4.,26.,height)*(1.-smoothstep(.03,.94,alpha));
  }
`;

// A premultiplied pyramid excludes in-focus surfaces from all distant taps.
// A bright crystal at arm's length must not smear over the trees behind it.
const prefilter =
  focus +
  `
  vec4 gatherFar(vec2 uv){
    vec4 layer=texture2D(world,uv);
    // Suppress bleed from bright eyes, but retain a small weight so a pool
    // can still sample a blurred reflection. Even the glossiest wet ground
    // in basin/nacre.ts has alpha >= .031 and receives its full weight.
    float weight=spread(distanceAt(uv))*mix(.08,1.,smoothstep(0.,.03,layer.a));
    return vec4(min(layer.rgb,vec3(1.8))*weight,weight);
  }
  void main(){
    vec2 s=texel*.5;
    gl_FragColor=.25*(gatherFar(uv0+s)+gatherFar(uv0-s)+
      gatherFar(uv0+vec2(s.x,-s.y))+gatherFar(uv0+vec2(-s.x,s.y)));
  }
`;

// Keep depth, pollution, edge contraction and the two moving fog layers in
// one optical path. Water can sample that path at the reflected hit as well.
const perception =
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

  vec3 perceive(vec2 uv,vec3 source,float dist,float alpha){
    float rel=dist/reach;
    float blur=spread(dist);
    vec3 color=source;
    if(rel>.39){
      vec3 view=viewRay(uv);
      vec3 ray=normalize(rotation*view);
      // The dome doesn't write depth. Keep its torn coastline visible down
      // to the fog bank. Distant solids still lose detail with distance.
      float clear=step(.9998*clipPlanes.y*length(view),dist);
      if(clear>0.&&ray.y>=.54) return source;
      float air=1.-smoothstep(.08,.69,ray.y);
      float light=pow(max(0.,dot(ray,normalize(vec3(1.,.54,.46)))),9.);
      float sky=max(clear*smoothstep(-.045,.145,ray.y),
         smoothstep(.12,.45,ray.y)*smoothstep(1.06,2.14,rel)*.68);
      // Keep the animal's own aerial perspective and a little foreground
      // mist. The ground-level limit still applies to everything below it.
      float titan=titanCoverage(alpha,eye.y+dist*ray.y);
      sky=max(sky,.95*titan);
      vec3 nearPoint=eye+ray*min(dist*.81,132.);
      vec3 farPoint=eye+ray*min(dist*.97,291.);
      vec2 nearMist=vapour(nearPoint,time);
      vec2 farMist=vapour(farPoint,time*.67+62.);
      float cloud=smoothstep(.45,1.36,mix(nearMist.x,farMist.x,.47));
      float sickness=clamp(.12+pressure*.88+edge*.45,0.,1.);
      float amount=smoothstep(.39,1.35,rel);
      float mist=amount*amount*(.17+.83*cloud);
      float diffusion=smoothstep(.49,1.39,rel+.16*(cloud-.5))*(1.-.94*sky);

      // Four trilinear taps follow a slightly refracted, anisotropic footprint.
      float footprint=(2.+blur*(5.95+9.*sickness))*(.63+.72*cloud)*(1.-.75*sky);
      float lod=max(0.,log2(footprint*.42));
      vec2 drift=vec2(nearMist.x-farMist.x,nearMist.y-.5);
      vec2 sampleAt=uv+texel*drift*diffusion*(1.25+7.*sickness);
      vec2 u=texel*footprint*vec2(.43,.18);
      vec2 v=texel*footprint*vec2(-.13,.37);
      vec4 sum=textureLod(layers,sampleAt+u,lod)+textureLod(layers,sampleAt-u,lod)
              +textureLod(layers,sampleAt+v,lod)+textureLod(layers,sampleAt-v,lod);
      vec3 soft=sum.rgb/max(sum.a,.0001);
      color=mix(source,soft,diffusion*smoothstep(.001,.05,sum.a));

      // Backlit lanes are projected along the moon's direction in world
      // space. The near and far curtains move in opposition across them.
      vec2 skyLine=vec2(.418,-.908);
      float slant=dot(nearPoint.xz,skyLine)+nearPoint.y*.21;
      float lane=noise2(vec2(slant*.093+.024*time,nearMist.y*.49));
      float shaft=light*(.32+.68*air)*(.49+.94*lane);
      float thread=pow(nearMist.y,5.)*smoothstep(.28,.83,farMist.x);
      float bank=1.-smoothstep(3.,16.,abs(nearPoint.y-12.-nearMist.x*7.+5.*farMist.y));
      float undertow=bank*smoothstep(.27,.83,nearMist.y+.19*lane)*air;
      vec3 cold=mix(vec3(.006,.018,.023),vec3(.057,.103,.124),cloud);
      cold=mix(cold,vec3(.016,.036,.034)+vec3(.091,.064,.014)*cloud,sickness*.68);
      vec3 radiance=cold*(.59+.55*air)+vec3(.065,.069,.062)*shaft*(.48+cloud);
      radiance+=vec3(.043,.068,.075)*thread*(.47+sickness);
      radiance+=vec3(.047,.066,.063)*undertow*(.41+farMist.y);
      float veil=(.14+.17*air+.19*sickness+.103*undertow)*mist*(1.-.84*sky);
      color=mix(color,radiance,veil);
      // Preserve the dark axis of an absence. Neither this scatter nor the
      // near-current highlights should paint a torch into a black volume.
      float surface=smoothstep(.001,.031,dot(source,vec3(.21,.71,.08)));
      color+=vec3(.029,.046,.045)*shaft*amount*(.37+lane)*
        (1.-sky)*surface*smoothstep(.33,.69,nearMist.x+.16*farMist.y);
      // At the verge the scene fog approaches a single opaque green. Keep
      // the high branches in cool silhouette, fading towards the next bank.
      // Only tint the already softened colour, well above the eye band.
      float high=smoothstep(27.,86.,farPoint.y-eye.y)*(1.-clear)*(1.-titan);
      float recession=smoothstep(148.,446.,dist);
      vec3 shade=mix(vec3(.31,.42,.56),vec3(.73,.84,.92),recession);
      color*=mix(vec3(1.),shade*(.79+.32*farMist.y),high*edge*edge*amount);
      // A broken secondary edge where light scatters in mineral fibres.
      vec3 field=ray*279.+eye*.53+nearMist.xyx*3.;
      float motes=mix(noise2(field.xy+time*.36),noise2(field.zy-time*.32),ray.x*ray.x);
      color+=vec3(.028,.052,.032)*amount*air*(thread+pow(motes,7.)*.41)*(.58+pressure)*(.31+.69*surface);
      color*=1.+amount*.099*(motes-.5);
      color=mix(color,source,clear*smoothstep(.24,.54,ray.y));
    }
    return color;
  }
`;

const groveResolve = `
  void main(){
    vec4 layer=texture2D(world,uv0);
    gl_FragColor=vec4(perceive(uv0,layer.rgb,distanceAt(uv0),layer.a),layer.a);
  }`;

export class Haze {
  private shadows?: ReturnType<typeof prepareEncounterShadows>;
  private drops?: ReturnType<typeof rigidProgramSamples>;
  private tools?: ReturnType<typeof rigidProgramSamples>;
  private bed?: T.DataTexture;
  private world;
  private layers;
  private uniforms;
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad;
  private backdrop;
  private prepare;
  private composite;

  private film: PixelFilm;
  constructor(
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    private hands: Hands | undefined,
    worldId = 'crystal-fibre',
    surface?: RiftSurface,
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
    const bed = worldId === 'ruptured-film' && surface ? bedMap(surface) : undefined;
    this.bed = bed?.levels.value;
    const uniforms = (this.uniforms = {
      ...bed,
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
      // Keep depth-aware grading without a hand rig. With just the
      // backdrop the near target stays clear, so its clip planes are unused.
      embedded: !hands,
      nearPass: { camera: hands?.eye ?? camera, lens: uniforms.lens, reach: uniforms.reach },
    });
    const config = { uniforms, vertexShader, depthWrite: false, depthTest: false };
    this.prepare = new T.ShaderMaterial({ ...config, fragmentShader: prefilter, toneMapped: false });
    const floor = bed ? bedShader : 'float underfoot(vec2 xz){return 0.;}\n';
    this.composite = new T.ShaderMaterial({
      ...config,
      fragmentShader:
        worldId === 'cinder-ridge'
          ? focus + dustResolve
          : perception + (worldId === 'ruptured-film' ? floor + brineResolve : groveResolve),
    });
    const screen = new T.PlaneGeometry(2, 2);
    this.quad = new T.Mesh(screen, this.prepare);
    this.quad.frustumCulled = false;
    // Each renderer.render resolves the multisampled target. Draw the
    // atmosphere first in the near pass, so only the finished colour and
    // hand depth are resolved. The shader writes clip space and no depth.
    this.backdrop = new T.Mesh(screen, this.composite);
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -1;
    hands?.scene.add(this.backdrop);
  }

  // Compile while the loading screen owns the controls, against the same
  // linear target used for gameplay. No simulation step or hidden reveal.
  prepareWorld(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, hasTools = false) {
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(this.world);
      renderer.compile(scene, camera);
      // Asynchronous compilation alone still lets some drivers stall their
      // GPU queue when a drop is first drawn. Pin the public layout variants
      // for this trip. The actual item still loads only when visible.
      this.drops = rigidProgramSamples();
      apparition(this.drops.root);
      renderer.compile(this.drops.root, camera, scene);
      this.shadows = prepareEncounterShadows(renderer, scene, camera, this.drops.root);
      if (hasTools) {
        this.tools = rigidProgramSamples(true);
        renderer.compile(this.tools.root, camera, scene);
      }
      // Health feedback is normally hidden until the first wound.
      renderer.setRenderTarget(this.film.target);
      if (this.hands) {
        renderer.compile(this.hands.scene, this.hands.eye);
        if (this.tools) renderer.compile(this.tools.root, this.hands.eye, this.hands.scene);
      }
      // compile() queues links, but Three defers layout queries to first
      // use. Resolve them together before live frames fill the GPU queue.
      for (const program of renderer.info.programs ?? []) program.getUniforms();
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  async prepareDrop(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, model: T.Group) {
    const previous = renderer.getRenderTarget();
    const count = renderer.info.programs?.length ?? 0;
    let ready;
    try {
      renderer.setRenderTarget(this.world);
      // compileAsync queues the work synchronously, then polls the driver.
      // Restore immediately so the next gameplay frame can still render.
      ready = Promise.all([renderer.compileAsync(model, camera, scene), this.shadows?.prepareDrop(model)]);
    } finally {
      renderer.setRenderTarget(previous);
    }
    const added = renderer.info.programs?.slice(count) ?? [];
    await ready;
    // The player may already have picked up this drop. Never query a
    // released program, or an unrelated in-flight item, on its behalf.
    if (!model.parent) return;
    for (const program of added) {
      if (renderer.info.programs?.includes(program)) program.getUniforms();
    }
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
      renderer.setRenderTarget(this.layers);
      renderer.render(this.quad, this.camera);
      renderer.setRenderTarget(this.film.target);
      renderer.clear();
      if (this.hands?.scene.visible) renderer.render(this.hands.scene, this.hands.eye);
      else renderer.render(this.backdrop, this.camera); // hand-free showroom view
      this.film.present(renderer, scene, camera);
    } finally {
      renderer.setRenderTarget(null);
    }
  }

  dispose() {
    this.backdrop.removeFromParent();
    this.shadows?.dispose();
    this.drops?.dispose();
    this.tools?.dispose();
    this.film.dispose();
    this.bed?.dispose();
    this.world.dispose();
    this.layers.dispose();
    this.prepare.dispose();
    this.composite.dispose();
    this.quad.geometry.dispose();
  }
}

// The colour pass skips Three's sun shadow programs. Precompile one
// representative per caster layout with the same lights and linear target
// as the sun pass. No geometry is drawn or copied.
export function prepareEncounterShadows(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, drops?: T.Group) {
  const depth = new T.Scene();
  const layouts = new Map<string, T.MeshDepthMaterial>();
  scene.traverseVisible((node) => {
    if (node instanceof T.Light && node.layers.test(camera.layers)) depth.add(node.clone(false));
  });

  // Only the UV channel affects a depth shader. A blank sampler keeps no
  // reference to a private item texture when the player picks it up.
  function sampler(source?: T.Texture) {
    if (!source) return null;
    const texture = new T.Texture();
    texture.channel = source.channel;
    return texture;
  }

  function casters(root: T.Object3D) {
    const group = new T.Group();
    const used = new Set<string>();
    root.traverse((node) => {
      if (!(node instanceof T.Mesh) || !node.castShadow || node.customDepthMaterial) return;
      const batch = node instanceof T.InstancedMesh;
      const skin = node instanceof T.SkinnedMesh;
      const morph = node.geometry.morphAttributes;
      for (const material of [node.material].flat()) {
        const side = material.shadowSide ?? (material.side === T.DoubleSide
          ? T.DoubleSide
          : material.side === T.FrontSide ? T.BackSide : T.FrontSide);
        const key = [
          batch, batch && !!node.instanceColor, skin, side,
          material.map?.channel, material.alphaMap?.channel, material.alphaTest > 0,
          node.geometry.hasAttribute('normal'), morph.position?.length, morph.normal?.length,
        ].join('/');
        if (used.has(key)) continue;
        used.add(key);
        let mat = layouts.get(key);
        if (!mat) {
          mat = new T.MeshDepthMaterial({
            side, map: sampler(material.map), alphaMap: sampler(material.alphaMap),
            alphaTest: material.alphaTest,
          });
          layouts.set(key, mat);
        }
        if (batch) {
          const mesh = new T.InstancedMesh(node.geometry, mat, 0);
          mesh.instanceColor = node.instanceColor;
          group.add(mesh);
        } else group.add(skin ? new T.SkinnedMesh(node.geometry, mat) : new T.Mesh(node.geometry, mat));
      }
    });
    return group;
  }

  renderer.compile(casters(scene), camera, depth);
  if (drops) renderer.compile(casters(drops), camera, depth);
  return {
    prepareDrop: (model: T.Group) => renderer.compileAsync(casters(model), camera, depth),
    dispose() {
      for (const material of layouts.values()) {
        material.map?.dispose();
        material.alphaMap?.dispose();
        material.dispose();
      }
      layouts.clear();
    },
  };
}
