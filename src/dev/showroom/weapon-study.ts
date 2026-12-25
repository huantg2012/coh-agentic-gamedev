import * as T from 'three';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { catalog } from '@/systems/arsenal/catalog';
import { describe, trial } from '@/systems/arsenal/describe';
import { poseAt } from '@/systems/arsenal/choreography';
import { motions } from '@/systems/arsenal/motion';
import { Hands } from '@/systems/crystal/equipment';
import { handScale } from '@/systems/crystal/gear-hand';
import type { ModelBank } from '@/systems/crystal/models';
import type { Exhibit } from './catalog';
import { hammerDrafts, hammerTake, type HammerVersion } from './hammer-take';
import { strikePad } from './strike-pad';
import { measureSpeeds, type SpeedSeries } from './speed-series';

export const studyFps = 60;
export type WeaponStudy = Awaited<ReturnType<typeof weaponStudy>>;

/** Rebuild the field's close-up from a neutral loadout. The archived GLB
 * contains the world-space actor and never drives the first-person arms. */
export async function weaponStudy(base: Exhibit, assets: ModelBank) {
  const id = base.id.slice('outfit/'.length);
  const plan = describe(trial(catalog[id]!, 0)).a!;
  const motion = motions[id]!;
  const hands = new Hands(assets, { weapon: id, coat: null, mask: null, charm: null, tools: [] });
  let pad: ReturnType<typeof strikePad> | undefined;
  function dispose() {
    pad?.dispose();
    hands.disposeKit();
    hands.scene.environment?.dispose();
    hands.scene.traverse((o) => {
      if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      // The lamp clones these two materials. The other meshes share the catalogue's resources.
      if (o instanceof T.Mesh && (o.name === 'Glass' || o.name === 'Wick')) o.material.dispose();
    });
  }
  try {
    await hands.ready;
    if (!hands.scene.getObjectByName(id)) throw Error('无法装配' + base.name);
  } catch (error) {
    dispose();
    throw error;
  }
  const frame = createPresentationFrame();
  frame.player.weaponDefinitionId = id;
  frame.player.facing = -Math.PI / 2;
  const bar = hands.scene.getObjectByName('bar')!;
  const lantern = hands.scene.getObjectByName('lantern')!;
  const guide = new T.Group();
  let showPad = true, usePad = false;
  function updatePad() {
    if (!pad) return;
    if (showPad && usePad && lantern.visible) {
      if (!pad.root.parent) guide.add(pad.root);
    } else pad.root.removeFromParent();
  }
  function togglePad(on: boolean) {
    showPad = on;
    updatePad();
  }
  const isolate = (on: boolean) => {
    hands.leftArm.anchor.visible = lantern.visible = !on;
    updatePad();
  };
  // Each arm is rooted at the palm. Its final bone starts at the elbow,
  // so include the tip of that bone when looking at the arm from the side.
  const shoulders = [hands.leftArm, hands.rightArm].map((arm) => {
    const shoulder = new T.Object3D();
    shoulder.position.y = arm.rig.userData.upper_mm / 1000;
    arm.rig.getObjectByName(arm === hands.rightArm ? 'R_Upper' : 'L_Upper')!.add(shoulder);
    return shoulder;
  });
  const shoulder = shoulders[1]!;
  const elbow = shoulder.parent!;
  const wrist = hands.rightArm.palm;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  function elbowAngle() {
    elbow.getWorldPosition(a);
    return T.MathUtils.radToDeg(wrist.getWorldPosition(b).sub(a).angleTo(shoulder.getWorldPosition(c).sub(a)));
  }

  const hammer = motion.track === 'drop';
  const draft = id === 'claw_hammer' ? hammerTake(hands, bar, lantern) : undefined;
  // Use the calibrated striking point in grip space. For moving links and
  // projectiles only the grip belongs to the rigid transform of the bar.
  const point = hammer ? new T.Vector3(motion.edge_x / 1000, motion.edge_y / 1000, 0) : new T.Vector3();
  let preview = false;
  const position = () => (preview && draft ? draft.face : point).clone().applyQuaternion(bar.quaternion).add(bar.position);
  function take(name: string, hits: boolean[], rate: number, version: HammerVersion) {
    const prototype = version ? hammerDrafts[version] : undefined;
    const timing = prototype ?? plan;
    const attack = { ...plan, interval: timing.interval / rate, contact: timing.contact / rate };
    const { interval, contact } = attack;
    const seconds = interval * hits.length / 1000;
    const overhead = version >= 2;
    const withPad = overhead && hits.length === 1 && hits[0] === true;
    const strikes = hits.map((hit, i) => ({
      hit,
      start: i * interval,
      at: i * interval + contact,
      hold: hit ? (prototype ? prototype.hold / rate : Math.min(motion.hold, (interval - contact) * 0.16)) : 0,
    }));
    function sample(t: number) {
      const ms = t * 1000;
      const i = Math.min(hits.length - 1, Math.floor(ms / interval));
      // The study has its own lamp motion. Keep breathing out of its loop seam.
      frame.elapsedMs = prototype ? 0 : ms;
      const elapsed = ms - i * interval;
      frame.player.attack = poseAt(attack, prototype ? 0 : elapsed, hits[i], i + 1);
      hands.sample(frame, 0, 0);
      if (prototype) {
        draft!.sample(prototype, elapsed * rate, hits[i]!, hits.length === 2);
        if (withPad && pad) pad.sample(elapsed * rate - prototype.contact - prototype.hold);
      }
      if (usePad !== withPad) {
        usePad = withPad;
        updatePad();
      }
    }
    // Cache world points, not screen pixels. Orbiting while paused must
    // reproject the entire path without moving the current pose.
    const crests = overhead && strikes.length === 1 ? [
      { label: '肩最高约', node: shoulder, height: -Infinity, ms: 0 },
      { label: '肘最高约', node: elbow, height: -Infinity, ms: 0 },
      { label: '拳最高约', node: bar, height: -Infinity, ms: 0 },
    ] : [];
    let path: { p: T.Vector3; contact: boolean; dot: boolean; t: number }[] | undefined;
    function trace(time: number) {
      if (!path) {
        const contacts = new Set(strikes.map((s) => s.at / 1000));
        const times = new Set(contacts);
        // Draw the in-between motion as well as the dots at 60 Hz.
        const hz = studyFps * 4;
        for (let i = 0; i < seconds * hz; i++) times.add(i / hz);
        times.add(seconds);
        path = [...times].sort((x, y) => x - y).map((t) => {
          sample(t);
          // Read the solved arm and the actual grip, including chest motion.
          if (t <= contact / 1000) {
            for (const joint of crests) {
              const y = joint.node.getWorldPosition(b).y;
              if (y > joint.height) {
                joint.height = y;
                joint.ms = t * 1000;
              }
            }
          }
          return { t, p: position(), contact: contacts.has(t), dot: Number.isInteger(t * studyFps) };
        });
        sample(time);
      }
      return path;
    }
    // The overhead strokes go over the camera. Their projected peak is much earlier than
    // the top of the physical arc. Keep the older takes' screen cues intact.
    function landmarks(time: number) {
      if (!hammer || strikes.length !== 1) return;
      let highest = -Infinity, peak = 0, reentry: number | undefined;
      let above = false;
      for (const { p, t } of trace(time)) {
        if (t * 1000 >= contact) break;
        const screen = a.copy(p).project(hands.eye);
        const y = overhead ? p.y : screen.y;
        if (y > highest) {
          highest = y;
          peak = t * 1000;
        }
        if (overhead && above && screen.y <= 1 && Math.abs(screen.x) <= 1 && screen.z < 1) reentry = t * 1000;
        above = screen.y > 1 && screen.z < 1;
      }
      return { peak, reentry, crests };
    }
    let speeds: SpeedSeries | undefined;
    function velocity(time: number) {
      if (!draft || speeds) return speeds;
      // Measure the same four points for every mount. The game hit-test
      // marker is not necessarily the centre of the rendered hammer face.
      const cuts = strikes.flatMap(s => s.hold ? [s.at, s.at + s.hold] : []);
      try {
        speeds = measureSpeeds([0, ...cuts, seconds * 1000], rate, handScale, ms => {
          sample(ms / 1000);
          return [shoulder.getWorldPosition(a), elbow.getWorldPosition(b), bar.getWorldPosition(c), draft.facePosition()];
        });
        return speeds;
      } finally {
        sample(time);
      }
    }
    return { name, seconds, sample, strikes, trace, landmarks, velocity, version, withPad };
  }
  function set(prototype: HammerVersion) {
    return [
      take('命中', [true], 1, prototype),
      take('挥空', [false], 1, prototype),
      take('连击 · 空 → 中', [false, true], 1, prototype),
      take('攻速 ×1.25', [true], 1.25, prototype),
    ] as const;
  }
  const game = set(0);
  const versions = draft ? [game, set(1), set(2), set(3), set(4)] as const : undefined;
  if (versions) hands.scene.add(guide);
  let takes = game;
  const entry: Exhibit = {
    ...base,
    roots: hands.scene.children.filter((o) => !(o instanceof T.Light)),
    nearCamera: hands.eye,
    tick: game[0].sample,
    previewSeconds: game[0].seconds,
    takes: game.slice(1),
  };
  function selectDraft(version: HammerVersion) {
    takes = versions?.[version] ?? game;
    preview = takes !== game;
    entry.previewSeconds = takes[0].seconds;
    entry.tick = takes[0].sample;
    entry.takes = takes.slice(1);
    if (takes[0].withPad) {
      pad ??= strikePad();
      takes[0].sample(takes[0].strikes[0]!.at / 1000);
      pad.align(position(), bar.quaternion);
    }
    if (!preview) draft?.restore();
  }
  return {
    entry, dispose, shoulders, elbowAngle, position, isolate, selectDraft, togglePad,
    hasDraft: !!versions, get takes() { return takes; },
    traceName: hammer ? '锤头轨迹' : '握点轨迹',
  };
}

export function drawTrace(
  ctx: CanvasRenderingContext2D, camera: T.Camera, w: number, h: number,
  study: WeaponStudy, index: number, time: number,
) {
  const tmp = new T.Vector3();
  const screen = (p: T.Vector3) => {
    tmp.copy(p).project(camera);
    return { x: (1 + tmp.x) * w / 2, y: (1 - tmp.y) * h / 2, visible: Math.abs(tmp.z) <= 1 };
  };
  const path = study.takes[index]!.trace(time).map(({ p, contact, dot }) => ({ ...screen(p), contact, dot }));
  ctx.save();
  ctx.beginPath();
  let visible = false;
  for (const p of path) {
    if (p.visible) {
      if (visible) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    visible = p.visible;
  }
  ctx.strokeStyle = '#101a21bc';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.strokeStyle = '#ffbc70';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (const p of path) {
    if (!p.visible || (!p.dot && !p.contact)) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.contact ? 5 : 2.1, 0, Math.PI * 2);
    ctx.fillStyle = p.contact ? '#fff' : '#ffc788';
    ctx.fill();
  }
  const now = screen(study.position());
  if (now.visible) {
    ctx.beginPath();
    ctx.arc(now.x, now.y, 8, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}
