import { anchorBed, pennon, casting } from './beacon';
import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { flare } from '../crystal/actors';
import { randomStream } from '../crystal/forest';
import { apparition } from '../crystal/reveal';
import { displayDrop } from '../crystal/gear-fibres';
import { watchLandmarks } from '../crystal/tide-relics';
import { Clay, TAU, cos, sin, polar, paint, type Point } from '../cinder/craft';
import { rope } from './calcium';
import { berth, nacre } from './nacre';
import { lattice, veil } from './silk';
import { drop, oyster, flotsam } from './salvage';
import { cup } from './beach';

type Pile = RiftPresentationView['piles'][number];
function pearl() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `varying vec3 n; varying vec3 eye; varying vec3 tint;
  void main(){
   n=normalMatrix*normal;tint=color;
   vec4 v=modelViewMatrix*vec4(position,1.);
   eye=-v.xyz;
   gl_Position=projectionMatrix*v;
  }`,
    fragmentShader: `varying vec3 n;varying vec3 eye;varying vec3 tint;
  void main(){
    vec3 N=normalize(n);vec3 V=normalize(eye);
    float edge=1.-abs(dot(N,V));
    float high=clamp(.58+.59*dot(N,normalize(vec3(-.46,.34,.71))),0.,1.);
    float glint=pow(max(.0,dot(reflect(-V,N),normalize(vec3(-.51,.71,.44)))),10.);
    vec3 c=tint*vec3(.21,.46,.44)*(.41+.53*high);
    c+=vec3(.14,.34,.28)*pow(edge,2.);
    c+=vec3(.027,.074,.063)*(.5+.5*N.y);
    c+=glint*vec3(.51,1.1,1.23);
    gl_FragColor=vec4(c,1.);
  }`,
  });
}
function shine() {
  return new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
}

