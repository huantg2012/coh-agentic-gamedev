import { CRYSTAL_SWINGS, type StrokeId } from '@/generated/crystal-swings';
import { strokeContactProgress } from '@/systems/motion/crystal-contact';
import { attackIntervalMs, strokeHoldMs } from '@/systems/motion/attack-speed';
import {
  STROKE_TAIL_MS,
  strokeRate,
  type CrystalStroke,
  type WeaponAttackPose,
} from '@/systems/weapon-swing';
import { GAME_CONSTANTS } from '@/config/constants';
import { createPresentationFrame, type RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { ENEMY_DATA } from '@/generated/enemy-data';
import { studioPace } from '@/systems/crystal/locomotion';
import { BODY_PROFILE_DATA } from '@/generated/contamination-body-data';
import { WEAPON_ATTACK_PROFILES, WEAPON_DATA } from '@/generated/weapon-data';
import { collapse, type Response } from '@/systems/crystal/cast-motion';
import type { remnant } from '@/systems/crystal/actors';
import { Fractures } from '@/systems/crystal/fracture';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { Scene } from 'three';
import type { Hands } from '@/systems/crystal/equipment';
import { arc, ease } from '@/systems/motion/phrasing';
import { enemyRelease, RELEASE_MS } from '@/systems/motion/attack-clock';
import type { PoseTake } from './catalog';

const names = {
  Bearer: ['右臂横捞', '左手挑起', '负罐下砸', '失重跪倒'],
  Choir: ['双掌合拢', '扬袖横扫', '振扇探掌', '骨扇折落'],
  Hound: ['正面扑咬', '偏头低咬', '侧扑撕扯', '前腿扑地'],
  Loom: ['双足扣压', '左足斜刺', '右足回钩', '八足蜷缩'],
};

export function creatureTakes(actor: ReturnType<typeof remnant>, id: keyof typeof names, substrate: string) {
  const { windupMs, cooldownMs, moveScale } = BODY_PROFILE_DATA[substrate]!;
  const chase = (ENEMY_DATA[id === 'Choir' ? 'rewriter' : 'infiltrator'].chaseSpeed * moveScale) / studioPace;
  const wind = windupMs / 1000;
  const duration = wind + RELEASE_MS / 1000;
  const interval = wind + cooldownMs / 1000;
  const enemy: RiftPresentationEnemy = {
    id,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    state: 'chase',
    hp: 1,
    visibility: 1,
    attack: { phase: 'idle', progress: 0 },
    activity: { phase: 'active', progress: 1 },
    facing: Math.PI / 2,
    substrate,
    coverage: 'single',
  };
  const [first, second, third, last] = names[id];
  const debris = new Scene();
  const fracture = new Fractures(debris, { [id]: CRYSTAL_FAUNA.find((row) => row.id === id)! }, 1);
  const event = createPresentationFrame();
  event.events.push({
    kind: 'enemy-death',
    id,
    sequence: 1,
    elapsedMs: 0,
    source: 'preview',
    amount: 0,
    position: { x: 0, y: 0 },
    direction: { x: 1, y: 0 },
  });
  const expiry = collapse(id);
  function breakup(age: number) {
    actor.reveal(1 - ease(age, expiry - 0.245, expiry), age, true);
    event.elapsedMs = age * 1000;
    fracture.update(event, () => 1);
    debris.visible = true;
  }
  const pose = (time: number, gait = 0, distance = 0, take = 0, at = -1, response?: Response) => {
    debris.visible = false;
    actor.reveal(1, time, true);
    enemy.velocity.y = studioPace * gait;
    enemy.attack =
      at < 0
        ? { phase: 'idle', progress: 0 }
        : at < wind
          ? { phase: 'windup', progress: at / wind, facingAngle: enemy.facing }
          : enemyRelease((at - wind) * 1000, enemy.facing);
    actor.pose(enemy, time, false, 1, distance, { take, response });
    actor.root.updateMatrixWorld(true);
  };
  const attack = (take: number, name: string): PoseTake => ({
    name: '攻击 · ' + name,
    seconds: duration + 0.56,
    sample: (t) => pose(t, 0, 0, take, t - 0.26),
  });
  const response = (name: string, side: number, fatal = false): PoseTake => ({
    name,
    seconds: 0.28 + (fatal ? collapse(id) : 0.71),
    sample: (t) =>
      pose(fatal ? Math.min(t, 0.28) : t, 0, 0, 0, -1, t < 0.28 ? undefined : { age: t - 0.28, side, fatal }),
  });
  const takes: PoseTake[] = [
    { name: '待机 · 察看', seconds: 5.2, sample: (t) => pose(t) },
    { name: '行走 · 追近', seconds: 2.8, sample: (t) => pose(t, 1, t) },
    attack(0, first!),
    attack(1, second!),
    attack(2, third!),
    response('受击 · 左侧', -1),
    response('受击 · 右侧', 1),
    response('死亡 · ' + last, 1, true),
    { name: '追逐 · 加速步态', seconds: 2.8, sample: (t) => pose(t, chase, t * chase) },
    {
      name: '奔跑中失衡',
      seconds: 0.72 + collapse(id),
      sample: (t) => {
        const stamp = Math.min(0.72, t);
        pose(
          stamp,
          chase,
          stamp * chase,
          0,
          -1,
          t < 0.72 ? undefined : { age: t - 0.72, side: -1, fatal: true },
        );
      },
    },
    {
      name: '死亡 · 倒地与碎裂',
      seconds: 0.28 + expiry + 0.75,
      sample: (t) => {
        const age = t - 0.28;
        pose(Math.min(0.28, t), 0, 0, 0, -1, age < 0 ? undefined : { age, side: 1, fatal: true });
        if (age >= 0) breakup(age);
      },
    },
  ];
  const end = 3 + 2 * interval + duration + 0.63;
  const previewSeconds = end + collapse(id) + 0.23;
  function tick(t: number) {
    const u = t % previewSeconds;
    const gait = arc(u, 0.42, 0.81, 2.32, 2.84);
    // Integrate the two smooth stride ramps so the pose can be scrubbed
    // backwards without retaining a previous world position.
    const ramp = (a: number, b: number) => {
      const f = Math.max(0, Math.min(1, (u - a) / (b - a)));
      return (b - a) * f * f * f * (1 - 0.5 * f) + Math.max(0, u - b);
    };
    const distance = ramp(0.42, 0.81) - ramp(2.32, 2.84);
    const take = Math.max(0, Math.min(2, Math.floor((u - 3) / interval)));
    const hit = 3 + duration + 0.1;
    const response =
      u >= end
        ? { age: u - end, side: 1, fatal: true }
        : u >= hit && u < hit + 0.5
          ? { age: u - hit, side: -1, fatal: false }
          : undefined;
    pose(Math.min(u, end), gait, distance, take, u - 3 - interval * take, response);
    if (u >= end) breakup(u - end);
  }
  return { tick, previewSeconds, takes, roots: [actor.root, debris] };
}

type PreviewStroke = {
  stroke: CrystalStroke;
  startMs: number;
  contacts: number[];
  releaseMs: number;
};
const base = WEAPON_ATTACK_PROFILES[WEAPON_DATA.crowbar_plain!.profileId]!;
const intervalMs = attackIntervalMs();
const rate = strokeRate(intervalMs);
const duration = (base.windupMs + base.activeMs + base.recoveryMs) / rate;
const tailMs = STROKE_TAIL_MS / rate;

// The studio seeks straight to any frame. Reconstruct the same paused
// stroke clock from the angular contacts instead of running a physics scene.
function swingStudy(
  id: StrokeId,
  startMs: number,
  bearings: readonly number[],
  previous?: PreviewStroke,
): PreviewStroke {
  const { windupMs, activeMs } = CRYSTAL_SWINGS[id];
  const contacts = bearings
    .map((angle) => strokeContactProgress(id, (angle * Math.PI) / 180))
    .filter((p): p is number => p !== null)
    .map((p) => windupMs + p * activeMs)
    .sort((a, b) => a - b);
  const stroke: CrystalStroke = {
    id,
    intervalMs,
    from: previous?.stroke.id,
    fromIntervalMs: previous?.stroke.intervalMs,
    joinMs: previous ? (startMs - previous.releaseMs) * rate : 0,
    tailMs: 0,
  };
  return {
    stroke,
    startMs,
    contacts,
    releaseMs: startMs + duration + contacts.length * strokeHoldMs(stroke),
  };
}

function sampleStudy(attack: WeaponAttackPose, clock: number, study: PreviewStroke[]) {
  let i = study.length - 1;
  while (i >= 0 && clock < study[i]!.startMs) i--;
  const clip = study[i];
  attack.stroke = undefined;
  attack.phase = 'idle';
  attack.sequence = i + 1;
  attack.elapsedMs = attack.contactElapsedMs = attack.contactRemainingMs = 0;
  if (!clip || clock >= clip.releaseMs + tailMs) return;
  const { stroke, contacts } = clip;
  const profile = CRYSTAL_SWINGS[stroke.id];
  attack.windupMs = profile.windupMs;
  attack.activeMs = profile.activeMs;
  attack.recoveryMs = profile.recoveryMs;
  attack.contactHoldMs = strokeHoldMs(stroke);
  attack.stroke = { ...stroke, tailMs: Math.max(0, clock - clip.releaseMs) * rate };
  if (clock >= clip.releaseMs) return;
  let ms = (clock - clip.startMs) * rate;
  for (const contact of contacts) {
    if (ms < contact) break;
    attack.contactElapsedMs = contact;
    attack.contactRemainingMs = Math.max(0, attack.contactHoldMs - (ms - contact) / rate);
    ms = Math.max(contact, ms - attack.contactHoldMs * rate);
  }
  attack.elapsedMs = ms;
  attack.phase =
    ms < profile.windupMs ? 'windup' : ms < profile.windupMs + profile.activeMs ? 'active' : 'recovery';
}

/** Sample the same two linked clips at the equipped implement's tempo. */
export function sampleOutfitSwing() {
  const first = swingStudy('forehand', 0, [0]);
  const second = swingStudy(CRYSTAL_SWINGS.forehand.next, intervalMs, [0], first);
  const pair = [first, second];
  return (attack: WeaponAttackPose, elapsedMs: number, speed: number) =>
    sampleStudy(attack, (elapsedMs - 550) * speed, pair);
}

export function handTakes(hands: Hands) {
  const tool = WEAPON_DATA.crowbar_plain!;
  const frame = createPresentationFrame();
  const { attack } = frame.player;
  const search = GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS / 1000;
  const fall = GAME_CONSTANTS.EXTRACTION.SETTLE_DELAY_MS / 1000;
  function pose(
    t: number,
    options: {
      walk?: number;
      hit?: number;
      fatal?: boolean;
      reach?: number;
      empty?: boolean;
      study?: PreviewStroke[];
      offset?: number;
    } = {},
  ) {
    const { walk = 0, hit, fatal, reach, empty, study = [], offset = 0 } = options;
    frame.elapsedMs = t * 1000;
    frame.player.weaponDefinitionId = empty ? null : tool.id;
    frame.events.length = 0;
    frame.search.channelId = reach === undefined ? null : 'fibres';
    frame.search.progress = reach ?? null;
    sampleStudy(attack, frame.elapsedMs - offset, study);
    if (hit !== undefined)
      frame.events.push({
        kind: 'player-hit',
        sequence: 1,
        id: 'player',
        source: 'preview',
        amount: 1,
        elapsedMs: 300,
        position: { x: 0, y: 0 },
        direction: { x: 0, y: hit },
      });
    const death = fatal ? Math.max(0, Math.min(1, (t - 0.3) / fall)) : 0;
    hands.sample(frame, t * 6.7, walk, death);
    hands.scene.updateMatrixWorld(true);
  }
  const sequence = (hit: boolean) => {
    const list: PreviewStroke[] = [];
    let id: StrokeId = 'forehand';
    for (let i = 0; i < 4; i++) {
      list.push(swingStudy(id, i * intervalMs, hit ? [0] : [], list[i - 1]));
      id = CRYSTAL_SWINGS[id].next;
    }
    return list;
  };
  const series = sequence(true);
  const clip = (name: string, study: PreviewStroke[]): PoseTake => ({
    name,
    seconds: (study[study.length - 1]!.releaseMs + tailMs + 520) / 1000,
    sample: (t) => pose(t, { study, offset: 320 }),
  });
  const single = (id: StrokeId) => clip('攻击 · ' + CRYSTAL_SWINGS[id].name, [swingStudy(id, 0, [0])]);
  // Keep historical links to hit, death, and gathering takes stable.
  const takes: PoseTake[] = [
    { name: '持灯待机', seconds: 4, sample: (t) => pose(t) },
    { name: '带具行走', seconds: 3, sample: (t) => pose(t, { walk: 1 }) },
    single('forehand'),
    single('backhand'),
    single('drop'),
    { name: '受击 · 左侧', seconds: 1.08, sample: (t) => pose(t, { hit: 1 }) },
    { name: '受击 · 右侧', seconds: 1.08, sample: (t) => pose(t, { hit: -1 }) },
    { name: '死亡 · 垂灯', seconds: 0.3 + fall, sample: (t) => pose(t, { hit: 1, fatal: true }) },
    {
      name: '翻找 · 分纤拔取',
      seconds: search + 0.54,
      sample: (t) => pose(t, { reach: Math.min(1, Math.max(0, (t - 0.2) / search)) }),
    },
    { name: '空手行走', seconds: 3, sample: (t) => pose(t, { walk: 1, empty: true }) },
    { name: '空手受击', seconds: 1.08, sample: (t) => pose(t, { hit: -1, empty: true }) },
    {
      name: '死亡 · 空手撑扶',
      seconds: 0.3 + fall,
      sample: (t) => pose(t, { hit: 1, empty: true, fatal: true }),
    },
    single('sweep'),
    clip('连击 · 四次命中', series),
    clip('连击 · 全部空挥', sequence(false)),
    clip('横扫 · 左右双目标', [swingStudy('sweep', 0, [26, -24])]),
  ];
  const end = 2.6 + (series[series.length - 1]!.releaseMs + tailMs) / 1000;
  const previewSeconds = end + 1.45;
  function tick(t: number) {
    const u = t % previewSeconds;
    if (u >= end + 0.25) pose(u - end - 0.25, { hit: 1 });
    else pose(u, { study: series, walk: arc(u, 0.7, 1.2, 2.1, 2.6), offset: 2600 });
  }
  return { tick, previewSeconds, takes };
}
