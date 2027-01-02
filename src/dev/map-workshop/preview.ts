import { propCamera } from './prop-camera';
import type { PropKey } from '../showroom/rift-props';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { keeperEyeHeight } from '@/config/rift-distance';
import { groundHeight as heightAt } from '@/generation/world-study/rift-surface';
import { bindStructureWeather, buildRiftStructures, prepareSiteTextures } from '@/systems/crystal/rift-structures';
import { crystalPitch } from '@/systems/crystal/controls';
import { groveAspect, groveClip, groveFieldOfView } from '@/systems/crystal/contact-effects';
import { precipitation } from '@/systems/crystal/precipitation';
import { weatherAt } from '@/generation/world-study/rift-weather';
import { updateForecast } from './weather-panel';
import { localWeather, roofWeatherOrigin, weatherLook, type WeatherSpot } from './weather-spots';
import { facilityCamera } from './facility-camera';
import { habitatSection } from './habitat-section';
import { roomCutaway } from './room-cutaway';
import { draftSurface, facilities, type Facility } from './facilities';
import { forestRock } from '@/systems/crystal/forest';
import { createFieldLook, type LandMeshes } from './preview-field';
import { referenceLight, sightRadius } from './survey';
import { createKeeperLamp, setKeeperLamp } from '@/systems/crystal/field-light';
import { colors, skies, type Field } from './model';
import type { Scenery } from './scenery';
import { r100MaterialPressure } from '@/systems/r100-world/presentation-state';
import { createRouteScreen } from './route-screen';
import type { Playback } from './rehearsal-view';

// This cutaway is a measuring aid. All three axes use the same world units.
const palettes = {
  'crystal-fibre': { bed: 0x527f79, rock: 0x8db5bd, sky: 0x24464c, sun: 0xffe6bd },
  'cinder-ridge': { bed: 0xa16245, rock: 0xd49165, sky: 0x54383b, sun: 0xffcc94 },
  'ruptured-film': { bed: 0x446d8b, rock: 0xc3c0ad, sky: 0x243a58, sun: 0xe6edff },
};

