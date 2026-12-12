import { apparition } from './reveal';
import { grain } from './patina';
import * as T from 'three';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { add, alloy, lit, flare } from './actors';
import { needle, randomStream } from './forest';

function gauntlet(parent: T.Group) {
  const hide = alloy(0x362c37, 0.06),
    brass = alloy(0xab7544),
    iron = alloy(0x404858);
  const oval = new T.SphereGeometry(1, 12, 9);
  add(parent, oval, hide, 0, -0.33, 0.48, 0.22, 0.27, 0.61).rotation.x = 0.61;
  for (let i = 0; i < 4; i++)
    add(
      parent,
      new T.CylinderGeometry(0.22, 0.23, 0.078, 10),
      i === 1 ? brass : iron,
      0,
      -0.16 - i * 0.065,
      0.165 + i * 0.067,
    ).rotation.x = -0.81;
  add(parent, oval, hide, 0, 0, 0, 0.19, 0.22, 0.17);
  for (let i = 0; i < 4; i++) {
    add(parent, oval, hide, -0.084, 0.136 - 0.076 * i, -0.08, 0.164, 0.055, 0.095).rotation.z = -0.12;
    add(parent, oval, iron, -0.163, 0.136 - 0.076 * i, -0.066, 0.082, 0.053, 0.09);
  }
  add(parent, oval, hide, -0.044, 0.12, 0.103, 0.19, 0.083, 0.097).rotation.z = -0.59;
}

/** Independent near pass so the hand cannot cut through the cliff at contact. */
export class Hands {
  readonly scene = new T.Scene();
  readonly eye = new T.PerspectiveCamera(66, 1.5, 0.035, 8);
  private left = new T.Group();
  private right = new T.Group();
  private bar = new T.Group();
  private lamp = new T.PointLight(0xffa953, 1.3, 2);
  constructor(tex: T.Texture) {
    this.scene.add(this.left, this.right, new T.HemisphereLight(0xd0eaff, 0x605079, 1.15));
    const fill = new T.DirectionalLight(0x8ddfff, 2.1);
    fill.position.set(-1, 3, -1);
    this.scene.add(fill);
    const brass = alloy(0xab7445, 0.68),
      dark = alloy(0x282739),
      steel = alloy(0x8397a5, 0.64);
    const gold = lit(0xffce69);
    const ring = new T.TorusGeometry(0.205, 0.018, 6, 24);
    gauntlet(this.left);
    const lantern = new T.Group();
    lantern.position.set(0.015, 0.39, -0.065);
    this.left.add(lantern);
    add(lantern, new T.CylinderGeometry(0.128, 0.11, 0.34, 8), lit(0xffe0a3));
    for (const s of [-1, 1]) {
      add(lantern, new T.CylinderGeometry(0.19, 0.19, 0.056, 12), brass, 0, s * 0.19);
      add(lantern, new T.CylinderGeometry(0.156, 0.156, 0.038, 12), dark, 0, s * 0.24);
      add(lantern, new T.CylinderGeometry(0.118, 0.118, 0.026, 12), gold, 0, s * 0.268);
      add(lantern, ring, brass, 0, s * 0.135).rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 6; i++)
      add(
        lantern,
        new T.CylinderGeometry(0.014, 0.014, 0.39, 6),
        dark,
        0.165 * Math.sin(i * 1.047),
        0,
        0.165 * Math.cos(i * 1.047),
      );
    add(lantern, new T.CylinderGeometry(0.063, 0.13, 0.106, 8), brass, 0, 0.322);
    add(lantern, new T.TorusGeometry(0.078, 0.016, 6, 14), brass, 0, 0.432);
    flare(lantern, tex, 0xff9429, 1.45, 0, 0.25);
    this.lamp.position.set(0.28, 0, 0.26);
    lantern.add(this.lamp);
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
    const t = frame.elapsedMs * 0.001,
      swing = frame.player.attack;
    const a = swing.elapsedMs;
    const wind = swing.phase === 'windup' ? a / swing.windupMs : 0;
    const active = swing.phase === 'active' ? Math.min(1, (a - swing.windupMs) / swing.activeMs) : 0;
    const recover =
      swing.phase === 'recovery'
        ? Math.max(0, 1 - (a - swing.windupMs - swing.activeMs) / swing.recoveryMs)
        : 0;
    const follow = active + recover;
    const sway = Math.sin(step) * walk * 0.042,
      lift = Math.cos(step * 2) * walk * 0.025 + Math.sin(t * 1.6) * 0.009;
    this.left.position.set(-0.87 + sway, -1.17 + lift, -1.85);
    this.left.rotation.set(-0.14, 0.29, -0.16 + sway);
    this.left.scale.setScalar(0.91);
    this.bar.visible = !!frame.player.weaponDefinitionId;
    this.right.position.set(
      1.09 + sway + wind * 0.16 - follow * 1.45,
      -0.99 + lift + wind * 0.28 + follow * 0.28 - (this.bar.visible ? 0 : 0.12),
      -1.63 - follow * 0.32,
    );
    this.right.rotation.set(
      -0.53 - wind * 0.36 - follow * 0.76,
      -0.44,
      0.17 + wind * 0.41 - follow * 1.47 + sway,
    );
    this.lamp.intensity = 1.35 + Math.sin(7 * t) * 0.095;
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
