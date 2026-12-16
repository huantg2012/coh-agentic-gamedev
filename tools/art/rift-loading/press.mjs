// Common tools for the three spot-colour prints. All coordinates in plate pixels.
import { impression } from './keeper.mjs';
export const ink = '#08171c',
  paper = '#f1ead1';
let seed;
export function reset(value) {
  seed = value;
}
export function r(a = 0, b = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return a + ((b - a) * seed) / 4294967296;
}
export const pick = (values) => values[Math.floor(r(0, values.length))];
export const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
export const path = (d, c = ink, o = 1) => `<path d="${d}" fill="${c}" fill-opacity="${o}"/>`;
export const wire = (d, c = ink, w = 2, o = 1) =>
  `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-opacity="${o}"/>`;
export const box = (x, y, w, h, c = ink, o = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity="${o}"/>`;
export const oval = (x, y, w, h, c = ink, o = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}" fill-opacity="${o}"/>`;
export const at = (x, y, scale, body, angle = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${body}</g>`;
export const poly = (points, color, opacity) => path('M' + points.join(' ') + 'Z', color, opacity);
export const cut = (x, y, dx, dy, width, c = ink, o = 1) => {
  const k = width / Math.hypot(dx, dy, 0.1);
  return poly(
    [
      [x, y],
      [x + dx * 0.38 - dy * k * 0.54, y + dy * 0.38 + dx * k * 0.54],
      [x + dx, y + dy],
      [x + dx * 0.19 + dy * k * 0.46, y + dy * 0.19 - dx * k * 0.46],
    ],
    c,
    o,
  );
};
export function gradient(name, ...colors) {
  return `<linearGradient id="${name}" x2="0" y2="1">${repeat(colors.length, (i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${colors[i]}"/>`)}</linearGradient>`;
}
export function halo(x, y, radius, color, strength = 1) {
  return (
    `<radialGradient id="${color.slice(1)}"><stop stop-color="${color}"/><stop offset=".36" stop-color="${color}" stop-opacity=".46"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>` +
    oval(x, y, radius, radius, `url(#${color.slice(1)})`, strength)
  );
}
export async function keeper(x, y, s, pose, time, angle, flip = false) {
  const { png, lamp } = await impression(pose, time, angle);
  return at(
    x,
    y,
    flip ? `-${s} ${s}` : s,
    `<image xlink:href="data:image/png;base64,${png.toString('base64')}" x="-256" y="-488" width="512" height="512"/>` +
      at(
        lamp.x - 256,
        lamp.y - 488,
        1,
        halo(0, 0, 158, '#f18842', 0.44) +
          halo(0, 0, 58, '#ff973e', 0.93) +
          halo(0, 0, 26, '#ffe4a6') +
          oval(0, 0, 10, 17, '#fff3c3') +
          cut(0, -5, 1, -23, 6, '#fff7d3') +
          cut(-52, 1, 104, -2, 1.8, '#fff6cf'),
      ),
  );
}
// An irregular shoreline built from splitting a polyline, retaining the original bends.
export function split(points, amount, steps = 5) {
  let a = points;
  for (let j = 0; j < steps; j++) {
    const b = [a[0]];
    for (let i = 1; i < a.length; i++) {
      const [x, y] = a[i - 1],
        [u, v] = a[i],
        t = r(0.28, 0.72);
      b.push([x + (u - x) * t, y + (v - y) * t + r(-amount, amount)], a[i]);
    }
    a = b;
    amount *= 0.54;
  }
  return a;
}
export function bank(points, c, roughness, marks, shadow = ink) {
  const ridge = split(points, roughness);
  return (
    poly([...ridge, [ridge.at(-1)[0], 1220], [ridge[0][0], 1220]], c) +
    repeat(marks, () => {
      const [x, y] = pick(ridge);
      return cut(
        x,
        y + r(-3, 15),
        r(-190, -12),
        r(12, 96),
        r(1, 13),
        pick([shadow, shadow, paper]),
        r(0.1, 0.4),
      );
    })
  );
}
export function water(y, c, colors, center) {
  return (
    box(-10, y, 1940, 1210 - y, c) +
    repeat(3400, () => {
      const x = r(-30, 1950),
        depth = r(),
        v = y + depth ** 1.7 * 390;
      const backlit = r() > Math.abs(x - center) / 490;
      return cut(
        x,
        v,
        r(10, 180) * (0.3 + depth),
        r(-4, 4),
        r(0.8, 6) * (0.5 + depth),
        backlit ? paper : pick(colors),
        r(0.1, 0.6),
      );
    })
  );
}
export function reeds(x, y, size, c, count) {
  return repeat(count, () => {
    const h = r(0.15, 1) * size,
      dx = r(-h, h),
      u = x + r(-size, size);
    return (
      cut(u, y + r(-6, 5), dx, -h, r(2, 6), c) +
      (r() < 0.27 ? cut(u + dx * 0.7, y - h * 0.72, dx * 0.4, -h * 0.42, r(5, 10), c) : '')
    );
  });
}
