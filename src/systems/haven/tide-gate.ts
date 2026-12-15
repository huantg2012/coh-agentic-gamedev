import * as T from 'three';
import { beam, box, drum, type Foundry, group, mesh, pipe, seed, tau, weld } from './forge';
import { spillways } from './tide-waterfall';

const axle = 5.25,
  span = 4.2;
const sides = [-1, 1];

// Cold sky on worn edges. Pitted iron loses its reflection where rust or
// long streaks of runoff have replaced the metal. No luminous warm horizon.
function metals(f: Foundry) {
  function cast(color: number, wear: number) {
    const m = f.alloy(color, 0.36, 0.64, 0.68);
    const weather = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'tide-cast';
    m.onBeforeCompile = (s, r) => {
      weather.call(m, s, r);
      s.uniforms.exposureToSalt = { value: wear };
      s.fragmentShader =
        'uniform float exposureToSalt;\n' +
        s.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        float runoff = texture2D(grime,vec2((p.x+p.z*.74)*1.87,p.y*.19)).r;
        float crust = smoothstep(.59,.79,.46*dirt.r+.29*fine.r+.25*runoff+.13*fine.g+exposureToSalt);
        diffuseColor.rgb *= .49 + .95*runoff;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.221,.078,.031)*(.45+.81*fine.r),crust*.84);
        roughnessFactor = mix(roughnessFactor,.9,crust);
        `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        vec3 mirror = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float sky = smoothstep(-.27,.74,mirror.y)*(.36+fine.r);
        outgoingLight += diffuseColor.rgb * (vec3(.33,.39,.45)+vec3(.41,.56,.64)*sky*(1.-crust));
        #include <opaque_fragment>
        `,
          );
    };
    return m;
  }
  return {
    iron: cast(0x3a3d42, 0),
    steel: cast(0x5a5f66, -0.061),
    worn: cast(0x8a8f96, -0.126),
    rust: cast(0x5d483e, 0.09),
    dark: f.black,
  };
}

type Metals = ReturnType<typeof metals>;

// Bend a solid beam into a ring segment. Each face retains its own normals,
// including the reveals inside the two sluices. Optionally fill to a level deck.
function arc(
  g: T.Group,
  m: T.Material,
  r: number,
  width: number,
  z: number,
  depth: number,
  start = 0,
  end = tau,
  flat?: number,
) {
  const geo = new T.BoxGeometry(1, 1, depth, Math.ceil((end - start) * Math.max(1.75, r * 4)), 1, 1);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = start + (0.5 - p.getX(i)) * (end - start),
      outer = p.getY(i) > 0,
      radius = r + (outer ? width : 0);
    p.setXY(i, radius * Math.cos(a), outer && flat !== undefined ? flat : radius * Math.sin(a));
  }
  geo.computeVertexNormals();
  return mesh(g, geo, m, 0, 0, z);
}
function boss(g: T.Group, m: T.Material, x: number, y: number, z: number, r: number, d: number, n = 8) {
  const o = drum(g, m, x, y, z, r, d, r, n);
  o.rotation.x = Math.PI / 2;
  return o;
}
function polar(g: T.Group, angle: number, r: number, z: number) {
  const p = group(g, r * Math.cos(angle), r * Math.sin(angle), z);
  p.rotation.z = angle;
  return p;
}

