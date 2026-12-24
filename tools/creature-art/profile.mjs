// One isolated walk per world. Evaluate both rules on each live frame, draw
// only one of them (ABBA). All hooks die with the temporary browser context.
import { withRift } from '../crystal/browser.mjs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function observe() {
  const s = window.__game.scene.getScene('RiftScene');
  const r = s.devRuntime,
    renderer = r.renderer,
    actors = r.actors;
  const frames = [],
    owners = new WeakMap(),
    previous = new WeakMap();
  const giant = { id: s.titan.rules.kind, name: s.titan.rules.name };
  function register(root, owner) {
    root.traverse((o) => {
      if (o.isMesh) owners.set(o, owner);
    });
  }
  register(r.scene.getObjectByName(giant.name), giant);
  let frame,
    shadow = false;
  for (const [id, m] of actors.enemies) {
    register(m.actor.root, { id, name: m.cast.species, detail: m.detail });
    const pose = m.actor.pose;
    m.actor.pose = (...args) => {
      const at = performance.now();
      pose(...args);
      frame.poseMs += performance.now() - at;
    };
  }
  for (const [id, m] of actors.colonies.bodies) {
    const owner = { id, name: m.tissue.name, detail: actors.colonies.detail.get(id) };
    register(m.tissue, owner);
    register(m.mesh, owner);
  }
  const colonies = actors.colonies.update.bind(actors.colonies);
  actors.colonies.update = (...args) => {
    const at = performance.now();
    colonies(...args);
    frame.colonyMs += performance.now() - at;
  };
  const proto = Object.getPrototypeOf(actors.enemies.values().next().value.detail);
  const follow = proto.follow;
  proto.follow = function (view, size, distance, ms, combat, lock) {
    follow.call(this, view, size, distance, ms, combat, lock);
    if (this.kind === 'titan') giant.detail = this;
    const rule = this.rule;
    const old = Number(
      distance > (previous.get(this) ? (rule.distance * rule.returnPct) / 100 : rule.distance),
    );
    previous.set(this, old);
    this.sample = {
      size,
      combat: !!combat,
      lock: !!lock,
      old,
      level: this.level,
      kind: this.kind,
      cut: rule.distantExitPct / 100,
    };
    if (frame.legacy) this.detail.set(old);
  };
  const gl = renderer.getContext(),
    timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const queue = [];
  let active;
  function begin(pass) {
    if (!timer || frames.length % 5 || queue.length > 48) return;
    active = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, active);
    queue.push({ query: active, pass, frame });
  }
  function end() {
    if (active) gl.endQuery(timer.TIME_ELAPSED_EXT);
    active = null;
  }
  function collect() {
    if (!queue.length) return;
    const invalid = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (queue.length && (invalid || gl.getQueryParameter(queue[0].query, gl.QUERY_RESULT_AVAILABLE))) {
      const { query, frame, pass } = queue.shift();
      if (!invalid) frame[pass].gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) * 1e-6;
      gl.deleteQuery(query);
    }
  }
  const draw = renderer.renderBufferDirect.bind(renderer);
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const owner = owners.get(object);
    if (!owner?.detail?.sample) return draw(camera, scene, geometry, material, object, group);
    const v = (frame.visible[owner.id] ??= {
      name: owner.name,
      ...owner.detail.sample,
      main: 0,
      shadow: 0,
      faces: 0,
    });
    const stat = renderer.info.render,
      before = stat.triangles,
      calls = stat.calls;
    draw(camera, scene, geometry, material, object, group);
    if (shadow) v.shadow += stat.calls - calls;
    else {
      v.main += stat.calls - calls;
      v.faces += stat.triangles - before;
    }
  };
  let pass;
  const shadows = renderer.shadowMap.render.bind(renderer.shadowMap);
  renderer.shadowMap.render = (...args) => {
    if (pass !== 'world') return shadows(...args);
    shadow = true;
    begin('shadow');
    shadows(...args);
    end();
    shadow = false;
    const { calls, triangles } = renderer.info.render;
    frame.shadow = { calls, triangles };
    begin('world');
  };
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    if (!frame) return render(scene, camera);
    pass =
      scene === r.scene
        ? 'world'
        : scene === r.haze.quad
          ? 'air'
          : scene === r.hands.scene
            ? 'hands'
            : 'film';
    if (pass !== 'world') begin(pass);
    render(scene, camera);
    end();
    const { calls, triangles } = renderer.info.render;
    const sub = pass === 'world' ? frame.shadow : null;
    frame[pass] = { calls: calls - (sub?.calls ?? 0), triangles: triangles - (sub?.triangles ?? 0) };
    pass = undefined;
  };
  const update = r.afterUpdate.bind(r);
  r.afterUpdate = () => {
    const now = performance.now();
    if (frame) frame.interval = now - frame.at;
    collect();
    const state = s.devPresentation;
    frame = {
      at: now,
      ms: s.devElapsedMs,
      legacy: [true, false, false, true][frames.length % 4],
      poseMs: 0,
      colonyMs: 0,
      resolved: s.titan.resolved,
      visible: {},
      pounce: state.enemies.some((e) => e.visibility > 0 && e.pounce > 0),
    };
    frames.push(frame);
    update();
    frame.cpu = performance.now() - now;
  };
  window.readLodSample = () => ({
    frames,
    gpu: !!timer,
    marks: s.titan.marks.map((m) => m.dueMs),
    resolved: s.titan.resolved,
    end: s.devPresentation.player.position,
    hp: s.combat.getHealth(),
  });
}

