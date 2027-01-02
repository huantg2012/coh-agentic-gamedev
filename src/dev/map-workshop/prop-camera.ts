import { Box3, Mesh, Raycaster, Vector3, MathUtils, type Object3D, type PerspectiveCamera } from 'three';
import type { PropKey } from '../showroom/rift-props';

// Aim at a placed assembly. Drop the probe if the shot would start inside
// a nearby bank, bridge or prop. Preserve the landmark's private transform.
export function propCamera(node: Mesh, key: PropKey, camera: PerspectiveCamera, layers: Object3D[]) {
  const box = new Box3().setFromObject(node);
  const target = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const width = Math.max(size.x, size.z);
  const yaw = new Vector3(0, 0, 1).transformDirection(node.matrixWorld);
  const angle = Math.atan2(yaw.x, yaw.z) + (key === 'outcrop' ? 0.42 : -0.52);
  const pitch = { looseCover: 0.47, outcrop: 0.39, cradle: 0.64, apron: 0.78 }[key];
  if (key === 'cradle') target.y += 5;
  if (key === 'apron') target.y += 10;
  const radius = key === 'apron' ? 38 : Math.max(width * 0.57, size.y * 0.81);
  const distance = radius / (Math.tan(MathUtils.degToRad(camera.fov * 0.5)) * Math.min(1, camera.aspect));
  const obstacles: Mesh[] = [];
  const own = key === 'apron' || key === 'cradle' ? node.parent : node;
  function collect(o: Object3D) {
    if (!o.visible || o === own) return;
    if (o instanceof Mesh && (o.receiveShadow || o.castShadow)) obstacles.push(o);
    for (const child of o.children) collect(child);
  }
  for (const layer of layers) {
    layer.updateWorldMatrix(true, true);
    collect(layer);
  }
  const ray = new Raycaster();
  const aim = new Vector3();
  const position = new Vector3();
  let best = Infinity;
  for (const [turn, up] of [
    [0, 0],
    [1.15, 0.12],
    [-1.15, 0.12],
    [2.43, 0.22],
    [-2.43, 0.25],
    [0.36, 0.46],
  ] as const) {
    const a = angle + turn;
    const eye = new Vector3(Math.sin(a), Math.tan(pitch + up), Math.cos(a)).setLength(distance).add(target);
    let cost = 0;
    for (const side of [0, -1, 1]) {
      aim.set(
        target.x + side * width * 0.27 * Math.cos(a),
        target.y,
        target.z - side * width * 0.27 * Math.sin(a),
      );
      ray.far = eye.distanceTo(aim) - width * 0.09;
      ray.set(eye, aim.sub(eye).normalize());
      if (ray.intersectObjects(obstacles, false).length) cost += side ? 1 : 4;
      if (cost >= best) break;
    }
    if (cost < best) {
      best = cost;
      position.copy(eye);
    }
    if (!cost) break;
  }
  return { target, position };
}
