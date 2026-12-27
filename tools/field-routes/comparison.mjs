/** Counterfactuals keep the player's position, heading and surviving targets
 * in a recorded frame fixed. No attempt to simulate the rest of a fight. */
import { caseRun, specimen } from '../../src/systems/arsenal/cases.ts';
import { weaponSpec } from '../../src/systems/arsenal/catalog.ts';
import { contacts } from '../../src/systems/arsenal/projection.ts';
import { weapons, worlds } from './jobs.mjs';
import { round, tripKey } from './metrics.mjs';

export const arms = weapons.map(({ id, type, name, cost }) => {
  const plan = caseRun([id], { level: 1, steps: [] }).initialAttack;
  const { mode, reach, width, targets, interval, contact, low, high, hit, kill, hunger } = plan;
  const prefixes = ['life', 'haste'].map((stat) => {
    const spec = id + ' w_always_' + stat;
    const { contact, interval, low, high } = caseRun([spec], { level: 1, steps: [] }).initialAttack;
    const uses = weaponSpec(specimen(spec).weapon).maxUses;
    return { contact, interval, low, high, uses };
  });
  return {
    id,
    type,
    name,
    cost,
    mode,
    reach,
    width,
    targets,
    interval,
    contact,
    low,
    high,
    hit,
    kill,
    hunger,
    prefixes,
  };
});

const apart = (a, b) =>
  Math.sqrt(Math.max(0, a.d ** 2 + b.d ** 2 - 2 * a.d * b.d * Math.cos(((a.angle - b.angle) * Math.PI) / 180)));

// The recording rounds distances and angles to hundredths. Ignore a change
// in coverage that could disappear in either direction of that rounding.
function coverage(plan, frame) {
  const hits = (delta, bodiesOnly = false) =>
    contacts(
      plan,
      (bodiesOnly ? frame.targets : [...frame.targets, ...frame.cores]).map((e) => ({
        ...e,
        id: e.host ? e.id : 'body:' + e.id,
        distance: Math.max(0, e.d + delta),
        angle: Math.max(0, Math.abs(e.angle) + delta),
      })),
    );
  const edge = hits(0.015),
    inner = hits(-0.015);
  if (
    edge.length !== inner.length ||
    edge.some((e, i) => e.id !== inner[i].id || !e.view || Math.abs(e.angle) > 44)
  )
    return;
  const cores = edge.filter((e) => e.host).map((e) => e.id);
  const victims = edge.filter((e) => !e.host).map((e) => e.id.slice(5));
  const displaced = cores.length
    ? hits(0.015, true)
        .filter((e) => e.view && Math.abs(e.angle) <= 44 && !victims.includes(e.id.slice(5)))
        .map((e) => e.id.slice(5))
    : [];
  return { victims, cores, displaced, first: edge[0]?.id };
}

function observation(j, frame, arms) {
  // Earlier trials captured only moving enemies. Keep their actual
  // outcomes, but never infer a free attack lane from a missing core list.
  if (!frame.cores) return;
  const visible = frame.targets.filter((e) => e.view && !e.blocked && Math.abs(e.angle) <= 44);
  const primary = visible[0];
  if (!primary || primary.d > 140) return;
  const tell = j.tells.find(
    ([t, id, , pose, , seen]) =>
      seen &&
      t >= frame.ms &&
      t <= frame.ms + 1200 &&
      primary.id === id &&
      (pose === 'strike' || pose === '扑出'),
  );
  // Distance to a live bystander, measured from the first contact. Only a
  // noise radius comparison. Hearing and the ensuing AI state are separate.
  const crowd = frame.targets
    .filter((e) => e.id !== primary.id && e.view && !e.blocked && Math.abs(e.angle) <= 44)
    .map((e) => ({ id: e.id, d: round(apart(primary, e)) }));
  const targets = arms.map((a) => coverage(a, frame));
  const hits = targets.map((t) => t?.victims);
  if (!hits.some((h) => h?.length)) return;
  const distance = frame.ms;
  const other = j.arrivals.find(([t, , g]) => g !== primary.g && t > distance);
  const entry = j.arrivals
    .filter(([, id, g]) => g === primary.g && id !== primary.id)
    .sort((a, b) => Math.abs(a[0] - distance) - Math.abs(b[0] - distance))[0];
  const signal = j.tells.find(
    ([t, id, , phase, , seen]) =>
      seen &&
      t >= distance - 800 &&
      t < distance + 5000 &&
      id === primary.id &&
      (phase === 'windup' || phase === '压身'),
  );
  return {
    j,
    frame,
    primary,
    targets,
    hits,
    until: tell && tell[0] - distance,
    tell,
    crowd,
    entry,
    other,
    signal,
  };
}

