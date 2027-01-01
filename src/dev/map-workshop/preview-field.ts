import * as T from 'three';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherShelter, type weatherAt } from '@/generation/world-study/rift-weather';
import { nacre } from '@/systems/basin/nacre';
import { oversea } from '@/systems/basin/tide';
import { stormDeck } from '@/systems/cinder/ash-sky';
import { fired } from '@/systems/cinder/fired';
import { cloudBreak } from '@/systems/crystal/cloud-break';
import { baseFieldFog, tintFieldFog } from '@/systems/crystal/field-fog';
import { applyWeatherFog, setFieldLights, weatherLight, weatherTint } from '@/systems/crystal/field-light';
import { bindSiteWear } from '@/systems/crystal/site-wear';
import { groundMaterial, groundRain } from '@/systems/crystal/forest';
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
  vec2 streak = axis * 10. + vec2(8.,-5.)*height;
  float vapour = noise2(streak+jet) + .44*noise2(streak*3.47+jet);
  float haze = previewAir.y;
  float storm = previewAir.x;
  #ifndef PREVIEW_GROVE
    for (int i=0; i<3; ++i) {
      float band = float(i);
      vec2 p = axis + 3.78 * band + vec2(-axis.y,axis.x) * height * (.041+.063*jet);
      float r = noise2(4.9 * p);
      float fine = noise2(94. * p) * .51 + noise2(208. * p) * .17;
      #ifdef PREVIEW_KILNS
        // Iron mesas eroded into terraces. Counter-lit dust drifts
        // between the remaining chimneys of rock.
        float mesa = noise2(13. * p);
        float lip = .036*smoothstep(.39,.47,mesa) + .037*smoothstep(.56,.593,mesa);
        float pillar = smoothstep(.52,.84,noise2(22. * p) + .063*fine);
        float crest = .018 + .087*r + lip + pillar * (.044+.088*r) + .029*fine;
        vec3 shade = vec3(.136,.087,.071) * (.59 + .47*jet);
        shade += vec3(.128,.052,.024)*pow(vapour*.68,2.)*(.36+.64*storm);
      #else
        // Low, wave-cut shelves separate the vapour from the sea above.
        float shell = noise2(7.4 * p);
        float crest = .025 + .063*r + .161*smoothstep(.21,.92,shell) + .017*fine;
        vec3 shade = vec3(.024,.083,.089) * (.61 + .47*jet);
      #endif
      float edge = crest * (1. - .24*band) - .019*band;
      float veil = smoothstep(edge-.004,edge+.008,height);
      #ifndef PREVIEW_KILNS
        float undercut = smoothstep(.51,.68,noise2(p*6.24+1.7)) * .126;
        float opening = edge-.127+.054*shell+.012*fine;
        veil = max(veil, smoothstep(.0,.024,opening-height+undercut*.47)
          * smoothstep(.027,.063,height) * smoothstep(.195,.224,crest));
      #endif
      float cuts = noise2(p*37. + vec2(4.1,height*7.1));
      vec3 stone = mix(previewMist, shade, (.53+.19*band)*(1.-.31*haze));
      stone *= .65 + .24*cuts + .27*vapour;
      stone += .06 * jet * exp(-abs(edge-height)*41.);
      #ifdef PREVIEW_KILNS
        stone *= .89 + .21*noise2(p*2.3 + vec2(height*12.,height*57.));
      #endif
      viewSky = mix(stone, viewSky, veil);
    }
  #endif
  float mist = (1.-smoothstep(.0,.14,abs(height-.01))) * (.33+.34*vapour);
  viewSky = mix(viewSky, previewMist, min(.91, mist + .2*haze + .09*storm));
  viewSky *= 1. - .27*storm*smoothstep(.05,.47,height);
  // A downward inspection of a roof can see the map's cut edge. Leave
  // that edge explicit against turbulent mist, continuous at the nadir.
  vec2 hollow = viewRay.xz / (.62 - min(.0,height));
  float roll = noise2(hollow*6.7);
  roll += .46*noise2(hollow*22. + roll*1.65);
  viewSky = mix(previewMist*(.029+.21*roll*roll), viewSky, smoothstep(-.46,-.035,height));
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
  scene: T.Scene, site: Site, surface: RiftSurface, land: LandMeshes, reach: number,
) {
  const { world, grade } = site;
  const level = grade === 'low' ? 0 : grade === 'medium' ? .5 : 1;
  const basin = world === 'ruptured-film', kilns = world === 'cinder-ridge';
  const time = new T.Uniform(0);
  const { dome, air, mist } = skyFor(site, level, time);
  const exposure = new T.Vector3();
  const rain = basin || kilns ? undefined : groundRain(surface);
  const bed = weathered(basin ? nacre('bed', time, level, true)
    : kilns ? fired('sediment', false, level, true) : groundMaterial(time, level, true, rain), exposure);
  bindSiteWear(surface, land.bed.geometry, bed);
  const bank = basin ? weathered(nacre('bank', time, level, true), exposure) : bed;
  const pieces = [land.bed, land.edges, ...land.rocks];
  const materials = pieces.map((m) => m.material);
  for (const m of pieces) attach(m, surface, m === land.bed ? 'bed' : m === land.edges ? 'edges' : 'rocks');
  dome.visible = false;
  scene.add(dome);
  const skyTint = new T.Color();
  let enabled = false;
  const setVisible = (show: boolean) => {
    if (enabled === show) return;
    enabled = dome.visible = show;
    for (let i = 0; i < pieces.length; i++) {
      pieces[i]!.material = show ? (i ? bank : bed) : materials[i]!;
    }
  };
  return {
    setVisible,
    update(eye: T.Vector3, seconds: number, front: Front,
      fog: T.FogExp2, sun: T.DirectionalLight, ambient: T.HemisphereLight, inspectionDistance = 0, edge = 0,
      gameSky = false) {
      dome.visible = enabled && !gameSky;
      const strength = front.intensity / 100;
      time.value = seconds;
      rain?.update(seconds, front);
      exposure.set(front.sky === 'rain' ? strength : 0, front.sky === 'snow' ? strength : 0,
        front.sky === 'ash' ? strength : 0);
      dome.position.copy(eye);
      const fringe = dome.material.uniforms.fringe;
      if (fringe) fringe.value = edge;
      const light = weatherLight(front.light);
      air.set(strength, front.fog * .01, light);
      setFieldLights(sun, ambient, world, grade, light);
      // Match the workshop's fresh-run sight reference at standing height.
      // An orbit or roof camera can be several sight radii from the subject.
      // Do not charge the extra camera pullback against the subject's range.
      baseFieldFog(fog, world, Math.max(reach, inspectionDistance), edge);
      tintFieldFog(fog, grade, basin, kilns, edge);
      applyWeatherFog(fog, front, skyTint.set(weatherTint(front.sky)));
      mist.copy(fog.color);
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