// The paddles sit inside twin lap-jointed tyres. A crude splice holds the
// front tyre where a whole section and part of its scoop were torn off.
function mill(g: T.Group, { iron, steel, rust, dark }: Metals) {
  const step = tau / 7;
  for (let i = 0; i < 7; i++) {
    const spoke = polar(g, step * i, 0, 0);
    const torn = i === 3;
    box(spoke, iron, 1.89, 0, 0, 2.87, 0.31, 0.81);
    for (const s of sides) {
      box(spoke, i === 6 ? rust : steel, 1.91, s * 0.151, 0, 2.69, 0.087, 0.92);
      box(spoke, dark, 1.219, 0, s * 0.447, 1.21, 0.261, 0.08);
    }
    // Bevelled shoulder and paired keys transmitting torque to the axle.
    for (const d of [0.996, 1.591, 2.91]) {
      box(spoke, steel, d, 0, 0.49, 0.19, 0.452, 0.06);
      for (const y of [-0.131, 0.131]) boss(spoke, iron, d, y, 0.536, 0.061, 0.079, 6);
    }
    const blade = group(spoke, 2.54, 0, 0);
    blade.rotation.z = -0.52;
    for (const s of sides) {
      box(blade, iron, 0.183, 0, 0.419 * s, 1.182, 0.35, 0.083);
      box(blade, rust, 0.291, 0.166, 0.424 * s, 0.872, 0.058, 0.139);
    }
    if (!torn) {
      box(blade, i === 4 ? rust : iron, 0.26, 0, 0, 1.233, 0.159, 0.92);
      box(blade, steel, 0.869, 0.04, 0, 0.129, 0.245, 0.981);
      box(blade, dark, 0.904, 0.078, 0, 0.119, 0.121, 1.02);
    } else {
      beam(blade, rust, [0, 0, 0], [0.51, -0.25, 0], 0.071, 0.793);
    }
    // Lap joints, cover plates and clamp dog. Spare parts differ in finish.
    const start = step * i - step / 2;
    const end = start + step;
    arc(g, iron, 3.103, 0.34, -0.49, 0.21, start, end);
    if (torn) {
      arc(g, iron, 3.103, 0.28, 0.49, 0.17, start, start + 0.37);
      arc(g, rust, 3.103, 0.28, 0.49, 0.17, end - 0.092, end);
      beam(spoke, steel, [3.25, -0.371, 0.575], [2.98, 1.38, 0.575], 0.161, 0.087);
      beam(spoke, rust, [3.13, -0.391, 0.52], [3.36, 0.64, 0.519], 0.079, 0.065);
    } else {
      arc(g, i === 1 ? rust : iron, 3.103, 0.34, 0.49, 0.21, start, end);
      arc(g, steel, 3.384, 0.077, 0.587, 0.083, start + 0.054, end - 0.046);
      arc(g, dark, 3.251, 0.036, 0.596, 0.034, start + 0.054, end - 0.046);
    }
    const tie = polar(g, start, 3.295, 0);
    box(tie, dark, 0, 0, 0, 0.39, 0.232, 1.298);
    box(tie, rust, 0, 0, 0.642, 0.332, 0.408, 0.04);
    for (const y of [-0.106, 0.106]) boss(tie, steel, 0, y, 0.696, 0.069, 0.09, 6);
    if (i === 1 || i === 5) {
      box(spoke, dark, 3.36, 0, 0, 0.297, 0.606, 1.069);
      for (const y of [-0.196, 0.196]) box(spoke, rust, 3.449, y, 0, 0.218, 0.08, 1.213);
    }
  }
  boss(g, iron, 0, 0, 0, 0.881, 1.154, 14);
  boss(g, steel, 0, 0, 0, 0.721, 1.425, 14);
  boss(g, dark, 0, 0, 0, 0.394, 1.963, 12);
  weld(g);
}

