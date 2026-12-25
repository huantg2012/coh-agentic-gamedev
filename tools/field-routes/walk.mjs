/** A navigation aid for the isolated QA browser. Knows the terrain, the
 * (normally hidden) exit, requested loot and original patrol legs. Does not
 * know future detections, drops or damage. Returns walking instructions only. */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const yaw = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const arc = (rad) => Math.atan2(Math.sin(rad), Math.cos(rad));

export function navigation(s) {
  const {
    layout,
    crystalSpace: { cols, rows, tileSize: t, margin },
    pollution,
  } = s.devRuntime.world;
  const body = s.nativeBody,
    size = cols * rows;
  const cell = (p) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const at = (i) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
  const supported = new Int8Array(size),
    terrain = new Float32Array(size);
  const room = (i) => {
    if (!supported[i]) {
      const p = at(i);
      supported[i] = [22, 16, 12, 10].find((r) => body.supports(p, r, r)) ?? -1;
    }
    return supported[i];
  };
  const clear = (p, q, r = 10) => body.displacementFraction(p, r, r, q.x - p.x, q.y - p.y) >= 1 - 1e-7;
  const add = (field, x, y, range, cost) => {
    for (let j = Math.max(0, Math.floor((y - range) / t)); j < Math.min(rows, (y + range) / t); j++) {
      for (let i = Math.max(0, Math.floor((x - range) / t)); i < Math.min(cols, (x + range) / t); i++) {
        const d = Math.hypot((i + 0.5) * t - x, (j + 0.5) * t - y);
        if (d < range) field[j * cols + i] += cost * (1 - d / range) ** 2;
      }
    }
  };
  for (const p of pollution.paintCells) add(terrain, p.x, p.y, 60, 4);
  for (const v of pollution.volumes)
    add(
      terrain,
      (v.minCol + v.maxCol + 1) * 16,
      (v.minRow + v.maxRow + 1) * 16,
      (v.maxCol - v.minCol + 1) * 28,
      12,
    );
  const exposure = terrain.slice();
  for (let i = 0; i < size; i++) terrain[i] += 1 + Math.max(0, 52 - margin[i]) * 0.16;
  function route(start, end, avoid, omit = []) {
    const risk = terrain.slice();
    if (avoid)
      for (const e of layout.enemySpawns) {
        if (omit.includes(e.watch?.group) || !s.combat.isEnemyAlive(e.id)) continue;
        const [a, b] = e.patrol.waypoints;
        for (let k = 0; k <= 3; k++)
          add(
            risk,
            (a.col + 0.5 + ((b.col - a.col) * k) / 3) * t,
            (a.row + 0.5 + ((b.row - a.row) * k) / 3) * t,
            e.patrolRules.sight + 54,
            avoid,
          );
      }
    const first = cell(start),
      last = cell(end);
    const cost = new Float64Array(size).fill(Infinity),
      prev = new Int32Array(size).fill(-1);
    const heap = [],
      settled = new Uint8Array(size);
    function push(i) {
      const el = { i, f: cost[i] + dist(at(i), end) };
      let j = heap.length;
      while (j > 0 && heap[(j - 1) >> 1].f > el.f) {
        heap[j] = heap[(j - 1) >> 1];
        j = (j - 1) >> 1;
      }
      heap[j] = el;
    }
    function pop() {
      const i = heap[0].i,
        v = heap.pop();
      if (!heap.length) return i;
      let j = 0;
      while (2 * j + 1 < heap.length) {
        let k = 2 * j + 1;
        if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++;
        if (heap[k].f >= v.f) break;
        heap[j] = heap[k];
        j = k;
      }
      heap[j] = v;
      return i;
    }
    cost[first] = 0;
    push(first);
    const steps = [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols];
    const point = (i) => (i === first ? start : i === last ? end : at(i));
    while (heap.length) {
      const a = pop();
      if (a === last) break;
      if (settled[a]) continue;
      settled[a] = 1;
      const p = point(a);
      for (const h of steps) {
        const b = a + h;
        if (b < 0 || b >= size || settled[b] || room(b) < 10) continue;
        const next =
          cost[a] +
          t *
            (Math.abs(h) === 1 || Math.abs(h) === cols ? 1 : Math.SQRT2) *
            (risk[b] + Math.max(0, 16 - room(b)) * 0.42);
        if (next >= cost[b] || !clear(p, point(b))) continue;
        cost[b] = next;
        prev[b] = a;
        push(b);
      }
    }
    if (first === last) return [end];
    if (prev[last] < 0) throw Error('No walking path ' + JSON.stringify([start, end]));
    const path = [last];
    while (path.at(-1) !== first) path.push(prev[path.at(-1)]);
    path.reverse();
    const result = [];
    for (let i = 0; i < path.length - 1; ) {
      const a = point(path[i]);
      let k = path.length - 1;
      for (; k > i + 1; k--) {
        const b = point(path[k]),
          len = dist(a, b),
          n = Math.ceil(len / t);
        const clearance = Math.min(17, room(path[i]), room(path[k]), body.supports(a, 14, 14) ? 17 : 10);
        if (!clear(a, b, Math.max(10, clearance))) continue;
        let price = 0;
        for (let j = 1; j <= n; j++)
          price += (risk[cell({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })] * len) / n;
        if (price <= (cost[path[k]] - cost[path[i]]) * 1.07 + 4) break;
      }
      result.push(point(path[k]));
      i = k;
    }
    return result;
  }
  return { route, clear, margin: (p) => margin[cell(p)], exposure: (p) => exposure[cell(p)] };
}
