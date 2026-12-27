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
import { hammerHeads } from '../showroom/hammer-heads';
import { clubTake, crowbarTake } from '../showroom/crowbar-take';
import { clubHeads } from '../showroom/club-heads';
import { clubDust } from '../showroom/club-dust';
import { shortSpearTake, spearSleeve, spearTake } from '../showroom/short-spear';
import { bladeEdges } from '../showroom/blade-edges';
import { bladeTake } from '../showroom/blade-take';
import { spearHeads } from '../showroom/spear-heads';
import { padFloor, padHeight, strikePad } from '../showroom/strike-pad';
import { spearLift, spearPunch } from '../showroom/short-spear-follow';
import { foot, practicePost } from './pad-post';
import { floorRadius } from './floor-grid';
import { measureAngles, measureSpeeds, type SpeedSeries } from '../showroom/speed-series';
import { gripController, type Hand } from '../showroom/grip/controller';
import { attackPoint, type AttackPoint } from './attack-point';

export const studyFps = 60;
export type WeaponStudy = Awaited<ReturnType<typeof weaponStudy>>;

// Saved links use public draft IDs. Arm and sequence samplers share the
// original stroke slots (7, 8, 6) across all four weapon families.
type MotionDraft = HammerVersion | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25;

/** Rebuild the field's close-up from a neutral loadout. The archived GLB
 * contains the world-space actor and never drives the first-person arms. */