// Two fixed bearing jaws span the wheel. Behind them the spokes rotate
// freely. Out in front, a crank pin drives the pump rod in a straight guide.
function pump(gate: T.Group, frame: T.Group, { iron, steel, rust, dark, worn }: Metals) {
  const fixed = group(frame, 0, axle, 1.291);
  for (const s of sides) {
    box(fixed, iron, s * 2.371, 0, 0, 3.563, 0.451, 0.457);
    for (const y of [-0.204, 0.204]) box(fixed, steel, s * 2.371, y, 0, 3.563, 0.066, 0.601);
    beam(fixed, iron, [s * 3.99, -1.895, 0], [s * 1.28, -0.167, 0], 0.241, 0.294);
    beam(fixed, rust, [s * 3.99, -1.895, 0.155], [s * 1.28, -0.167, 0.155], 0.124, 0.043);
    box(fixed, steel, s * span, -0.185, -0.336, 0.571, 0.822, 1.251);
    for (const x of [1.371, 3.46]) {
      box(fixed, iron, s * x, -0.06, 0.312, 0.397, 0.596, 0.09);
      for (const y of [-0.221, 0.101]) boss(fixed, steel, s * x, y, 0.39, 0.066, 0.102, 6);
    }
    // Wedges at the foot stop the old beam from walking in its mount.
    box(fixed, rust, s * 3.735, -1.715, 0.116, 0.352, 0.528, 0.236);
    for (const d of [-0.144, 0.144]) boss(fixed, worn, s * 3.735, -1.715 + d, 0.26, 0.057, 0.081, 6);
    const y = s * 0.337;
    box(fixed, iron, 0, y, 0, 1.589, 0.649, 0.798, 0.075);
    box(fixed, steel, 0, s * 0.098, 0, 2.22, 0.14, 0.806, 0.036);
    for (const x of [-0.934, 0.934]) {
      drum(fixed, dark, x, y, 0.094, 0.094, 0.819, 0.094, 8);
      drum(fixed, rust, x, s * 0.254, 0.094, 0.178, 0.17, 0.178, 6);
      box(fixed, iron, x, s * 0.544, 0.089, 0.419, 0.188, 0.546);
    }
  }
  boss(fixed, dark, 0, 0, 0.356, 0.621, 0.19, 16);
  boss(fixed, steel, 0, 0, 0.472, 0.439, 0.148, 16);
  // Gravity oiler over the journal with a clamped supply line. The
  // salvaged steel patch is still lighter than the flaking cast-iron jaws.
  const cup = group(fixed, -1.506, 0.724, 0.21);
  box(cup, iron, 0, -0.462, 0, 0.36, 0.075, 0.469);
  drum(cup, rust, 0, -0.315, 0, 0.092, 0.259, 0.231, 10);
  drum(cup, iron, 0, 0.013, 0, 0.225, 0.409, 0.225, 10);
  drum(cup, steel, 0, 0.228, 0, 0.258, 0.081, 0.221, 10);
  drum(cup, dark, 0, 0.316, 0, 0.061, 0.106, 0.059, 8);
  pipe(
    cup,
    steel,
    0.042,
    [
      [0, -0.368, 0],
      [0.239, -0.372, 0],
      [0.401, -0.241, 0.196],
      [0.869, -0.241, 0.193],
      [0.907, -0.207, 0.097],
    ],
    11,
  );
  const shim = group(fixed, -2.251, 0.036, 0.268);
  shim.rotation.z = 0.046;
  box(shim, steel, 0, 0, 0, 0.843, 0.334, 0.103);
  for (const x of [-0.334, 0.334])
    for (const y of [-0.089, 0.089]) boss(shim, dark, x, y, 0.071, 0.052, 0.065, 6);
  box(shim, worn, -0.053, 0, 0.063, 0.268, 0.067, 0.019);
  const radius = 0.476,
    length = 1.627,
    guideX = 0.116;
  const crank = group(gate, 0, axle, 1.988);
  box(crank, iron, 0, 0, 0, 1.284, 0.429, 0.323, 0.074);
  arc(crank, rust, 0.37, 0.32, 0.015, 0.395, 2.272, 4.012);
  for (const d of [-0.177, 0.177]) boss(crank, dark, -0.51, d, 0.226, 0.073, 0.061, 6);
  boss(crank, steel, radius, 0, 0.184, 0.113, 0.585, 12);
  weld(crank);
  crank.name = '偏心曲柄';
  const rod = group(gate, 0, 0, 2.314);
  rod.name = '连杆';
  box(rod, iron, 0, 0, 0, 0.255, length, 0.162);
  for (const s of sides) {
    box(rod, steel, s * 0.108, 0, 0, 0.063, length, 0.22);
    boss(rod, rust, 0, (s * length) / 2, 0, 0.244, 0.278, 12);
    boss(rod, dark, 0, (s * length) / 2, 0.147, 0.186, 0.089, 12);
    boss(rod, worn, 0, (s * length) / 2, 0.198, 0.114, 0.092, 6);
  }
  weld(rod);
  const slide = group(gate, guideX, 0, 2.314);
  slide.name = '活塞杆';
  drum(slide, worn, 0, -0.935, 0, 0.122, 1.859, 0.122, 12);
  box(slide, iron, 0, 0, -0.159, 0.507, 0.338, 0.233);
  weld(slide);
  // Receiver bolted into the centre pier. The polished ram stays inside it
  // at top dead centre and the crosshead clears its flange at the bottom.
  const seat = group(frame, guideX, 2.701, 2.314);
  drum(seat, iron, 0, -0.979, 0, 0.326, 1.762, 0.326, 12);
  for (const y of [-1.751, -0.545, -0.163]) {
    drum(seat, rust, 0, y, 0, 0.382, 0.121, 0.382, 12);
    box(seat, iron, 0, y, -0.406, 0.803, 0.256, 0.452);
  }
  for (const s of sides) {
    box(seat, iron, s * 0.311, 0.733, -0.198, 0.108, 1.984, 0.159);
    box(seat, steel, s * 0.311, 0.89, -0.123, 0.063, 1.529, 0.036);
  }
  box(seat, iron, 0, 1.711, -0.434, 0.822, 0.19, 0.601);
  // Oil pipe, patched stroke gauge and a broad hand-cut limit mark.
  pipe(
    seat,
    rust,
    0.058,
    [
      [0, -1.335, 0.19],
      [-0.408, -1.311, 0.238],
      [-0.517, -1.292, 0.16],
      [-0.513, -0.313, 0.076],
      [-0.216, -0.237, 0.046],
    ],
    13,
  );
  box(seat, dark, 0.417, 0.911, -0.127, 0.163, 1.403, 0.073);
  for (let i = 0; i < 12; i++)
    if (i !== 4) box(seat, worn, 0.391, 0.293 + i * 0.112, -0.081, i % 3 === 0 ? 0.119 : 0.062, 0.029, 0.019);
  box(seat, rust, 0.442, 1.447, -0.075, 0.168, 0.067, 0.047);
  return (phase: number) => {
    crank.rotation.z = phase;
    const x = radius * Math.cos(phase),
      y = axle + radius * Math.sin(phase),
      dx = x - guideX,
      dy = Math.sqrt(length * length - dx * dx);
    slide.position.y = y - dy;
    rod.position.set((x + guideX) / 2, y - dy / 2, slide.position.z);
    rod.rotation.z = -Math.atan2(dx, dy);
  };
}
// Only the eastern splash guard survives. Its steel back and folded lips
// clear the scoops (r < 3.56, |z| < .75), the bearing and the open ladder.
function gantry(g: T.Group, { iron, steel, rust, dark }: Metals) {
  for (const z of sides) {
    box(g, iron, span, 2.176, z * 0.61, 0.455, 4.342, 0.447);
    for (const y of [0.376, 1.21, 3.583, 4.237]) box(g, steel, span, y, z * 0.61, 0.603, 0.129, 0.523);
    beam(g, iron, [span, 2.445, z * 0.61], [2.394, 4.191, z * 0.61], 0.242, 0.249);
    // Rail for the old chain block. The western half is gone.
    box(g, dark, 2.13, 4.192, z * 0.61, 5.452, 0.334, 0.201);
    box(g, steel, 2.339, 4.371, z * 0.61, 5.553, 0.073, 0.316);
    box(g, iron, 2.256, 4.023, z * 0.61, 5.512, 0.086, 0.31);
    beam(g, rust, [-0.311, 4.336, z * 0.61], [-1.113 + z * 0.263, 4.034 + z * 0.163, z * 0.71], 0.076, 0.167);
    box(g, steel, span + z * 0.296, 2.031, 1.077, 0.068, 4.211, 0.086);
    pipe(
      g,
      iron,
      0.043,
      [
        [span + z * 0.296, 4.073, 1.077],
        [span + z * 0.296, 4.994, 1.077],
        [span + z * 0.296, 5.057, 0.78],
        [span + z * 0.296, 4.392, 0.69],
      ],
      8,
    );
  }
  for (let j = 0; j < 12; j++)
    if (j !== 8)
      beam(g, steel, [span - 0.296, 0.431 + j * 0.34, 1.077], [span + 0.296, 0.431 + j * 0.34, 1.077], 0.034);
  for (const x of [0.073, 1.722, 3.083, span]) box(g, iron, x, 4.28, 0, 0.241, 0.21, 1.494);
  arc(g, iron, 3.674, 0.176, 0, 1.858, 0.058, 1.423);
  for (const z of sides) {
    arc(g, steel, 3.231, 0.627, z * 0.863, 0.147, 0.062, 1.319);
    arc(g, dark, 3.149, 0.15, z * 0.909, 0.189, 0.066, 1.347);
  }
  for (const a of [0.207, 0.573, 0.91, 1.236]) {
    const plate = polar(g, a, 3.551, 1.002);
    box(plate, rust, 0, 0, 0, 0.679, 0.195, 0.113);
    for (const x of [-0.204, 0.204]) boss(plate, steel, x, 0, 0.086, 0.063, 0.068, 6);
  }
  box(g, iron, 0.079, 4.146, 0, 0.549, 0.666, 1.864, 0.042);
  boss(g, rust, 0.079, 4.146, 0.947, 0.238, 0.162, 12);
  boss(g, dark, 0.079, 4.146, 1.032, 0.113, 0.092, 6);
  // Slack cables are fastened to the fixed frame in front of the wheel.
  for (const d of [0, 0.163]) {
    pipe(
      g,
      dark,
      0.033,
      [
        [0, 4.142, 1.042],
        [-0.816, 3.469 - d, 1.071],
        [-2.192, 2.094 - d * 2, 1.113],
        [-4.923, 2.593, 0.754],
      ],
      22,
    );
    pipe(
      g,
      dark,
      0.041,
      [
        [span, 4.132, -0.613],
        [span + 0.411, 3.125 - d, -0.533],
        [span + 0.584, 1.661 - d, 0.105],
        [span, 0.181, 0.611],
      ],
      12,
    );
  }
}

