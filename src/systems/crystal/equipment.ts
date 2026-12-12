import { apparition } from './reveal';
import { grain } from './patina';
import * as T from 'three';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { add, alloy, lit, flare } from './actors';
import { needle, randomStream } from './forest';

/** Separate rigid forearm and grip. The sleeve runs from the wrist towards
 * the elbow, never inheriting the tool's orientation. */
function sleeve(scene: T.Scene) {
  const arm = new T.Group();
  scene.add(arm);
  const iron = alloy(0x48505a),
    leather = alloy(0x463139, 0.08),
    brass = alloy(0xb87b43);
  const band = (a: number, b: number, y: number, h: number, mat: T.Material) =>
    add(arm, new T.CylinderGeometry(b, a, h, 14), mat, 0, y);
  band(0.136, 0.225, 0.7, 1.4, leather);
  band(0.162, 0.194, 0.3, 0.29, iron);
  for (const y of [0.165, 0.21, 0.39, 0.435]) band(0.195, 0.195, y, 0.023, y === 0.21 ? brass : leather);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    add(arm, new T.SphereGeometry(0.024, 7, 5), brass, 0.183 * Math.sin(a), 0.3, 0.183 * Math.cos(a));
  }
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3();
  return (grip: T.Group, x: number, y: number, z: number) => {
    arm.position.copy(grip.position);
    arm.quaternion.setFromUnitVectors(up, dir.set(x, y, z).sub(arm.position).normalize());
  };
}

function gauntlet(parent: T.Group) {
  const hide = alloy(0x49373a, 0.065),
    iron = alloy(0x54505a),
    trim = alloy(0x976947);
  const oval = new T.SphereGeometry(1, 14, 10);
  add(parent, oval, hide, 0, 0, 0.026, 0.173, 0.202, 0.155);
  for (let i = 0; i < 4; i++) {
    const y = 0.127 - 0.081 * i;
    add(parent, oval, hide, -0.054, y, -0.079, 0.159, 0.055, 0.093).rotation.z = -0.08;
    add(parent, oval, iron, -0.159, y, -0.053, 0.061, 0.05, 0.082);
    add(parent, oval, hide, -0.166, y, 0.013, 0.055, 0.044, 0.072);
  }
  add(parent, oval, hide, -0.084, 0.098, 0.097, 0.153, 0.071, 0.084).rotation.z = -0.55;
  add(parent, oval, trim, 0.049, -0.024, 0.164, 0.08, 0.096, 0.012);
  add(parent, oval, iron, 0.049, -0.024, 0.174, 0.069, 0.082, 0.013);
}

function carryingGlove(grip: T.Group) {
  const leather = alloy(0x503a3b, 0.08),
    pads = alloy(0x454551),
    thread = alloy(0xb08159);
  const oval = new T.SphereGeometry(1, 14, 10);
  add(grip, oval, leather, -0.02, 0.04, 0.047, 0.18, 0.114, 0.118);
  for (let i = 0; i < 4; i++) {
    const x = 0.119 - i * 0.078;
    const y = 0.094 - 0.01 * Math.abs(i - 1);
    add(grip, oval, leather, x, y, -0.014, 0.049, 0.071, 0.098).rotation.x = -0.2;
    add(grip, oval, pads, x, y + 0.048, 0.022, 0.037, 0.034, 0.062);
    add(grip, oval, leather, x, 0.011, -0.081, 0.046, 0.103, 0.057).rotation.x = 0.16;
    add(grip, oval, leather, x, -0.063, -0.025, 0.043, 0.045, 0.085);
  }
  add(grip, oval, leather, 0.064, -0.031, 0.088, 0.12, 0.066, 0.072).rotation.z = 0.35;
  add(grip, oval, leather, 0.137, -0.042, 0.041, 0.063, 0.06, 0.086).rotation.x = -0.36;
  add(grip, oval, thread, 0.113, -0.013, 0.118, 0.018, 0.02, 0.016);
}

