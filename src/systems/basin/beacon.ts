import * as T from 'three';
import { Clay, type Point, paint, polar, sin, cos, TAU, mix } from '../cinder/craft';
import { ringlet, rope, wrack } from './calcium';
import { limpet, cup } from './beach';
import { drop } from './salvage';

export function casting(g: Clay, light: Clay, r: () => number) {
  const rings: [[number, number, number], ...[number, number, number][]] = [
    [-18, 1.6, 0x34302a],
    [-16, 3.31, 0x466258],
    [-12, 3.97, 0x403c33],
    [-9, 8.13, 0x67503b],
    [-6, 9.39, 0x43706b],
    [-2, 9.21, 0x3e7970],
    [2, 7.88, 0x5b897c],
    [5, 5.87, 0x4c5e57],
    [12, 4.31, 0x714437],
    [14, 5.42, 0x57736a],
    [15, 5.67, 0x57332b],
    [16, 4.27, 0x261f22],
    [26, 4.32, 0x3b4c43],
    [27, 6.32, 0x50695e],
    [29, 5.21, 0x45615c],
    [31.77, 1.3, 0x7a5342],
    [34, 1.1, 0x814f31],
  ];
  const n = 28;
  for (let i = 0; i < rings.length - 1; i++) {
    const [y, b, col] = rings[i]!,
      [Y, B] = rings[i + 1]!;
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n,
        c = (TAU * (j + 1)) / n;
      const lamp = i === 11;
      const surface = lamp ? light : g;
      surface.quad(
        polar(0, y, 0, b, a),
        polar(0, y, 0, b, c),
        polar(0, Y, 0, B, c),
        polar(0, Y, 0, B, a),
        lamp ? 0x87e6ce : paint(col, 0.71 + 0.56 * r()),
        lamp ? paint(0xe0fff8, 1.74) : col,
      );
      if (lamp && j % 3 === 1)
        g.rod(polar(0, y, 0, b + 0.36, a), polar(0, Y, 0, B + 0.36, a), 0.31, 0x5b3927);
      if (j % 2 === 1 && [3, 4, 5, 6, 7].includes(i)) {
        g.rod(polar(0, y, 0, b + 0.03, a), polar(0, Y, 0, B + 0.03, a), 0.25, 0x78614b);
        if (i === 4 || i === 6) drop(g, polar(0, y, 0, b + 0.31, a), 0.44, 0x593b29, 6);
      }
    }
  }
  for (const k of [2, 4, 6, 8, 10, 12, 13]) {
    const [y, b] = rings[k]!;
    g.band(y - 0.46, 0.83, b + 0.34, 1.04, 0x674735, 28);
    g.band(y + 0.37, 0.23, b + 0.44, 0.56, 0x956949, 28);
  }
  for (let j = 0; j < 8; j++) light.band(16.68 + j * 1.13, 0.32, 4.49, 0.46, 0xbefff2, 24);
  for (let k = 0; k < 6; k++) {
    const a = (TAU * k) / 6;
    const p = polar(0, 6.5, 0, 12.6, a);
    g.rod(p, polar(0, -0.11, 0, 8, a), 0.51, 0x694637);
    g.rod(p, polar(0, 12, 0, 12.6, a), 0.32, 0x483527);
    const end = polar(0, -15 - r() * 4, 0, 14.3, a);
    rope(g, p, end, 1, 0.14, 0xae8762);
    drop(g, end, 0.79, 0x6e5b4a, 8, 2.43);
    if (k % 2 === 0) rope(g, p, polar(0, 6, 0, 12.6, a + TAU / 6), 9, 0.16, 0x976446);
  }
  // Annular Fresnel prism. Keep the bronze guards dark against the glass.
  for (let j = 0; j < 7; j++) {
    const a = (j * Math.PI) / 6,
      y = 9.28 - cos(a) * 1.94,
      d = 11.68 + 1.06 * sin(a);
    light.band(y, 0.43, d, 0.77, j === 3 ? paint(0xcffff6, 2.06) : 0x81eed5, 48);
  }
  for (const y of [6.85, 11.26]) g.band(y, 0.41, 12.71, 0.68, 0x503528, 48);
  g.rod([0, 29, 0], [0, 44.71, 0], 0.42, 0x442925, 8, 0.19);
  drop(g, [0, 44.81, 0], 0.77, 0x817454);
}