// The two surviving ends of the west arch break at different heights.
// Twisted webs and cables hang locally. Leave the eclipse unobstructed.
function westSpan(g: T.Group, { iron, steel, rust, dark }: Metals) {
  for (const side of sides) {
    const rib = group(g);
    rib.scale.set(side, 1.21, 1);
    for (const s of sides) {
      const z = 0.61 * s;
      const tip = (side < 0 ? 0.594 : 0.812) + 0.044 * s;
      for (const r of [4.009, 4.541]) {
        const a = tip + (r > 4.1 ? -0.129 : 0);
        arc(rib, iron, r, 0.21, z, 0.213, 0, a);
        arc(rib, steel, r, 0.074, z + s * 0.11, 0.078, 0, a);
        const end = polar(rib, a, r + 0.111, z);
        const bent = s * (r - 4.223);
        beam(end, rust, [0, 0, 0], [bent, 0.392, s * 0.187], 0.117, 0.108);
        beam(end, iron, [-0.08, 0, 0], [-0.107, 0.523 + bent, -s * 0.094], 0.051, 0.085);
      }
      for (let a = 0.04; a < tip - 0.247; a += 0.183) {
        const cross = polar(rib, a, 4.368, z);
        beam(cross, iron, [0.268, 0, 0], [-0.361, 0.729, 0], 0.116, 0.147);
        box(cross, steel, 0, 0, 0, 0.749, 0.138, 0.31);
        if (s > 0) {
          box(cross, iron, 0, 0, -0.61, 0.577, 0.127, 1.28);
          for (const x of [-0.269, 0.269]) boss(cross, rust, x, 0, 0.193, 0.061, 0.073);
        }
      }
    }
    const x = side < 0 ? 3.373 : 2.785,
      y = side < 0 ? 2.229 : 2.948;
    const tornEnd = side < 0 ? -2.418 : -0.715;
    pipe(
      rib,
      dark,
      0.047,
      [
        [x, y, 0.613],
        [x - 0.111, y - 0.471, 0.633],
        [x - 0.248, -0.092, 0.835],
        [x - 0.086, tornEnd, 1.021],
      ],
      15,
    );
    drum(rib, rust, x - 0.086, tornEnd, 1.021, 0.069, 0.147, 0.069, 8);
    for (const d of [-1, 0, 1])
      pipe(
        rib,
        steel,
        0.014,
        [
          [x - 0.086, tornEnd, 1.021],
          [x - 0.073 + 0.023 * d, tornEnd - 0.119, 1.025],
          [x - 0.117 + 0.106 * d, tornEnd - 0.308 - d * 0.109, 1.006 + 0.118 * d],
        ],
        5,
        4,
      );
    pipe(
      rib,
      dark,
      0.036,
      [
        [x, y, 0.607],
        [x + 0.514, 0.451, 0.868],
        [4.168, -0.488, 0.968],
        [4.306, 0.063, 0.632],
      ],
      18,
    );
  }
}

