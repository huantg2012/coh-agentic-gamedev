import * as T from 'three';
import { weatherAt, weatherShelter, type RiftWeather } from '@/generation/world-study/rift-weather';
import { habitats } from './habitat-ground';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { wearFinish } from './site-wear-finish';

// The four signed bytes at a cell centre are the weights of the east/west
// and north/south paths, contact darkening and the weighted lateral offset.
// No paths are inferred between separate buildings or towards resource pins.
const fade = (x: number, start: number, end: number) => 1 - T.MathUtils.smoothstep(x, start, end);

export function siteWear(s: RiftSurface, distance?: Float32Array) {
  const { cols, rows, unit, decks, structures } = s;
  const grid = new Int8Array(cols * rows * 4);
  function patch(
    centre: { x: number; y: number },
    alongX: boolean,
    half: number,
    width: number,
    stamp: (along: number, across: number, cell: number) => void,
  ) {
    const rx = alongX ? half : width;
    const ry = alongX ? width : half;
    const endX = Math.min(cols, Math.ceil((centre.x + rx) / unit));
    const endY = Math.min(rows, Math.ceil((centre.y + ry) / unit));
    for (let j = Math.max(0, Math.floor((centre.y - ry) / unit)); j < endY; j++) {
      for (let i = Math.max(0, Math.floor((centre.x - rx) / unit)); i < endX; i++) {
        const x = (i + 0.5) * unit - centre.x;
        const y = (j + 0.5) * unit - centre.y;
        stamp(alongX ? x : y, alongX ? y : x, j * cols + i);
      }
    }
  }
  function track(cell: number, alongX: boolean, amount: number, offset: number) {
    if (s.blocked[cell] || s.cover[cell]! > 0 || s.ramps[cell]) return;
    const i = cell * 4;
    const strength = Math.round(127 * amount);
    if (strength <= Math.max(grid[i]!, grid[i + 1]!)) return;
    grid[i] = alongX ? strength : 0;
    grid[i + 1] = alongX ? 0 : strength;
    grid[i + 3] = Math.round(T.MathUtils.clamp(offset / 40, -1, 1) * strength);
    return strength;
  }
  function darken(cell: number, amount: number) {
    const i = cell * 4 + 2;
    grid[i] = Math.max(grid[i]!, Math.round(127 * amount));
  }

  for (const deck of decks) {
    const { span, halfLength: half, halfWidth: width } = deck;
    const alongX = deck.axis === 'x';
    patch(deck, alongX, half + 64, width + 56, (u, v, cell) => {
      const a = Math.abs(u),
        b = Math.abs(v);
      // The cart lane ends at the foot of each ramp. The underpass goes
      // across the bridge, perpendicular to the upper traffic.
      track(cell, alongX, fade(Math.abs(a - half), 14, 64) * fade(b, width * 0.48, width + 4), v);
      track(cell, !alongX, fade(a, span * 0.35, span * 0.82) * fade(b, width + 6, width + 56), u);
      const depth = Math.max(a - half, b - width);
      const abutment = Math.max(span - a, depth);
      darken(cell, Math.max(0.84 * fade(abutment, -4, 16), 0.36 * fade(depth, -7, 11)));
    });
  }
  for (const p of structures) {
    if (p.kind !== 'roof') {
      const rx = p.sizeX * 0.5,
        ry = p.sizeY * 0.5;
      patch(p, true, rx + 16, ry + 16, (u, v, cell) => {
        const d = Math.hypot(Math.max(Math.abs(u) - rx, 0), Math.max(Math.abs(v) - ry, 0));
        darken(cell, fade(d, 0, 16));
      });
      continue;
    }
    if (p.habitat) continue;
    // A square roof cannot tell the doors from the low window. The intact
    // long wall does, even after a quarter turn or a shortened open porch.
    const wall = structures.find((q) => q.place === p.place && q.kind === 'wall');
    if (!wall) continue;
    const alongX = wall.sizeX > wall.sizeY;
    const half = (alongX ? p.sizeX : p.sizeY) * 0.5;
    const clearance =
      Math.abs(alongX ? p.y - wall.y : p.x - wall.x) - 0.5 * (alongX ? wall.sizeY : wall.sizeX);
    const width = Math.max(0, Math.min(34, clearance - 3));
    if (!width) continue;
    patch(p, alongX, half + 48, width, (u, v, cell) => {
      const a = Math.abs(u);
      const scuff = 0.68 + 0.32 * fade(Math.abs(a - half + 8), 8, 38);
      track(cell, alongX, scuff * fade(a, half + 4, half + 48) * fade(Math.abs(v), width * 0.48, width), v);
    });
  }
  for (const { pose, paths, shortest } of habitats(s)) {
    // Leave the roots narrow at the sluice. The kiln carts and the shell
    // wash on the ship spread further. The long way round receives less wear.
    const width = pose.site === 'grove' ? 20 : 24;
    for (const { segments, total } of paths) {
      const traffic = Math.max(0.66, shortest / total);
      for (const q of segments) {
        const alongX = Math.abs(q.dx) >= Math.abs(q.dy);
        patch(q, true, Math.abs(q.dx) / 2 + width, Math.abs(q.dy) / 2 + width, (u, v, cell) => {
          const d = q.distance(u, v);
          if (d >= width) return;
          // Keep the stronger, nearer segment at a bend without stacking
          // opaque discs at control points. Carry the signed offset around it.
          const wear = traffic * (1 - 0.24 * d / width) * fade(d, width * 0.46, width);
          const strength = track(cell, alongX, wear, v * q.tx - u * q.ty);
          if (strength && distance) {
            const projected = u * q.tx + v * q.ty + q.length / 2;
            distance[cell] = (q.start + T.MathUtils.clamp(projected, 0, q.length)) * strength / 127;
          }
        });
      }
    }
  }
  return grid;
}

