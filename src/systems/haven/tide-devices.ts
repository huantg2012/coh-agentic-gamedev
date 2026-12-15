import * as T from 'three';
import { LAST_LIGHT_OBSTACLES, LAST_LIGHT_STATIONS } from '../last-light-layout';
import type { LastLightState } from '../../scenes/last-light-visual';
import { type Foundry, type XYZ, group, box, pipe, drum, mesh, beam, hoop, seed, tau, weld } from './forge';
import { type Unit, tideStock, beacon, purifier, turn, lantern } from './tide-device-metal';
import { conservatory, strongbox } from './tide-device-upper';

function offering(unit: Unit) {
  const { stock, body, root, signal } = unit;
  const { f, brass, patina } = stock;
  const { wood, bronze, iron } = f;
  // The receiving pan hangs from the short arm of a salvaged cargo balance.
  box(body, iron, 0, 0.112, 0, 1.834, 0.224, 1.026, 0.045);
  for (let i = 0; i < 8; i++) box(body, wood, (i - 3.5) * 0.213, 0.427, 0, 0.205, 0.498, 0.878, 0.013);
  box(body, patina, 0, 0.731, 0, 1.868, 0.119, 1.047, 0.035);
  box(body, bronze, 0, 0.794, 0, 1.862, 0.036, 1.04, 0.015);
  for (const s of [-1, 1]) {
    box(body, iron, s * 0.762, 0.427, 0.456, 0.082, 0.453, 0.066);
    for (const h of [0.252, 0.61])
      drum(body, bronze, s * 0.762, h, 0.484, 0.023, 0.026, 0.023, 6).rotation.x = Math.PI / 2;
    box(body, iron, 0.47 + s * 0.071, 1.558, -0.073, 0.103, 1.553, 0.139, 0.016);
    beam(body, iron, [0.46 + s * 0.081, 0.862, 0.258], [0.46 + s * 0.081, 1.48, -0.073], 0.067, 0.063);
  }
  box(body, patina, 0.462, 0.893, -0.026, 0.364, 0.158, 0.657, 0.023);
  drum(body, bronze, 0.456, 2.248, 0.043, 0.136, 0.474, 0.136, 12).rotation.x = Math.PI / 2;
  drum(body, iron, 0.456, 2.248, 0.278, 0.073, 0.067, 0.073, 6).rotation.x = Math.PI / 2;
  beam(body, patina, [-0.269, 2.257, 0.118], [0.911, 2.212, 0.118], 0.113, 0.097);
  beam(body, bronze, [-0.269, 2.307, 0.183], [0.887, 2.262, 0.183], 0.024, 0.013);
  for (let i = 0; i < 15; i++)
    box(
      body,
      i % 5 ? iron : brass,
      -0.219 + i * 0.038,
      2.239 - i * 0.00145,
      0.171,
      0.012,
      i % 5 ? 0.038 : 0.073,
      0.021,
    );
  // Loose, hand-spliced cable running to the stack of counterweights.
  hoop(body, bronze, -0.182, 2.24, 0.122, 0.061, 0.015, 12);
  pipe(
    body,
    iron,
    0.023,
    [
      [0.82, 2.167, 0.118],
      [0.817, 1.96, 0.128],
      [0.795, 1.65, 0.085],
      [0.8, 1.491, 0.119],
    ],
    9,
    7,
  );
  for (let i = 0; i < 4; i++)
    drum(body, i === 2 ? bronze : iron, 0.799, 1.263 + 0.101 * i, 0.115, 0.11, 0.092, 0.112, 10);
  for (let i = 0; i < 4; i++) drum(body, bronze, 0.815, 1.95 + 0.024 * i, 0.125, 0.037, 0.018, 0.037, 8);
  lantern(body, stock, -0.714, 0.939, 0.118, stock.lamp);
  f.glow(root, -0.714, 0.951, 0.212, 0.821, 0xe0a848, 0.317);
  // A scored bronze lip and a small residue make the offering readable even
  // when the charge has gone out. Keep the front of the pan unobstructed.
  const bowl = group(body, -0.182, 1.111, 0.12);
  turn(bowl, bronze, [
    [0, 0],
    [0.146, 0.016],
    [0.279, 0.095],
    [0.36, 0.213],
    [0.321, 0.214],
    [0.246, 0.131],
    [0, 0.054],
  ]);
  hoop(bowl, brass, 0, 0.21, 0, 0.358, 0.019).rotation.x = Math.PI / 2;
  drum(bowl, signal, 0, 0.174, 0, 0.298, 0.031);
  for (const a of [Math.PI, tau / 6, -tau / 6]) {
    const sling = group(bowl, 0, 0, 0, a);
    beam(sling, bronze, [0, 0.208, 0.349], [0, 1.131, 0], 0.012);
    hoop(sling, brass, 0, 0.208, 0.351, 0.037, 0.011, 10);
  }
  const drain = group(body, -0.182, 0, 0.064);
  turn(drain, iron, [
    [0.094, 0.812],
    [0.159, 0.911],
    [0.329, 0.996],
    [0.338, 1.023],
    [0.309, 1.018],
    [0, 0.903],
  ]);
  pipe(
    body,
    f.oxide,
    0.058,
    [
      [-0.186, 0.907, 0.123],
      [-0.276, 0.886, 0.298],
      [-0.504, 0.884, 0.387],
      [-0.576, 0.905, 0.443],
    ],
    12,
    8,
  );
  drum(body, iron, -0.578, 0.907, 0.443, 0.079, 0.102, 0.079, 8);
  const corona = f.glow(root, -0.182, 1.34, 0.172, 0.945, 0xe0a848, 0.226);
  return (t: number, charge: number) => {
    corona.material.opacity = 0.116 + charge * 0.301 + 0.027 * Math.sin(2.6 * t);
  };
}

