// The simulation and recovery validators must not pull Three or a workbench
// into the save loader. Export only timing landmarks from the final takes.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { combos, weapons } from '../../src/generated/arsenal-data.ts';
import { bladeStrokes } from '../../src/dev/showroom/blade-strokes.ts';
import { bladeEdges } from '../../src/dev/showroom/blade-edges.ts';
import { hammerDrafts } from '../../src/dev/showroom/hammer-take.ts';
import { hammerCombo } from '../../src/dev/showroom/hammer-combo.ts';
import { turnStrokes, turnCombo } from '../../src/dev/showroom/spear-turn.ts';
import { impactMotion } from '../../src/dev/showroom/club-impact.ts';
import { clubHeads } from '../../src/dev/showroom/club-heads.ts';
import { fitWindup, windupStrokes, windupCombo } from '../../src/dev/showroom/crowbar-windup.ts';

function source({ type, id }) {
  switch (type) {
    case '棍': {
      const head = clubHeads[id], fit = head && fitWindup(head);
      return impactMotion(fit?.clips ?? windupStrokes, fit?.combo ?? windupCombo, head?.backhandTurn);
    }
    case '矛': return { clips: turnStrokes, combo: turnCombo };
    case '锤': return { clips: hammerDrafts, combo: hammerCombo };
    case '刀': return bladeStrokes(bladeEdges[id]);
    default: throw Error(id);
  }
}
function timings({ clips, combo }) {
  const rows = [7, 8, 6].map(v => {
    const { contact, hold, interval } = clips[v];
    return { contact, hold, interval };
  });
  // Each splice depends on this contact alone. Verify both branches in
  // every context, including the wrapped third-to-first lift.
  for (let mask = 0; mask < 8; mask++) {
    const hits = [0, 1, 2].map(i => !!(mask & (1 << i)));
    const seq = combo(hits, true);
    for (const [i, s] of seq.strikes.entries()) {
      const row = rows[i], key = hits[i] ? 'hit' : 'miss';
      const end = (seq.strikes[i + 1]?.start ?? seq.duration) - s.start;
      assert.equal(s.at - s.start, row.contact);
      assert.equal(s.hold, s.hit ? row.hold : 0);
      let cut = row.contact + s.hold;
      while (cut < end && !seq.sample(s.start + cut + 0.001).transition) cut++;
      assert(cut < end && end < row.interval && !seq.sample(s.start + cut).transition);
      const branch = { cut, end };
      if (row[key]) assert.deepEqual(row[key], branch);
      else row[key] = branch;
    }
  }
  return rows;
}
const rows = new Map();
const ids = combos.map(({ id }) => {
  const data = JSON.stringify(timings(source(weapons.find(w => w.id === id))));
  if (!rows.has(data)) rows.set(data, 'track' + rows.size);
  return '  ' + id + ': ' + rows.get(data) + ',';
});
const ts = ['// Generated from the live motion curves. Run npm run generate:arsenal.',
  ...[...rows].map(([data, key]) => 'const ' + key + ' = ' + data + ' as const;'),
  'export const strikeClocks = {', ...ids, '} as const;', ''].join('\n');
const path = new URL('../../src/generated/strike-clocks.ts', import.meta.url);
if (process.argv.includes('--check')) assert.equal(readFileSync(path, 'utf8'), ts, 'Run npm run generate:arsenal');
else writeFileSync(path, ts);