/** The workshop splits the field's triangles once more. Resample the same
 * cell-centre field onto those midpoints, including its diagonal edges. */
export function wearAttribute(s: RiftSurface, geometry: T.BufferGeometry, route?: Float32Array) {
  const { cols, rows, unit } = s;
  // Interpolate distance times track strength just like the signed offset.
  // Division in the shader keeps the stride stable near worn edges.
  const distance = route && new Float32Array(cols * rows);
  const grid = siteWear(s, distance);
  const position = geometry.getAttribute('position');
  const data = new Int8Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / unit - 0.5,
      y = position.getZ(i) / unit - 0.5;
    if (route) route[i * 2 + 1] = weatherShelter(s, position.getX(i), position.getZ(i), 0) ? 0 : 1;
    if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1) continue;
    const u = Math.floor(x),
      v = Math.floor(y);
    const k = (v * cols + u) * 4;
    if (u === x && v === y) {
      if (route && distance) route[i * 2] = distance[k / 4]!;
      for (let j = 0; j < 4; j++) data[i * 4 + j] = grid[k + j]!;
    } else {
      const a = k + (x === u ? 0 : 4),
        b = k + (y === v ? 0 : cols * 4);
      if (route && distance) route[i * 2] = (distance[a / 4]! + distance[b / 4]!) * 0.5;
      for (let j = 0; j < 4; j++) data[i * 4 + j] = Math.round((grid[a + j]! + grid[b + j]!) * 0.5);
    }
  }
  return new T.BufferAttribute(data, 4, true);
}