// Two banks of split basalt grow from below the broken paving. No portal plane
// or collision proxy crosses the lip where the keeper enters the rift.
function fissure(root: T.Group, body: T.Group, f: Foundry, perimeter: number[][]) {
  // Cross sections of the same cut used for walking and interaction. Fit the
  // volume between both banks so a keeper walking along either rim stays clear.
  root.updateMatrix();
  const inverse = root.matrix.clone().invert();
  const cut = perimeter.map((p) => new T.Vector3().fromArray(p).applyMatrix4(inverse));
  const near = Math.min(...cut.map((p) => p.z)) + 0.02;
  const far = Math.max(...cut.map((p) => p.z)) - 0.02;
  function alongCut(x: number, y: number, depth: number): XYZ {
    const z = T.MathUtils.clamp(depth, near, far);
    let left = Infinity,
      right = -Infinity;
    for (let i = 0; i < cut.length; i++) {
      const a = cut[i]!,
        b = cut[(i + 1) % cut.length]!;
      if (a.z > z === b.z > z) continue;
      const at = T.MathUtils.lerp(a.x, b.x, (z - a.z) / (b.z - a.z));
      left = Math.min(left, at);
      right = Math.max(right, at);
    }
    const edge = T.MathUtils.lerp(left, right, 0.5 + 0.5 * Math.tanh(1.91 * x));
    const lean = Math.min(0.1, Math.max(-0.1, x * 0.189)) * T.MathUtils.smoothstep(y, 0.07, 0.713);
    return [edge + lean, y, z];
  }
  const random = seed(1359);
  const basalt = f.alloy(0x151a1e, 0.51, 0.34, 0.73);
  const mineral = f.alloy(0x0e4a3f, 0.29, 0.34, 1.48);
  const vein = f.lit(0x2ae6c8, 0.73);
  // Fracture the material in object space after welding so the light travelling
  // up a vein is continuous across facets and along the exposed rock at its foot.
  const phase = { value: 0 };
  const weather = basalt.onBeforeCompile;
  basalt.flatShading = true;
  basalt.customProgramCacheKey = () => 'tide-basalt';
  basalt.onBeforeCompile = (s, r) => {
    weather(s, r);
    s.uniforms.tidePhase = phase;
    s.fragmentShader =
      'uniform float tidePhase;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      float crack = abs(fract(p.x*2.46+p.z*.79 + .62*dirt.r + .16*fine.r + p.y*.097)-.5);
      float edge=(1.-smoothstep(.004,.027,crack)) * smoothstep(.33,.67,fine.r);
      float surge = .59+.39*cos(7.*p.y-2.1*tidePhase+5.*p.z);
      float spine = 1.-smoothstep(.015,.196,abs(localP.x+.14));
      totalEmissiveRadiance += vec3(.016,.87,.71) * (edge*(.16+surge)+spine*spine*.16);
    `,
      );
  };
  const current = group(root);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      const j = i % 16;
      const z = T.MathUtils.lerp(near, far, (j + 0.25 + 0.58 * random()) / 16);
      const small = i >= 16;
      const r = (small ? 0.092 : 0.179) + 0.136 * random();
      const x = side * ((small ? 0.381 : 0.14) + r * 0.62 + random() * 0.079);
      const m = Math.sin(((j + 0.5) * Math.PI) / 16);
      // A slight heave in the paving, highest under the eastern lip.
      const h = (0.041 + m * (0.116 + random() * 0.422) * (side > 0 ? 0.937 : 0.568)) * (small ? 0.373 : 1);
      const shard = new T.BufferGeometry(),
        positions: number[] = [],
        idx: number[] = [];
      const roll = random() * tau,
        shift = side * (random() - 0.22) * 0.32;
      const lean = random() * 0.174 - 0.09;
      for (let level = 0; level < 5; level++) {
        for (let k = 0; k < 6; k++) {
          const angle = (k * tau) / 6 + roll + random() * 0.23;
          const u = level * 0.25;
          const span = r * (level === 4 ? 0.479 : 1.22 - u * 0.58) * (0.68 + random() * 0.58);
          const y = level === 0 ? -0.52 : (u + random() * 0.213 - 0.197) * h;
          positions.push(
            ...alongCut(
              x + span * Math.cos(angle) + u * shift,
              y,
              z + span * 1.21 * Math.sin(angle) + u * lean,
            ),
          );
          if (level > 0) {
            const a = (level - 1) * 6 + k,
              b = (level - 1) * 6 + ((k + 1) % 6);
            idx.push(a, a + 6, b, b, a + 6, b + 6);
          }
        }
      }
      idx.push(24, 26, 25, 24, 27, 26, 24, 28, 27, 24, 29, 28);
      shard.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      shard.setIndex(idx);
      shard.computeVertexNormals();
      mesh(body, shard, basalt);
    }
  }
  // The glow seeps out from under the stone. Three staggered cracks follow
  // the ground cut, disappearing into it where the split starts to close.
  for (let i = 0; i < 3; i++) {
    const path: XYZ[] = Array.from({ length: 27 }, (_, j) => {
      const u = j / 26;
      const z = T.MathUtils.lerp(near, far, u);
      const y = 0.071 + 0.055 * Math.sin(i * 1.32 + 8 * u) + 0.084 * random() - 0.281 * (2 * u - 1) ** 4;
      return alongCut((i - 1) * 0.127 + (random() - 0.5) * 0.19, y, z);
    });
    pipe(current, vein, 0.006 + random() * 0.007, path, 38, 5);
  }
  const bed = new T.PlaneGeometry(1, 1, 6, 54);
  for (let j = 0; j <= 54; j++)
    for (let i = 0; i <= 6; i++) {
      const u = j / 54;
      const z = T.MathUtils.lerp(near, far, u);
      const x = (i - 3) * (0.076 + 0.038 * random()) + 0.076 * Math.sin(u * 33);
      const y = 0.028 + 0.034 * random() - 0.212 * (2 * u - 1) ** 6 - 0.008 * Math.abs(i - 3);
      bed.attributes.position!.setXYZ(j * 7 + i, ...alongCut(x, y, z));
    }
  bed.computeVertexNormals();
  mesh(body, bed, vein);
  weld(current, false);
  const fragments = group(root, -0.133, 0, 0.295);
  for (let i = 0; i < 21; i++) {
    const piece = mesh(
      fragments,
      new T.OctahedronGeometry(0.004 + random() * 0.018),
      i % 3 ? mineral : f.ice,
      (random() - 0.5) * 0.752,
      0.106 + random() * 0.44,
      (random() - 0.5) * 1.114,
    );
    piece.scale.y = 1.12 + random() * 0.753;
    piece.rotation.z = random() - 0.5;
  }
  weld(fragments, false);
  const glow = f.glow(root, -0.157, 0.226, -0.243, 1.833, 0x2ae6c8, 0.329);
  const bloom = f.glow(root, -0.152, 0.173, 0.581, 1.782, 0x2ae6c8, 0.3);
  return (t: number) => {
    phase.value = t;
    current.scale.y = 0.78 + 0.14 * Math.sin(1.36 * t);
    fragments.rotation.y = 0.28 * Math.sin(t * 0.66);
    fragments.position.y = 0.066 * Math.sin(1.4 * t);
    const power = 0.342 + 0.094 * Math.sin(t * 2.1) + 0.034 * Math.sin(t * 8.71);
    glow.material.opacity = power;
    bloom.material.opacity = power * 0.77;
  };
}

export function tideDevices(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const devices = new Map<string, T.Group>();
  const stock = tideStock(f);
  function mount(id: string) {
    const o = LAST_LIGHT_OBSTACLES.find((o) => o.id === id)!;
    const root = group(scene, ...(o.position as XYZ), o.yaw);
    root.name = id;
    devices.set(id, root);
    return { root, body: group(root), stock, signal: f.lit(0xe0a848) };
  }
  const stations = {
    core: mount('core'),
    storage: mount('storage'),
    purifier: mount('purifier'),
    offering: mount('offering'),
    growth: mount('growth'),
  };
  const lens = beacon(stations.core);
  const pressure = purifier(stations.purifier);
  const shrine = offering(stations.offering);
  const chamber = conservatory(stations.growth);
  strongbox(stations.storage);
  for (const station of Object.values(stations)) weld(station.body);
  // The focus is down the throat from the interaction lip.
  const cut = LAST_LIGHT_STATIONS.find((s) => s.key === 'rift')!;
  const [x, y, z] = cut.position as XYZ;
  const rift = group(scene, x + 0.31, y, z + 0.81, cut.yaw + 0.11);
  rift.name = 'rift';
  devices.set('rift', rift);
  const seam = group(rift);
  const tide = fissure(rift, seam, f, cut.interaction!.perimeter);
  weld(seam, false);
  const flare = f.glow(scene, 0, 0, 0, 5);
  flare.visible = false;
  let pulseAge = 0;
  return {
    devices,
    pulse: (target: string, p: T.Vector3) => {
      flare.position.copy(devices.get(target.toLowerCase())?.position ?? p);
      flare.position.y += 1.4;
      pulseAge = 1;
    },
    update: (state: LastLightState, dt: number) => {
      const t = clock.value;
      for (const id of ['core', 'storage', 'purifier'] as const) {
        const h = state.moduleHealth[id];
        stations[id].signal.color
          .set(h < 0.5 ? 0xcc3333 : 0xe0a848)
          .multiplyScalar((id === 'storage' ? 0.182 : 0.283) * (0.09 + 3 * h + 0.35 * state.thickenLevel));
      }
      stations.offering.signal.color.set(0xe0a848).multiplyScalar(0.254 + state.offeringCharge * 0.961);
      stations.growth.signal.color
        .set(0x7fffee)
        .multiplyScalar(0.429 + 0.063 * Object.values(state.growthLevels).reduce((a, b) => a + b, 0));
      lens(t, state.moduleHealth.core);
      pressure(t, state.moduleHealth.purifier);
      shrine(t, state.offeringCharge);
      chamber(t);
      tide(t);
      pulseAge = Math.max(0, pulseAge - dt);
      flare.material.opacity = pulseAge;
      flare.visible = pulseAge > 0;
    },
  };
}