function terrain(field: Field) {
  const { cols, rows, land, unit, world } = field;
  const palette = palettes[world];
  const points: number[] = [],
    faces: number[] = [],
    sides: number[] = [];
  const corners = new Int32Array((2 * cols + 1) * (2 * rows + 1)).fill(-1);
  function exists(x: number, y: number) {
    return x >= 0 && y >= 0 && x < cols && y < rows && land[y * cols + x];
  }
  // Terrain samples live at cell centres. Subdivide each cell at its
  // midpoints, sharing vertices and the same NW/SE triangles as groundHeight.
  function corner(x: number, z: number) {
    const k = z * 2 * (cols * 2 + 1) + x * 2;
    if (corners[k]! >= 0) return corners[k]!;
    corners[k] = points.length / 3;
    points.push(x * unit, heightAt(field, x * unit, z * unit), z * unit);
    return corners[k]!;
  }
  function wall(a: number, b: number) {
    const ax = points[a * 3]!,
      ay = points[a * 3 + 1]!,
      az = points[a * 3 + 2]!;
    const bx = points[b * 3]!,
      by = points[b * 3 + 1]!,
      bz = points[b * 3 + 2]!;
    sides.push(ax, ay, az, bx, by, bz, bx, -120, bz, bx, -120, bz, ax, -120, az, ax, ay, az);
  }
  for (let z = 0; z < rows; z++)
    for (let x = 0; x < cols; x++) {
      if (!exists(x, z)) continue;
      for (const dx of [0, 0.5])
        for (const dz of [0, 0.5]) {
          const a = corner(x + dx, z + dz),
            b = corner(x + dx + 0.5, z + dz);
          const c = corner(x + dx + 0.5, z + dz + 0.5),
            d = corner(x + dx, z + dz + 0.5);
          faces.push(a, d, b, b, d, c);
          if (!dz && !exists(x, z - 1)) wall(a, b);
          if (dx && !exists(x + 1, z)) wall(b, c);
          if (dz && !exists(x, z + 1)) wall(c, d);
          if (!dx && !exists(x - 1, z)) wall(d, a);
        }
    }

  const bed = new T.MeshLambertMaterial({ color: palette.bed });
  bed.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 survey;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n survey=position;');
    // Contours every 20 world units. A flat field should never turn into a single broad isoline.
    shader.fragmentShader =
      'varying vec3 survey;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float h = survey.y / 20.0;
      float width = max(0.0001, fwidth(h));
      float contour = 1.0 - smoothstep(0.0, width, abs(fract(h+0.5)-0.5));
      vec2 grid = survey.xz / 100.0;
      vec2 lines = abs(fract(grid+0.5)-0.5)/max(fwidth(grid), vec2(.0001));
      diffuseColor.rgb *= mix(.38, 1., smoothstep(-85., 0., survey.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72,.64,.43), .75*smoothstep(0.,155.,survey.y));
      diffuseColor.rgb += vec3(.11,.105,.08)*contour*smoothstep(.0001,.008,width);
      diffuseColor.rgb += .037*(1.-smoothstep(0.,.9,min(lines.x, lines.y)));
    `,
      );
  };
  const surface = new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(points, 3))
    .setIndex(faces);
  const edge = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(sides, 3));
  const group = new T.Group();
  function add(g: T.BufferGeometry, material: T.Material) {
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.receiveShadow = mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  const floor = add(surface, bed);
  const edges = add(
    edge,
    new T.MeshLambertMaterial({ color: new T.Color(palette.bed).multiplyScalar(0.48), side: T.DoubleSide }),
  );
  const rocks: T.Mesh[] = [];
  for (const source of field.meshes) {
    const rock = forestRock(source),
      p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + heightAt(field, p.getX(i), p.getZ(i)));
    }
    const color = new T.Color(palette.rock);
    if (!source.spec.blocking) color.lerp(new T.Color(palette.bed), 0.65);
    rocks.push(add(rock, new T.MeshLambertMaterial({ color, side: T.DoubleSide })));
  }
  return { group, land: { bed: floor, edges, rocks } };
}

function markers(field: Field, fromSpawn: boolean) {
  const group = new T.Group();
  const routes: T.Vector3[] = [];
  for (const { x, y, kind, end } of field.pins) {
    if (field.surface && kind === 'cover') continue;
    if (fromSpawn && kind === 'spawn') continue;
    const beacon = kind === 'spawn' || kind === 'exit';
    const tall = kind === 'patrol' || kind === 'mist';
    const color = colors[kind];
    const shape =
      kind === 'cover'
        ? new T.CylinderGeometry(13, 16, 30, 8)
        : beacon
          ? new T.ConeGeometry(18, 46, 6)
          : tall
            ? new T.OctahedronGeometry(14)
            : new T.BoxGeometry(16, 16, 16);
    const mark = new T.Mesh(
      shape,
      new T.MeshLambertMaterial({ color, emissive: new T.Color(color).multiplyScalar(0.42) }),
    );
    mark.position.set(x, heightAt(field, x, y) + (beacon ? 23 : tall ? 17 : kind === 'cover' ? 15 : 8), y);
    mark.castShadow = true;
    group.add(mark);
    if (beacon || kind === 'paint' || kind === 'mist') {
      const ring = new T.Mesh(
        new T.RingGeometry(23, 27, 36),
        new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, heightAt(field, x, y) + 3, y);
      group.add(ring);
    }
    if (end) {
      const steps = Math.ceil(Math.hypot(end.x - x, end.y - y) / field.unit);
      for (let i = 0; i < steps; i += 2)
        for (const j of [i, i + 1]) {
          const u = T.MathUtils.lerp(x, end.x, j / steps),
            v = T.MathUtils.lerp(y, end.y, j / steps);
          routes.push(new T.Vector3(u, heightAt(field, u, v) + 4, v));
        }
    }
  }
  group.add(
    new T.LineSegments(
      new T.BufferGeometry().setFromPoints(routes),
      new T.LineBasicMaterial({ color: colors.patrol }),
    ),
  );
  return group;
}

function clear(group: T.Group) {
  for (const object of group.children) {
    if (object instanceof T.Mesh || object instanceof T.LineSegments) {
      object.geometry.dispose();
      object.material.dispose();
    }
  }
  group.clear();
}

export function createPreview(host: HTMLElement, pause?: () => void) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.5, 40000);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  host.append(canvas);
  const orbit = new OrbitControls(camera, canvas);
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight(0xe4f6ff, 0x919299);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 1.6;
  sun.shadow.bias = -0.00025;
  const fog = new T.FogExp2(0);
  scene.fog = fog;
  const lamp = createKeeperLamp();
  let lampOn = true;
  scene.add(sun, sun.target, ambient, lamp);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const trial = document.querySelector<HTMLDialogElement>('#trial-window');
  let field: Field | undefined,
    ground = new T.Group(),
    symbols = new T.Group();
  let span = 1,
    inside = false,
    inspecting = false,
    frame = 0,
    fit = true;

  let spot: WeatherSpot | undefined;
  let framed: Facility | undefined;
  let disposed = false;
  // Reduced motion can leave the panel idle while the JPEG layers decode.
  void prepareSiteTextures().then(() => { if (!disposed && field) schedule(); });
  let scenery: Scenery | undefined;
  function setScenery(next?: Scenery) {
    if (next === scenery) return;
    scenery?.dispose();
    scenery = next;
    ground.visible = !next;
    if (next) {
      scene.add(next.root);
      if (framed && inspecting) focus(framed);
    }
    renderer.shadowMap.needsUpdate = true;
    schedule();
  }
  const roofOrigin = new T.Vector3();
  const buildings = new T.Group();
  scene.add(buildings);
  let cutaway: string | undefined;
  let construction: ReturnType<typeof draftSurface>;
  let land: LandMeshes;
  let look: ReturnType<typeof createFieldLook> | undefined;
  let finish: ReturnType<typeof bindStructureWeather> | undefined;
  const weather = precipitation(scene, true);
  const route = createRouteScreen(scene, () => {
    renderer.shadowMap.needsUpdate = true;
    schedule();
  });
  let forecastMs = 0,
    last = 0,
    playing = !reduced.matches,
    sampleTime = -1;
  function draw(time: number) {
    frame = 0;
    if (!field || !host.clientWidth || !host.clientHeight || document.hidden || trial?.open) {
      last = 0;
      return;
    }
    // Older drafts have animated particles but no time controls.
    if (!field.weather.cycle) playing = !reduced.matches;
    const tick = route.time();
    if (tick === undefined && playing && last) forecastMs += Math.max(0, Math.min(200, time - last));
    const clock = tick ?? forecastMs;
    last = tick === undefined ? time : 0;
    const w = field.weather;
    const front = weatherAt(w, clock);
    finish?.(front);
    const seconds = reduced.matches ? 0 : clock / 1000;
    const reference = spot && referenceLight(spot, field.sightScale);
    if (reference) reference.elapsedMs = tick ?? 0;
    const eye = look && scenery && reference && spot?.layer !== undefined
      ? { light: reference, layer: spot.layer } : undefined;
    const firstPerson = !!eye;
    let edge = 0;
    if ((inside || inspecting) && look) {
      const distance = inspecting ? orbit.getDistance()
        : spot && spot.layer === undefined ? Math.hypot(spot.dx, spot.dy, spot.dz) : 0;
      const gaze = inspecting ? orbit.target : spot && spot.layer === undefined ? roofOrigin : camera.position;
      edge = scenery?.update(gaze, seconds, front, eye) ?? 0;
      look.update(camera.position, seconds, front, fog, sun, ambient, distance, distance ? 0 : edge, firstPerson);
    } else {
      const range = inside ? 360 : Math.max(150, orbit.getDistance());
      fog.density = ((front.fog / 100) * (inside ? 1.8 : 1.12)) / range;
      fog.color.set(palettes[field.world].sky).multiplyScalar(0.5 + front.light / 100);
      sun.intensity = 0.1 + 0.033 * front.light;
      ambient.intensity = 0.19 + 0.015 * front.light;
    }
    scene.background = inside && !look ? fog.color : null;
    // The selected weather phase is the opening of a fresh trial. The
    // lantern starts at t=0 there. Along a route it follows the walking clock.
    lamp.visible = !!look && spot?.layer !== undefined;
    if (lamp.visible && spot && reference) {
      const yaw = Math.atan2(orbit.target.z - camera.position.z, orbit.target.x - camera.position.x);
      const { pollution } = reference;
      const ms = reduced.matches ? 0 : (tick ?? 0);
      const pulse = ms ? r100MaterialPressure(ms, field.motionPeriod) : 0;
      setKeeperLamp(lamp, spot.x, spot.y, spot.altitude - keeperEyeHeight, yaw, pollution, ms / 1000, pulse);
      if (!lampOn) lamp.intensity = 0;
    }
    weather.update(
      front,
      spot && spot.layer === undefined ? roofOrigin : inside ? camera.position : orbit.target,
      clock / 1000,
      construction,
      inside || inspecting ? 535 : span * 1.12,
      reduced.matches,
      firstPerson,
    );
    if (tick !== undefined) {
      route.describe(camera);
      const conditions = document.getElementById('route-storm');
      if (conditions) conditions.textContent = front.sky === 'clear'
        ? skies[front.sky] : skies[front.sky] + ' · 强度 ' + Math.round(front.intensity);
    } else if (w.cycle && (time - sampleTime >= 80 || sampleTime < 0 || !playing)) {
      updateForecast(w, clock, playing);
      const exposure = document.getElementById('front-exposure');
      if (exposure && spot) {
        exposure.hidden = false;
        const line = localWeather(spot, front);
        if (exposure.textContent !== line) exposure.textContent = line;
      }
      sampleTime = time;
    }
    if (tick === undefined && playing && ((w.sky !== 'clear' && (w.cycle || !reduced.matches)) || (scenery && !reduced.matches))) schedule();
    if (firstPerson && scenery && spot && reference) {
      scenery.renderEye(renderer, scene, camera, seconds, sightRadius(spot, field), reference.pollution, edge);
    } else renderer.render(scene, camera);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function refreshPins() {
    scene.remove(symbols);
    clear(symbols);
    symbols = spot || inspecting ? new T.Group() : markers(field!, inside);
    scene.add(symbols);
    const f = field!;
    const sceneLight = inside || inspecting;
    if (sceneLight && construction && f.weather.cycle)
      look ??= createFieldLook(scene, f, construction, land, sightRadius({ x: 0, y: 0 }, f));
    look?.setVisible(sceneLight);
    const close = sceneLight && !!look;
    renderer.toneMapping = close ? T.ACESFilmicToneMapping : T.NoToneMapping;
    renderer.toneMappingExposure = close ? 1.18 : 1;
    // A fixed local shadow volume resolves doorways and bridge posts without
    // regenerating the depth map for every turn of the inspection camera.
    if (close) {
      sun.target.position.copy(inspecting ? orbit.target : camera.position);
      if (spot && spot.layer === undefined)
        sun.target.position.set(spot.x + spot.dx, spot.altitude + spot.dz, spot.y + spot.dy);
      if (f.world === 'ruptured-film') sun.position.set(130, 211, 37);
      else if (f.world === 'cinder-ridge') sun.position.set(233, 97.4, -97.86);
      else sun.position.set(125, 208, -83);
      sun.position.multiplyScalar(2.5).add(sun.target.position);
    } else {
      sun.color.set(palettes[f.world].sun);
      ambient.color.set(0xe4f6ff);
      ambient.groundColor.set(0x919299);
      sun.target.position.set((f.cols * f.unit) / 2, 0, (f.rows * f.unit) / 2);
      sun.position.set(-0.8, 1.1, 0.54).multiplyScalar(span).add(sun.target.position);
    }
    const s = close ? 345 : span * 0.54;
    sun.shadow.normalBias = close ? .32 : 1.6;
    Object.assign(sun.shadow.camera, { left: -s, right: s, bottom: -s, top: s, far: close ? 1350 : span * 3 });
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  function view(eye: boolean, place?: WeatherSpot) {
    if (!field) return;
    framed = undefined;
    spot = place;
    if (place && place.layer === undefined) roofOrigin.set(...roofWeatherOrigin(place));
    const spawn = field.pins.find((p) => p.kind === 'spawn');
    inside = !!place || (!!spawn && eye);
    camera.fov = place && place.layer === undefined ? 49 : inside ? groveFieldOfView : 36;
    project();
    orbit.enablePan = orbit.enableZoom = !inside;
    // OrbitControls measures from the positive Y axis to the eye. At
    // a playable eye height, its horizon is the player's zero pitch.
    const playable = place?.layer !== undefined;
    orbit.minPolarAngle = playable ? Math.PI / 2 + crystalPitch.min : 0;
    orbit.maxPolarAngle = playable
      ? Math.PI / 2 + crystalPitch.max
      : inside ? Math.PI - 0.05 : Math.PI / 2 - 0.04;
    orbit.minDistance = inside ? 0.01 : 36;
    orbit.maxDistance = span * 15;
    if (place) {
      // Rotate around a point immediately in front of the eye. A long
      // orbit arm would take the viewer through the doorway or rail.
      atSpot(place);
    } else if (inside && spawn) {
      const { x, y } = spawn;
      camera.position.set(x, heightAt(field, x, y) + keeperEyeHeight, y);
      orbit.target.copy(camera.position).add(new T.Vector3(0.1, -0.012, 0));
    } else {
      const w = field.cols * field.unit,
        h = field.rows * field.unit;
      orbit.target.set(w / 2, 0, h / 2);
      const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
      const back = new T.Vector3(0.17, 0.78, 0.65).normalize();
      const right = new T.Vector3().crossVectors(camera.up, back).normalize();
      const up = new T.Vector3().crossVectors(back, right),
        p = new T.Vector3();
      // Fit the actual shoreline and rock crests, allowing for foreshortening.
      let d = span * 0.7;
      for (const object of ground.children)
        if (object instanceof T.Mesh) {
          const positions = object.geometry.getAttribute('position');
          for (let i = 0; i < positions.count; i++) {
            p.fromBufferAttribute(positions, i).sub(orbit.target);
            const radius = Math.max(Math.abs(p.dot(right)) / camera.aspect, Math.abs(p.dot(up)));
            d = Math.max(d, p.dot(back) + (radius * 1.1) / tan);
          }
        }
      camera.position.copy(back).multiplyScalar(d).add(orbit.target);
    }
    orbit.update();
    fit = !inside;
    refreshPins();
    schedule();
  }

  function atSpot(place: WeatherSpot) {
    camera.position.set(place.x, place.altitude, place.y);
    orbit.target.copy(camera.position).add(new T.Vector3(place.dx, place.dz, place.dy).setLength(0.1));
  }

  function seekRoute(f: Field, session: Playback, follow: boolean) {
    if (!construction || field !== f) return;
    const first = route.time() === undefined || spot?.id !== 'route';
    const place = route.seek(f, session, construction, follow);
    if (first) {
      view(false, place);
    } else {
      spot = place;
      atSpot(place);
      orbit.update();
      if (sun.target.position.distanceTo(camera.position) > 80) refreshPins();
    }
    // Moving a patrol changes the shadow map even if the eye is stationary.
    renderer.shadowMap.needsUpdate = true;
    schedule();
  }

  // Repeated clicks step through actual instances. The selected object's
  // world transform includes any private scale and yaw applied by its pile.
  let lastProp: T.Mesh | undefined;
  function focusProp(key: PropKey) {
    if (!field) return;
    const parent = key === 'looseCover' ? buildings : scenery?.root;
    if (!parent) return;
    const found: T.Mesh[] = [];
    parent.updateWorldMatrix(true, true);
    parent.traverse(o => {
      if (o instanceof T.Mesh && o.userData.riftProp === key) found.push(o);
    });
    if (!found.length) return;
    const index = lastProp ? (1 + found.indexOf(lastProp)) % found.length : 0;
    const node = found[index]!;
    lastProp = node;
    if (inside) view(false);
    fit = false;
    framed = undefined;
    const {target:center,position} = propCamera(node,key,camera,scenery?[buildings,scenery.root]:[buildings]);
    camera.position.copy(position);
    orbit.target.copy(center);
    orbit.update();
    refreshPins();
    schedule();
    return {index:index+1, count:found.length, x:Math.round(center.x), y:Math.round(center.z)};
  }

  function focus(p: Facility) {
    if (!field) return;
    if (inside) view(false);
    fit = false;
    framed = p;
    const pose = facilityCamera(field, p, camera.aspect, camera.fov, scenery?.root, cutaway === p.id);
    orbit.target.copy(pose.target);
    camera.position.copy(pose.position);
    orbit.update();
    if (inspecting) refreshPins();
    schedule();
  }

  function update(next: Field, place?: WeatherSpot, detail = false, openRoom?: string) {
    const modeChanged = inspecting !== detail;
    inspecting = detail;
    const changed = next.record !== field?.record;
    const rebuild =
      changed ||
      next.edits !== field?.edits ||
      next.pins !== field?.pins ||
      next.meshes !== field?.meshes ||
      next.heights !== field?.heights ||
      next.land !== field?.land;
    const pinsChanged = next.pins !== field?.pins;
    field = next;
    sampleTime = -1;
    if (rebuild) {
      route.clear();
      setScenery();
      // Follow an inspected structure through moves and undo. Orbit input
      // clears framed, so normal rebuilds respect a manually placed camera.
      const id = framed?.id;
      framed = id && !changed ? facilities(next).find((p) => p.id === id && !p.hidden) : undefined;
      look?.dispose();
      look = undefined;
      scene.remove(ground);
      clear(ground);
      construction = draftSurface(next);
      ({ group: ground, land } = terrain(next));
      scene.add(ground);
      span = Math.hypot(next.cols, next.rows) * next.unit;
    }
    if (rebuild || openRoom !== cutaway) {
      cutaway = openRoom;
      clear(buildings);
      // Keep the complete surface for precipitation, navigation and trials.
      // Change only the structure meshes, preserving the terrain and camera.
      const section = construction && openRoom ? roomCutaway(construction, openRoom) : undefined;
      if (section) buildings.add(section.patch, section.edge);
      const model = section?.model ?? construction;
      const parts = model ? buildRiftStructures(model) : [];
      renderer.localClippingEnabled = !!section?.habitat;
      if (construction && section?.habitat) {
        // Draw the rain mask above the raised rails and grates.
        section.patch.position.y = section.edge.position.y = 1.25;
        buildings.add(...habitatSection(construction, section.habitat, parts));
      }
      for (const part of parts) buildings.add(part);
      finish = next.weather.cycle ? bindStructureWeather(parts) : undefined;
      renderer.shadowMap.needsUpdate = true;
    }
    if (changed) {
      forecastMs = 0;
      last = 0;
      playing = !reduced.matches;
    }
    if (changed || place?.id !== spot?.id || (place && rebuild)) {
      view(false, place);
    } else if (rebuild || pinsChanged || modeChanged) {
      if (inside) {
        const spawn = next.pins.find((pin) => pin.kind === 'spawn');
        if (spawn) {
          const offset = orbit.target.clone().sub(camera.position);
          camera.position.set(spawn.x, heightAt(next, spawn.x, spawn.y) + keeperEyeHeight, spawn.y);
          orbit.target.copy(camera.position).add(offset);
          orbit.update();
        }
      }
      refreshPins();
    }
    if (rebuild && framed) focus(framed);
    schedule();
  }
  const size = new T.Vector2();
  function project() {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;
    // A narrow editor must not crop the first visible patrol or the
    // doorway. Only overhead inspections use the entire available panel.
    const fixed = inside && (!spot || spot.layer !== undefined);
    const w = fixed ? Math.min(clientWidth, clientHeight * groveAspect) : clientWidth;
    const h = fixed ? w / groveAspect : clientHeight;
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', margin: 'auto',
      width: fixed ? w + 'px' : '100%', height: fixed ? h + 'px' : '100%',
    });
    renderer.getSize(size);
    if (w !== size.x || h !== size.y) renderer.setSize(w, h, false);
    camera.aspect = fixed ? groveAspect : w / h;
    camera.near = fixed ? groveClip.near : 0.5;
    camera.far = fixed ? groveClip.far : 40000;
    camera.updateProjectionMatrix();
  }
  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    project();
    if (framed) focus(framed);
    else if (fit) view(false);
    schedule();
  }
  function moved() {
    if (route.time() !== undefined) {
      pause?.();
      route.turn();
    }
    framed = undefined;
    fit = false;
  }
  // Moving the inspection target past the lit area only requires a shadow
  // update at the end of the drag. Turning in place reuses the same map.
  function recenter() {
    if (inspecting && orbit.target.distanceTo(sun.target.position) > 80) {
      refreshPins();
      schedule();
    }
  }
  orbit.addEventListener('end', recenter);
  orbit.addEventListener('start', moved);
  orbit.addEventListener('change', schedule);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', schedule);
  trial?.addEventListener('close', schedule);
  resize();
  return {
    update,
    focus,
    focusProp,
    seekRoute,
    leaveRoute() {
      if (route.time() === undefined) return;
      route.clear();
      last = 0;
      view(false);
    },
    setScenery,
    hasScenery: () => !!scenery,
    showLamp(on: boolean) {
      lampOn = on;
      schedule();
    },
    forecast: () => ({ clock: forecastMs, playing, look: weatherLook(spot, camera.position, orbit.target) }),
    seek(ms: number, play = false) {
      forecastMs = ms;
      playing = play;
      last = 0;
      sampleTime = -1;
      schedule();
    },
    reset: () => view(false),
    eye: () => view(true),
    dispose() {
      disposed = true;
      route.clear();
      setScenery();
      observer.disconnect();
      document.removeEventListener('visibilitychange', schedule);
      reduced.removeEventListener('change', schedule);
      trial?.removeEventListener('close', schedule);
      cancelAnimationFrame(frame);
      orbit.removeEventListener('end', recenter);
      orbit.removeEventListener('start', moved);
      orbit.removeEventListener('change', schedule);
      orbit.dispose();
      look?.dispose();
      look = undefined;
      clear(ground);
      clear(buildings);
      clear(symbols);
      weather.dispose();
      finish = undefined;
      sun.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