export function reliquary(pile: Pile, texture: T.Texture) {
  const root = new T.Group(),
    lid = new T.Group(),
    seed = new T.Group();
  root.name = pile.id;
  root.position.set(pile.position.x, 0, pile.position.y);
  const rand = randomStream(pile.position.x * 1973 + pile.position.y * 51);
  const weathered = rand() < 0.52;
  root.userData.basinForm = weathered ? 'fan' : 'cupped';
  root.rotation.y = -Math.PI / 2 + (rand() - 0.5) * 1.13;
  lid.name = 'basin/cache/upper';
  seed.name = 'basin/cache/heart';
  root.add(lid, seed);
  const hinge = weathered ? -10.1 : -11.71;
  lid.position.set(0, 8, hinge);
  const time = new T.Uniform(0);
  const finish = nacre('pearl', time),
    metal = nacre('timber', time);
  const bottom = oyster(rand, false, weathered),
    top = oyster(rand, true, weathered);
  const base = flotsam(rand);
  berth(root, bottom.g.geometry(), finish, 'cache/cup', [0, 8, hinge]);
  const cover = berth(lid, top.g.geometry(), finish, 'cache/lid');
  berth(lid, top.drape.geometry(), metal, 'cache/tassels');
  berth(lid, top.accents.geometry(), finish, 'cache/scale');
  berth(root, base.g.geometry(), finish, 'cache/bed');
  berth(root, base.timber.geometry(), metal, 'cache/net');
  const tendon = new Clay();
  for (let i = -12; i <= 12; i++) {
    const x = 0.46 * i;
    const y = 7.12 - 0.17 * Math.abs(x);
    const a: Point = [x, 3.13, hinge + 2.7],
      b: Point = [x, y, hinge - 0.69],
      c: Point = [x, 11.36 - Math.abs(x) * 0.14, hinge + 2.3];
    tendon.rod(a, b, 0.63, 0x643036, 6, 0.52);
    tendon.rod(b, c, 0.56, i % 3 === 1 ? 0xb56964 : 0x965454, 6, 0.92);
  }
  berth(root, tendon.geometry(), finish, 'cache/hinge');
  const threads = new Clay(),
    lines = new Clay(),
    treasure = new Clay(),
    specks = new Clay();
  for (const s of [-1, 1]) {
    const a: Point = [s * 10.2, 9.1, 5.61],
      b: Point = [s * 2.51, 14.21, 9.13],
      c: Point = [s * 6.6, 6.19, 7.27];
    lattice(threads, rand, b, a, c, 0.71);
    rope(lines, a, b, 1.84, 0.071, 0xd2978a);
    rope(lines, c, b, 0.41, 0.052, 0xda997c);
    for (let i = 0; i < 8; i++) {
      const p: Point = [s * (4.5 + rand() * 5.4), 5.61 + rand() * 1.21, rand() * 10 - 2];
      rope(lines, p, [p[0] + (rand() - 0.5), 11.41 + rand() * 2.56, p[2]], 0.46, 0.037, 0xc89080, 4);
    }
  }
  const silk = new T.Group();
  seed.add(silk);
  berth(silk, threads.geometry(), veil(time, true), 'cache/lace', [0, 0, 0], 1, 0, false);
  berth(silk, lines.geometry(), metal, 'cache/sutures', [0, 0, 0], 1, 0, false);
  for (let i = 0; i < 13; i++) {
    const a = TAU * rand(),
      r = i === 0 ? 0 : rand() * 4.26 + 1.5;
    const p: Point = [cos(a) * r, 4.8 + (i === 0 ? 0.94 : 0), sin(a) * r + 4.2];
    const f = i === 0 ? 2.17 : 0.41 + rand() * 1.08;
    drop(treasure, p, f, i % 3 ? 0x5dd6c0 : 0xb6fcec, 14);
    drop(treasure, [p[0] - 0.23 * f, p[1] + 0.64 * f, p[2] + 0.71 * f], f * 0.24, paint(0xffffff, 2.12), 7);
    drop(specks, [r * cos(a), rand() * 9, r * sin(a)], 0.041 + 0.11 * rand(), 0xafffe4, 5);
  }
  const heart = berth(seed, treasure.geometry(), pearl(), 'cache/pearls', [0, 0, 0], 1, 0, false);
  const spray = berth(seed, specks.geometry(), shine(), 'cache/dust', [0, 8, 3], 1, 0, false);
  spray.matrixAutoUpdate = heart.matrixAutoUpdate = true;
  const glint = flare(seed, texture, 0x5bffe3, 27, 8.11, 5.13);
  const crown = flare(seed, texture, 0x83ffe3, 15, 13.1, 1.1);
  const reveal = apparition(root);
  const surface = cover.material as T.MeshStandardMaterial;
  const baseAngle = weathered ? 0.349 : 0.296;
  return {
    root,
    update(status: Pile, t: number) {
      time.value = t;
      reveal(status.visibility, t);
      if (!root.visible) return;
      const open = status.collected;
      seed.visible = !open;
      const k = T.MathUtils.smoothstep(status.progress, 0, 1);
      const sway = sin(t * 1.84 + root.position.z);
      lid.rotation.x = open ? -0.69 : -baseAngle - 0.56 * k - 0.023 * sway;
      lid.rotation.z = open ? 0.18 : (weathered ? -0.036 : 0.067) - k * 0.037;
      surface.color.set(open ? 0x716977 : 0xbfb9be);
      if (open) return;
      spray.rotation.y = 0.49 * t;
      spray.position.y = 9 + 2.91 * k + sway;
      heart.position.y = 0.16 * sway + k * 0.88;
      silk.scale.set(1 - 0.21 * k, 1 + 0.52 * k, 1);
      silk.position.set(0, -k * 3.1, -k * 1.1);
      glint.scale.setScalar(15.9 + 1.83 * sway + 5.1 * k);
      crown.position.y = 15 + k * 5;
      crown.scale.setScalar(10 + 1.3 * sway + k * 3);
    },
  };
}

export function jetsam() {
  const root = new T.Group(),
    splinter = new T.Group(),
    flake = new T.Group();
  root.name = 'ground-item';
  root.add(splinter, flake);
  const t = new T.Uniform(0);
  const rim = new Clay(),
    light = new Clay(),
    wood = new Clay(),
    glass = new Clay();
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    cup(rim, [0, -0.12, 0], 1.89, 4.1 + 0.4 * sin(i * 3), 1.36 + 0.57 * cos(i * 7), a, a, 13);
    drop(light, polar(0, 1.39, 0, 3.81, a), 0.26, 0xa2edd9);
  }
  wood.rod([-5.2, 2.1, -0.7], [3.4, 1.81, 1.12], 0.49, 0x5e392d, 7);
  wood.rod([2.81, 1.85, 1.21], [4.13, 2.74, 1.66], 0.56, 0x92917f, 7, 0.21);
  drop(glass, [0, 1.66, 0], 2.08, 0x4e8f87, 9, 0.87);
  berth(root, rim.geometry(), nacre('pearl', t), 'drop/rim');
  berth(root, light.geometry(), shine(), 'drop/shine', [0, 0, 0], 1, 0, false);
  berth(splinter, wood.geometry(), nacre('timber', t), 'drop/plank');
  berth(flake, glass.geometry(), nacre('pearl', t), 'drop/glass');
  return displayDrop(root, splinter, flake, -1.16);
}

