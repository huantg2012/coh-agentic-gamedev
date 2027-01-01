import { cell, type Field, type Pin } from './model';

/** Patrols start on the ground at the centre of a tile. Only starts
 * compete for a seat. Crossings and shared waypoints remain legal. */
export function patrolStartConflicts(f: Field, pins = f.pins) {
  const starts = new Map<number, string[]>();
  for (const p of pins) {
    if (p.kind !== 'patrol') continue;
    const tile = cell(f, p);
    const ids = starts.get(tile);
    if (ids) ids.push(p.id);
    else starts.set(tile, [p.id]);
  }
  const conflicts = new Set<string>();
  for (const [tile, ids] of starts) {
    if (ids.length < 2) continue;
    // Keep a historical formation only while each occupant still has
    // its own signed start here. A newcomer invalidates the whole stack.
    const signed = (id: string) =>
      f.record.patrols.some((p) => p.id === id && p.spawn.row * f.cols + p.spawn.col === tile);
    if (ids.every(signed)) continue;
    for (const id of ids) conflicts.add(id);
  }
  return conflicts;
}

/** Ordinary point selection cannot distinguish two coincident starts. */
export function conflictPicker(f: Field, conflicts: ReadonlySet<string>, move: (pin: Pin) => void) {
  const row = document.createElement('div');
  row.className = 'row';
  const list = document.createElement('select');
  list.id = 'overlapping-guards';
  list.setAttribute('aria-label', '选择起点重叠的守卫');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '在图上移开';
  const pins = f.pins.filter((p) => conflicts.has(p.id));
  for (const p of pins) {
    const group = f.record.patrols.find((q) => q.id === p.id)?.watch?.group;
    const label = group === undefined ? '手绘' : '第 ' + (group + 1) + ' 组';
    list.add(new Option(label + ' · ' + p.name + ' · ' + p.id + '（' + p.x + '，' + p.y + '）', p.id));
  }
  button.onclick = () => {
    const pin = pins.find((p) => p.id === list.value);
    if (pin) move(pin);
  };
  row.append(list, button);
  return row;
}
