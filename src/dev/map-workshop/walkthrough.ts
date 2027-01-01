import { deckCross, deckLong, floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherAt, weatherShelter } from '@/generation/world-study/rift-weather';
import type { RiftGymRuntimeState } from '../rift-gym-runtime';
import type { Field } from './model';
import type { RouteGuide } from './route-guide';
import { validContact, type Contact } from './trial-contacts';

/** A detached, numeric sample. Neither the actor nor a handle to the gym
 * crosses the document boundary. Never copy a whole gameplay snapshot. */
type Probe = NonNullable<RiftGymRuntimeState['probe']>;
export function sampleVisit(p: Probe) {
  return {
    x: p.player.x,
    y: p.player.y,
    ms: p.elapsedMs,
    layer: p.playerLayer ?? 0,
    facing: p.playerFacing,
    hp: p.hp,
    pollution: p.chaos,
    fuel: p.kindling,
    remaining: p.search.remaining,
    engaged: p.enemies.filter((enemy) => enemy.engaged).length,
  };
}
export type VisitSample = Omit<ReturnType<typeof sampleVisit>, 'facing'> & { facing?: number; contacts?: Contact[] };

export interface Visit {
  samples: VisitSample[];
  cropped: boolean;
}
export function newVisit(): Visit {
  return { samples: [], cropped: false };
}

export function appendVisit(visit: Visit, p: VisitSample) {
  if (
    !p ||
    ![p.x, p.y, p.ms, p.hp, p.pollution, p.fuel, p.remaining, p.engaged].every(Number.isFinite) ||
    (p.facing !== undefined && !Number.isFinite(p.facing)) ||
    (p.contacts !== undefined && (!Array.isArray(p.contacts) || !p.contacts.every(validContact))) ||
    p.ms < 0 ||
    (p.layer !== 0 && p.layer !== 1)
  )
    return;
  const last = visit.samples[visit.samples.length - 1];
  if (last && last.ms >= p.ms) {
    // The ordinary sample can arrive in the same frame before the event.
    if (last.ms === p.ms && p.contacts?.length && !last.contacts?.length) last.contacts = p.contacts;
    return;
  }
  // The gym normally emits a sample at 150 ms intervals. Keep at most
  // 6000 at once and make any truncation visible to the designer.
  if (visit.samples.length >= 6000) {
    visit.samples.splice(0, 600);
    visit.cropped = true;
  }
  visit.samples.push(p);
}

function where(s: RiftSurface, p: VisitSample) {
  if (p.layer) return '桥面';
  const cell = Math.floor(p.y / s.unit) * s.cols + Math.floor(p.x / s.unit);
  if (s.ceiling[cell]) return '屋内';
  if (
    s.decks.some(
      (d) => Math.abs(deckLong(d, p.x, p.y)) < d.span && Math.abs(deckCross(d, p.x, p.y)) < d.halfWidth,
    )
  )
    return '桥下';
  return '地面';
}

export function reviewVisit(
  s: RiftSurface,
  visit: Visit,
  guide?: RouteGuide,
  weatherStart?: { name: string; phase: number },
) {
  let length = 0,
    upstairs = 0,
    sheltered = 0,
    underneath = 0;
  const events: number[] = [];
  const frames = visit.samples.map((p, i) => {
    const prev = visit.samples[i - 1] ?? p;
    length += Math.hypot(p.x - prev.x, p.y - prev.y);
    const area = where(s, p),
      before = where(s, prev),
      dt = p.ms - prev.ms;
    if (before === '桥面') upstairs += dt;
    if (before === '屋内') sheltered += dt;
    if (before === '桥下') underneath += dt;
    const tags: string[] = [];
    const hurt = p.hp < prev.hp,
      searched = p.remaining < prev.remaining;
    if (hurt) tags.push('受伤');
    if (searched) tags.push('完成翻找');
    if (p.engaged && !prev.engaged) tags.push('进入交战距离');
    if (area !== before) tags.push('进入' + area);
    for (const hit of p.contacts ?? []) {
      const name = '第 ' + (hit.group + 1) + ' 组 · ' + (hit.seat + 1) + ' 号';
      const layer = hit.layer === p.layer ? '' : hit.layer ? '（桥面）' : '（地面）';
      tags.push((hit.kind === 'read' ? '看清' + name : name + (hit.kind === 'near' ? '靠近' : '开始追击')) + layer);
    }
    if (tags.length) events.push(i);
    // Freeze the actual trial sample. Changing the editor clock or a
    // later climate table must not alter the recorded hearing conditions.
    const front = s.weather?.cycle ? weatherAt(s.weather, p.ms) : undefined;
    const overhead = front && weatherShelter(s, p.x, p.y, p.layer);
    const climate = front && {
      sky: front.sky,
      intensity: Math.round(front.intensity),
      range: Math.round(100 * (overhead ? 1 : front.footstep)),
      overhead,
    };
    return { ...p, hurt, searched, tags, area, length, climate, height: floorHeight(s, p.x, p.y, p.layer) };
  });
  return {
    frames,
    events,
    length,
    upstairs,
    sheltered,
    underneath,
    guide,
    weatherStart,
    cropped: visit.cropped,
    selected: undefined as number | undefined,
    index: frames.length - 1,
  };
}
export type Walkthrough = ReturnType<typeof reviewVisit>;

// A trial belongs to one exact draft, including its edits, not a seed.
// Undo can bring back the recording. A reimport cannot silently inherit it.
export const walkthroughs = new WeakMap<Field, Walkthrough>();
