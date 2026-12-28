// Isolated browser only. Dispatch the same public key / right-drag events as
// the live controls. No changes to the character, monster, save or loot.
import { navigation, dist, yaw, arc } from './walk.mjs';
import { discernible } from '../../src/systems/crystal/field-focus.ts';
import { observer, xy } from './observe.mjs';
import { riftMetres } from '../../src/config/rift-distance.ts';

function keyboard(scene) {
  const held = new Set();
  const key = (n, on) => {
    if (held.has(n) === on) return;
    if (on) held.add(n);
    else held.delete(n);
    window.dispatchEvent(
      new KeyboardEvent(on ? 'keydown' : 'keyup', {
        code: n === 32 ? 'Space' : (n < 58 ? 'Digit' : 'Key') + String.fromCharCode(n),
        keyCode: n,
        which: n,
        key: n === 32 ? ' ' : String.fromCharCode(n).toLowerCase(),
        bubbles: true,
        cancelable: true,
      }),
    );
  };
  return (intent = {}) => {
    const angle = intent.yaw;
    if (angle !== undefined) {
      const dx = Math.round(arc(angle - scene.player.getFacingAngle()) / 0.0026);
      const dy = Math.round((scene.crystal.pitch - (intent.pitch ?? -0.17)) / 0.0026);
      if (dx || dy) {
        scene.crystal.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2 }));
        document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, buttons: 2 }));
        document.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));
      }
    }
    const keys = [
      intent.move && 87,
      intent.back && 83,
      intent.attack && 32,
      intent.action && 69,
      intent.tool !== undefined && scene.toolKeys[intent.tool]?.keyCode,
    ].filter(Boolean);
    for (const n of held) if (!keys.includes(n)) key(n, false);
    for (const n of keys) key(n, true);
  };
}