function masonry(f: Foundry) {
  const stone = f.alloy(0x77746a, 0.083, 0.77, 0.53);
  const weather = stone.onBeforeCompile;
  stone.customProgramCacheKey = () => 'tide-stone';
  stone.onBeforeCompile = (s, r) => {
    weather.call(stone, s, r);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float streak = texture2D(grime,vec2((p.x+p.z)*1.7,p.y*.18)).r;
      float wet = 1.-smoothstep(-1.16,1.44,localP.y+1.3*dirt.r-.86*streak);
      float salt = smoothstep(.67,.87,.43*fine.r+.37*dirt.r+.36*streak);
      diffuseColor.rgb *= (.63+.63*streak) * mix(vec3(1.),vec3(.28,.41,.39),wet);
      diffuseColor.rgb += salt*.108;
      roughnessFactor -= wet*.29;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // A single work lamp above the service ledge.
      float glow=1.-smoothstep(.32,1.51,length(localP-vec3(-4.2,3.35,2.477)));
      outgoingLight+=diffuseColor.rgb*(vec3(.14,.19,.22)+glow*glow*vec3(1.13,.55,.21));

#include <opaque_fragment>
    `,
      );
  };
  return stone;
}

function stonework(g: T.Group, stone: T.Material, m: Metals) {
  const { iron, steel, rust, dark } = m,
    random = seed(709);
  for (const s of sides) {
    const bay = group(g, (s * span) / 2, 0.63, 1.381);
    // Tapered arch stones, with a separate projecting key at the crown.
    const n = 13;
    arc(bay, dark, 1.393, 0.396, -0.045, 0.84, 0, Math.PI, 1.799).scale.y = 0.795;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI) / n + 0.006,
        b = ((i + 1) * Math.PI) / n - 0.006,
        k = i === 6;
      arc(bay, stone, 1.604, 0.198, -0.004, 0.872, a, b, 1.811).scale.y = 0.795;
      arc(bay, stone, k ? 1.32 : 1.39, 0.35, k ? 0.041 : random() * 0.028, 0.987, a, b).scale.y = 0.795;
      arc(bay, iron, 1.394, 0.058, 0.529, 0.075, a, b).scale.y = 0.795;
      if (k || i % 3 === 0) {
        const pin = polar(bay, ((i + 0.5) * Math.PI) / n, 1.54, 0.536);
        pin.position.y *= 0.795;
        boss(pin, rust, 0, 0, 0, 0.053, 0.06);
      }
    }
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.232;
      const h = Math.sqrt(1.42 ** 2 - x ** 2) * 0.88;
      box(bay, steel, x, h * 0.5, -0.258, 0.076, h + 0.28, 0.108);
    }
    box(bay, iron, 0, 0.23, -0.239, 2.94, 0.127, 0.215);
    // The gate recess must remain dark even when the sun is behind it.
    box(bay, dark, 0, 0.597, -0.518, 2.94, 1.44, 0.085);
    for (let i = -3; i <= 3; i++) {
      box(bay, iron, i * 0.34, 0.54, -0.454, 0.29, 0.93, 0.083);
      boss(bay, rust, i * 0.34, 0.245, -0.146, 0.034, 0.047);
    }
    box(bay, stone, 0, 1.51, 0.064, 3.47, 0.138, 1.01);
    box(bay, iron, 0, 1.59, 0.038, 3.32, 0.05, 1.074);
    if (s > 0) {
      // The dropped east shutter is blocked by a field repair. A single
      // strip of water escapes between its western edge and the pier.
      box(bay, iron, 0.347, 0.51, 0.131, 2.038, 1.068, 0.158);
      for (const x of [-0.64, -0.131, 0.625, 1.234]) box(bay, steel, x, 0.472, 0.218, 0.086, 0.916, 0.183);
      beam(bay, rust, [-0.648, 0.193, 0.347], [1.218, 0.668, 0.347], 0.166, 0.094);
      for (const x of [-0.584, 1.162]) boss(bay, dark, x, 0.358 + 0.254 * x, 0.431, 0.054, 0.085, 6);
    } else {
      // Torn handrail with an improvised cable tie.
      for (const x of [-1.49, 0.377, 1.49]) {
        drum(bay, steel, x, 1.797, 0.308, 0.038, 0.545, 0.034, 8);
        drum(bay, rust, x, 1.605, 0.308, 0.077, 0.124, 0.059, 8);
      }
      beam(bay, iron, [-1.52, 2.047, 0.308], [0.484, 2.062, 0.308], 0.034);
      pipe(
        bay,
        dark,
        0.027,
        [
          [0.377, 2.03, 0.308],
          [0.952, 1.797, 0.347],
          [1.49, 2.011, 0.308],
        ],
        8,
      );
    }

    // The sill continues below the jet and out of sight behind the gate.
    box(bay, steel, 0, -0.32, -1.257, 2.94, 0.66, 2.981);
    box(bay, stone, 0, -1.74, -1.22, 3.02, 2.33, 2.8);
  }
  for (const side of [-1, 0, 1]) {
    const column = group(g, side * span, 0, 0);
    const h = side ? 4.9 : 2.68,
      width = side ? 1.47 : 1.19;
    const courses = side ? 14 : 10,
      row = (h + 2.63) / courses;
    box(
      column,
      dark,
      0,
      h * 0.5 - 1.31,
      side ? 0.094 : 1.481,
      side ? 1.106 : 1.097,
      h + 2.62,
      side ? 3.57 : 0.77,
    );
    for (let i = 0; i < courses; i++) {
      const y = row * (i + 0.5) - 2.63,
        split = i % 2;
      const z = side ? 0.098 : 1.476,
        d = side ? 3.635 : 0.82,
        w = side && y > 3.4 ? 1.182 : width;
      if (split)
        for (const s of sides)
          box(
            column,
            stone,
            s * (w * 0.25 + 0.005),
            y,
            z,
            w * 0.5 - 0.017,
            row - 0.021,
            d + random() * 0.072,
            0.024,
          );
      else box(column, stone, 0, y, z, w - 0.012, row - 0.022, d + random() * 0.075, 0.025);
    }
    for (const y of [-1.51, 0.52, h - 0.051]) {
      const capWidth = side && y > 3 ? 1.204 : width + 0.173;
      box(column, stone, 0, y, side ? 0.123 : 1.513, capWidth, 0.18, side ? 3.84 : 1.067, 0.035);
      box(column, iron, 0, y - 0.114, side ? 0.131 : 1.513, capWidth - 0.05, 0.068, side ? 3.79 : 1.012);
    }
    for (const s of sides) {
      box(column, iron, s * (width * 0.5 - 0.083), -0.462, 1.936, 0.113, 4.48, 0.125);
      for (const y of [-1.28, -0.79, -0.3, 0.19, 0.83, 1.32, 1.81])
        boss(column, rust, s * (width * 0.5 - 0.083), y, 2.005, 0.041, 0.062);
    }
    if (!side) {
      box(column, stone, 0, -0.589, -0.35, 1.277, 3.96, 2.926);
      box(column, stone, 0, 2.746, 1.488, 1.42, 0.128, 1.18, 0.022);

      continue;
    }
    // Bearing tower with a clamped return pipe, flanges and a spindle cap.
    for (const z of [-0.61, 0.61]) {
      drum(column, iron, 0, 5.191, z, 0.465, 0.563, 0.348, 10);
      drum(column, rust, 0, 5.405, z, 0.443, 0.071, 0.433, 10);
    }
    const x = -side * 0.464;
    pipe(
      column,
      iron,
      0.142,
      [
        [x, 1.173, 1.72],
        [x, 1.198, 1.972],
        [x, 1.449, 2.052],
        [x, 4.27, 2.052],
        [x, 4.982, 1.921],
        [x, 5.251, 1.539],
        [x, 5.251, 0.34],
      ],
      19,
      10,
    );
    for (const y of [1.48, 2.43, 3.48, 4.62]) {
      drum(column, rust, x, y, 2.052, 0.187, 0.131, 0.187, 10);
      box(column, steel, x, y, 1.87, 0.396, 0.172, 0.32);
    }
    boss(column, steel, x, 5.251, 0.934, 0.321, 0.177, 12);
    for (const z of [-1.11, 0.21, 1.47]) {
      box(column, iron, side * 0.719, 1.532, z, 0.183, 3.99, 0.179);
      for (const y of [-0.41, 1.36, 3.47]) box(column, steel, side * 0.71, y, z, 0.28, 0.147, 0.36);
    }
    pipe(
      column,
      iron,
      0.119,
      [
        [side * 0.866, -1.4, 0.21],
        [side * 0.866, 2.49, 0.21],
        [side * 0.85, 2.86, 0.51],
        [side * 0.85, 2.87, 1.22],
        [side * 0.68, 2.87, 1.46],
      ],
      11,
    );
    for (let i = 0; i < 4; i++)
      drum(column, rust, side * 0.866, i * 0.949 - 0.623, 0.21, 0.151, 0.126, 0.151, 8);
    boss(column, rust, x, 5.251, 1.068, 0.265, 0.102, 12);
    for (const dx of [-0.49, 0.49]) {
      box(column, stone, dx, 3.42, 1.928, 0.273, 2.66, 0.27, 0.03);
      box(column, iron, dx, 4.731, 1.866, 0.38, 0.14, 0.485);
    }
  }
}

function lantern(
  g: T.Group,
  lights: T.Group,
  f: Foundry,
  { iron, steel, rust, dark }: Metals,
  x: number,
  y: number,
  z: number,
  scale: number,
) {
  const lamp = group(g, x, y, z);
  lamp.scale.setScalar(scale);
  box(lamp, steel, 0, -0.426, -0.361, 0.231, 0.111, 0.916);
  box(lamp, iron, 0, -0.558, -0.719, 0.396, 0.801, 0.136);
  beam(lamp, steel, [0, -0.792, -0.738], [0, -0.446, 0], 0.046);
  drum(lamp, rust, 0, -0.339, 0, 0.118, 0.202, 0.169, 8);
  drum(lamp, dark, 0, -0.228, 0, 0.164, 0.107, 0.242, 8);
  drum(lamp, f.lit(0xe0a848, 1.91), 0, 0, 0, 0.166, 0.414, 0.184, 8);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    drum(lamp, steel, 0.181 * Math.cos(a), 0, 0.181 * Math.sin(a), 0.016, 0.473, 0.02, 5);
  }
  drum(lamp, rust, 0, 0.229, 0, 0.263, 0.058, 0.254, 8);
  drum(lamp, steel, 0, 0.286, 0, 0.258, 0.081, 0.206, 8);
  f.glow(lights, x, y, z + 0.158 * scale, 1.43 * scale, 0xe0a848, 0.47);
}

export function tideGate(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const gate = group(scene, 1.85, 0, -10.2);
  gate.name = 'tide-gate';
  const m = metals(f),
    stone = masonry(f);
  const frame = group(gate),
    wheel = group(gate, 0, axle, 0),
    lights = group(gate);
  frame.name = '断拱与排水闸';
  wheel.name = '潮轮';
  lights.name = '闸灯';
  mill(wheel, m);
  stonework(frame, stone, m);
  // Rear bearing and braces carry the spindle clear of the rotating paddles.
  box(frame, m.iron, 0, axle, -1.422, span * 2, 0.376, 0.354);
  boss(frame, m.steel, 0, axle, -1.429, 0.613, 0.726, 16);
  boss(frame, m.rust, 0, axle, -1.049, 0.323, 0.407, 16);
  for (const s of sides) {
    beam(frame, m.iron, [0, axle, -1.433], [s * span, 2.178, -1.433], 0.167, 0.202);
    beam(frame, m.steel, [s * span, axle, -1.42], [s * span, axle, -0.521], 0.126);
  }
  gantry(group(frame, 0, axle, 0), m);
  const drive = pump(gate, frame, m);
  const rise = 1.4,
    run = 8.65;
  westSpan(group(frame, -span - run / 2, 4.59, rise / 2, Math.atan2(rise, run)), m);
  const west = group(frame, -span - run, 0, rise);
  // The west pier once bore another span. Its springing blocks, bent ribs
  // and hanging ties survive above the stepped, wave-washed foundations.
  const rand = seed(191);
  for (let i = 0; i < 10; i++) {
    const y = -2.3 + i * 0.612;
    box(west, stone, 0, y, 0, 1.91 - 0.07 * i, 0.598, 2.17 - i * 0.055, 0.047);
    if (i === 5 || i === 8) box(west, m.iron, 0, y + 0.232, 0, 1.98 - 0.07 * i, 0.121, 2.28 - i * 0.055);
    for (const side of sides) {
      const w = 0.751 - 0.052 * i;
      box(west, stone, side * (1.08 - 0.042 * i), y, 0.088, w, 0.606, 1.861 - 0.041 * i, 0.028);
      if (i === 1 || i === 4) box(west, stone, side * 1.403, y - 0.462, -0.32, 0.99, 1.11, 1.62, 0.079);
    }
  }
  for (const s of sides) {
    drum(west, m.iron, s * 0.51, 1.49, 1.067, 0.151, 3.94, 0.101, 10);
    for (const y of [0.16, 1.05, 2.26, 3.24]) drum(west, m.rust, s * 0.51, y, 1.067, 0.176, 0.095, 0.167, 8);
    pipe(
      west,
      m.iron,
      0.112,
      [
        [-0.4, 3.47, s * 0.61],
        [-0.69, 4.174, s * 0.61],
        [-1.19, 4.53, s * 0.61],
        [-1.922, 4.883, s * 0.61],
      ],
      9,
    );
    beam(west, m.iron, [-0.43, 3.406, s * 0.61], [-1.44, 4.633, s * 0.61], 0.055);
    beam(west, m.iron, [-1.24, 4.519, s * 0.61], [-1.37, 5.429, s * 0.61], 0.077, 0.098);
  }
  for (let i = 0; i < 8; i++) {
    const x = -0.719 - i * 0.131,
      y = 4.11 + 0.083 * i;
    const tip = 2.146 + 1.507 * rand();
    pipe(
      west,
      m.steel,
      0.017 + 0.025 * rand(),
      [
        [x, y, 0.619],
        [x - 0.112, (y + tip) / 2, 0.61],
        [x - 0.044, tip, 0.636],
      ],
      5,
      4,
    );
  }
  box(west, m.iron, 0, 3.524, 0, 1.61, 0.218, 1.99);
  for (const z of sides) {
    drum(west, m.iron, 0, 4.254, z * 0.61, 0.28, 1.58, 0.219, 8);
    drum(west, m.rust, 0, 4.619, z * 0.61, 0.315, 0.103, 0.313, 8);
  }
  lantern(frame, lights, f, m, -span, 3.35, 2.477, 0.78);
  weld(frame);
  spillways(gate, f, clock);
  const update = () => {
    // Each loaded scoop catches for a moment, then releases. The phase
    // remains monotonic and frame-rate independent even at the slowest point.
    const turn = clock.value * 0.103;
    const phase = 0.274 - turn + 0.125 * Math.sin(turn * 7);
    wheel.rotation.z = phase;
    drive(phase);
  };
  update();
  return update;
}
