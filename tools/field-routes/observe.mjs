import { arc, dist, yaw } from './walk.mjs';
import { discernible } from '../../src/systems/crystal/field-focus.ts';
import { hasLineOfSight } from '../../src/utils/grid-raycast.ts';
import { deckCross, deckLong, floorHeight } from '../../src/generation/world-study/rift-surface.ts';
import { weatherAt, weatherShelter } from '../../src/generation/world-study/rift-weather.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { riftMetres } from '../../src/config/rift-distance.ts';

export const round = (v) => Math.round(v * 100) / 100;
export const xy = (p) => [Math.round(p.x), Math.round(p.y)];
const copy = (obj) => JSON.parse(JSON.stringify(obj));
const ready = (e) => e.hp > 0 && discernible(e.visibility);
const hostile = (e) => e.state === 'chase' && !e.targetingLure;

/** A choice requires a live, targetable patrol in the forward view, the
 * approach to a prize or a near pass, time to react, and a break from the
 * preceding fight. Count distinct pursuits and hits independently. */
export function observer(s, nav, options) {
  const world = s.devRuntime.world,
    layout = world.layout;
  const { identity } = s.recovery,
    f = s.arsenal,
    store = f.store;
  const roster = new Map(layout.enemySpawns.map((e) => [e.id, e]));
  const group = (id) => roster.get(id)?.watch?.group;
  const p = () => s.player.getPosition(),
    ms = () => Math.round(s.devElapsedMs);
  const items = () => store.getItems().filter((i) => i.location.kind === 'carried');
  const name = (i) =>
    i.weapon?.definitionId ??
    i.apparel?.definitionId ??
    (i.contaminant?.catalog?.identification === 'revealed'
      ? i.contaminant.catalog.definitionId
      : i.contaminant?.catalog?.appearanceId) ??
    i.kind;
  const charges = () =>
    store
      .getEquipment()
      .toolIds.map((id) => (id ? (store.getItem(id)?.contaminant?.usesRemaining ?? 0) : null));
  const describe = (i) => [name(i), i.weapon?.roll ?? i.apparel?.roll ?? i.contaminant?.quality];
  const grade = world.definition.grade;
  const choices = [],
    fights = [],
    events = [],
    calls = [],
    swings = [],
    seen = new Map(),
    marks = new Set(),
    close = new Set();
  const record = {
    world: world.sample.profile.id,
    grade,
    requested: identity.generation.requestedSeed,
    actual: layout.seed,
    hash: identity.signature,
    options,
    kit: items().map(describe),
    multiplier: s.chaos.chaosRateModifier,
    gradeRules: identity.generation.contentDefinition.hunt.version,
    places: Object.fromEntries(
      [...layout.kindlingNodes, ...layout.contaminantNodes].map((n) => [n.id, xy(n.position)]),
    ),
    specimens: [],
    tells: [],
    arrivals: [],
    choices,
    fights,
    events,
    calls,
    swings,
    goal: world.surface?.districts.places.find(p => p.role === 'cache')?.nodeId ?? 'r100-kindling-contested-1',
  };
  const surface = world.surface;
  const rooms = surface?.structures.filter(p => p.kind === 'roof') ?? [];
  if (surface) record.space = {
    revision: identity.generation.package.algorithmRevision, recipe: checkpointChecksum(identity.generation),
    archetype: surface.districts.archetype, decks: surface.decks.length, rooms: rooms.length,
    topMs: 0, belowMs: 0, indoorsMs: 0, minHeight: Infinity, maxHeight: -Infinity, metres: 0,
  };
  // Passive observations only. None of these data are inputs to the pilot.
  if (surface?.weather?.cycle) record.space.climate = {
    weather:copy(surface.weather), ...(identity.generation.watchRule ? {watchRule:identity.generation.watchRule} : {}),
    shelteredMs:0, movingMs:0, maskedMs:0, minHearing:100,
  };
  function exposure() {
    const {x,y}=p(), layer=s.ai.getPlayerLayer();
    const cover=weatherShelter(surface,x,y,layer);
    const range=s.weatherFootsteps();
    const front=weatherAt(surface.weather,s.devElapsedMs);
    if(Math.abs(range-(cover?1:front.footstep))>1e-6)
      throw Error('Outdoor and indoor hearing do not match the frozen weather');
    return [round(front.intensity),round(range*100),cover??(layer?'deck':'open')];
  }
  let priorPoint, priorTime;
  const startIds = new Set(items().map((i) => i.id));
  let lastFight = -Infinity,
    lastAction = 0,
    lastHP = s.combat.getHealth(),
    lastCall = -1,
    lastDamage = 0,
    lastSample = 0;
  const gestures = new Map(),
    approached = new Set(),
    samples = new Set();
  let activeFight,
    carry = [],
    chase = false,
    phase = 'entry',
    prev = {},
    load = store.getCarryWeight(),
    separated = true;
  const snapshot = () => ({
    ms: ms(),
    at: xy(p()),
    hp: round(s.combat.getHealth()),
    poll: round(s.chaos.getValue()),
    assim: round(s.chaos.getAssimilation()),
    load: store.getCarryWeight(),
    cap: store.getCapacity(),
    fuel: s.search.getCarriedKindling(),
    wear: s.devPresentation.player.durability,
    kills: f.totals.kills,
    hits: f.totals.hits,
    searches: f.totals.searches,
    fire: f.state.fire,
    gain: [...carry],
    charges: charges(),
    paid: copy(f.report.pollution),
    pursuit: round(f.report.pace.pursuitMs),
    full: round(f.totals.saturatedMs),
    peak: round(s.chaos.getPeak()),
    ...(record.space?.climate ? {front:exposure()}:{}),
  });
  const note = (type, detail) => events.push([ms(), type, detail]);
  function view(near, facing) {
    const point = p();
    const targets = near
      .filter((e) => dist(point, e.position) < 224)
      .map((e) => ({
        id: e.id,
        g: group(e.id),
        form: roster.get(e.id).watch.formation,
        duty: roster.get(e.id).watch.duty,
        kind: e.substrate,
        d: round(dist(point, e.position)),
        angle: round((arc(yaw(point, e.position) - facing) * 180) / Math.PI),
        hp: e.hp,
        view: discernible(e.visibility),
        blocked: !hasLineOfSight(s.combat.occluders, point, e.position),
        gap: f.live.shotBlocked(point, e.position),
        threat: e.attack.phase,
        speed: xy(e.velocity),
        pounce: round(e.pounce ?? 0),
      }));
    // Collect independently of the weapon being tested. A closer core can
    // occupy a target slot, even when a creature is directly under the sight.
    const coreTargets = [];
    if (options.probes)
      for (const provider of s.combat.externalTargets) provider.collectMeleeTargets(coreTargets);
    const cores = options.probes
      ? coreTargets.flatMap((t) => {
          if (!t.isAlive() || t.canHit?.() === false) return [];
          const q = t.getPosition(),
            distance = dist(point, q);
          if (distance > 160 || !hasLineOfSight(s.combat.occluders, point, q)) return [];
          return [
            {
              id: t.id,
              host: t.hostId,
              d: round(distance),
              angle: round((arc(yaw(point, q) - facing) * 180) / Math.PI),
              view: s.visibilityAt(q) > 0,
              gap: f.live.shotBlocked(point, q),
            },
          ];
        })
      : undefined;
    const [left, right, back] = [-Math.PI / 2, Math.PI / 2, Math.PI].map((turn) => {
      let d = 0;
      while (
        d < 160 &&
        nav.clear(point, {
          x: point.x + Math.cos(facing + turn) * (d + 8),
          y: point.y + Math.sin(facing + turn) * (d + 8),
        })
      )
        d += 8;
      return d;
    });
    return {
      ms: ms(),
      at: xy(point),
      heading: round(facing),
      sides: [left, right],
      back,
      phase,
      targets,
      cores,
      poll: round(s.chaos.getValue()),
      hp: round(s.combat.getHealth()),
    };
  }
  function update(ending = false) {
    const t = ms(),
      point = p(),
      enemies = s.devPresentation.enemies;
    if (surface) {
      const layer = s.ai.getPlayerLayer(), dt = t - (priorTime ?? t);
      const z = riftMetres(floorHeight(surface, point.x, point.y, layer));
      const space = record.space;
      space.minHeight = Math.min(space.minHeight, round(z));
      space.maxHeight = Math.max(space.maxHeight, round(z));
      if (priorPoint) space.metres += riftMetres(dist(priorPoint, point));
      if (layer) space.topMs += dt;
      else if (surface.decks.some(d => Math.abs(deckLong(d, point.x, point.y)) < d.span &&
        Math.abs(deckCross(d, point.x, point.y)) < d.halfWidth)) space.belowMs += dt;
      if (rooms.some(p => Math.abs(point.x - p.x) < p.sizeX / 2 && Math.abs(point.y - p.y) < p.sizeY / 2))
        space.indoorsMs += dt;
      if (space.climate){
        const climate=space.climate;
        const [,range,location]=exposure();
        if(location==='roof'||location==='bridge') climate.shelteredMs+=dt;
        if(priorPoint && dist(priorPoint,point)>0){
          climate.movingMs+=dt;
          if(range<100) climate.maskedMs+=dt;
          climate.minHearing=Math.min(climate.minHearing,range);
        }
      }
      priorPoint = { x: point.x, y: point.y };
      priorTime = t;
    }
    const near = enemies
      .filter((e) => e.hp > 0)
      .sort((a, b) => dist(point, a.position) - dist(point, b.position));
    const pursuing = near.filter(hostile);
    if (!!pursuing.length !== chase) {
      chase = !chase;
      note(
        chase ? '追击' : '脱身',
        pursuing.map((e) => e.id),
      );
    }
    if (!chase && t - lastFight > 750) separated = true;
    if (chase) lastFight = t;
    if (s.titan && s.titan.cycle !== lastCall) {
      lastCall = s.titan.cycle;
      calls.push({ ms: t, strikes: s.titan.marks.map((m) => [...xy(m), Math.round(m.dueMs)]) });
      note('巨兽锁定', xy(point));
    }
    if (s.frameCommit?.isBlocked()) throw Error('Checkpoint rejected at ' + t);
    if (!s.runController.isRunEnded()) {
      carry = items()
        .filter((i) => !startIds.has(i.id))
        .map(name);
      load = store.getCarryWeight();
    }
    const hp = s.combat.getHealth();
    if (hp < lastHP) {
      note('受伤', [round(lastHP - hp), round(hp), ...xy(point)]);
      lastDamage = t;
    }
    lastHP = hp;
    const stroke = s.combat.getSwingSnapshot();
    if (stroke.sequence > swings.length) {
      swings.push({ ...view(near, s.combat.attackAngle), roll: stroke.damage });
    }
    for (const v of f.report.actions.filter((v) => v.serial > lastAction).reverse()) {
      if (v.targets?.length && v.receipt?.startsWith('strike:')) {
        const ids = v.targets.map(group);
        if (!activeFight || (!ids.some((id) => activeFight.groups.includes(id)) && separated)) {
          activeFight = { ms: t, last: t, groups: [], hits: 0, kills: 0 };
          fights.push(activeFight);
        }
        activeFight.last = t;
        separated = false;
        activeFight.hits += v.targets.length;
        activeFight.kills += v.defeats ?? 0;
        for (const id of ids) if (!activeFight.groups.includes(id)) activeFight.groups.push(id);
        lastFight = t;
      }
      if (v.receipt?.startsWith('strike:')) {
        const swing = swings[Number(v.receipt.slice(7)) - 1];
        if (swing)
          Object.assign(swing, {
            contact: t,
            hit: v.targets ?? [],
            paid: v.paid,
            noise: v.sound,
            defeats: v.defeats ?? 0,
            after: view(near, s.combat.attackAngle).targets,
          });
      }
      note('动作', [v.line, ...(v.targets ?? [])]);
      lastAction = v.serial;
    }
    // A lethal enemy attack can be committed in the player's contact frame.
    // Drain its receipts above, but never grant a new choice after settlement.
    if (ending) return;
    const field = s.devPresentation.player.facing;
    const looked = new Set();
    for (const e of near) {
      const id = group(e.id);
      if (id === undefined) continue;
      const pos = e.position,
        d = dist(point, pos);
      if (d <= 82 && !approached.has(e.id)) {
        approached.add(e.id);
        record.arrivals.push([t, e.id, id, Math.round(d), phase]);
      }
      const gesture = e.pounce > 0 ? ['压身', '扑出', '停顿'][Math.floor(e.pounce)] : e.attack.phase;
      if (gestures.get(e.id) !== gesture) {
        gestures.set(e.id, gesture);
        if (gesture && gesture !== 'idle')
          record.tells.push([t, e.id, id, gesture, Math.round(d), discernible(e.visibility)]);
      }
      if (options.probes && d <= 148 && discernible(e.visibility) && Math.abs(arc(yaw(point, pos) - field)) < 0.77) {
        const bucket =
          id +
          ':' +
          Math.floor(d / 10) +
          ':' +
          (near.filter((q) => dist(q.position, point) < 70).length >= 2 ? 2 : 1);
        if (!samples.has(bucket)) {
          record.specimens.push(view(near, field));
          samples.add(bucket);
        }
      }
      if (prev[e.id] !== e.state) {
        if (e.state === 'chase' || e.state === 'alert')
          note(e.state === 'chase' ? '追上' : '警觉', [e.id, id, Math.round(d)]);
        prev[e.id] = e.state;
      }
      if (d < 42) close.add(id);
      if (marks.has(id) || d > 205 || !ready(e) || Math.abs(arc(yaw(point, pos) - field)) > 0.77) continue;
      if (looked.has(id)) continue;
      looked.add(id);
      const watch = roster.get(e.id).watch;
      const here = seen.get(id);
      if (!here || t - here.last > 125 || here.first < lastFight + 750) {
        seen.set(id, {
          first: t,
          last: t,
          minVisibility: e.visibility,
          who: e.id,
          at: xy(point),
          g: id,
          duty: watch.duty,
          form: watch.formation,
          distance: Math.round(d),
          bearing: Math.round((arc(yaw(point, pos) - field) * 180) / Math.PI),
          kind: e.substrate,
          ground: Math.round(nav.margin(point)),
          clear: nav.clear(point, pos),
          where: phase,
        });
        continue;
      }
      here.last = t;
      here.minVisibility = Math.min(here.minVisibility, e.visibility);
      // A passing figure far off the route is not a choice. Neither is an
      // enemy joining a chase or a second look at the same watch.
      if (d > 165 || t - here.first < 400) continue;
      const prior = choices.at(-1);
      if (prior && (t - prior.last < 1250 || Math.hypot(prior.at[0] - point.x, prior.at[1] - point.y) < 112))
        continue;
      if (here.first - lastFight < 750 || chase || e.state === 'alert') continue;
      choices.push({
        ...here,
        lead: t - here.first,
        atDecision: xy(point),
        range: Math.round(d),
        poll: round(s.chaos.getValue()),
        scene: view(near, field),
      });
      marks.add(id);
    }
    for (const e of pursuing) {
      marks.add(group(e.id));
      const on = choices.at(-1);
      if (on && !on.follow && on.g !== group(e.id) && t - on.last < 6500) on.follow = [t - on.last, e.id];
    }
    if (t - lastSample >= 1000) {
      lastSample = t;
      note('位置', [...xy(point), round(hp), round(s.chaos.getValue()), store.getCarryWeight(), phase, ...(record.space?.climate ? exposure() : [])]);
    }
  }
  function finish(reason) {
    if (record.space) record.space.metres = round(record.space.metres);
    record.reason = reason;
    record.end = snapshot();
    // For the map in the replay only. Leave this unavailable to the
    // exploration policy until there are no further inputs to choose.
    record.exit = xy(layout.extractionPoint.position);
    record.end.load = load;
    record.paid = copy(f.report.pollution);
    record.totals = copy(f.report.totals);
    record.pace = copy(f.report.pace);
    record.fx = copy(f.report.mechanisms);
    record.costs = copy(f.report.costs);
    record.loot = store
      .getItems()
      .filter((i) => !startIds.has(i.id) && i.location.kind === 'stash' && !home.has(i.id))
      .map(describe);
    record.hazards = f.report.hazards && copy(f.report.hazards);
    record.use = copy(f.report.use);
    record.collected = s.search
      .getPresentationNodes()
      .filter((n) => n.collected)
      .map((n) => n.id);
    record.near = [...close];
    return record;
  }
  const home = new Set(
    store
      .getItems()
      .filter((i) => i.location.kind === 'stash')
      .map((i) => i.id),
  );
  return {
    record,
    note,
    update,
    snapshot,
    finish,
    ms,
    group,
    change(name) {
      phase = name;
      note('阶段', name);
    },
    get calm() {
      return !chase && ms() - Math.max(lastDamage, lastFight) > 800;
    },
    get chase() {
      return chase;
    },
  };
}
