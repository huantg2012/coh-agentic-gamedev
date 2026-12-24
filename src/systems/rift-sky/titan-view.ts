import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import type { Vector2 } from '@/types/game-types';
import type { TitanHunt } from '../titan-hunt';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { titanFile, type ModelBank } from '../crystal/models';
import { creatureBounds, CreatureSelection, type CreatureView } from '../crystal/creature-screen';
import { strikeMark } from './strikes';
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
  const trail = wake(group, r.kind, pulse);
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
        shader.fragmentShader =
          'uniform vec3 titanRim,titanAir; uniform float titanPulse;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            float edge = pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.8);
            outgoingLight += diffuseColor.rgb*.24 + titanRim*edge*(.083+.21*titanPulse);
            float airDepth = length(vViewPosition)*.00153;
            outgoingLight = mix(titanAir, outgoingLight, exp(-airDepth*airDepth));
            #include <opaque_fragment>`,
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
  function perform(t: number, power: number, hit: number, elapsed?: number) {
    const u = elapsed ?? -1;
    const weight = ease((u + 0.6) / 0.54) * (1 - ease((u - last - 0.74) / 0.63));
    const at =
      u < 0
        ? u
        : u <= wind
          ? (u * authored.windupMs) / r.windupMs
          : (authored.windupMs + 2 * authored.spacingMs) / 1000 +
            (u < last ? ((u - last) * authored.spacingMs) / r.spacingMs : u - last);
    cruise.time = t % cruise.getClip().duration;
    strike.time = T.MathUtils.clamp(at + 0.6, 0, strike.getClip().duration);
    cruise.setEffectiveWeight(1 - weight);
    strike.setEffectiveWeight(weight);
    mixer.update(0);
    pulse.value = power * 0.63 + hit;
    for (const [m, intensity] of glow) m.emissiveIntensity = intensity * (1 + 2.22 * pulse.value);
    trail(t);
  }
  return { group, perform };
}

export function titanView(
  scene: T.Scene,
  hunt: TitanHunt,
  spawn: Vector2,
  models: ModelBank,
  glass?: HTMLElement,
) {
  const r = hunt.rules,
    whale = r.kind === 'whale',
    kiln = r.kind === 'kiln';
  const { group, perform } = titanActor(r, models, true);
  scene.add(group);
  const detail = new CreatureSelection('titan', group);
  const bounds = creatureBounds('titan/' + r.kind);
  const marks = Array.from({ length: kiln ? 3 : 1 }, (_, i) => strikeMark(scene, hunt, i));
  // World-space penumbra. It moves with the pass, not the camera.
  const shade = new T.Mesh(
    new T.PlaneGeometry(245, 169),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 xy;
     void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 xy;
     void main(){gl_FragColor=vec4(.003,.006,.012,.46*(1.-smoothstep(.0,1.,length(xy))));}`,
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
  return (ms: number, pos: Vector2, ended = false, view?: CreatureView) => {
    const first = hunt.marks[0],
      next = hunt.marks[hunt.resolved],
      last = hunt.marks[hunt.marks.length - 1];
    const t = ms / 1000,
      arrival = first === undefined;
    if (ended) {
      banner.hidden = true;
      return false;
    }
    for (const [i, mark] of marks.entries()) mark(hunt.marks[i], ms);
    const intro = arrival && ms > 2900 && ms < 6400;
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
    // Approach the first clearing. Later dives follow the lock's axis.
    // Between flyovers the creature disappears above the cloud deck.
    const out = last ? ease((ms - last.dueMs - 780) / 4100) : ease((ms - 5700) / 5100);
    const approach = first ? 1 - ease((ms - hunt.startedMs) / 1710) : 0;
    const altitude = out + approach;
    group.visible = altitude < 1;
    shade.visible = altitude < 0.32;
    if (!group.visible) {
      detail.reset();
      return !banner.hidden;
    }
    const power = first ? ease((ms - hunt.startedMs) / r.windupMs) * (1 - ease((ms - last!.dueMs) / 720)) : 0;
    const age = hunt.resolved ? ms - hunt.marks[hunt.resolved - 1]!.dueMs : Infinity;
    const hit = Math.exp(-age * 0.0037);
    const angle = first?.yaw ?? 0;
    const home = first ?? spawn;
    // The introductory pass leaves the upper strip clear for the control
    // hints. On the attack the head comes close to the locked ground mark.
    const height = arrival ? (whale ? 68 : kiln ? 76 : 64) : whale ? 83 : kiln ? 84 : 73;
    const along = (arrival ? (whale ? 265 : 248) : whale ? 184 : kiln ? 209 : 219) + altitude * 96;
    const across =
      (arrival ? (whale ? -83 : kiln ? -65 : -77) : -20) +
      (whale ? 14 : 5) * Math.sin(t * 0.6) +
      (whale ? 13 : 2) * (arrival ? t : (ms - hunt.startedMs) / 1000);
    const x = home.x + Math.cos(angle) * along - Math.sin(angle) * across;
    const z = home.y + Math.sin(angle) * along + Math.cos(angle) * across;
    const y = height + altitude * altitude * 485 + Math.sin(t * 1.1) * 2.3 - 6 * power - 9 * hit;
    group.position.set(x, y, z);
    group.rotation.set(
      (whale ? -0.046 : 0.045) + 0.03 * Math.sin(t * 0.94),
      -angle + (whale ? -0.42 : kiln ? -1.25 : arrival ? -0.79 : -1.09) + 0.09 * Math.cos(t * 0.46),
      0.05 * Math.sin(t * 0.77),
      'YXZ',
    );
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
    shade.position.set(x - 127 * Math.cos(angle), 1.14, z - 127 * Math.sin(angle));
    shade.rotation.z = -angle;
    perform(t, power, hit, first ? (ms - hunt.startedMs) / 1000 : undefined);
    return !banner.hidden;
  };
}
