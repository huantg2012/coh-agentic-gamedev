import * as T from 'three';
import type { Exhibit } from './catalog';
import type { Studio } from './studio';

// The same mesh metadata identifies assemblies in the static and skinned exports.
const regions: [string, string, RegExp, number][] = [
  ['all', '整机', /.*/, 0.37],
  ['body', '头与躯干', /^(Head|Waist|Pelvis|Shoulder\.[LR])$/, 0.46],
  ['left-arm', '机体左臂', /^(Shoulder|Arm|Fore)\.L$/, 0.94],
  ['right-arm', '机体右臂', /^(Shoulder|Arm|Fore)\.R$/, -0.94],
  ['left-leg', '机体左腿', /^(Hip|Thigh|Shin|Ankle|Foot)\.L$/, 1.04],
  ['right-leg', '机体右腿', /^(Hip|Thigh|Shin|Ankle|Foot)\.R$/, -1.04],
];

export function inspectRobot(
  entry: Exhibit,
  studio: Studio,
  menu: HTMLSelectElement,
  bare: HTMLButtonElement,
  params: URLSearchParams,
  focusJoints: (entry: Exhibit, names: Set<string>) => void,
) {
  const groups: T.Object3D[] = [];
  for (const root of entry.roots) {
    root.traverse((o) => {
      if (typeof o.userData.pivot === 'string' && o.userData.layer) groups.push(o);
    });
  }
  if (!groups.length) return;
  const choices = regions.filter(([, , match]) => groups.some((g) => match.test(g.userData.pivot)));
  const clad = (obj: T.Object3D) => ['follower', 'fixed', 'finish'].includes(obj.userData.layer);
  menu.replaceChildren(...choices.map(([id, label]) => new Option(label, id)));
  menu.hidden = choices.length < 2;
  menu.value = choices.find(([id]) => id === params.get('part'))?.[0] ?? 'all';
  bare.hidden = !groups.some(clad);
  let stripped = !bare.hidden && params.get('bare') === '1';

  function update(reframe: boolean) {
    const [part, , belongs, yaw] = choices[menu.selectedIndex]!;
    // Fit the fully dressed part on entry so restoring its armor cannot crop the silhouette.
    if (reframe) {
      for (const group of groups) group.visible = belongs.test(group.userData.pivot);
      studio.select({ ...entry, yaw, tick: undefined });
    }
    const selected = new Set<string>();
    for (const group of groups) {
      const pivot = group.userData.pivot;
      group.visible = belongs.test(pivot) && (!stripped || !clad(group));
      if (group.visible) selected.add(T.PropertyBinding.sanitizeNodeName(pivot));
    }
    bare.textContent = stripped ? '显示外甲' : '隐藏外甲';
    bare.setAttribute('aria-pressed', String(stripped));
    focusJoints(entry, selected);
    const url = new URL(location.href);
    if (part === 'all') url.searchParams.delete('part');
    else url.searchParams.set('part', part);
    if (stripped) url.searchParams.set('bare', '1');
    else url.searchParams.delete('bare');
    history.replaceState(null, '', url);
  }
  menu.onchange = () => update(true);
  bare.onclick = () => {
    stripped = !stripped;
    update(false);
  };
  update(menu.value !== 'all');
}