function summary(sample) {
  const frames = sample.frames.filter((f) => f.interval && f.world && f.ms > 500);
  function metric(rows, read) {
    const values = rows
      .map(read)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!values.length) return;
    return [
      values.reduce((s, n) => s + n, 0) / values.length,
      values[Math.ceil(0.95 * values.length) - 1],
    ].map((v) => +v.toFixed(3));
  }
  function group(rows) {
    const creatures = (f) => Object.values(f.visible).filter((v) => v.main);
    const stats = {
      frames: rows.length,
      interval: metric(rows, (f) => f.interval),
      cpu: metric(rows, (f) => f.cpu),
      poses: metric(rows, (f) => f.poseMs),
      colonies: metric(rows, (f) => f.colonyMs),
      visible: metric(rows, (f) => creatures(f).length),
      levels: [0, 1, 2].map(
        (n) =>
          metric(rows, (f) => creatures(f).filter((v) => (f.legacy ? v.old : v.level) === n).length)?.[0],
      ),
      creatureFaces: metric(rows, (f) => creatures(f).reduce((sum, v) => sum + v.faces, 0)),
      creatureCalls: metric(rows, (f) => creatures(f).reduce((sum, v) => sum + v.main, 0)),
    };
    for (const pass of ['world', 'shadow', 'air', 'hands', 'film'])
      stats[pass] = {
        calls: metric(rows, (f) => f[pass]?.calls),
        triangles: metric(rows, (f) => f[pass]?.triangles),
        gpu: metric(rows, (f) => f[pass]?.gpuMs),
      };
    return stats;
  }
  const species = {},
    prior = new Map();
  let unsafe = 0,
    switches = 0;
  for (const f of frames) {
    const current = new Set();
    for (const [id, v] of Object.entries(f.visible)) {
      if (!v.main || !(v.size >= 0)) continue;
      current.add(id);
      const last = prior.get(id);
      if (last !== undefined && last !== v.level) switches++;
      if ((v.combat && v.level !== 0) || (v.lock && last !== undefined && v.level > last)) unsafe++;
      prior.set(id, v.level);
      const record = (species[v.name] ??= { ms: 0, candidateMs: 0, peakCalls: 0, min: 1, nearMs: 0 });
      record.ms += f.interval;
      if (v.size < v.cut && !v.combat && !v.lock) record.candidateMs += f.interval;
      if (v.level === 0) record.nearMs += f.interval;
      record.peakCalls = Math.max(record.peakCalls, v.main);
      record.min = Math.min(record.min, v.size);
    }
    for (const id of prior.keys()) if (!current.has(id)) prior.delete(id);
  }
  return {
    distance: group(frames.filter((f) => f.legacy)),
    screen: group(frames.filter((f) => !f.legacy)),
    species,
    switches,
    unsafe,
    pounceFrames: frames.filter((f) => f.pounce).length,
  };
}

const worlds = process.argv.slice(2);
for (const world of worlds.length ? worlds : ['crystal-fibre', 'ruptured-film', 'cinder-ridge']) {
  const seed = world === 'cinder-ridge' ? 92 : 156;
  await withRift(
    'severe',
    async (page) => {
      await page.evaluate(observe);
      const to = (ms) =>
        page.waitForFunction(
          (ms) => {
            const s = window.__game.scene.getScene('RiftScene');
            return s.devElapsedMs >= ms || s.runController.isRunEnded();
          },
          ms,
          { timeout: 45000 },
        );
      const move = async (key, ms) => {
        await page.keyboard.down(key);
        try {
          await to(ms);
        } finally {
          await page.keyboard.up(key);
        }
      };
      if (world === 'cinder-ridge') {
        await to(15400);
        await move('d', 18550);
        await move('w', 27200);
      } else {
        await to(2050);
        if (world === 'crystal-fibre') await move('s', 2870);
        await move('w', world === 'crystal-fibre' ? 6270 : 4750);
        await move('s', world === 'crystal-fibre' ? 7900 : 5560);
        if (world === 'ruptured-film') await move('ArrowRight', 5850);
      }
      const sample = await page.evaluate(() => window.readLodSample());
      const { frames, ...meta } = sample;
      const result = { world, seed, ...meta, ...summary(sample) };
      console.log(JSON.stringify(result));
      if (process.env.CAPTURE_DIR)
        await writeFile(join(process.env.CAPTURE_DIR, world + '.json'), JSON.stringify({ result, frames }));
      if (result.unsafe) throw Error('动作保护期间发生降档 ' + world);
    },
    { world, seed },
  );
}