function hangingLight(pivot: T.Group, tex: T.Texture) {
  const brass = alloy(0xb57d44, 0.57),
    iron = alloy(0x34323a),
    rim = alloy(0xd49a5a, 0.55);
  const bow = new T.CatmullRomCurve3(
    [
      [-0.205, -0.51],
      [-0.245, -0.3],
      [-0.216, -0.075],
      [-0.157, 0],
      [0.157, 0],
      [0.216, -0.075],
      [0.245, -0.3],
      [0.205, -0.51],
    ].map(([x, y]) => new T.Vector3(x, y, 0)),
  );
  add(pivot, new T.TubeGeometry(bow, 36, 0.019, 8), brass);
  add(pivot, new T.CylinderGeometry(0.039, 0.039, 0.35, 12), iron).rotation.z = Math.PI / 2;
  const cage = new T.Group();
  pivot.add(cage);
  cage.position.y = -0.51;
  const lathe = (profile: number[][], m: T.Material) =>
    add(
      cage,
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        24,
      ),
      m,
    );
  lathe(
    [
      [0.001, -0.418],
      [0.16, -0.418],
      [0.204, -0.378],
      [0.216, -0.344],
      [0.19, -0.302],
      [0.135, -0.288],
    ],
    brass,
  );
  lathe(
    [
      [0.154, -0.016],
      [0.232, 0.006],
      [0.232, 0.025],
      [0.137, 0.081],
      [0.115, 0.132],
      [0.056, 0.154],
      [0, 0.159],
    ],
    brass,
  );
  const glass = new T.ShaderMaterial({
    vertexShader: `varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      grain +
      `
      varying vec3 p;
      void main(){
        float soot=noise2(p.xy*28.+p.z*7.)*.17+noise2(p.xy*141.)*.11;
        float h=(p.y+.16)*5.7;
        float wick=1.-abs(h)*.77-p.x*p.x*14.-soot;
        vec3 col=mix(vec3(.21,.045,.005),vec3(2.7,.72,.056),smoothstep(.0,.48,wick));
        col+=vec3(2.,2.6,1.25)*smoothstep(.45,.88,wick);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  lathe(
    [
      [0.09, -0.32],
      [0.146, -0.28],
      [0.165, -0.21],
      [0.145, -0.049],
      [0.115, 0],
    ],
    glass,
  );
  for (const [y, r] of [
    [-0.393, 0.197],
    [-0.322, 0.207],
    [-0.292, 0.166],
    [-0.011, 0.183],
    [0.028, 0.228],
    [0.093, 0.132],
    [0.136, 0.116],
  ] as const)
    add(
      cage,
      new T.TorusGeometry(r, 0.012, 7, 24),
      y === 0.028 || y === -0.322 ? rim : iron,
      0,
      y,
    ).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    add(
      cage,
      new T.CylinderGeometry(0.011, 0.015, 0.33, 7),
      iron,
      0.184 * Math.sin(a),
      -0.154,
      0.184 * Math.cos(a),
    );
    add(
      cage,
      new T.BoxGeometry(0.026, 0.032, 0.018),
      iron,
      0.128 * Math.sin(a),
      0.078,
      0.128 * Math.cos(a),
    ).rotation.y = a;
  }
  for (const sign of [-1, 1]) {
    add(cage, new T.CylinderGeometry(0.043, 0.043, 0.079, 12), rim, sign * 0.213).rotation.z = Math.PI / 2;
    add(cage, new T.SphereGeometry(0.03, 9, 6), iron, sign * 0.254);
  }
  flare(cage, tex, 0xff9e35, 1.14, -0.16, 0.205).material.opacity = 0.63;
  const lamp = new T.PointLight(0xffa353, 0.66, 1.62);
  lamp.position.set(0.06, -0.098, 0.235);
  cage.add(lamp);
  return { cage, lamp };
}

// Animation coordinates use 120 / 60 / 220 as reference lengths. The actual
// durations and the point of contact always come from the current combat pose.
// t, grasp xyz, azimuth, elevation, wrist twist, elbow xy, off-hand retreat
const stroke = [
  [0, 1.02, -0.89, -1.68, -0.36, 0.95, 0.14, 1.52, -1.39, 0],
  [53, 0.67, -0.59, -1.57, -0.65, 1.01, 0.24, 1.11, -1.17, 0.38],
  [98, 0.024, -0.35, -1.49, -1.15, 0.52, 0.29, 0.72, -1.03, 1],
  [120, -0.035, -0.31, -1.66, -1.23, 0.33, 0.29, 0.35, -1.12, 1],
  [150, 0.405, -0.49, -2.13, 0.006, 0.34, 0.11, 1.48, -1.08, 0.82],
  [180, 1.02, -0.63, -1.94, 1.06, 0.11, -0.15, 1.42, -1.15, 0.64],
  [218, 1.21, -0.79, -1.64, 1.25, -0.078, -0.26, 1.66, -1.23, 0.49],
  [275, 1.15, -0.97, -1.54, 0.69, 0.13, -0.17, 1.64, -1.36, 0.32],
  [358, 1.002, -0.862, -1.69, -0.39, 0.99, 0.15, 1.47, -1.35, 0.035],
  [400, 1.02, -0.89, -1.68, -0.36, 0.95, 0.14, 1.52, -1.39, 0],
] as const;

// Cubic Hermite interpolation accounts for the irregular spacing of the keys.
function sample(t: number, out: Float64Array) {
  let i = 0;
  while (i < stroke.length - 2 && t > stroke[i + 1]![0]) i++;
  const a = stroke[i]!,
    b = stroke[i + 1]!,
    prev = stroke[i - 1],
    next = stroke[i + 2];
  const dt = b[0] - a[0],
    u = (t - a[0]) / dt;
  for (let j = 1; j < a.length; j++) {
    const v0 = prev ? (b[j]! - prev[j]!) / (b[0] - prev[0]) : 0;
    const v1 = next ? (next[j]! - a[j]!) / (next[0] - a[0]) : 0;
    out[j] = T.MathUtils.lerp(a[j]!, b[j]!, u * u * (3 - 2 * u)) + dt * u * (1 - u) * ((1 - u) * v0 - u * v1);
  }
}

function strokeTime(p: RiftPresentationView['player']['attack'], t: number) {
  if (p.phase === 'idle') return 0;
  const { windupMs: w, activeMs: a, recoveryMs: r } = p;

  if (t < w) return (120 * t) / w;
  if (t < w + a) return 120 + (60 * (t - w)) / a;
  return 180 + 220 * Math.min(1, (t - w - a) / r);
}

/** Independent near pass so the hand cannot cut through the cliff at contact. */
export class Hands {
  readonly scene = new T.Scene();
  readonly eye = new T.PerspectiveCamera(66, 1.5, 0.035, 8);
  private left = new T.Group();
  private right = new T.Group();
  private bar = new T.Group();
  private resumeAt = 0;
  private delay = 0;
  private readonly pose = new Float64Array(10);
  private readonly handle = new T.Group();
  private readonly light;
  private readonly leftArm = sleeve(this.scene);
  private readonly rightArm = sleeve(this.scene);
  constructor(tex: T.Texture) {
    this.scene.add(this.left, this.right, new T.HemisphereLight(0xd0eaff, 0x605079, 1.15));
    const fill = new T.DirectionalLight(0x8ddfff, 2.1);
    fill.position.set(-1, 3, -1);
    this.scene.add(fill);
    const brass = alloy(0xab7445, 0.68),
      dark = alloy(0x282739),
      steel = alloy(0x8397a5, 0.64);
    this.handle.name = 'lantern';
    this.bar.name = 'bar';
    this.left.name = 'left';
    this.right.name = 'right';
    carryingGlove(this.left);
    this.handle.scale.setScalar(0.91);
    this.scene.add(this.handle);
    this.light = hangingLight(this.handle, tex);
    gauntlet(this.right);
    this.right.add(this.bar);
    const path = new T.CatmullRomCurve3(
      [
        [-0.08, -0.51, 0],
        [-0.08, 0, 0],
        [-0.08, 1.23, 0],
        [-0.123, 1.36, 0],
        [-0.25, 1.4, 0],
        [-0.35, 1.34, 0],
        [-0.42, 1.24, 0],
      ].map((v) => new T.Vector3(...v)),
    );
    add(this.bar, new T.TubeGeometry(path, 54, 0.054, 8), alloy(0xa43b22, 0.46));
    for (const off of [-1, 1])
      add(this.bar, new T.BoxGeometry(0.08, 0.19, 0.04), steel, -0.45, 1.19, off * 0.026).rotation.z = -0.56;
    for (let i = 0; i < 7; i++) {
      const h = 0.73 + 0.041 * i;
      add(
        this.bar,
        new T.CylinderGeometry(0.055, 0.055, 0.024, 9),
        i % 2 ? dark : brass,
        -0.08,
        h,
      ).rotation.z = 0.08;
    }
    for (let i = 0; i < 16; i++)
      add(
        this.bar,
        new T.CylinderGeometry(0.069, 0.071, 0.035, 9),
        i % 5 ? dark : brass,
        -0.08,
        -0.18 + i * 0.036,
      );
    for (const h of [0.55, 0.59, 1.17])
      add(this.bar, new T.CylinderGeometry(0.056, 0.056, 0.021, 8), steel, -0.08, h);
  }
  update(frame: RiftPresentationView, step: number, walk: number) {
    const t = frame.elapsedMs * 0.001;
    const pose = this.pose;
    const p = frame.player.attack;
    // Pin the bar to the actual contact, including when a long tick passed
    // across it. Pay that time back gradually during the follow-through.
    if (p.phase === 'idle' || p.phase === 'windup') this.delay = 0;
    if (p.contactRemainingMs > 0 && p.contactElapsedMs !== undefined) {
      this.resumeAt = p.elapsedMs + p.contactRemainingMs;
      this.delay = this.resumeAt - p.contactElapsedMs;
    }
    const end = p.windupMs + p.activeMs + p.recoveryMs;
    const elapsed =
      this.delay > 0
        ? Math.max(p.elapsedMs, this.resumeAt) -
          this.delay * (1 - T.MathUtils.smoothstep(p.elapsedMs, this.resumeAt, end))
        : p.elapsedMs;
    sample(strokeTime(p, elapsed), pose);
    const sway = Math.sin(step) * walk * 0.042;
    const lift = Math.cos(step * 2) * walk * 0.025 + Math.sin(t * 1.6) * 0.009;
    const retreat = pose[9]!;
    this.left.position.set(
      -0.79 + sway - 0.29 * retreat,
      -0.182 + lift - 0.16 * retreat,
      -1.97 + 0.06 * retreat,
    );
    this.left.rotation.set(0, -0.55, 0, 'YXZ');
    this.leftArm(this.left, -1.82, -0.73, -0.83);
    this.handle.position.copy(this.left.position);
    this.handle.rotation.set(
      0.055 * walk * Math.cos(step - 0.7),
      -0.55,
      0.098 * walk * Math.sin(step - 1.3) + 0.015 * Math.sin(t * 1.6) - 0.13 * retreat,
      'YXZ',
    );
    this.light.cage.rotation.x = 0.072 * walk * Math.cos(step - 1.3) + 0.058 * retreat;
    this.light.lamp.intensity = 0.68 + 0.041 * Math.sin(7 * t) + 0.026 * Math.sin(17 * t);
    this.bar.visible = !!frame.player.weaponDefinitionId;
    this.right.position.set(pose[1]! + sway, pose[2]! + lift - (this.bar.visible ? 0 : 0.12), pose[3]!);
    this.right.rotation.set(pose[5]! - Math.PI / 2, -pose[4]!, 0, 'YXZ');
    this.right.rotateY(pose[6]! + sway);
    this.rightArm(this.right, pose[7]!, pose[8]!, -1.22);
  }
}

export function landmarks(scene: T.Scene, initial: RiftPresentationView, texture: T.Texture) {
  const brass = alloy(0xbd8146, 0.62),
    shell = alloy(0x524535),
    black = alloy(0x363c31);
  const ember = lit(0xffd783),
    ivory = lit(0xd4fff5),
    seam = lit(0x68ffe8);
  const shard = needle(),
    stone = new T.DodecahedronGeometry(1);
  // Pinched amber seed with the same longitudinal grain as a remnant. The
  // brightest core stays exposed when viewed from the reverse approach.
  const sap = new T.ShaderMaterial({
    uniforms: { heat: { value: 0 } },
    vertexShader: `varying vec3 local;
      void main(){
        local=position;
        vec3 p=local;
        float twist=p.y*2.8;
        float rind=.8+.19*sin(twist)+.13*sin(atan(p.x,p.z)*5.+twist);
        p.xz*=rind;
        p.x+=.22*sin(2.8*p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:
      grain +
      `
      varying vec3 local;
      uniform float heat;
      void main(){
        vec2 v=local.xy+local.z*vec2(.63,.11);
        float seam=noise2(vec2(13.*v.x+2.*sin(v.y*5.),1.4*v.y+heat));
        float flake=noise2(v*19.);
        float ember=smoothstep(.14,.92,seam+.23*flake-.08*abs(v.y));
        vec3 c=mix(vec3(.17,.03,.002),vec3(2.25,.96,.17),ember);
        c+=vec3(.37,.085,.009)*flake;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const seed = new T.IcosahedronGeometry(1, 3);
  const piles = initial.piles.map((p) => {
    const root = new T.Group(),
      lid = new T.Group();
    root.position.set(p.position.x, 0, p.position.y);
    root.name = p.id;
    scene.add(root);
    root.add(lid);
    const rand = randomStream(p.position.x * 997 + p.position.y);
    for (let j = 0; j < 14; j++) {
      const a = j * 2.4;
      const r = rand() * 9;
      const piece = add(
        root,
        stone,
        j % 4 ? shell : brass,
        Math.cos(a) * r,
        1,
        Math.sin(a) * r,
        4,
        2 + rand() * 2,
        3,
      );
      piece.rotation.y = a;
      piece.castShadow = true;
    }
    for (let j = 0; j < 9; j++) {
      const a = j * 0.698 + 0.21 * rand();
      const blade = add(
        lid,
        shard,
        j % 3 ? black : brass,
        4 * Math.sin(a),
        2,
        4 * Math.cos(a),
        1.1 + rand() * 1.1,
        6 + rand() * 11,
        0.8 + rand() * 1.2,
      );
      const lean = rand() * 0.51 - 0.29;
      blade.rotation.set(lean * Math.cos(a), 0, -lean * Math.sin(a));
      blade.castShadow = true;
    }
    const core = add(lid, seed, sap, 0, 12, 0, 3.3, 6, 3.3);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        r = 1.9 + rand() * 1.2;
      const splinter = add(
        lid,
        shard,
        j % 3 ? shell : ember,
        r * Math.sin(a),
        6,
        r * Math.cos(a),
        0.24,
        7 + rand() * 7,
        0.32,
      );
      splinter.rotation.z = (rand() - 0.5) * 0.44;
    }
    const halo = flare(lid, texture, 0xff972b, 34, 15);
    return { reveal: apparition(root, true), lid, core, halo };
  });
  const exit = new T.Group();
  exit.position.set(initial.exit.position.x, 0, initial.exit.position.y);
  exit.name = 'exit';
  scene.add(exit);
  const rand = randomStream(32250);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      r = 8 + rand() * 14;
    const blade = add(
      exit,
      shard,
      i % 5 ? brass : seam,
      Math.sin(a) * r,
      0,
      Math.cos(a) * r,
      2,
      rand() * 21 + 3,
      1.5,
    );
    blade.rotation.set(Math.cos(a) * 0.63, a, 0.16);
  }
  for (let i = 0; i < 8; i++) {
    const points = Array.from(
      { length: 15 },
      (_, j) =>
        new T.Vector3(
          Math.sin(j * 0.78 + i) * j * (14 - j) * 0.21,
          j * 5,
          Math.cos(j * 0.78 + i) * j * (14 - j) * 0.21,
        ),
    );
    add(
      exit,
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 42, i % 2 ? 0.33 : 0.71, 5),
      i % 2 ? ivory : seam,
    );
  }
  add(exit, shard, ivory, 0, 0, 0, 3, 82, 3);
  flare(exit, texture, 0x4bffe2, 93, 25);
  const beacon = new T.PointLight(0x58ffd8, 850, 83, 1.45);
  exit.add(beacon);
  const revealExit = apparition(exit, true);
  const drops: { root: T.Group; reveal: ReturnType<typeof apparition> }[] = [];
  return (frame: RiftPresentationView, time: number, visibility: RiftDevRuntimeContext['visibilityAt']) => {
    sap.uniforms.heat!.value = time * 0.27;
    piles.forEach(({ reveal, lid, core, halo }, i) => {
      const p = frame.piles[i]!;
      reveal(p.visibility, time);
      lid.visible = !p.collected;
      lid.rotation.y = p.progress * 2;
      core.position.y = 13 + Math.sin(time * 1.8 + i) + p.progress * 5;
      halo.scale.setScalar(32 + 5 * Math.sin(time * 2.3 + i));
    });
    beacon.intensity = 850 * revealExit(visibility(frame.exit.position), time);
    exit.rotation.y = time * 0.32;
    drops.forEach((o, i) => {
      if (i >= frame.groundItems.length) o.reveal(0, time);
    });
    frame.groundItems.forEach((item, i) => {
      let drop = drops[i];
      if (!drop) {
        const root = new T.Group();
        root.name = 'ground-item';
        scene.add(root);
        add(root, stone, brass, 0, 2, 0, 3, 2, 3);
        add(root, shard, ember, 0, 3, 0, 1, 6, 1);
        flare(root, texture, 0xffc051, 18, 6);
        drop = { root, reveal: apparition(root, true) };
        drops.push(drop);
      }
      drop.root.position.set(item.position.x, 0, item.position.y);
      drop.reveal(item.visibility, time);
    });
  };
}
