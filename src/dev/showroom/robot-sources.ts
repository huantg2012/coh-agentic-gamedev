import * as T from 'three';
import type { Exhibit } from './catalog';
import type { Studio } from './studio';
import { structureGrades, type Grade, type StructureList } from './robot-workflow';

const colors: Record<Grade, string> = {
  D: '#54d7a0', G: '#69baff', M: '#ffa850', P: '#bc95ff', U: '#cbd0d6', X: '#ff6571',
};
type Item = StructureList['items'][number];

// Change only the inspection view. Keep the original materials for white-model and light checks.
export function sourceView(entry: Exhibit, studio: Studio, items: Item[], controls: HTMLElement,
  mode: HTMLSelectElement, locate: (id: string) => void) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const meshes = new Map<T.Mesh, { item: Item; original: T.Mesh['material'] }>();
  const markers = new Map<T.Object3D, HTMLButtonElement>();
  const canvas = studio.renderer.domElement;
  for (const root of entry.roots) root.traverse((node) => {
    const item = byId.get(node.userData.featureId);
    if (!item?.grade) return;
    if (item.grade === 'U' || item.grade === 'X') {
      const pin = document.createElement('button');
      pin.className = 'source-pin';
      pin.hidden = true;
      pin.textContent = item.grade + ' · ' + item.id;
      pin.style.color = colors[item.grade];
      pin.onclick = () => locate(item.id);
      canvas.parentElement!.append(pin);
      markers.set(node, pin);
    } else {
      // GLTFLoader wraps multi-primitive nodes in a group.
      for (const mesh of node instanceof T.Mesh ? [node] : node.children) {
        if (mesh instanceof T.Mesh && (mesh === node || !mesh.userData.featureId))
          meshes.set(mesh, { item, original: mesh.material });
      }
    }
  });
  const materials = new Map<Grade, T.MeshBasicMaterial>();
  const toggle = document.createElement('button');
  toggle.textContent = '结构来源';
  toggle.title = '按来源着色。点选模型或空间标记查看依据';
  const filters = document.createElement('span');
  filters.id = 'grade-filters';
  controls.replaceChildren(toggle, filters);
  controls.hidden = !meshes.size && !markers.size;
  const hidden = new Set<Grade>();
  const isolate = document.createElement('button');
  isolate.textContent = '全部显示';
  const buttons = new Map<Grade, HTMLButtonElement>();
  let active = false;
  for (const grade of Object.keys(structureGrades) as Grade[]) {
    if (!items.some((i) => i.grade === grade)) continue;
    const material = new T.MeshBasicMaterial({ color: colors[grade], side: T.DoubleSide, toneMapped: false });
    materials.set(grade, material);
    const b = document.createElement('button');
    b.textContent = grade + ' ' + structureGrades[grade];
    b.style.color = colors[grade];
    b.title = '单击显示或隐藏，按住 Shift 单击仅显示此类';
    b.onclick = (event) => {
      if (event.shiftKey) {
        hidden.clear();
        for (const key of materials.keys()) if (grade !== key) hidden.add(key);
      } else if (!hidden.delete(grade)) hidden.add(grade);
      update();
    };
    buttons.set(grade, b);
    filters.append(b);
  }
  isolate.onclick = () => { hidden.clear(); update(); };
  filters.append(isolate, 'Shift + 单击仅显示一类 · 点选模型查看依据');
  function update() {
    filters.hidden = !active;
    toggle.setAttribute('aria-pressed', String(active));
    for (const [grade, mat] of materials) {
      mat.visible = !hidden.has(grade);
      buttons.get(grade)!.setAttribute('aria-pressed', String(mat.visible));
    }
    for (const [mesh, { item, original }] of meshes)
      mesh.material = active ? materials.get(item.grade!)! : original;
    for (const pin of markers.values()) pin.hidden = true;
  }
  function reset() {
    active = false;
    update();
  }
  toggle.onclick = () => {
    active = !active;
    mode.value = studio.mode = active ? '光照' : '白模';
    update();
  };
  mode.addEventListener('change', reset);
  const start = new T.Vector2();
  const ray = new T.Raycaster();
  const down = (e: PointerEvent) => start.set(e.clientX, e.clientY);
  const pick = (e: MouseEvent) => {
    if (!active || Math.hypot(start.x - e.clientX, start.y - e.clientY) > 4) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2 * (e.clientX - box.left) / box.width - 1,
      1 - 2 * (e.clientY - box.top) / box.height), studio.camera);
    const visible: T.Mesh[] = [];
    for (const root of entry.roots) root.traverseVisible((mesh) => {
      if (mesh instanceof T.Mesh && meshes.has(mesh) && mesh.material.visible) visible.push(mesh);
    });
    const hit = ray.intersectObjects(visible, false)[0];
    if (hit) locate(meshes.get(hit.object as T.Mesh)!.item.id);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('click', pick);
  update();
  const point = new T.Vector3();
  return {
    reset,
    draw() {
      if (!active) return;
      for (const [node, pin] of markers) {
        node.getWorldPosition(point).project(studio.camera);
        pin.hidden = hidden.has(byId.get(node.userData.featureId)!.grade!) || Math.abs(point.z) > 1;
        pin.style.left = (point.x + 1) * 50 + '%';
        pin.style.top = (1 - point.y) * 50 + '%';
      }
    },
    dispose() {
      reset();
      mode.removeEventListener('change', reset);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('click', pick);
      for (const mat of materials.values()) mat.dispose();
      for (const pin of markers.values()) pin.remove();
      controls.replaceChildren();
      controls.hidden = true;
    },
  };
}
