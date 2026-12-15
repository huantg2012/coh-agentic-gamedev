import { glowTexture } from '@/systems/crystal/actors';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Foundry, group, box, pipe, drum, weld, seed, v } from '@/systems/haven/forge';
import { fibreYaw } from '@/systems/crystal/inlay';
import { canopyReflection } from '@/systems/crystal/hand-lamp';
import type { Exhibit } from './catalog';

export function diorama(entries: Exhibit[], canvas: HTMLCanvasElement) {
  const scene = new T.Scene(),
    f = new Foundry();
  const camera = new T.PerspectiveCamera(36, 1.5, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 1.25;
  controls.maxDistance = 5.1;
  controls.minPolarAngle = 1.05;
  controls.maxPolarAngle = 1.82;
  controls.minAzimuthAngle = -0.79;
  controls.maxAzimuthAngle = 0.79;
  const item = (id: string) => {
    const e = entries.find((e) => e.id === id);
    if (!e) throw new Error('缺少陈列室模型 ' + id);
    return e;
  };
  const keeper = item('keeper'),
    bearer = item('Bearer'),
    station = item('station');
  const lantern = item('keeper-lantern').roots[0]!;
  const wick = keeper.roots[0]?.getObjectByName('Wick');
  if (wick) wick.visible = false;
  const person = group(scene, 0, 0, 0, -0.43);
  person.add(...keeper.roots);
  // The tank and the embedded shoulder crystals sit on the loaded side.
  const creature = group(scene, 0, 0, 0, -0.43);
  creature.add(...bearer.roots);
  const canopy = canopyReflection();
  creature.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const material = node.material;
    if (material instanceof T.MeshStandardMaterial && material.name === 'BearerInlay') {
      material.envMap = canopy;
      material.envMapIntensity = 0.65;
    }
  });
  bearer.tick?.(0.1, 0);
  const bounds = new T.Box3().setFromObject(creature);
  const scale = 2.14 / (bounds.max.y - bounds.min.y);
  creature.scale.setScalar(scale);
  creature.position.y = -bounds.min.y * scale;
  const machinery = group(scene),
    flora = group(scene);
  function prop(id: string, x: number, z: number, angle: number, size = 1) {
    const model = item('station/' + id).roots[0]!;
    model.position.set(x, 0, z);
    model.rotation.y = angle;
    model.scale.setScalar(size);
    machinery.add(model);
    return model;
  }
  const core = prop('core', -1.92, -2.98, 0.47, 0.67);
  core.traverse((o) => {
    if (o instanceof T.Sprite) o.material.opacity = 0.35;
    if (o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial) o.material.color.set(0xc8541c);
  });
  prop('purifier', 2.37, -2.32, -0.45, .86);
  prop('storage', 1.88, -.84, -.36, .77);
  prop('offering', -3.25, -1.68, .65, .94);
  const random = seed(403);
  const deck = group(machinery);
  for (let x = -8; x <= 8; x++)
    for (let z = -7; z <= 4; z++) {
      box(deck, random() < 0.84 ? f.iron : f.black, x * 0.62, -0.075, z * 0.83, 0.614, 0.15, 0.824, 0.012);
      if (x % 3 === 0)
        for (const j of [-1, 1])
          drum(deck, f.bronze, x * 0.62 + 0.244 * j, 0.002, z * 0.83 + 0.35, 0.021, 0.012);
    }
  weld(deck);
  const gantry = group(machinery);
  for (const sign of [-1, 1]) {
    const x = sign * 3.35;
    for (let n = 0; n < 5; n++) {
      const y = 0.32 + n * 0.39;
      pipe(
        gantry,
        n % 2 ? f.iron : f.bronze,
        0.075,
        [
          [x, -0.1, -0.25 - n * 0.21],
          [x, y, -0.25 - n * 0.21],
          [x * 0.92, y + 0.33, -1.2 - n * 0.21],
          [x * 0.83, y + 0.34, -4.5],
        ],
        26,
      );
    }
    for (let i = 0; i < 4; i++) {
      const px = sign * (1.56 + 0.35 * i);
      box(gantry, f.iron, px, 2, -5.3, 0.145, 6, 0.18);
      pipe(
        gantry,
        f.black,
        0.019,
        [
          [px, 4, -1],
          [px * 0.6, 2.76 + 0.2 * i, -2.7],
          [0, 2.96 + 0.25 * i, -3.6],
          [-px, 4, -4],
        ],
        24,
      );
    }
    box(gantry, f.black, sign * 1.35, 1.8, -4.6, 0.24, 5, 0.24);
  }
  for (let i = -4; i <= 4; i++) {
    box(gantry, f.iron, 0.31 * i, 1.3, -5.5, 0.044, 5, 0.07);
  }
  for (let i = 0; i < 7; i++) box(gantry, f.black, 0, 0.38 * i, -5.48, 4, 0.037, 0.088);
  weld(gantry);
  // Work at the same geometry scale as the grove's world-space terrain shader.
  const ground = new T.PlaneGeometry(640, 640, 100, 100).rotateX(-Math.PI / 2);
  const pos = ground.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const edge = T.MathUtils.smoothstep(Math.abs(x), 15, 85);
    pos.setY(i, edge * (5 + 3 * Math.cos(x * 0.11 + z * 0.09) + random() * 3));
  }
  ground.computeVertexNormals();
  const earth = new T.Mesh(ground, (item('forest/bed').roots[0] as T.Mesh).material);
  earth.scale.setScalar(0.02);
  earth.receiveShadow = true;
  flora.add(earth);
  // Soft contact beneath the boots and claws keeps the silhouette anchored on a bright floor.
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.8, 0.98),
    new T.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x050812,
      opacity: 0.91,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.006, 0.02);
  scene.add(contact);
  const quartz = item('forest/quartz').roots[0] as T.InstancedMesh;
  const thorns = new T.InstancedMesh(quartz.geometry, quartz.material, 2100);
  const matrix = new T.Object3D(),
    tint = new T.Color();
  thorns.count = 0;
  function thorn(x: number, z: number, y: number, h: number, w: number, bend: number, color: number) {
    matrix.position.set(x, y, z);
    matrix.rotation.set(0.08 * random(), fibreYaw + (random() - 0.5) * 0.4, -0.19 - Math.abs(bend), 'YXZ');
    matrix.scale.set(w, h, w * 0.88);
    matrix.updateMatrix();
    thorns.setMatrixAt(thorns.count, matrix.matrix);
    thorns.setColorAt(thorns.count++, tint.set(color));
  }
  for (let i = 0; i < 84; i++) {
    const far = i > 12;
    const x = (i % 2 ? 1 : -1) * (far ? 1.32 + random() * 4 : 1.25 + random() * 1.32);
    const z = far ? -1.7 - random() * 4 : -0.14 - random() * 1.31;
    const h = far ? 0.64 + random() * 4.1 : 0.37 + random() * 0.95;
    for (let j = 0; j < 6; j++) {
      const s = j ? h * (0.18 + 0.65 * random()) : h;
      thorn(
        x + random() * 0.21,
        z,
        -0.08,
        s,
        s * 0.068,
        (random() - 0.5) * 0.69 - Math.sign(x) * 0.08,
        [0x5b5667, 0x735447, 0x434961, 0x303440][j % 4]!,
      );
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = (random() - 0.5) * 6;
    if (Math.abs(x) < 0.68) continue;
    const z = random() * 4.5 - 3.5;
    thorn(
      x,
      z,
      0.015,
      0.09 + 0.27 * random(),
      0.004 + 0.014 * random(),
      random() * 1.72 - 0.86,
      i % 7 ? 0x615461 : 0xc5663c,
    );
  }
  flora.add(thorns);
  const sky = new T.Color(),
    fog = new T.FogExp2(0x508987, 0.115);
  scene.background = sky;
  scene.fog = fog;
  const sun = new T.DirectionalLight(0xffd2a5, 3.3);
  sun.position.set(-3.2, 4.5, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, bottom: -3, top: 3, near: 0.2, far: 14 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.003;
  const rim = new T.DirectionalLight(0x82e9ff, 4.4);
  rim.position.set(2, 2, -3);
  const ambient = new T.HemisphereLight(0xb1f4ff, 0x795963, 0.9);
  scene.add(sun, rim, ambient);
  const face = new T.PointLight(0xffdbac, 2.65, 3.35, 1.7);
  scene.add(face);
  const lamp = new T.PointLight(0xffa040, 1.35, 2.45, 1.6);
  scene.add(lamp);
  const fire = new T.PointLight(0xff7725, 5.2, 3.6, 1.7);
  fire.position.set(-1.78, 1.6, -1.1);
  machinery.add(fire);
  const back = new T.PointLight(0x64efeb, 8.4, 4.7);
  back.position.set(0.31, 2.15, -2.52);
  scene.add(back);
  const upperGlow = f.glow(scene, 0.56, 2.15, -4.2, 6.7, 0x90faff, 1.22);
  const lowerGlow = f.glow(scene, -0.19, 1.22, -3.68, 4.3, 0x7ed4c9, 0.49);
  const particles = new T.BufferGeometry(),
    dust = new Float32Array(340 * 3);
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = random() * 8 - 4;
    dust[i + 1] = random() * 4 - 0.5;
    dust[i + 2] = random() * 5 - 3.95;
  }
  particles.setAttribute('position', new T.BufferAttribute(dust, 3));
  const motes = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xffdfa8,
      size: 0.016,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(motes);
  function reset() {
    // Rotate around the forward-leaning chest, keeping the projecting mask
    // close to the pivot. Keep the viewing angle and orbit speed unchanged.
    if (person.visible) controls.target.set(0, 0.94, 0);
    else controls.target.set(0, 1.048, 0.32);
    camera.position.set(0.025, 1.25, person.visible ? 3.38 : 3.96);
    controls.update();
  }
  function shot(monster: boolean) {
    person.visible = machinery.visible = !monster;
    creature.visible = flora.visible = monster;
    face.color.set(monster ? 0xf4ccaf : 0xffddb6);
    if (monster) face.position.set(0.45, 1.89, 1.24);
    else face.position.set(-0.59, 1.83, 0.98);
    face.intensity = monster ? 4 : 2.8;
    sun.color.set(monster ? 0xffad87 : 0xffd2a5);
    // Reserve the mint accent for the living crystal. Keep the haze and the reflected light separate.
    sky.set(monster ? 0x415367 : 0x60999b);
    fog.color.set(monster ? 0x48566c : 0x508987);
    ambient.color.set(monster ? 0xc9d2e1 : 0xb1f4ff);
    rim.color.set(monster ? 0xa6bbeb : 0x82e9ff);
    back.color.set(monster ? 0xff8c54 : 0x64efeb);
    upperGlow.material.color.set(monster ? 0xffad68 : 0x90faff);
    lowerGlow.material.color.set(monster ? 0xed6637 : 0x7ed4c9);
    upperGlow.material.opacity = monster ? 0.54 : 1.22;
    lowerGlow.material.opacity = monster ? 0.21 : 0.49;
    rim.intensity = monster ? 4.3 : 4.4;
    reset();
  }
  function update(t: number, dt: number) {
    controls.update();
    if (machinery.visible) station.tick?.(t, dt);
    if (person.visible) {
      keeper.tick?.(t, dt);
      if (wick) wick.getWorldPosition(lamp.position);
      else lamp.position.copy(lantern.localToWorld(v(0, -0.21, 0.035)));
      lamp.intensity = 1.38 + 0.1 * Math.sin(t * 7);
    } else {
      bearer.tick?.(t, dt);
      lamp.position.set(-0.6, 1.6, -0.27);
      lamp.intensity = 1.3;
    }
    motes.rotation.y = t * 0.036;
    motes.position.y = 0.15 * Math.sin(t * 0.6);
  }
  return { scene, camera, shot, update, reset };
}
