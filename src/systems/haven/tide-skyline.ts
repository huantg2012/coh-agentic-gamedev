import * as T from 'three';
import { seed } from './forge';

// The inclined waterline is shared with the sky shader. Angles run from
// the eclipsed sun towards camera right. Each district keeps its own gravity.
export const skyProfile = { west: 0.735, base: 0.5, swell: 0.19, tilt: 0.08, sag: 0.055 };
function shore(a: number) {
  const { base, swell, tilt, sag } = skyProfile;
  return base + swell * Math.sin(2 * a) + tilt * Math.sin(a) - sag * Math.cos(3 * a);
}

type Corner = [number, number];

export function skyRuins(): T.BufferGeometry {
  const rand = seed(31487);
  const stain = seed(319);
  const positions: number[] = [];
  const burial: number[] = [];
  const patina: number[] = [];
  const indices: number[] = [];
  const frame = new T.Matrix4();
  const p = new T.Vector3();
  const west = Math.atan(skyProfile.west);
  let glaze = 0;

  // Local units are milliradians at the centre of the district. +Y extends
  // from the sea into the air and +Z points away from the observer.
  function at(a: number, range: number, breakAngle = 0) {
    const az = a - west,
      el = shore(a);
    const outward = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const slope = (shore(a + 0.001) - shore(a - 0.001)) / (0.002 * Math.cos(el));
    const pull = Math.atan(slope) + breakAngle + 0.22 * Math.exp(-3 * a * a);
    const across = new T.Vector3(Math.cos(az), 0, Math.sin(az)).applyAxisAngle(outward, -pull);
    frame.makeBasis(across, new T.Vector3().crossVectors(outward, across), outward);
    frame.scale(p.setScalar(range / 1000));
    frame.setPosition(outward.multiplyScalar(range));
    glaze = (range - 800) / 700;
  }

  function pier(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    top = 1,
    shift = 0,
  ) {
    const w = width / 2;
    extrude(
      z,
      depth,
      [x - w, y],
      [x + w, y],
      [x + shift + w * top, y + height],
      [x + shift - w * top, y + height],
      top,
    );
  }

  // Split faces at the edges for flat shading, but keep them in one draw.
  function extrude(z: number, depth: number, a: Corner, b: Corner, c: Corner, d: Corner, top = 1) {
    const stone = glaze + stain() * 0.34;
    const corners = [a, b, c, d];
    const start = burial.length;
    for (const sign of [-1, 1]) {
      for (const [i, point] of corners.entries()) {
        p.set(...point, z + sign * depth * 0.5 * (i > 1 ? top : 1)).applyMatrix4(frame);
        positions.push(p.x, p.y, p.z);
        burial.push(Math.atan2(p.y, Math.hypot(p.x, p.z)) - shore(Math.atan2(p.x, -p.z) + west));
        patina.push(stone);
      }
    }
    const cap = start + 4;
    indices.push(start + 3, start + 2, start + 1, start + 1, start, start + 3);
    indices.push(cap, cap + 1, cap + 2, cap + 2, cap + 3, cap);
    for (let j = 0; j < 4; j++) {
      const i = burial.length;
      for (const v of [j, (j + 1) % 4, ((j + 1) % 4) + 4, j + 4]) {
        const k = start + v;
        positions.push(positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!);
        burial.push(burial[k]!);
        patina.push(stone);
      }
      indices.push(i, i + 1, i + 2, i + 2, i + 3, i);
    }
  }

  // Wedge blocks around a through opening. A failed bay retains just one
  // springing point and some loose stone beyond the sheared edge.
  function arch(x: number, y: number, radius: number, depth: number, broken = false) {
    for (let i = 0; i < (broken ? 3 : 8); i++) {
      const u = (Math.PI * i) / 8,
        v = (Math.PI * (i + 1)) / 8;
      const left = x - radius * Math.cos(u),
        right = x - radius * Math.cos(v);
      extrude(
        0,
        depth,
        [left, y + radius * 0.92 - radius * Math.sin(u) * 0.76],
        [right, y + radius * 0.92 - radius * Math.sin(v) * 0.76],
        [right, y + radius * 1.05],
        [left, y + radius * 1.05],
      );
    }
  }

  function fracture(x: number, y: number, width: number, count: number) {
    for (let j = 0; j < count; j++) {
      const u = x + (rand() - 0.5) * width,
        z = (rand() - 0.5) * width * 0.54;
      const w = (0.025 + rand() * 0.14) * width;
      const length = width * (0.22 + rand() ** 3 * 1.14);
      const dx = length * (rand() - 0.5) * 0.23;
      pier(u, y - 3, z, w, length + 3, w * 1.4, 0.21, dx);
      if (rand() < 0.4) pier(u + dx, y + length + 6 + rand() * 14, z, w * 0.79, w * 1.6, w, 0.42);
    }
  }

  function belfry(angle: number, range: number, w: number, height: number, twist: number, intact: boolean) {
    at(angle, range, twist);
    const sill = height - w * (intact ? 1.7 : 1);
    pier(0, -45, 0, w * 1.32, sill + 45, w * 0.95, 0.79);
    for (const s of [-1, 1]) {
      pier(s * w * 0.51, -21, -w * 0.38, w * 0.2, sill + 22, w * 0.31, 0.8);
      pier(s * w * 0.16, 5, -w * 0.435, w * 0.066, sill - 5, w * 0.11);
    }
    // A gap between the flying buttress and the stone core still shows
    // through the ruined lantern, even at the lowest resolution.
    if (w > 32) {
      const s = twist < 0 ? -1 : 1;
      const landing = sill * 0.68;
      pier(s * w * 0.94, -24, 0, w * 0.23, landing + 24, w * 0.59, 0.66);
      pier(s * w * 0.94, landing - 3, 0, w * 0.26, 5, w * 0.66);
      pier(s * w * 0.94, landing, 0, w * 0.16, sill - landing, w * 0.46, 0.91, -s * w * 0.47);
      pier(s * w * 0.94, landing, 0, w * 0.17, w * 0.33, w * 0.27, 0.12);
      pier(0, sill * 0.31, -w * 0.12, w * 1.28, 2, w * 0.86);
      for (const offset of [-0.3, 0.3]) {
        pier(offset * w, 2, -w * 0.41, 0.072 * w, sill - 5, w * 0.14);
      }
    }
    pier(0, sill - 3, 0, w * 1.32, 5, w);
    for (const s of [-1, 1]) {
      const h = intact || s < 0 ? w * 0.87 : w * 0.39;
      pier(s * w * 0.43, sill, 0, w * 0.21, h, w * 0.69);
      pier(s * w * 0.43, sill + h - 2, 0, w * 0.28, 3, w * 0.78);
      if (!intact) fracture(s * w * 0.43, sill + h, w * 0.29, 5);
    }
    arch(0, sill + w * 0.54, w * 0.33, w * 0.7, !intact);
    if (intact) {
      pier(0, sill + w * 0.87, 0, w * 1.2, w * 0.12, w * 0.93);
      pier(0, sill + w * 0.99, 0, w * 0.95, w * 0.71, w * 0.79, 0.13, -w * 0.06);
      pier(-w * 0.06, height - 1, 0, 1.9, w * 0.42, 1.9, 0.25);
      pier(w * 0.43, sill + w * 0.94, 0, w * 0.18, w * 0.51, w * 0.35, 0.15);
      pier(-w * 0.47, sill + w * 0.91, 0, w * 0.24, w * 0.31, w * 0.31, 0.6);
    }
  }

  function viaduct(a: number, range: number, span: number, rise: number, twist: number) {
    at(a, range, twist);
    const edge = rise + span * 0.39;
    for (const i of [-1, 0, 1]) {
      const x = i * span;
      pier(x, -45, 0, span * 0.37, rise + 47, span * 0.59, 0.64);
      pier(x, rise - 3, 0, span * 0.34, 6, span * 0.53);
      pier(x, rise, 0, span * 0.255, edge - rise + 1, span * 0.46);
      pier(x, -14, -span * 0.26, span * 0.12, rise + 14, span * 0.12, 0.58);
      arch(x + span * 0.5, rise, span * 0.38, span * 0.44, i === 1);
    }
    pier(0, edge, 0, span * 2.42, 6, span * 0.58);
    pier(-span * 0.31, edge + 6, -span * 0.21, span * 1.5, 3, 4);
    // The broken end of the rail carries its own load of trailing cable.
    const sag = span * (twist > 0 ? 0.54 : 0.84);
    for (let i = 0; i < 10; i++) {
      const x = -span * 0.91 + span * 0.15 * i,
        next = x + span * 0.15;
      const y = edge + 4 + sag * Math.sin((i * Math.PI) / 10);
      const end = edge + 4 + sag * Math.sin(((i + 1) * Math.PI) / 10);
      extrude(-span * 0.2, 1.3, [x, y], [next, end], [next, end + 1.7], [x, y + 1.7]);
    }
    fracture(span * 1.09, edge + 5, span * 0.26, 6);
    fracture(-span * 1.08, edge + 5, span * 0.21, 4);
  }

  // Banks of foreshortened roofs behind the larger surviving landmarks.
  // Leave open water between banks and preserve the corona in the west gap.
  function district(a: number, width: number, height: number) {
    let x = -width * 0.5;
    while (x < width * 0.5) {
      const w = 9 + rand() * 23;
      const h = height * (0.31 + rand() ** 2) * (1 - 0.8 * Math.abs(x / width));
      at(a + x, 1060 + rand() * 174, 0.21 * (rand() - 0.5));
      pier(0, -49, 0, w * 1.22, h + 49, w, 0.77 + rand() * 0.2);
      if (w > 14) {
        const dx = (stain() - 0.5) * w;
        pier(dx, -15, -w * 0.45, w * 0.37, h + 14, w * 0.27, 0.72);
        pier(-dx, h - 1, 0, w * 0.15, w * (0.22 + stain() * 0.69), w * 0.2, 0.77);
        pier(dx, h * 0.6, -w * 0.36, w * 0.72, 2.2, w * 0.52);
      }
      if (rand() < 0.65) {
        pier(0, h - 3, 0, w * 1.09, 4, w);
        pier((rand() - 0.5) * w * 0.42, h, 0, w * 0.41, 4 + rand() * 10, w * 0.54);
      } else fracture(0, h, w, 3);
      x += 0.001 * w * (0.64 + rand() * 0.84);
    }
  }
  district(-0.34, 0.44, 89);
  district(0.16, 0.39, 79);
  district(0.85, 0.27, 64);
  district(1.87, 0.47, 97);
  district(2.9, 0.49, 111);
  district(-2.91, 0.24, 55);
  district(-2.17, 0.34, 92);
  district(-1.14, 0.5, 119);
  viaduct(-0.407, 946, 55, 66, 0.07);
  belfry(-0.238, 897, 44, 154, 0.1, false);
  belfry(-0.144, 1020, 21, 92, -0.16, true);
  belfry(0.035, 861, 39, 178, 0.12, true);
  viaduct(0.19, 890, 47, 88, 0.04);
  belfry(0.326, 925, 53, 202, -0.14, false);
  belfry(0.806, 923, 39, 130, -0.08, false);
  viaduct(1.803, 943, 68, 67, 0.08);
  belfry(2.04, 825, 49, 156, 0.16, true);
  belfry(2.711, 990, 22, 109, -0.17, true);
  belfry(2.816, 828, 63, 191, -0.09, false);
  viaduct(2.987, 965, 51, 102, 0.12);
  belfry(-2.14, 956, 49, 171, 0.06, false);
  viaduct(-1.27, 808, 72, 77, -0.15);
  belfry(-1.084, 912, 42, 163, 0.14, true);
  belfry(-0.963, 907, 33, 112, 0.09, false);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('burial', new T.Float32BufferAttribute(burial, 1));
  geometry.setAttribute('patina', new T.Float32BufferAttribute(patina, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
