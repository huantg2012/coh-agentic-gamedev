import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAINTED_MATERIALS } from '@/generated/r100-materials';

// The paint stays in world space. Each spoke reads from the outside in,
// so the small arrows always lead back to the post, even from behind it.
function floorPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(1024, 1024);
  ctx.scale(160, 160);
  const shade = ctx.createRadialGradient(0, 0, .2, 0, 0, .54);
  shade.addColorStop(0, '#080604ec');
  shade.addColorStop(.4, '#08060470');
  shade.addColorStop(1, '#08060400');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  function ring(r: number, width: number, color: string) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ring(.34, .036, '#bd8b49');
  ring(.395, .012, '#e9b568');
  ring(5.08, .028, '#bb85479a');
  for (let m = 1; m <= 5; m++) {
    ring(m, .015, '#edc99273');
    ctx.fillStyle = '#ffe4adcc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px monospace';
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) {
        ctx.save();
        ctx.scale(1 / 160, 1 / 160);
        ctx.fillText(m + ' m', 0, m * 160 + 25);
        ctx.restore();
      }
      for (let j = 0; j < 4; j++) {
        const w = j === 0 ? .16 : j === 2 ? .1 : .06;
        ctx.fillRect(-w / 2, m - .25 * j - .01, w, .02);
      }
      ctx.beginPath();
      ctx.moveTo(0, m - .15);
      ctx.lineTo(-.055, m - .06);
      ctx.lineTo(.055, m - .06);
      ctx.fill();
      ctx.rotate(Math.PI / 4);
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function practiceRoom() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x151d22);
  scene.fog = new T.FogExp2(0x23323a, .047);
  const key = new T.SpotLight(0xffdfb4, 84, 11, .8, .84);
  key.position.set(-1.5, 4.6, 1.9);
  key.target.position.set(0, .8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(768, 768);
  key.shadow.normalBias = .004;
  key.shadow.bias = -.00015;
  key.shadow.intensity = .83;
  const rim = new T.DirectionalLight(0x9bdfff, 2.35);
  rim.position.set(3, 2, -4);
  scene.add(key, key.target, rim, new T.HemisphereLight(0xd7e9ff, 0xffcca1, 1.52));

  // Share the slate's intact skin, leaving the fractured part of the atlas
  // out of the finished surfaces. Vary the sample per course of masonry.
  const slab = PAINTED_MATERIALS.find(m => m.family === 'folded-slab')!.solid;
  const stone = new T.TextureLoader().load(import.meta.env.BASE_URL + slab.source.slice(1));
  stone.colorSpace = T.SRGBColorSpace;
  stone.anisotropy = 4;
  const masonry = new T.MeshStandardMaterial({ map: stone, vertexColors: true, roughness: .84, emissive: 0x0d141a });
  const iron = new T.MeshStandardMaterial({ vertexColors: true, roughness: .61, metalness: .36 });
  const glass = new T.MeshBasicMaterial({ vertexColors: true });
  const spill = new T.MeshBasicMaterial({
    blending: T.AdditiveBlending, vertexColors: true, transparent: true, depthWrite: false, fog: false,
  });
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  const meshes: T.Mesh[] = [];
  function add(geometry: T.BufferGeometry, material: T.Material) {
    const mesh = new T.Mesh(geometry, material);
    scene.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  let yaw = 0;
  function batch(material: T.Material, geometry: T.BufferGeometry) {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material)!.push(geometry.rotateY(yaw));
  }
  // Bake the wall lamps' soft falloff into a single pass. Keep the lighting
  // budget for the moving dummy and the cast shadow under it.
  function lampGlow(x: number, color: number) {
    const plane = new T.PlaneGeometry(3.9, 4.2, 24, 24);
    const p = plane.getAttribute('position');
    const tint = new T.Color(color);
    const colors = new T.BufferAttribute(new Float32Array(p.count * 4), 4);
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), Math.max(0, Math.abs(p.getY(i)) - .24));
      colors.setXYZW(i, tint.r, tint.g, tint.b, .42 * Math.exp(-2.7 * r));
    }
    plane.setAttribute('color', colors);
    batch(spill, plane.translate(x, 2.17, -6.36));
  }
  function block(material: T.Material, color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number, tilt = 0) {
    const g = new T.BoxGeometry(width, height, depth);
    g.rotateZ(tilt).translate(x, y, z);
    const uv = g.getAttribute('uv');
    const tint = new T.Color(color);
    const colors = new T.BufferAttribute(new Float32Array(uv.count * 3), 3);
    const { skin } = slab.regions;
    const u = .64 + .35 * Math.sin(19 * x + z);
    const v = .51 + .12 * Math.cos(17 * y + x);
    for (let i = 0; i < uv.count; i++) {
      colors.setXYZ(i, tint.r, tint.g, tint.b);
      uv.setXY(i, skin.x + skin.width * (1 - u + u * uv.getX(i)),
        skin.y + skin.height * (1 - v + v * uv.getY(i)));
    }
    g.setAttribute('color', colors);
    batch(material, g);
  }
  const steel = 0x2c3539, dark = 0x171b1d, brass = 0x9d713d;
  block(iron, dark, 0, -.09, 0, 15, .1, 15);
  for (let row = -7; row < 7; row++) {
    for (let i = -4; i < 4; i++) {
      block(masonry, (row + i) % 3 ? 0xc4c1bc : 0xb7b4ac, 2 * i + 1 + (row % 2), -.03, row + .5, 1.991, .06, .992);
    }
  }
  const paint = floorPaint();
  const inlay = new T.MeshBasicMaterial({ map: paint, transparent: true, depthWrite: false });
  add(new T.PlaneGeometry(12.8, 12.8).rotateX(-Math.PI / 2), inlay).position.y = .002;

  // Four braced bays. The amber pair marks the dummy's front. Keep the
  // sightline behind its head clear of glowing strips and crossbars.
  block(iron, dark, 0, 5.15, 0, 14, .3, 14);
  for (const x of [-5, -2, 2, 5]) block(iron, steel, x, 4.83, 0, .24, .36, 14);
  for (let side = 0; side < 4; side++) {
    yaw = side * Math.PI / 2;
    const lamp = [0xffcd87, 0x90c5ce, 0xde906f, 0x90c5ce][side]!;
    block(iron, dark, 0, 2.5, -7.1, 14, 5, .2);
    for (let x = -6; x <= 6; x += 2) {
      for (let h = 0; h < 4; h++) block(masonry, 0xbacfda, x, .625 + h * 1.25, -6.97, 1.98, 1.23, .14);
    }
    for (const y of [.18, 3.71, 4.84]) block(iron, steel, 0, y, -6.86, 14, .3, .3);
    block(iron, brass, 0, .34, -6.69, 14, .022, .04);
    for (const sign of [-1, 1]) {
      for (const x of [2.48 * sign, 6.67 * sign]) {
        block(iron, steel, x, 2.5, -6.74, .38, 5, .39);
        block(iron, dark, x, .39, -6.69, .57, .78, .56);
        for (const y of [.78, 3.16]) block(iron, brass, x, y, -6.69, .6, .065, .59);
        block(iron, steel, x - .64 * sign, 3.91, -6.74, .24, 2.05, .25, sign * .76);
      }
      const x = 2.48 * sign;
      block(iron, dark, x, 2.17, -6.53, .27, .92, .19);
      block(glass, lamp, x, 2.17, -6.42, .104, .64, .065);
      for (const y of [1.84, 2.5]) block(iron, brass, x, y, -6.43, .23, .075, .16);
      lampGlow(x, lamp);
      for (let i = 0; i < 5; i++) {
        block(glass, side % 2 ? 0x527680 : 0x826444, (3.2 + .69 * i) * sign, 4.24, -6.875, .59, .68, .04);
      }
    }
  }
  for (const [material, pieces] of batches) {
    const mesh = add(mergeGeometries(pieces), material);
    mesh.receiveShadow = material === masonry;
    for (const piece of pieces) piece.dispose();
  }
  function dispose() {
    key.shadow.dispose();
    for (const mesh of meshes) mesh.geometry.dispose();
    for (const mat of [masonry, iron, glass, spill, inlay]) mat.dispose();
    stone.dispose();
    paint.dispose();
    scene.clear();
  }
  return { scene, dispose };
}