// Positive means "a" has an advantage *on the named axis*. A quick weapon
// may lose on reach and a wide swing still pays for each enemy struck.
function compare(o, i, k, arms) {
  const a = arms[i],
    b = arms[k],
    h = o.hits[i],
    p = o.hits[k];
  if (!h || !p || !h.length || !h.includes(o.primary.id)) return;
  if (h.length > p.length) {
    if (o.targets[k].displaced.includes(o.primary.id)) return ['core', 108];
    if (p.length) return ['multi', 102 + 2 * (h.length - p.length)];
    if (o.primary.d > b.reach) return ['reach', 88 + Math.min(15, (o.primary.d - b.reach) / 2)];
    return [b.mode === 'shot' && o.primary.gap ? 'gap' : 'angle', 97];
  }
  if (h.length !== p.length || !p.includes(o.primary.id)) return;
  if (o.until !== undefined && a.contact + 35 < o.until && o.until + 35 < b.contact) return ['beat', 99];
  const hp = o.primary.hp;
  if (Math.ceil(hp / a.low) < Math.ceil(hp / b.high)) return ['power', 94];
  if (
    h.length === 1 &&
    o.targets[i].first === o.targets[k].first &&
    o.targets[i].first === 'body:' + o.primary.id &&
    o.primary.hp > Math.max(a.high, b.high) &&
    o.crowd.some((w) => a.hit + 2 < w.d && w.d + 2 < b.hit)
  )
    return ['quiet', 103];
  if (o.primary.d < 50 && a.contact + 95 < b.contact && a.interval < b.interval) return ['tempo', 71];
  if (o.primary.d < 50 && a.low > b.high) return ['force', 68];
}

function candidate(o, i, favourable, arms) {
  const arm = arms[i],
    peer = [null, null];
  for (let k = 0; k < arms.length; k++) {
    if (i === k) continue;
    const diff = favourable ? compare(o, i, k, arms) : compare(o, k, i, arms);
    if (!diff) continue;
    const same = Number(arms[k].type !== arm.type);
    const [axis, score] = diff;
    if (!peer[same] || peer[same].score < score)
      peer[same] = { id: arms[k].id, axis, score, hits: o.hits[k], cores: o.targets[k].cores };
  }
  if (!peer[0] || !peer[1]) return;
  const own = o.j.options.kit[0] === arm.id;
  const score =
    peer[0].score * 1.1 +
    peer[1].score +
    (own ? 105 : 0) +
    (o.frame.phase === 'contest' ? 5 : 0) +
    (o.frame.roll ? 4 : 0) +
    (o.signal ? 3 : 0) +
    (o.entry ? 2 : 0);
  return {
    score,
    frame: o.frame,
    from: tripKey(o.j),
    peers: peer,
    hits: o.hits[i],
    cores: o.targets[i].cores,
    tell: o.tell,
    entry: o.entry,
    other: o.other,
    signal: o.signal,
    crowd: o.crowd,
    primary: o.primary.id,
  };
}

export function comparisons(records, loadouts = arms) {
  const result = [];
  for (const world of worlds) {
    const observations = records
      .filter((j) => j.world === world && /^(weapon|backstep|flank)-/.test(j.options.tag))
      .flatMap((j) => [...j.swings, ...j.specimens].map((f) => observation(j, f, loadouts)).filter(Boolean));
    for (const [i, arm] of loadouts.entries()) {
      const best = (positive, skip) => {
        let value;
        for (const o of observations) {
          if (o.frame === skip) continue;
          const c = candidate(o, i, positive, loadouts);
          if (c && (!value || c.score > value.score)) value = c;
        }
        return value;
      };
      const good = best(true),
        bad = best(false, good?.frame);
      result.push({ world, id: arm.id, good, bad });
    }
  }
  return result;
}
