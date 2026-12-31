import * as T from 'three';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherShelter, type weatherAt } from '@/generation/world-study/rift-weather';
import { nacre } from '@/systems/basin/nacre';
import { oversea } from '@/systems/basin/tide';
import { stormDeck } from '@/systems/cinder/ash-sky';
import { fired } from '@/systems/cinder/fired';
import { cloudBreak } from '@/systems/crystal/cloud-break';
import { tintFieldFog } from '@/systems/crystal/field-fog';
import { groundMaterial } from '@/systems/crystal/forest';
import type { Field } from './model';

type Front = ReturnType<typeof weatherAt>;
type Site = Pick<Field, 'world' | 'grade'>;
export type LandMeshes = { bed: T.Mesh; edges: T.Mesh; rocks: T.Mesh[] };

// These are silhouettes at infinity. They have no depth, never hide a real
// bank and cannot turn an open edge into a surface that looks traversable.
// Crystal's production dome already contains its own distant shores.
const horizon = /* glsl */ `
{
  vec3 viewRay = normalize(previewRay);
  float height = viewRay.y;
  vec2 axis = viewRay.xz / max(.001, length(viewRay.xz));
  vec3 viewSky = gl_FragColor.rgb;
  float jet = noise2(axis * 7.2 + vec2(2., height * 2.7));
  float haze = previewAir.y;
  float storm = previewAir.x;
  #ifndef PREVIEW_GROVE
    for (int i=0; i<3; ++i) {
      float band = float(i);
      vec2 p = axis + 3.78 * band;
      float r = noise2(4.9 * p);
      float fine = noise2(94. * p) * .51 + noise2(208. * p) * .17;
      #ifdef PREVIEW_KILNS
        // A cold, broken line of iron bluffs above the dust.
        float pillar = smoothstep(.52,.72,noise2(23. * p));
        float crest = .08 + .16*r + pillar * (.024 + .17*r) + .085*fine;
        vec3 shade = vec3(.23,.165,.145) * (.63 + .34*jet);
      #else
        // Low tilted shelves of shell in the tidal vapour.
        float shell = noise2(11.6 * p + vec2(.13,-.16)*height);
        float crest = .049 + .122*r + .15*smoothstep(.39,.87,shell) + .042*fine;
        vec3 shade = vec3(.038,.109,.116) * (.61 + .47*jet);
      #endif
      float edge = crest * (1. - .27*band) - .04*band;
      float veil = smoothstep(edge-.006,edge+.015,height);
      vec3 stone = mix(previewMist, shade, (.34+.2*band)*(1.-.39*haze));
      stone += .045 * jet * exp(-abs(edge-height)*24.);
      viewSky = mix(stone, viewSky, veil);
    }
  #endif
  float mist = (1.-smoothstep(.0,.21,abs(height-.014))) * (.53+.32*jet);
  viewSky = mix(viewSky, previewMist, min(.91, mist + .2*haze + .09*storm));
  viewSky *= 1. - .27*storm*smoothstep(.05,.47,height);
  viewSky = mix(previewMist*(.07+.12*jet), viewSky, smoothstep(-.46,-.035,height));
  gl_FragColor = vec4(viewSky*previewAir.z,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function skyFor({ world }: Site, grade: number, clock: T.Uniform<number>) {
  const basin = world === 'ruptured-film', kilns = world === 'cinder-ridge';
  const dome = basin ? oversea(clock, grade) : kilns ? stormDeck(grade) : cloudBreak(grade);
  const sky = dome.material;
  const air = new T.Vector3();
  const mist = new T.Color();
  sky.uniforms.seconds = clock;
  sky.uniforms.previewAir = { value: air };
  sky.uniforms.previewMist = { value: mist };
  if (!basin) sky.defines[kilns ? 'PREVIEW_KILNS' : 'PREVIEW_GROVE'] = 1;
  // Some game passes write a linear render target, others the final display.
  // Apply one display transform here, after the horizon and weather.
  sky.vertexShader = 'varying vec3 previewRay;\n' + sky.vertexShader.replace(
    /}\s*$/, 'previewRay=position; gl_Position.z=gl_Position.w; }',
  );
  sky.fragmentShader =
    'varying vec3 previewRay; uniform vec3 previewAir, previewMist;\n' +
    sky.fragmentShader
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '')
      .replace(/}\s*$/, '\n' + horizon + '\n}');
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  return { dome, air, mist };
}

// Keep the floor's native folds, pools and mineral bands. The renderer here
// has no separate water reflection pass, so output opaque terrain even in
// puddles. Avoid shader variants on every intensity or precipitation change.
function weathered(material: T.MeshStandardMaterial, exposure: T.Vector3) {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => 'workshop/field/' + key;
  material.onBeforeCompile = (shader, renderer) => {
    prepare.call(material, shader, renderer);
    shader.uniforms.exposureCoat = { value: exposure };
    shader.vertexShader = 'attribute float openSky; varying vec3 fieldXZ;\n' +
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfieldXZ=vec3(position.xz,openSky);');
    shader.fragmentShader = 'uniform vec3 exposureCoat; varying vec3 fieldXZ;\n' +
      shader.fragmentShader.replace('#include <lights_physical_fragment>', `
        {
          float scatter = noise2(fieldXZ.xy*.193) * .35 + noise2(fieldXZ.xy*.036) * .65;
          float upward = clamp(dot(normal,viewMatrix[1].xyz),0.,1.);
          float coat = fieldXZ.z * smoothstep(.26,.85,upward);
          vec3 wet = exposureCoat * coat * (.54 + .5*scatter);
          float gloss = wet.x * smoothstep(.16,.71,scatter);
          diffuseColor.rgb *= 1. - .32*wet.x;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.58,.62),
            wet.y * .54 * smoothstep(.31,.81,scatter));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.136,.098),
            wet.z * .43 * smoothstep(.17,.64,scatter));
          float rimLight = 1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          totalEmissiveRadiance += vec3(.057,.103,.127) * gloss * rimLight*rimLight;
          roughnessFactor = mix(roughnessFactor,min(roughnessFactor,.25),gloss);
        }
        #include <lights_physical_fragment>
      `).replace('#include <fog_fragment>', 'gl_FragColor.a=1.;\n#include <fog_fragment>');
  };
  return material;
}

/** Same coordinates as terrainBed and drapeGeometry. The shader needs the
 * amount ABOVE the ground, never absolute elevation on a hillside. */
function attach(mesh: T.Mesh, surface: RiftSurface, face: keyof LandMeshes) {
  const g = mesh.geometry;
  const p = g.getAttribute('position');
  const relief = new Float32Array(p.count);
  const open = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    if (face !== 'bed') relief[i] = Math.abs(p.getY(i) - groundHeight(surface, x, z));
    if (face !== 'edges' && !weatherShelter(surface, x, z, 0)) open[i] = 1;
  }
  g.setAttribute('reliefHeight', new T.BufferAttribute(relief, 1));
  g.setAttribute('openSky', new T.BufferAttribute(open, 1));
}

/** Created lazily for close inspection only. The measuring pass owns all
 * geometry and its original materials. Restore those before clearing it. */
export function createFieldLook(
  scene: T.Scene, site: Site, surface: RiftSurface, land: LandMeshes,
) {
  const { world, grade } = site;
  const level = grade === 'low' ? 0 : grade === 'medium' ? .5 : 1;
  const basin = world === 'ruptured-film', kilns = world === 'cinder-ridge';
  const time = new T.Uniform(0);
  const sunlight = (basin ? [0xfff6da, 0xa3e9ed, 0x74b7ff]
    : kilns ? [0xd4ddec, 0xffb475, 0xff7742] : [0xffe8b9, 0x8ce6d7, 0xc0abff])[level * 2]!;
  const { dome, air, mist } = skyFor(site, level, time);
  const exposure = new T.Vector3();
  const bed = weathered(basin ? nacre('bed', time, level, true)
    : kilns ? fired('sediment', false, level, true) : groundMaterial(time, level, true), exposure);
  const bank = basin ? weathered(nacre('bank', time, level, true), exposure) : bed;
  const pieces = [land.bed, land.edges, ...land.rocks];
  const materials = pieces.map((m) => m.material);
  for (const m of pieces) attach(m, surface, m === land.bed ? 'bed' : m === land.edges ? 'edges' : 'rocks');
  dome.visible = false;
  scene.add(dome);
  const skyTint = new T.Color();
  const setVisible = (show: boolean) => {
    if (dome.visible === show) return;
    dome.visible = show;
    for (let i = 0; i < pieces.length; i++) {
      pieces[i]!.material = show ? (i ? bank : bed) : materials[i]!;
    }
  };
  return {
    setVisible,
    update(eye: T.Vector3, seconds: number, front: Front,
      fog: T.FogExp2, sun: T.DirectionalLight, ambient: T.HemisphereLight) {
      const strength = front.intensity / 100;
      time.value = seconds;
      exposure.set(front.sky === 'rain' ? strength : 0, front.sky === 'snow' ? strength : 0,
        front.sky === 'ash' ? strength : 0);
      dome.position.copy(eye);
      const light = .22 + front.light * .012;
      air.set(strength, front.fog * .01, light);
      fog.color.set(basin ? 0x60817e : kilns ? 0x645657 : 0x304752);
      tintFieldFog(fog, grade, basin, kilns, 0);
      skyTint.set(front.sky === 'rain' ? 0x4c7792 : front.sky === 'ash' ? 0x91513c : 0x669995);
      mist.copy(fog.color).lerp(skyTint, strength * .16);
      fog.color.copy(mist).multiplyScalar(light);
      fog.density = front.fog * .000058;
      sun.color.set(sunlight);
      sun.intensity = (basin ? 2.73 : kilns ? 2.48 : 2.42) * light;
      ambient.color.set(basin ? 0xbde6e5 : kilns ? 0xadc3e3 : 0xb3cbcc);
      ambient.groundColor.set(basin ? 0x956874 : kilns ? 0x83514a : 0x937044);
      ambient.intensity = 1.26 * light;
    },
    dispose() {
      setVisible(false);
      dome.removeFromParent();
      dome.geometry.dispose();
      dome.material.dispose();
      bed.dispose();
      if (bank !== bed) bank.dispose();
    },
  };
}