function* travel(s, nav, log, options) {
  const { ms, change, record, group, snapshot, note } = log;
  const { layout } = s.devRuntime.world,
    f = s.arsenal,
    store = f.store;
  const p = () => s.player.getPosition(),
    enemies = () => s.devPresentation.enemies;
  const nodes = () => s.search.getPresentationNodes();
  const prompt = () => s.search.getPrompt();
  const toward = (q, move = true, pitch) => ({ move, yaw: yaw(p(), q), pitch });
  const idle = () => s.devPresentation.player.attack.phase === 'idle' && !s.player.isMoving();
  const avoid = options.route === 'avoid',
    greedy = options.route === 'greedy';
  const price = avoid ? 1.6 : options.route === 'return' ? 1.2 : 0.11;
  const inspected = new Set([0]);
  function* wait(amount) {
    const end = ms() + amount;
    while (ms() < end) yield {};
  }
  function* face(q, time) {
    const end = ms() + time;
    while (ms() < end) yield toward(q, false);
  }
  // Survey both shoulders before entering a resource site or an exit.
  // Only turn to a moving target after it has appeared in the front view.
  function* survey(goal) {
    const axis = yaw(p(), goal);
    for (const tilt of [0, -0.76, 0.76]) {
      if (!log.calm) return;
      const until = ms() + 140;
      while (ms() < until) yield { yaw: axis + tilt };
      const guard = enemies().find(
        (e) =>
          e.hp > 0 &&
          discernible(e.visibility) &&
          !inspected.has(group(e.id)) &&
          dist(p(), e.position) <= 165 &&
          Math.abs(arc(yaw(p(), e.position) - s.player.getFacingAngle())) < 0.75,
      );
      if (guard) {
        inspected.add(group(guard.id));
        yield* face(guard.position, 550);
        return;
      }
    }
  }
  // Lead pursuers away from the next search. Prefer a shoulder in the
  // direction of travel; stop trying after one short, bounded detour.
  function* breakAway(goal) {
    if (!log.chase) return;
    const until = ms() + 5700;
    let a,
      next = 0;
    note('侧撤', xy(p()));
    while (log.chase && ms() < until) {
      if (ms() > next) {
        const chasing = enemies().filter((e) => e.state === 'chase' && !e.targetingLure);
        let best = -Infinity;
        for (let i = 0; i < 24; i++) {
          const b = (i * Math.PI) / 12;
          const q = { x: p().x + Math.cos(b) * 77, y: p().y + Math.sin(b) * 77 };
          if (!nav.clear(p(), q, 12) || nav.margin(q) < 38) continue;
          const away = Math.min(80, ...chasing.map((e) => dist(q, e.position) - dist(p(), e.position)));
          const gain = dist(p(), goal) - dist(q, goal);
          const score =
            away +
            0.46 * gain -
            2 * Math.max(0, 221 - dist(q, goal)) +
            (a === b ? 13 : 0) -
            16 * nav.exposure(q) -
            Math.max(
              0,
              145 -
                Math.min(
                  145,
                  ...enemies()
                    .filter((e) => e.hp > 0 && discernible(e.visibility) && e.state !== 'chase')
                    .map((e) => dist(e.position, q)),
                ),
            );
          if (score > best) {
            best = score;
            a = b;
          }
        }
        if (best === -Infinity) break;
        next = ms() + 370;
      }
      yield { yaw: a, move: true };
    }
    if (!log.chase && a !== undefined) {
      const until = ms() + 610;
      while (ms() < until && nav.clear(p(), { x: p().x + Math.cos(a) * 14, y: p().y + Math.sin(a) * 14 }))
        yield { yaw: a, move: true };
    }
  }
  function* walk(goal, stop, weight = price, omit = [], max = 60000) {
    const start = ms();
    let last = ms(),
      check = { ...p() },
      route = [],
      stuck = 0,
      looked = false;
    while (!stop() && ms() - start < max) {
      if (dist(p(), goal) < 4) return false;
      if (
        !greedy &&
        goal === relic?.position &&
        !record.withdrawal &&
        log.chase &&
        dist(p(), goal) > 285 &&
        enemies().some((e) => e.state === 'chase' && group(e.id) === 1)
      ) {
        // A patrol can spot the player after the last search, on the way out.
        // Spend the single withdrawal here if it hasn't been taken already.
        record.withdrawal = ms();
        yield* breakAway(goal);
        last = ms();
        check = { ...p() };
        route = [];
        continue;
      }
      if (!route.length) {
        try {
          route = nav.route({ ...p() }, goal, weight, omit);
        } catch (error) {
          if (nav.clear(p(), goal)) route = [goal];
          else {
            note('无通路', error.message);
            return false;
          }
        }
      }
      let q = route[0];
      if (
        !looked &&
        log.calm &&
        dist(p(), goal) < 133 &&
        dist(p(), goal) > 75 &&
        s.floorScale >= 1 &&
        goal !== safe.position
      ) {
        looked = true;
        yield* survey(goal);
        last = ms();
        check = { ...p() };
        continue;
      }
      // Glance at a figure already visible on the approach, then go
      // around that patrol if we do not intend to engage it.
      if (log.calm && dist(p(), goal) > 95) {
        const scout = enemies()
          .filter(
            (e) =>
              discernible(e.visibility) &&
              !inspected.has(group(e.id)) &&
              e.hp > 0 &&
              Math.abs(arc(yaw(p(), e.position) - yaw(p(), q))) < 1.14 &&
              dist(p(), e.position) < 162,
          )
          .sort((a, b) => dist(p(), a.position) - dist(p(), b.position))[0];
        if (scout) {
          inspected.add(group(scout.id));
          yield* face(scout.position, 560);
          if (!omit.includes(group(scout.id))) {
            weight = Math.max(weight, 0.85);
            route = [];
          }
          last = ms();
          check = { ...p() };
          continue;
        }
      }
      if (route.length > 1 && (dist(p(), q) < 5 || (dist(p(), q) < 16 && nav.clear(p(), route[1], 12)))) {
        route.shift();
        continue;
      }
      if (ms() - last > 520) {
        if (dist(p(), check) < 9) {
          if (++stuck > 3) return false;
          note('绕开', xy(p()));
          const alt = yaw(p(), q) + (stuck % 2 ? 1 : -1) * Math.PI * 0.57;
          const end = ms() + 340;
          while (ms() < end) yield { yaw: alt, move: true };
          route = [];
        }
        last = ms();
        check = { ...p() };
      }
      yield toward(q, true);
    }
    return stop();
  }
  // A single sidestep before committing to the cache fight. Pick the
  // drier shoulder with a clear approach at this weapon's reach. The
  // guard can close while the player moves. No forecast of enemy motion.
  function* flank(first) {
    const start = { ...p() },
      target = { ...first.position },
      angle = yaw(start, target);
    const reach = (f.plan()?.reach ?? 0) - 4;
    const candidates = [];
    for (const step of [78, 56, 38])
      for (const dir of [-1, 1]) {
        const q = { x: start.x - dir * step * Math.sin(angle), y: start.y + dir * step * Math.cos(angle) };
        if (!nav.clear(start, q, 12) || nav.margin(q) < 22) continue;
        const run = Math.max(0, dist(q, target) - reach);
        const aim = yaw(q, target),
          at = (d) => ({ x: q.x + d * Math.cos(aim), y: q.y + d * Math.sin(aim) });
        let cost = nav.clear(q, at(run), 12) ? 0 : 100;
        for (const u of [0.25, 0.5, 0.75, 1]) {
          const along = { x: start.x + u * (q.x - start.x), y: start.y + u * (q.y - start.y) };
          cost += nav.exposure(along) + nav.exposure(at(run * u));
        }
        cost += nav.exposure(at(run)) * 3 + Math.max(0, 64 - nav.margin(at(run))) - step * 0.04;
        candidates.push({ q, cost });
      }
    const choice = candidates.sort((a, b) => a.cost - b.cost)[0];
    if (!choice) return;
    const t = ms();
    note('侧移', xy(choice.q));
    while (ms() - t < 1550 && dist(p(), choice.q) > 6) yield toward(choice.q);
    record.flank = { from: xy(start), to: xy(p()), ms: ms() - t, at: t };
    yield* face(target, 130);
  }
  function* fight(watch, max) {
    const start = ms(),
      initial = f.totals.kills,
      anchor = { ...p() };
    let last = -1000,
      missing = 0,
      heading = s.player.getFacingAngle();
    const hitRange = () => Math.max(0, (f.plan()?.reach ?? 0) - 4);
    while (ms() - start < max && f.weapon) {
      const targets = enemies()
        .filter((e) => e.hp > 0 && group(e.id) === watch && discernible(e.visibility))
        .sort((a, b) => dist(p(), a.position) - dist(p(), b.position));
      const first = targets[0];
      if (!first) {
        if (++missing > 18 || !enemies().some((e) => group(e.id) === watch && e.hp > 0)) break;
        yield { yaw: heading + (missing <= 6 ? 0 : missing <= 12 ? -0.74 : 0.74) };
        continue;
      }
      missing = 0;
      const plan = f.plan(),
        d = dist(p(), first.position);
      const another = targets[1];
      let angle = yaw(p(), first.position);
      heading = angle;
      if (another && plan.targets > 1 && dist(p(), another.position) < plan.reach + 10) {
        const dif = arc(yaw(p(), another.position) - angle);
        if (
          plan.mode === 'fan'
            ? Math.abs(dif) < (plan.width * Math.PI) / 185
            : Math.abs(Math.sin(dif / 2)) * Math.max(dist(p(), another.position), d) < plan.width * 0.5
        )
          angle += dif * 0.5;
      }
      const ready = d <= hitRange() + 1 && Math.abs(arc(angle - s.player.getFacingAngle())) < 0.18;
      const attack = ready && ((options.combo && !!plan.combo) || ms() - last > Math.max(120, plan.interval - 35));
      if (attack) last = ms();
      // A second run on the same assignment changes only the resource
      // fight. Watch the telegraph and try to preserve a weapon's reach
      // with S. A wall, ledge, exposed ground or a third pursuer can
      // still defeat the manoeuvre. Never change the actor or its speed.
      if (options.backstep && watch === 1) {
        const warned = targets.some(
          (e) => (e.attack.phase === 'windup' || (e.pounce > 0 && e.pounce < 1)) && dist(p(), e.position) < 64,
        );
        const q = { x: p().x - 18 * Math.cos(angle), y: p().y - 18 * Math.sin(angle) };
        const back =
          (d < hitRange() - 6 || (warned && d < 54)) &&
          dist(q, anchor) < 150 &&
          nav.clear(p(), q, 12) &&
          nav.margin(q) >= 22 &&
          nav.exposure(q) < 0.65;
        if (back) record.backsteps = (record.backsteps ?? 0) + 1;
        yield { yaw: angle, move: !back && d > hitRange() - 3 && !warned, back, attack };
      } else yield { yaw: angle, move: d > hitRange() - 3, attack };
    }
    return f.totals.kills > initial;
  }
  function* takeNear(position) {
    const start = ms();
    while (ms() - start < 1900) {
      const row = s.fieldInventory.getNearby()[0];
      if (prompt() === 'pickup' && row) {
        if (store.getWeight(row) > store.getCapacity() - store.getCarryWeight()) return;
        yield {};
        yield { action: true };
        yield {};
        if (store.getItem(row.id)?.location.kind !== 'ground') return;
      } else if (dist(p(), position) > 9 && nav.clear(p(), position)) yield toward(position);
      else return;
    }
  }
  function* search(site, timeout = 5500) {
    const arrived = () => s.search.getPresentationTarget().targetId === site.id && prompt() === 'search';
    const point = site.position;
    if (!arrived()) yield* walk(point, arrived, price);
    const start = ms(),
      hp = s.combat.getHealth();
    while (ms() - start < timeout) {
      if (nodes().some((n) => n.id === site.id && n.collected)) {
        note('取到', site.id);
        yield {};
        yield* wait(175);
        yield* takeNear(point);
        return true;
      }
      if (!greedy && s.combat.getHealth() + 15 < hp && log.chase) break;
      if (!f.state.search && s.floorScale < 1 && dist(p(), point) > 10) {
        yield toward(point);
      } else if (arrived() || f.state.search?.node === site.id) {
        yield { ...toward(point, false, -0.46), action: !s.player.isMoving() };
      } else if (prompt() === 'pickup') {
        const row = s.fieldInventory.getNearby()[0];
        if (!row || store.getWeight(row) > store.getCapacity() - store.getCarryWeight()) break;
        yield* takeNear(point);
        yield {};
      } else if (dist(p(), point) > 9) yield toward(point);
      else break;
    }
    note('未取到', [site.id, prompt(), s.search.getPresentationTarget().targetId]);
    yield {};
    return false;
  }
  function* tool(i, cancel = false) {
    yield {};
    const end = ms() + 1800;
    while (!idle() && ms() < end) yield {};
    const before = f.totals.tools;
    yield { tool: i };
    const start = ms();
    while (f.busy && ms() - start < 3000) yield { move: cancel && ms() - start >= 310 };
    note('用物', [i, ms() - start, f.totals.tools - before]);
    yield {};
  }
  const safe = layout.kindlingNodes.find((n) => n.id === 'r100-kindling-safe-1');
  const cache = layout.kindlingNodes.find((n) => n.id === record.goal);
  const relic = layout.contaminantNodes.find((n) => n.id === 'r100-contaminant-contested-1');
  record.start = snapshot();
  record.start.forwardMetres = riftMetres(s.visibility.getEffectiveRadius(0));
  yield* wait(830);
  if (!avoid) {
    change('sentry');
    // A thick bank of fog can hide the patrol beyond the entry lamp.
    // Advance only along the normal route to the first woodpile. Don't
    // acquire an invisible target, use its position, or pull it into range.
    if (!enemies().some(e => discernible(e.visibility) && group(e.id) === 0)) {
      const until = ms() + 810;
      const start = { ...p() };
      while (ms() < until && dist(p(), start) < 46 && dist(p(), safe.position) > 18) {
        if (enemies().some(e => discernible(e.visibility) && group(e.id) === 0)) break;
        yield toward(safe.position);
      }
      note('先向薪柴走近', xy(p()));
    }
    const killed = yield* fight(0, 11500);
    yield* wait(190);
    if (killed) {
      const drop = store.getItems().find((i) => i.location.kind === 'ground');
      if (drop) yield* takeNear(drop.location.position);
    }
  }
  change('safe');
  yield* search(safe);
  yield* wait(420);
  if (!avoid) {
    const until = ms() + 2000;
    while (!log.calm && ms() < until) yield {};
  }
  record.decision = { ...snapshot(), calm: log.calm };
  if (options.tools?.length && !options.tools.some((row) => row[2] === 'full')) {
    change('tool');
    for (const [i, row] of options.tools.entries()) if (row[2] === 'after') yield* tool(i, !!options.interrupt);
    if (options.interrupt) yield* tool(0);
    record.afterTools = snapshot();
  }
  if (options.waitPoll) {
    change('risk');
    while (s.chaos.getValue() < options.waitPoll) yield {};
    record.afterWait = snapshot();
  }
  if (options.route === 'linger') {
    change('linger');
    while (f.report.pace.firstFullMs === undefined || ms() < f.report.pace.firstFullMs + 5000) yield {};
    const slot = options.tools?.findIndex((row) => row[2] === 'full');
    if (slot >= 0) {
      record.atCap = snapshot();
      change('tool');
      yield* tool(slot);
      record.afterTools = snapshot();
      change('linger');
      while (s.chaos.getValue() < 100) yield {};
      record.atRecap = snapshot();
      yield* wait(2200);
    }
  } else if (options.route !== 'return') {
    change('out');
    const atCache = () =>
      enemies().some((e) => group(e.id) === 1 && discernible(e.visibility) && dist(p(), e.position) < 168);
    if (!avoid) {
      yield* walk(cache.position, atCache, price, [1]);
      if (log.chase && !enemies().some((e) => e.state === 'chase' && group(e.id) === 1)) {
        yield* breakAway(cache.position);
        yield* walk(cache.position, atCache, price, [1]);
      }
      if (atCache()) {
        const first = enemies().find((e) => group(e.id) === 1 && discernible(e.visibility));
        yield* face(first.position, 530);
        record.cache = snapshot();
        if (greedy || options.fightCache) {
          if (options.tools?.length)
            for (const [i, row] of options.tools.entries())
              if (row[2] === 'cache') {
                const until = ms() + 1750;
                while (ms() < until && discernible(first.visibility) && dist(p(), first.position) > 105)
                  yield toward(first.position);
                yield* tool(i);
              }
          change('contest');
          if (options.flank) yield* flank(first);
          yield* fight(1, 12500);
        }
      }
    }
    change('cache');
    yield* search(cache, greedy ? 6200 : 3800);
    record.second = snapshot();
    if (
      !greedy &&
      relic &&
      s.devRuntime.world.definition.grade !== 'low' &&
      log.chase &&
      s.combat.getHealth() >= 30 &&
      s.chaos.getValue() < 92
    ) {
      record.withdrawal = ms();
      yield* breakAway(relic.position);
    }
    if (greedy) {
      const deeper = layout.kindlingNodes
        .filter((n) => n.tier === 'deep')
        .sort(
          (a, b) =>
            dist(p(), a.position) +
            dist(a.position, layout.extractionPoint.position) -
            dist(p(), b.position) -
            dist(b.position, layout.extractionPoint.position),
        )[0];
      if (deeper) {
        change('deep');
        yield* search(deeper);
      }
    }
    if (
      s.devRuntime.world.definition.grade !== 'low' &&
      relic &&
      s.combat.getHealth() >= 30 &&
      s.chaos.getValue() < 92
    ) {
      change('relic');
      yield* search(relic, 3400);
    }
  }
  change('back');
  record.return = snapshot();
  const exit = layout.extractionPoint.position;
  const arrived = () => prompt() === 'extract';
  yield* walk(exit, arrived, price);
  if (!arrived()) yield* walk(exit, arrived, 1.9);
  if (!arrived()) return 'stranded';
  yield {};
  record.beforeExit = snapshot();
  for (let tries = 0; tries < 4; tries++) {
    // After searching right beside a gate, residual movement may carry us
    // back out of the prompt between seeing it and pressing E. Return on
    // foot, on the same clock, with any pursuers still active.
    if (tries > 0 && !arrived()) {
      note('重新靠近出口', xy(p()));
      yield* walk(exit, arrived, price, [], 3000);
      if (!arrived()) return 'stranded';
      yield {};
    }
    yield { action: true };
    yield* wait(210);
  }
  return 'missed-exit';
}