export async function weaponStudy(base: WeaponBase, assets: ModelBank) {
  const { id } = base;
  const plan = describe(trial(base, 0), false, true).a!;
  const motion = motions[id]!;
  const hands = new Hands(assets, { weapon: id, coat: null, mask: null, charm: null, tools: [] });
  // Only the workshop needs to see the floor beyond the near rig.
  hands.eye.far = floorRadius + handScale;
  hands.eye.updateProjectionMatrix();
  const bar = hands.scene.getObjectByName('bar')!;
  const lantern = hands.scene.getObjectByName('lantern')!;
  const draft = hammerHeads[id] ? hammerTake(hands, bar, lantern, id) : undefined;
  // Only the original hammer's V1–V5 use the workshop mount. Other
  // weapons keep the field grip, attack marker and timing in V5.
  const archived = id === 'claw_hammer';
  let main: AttackPoint;
  let pad: ReturnType<typeof strikePad> | undefined;
  let dust: ReturnType<typeof clubDust> | undefined;
  let contacts: (T.Vector3 | undefined)[] = [];
  const spear = spearHeads[id], blade = bladeEdges[id];
  let stand: ReturnType<typeof practicePost> | undefined;
  const sleeve = spear || blade ? spearSleeve(hands.rightArm.sleeve) : undefined;
  function dispose() {
    stand?.dispose();
    sleeve?.dispose();
    dust?.dispose();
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
    main = archived && draft ? draft.front : attackPoint(bar, plan);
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
  let practicing = false;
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

  const grip = gripController(hands, id, shoulders, bar, lantern);
  const original = id === 'short_spear' ? shortSpearTake(grip, bar, lantern, 'planted') :
    id === 'crowbar' ? crowbarTake(grip, bar, lantern, 'original') : undefined;
  const retake = id === 'short_spear' ? shortSpearTake(grip, bar, lantern, 'yield') :
    id === 'crowbar' ? crowbarTake(grip, bar, lantern, 'demonstration') : undefined;
  const club = id === 'crowbar' || !!clubHeads[id];
  const thirdEdition = spear ? spearTake(grip, bar, lantern, id, 'impact') :
    club ? clubTake(grip, bar, lantern, id, 'windup') : undefined;
  const impact = spear ? spearTake(grip, bar, lantern, id) :
    club ? clubTake(grip, bar, lantern, id, 'impact') :
    blade ? bladeTake(grip, bar, lantern, id) : undefined;
  type Performance = typeof original | typeof impact;
  const hasEarlyDrafts = !!(draft || original);
  const hasDraft = hasEarlyDrafts || !!thirdEdition || !!impact;
  let active = main;
  const position = () => active.position();
  function take(slot: number, name: string, hits: boolean[], rate: number, version: HammerVersion,
    loop = false, performance: Performance = original) {
    const combo = performance?.combo ?? hammerCombo;
    const sequence = version >= 9 ? combo(hits, loop) : undefined;
    const first = version === 9 || version === 10 ? 7 : version;
    const stroke = performance && (first === 6 || first === 7 || first === 8) ? first : undefined;
    const hammer = draft && first && (archived || first >= 6) ? hammerDrafts[first] : undefined;
    const prototype = performance && stroke ? performance.clips[stroke] : hammer;
    const finish = performance?.finish ?? 'hammer';
    const thrust = !!stroke && finish === 'thrust';
    const cut = !!stroke && finish === 'cut';
    const thirdThrust = performance?.finish === 'thrust' && (version === 6 || version === 10);
    const spearFinish = thirdThrust ? performance.follow : undefined;
    const turning = performance?.finish === 'thrust' && !!performance.contact?.lift;
    function followAt(i: number) {
      if (turning && strikes[i]!.backhand) return spearLift;
      if (turning && first === 7 && i === 0) return spearPunch;
      return i === strikes.length - 1 ? spearFinish : undefined;
    }
    const downward = stroke === 6 && (finish === 'drop' || cut);
    const front = draft && prototype ? draft.front : main;
    const back = draft?.back ?? main;
    const timing = prototype ?? plan;
    const attack = { ...plan, interval: timing.interval / rate, contact: timing.contact / rate };
    const { interval, contact } = attack;
    const seconds = (sequence ? sequence.duration / rate : interval * hits.length) / 1000;
    const physicalArc = !!prototype && version >= 2;
    const withPad = physicalArc && (sequence ? hits.some(Boolean) : hits.length === 1 && hits[0] === true);
    const strikes = sequence ? sequence.strikes.map(s => ({
      hit: s.hit, backhand: s.backhand, point: performance?.points[s.version] ?? (s.backhand ? back : front),
      start: s.start / rate, at: s.at / rate, hold: s.hold / rate,
    })) : hits.map((hit, i) => ({
      hit,
      backhand: version === 8,
      point: performance && stroke ? performance.points[stroke] : version === 8 ? back : front,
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
      const clock = step?.elapsed ?? elapsed * rate;
      if (performance && stroke) {
        performance.sample(step?.version ?? stroke, clock, strike.hit, step?.transition);
      } else {
        if (draft && hammer) draft.sample(step ? hammerDrafts[step.version] : hammer, clock, strike.hit,
          !sequence && hits.length === 2, step?.transition);
        const hold = strike.hold;
        const phase = elapsed < contact ? elapsed / contact : 1 + Math.max(0, elapsed - contact - hold) / (interval - contact - hold);
        grip.sample(version >= 5, clock, strike.hit, phase, deployment(frame.player.attack), i === 1, single, step?.transition);
      }
      if (!practicing && withPad && pad && prototype) {
        const release = prototype.contact + prototype.hold;
        if (sequence) pad.sequence(ms * rate, sequence.strikes, sequence.duration, loop, finish);
        else if (cut) pad.slice(clock - prototype.contact, version, prototype.interval - prototype.contact, prototype.hold);
        else if (thrust) pad.thrust(clock - prototype.contact, version, prototype.interval - prototype.contact, prototype.hold);
        else pad.sample(clock - release, !downward && (stroke || version >= 7) ? prototype.interval - release : undefined,
          strike.backhand, stroke === 6 && !downward);
        dust?.sample((ms - strike.at) * rate, contacts[i]);
      }
      if (!practicing && usePad !== withPad) {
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
    const lowEntry = version === 8 && finish !== 'sweep';
    if (lowEntry) for (const joint of crests) joint.label = joint.label.replace('最高', '最低');
    let path: { p: T.Vector3; cut: boolean; contact: boolean; dot: boolean; t: number }[] | undefined;
    function trace(time: number) {
      if (!path) {
        const contacts = new Set(strikes.map((s) => s.at / 1000));
        const times = new Set(contacts);
        const cuts = new Set<number>();
        for (const s of strikes) {
          times.add(s.start / 1000);
          if (strikes.length > 1 && !thrust) cuts.add(s.start / 1000);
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
              const y = joint.node.getWorldPosition(b).y * (lowEntry ? -1 : 1);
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
      if (strikes.length !== 1 || (!physicalArc && motion.track !== 'drop')) return;
      let highest = -Infinity, peak = 0, reentry: number | undefined;
      let outside = false, farthest = -Infinity, follow: number | undefined;
      for (const { p, t } of trace(time)) {
        const ms = t * 1000;
        if (ms >= contact) {
          if (!stroke && version < 7) break;
          if (thrust && strikes[0]!.hit) break;
          const distance = thrust ? -p.z : downward ? -p.y : version === 8 ? p.x : -p.x;
          if (distance > farthest) {
            farthest = distance;
            follow = ms;
          }
          continue;
        }
        const screen = a.copy(p).project(hands.eye);
        const y = thrust ? p.z : physicalArc ? p.y * (lowEntry ? -1 : 1) : screen.y;
        if (y > highest) {
          highest = y;
          peak = ms;
        }
        // A forehand can re-enter through the right edge as well as the top.
        const visible = Math.abs(screen.y) <= 1 && Math.abs(screen.x) <= 1 && screen.z < 1;
        if (physicalArc && outside && visible) reentry = ms;
        outside = stroke || version >= 7 ? !visible : screen.y > 1 && screen.z < 1;
      }
      const label = stroke || lowEntry || (!physicalArc && !archived) ? strikes[0]!.point.label : '锤头';
      return { peak, reentry, crests, follow, label: label + (thrust ? '收至最近约' : lowEntry ? '最低约' : '最高约') };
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
    return { slot, name, seconds, rate, sample, approachAt, strikes, trace, landmarks, velocity, anglesAt, version,
      physicalArc, withPad, downward, thrust, cut, thirdThrust, followAt, turning, preview: !!prototype,
      inTransition: (ms: number) => !!sequence?.sample(ms * rate).transition };
  }
  function set(prototype: SingleHammer, performance: Performance = original) {
    // Slot numbers are public frame-link IDs. The first strike alone
    // has no paired take. Its accelerated take still uses clip=3.
    const hit = take(0, '命中', [true], 1, prototype, false, performance);
    const miss = take(1, '挥空', [false], 1, prototype, false, performance);
    const fast = take(3, '攻速 ×1.25', [true], 1.25, prototype, false, performance);
    if (prototype >= 7 || (performance && prototype === 6)) return [hit, miss, fast] as const;
    return [hit, miss, take(2, '连击 · 空 → 中', [false, true], 1, prototype), fast] as const;
  }
  const game = set(0);
  const versions = {
    0: game, 5: set(5),
    ...(archived && { 1: set(1), 2: set(2), 3: set(3), 4: set(4) }),
    ...(hasEarlyDrafts && { 6: set(6), 7: set(7), 8: set(8) }),
    ...(retake && { 11: set(7, retake), 12: set(8, retake), 13: set(6, retake) }),
    ...(thirdEdition && { 16: set(7, thirdEdition), 17: set(8, thirdEdition), 18: set(6, thirdEdition) }),
    ...(impact && { 21: set(7, impact), 22: set(8, impact), 23: set(6, impact) }),
  };
  if (hasDraft) hands.scene.add(guide);
  let takes: readonly [typeof game[0], ...(typeof game[0])[]] = game;
  let floorY = -padHeight;
  const entry: Exhibit = {
    id: 'outfit/' + id, name: base.name, group: '装备', source: 'public/outfit/' + id + '.glb', context: base.type,
    roots: hands.scene.children.filter((o) => !(o instanceof T.Light)),
    nearCamera: hands.eye,
    tick: game[0].sample,
    previewSeconds: game[0].seconds,
    takes: game.slice(1),
  };
  function selectDraft(request: MotionDraft, settings?: { hits: boolean[]; rate: number; loop: boolean }) {
    const performance = request >= 21 ? impact : request >= 16 ? thirdEdition : request >= 11 ? retake : original;
    const available = request >= 11 ? !!performance : request < 6 || hasEarlyDrafts;
    const selected = available ? request : 0;
    const pair = selected === 9 || selected === 14 || selected === 19 || selected === 24;
    if (pair || selected === 10 || selected === 15 || selected === 20 || selected === 25) {
      const hits = Array.from({ length: pair ? 2 : 3 }, (_, i) => settings?.hits[i] ?? true);
      const loop = !pair && settings?.loop === true;
      takes = [take(0, pair ? '前两击' : '三连击', hits, settings?.rate ?? 1, pair ? 9 : 10, loop, performance)];
    } else takes = versions[selected] ?? game;
    entry.previewSeconds = takes[0].seconds;
    entry.tick = takes[0].sample;
    entry.takes = takes.slice(1);
    contacts = [];
    dust?.root.removeFromParent();
    // Empty takes use the same ground as hits, even when opened directly.
    // For poses without a stand, use the height of an eye-level target.
    floorY = -padHeight;
    // Put the floor under the same post as the live range, leaving
    // room for the long counterweight below the lowered right hand.
    stand?.root.removeFromParent();
    const tall = (takes[0].turning || takes[0].cut) && !practicing;
    if (takes[0].physicalArc && performance) {
      floorY = performance.target.y - padHeight - (tall ? foot * handScale : 0);
    }
    if (takes[0].withPad && performance) {
      pad ??= strikePad();
      if (performance.edition === 'thrust') pad.alignThrusts(performance.target, performance.contact);
      else if (performance.edition === 'cut') pad.alignCuts(performance.target, performance.cuts);
      else pad.alignSweeps(performance.target, performance.edition === 'impact');
      if (tall) {
        stand ??= practicePost();
        stand.root.position.y = padFloor - foot * handScale;
        stand.root.scale.setScalar(handScale);
        pad.root.add(stand.root);
      }
      if (!practicing && (performance.edition === 'impact' || performance.edition === 'thrust' || performance.edition === 'cut')) {
        // Anchor each burst at its own contact vertex. The pad recoils,
        // but the airborne flecks remain in the original space.
        const take = takes[0];
        dust ??= clubDust();
        pad.root.add(dust.root);
        contacts = take.strikes.map(s => {
          if (!s.hit) return;
          take.sample(s.at / 1000);
          return pad!.root.worldToLocal(s.point.position());
        });
        take.sample(0);
      }
    } else if (takes[0].physicalArc && !performance) {
      pad ??= strikePad();
      // Both side strokes address the same, stationary leather head.
      const { version } = takes[0];
      const reference = version >= 8 ? versions[7]![0] : takes[0];
      reference.sample(reference.strikes[0]!.at / 1000);
      pad.align(position(), bar.quaternion, version >= 8);
      floorY = pad.root.position.y + padFloor;
      if (version === 10) {
        const overhead = versions[6]![0];
        overhead.sample(overhead.strikes[0]!.at / 1000);
        pad.overhead(position(), bar.quaternion);
      }
      if (version >= 8) takes[0].sample(0);
    }
    if (!takes[0].preview) draft?.restore();
  }
  // The live range mounts the pad in the room. Only actual contacts may
  // animate it. In particular, a missed stroke must never move it away.
  function practiceRig(latest: MotionDraft) {
    practicing = true;
    selectDraft(latest);
    if (!pad) {
      pad = strikePad();
      pad.alignThrusts(new T.Vector3(0, 0, -handScale));
    }
    const performance = impact ?? thirdEdition;
    function makeTake(hits: boolean[], loop: boolean) {
      if (hits.length === 1) {
        const solo = impact ? 21 : thirdEdition ? 16 : draft ? 7 : 5;
        return versions[solo]![hits[0] ? 0 : 1];
      }
      return take(0, '连击', hits, 1, hits.length === 2 ? 9 : 10, loop, performance);
    }
    const edges = performance && 'sweep' in performance
      ? [performance.sweep(7), performance.sweep(8), performance.sweep(6)] : undefined;
    return { pad, scene: hands.scene, makeTake, plan, edges };
  }
  return {
    entry, dispose, shoulders, elbowPose, position, isolate, closeUp, selectDraft, togglePad, grip, sleeve, practiceRig,
    get floorY() { return floorY; },
    get preview() { return takes[0].preview; },
    hasDraft, get takes() { return takes; },
    get traceName() { return archived ? '锤头轨迹' : takes[0].strikes[0]!.point.label + '轨迹'; },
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
