import * as T from 'three';
import { floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import type { Vector2 } from '@/types/game-types';
import type { TitanHunt } from '../titan-hunt';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { titanFile, type ModelBank } from '../crystal/models';
import { creatureBounds, CreatureSelection, cullSkin, type CreatureView } from '../crystal/creature-screen';
import { Passage } from './passage';
import { muscles } from './muscles';
import { drapePlane, strikeMark } from './strikes';
import { wake } from './wake';

const ease = (u: number) => T.MathUtils.smoothstep(u, 0, 1);
/** The clock belongs to the expedition. Sample the two Blender actions at
 * absolute times, including after a resume or a scrub in the showroom. */
export function titanActor(r: TitanRules, models: ModelBank, inWorld = false) {
  const entry = models.get(titanFile(r.kind));
  if (!entry) throw new Error('缺少巨兽模型 ' + r.name);
  const body = clone(entry.root);
  const group = new T.Group();
  group.name = r.name;
  group.add(body);
  const mixer = new T.AnimationMixer(body);
  function take(name: string) {
    const clip = entry?.clips.find((c) => c.name === name && c.duration > 0);
    if (!clip) throw Error(r.name + ' 缺少动作 ' + name);
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play();
    action.paused = action.clampWhenFinished = true;
    return action;
  }
  const cruise = take('Patrol'),
    strike = take('Strike');
  const authored = RIFT_TITANS.find((v) => v.kind === r.kind)!;
  const pulse = new T.Uniform(0);
  const cover = new T.Uniform(1);
  const rig = inWorld ? muscles(body, r.kind) : undefined;
  const passage = new Passage(r.kind);
  const glow = new Map<T.MeshStandardMaterial, number>();
  const rim = new T.Color(r.kind === 'whale' ? 0x6dd3eb : r.kind === 'kiln' ? 0xffbc76 : 0xc5aeff);
  const air = new T.Color(r.kind === 'whale' ? 0x1b3443 : r.kind === 'kiln' ? 0x522d22 : 0x39324a);
  body.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial)) return;
    const material = (mesh.material = mesh.material.clone());
    // Ground fog would erase the animal before the warning starts. The
    // high layer keeps its own light and blends into the distant sky.
    if (inWorld) {
      material.fog = false;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.titanRim = { value: rim };
        shader.uniforms.titanAir = { value: air };
        shader.uniforms.titanPulse = pulse;
        shader.uniforms.titanCover = cover;
        shader.fragmentShader =
          'uniform vec3 titanRim,titanAir; uniform float titanPulse,titanCover;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            // Let the body disappear into the upper mist without treating
            // twelve overlapping opaque skins as transparent surfaces.
            if (titanCover < 1.) {
              float d = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
              if (d >= titanCover) discard;
            }
            float edge = pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.8);
            outgoingLight += diffuseColor.rgb*.24 + titanRim*edge*(.083+.21*titanPulse);
            float airDepth = length(vViewPosition)*.00153;
            outgoingLight = mix(titanAir, outgoingLight, exp(-airDepth*airDepth));
            #include <opaque_fragment>
            // High layer in Haze. Opaque depth still handles occlusion.
            gl_FragColor.a = 0.;`,
          );
      };
      material.customProgramCacheKey = () => 'rift-titan';
    }
    if (material.emissive.getHex() !== 0) glow.set(material, material.emissiveIntensity);
  });
  // A saved trip can still have different timings from the latest CSV.
  // Retime the lead-up and the three foundry beats independently.
  const last = (r.windupMs + 2 * r.spacingMs) / 1000;
  const wind = r.windupMs / 1000;
  const anchor = new T.Object3D();
  const trail = wake(group, r.kind, pulse, cover, anchor, inWorld);
  let patrolOffset = 0;
  function phaseAt(time: number, attacking: boolean) {
    return attacking ? passage.clock(time, wind, r.spacingMs / 1000) : time;
  }
  function sample(time: number, attacking: boolean, reduced: boolean) {
    const u = attacking ? time : -1;
    const weight = ease((u + 0.6) / 0.54) * (1 - ease((u - last - 0.74) / 0.63));
    const at =
      u < 0
        ? u
        : u <= wind
          ? (u * authored.windupMs) / r.windupMs
          : (authored.windupMs + 2 * authored.spacingMs) / 1000 +
            (u < last ? ((u - last) * authored.spacingMs) / r.spacingMs : u - last);
    const length = cruise.getClip().duration;
    cruise.time = (time + patrolOffset) % length;
    if (cruise.time < 0) cruise.time += length;
    strike.time = T.MathUtils.clamp(at + 0.6, 0, strike.getClip().duration);
    cruise.setEffectiveWeight(1 - weight);
    strike.setEffectiveWeight(weight);
    rig?.restore();
    mixer.update(0);
    const phase = phaseAt(time, attacking);
    rig?.apply(phase, attacking, reduced);
    if (inWorld) {
      passage.pose(anchor, phase, attacking, reduced);
      anchor.updateMatrix();
    }
    return phase;
  }
  function perform(t: number, power: number, hit: number, elapsed?: number, reduced = false) {
    // Keep the workshop's original clip clock. In a live pass the Patrol
    // crossover is phase-matched to the pre-roll at the head of Strike.
    const time = elapsed ?? t,
      attacking = elapsed !== undefined;
    patrolOffset = !attacking ? 0 : inWorld ? 0.6 : t - time;
    trail.emit(time, attacking, reduced, sample);
    sample(time, attacking, reduced);
    trail.place();
    pulse.value = power * 0.63 + hit * (reduced ? 0.36 : 1);
    for (const [m, intensity] of glow) m.emissiveIntensity = intensity * (1 + 2.22 * pulse.value);
  }
  return { group, perform, cover, passage, phaseAt };
}

export function titanView(
  scene: T.Scene,
  hunt: TitanHunt,
  spawn: Vector2,
  models: ModelBank,
  glass?: HTMLElement,
  terrain?: RiftSurface,
) {
  const r = hunt.rules,
    kiln = r.kind === 'kiln';
  const { group, perform, cover, passage, phaseAt } = titanActor(r, models, true);
  const reduction = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  scene.add(group);
  const detail = new CreatureSelection('titan', group);
  const bounds = creatureBounds('titan/' + r.kind);
  if (bounds) cullSkin(group, bounds.sweep);
  const marks = Array.from({ length: kiln ? 3 : 1 }, (_, i) => strikeMark(scene, hunt, i, terrain));
  // World-space penumbra. It moves with the pass, not the camera.
  const shade = new T.Mesh(
    new T.PlaneGeometry(245, 169, terrain ? 32 : 1, terrain ? 22 : 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: 0 } },
      vertexShader: `varying vec2 xy;
     void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 xy; uniform float strength;
     void main(){gl_FragColor=vec4(.003,.006,.012,strength*(1.-smoothstep(.0,1.,length(xy))));}`,
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  scene.add(shade);
  const banner = document.createElement('div');
  banner.className = 'titan-call';
  banner.hidden = true;
  const title = document.createElement('strong'),
    action = document.createElement('span'),
    bar = document.createElement('i');
  title.textContent = r.name;
  banner.append(title, action, bar);
  glass?.append(banner);
  return (ms: number, pos: Vector2 & {layer?: number}, ended = false, view?: CreatureView) => {
    const first = hunt.marks[0],
      next = hunt.marks[hunt.resolved],
      last = hunt.marks[hunt.marks.length - 1];
    const t = ms / 1000,
      arrival = first === undefined;
    if (ended) {
      banner.hidden = true;
      return false;
    }
    // The simulation only exposes a strike on the player's current layer.
    // A resumed pass may start on the opposite floor; defer painting its
    // exposure texture until the player first enters the threatened layer.
    for (const [i, draw] of marks.entries()) {
      const mark = hunt.marks[i];
      draw(terrain && mark?.layer !== (pos.layer ?? 0) ? undefined : mark, ms);
    }
    const intro = !hunt.friendly && arrival && ms > 2900 && ms < 6400;
    banner.hidden = !next && !intro;
    if (!banner.hidden) {
      const danger = hunt.marks.slice(hunt.resolved).some((m) => hunt.threatens(m, pos));
      const remaining = hunt.marks.length - hunt.resolved;
      const outside = kiln ? '已避开　留意余下 ' + remaining + ' 击' : '已离开险区　等冲击过去';
      const instruction = intro ? '无法击杀　留意地面预兆' : danger ? r.warning : outside;
      if (action.textContent !== instruction) action.textContent = instruction;
      banner.dataset.risk = intro ? 'intro' : danger ? 'danger' : 'safe';
      if (next)
        bar.style.transform =
          'scaleX(' + Math.max(0, (next.dueMs - ms) / (hunt.resolved ? r.spacingMs : r.windupMs)) + ')';
    }
    group.visible = last ? ms < last.dueMs + 4880 : ms < 10800;
    shade.visible = group.visible;
    if (!group.visible) {
      detail.reset();
      return !banner.hidden;
    }
    const power = first ? ease((ms - hunt.startedMs) / r.windupMs) * (1 - ease((ms - last!.dueMs) / 720)) : 0;
    const age = hunt.resolved ? ms - hunt.marks[hunt.resolved - 1]!.dueMs : Infinity;
    const hit = Math.exp(-age * 0.0037);
    const angle = first?.yaw ?? 0,
      home = first ?? spawn;
    const elapsed = first ? (ms - hunt.startedMs) / 1000 : undefined;
    const phase = phaseAt(elapsed ?? t, !arrival);
    const reduced = reduction?.matches ?? false;
    cover.value = passage.pose(group, phase, !arrival, reduced);
    const { x: along, y, z: across } = group.position;
    const x = home.x + Math.cos(angle) * along - Math.sin(angle) * across;
    const z = home.y + Math.sin(angle) * along + Math.cos(angle) * across;
    group.position.set(x, y + floorHeight(terrain, home.x, home.y, first?.layer), z);
    group.rotation.y -= angle;
    group.updateMatrix();
    // Protect the complete entrance and every strike in a volley. Once
    // the introductory banner clears the departing titan may use LOD 2.
    const protectedPass = arrival ? ms < detail.rule.openingMs : !!next || (!!last && ms <= last.dueMs);
    detail.follow(
      view,
      bounds && view?.project(bounds.body, group.matrix),
      Math.hypot(x - pos.x, z - pos.y, y),
      ms,
      false,
      protectedPass,
    );
    shade.position.set(x - 1.04 * y * Math.cos(angle), 1.14, z - 1.04 * y * Math.sin(angle));
    shade.rotation.z = group.rotation.y - Math.PI * 0.5;
    shade.material.uniforms.strength!.value =
      cover.value * (1 - ease((y - 74) / 74)) * (reduced ? 0.2 : 0.45);
    if (terrain) {
      shade.visible = shade.material.uniforms.strength!.value > .001;
      if (shade.visible) drapePlane(shade.geometry, terrain, shade.position.x, shade.position.z, shade.rotation.z, first?.layer);
    }
    // Ground warnings and shade are independent of the high animal.
    // Re-enter at the current absolute pose, including in mid-volley.
    if (bounds && view && view.project(bounds.sweep, group.matrix) < 0) group.visible = false;
    if (group.visible) perform(t, power, hit, elapsed, reduced);
    return !banner.hidden;
  };
}