export async function runTrip(options) {
  const game = window.__game,
    s = game.scene.getScene('RiftScene');
  const nav = navigation(s),
    log = observer(s, nav, options),
    keys = keyboard(s);
  const journey = travel(s, nav, log, options);
  let result, dodge;
  const shots = new Set();
  function shoot(name) {
    if (!window.__fieldShot || shots.has(name)) return;
    shots.add(name);
    void window.__fieldShot(name, log.ms());
  }
  function sidestep() {
    const t = s.titan;
    if (!t) return false;
    const point = s.player.getPosition();
    if (dodge && (dist(point, dodge) < 6 || log.ms() >= dodge.until)) dodge = undefined;
    const danger = t.marks.slice(t.resolved).filter((m) => m.dueMs - log.ms() < 1650);
    if (!dodge && danger.some((m) => t.threatens(m, point))) {
      const moves = [];
      for (let i = 0; i < 16; i++)
        for (const d of [40, 62, 82, 112]) {
          const a = (Math.PI * i) / 8,
            x = point.x + d * Math.cos(a),
            y = point.y + d * Math.sin(a),
            q = { x, y };
          if (nav.clear(point, q, 12) && nav.margin(q) > 30 && !danger.some((m) => t.threatens(m, q))) {
            moves.push({ ...q, score: d + 14 * Math.abs(arc(a - s.player.getFacingAngle())) });
          }
        }
      const pos = moves.sort((a, b) => a.score - b.score)[0];
      if (pos) {
        dodge = { ...pos, until: log.ms() + 1650 };
        log.note('闪避', xy(pos));
      }
    }
    if (!dodge) return false;
    keys({ move: true, yaw: yaw(point, dodge) });
    return true;
  }
  function step() {
    if (s.runController.isRunEnded()) {
      const run = s.runController.exportRuntimeState();
      if (!run.settlementSaved) return;
      log.update(true);
      result = log.finish(run.lastEndReason);
      result.saved = run.settlementSaved;
      result.settled = run.lastKindling;
      return;
    }
    log.update();
    if (options.resumeAt) {
      const pace = s.arsenal.report.pace;
      const locked = s.titan?.marks.slice(s.titan.resolved).some((m) => m.dueMs - log.ms() > 1300);
      if (
        (options.resumeAt === 'second-search' && s.arsenal.totals.searches >= 2) ||
        (options.resumeAt === 'chase' && log.chase && s.arsenal.totals.hits > 0 && pace.pursuitMs > 180) ||
        (options.resumeAt === 'titan' && locked) ||
        (options.resumeAt === 'purge' && log.record.afterTools && s.arsenal.totals.purged > 0)
      ) {
        result = { checkpoint: options.resumeAt };
        return;
      }
    }
    if (options.capture && !options.fixed) {
      if (log.ms() < 800) shoot('entry');
      if (log.record.swings.length) shoot('strike');
      if ((s.search.getChannelProgress01() ?? 0) > .15) shoot('search');
      if (log.record.decision) shoot('decision');
      if (log.record.cache) shoot('cache');
      if (log.record.calls.length) shoot('titan');
      if (s.chaos.getValue() >= 100) shoot('full');
    }
    if (sidestep()) return;
    const intent = journey.next();
    if (intent.done || log.ms() > (options.limit ?? 150) * 1000) {
      result = log.finish(intent.value ?? 'timeout');
      return;
    }
    keys(intent.value);
  }
  try {
    if (options.fixed) {
      game.loop.sleep();
      let t = game.loop.now;
      const hz = options.hz ?? 30,
        dt = 1000 / hz;
      for (let i = 0; !result && i < ((options.limit ?? 150) + 12) * hz; i++) {
        step();
        if (!result) game.headlessStep((t += dt), dt);
        if (i % 300 === 299) await new Promise((r) => setTimeout(r, 0));
      }
    } else {
      await new Promise((resolve, reject) => {
        const tick = () => {
          try {
            step();
            if (!result) return;
            resolve();
          } catch (e) {
            reject(e);
          }
          game.events.off('poststep', tick);
        };
        game.events.on('poststep', tick);
      });
    }
    if (!result) throw Error('Did not settle in time');
    return result;
  } finally {
    keys();
    if (options.fixed && !result?.checkpoint) game.loop.wake();
  }
}
