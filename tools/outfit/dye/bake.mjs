/** Offline transfer for rigid weapon studies. The game samples repeating UVs
 * shared by separate parts. Baking a local stain into the tile would put it
 * on every other part, so the receivers are NORMAL and linear COLOR_0. */
import assert from 'node:assert/strict';
import { Triangle, Vector3 } from 'three';
import { mat } from '../sculpt.mjs';
import { clamp, smooth } from '../arsenal/craft.mjs';

export const exposurePass = { size: 512, views: 36 };

// Build adjacency before simplification. A position weld would transfer a
// stain across two lips of a split or from an inlay onto its substrate.
function neighbours(model) {
  const links = Array.from({ length: model.p.length / 3 }, () => new Set());
  const ix = model.indices;
  for (let k = 0; k < ix.length; k += 3) {
    const a = ix[k],
      b = ix[k + 1],
      c = ix[k + 2];
    links[a].add(b).add(c);
    links[b].add(c).add(a);
    links[c].add(a).add(b);
  }
  return links;
}

// Signed normal change along each edge. Short turns such as a bevel
// contribute more than the long, gradual sweep of a handle.
function relief({ p, n }, links, i) {
  let sum = 0,
    total = 0;
  for (const j of links[i]) {
    let lengthSq = 0,
      turn = 0;
    for (let k = 0; k < 3; k++) {
      const span = p[3 * j + k] - p[3 * i + k];
      lengthSq += span * span;
      turn += span * (n[3 * j + k] - n[3 * i + k]);
    }
    if (lengthSq < 1e-14) continue;
    const weight = 1 / (1 + lengthSq / 0.0004);
    total += weight;
    sum += (weight * turn) / Math.sqrt(lengthSq);
  }
  return total ? sum / total : 0;
}

// Take the artist's exact pigment and AO samples into the error metric.
// A dyeMask may identify the turned interior separately from the parent
// material. Unmarked work keeps the pigment painted by the sculptor.
export function shadeStock(model, sculpt) {
  const links = neighbours(model);
  const high = { vertices: links.length, triangles: model.indices.length / 3 };
  const stats = { high, exposure: exposurePass, ridges: 0, recesses: 0, masked: 0 };
  const { p, clr } = model;
  let i = 0;
  for (const { g, m } of sculpt.parts) {
    const [, metal, glow] = mat[m];
    const mask = g.userData.dyeMask ?? 0;
    for (let j = 0; j < g.attributes.position.count; j++, i++) {
      if (glow || !links[i].size) continue;
      const t = 3 * i;
      const dye = typeof mask === 'function' ? mask(p[t], p[t + 1], p[t + 2], j) : mask;
      assert(Number.isFinite(dye) && dye >= 0 && dye <= 1, model.id + ' 受染遮罩越界');
      const bend = relief(model, links, i);
      const rim = smooth(0.14, 0.72, bend),
        cavity = smooth(0.04, 0.46, -bend);
      if (rim > 0.1) stats.ridges++;
      if (cavity > 0.1) stats.recesses++;
      if (dye > 0.01) stats.masked++;
      // Exposed metal keeps a narrow polished edge. Fibres mainly pick
      // up the dark fold. On a turned lip salt catches the outer ridge.
      const gain = 1 + (0.15 + 0.32 * metal) * rim - 0.45 * cavity;
      const salt = rim * (0.004 + 0.025 * metal + 0.095 * dye);
      for (let k = 0; k < 3; k++) {
        const stain = 1 - dye * (0.1 + 0.36 * cavity) * [1, 0.31, 0.44][k];
        clr[t + k] = clamp(clr[t + k] * gain * stain + salt * [1, 0.89, 0.7][k]);
      }
    }
  }
  assert.equal(i, high.vertices);
  return { links, stats };
}

// Find nearby low triangles *along* the original surface. In particular,
// a wall on the back of a thin tube is not a valid projection target.
function receivers(links, kept, faces) {
  const old = [...kept.keys()];
  const fan = old.map(() => []);
  for (let k = 0; k < faces.length; k++) fan[faces[k]].push(k - (k % 3));
  const owner = new Int32Array(links.length).fill(-1);
  const queue = old.slice();
  for (const [i, j] of kept) owner[i] = j;
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (const j of links[i])
      if (owner[j] === -1) {
        owner[j] = owner[i];
        queue.push(j);
      }
  }
  return { old, fan, owner };
}

// Fit the residual between each removed sample and the new triangle's
// interpolation. Accumulate first, then update once, so the result does
// not depend on the ordering of the triangles. The original samples have
// unit weight, preventing a dense patch from blurring its surroundings.
export function transferStock(model, { links, stats }, kept, faces) {
  const { old, fan, owner } = receivers(links, kept, faces);
  const delta = new Float64Array(6 * old.length),
    mass = new Float64Array(old.length);
  const { p, n, clr } = model;
  const tri = new Triangle(),
    point = new Vector3(),
    near = new Vector3(),
    bary = new Vector3();
  const normal = new Vector3(),
    sampled = new Vector3(),
    v = new Vector3();
  const fields = [n, clr];
  const candidates = new Set();
  let projected = 0;
  for (let i = 0; i < links.length; i++) {
    if (kept.has(i) || owner[i] < 0) continue;
    point.fromArray(p, 3 * i);
    normal.fromArray(n, 3 * i);
    candidates.clear();
    for (const j of links[i]) for (const k of fan[owner[j]]) candidates.add(k);
    let closest = Infinity,
      face = -1;
    for (const k of candidates) {
      tri.a.fromArray(p, 3 * old[faces[k]]);
      tri.b.fromArray(p, 3 * old[faces[k + 1]]);
      tri.c.fromArray(p, 3 * old[faces[k + 2]]);
      tri.closestPointToPoint(point, near);
      const d = point.distanceToSquared(near);
      if (d >= closest || !tri.getBarycoord(near, v)) continue;
      sampled.set(0, 0, 0);
      for (let j = 0; j < 3; j++) {
        const t = 3 * old[faces[k + j]],
          w = v.getComponent(j);
        sampled.x += w * n[t];
        sampled.y += w * n[t + 1];
        sampled.z += w * n[t + 2];
      }
      if (sampled.normalize().dot(normal) < 0.6) continue;
      bary.copy(v);
      closest = d;
      face = k;
    }
    if (face < 0) continue;
    projected++;
    const abc = bary.toArray();
    for (let j = 0; j < 3; j++) mass[faces[face + j]] += abc[j];
    for (let h = 0; h < 6; h++) {
      const src = fields[Math.floor(h / 3)],
        c = h % 3;
      let diff = src[i * 3 + c];
      for (let j = 0; j < 3; j++) diff -= abc[j] * src[3 * old[faces[face + j]] + c];
      for (let j = 0; j < 3; j++) delta[6 * faces[face + j] + h] += diff * abc[j];
    }
  }
  let updated = 0;
  for (const [i, j] of kept) {
    if (!mass[j]) continue;
    updated++;
    const w = 1 / (1 + mass[j]);
    for (let k = 0; k < 3; k++) {
      n[3 * i + k] += clamp(w * delta[6 * j + k], -0.16, 0.16);
      clr[3 * i + k] = clamp(clr[3 * i + k] + w * delta[6 * j + k + 3]);
    }
    normal
      .fromArray(n, 3 * i)
      .normalize()
      .toArray(n, 3 * i);
  }
  assert(projected && updated, model.id + ' 缺少从雕刻面到游戏模型的烘焙采样');
  return { ...stats, projected, updated, low: { vertices: kept.size, triangles: faces.length / 3 } };
}
