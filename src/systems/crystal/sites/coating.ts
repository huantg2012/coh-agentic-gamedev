import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { stocks } from './design';

const depth = stocks.length;
function stack(bytes: Uint8Array, size: number, albedo: boolean) {
  const tex = new T.DataArrayTexture(bytes, size, size, depth);
  if (albedo) tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
function blank(channels: number[], albedo = false) {
  const pixels = new Uint8Array(depth * 4);
  for (let i = 0; i < depth; i++) pixels.set([...channels, 255], i * 4);
  return { value: stack(pixels, 1, albedo) };
}
// One shared, immutable set of materials for a whole renderer. A storm is
// private to each view; a material image is not private to each lamp post.
const linen = blank([219, 219, 219], true);
const toolMarks = blank([128, 128, 255]);
const response = blank([147, 184, 8]);
const layers = [linen, toolMarks, response];
let pending: Promise<void> | undefined;

async function unpack() {
  const res = await fetch(new URL('./site-pbr.bin', import.meta.url));
  if (!res.ok) throw Error('裂隙设施材质加载失败 ' + res.status);
  const data = await res.arrayBuffer();
  const frame = new DataView(data);
  const size = 512,
    stride = size * size * 4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const brush = canvas.getContext('2d', { willReadFrequently: true })!;
  let offset = 0;
  const images: Uint8Array[] = [];
  for (let j = 0; j < layers.length; j++) {
    const sheet = new Uint8Array(depth * stride);
    const jobs: Promise<void>[] = [];
    for (let k = 0; k < depth; k++) {
      const length = frame.getUint32(offset, true);
      offset += 4;
      const blob = new Blob([new Uint8Array(data, offset, length)], { type: 'image/jpeg' });
      offset += length;
      jobs.push(
        createImageBitmap(blob, { colorSpaceConversion: 'none' }).then((image) => {
          try {
            if (image.width !== size || image.height !== size) throw Error('材质分层尺寸不一致');
            brush.drawImage(image, 0, 0);
            sheet.set(brush.getImageData(0, 0, size, size).data, k * stride);
          } finally {
            image.close();
          }
        }),
      );
    }
    await Promise.all(jobs);
    images.push(sheet);
  }
  if (offset !== data.byteLength) throw Error('材质记录长度不符');
  layers.forEach((slot, i) => {
    slot.value.dispose();
    slot.value = stack(images[i]!, size, i === 0);
  });
}
export function prepareSiteTextures() {
  if (typeof document === 'undefined') return Promise.resolve();
  return (pending ??= unpack().catch((error) => {
    // Keep the measured, shaded base colours if the offline bundle is
    // unavailable. Allow the next visit to retry without reloading a save.
    pending = undefined;
    console.warn(error);
  }));
}
if (import.meta.hot) import.meta.hot.dispose(() => layers.forEach((slot) => slot.value.dispose()));

const uniforms = /* glsl */ `
uniform highp sampler2DArray siteBase;
uniform highp sampler2DArray siteNormal;
uniform highp sampler2DArray siteResponse;
uniform vec4 siteWeather;
varying vec3 siteTile;
varying vec3 siteWear;

// Differential tangent frame follows the measured grain, even on a turned
// or sloping beam. Handled locally because these meshes share array maps.
vec3 detailNormal(vec3 n,vec3 micro,vec2 uv,float face,vec3 eyePosition) {
  vec3 dx=dFdx(eyePosition),dy=dFdy(eyePosition);
  vec2 s=dFdx(uv),t=dFdy(uv);
  vec3 a=cross(dy,n), b=cross(n,dx);
  vec3 tangent=a*s.x+b*t.x;
  vec3 bitangent=a*s.y+b*t.y;
  float scale=inversesqrt(max(1.e-15,max(dot(tangent,tangent),dot(bitangent,bitangent))));
  return normalize(n*max(.23,micro.z)+face*scale*(tangent*micro.x+bitangent*micro.y));
}
`;
const pbr = /* glsl */ `
  vec3 tile=vec3(siteTile.xy,floor(siteTile.z+.5));
  vec3 coat=texture(siteBase,tile).rgb;
  vec3 relief=texture(siteNormal,tile).rgb*2.-1.;
  vec3 stock=texture(siteResponse,tile).rgb;
  diffuseColor.rgb*=coat;
  float edge=siteWear.x;
  float wet=0.;
`;

const deposition = /* glsl */ `
  // Fold in exposure from the complete sculpture. A roof does not ice
  // the interior when its underside is viewed through a cutaway.
  vec3 outward=normal*mat3(viewMatrix);
  float openTop=siteWear.y*smoothstep(.23,.94,outward.y);
  float bank=.5+(stock.r-.58)*1.3+.14*siteWeather.w*outward.x;
  float wash=smoothstep(.29,.74,bank);
  wet=siteWeather.x*openTop*(.58+.42*wash);
  float powder=(siteWeather.y+siteWeather.z)*openTop*(.16+.83*wash);
  powder*=1.-siteWear.z*.61;
  if(wet>0.){
    diffuseColor.rgb*=vec3(1.)-vec3(.35,.38,.4)*wet;
    roughnessFactor=mix(roughnessFactor,.139+.185*(1.-wash),wet);
  }
  if(powder>0.){
    vec3 frost=vec3(.43,.54,.6)+diffuseColor.rgb*.45;
    vec3 ash=vec3(.245,.213,.18)+diffuseColor.rgb*.49;
    diffuseColor.rgb=mix(diffuseColor.rgb,siteWeather.z>0.?ash:frost,powder);
    roughnessFactor=mix(roughnessFactor,.95,powder);
    metalnessFactor*=1.-powder;
  }
`;
const reflection = /* glsl */ `
  // Rifts are lit by a hemisphere, without a captured environment map.
  // Feed its radiance through the standard specular BRDF, so metal still
  // reflects the skylight in shadow. No light means no reflection.
  #if defined( RE_IndirectSpecular ) && !defined( USE_ENVMAP )
    vec3 incoming=isOrthographic?vec3(0.,0.,-1.):-normalize(vViewPosition);
    vec3 r=reflect(incoming,normal)*mat3(viewMatrix);
    float sky=max(0.,dot(r,normalize(vec3(-.46+.58*siteWeather.w*wet,.62,-.73))));
    float lobe=pow(sky,mix(19.,3.,roughnessFactor));
    float horizon=smoothstep(-.42,.54,r.y);
    float gain=.32+.61*horizon+(1.3+1.9*wet)*lobe;
    radiance+=irradiance*RECIPROCAL_PI*gain;
  #endif
`;
type Front = Pick<NonNullable<RiftSurface['weather']>, 'sky' | 'intensity' | 'wind'>;
const weather = new WeakMap<T.Material, T.Vector4>();
// Capture the material uniform on the mesh before apparition wraps its
// shader. Other meshes in the same reveal group need no site uniforms.
const props = new WeakMap<T.Object3D, T.Vector4>();
export function trackProp(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
  props.set(mesh, weather.get(mesh.material)!);
}
export function bindStructureWeather(meshes: readonly T.Mesh[], root?: T.Object3D) {
  const values = meshes
    .flatMap((mesh) => [mesh.material].flat())
    .map((mat) => weather.get(mat))
    .filter((v): v is T.Vector4 => !!v);
  root?.traverse((node) => {
    const water = props.get(node);
    if (water) values.push(water);
  });
  return (front?: Front) => {
    const amount = front ? T.MathUtils.clamp(front.intensity * 0.01, 0, 1) : 0;
    for (const v of values)
      v.set(
        front?.sky === 'rain' ? amount : 0,
        front?.sky === 'snow' ? amount : 0,
        front?.sky === 'ash' ? amount : 0,
        (front?.wind ?? 0) * 0.01,
      );
  };
}

export function finish(name: string) {
  void prepareSiteTextures();
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 1,
    metalness: 1,
  });
  const water = new T.Vector4(0, 0, 0, 0);
  weather.set(m, water);
  m.name = 'rift/' + name;
  m.customProgramCacheKey = () => 'rift-sites-pbr-v1';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.siteBase = linen;
    shader.uniforms.siteNormal = toolMarks;
    shader.uniforms.siteResponse = response;
    shader.uniforms.siteWeather = { value: water };
    shader.vertexShader =
      'attribute vec4 treatment; varying vec3 siteTile; varying vec3 siteWear;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'siteTile=vec3(uv,treatment.x*255.); siteWear=treatment.yzw;\n#include <project_vertex>',
      );
    shader.fragmentShader =
      uniforms +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + pbr)
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(stock.g-.13*edge,.09,1.);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=stock.b;',
        )
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + deposition)
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal=detailNormal(normal,relief,siteTile.xy,faceDirection,-vViewPosition);',
        )
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + reflection);
  };
  return m;
}
