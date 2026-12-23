// Read-only regression driver. Price a detour around the frozen patrol
// legs and the colony footprints. No visibility, speed or AI overrides.
// Pass as a standalone page.evaluate callback.
export function planDetour() {
  const s = window.__game.scene.getScene('RiftScene');
  const {
    layout,
    crystalSpace: { cols, rows, tileSize: t, margin },
    pollution,
  } = s.devRuntime.world;
  const body = s.nativeBody,
    start = s.player.getPosition(),
    end = s.devPresentation.exit.position;
  const index = (p) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const point = (i) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const first = index(start),
    last = index(end);
  const risk = new Float32Array(cols * rows).fill(1);
  function add(x, y, r, price) {
    const i = Math.floor(x / t),
      j = Math.floor(y / t),
      a = Math.ceil(r / t);
    for (let row = Math.max(0, j - a); row <= Math.min(rows - 1, j + a); row++)
      for (let col = Math.max(0, i - a); col <= Math.min(cols - 1, i + a); col++) {
        const dist = Math.hypot(x - (col + 0.5) * t, y - (row + 0.5) * t);
        if (dist < r) risk[row * cols + col] += price * (1 - dist / r) ** 2;
      }
  }
  for (const spawn of layout.enemySpawns) {
    const [a, b] = spawn.patrol.waypoints;
    for (let i = 0; i <= 4; i++)
      add(
        t * (a.col + 0.5 + ((b.col - a.col) * i) / 4),
        t * (a.row + 0.5 + ((b.row - a.row) * i) / 4),
        211,
        2.1,
      );
  }
  for (const p of pollution.paintCells) add(p.x, p.y, 62, 5);
  for (const b of pollution.volumes)
    add((b.minCol + b.maxCol + 1) * 16, (b.minRow + b.maxRow + 1) * 16, (b.maxCol - b.minCol + 1) * 26, 12);
  const span = cols * rows;
  // A ring queue propagates changes to the cheapest walking cost.
  for (const radius of [22, 17, 13]) {
    const from = new Int32Array(span).fill(-1),
      cost = new Float64Array(span).fill(Infinity);
    const active = new Uint8Array(span),
      pass = new Int8Array(span),
      queue = new Int32Array(span);
    const moves = [1, -1, cols, -cols, cols + 1, cols - 1, 1 - cols, -1 - cols];
    let head = 0,
      tail = 0;
    const push = (i) => {
      if (!active[i]) {
        active[i] = 1;
        queue[tail++ % span] = i;
      }
    };
    const can = (i) => {
      if (!pass[i]) pass[i] = margin[i] >= 48 && body.supports(point(i), radius, radius) ? 1 : -1;
      return pass[i] > 0;
    };
    from[first] = first;
    cost[first] = 0;
    push(first);
    while (head < tail) {
      const a = queue[head++ % span];
      active[a] = 0;
      if (cost[a] >= cost[last]) continue;
      for (const delta of moves) {
        const b = a + delta;
        if (!can(b)) continue;
        const diag = Math.abs(delta) !== cols && Math.abs(delta) !== 1;
        const value = cost[a] + (diag ? Math.SQRT2 : 1) * t * risk[b];
        if (value >= cost[b]) continue;
        const p = point(a),
          q = point(b);
        if (body.displacementFraction(p, radius, radius, q.x - p.x, q.y - p.y) < 1) continue;
        from[b] = a;
        cost[b] = value;
        push(b);
      }
    }
    if (from[last] < 0) continue;
    const cells = [last];
    for (let i = from[last]; i !== first; i = from[i]) cells.push(i);
    cells.push(first);
    cells.reverse();
    const at = (i) => (i === 0 ? start : i === cells.length - 1 ? end : point(cells[i]));
    const smooth = (i, j) => {
      const a = at(i),
        b = at(j);
      if (body.displacementFraction(a, radius, radius, b.x - a.x, b.y - a.y) < 1) return false;
      const length = d(a, b),
        n = Math.ceil(length / t);
      let total = 0;
      for (let k = 1; k <= n; k++) {
        const cell = index({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
        if (margin[cell] < 42) return false;
        total += (risk[cell] * length) / n;
      }
      return total <= (cost[cells[j]] - cost[cells[i]]) * 1.12 + 4;
    };
    const path = [];
    for (let i = 0; i < cells.length - 1; ) {
      let j = cells.length - 1;
      while (j > i && !smooth(i, j)) j--;
      if (j === i) break;
      path.push(at(j));
      i = j;
    }
    if (path.at(-1) === end) return { radius, path };
  }
  throw Error('No clear detour');
}