// The worn soles are a trace of earlier traffic along the paths. Keep
// left and right staggered and fade at distant or ambiguous junctions.
// Dry strips use the same roof and bridge cells as the weather controller.
const routeFinish = /* glsl */ `
  {
    float force = max(tread.r + tread.g, .05);
    float travel = lane.x / force;
    float across = 40. * tread.a / force;
    float detail = 1. - smoothstep(.8, 3., max(fwidth(travel), fwidth(across)));
    float mark = 0.;
    if (travel > 0. && detail > 0.) {
      float pace = floor(travel / 13.8);
      float side = mod(pace, 2.) * 2. - 1.;
      float stride = travel - (pace + .5) * 13.8 + sin(2.73*pace);
      float foot = across - side * (2.3 + .09*stride) - .83*sin(1.57*pace);
      float ball = length(vec2(foot / 1.08, (stride - 1.) / 1.65));
      float heel = length(vec2(foot / .93, (stride + 1.87) / .91));
      float grit = noise2(treadXZ * .51);
      mark = detail * smoothstep(.31,.7,force) * smoothstep(.2,.7,grit)
        * (1. - smoothstep(.59,1.22,min(ball,heel)));
    }
    float sky = smoothstep(.5,1.,lane.y);
    if (sky > 0. && dot(laneWeather,vec3(1.)) > 0.) {
      float fleck = .66*noise2(treadXZ*.036) + .34*noise2(treadXZ*.193);
      float level = smoothstep(.26,.85,dot(normal,viewMatrix[1].xyz));
      vec3 film = laneWeather * sky * level * (.54 + .5*fleck);
      float dust = (1. - .72*mark) * smoothstep(.23,.75,fleck);
      diffuseColor.rgb *= 1. - .32*film.x;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.58,.62),.54*film.y*dust);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.136,.098),.43*film.z*dust);
      roughnessFactor = mix(roughnessFactor,min(roughnessFactor,.25),film.x*smoothstep(.16,.71,fleck));
    }
    diffuseColor.rgb *= 1. - .37*mark;
    roughnessFactor *= 1. - .13*mark;
  }
`;

export function bindSiteWear(
  s: RiftSurface | undefined,
  geometry: T.BufferGeometry,
  bed: T.Material,
  liveWeather = false,
) {
  if (!s || (!s.decks.length && !s.structures.length)) return;
  const hasPaths = s.structures.some((part) => part.habitat);
  const route = hasPaths ? new Float32Array(geometry.getAttribute('position').count * 2) : undefined;
  geometry.setAttribute('siteWear', wearAttribute(s, geometry, route));
  if (route) geometry.setAttribute('siteLane', new T.BufferAttribute(route, 2));
  const finish = s.districts.archetype;
  const prepare = bed.onBeforeCompile;
  const key = bed.customProgramCacheKey();
  const weather = new T.Vector3();
  // The forest and ridge share one program with their rocks. Only the bed
  // owns these attributes. Default to no traffic or deposits on other meshes.
  Object.assign(bed, { defaultAttributeValues: { siteWear: [0, 0, 0, 0], siteLane: [0, 0] } });
  bed.customProgramCacheKey = () => key + '/site-wear/' + finish + (hasPaths ? '/paths' : '');
  bed.onBeforeCompile = (shader, renderer) => {
    prepare.call(bed, shader, renderer);
    if (hasPaths) shader.uniforms.laneWeather = { value: weather };
    const vary = 'varying vec4 tread; varying vec2 treadXZ;\n' + (hasPaths ? 'varying vec2 lane;\n' : '');
    shader.vertexShader =
      'attribute vec4 siteWear;\n' + (hasPaths ? 'attribute vec2 siteLane;\n' : '') +
      vary +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'tread = siteWear; treadXZ = position.xz;\n' +
          (hasPaths ? 'lane = siteLane;\n' : '') + '#include <project_vertex>',
      );
    shader.fragmentShader =
      vary + (hasPaths ? 'uniform vec3 laneWeather;\n' : '') +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        wearFinish(finish) + (hasPaths ? routeFinish : '') + '\n#include <lights_physical_fragment>',
      );
  };
  // The workshop survey already supplies a weather coat of its own. Full
  // scenery and first-person play use the live front or the editor override.
  const climate = s.weather;
  if (!hasPaths || !liveWeather || !climate?.cycle) return;
  return (seconds: number, preview?: Pick<RiftWeather, 'sky' | 'intensity'>) => {
    const { sky, intensity } = preview ?? weatherAt(climate, seconds * 1000);
    const amount = intensity / 100;
    weather.set(sky === 'rain' ? amount : 0, sky === 'snow' ? amount : 0, sky === 'ash' ? amount : 0);
  };
}