export function lantern(frame: Pick<RiftPresentationView, 'exit'>, texture: T.Texture) {
  const root = new T.Group(),
    head = new T.Group(),
    eddy = new T.Group();
  root.name = 'exit';
  root.position.set(frame.exit.position.x, 0, frame.exit.position.y);
  root.add(head, eddy);
  const time = new T.Uniform(0);
  const rand = randomStream(17539);
  const deck = anchorBed(rand);
  const iron = new Clay(),
    lens = new Clay();
  casting(iron, lens, rand);
  const dark = nacre('timber', time),
    shell = nacre('pearl', time),
    glow = shine();
  berth(head, iron.geometry(), dark, 'exit/float');
  berth(head, lens.geometry(), glow, 'exit/prism', [0, 0, 0], 1, 0, false);
  berth(root, deck.shell.geometry(), shell, 'exit/valves');
  berth(root, deck.tar.geometry(), dark, 'exit/spiles');
  berth(root, deck.lumen.geometry(), glow, 'exit/spawn', [0, 0, 0], 1, 0, false);
  const rag = pennon(time);
  rag.name = 'basin/exit/pennant';
  head.add(rag);
  const g = new Clay();
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9;
    const arc = (t: number) =>
      polar(0, 1 + t * 41, 0, 3.21 + 3.91 * sin(Math.PI * t) + 1.81 * cos(5.31 * t + a), a + 3.45 * t);
    for (let k = 0; k < 17; k++) {
      const t = k / 17;
      if (rand() > 0.56) g.rod(arc(t), arc(t + 0.048), 0.055 + 0.073 * rand(), 0x6ecfb4, 4, 0.04);
      drop(g, arc(rand()), 0.11 + rand() * 0.13, 0xacfbe0, 5);
    }
  }
  const fizz = shine();
  fizz.transparent = true;
  fizz.depthWrite = false;
  fizz.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float buoyFade;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nbuoyFade=smoothstep(4.,23.,length(mvPosition.xyz));',
      );
    s.fragmentShader =
      'varying float buoyFade;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        'diffuseColor.a*=buoyFade;\n#include <opaque_fragment>',
      );
  };
  berth(eddy, g.geometry(), fizz, 'exit/eddy', [0, 0, 0], 1, 0, false);
  const scatter = flare(root, texture, 0x82edd9, 62, 10.34);
  const halo = flare(head, texture, 0x74ffe1, 72, 19);
  const sun = new T.PointLight(0x80ffe6, 447, 86, 1.57);
  sun.position.set(0, 12, 0);
  root.add(sun);
  const reveal = apparition(root);
  return {
    root,
    update(value: number, t: number) {
      sun.intensity = reveal(value, t) * (421 + 31 * sin(t * 1.91));
      if (!root.visible) return;
      time.value = t;
      eddy.rotation.y = -t * 0.69;
      head.position.y = 58 + sin(t * 1.37) * 1.14;
      head.rotation.set(
        0.11 + 0.05 * cos(t * 1.48),
        -1.33 + 0.12 * sin(0.71 * t),
        0.19 + 0.04 * sin(t * 1.38),
        'YXZ',
      );
      scatter.scale.setScalar(54 + sin(t * 1.89) * 5);
      halo.scale.setScalar(63 + sin(t * 1.74) * 6);
    },
  };
}

export function basinLandmarks(scene: T.Scene, initial: RiftPresentationView, texture: T.Texture) {
  const piles = initial.piles.map((pile) => {
    const entry = reliquary(pile, texture);
    scene.add(entry.root);
    return entry;
  });
  const exit = lantern(initial, texture);
  scene.add(exit.root);
  return watchLandmarks(scene, piles, exit, jetsam);
}
