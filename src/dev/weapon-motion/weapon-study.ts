import * as T from 'three';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import type { WeaponBase } from '@/systems/arsenal/catalog';
import { describe, trial } from '@/systems/arsenal/describe';
import { poseAt } from '@/systems/arsenal/choreography';
import { deployment, motions } from '@/systems/arsenal/motion';
import { Hands } from '@/systems/crystal/equipment';
import { handScale } from '@/systems/crystal/gear-hand';
import type { ModelBank } from '@/systems/crystal/models';
import type { Exhibit } from '../showroom/catalog';
import { hammerDrafts, hammerTake, type HammerVersion, type SingleHammer } from '../showroom/hammer-take';
import { hammerCombo } from '../showroom/hammer-combo';
import { strikePad } from '../showroom/strike-pad';
import { measureAngles, measureSpeeds, type SpeedSeries } from '../showroom/speed-series';
import { gripController, type Hand } from '../showroom/grip/controller';
import { attackPoint, type AttackPoint } from './attack-point';

export const studyFps = 60;
export type WeaponStudy = Awaited<ReturnType<typeof weaponStudy>>;

/** Rebuild the field's close-up from a neutral loadout. The archived GLB
 * contains the world-space actor and never drives the first-person arms. */
export async function weaponStudy(base: WeaponBase, assets: ModelBank) {
  const { id } = base;
  const plan = describe(trial(base, 0)).a!;
  const motion = motions[id]!;
  const hands = new Hands(assets, { weapon: id, coat: null, mask: null, charm: null, tools: [] });
  const bar = hands.scene.getObjectByName('bar')!;
  const lantern = hands.scene.getObjectByName('lantern')!;
  const draft = id === 'claw_hammer' ? hammerTake(hands, bar, lantern) : undefined;
  let main: AttackPoint;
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
    main = draft ? { label: '锤面', detail: '跟踪平锤面中心。', position: draft.facePosition } : attackPoint(bar, plan);
  } catch (error) {
    dispose();
    throw error;
  }
  const frame = createPresentationFrame();
  frame.player.weaponDefinitionId = id;
  frame.player.facing = -Math.PI / 2;
  lantern.traverse(o => {
    if (o instanceof T.Mesh && o.name !== 'Glass' && o.name !== 'Wick') o.castShadow = o.receiveShadow = true;
  });
  const guide = new T.Group();
  let showPad = true, usePad = false, rightOnly = false, focus: Hand | undefined;
  function updatePad() {
    if (!pad) return;
    if (showPad && usePad && !rightOnly && !focus) {
      if (!pad.root.parent) guide.add(pad.root);
    } else pad.root.removeFromParent();
  }
  function togglePad(on: boolean) {
    showPad = on;
    updatePad();
  }
  function visibility() {
    hands.leftArm.anchor.visible = lantern.visible = focus ? focus === 'L' : !rightOnly;
    hands.rightArm.anchor.visible = bar.visible = focus !== 'L';
    updatePad();
  }
  const isolate = (on: boolean) => {
    rightOnly = on;
    visibility();
  };
  const closeUp = (hand?: Hand) => {
    focus = hand;
    visibility();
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
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  function elbowPose(side: Hand) {
    const hand = grip[side];
    hand.readArm();
    return {
      angle: T.MathUtils.radToDeg(b.subVectors(hand.w, hand.e).angleTo(c.subVectors(hand.s, hand.e))),
      aboveShoulder: (hand.e.y - hand.s.y) * 100 / handScale,
    };
  }

  const hammer = motion.track === 'drop';
  const grip = gripController(hands, id, shoulders, bar, lantern);
  const claw: AttackPoint = draft
    ? { label: '羊角', detail: '跟踪分叉羊角中最先接触靶面的叉尖。', position: draft.clawPosition }
    : main;
  let preview = false, active = main;
  const position = () => active.position();
  function take(slot: number, name: string, hits: boolean[], rate: number, version: HammerVersion, loop = false) {
    const sequence = version >= 9 ? hammerCombo(hits, loop) : undefined;
    const first = version === 9 || version === 10 ? 7 : version;
    const prototype = draft && first ? hammerDrafts[first] : undefined;
    const timing = prototype ?? plan;
    const attack = { ...plan, interval: timing.interval / rate, contact: timing.contact / rate };
    const { interval, contact } = attack;
    const seconds = (sequence ? sequence.duration / rate : interval * hits.length) / 1000;
    const physicalArc = !!draft && version >= 2;
    const withPad = physicalArc && (sequence ? hits.some(Boolean) : hits.length === 1 && hits[0] === true);
    const strikes = sequence ? sequence.strikes.map(s => ({
      hit: s.hit, claw: s.claw, point: s.claw ? claw : main, start: s.start / rate, at: s.at / rate, hold: s.hold / rate,
    })) : hits.map((hit, i) => ({
      hit,
      claw: version === 8,
      point: version === 8 ? claw : main,
      start: i * interval,
      at: i * interval + contact,
      hold: hit ? (prototype ? prototype.hold / rate : Math.min(motion.hold, (interval - contact) * 0.16)) : 0,
    }));
    function indexAt(ms: number) {
      let i = 0;
      while (i + 1 < strikes.length && ms + 1e-7 >= strikes[i + 1]!.start) i++;
      return i;
    }
    function sample(t: number) {
      sampleStrike(t, indexAt(t * 1000));
    }
    function sampleStrike(t: number, i: number, incoming = false) {
      const ms = t * 1000;
      const strike = strikes[i]!;
      active = strike.point;
      // The study has its own lamp motion. Keep breathing out of its loop seam.
      frame.elapsedMs = prototype || sequence ? 0 : ms;
      const elapsed = Math.max(0, ms - strike.start);
      grip.restore();
      // The original chain switches joint angles abruptly when landed.
      // Use the incoming branch for the last chord approaching the hit.
      frame.player.attack = poseAt(attack, prototype || sequence ? 0 : elapsed, strike.hit && !incoming, i + 1);
      hands.sample(frame, 0, 0);
      if (focus === 'L') bar.visible = false;
      const step = sequence?.sample(ms * rate);
      const single = step?.version ?? first;
      const clip = draft && single ? hammerDrafts[single] : undefined;
      const clock = step?.elapsed ?? elapsed * rate;
      if (draft && clip) {
        draft.sample(clip, clock, strike.hit, !sequence && hits.length === 2, step?.transition);
        if (withPad && pad) {
          const release = clip.contact + clip.hold;
          if (sequence) pad.sequence(ms * rate, sequence.strikes, sequence.duration, loop);
          else pad.sample(clock - release, version >= 7 ? clip.interval - release : undefined, strike.claw);
        }
      }
      const hold = strike.hold;
      const phase = elapsed < contact ? elapsed / contact : 1 + Math.max(0, elapsed - contact - hold) / (interval - contact - hold);
      grip.sample(version >= 5, clock, strike.hit, phase, deployment(frame.player.attack), i === 1, single, step?.transition);
      if (usePad !== withPad) {
        usePad = withPad;
        updatePad();
      }
    }
    // Cache world points, not screen pixels. Orbiting while paused must
    // reproject the entire path without moving the current pose.
    const crests = physicalArc && strikes.length === 1 ? [
      { label: '肩最高约', node: shoulder, height: -Infinity, ms: 0 },
      { label: '肘最高约', node: elbow, height: -Infinity, ms: 0 },
      { label: '拳最高约', node: hands.rightArm.anchor, height: -Infinity, ms: 0 },
    ] : [];
    if (version === 8) for (const joint of crests) joint.label = joint.label.replace('最高', '最低');
    let path: { p: T.Vector3; cut: boolean; contact: boolean; dot: boolean; t: number }[] | undefined;
    function trace(time: number) {
      if (!path) {
        const contacts = new Set(strikes.map((s) => s.at / 1000));
        const times = new Set(contacts);
        const cuts = new Set<number>();
        for (const s of strikes) {
          times.add(s.start / 1000);
          if (strikes.length > 1) cuts.add(s.start / 1000);
          if (motion.track === 'chain' && s.hit) cuts.add(s.at / 1000);
        }
        // Draw the in-between motion as well as the dots at 60 Hz.
        const hz = studyFps * 4;
        for (let i = 0; i < seconds * hz; i++) times.add(i / hz);
        times.add(seconds);
        path = [...times].sort((x, y) => x - y).map((t) => {
          sample(t);
          // Read the solved arm and the actual grip, including chest motion.
          if (t <= contact / 1000) {
            for (const joint of crests) {
              const y = joint.node.getWorldPosition(b).y * (version === 8 ? -1 : 1);
              if (y > joint.height) {
                joint.height = y;
                joint.ms = t * 1000;
              }
            }
          }
          return { t, p: position(), cut: cuts.has(t), contact: contacts.has(t), dot: Number.isInteger(t * studyFps) };
        });
        sample(time);
      }
      return path;
    }
    // Once the head leaves the frame, the projected peak need not agree
    // with the top of the physical arc. Keep the older takes' cues intact.
    function landmarks(time: number) {
      if (!hammer || strikes.length !== 1) return;
      let highest = -Infinity, peak = 0, reentry: number | undefined;
      let outside = false, farthest = -Infinity, follow: number | undefined;
      for (const { p, t } of trace(time)) {
        const ms = t * 1000;
        if (ms >= contact) {
          if (version < 7) break;
          const distance = version === 8 ? p.x : -p.x;
          if (distance > farthest) {
            farthest = distance;
            follow = ms;
          }
          continue;
        }
        const screen = a.copy(p).project(hands.eye);
        const y = physicalArc ? p.y * (version === 8 ? -1 : 1) : screen.y;
        if (y > highest) {
          highest = y;
          peak = ms;
        }
        // A forehand can re-enter through the right edge as well as the top.
        const visible = Math.abs(screen.y) <= 1 && Math.abs(screen.x) <= 1 && screen.z < 1;
        if (physicalArc && outside && visible) reentry = ms;
        outside = version >= 7 ? !visible : screen.y > 1 && screen.z < 1;
      }
      return { peak, reentry, crests, follow };
    }
    // Only two samples per strike are needed for the event list. Use the
    // same incoming branch as the plot, and restore the selected frame.
    let approach: number[] | undefined;
    function approachAt(time: number) {
      if (approach) return approach;
      try {
        approach = strikes.map((s, i) => {
          sampleStrike((s.at - 1 / rate) / 1000, i);
          const before = s.point.position();
          sampleStrike(s.at / 1000, i, motion.track === 'chain');
          return before.distanceTo(s.point.position()) * 1000 * rate / handScale;
        });
        return approach;
      } finally {
        sample(time);
      }
    }
    let speeds: SpeedSeries | undefined;
    function velocity(time: number) {
      if (speeds) return speeds;
      const cuts = strikes.flatMap(s => s.hold ? [s.start, s.at, s.at + s.hold] : [s.start, s.at]);
      try {
        speeds = measureSpeeds([...cuts, seconds * 1000], rate, handScale, (ms, from) => {
          // Measure both ends of this chord on the same material point.
          // Independent repeated swings also have two poses at the seam.
          const i = indexAt(from);
          const incoming = motion.track === 'chain' && ms === strikes[i]!.at && from < ms;
          sampleStrike(ms / 1000, sequence ? indexAt(ms) : i, incoming);
          return [shoulder.getWorldPosition(a), elbow.getWorldPosition(b), hands.rightArm.anchor.getWorldPosition(c),
            strikes[i]!.point.position()];
        });
        return speeds;
      } finally {
        sample(time);
      }
    }
    let angles: SpeedSeries | undefined;
    function anglesAt(time: number) {
      if (angles) return angles;
      try {
        angles = measureAngles(seconds * 1000, strikes.flatMap(s => [s.at, s.at + s.hold]), ms => {
          sample(ms / 1000);
          return [...grip.R.angles(), ...grip.L.angles()];
        });
        return angles;
      } finally {
        sample(time);
      }
    }
    return { slot, name, seconds, rate, sample, approachAt, strikes, trace, landmarks, velocity, anglesAt, version, withPad };
  }
  function set(prototype: SingleHammer) {
    // Slot numbers are public frame-link IDs. The first strike alone
    // has no paired take. Its accelerated take still uses clip=3.
    const hit = take(0, '命中', [true], 1, prototype);
    const miss = take(1, '挥空', [false], 1, prototype);
    const fast = take(3, '攻速 ×1.25', [true], 1.25, prototype);
    if (prototype >= 7) return [hit, miss, fast] as const;
    return [hit, miss, take(2, '连击 · 空 → 中', [false, true], 1, prototype), fast] as const;
  }
  const game = set(0);
  const dynamic = set(5);
  const versions = draft ? [game, set(1), set(2), set(3), set(4), dynamic, set(6), set(7), set(8)] as const : undefined;
  if (versions) hands.scene.add(guide);
  let takes: readonly [typeof game[0], ...(typeof game[0])[]] = game;
  const entry: Exhibit = {
    id: 'outfit/' + id, name: base.name, group: '装备', source: 'public/outfit/' + id + '.glb', context: base.type,
    roots: hands.scene.children.filter((o) => !(o instanceof T.Light)),
    nearCamera: hands.eye,
    tick: game[0].sample,
    previewSeconds: game[0].seconds,
    takes: game.slice(1),
  };
  function selectDraft(version: HammerVersion, settings?: { hits: boolean[]; rate: number; loop: boolean }) {
    if (!versions && version !== 5) version = 0;
    if (version === 9 || version === 10) {
      const hits = Array.from({ length: version === 9 ? 2 : 3 }, (_, i) => settings?.hits[i] ?? true);
      const loop = version === 10 && settings?.loop === true;
      takes = [take(0, version === 9 ? '前两击' : '三连击', hits, settings?.rate ?? 1, version, loop)];
    } else takes = versions?.[version] ?? (version === 5 ? dynamic : game);
    preview = !!draft && takes !== game;
    entry.previewSeconds = takes[0].seconds;
    entry.tick = takes[0].sample;
    entry.takes = takes.slice(1);
    if (takes[0].withPad) {
      pad ??= strikePad();
      // Both side strokes address the same, stationary leather head.
      const reference = version >= 8 ? versions![7][0] : takes[0];
      reference.sample(reference.strikes[0]!.at / 1000);
      pad.align(position(), bar.quaternion, version >= 8);
      if (version === 10) {
        const overhead = versions![6][0];
        overhead.sample(overhead.strikes[0]!.at / 1000);
        pad.overhead(position(), bar.quaternion);
      }
      if (version >= 8) takes[0].sample(0);
    }
    if (!preview) draft?.restore();
  }
  return {
    entry, dispose, shoulders, elbowPose, position, isolate, closeUp, selectDraft, togglePad, grip,
    get preview() { return preview; },
    hasDraft: !!versions, get takes() { return takes; },
    traceName: draft ? '锤头轨迹' : main.label + '轨迹',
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
  const path = study.takes[index]!.trace(time).map(({ p, contact, dot, cut }) => ({ ...screen(p), contact, dot, cut }));
  ctx.save();
  ctx.beginPath();
  let visible = false;
  for (const p of path) {
    if (p.visible) {
      if (visible && !p.cut) ctx.lineTo(p.x, p.y);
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