export function anchorBed(r: () => number) {
  const shell = new Clay(),
    tar = new Clay(),
    lumen = new Clay();
  for (let i = 0; i < 22; i++) {
    const a = (TAU * i) / 22,
      s = 6 + 6 * r();
    cup(shell, [0, 0, 0], 3.71 + r() * 3.21, 12 + r() * 7, 1.79 + 4.32 * r(), a, a, 17);
    const p = polar(0, r() * 1.84, 0, s + 4, a);
    if (i % 2 === 0) limpet(shell, p, 1.41 + r() * 1.1, 1 + r(), a);
    else ringlet(shell, r, p, 1.41, 1.61, 0xb69981);
    drop(lumen, polar(0, 2.1, 0, 8, a), 0.36 + 0.32 * r(), 0x80efd9, 8);
    if (i % 3 === 1) {
      const start = polar(0, -0.5, 0, 9, a);
      const end = polar(0, 10 + r() * 9, 0, 16, a + 0.11);
      tar.rod(start, end, 1.2, 0x4e342c, 6, 1.19);
      for (let j = 0; j < 4; j++)
        tar.rod(mix(start, end, 0.51 + j * 0.05), mix(start, end, 0.55 + j * 0.05), 1.45, 0x9d7455, 8);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + 0.097) * TAU;
    const reach = i % 2 === 0 ? 25 : 19;
    let prev: number[] = [];
    for (let j = 0; j <= 26; j++) {
      const t = j / 26,
        row: number[] = [];
      for (let k = 0; k <= 22; k++) {
        const u = k / 11 - 1;
        const frill = 0.38 * sin(u * 11 + t * 3.14) + 0.21 * cos(27 * u);
        const l = t * (1 - 0.34 * u * u);
        const p = polar(
          0,
          1 + reach * l,
          0,
          5 + 19 * l - 11 * l ** 4 + frill,
          a + (0.15 * l + 0.59 * u * (1 - l * 0.64)),
        );
        const tint = paint(0x855447).lerp(paint(0xe3dac6), 0.31 + 0.66 * t);
        row.push(shell.point(p, tint.multiplyScalar(0.71 + frill * 0.54 + 0.37 * r()), k / 22, t));
        if (j && k) shell.face(prev[k - 1]!, prev[k]!, row[k]!, row[k - 1]!);
      }
      prev = row;
    }
    for (let j = 0; j < 11; j++) {
      const u = j / 11 - 0.5;
      wrack(tar, r, polar(0, reach * (0.91 - 0.41 * u * u), 0, 13, a + 0.15 + u * 0.6), 2 + r() * 9, 0.31);
    }
  }
  return { shell, tar, lumen };
}

export function pennon(time: T.Uniform<number>) {
  const g = new Clay();
  for (let i = 0; i < 3; i++) {
    let prev: number[] = [];
    const len = i === 0 ? 27 : 18 - i * 2;
    for (let j = 0; j <= 34; j++) {
      const u = j / 34;
      const row: number[] = [];
      for (let k = 0; k <= 6; k++) {
        const v = k / 6;
        const l = len * (1 - 0.071 * cos(k * 3.6) - 0.18 * sin(v * Math.PI) * u);
        const p: Point = [
          l * u,
          44 - i * 3.34 - 3.1 * v + u * (sin(v * 3.1) - 1.1 * v) - 5.6 * u * u - 1.71 * sin(u * 6.1),
          3.74 * sin(4 * u + i * 0.3) * u,
        ];
        row.push(g.point(p, paint(i === 0 ? 0xbc5242 : 0x8f3e3b, 0.66 + 0.32 * sin(v * 1.2 + u * 27)), u, v));
        if (j && k && !(j > 23 && (k + j * i) % 7 === 0))
          g.face(prev[k - 1]!, prev[k]!, row[k]!, row[k - 1]!);
      }
      prev = row;
    }
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.67 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.seconds = time;
    s.vertexShader =
      'uniform float seconds;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed=position;transformed.z+=uv.x*3.9*sin(seconds*2.37-uv.x*9.+uv.y*.89);
       transformed.y+=uv.x*2.43*cos(seconds*1.66-uv.x*6.3);`,
      );
  };
  return new T.Mesh(g.geometry(), mat);
}
