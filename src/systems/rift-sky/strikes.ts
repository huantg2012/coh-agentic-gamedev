import * as T from 'three';
import { floorHeight, validSurfaceLayer, type RiftSurface } from '@/generation/world-study/rift-surface';
import type { TitanHunt, TitanStrike } from '../titan-hunt';
import { grain } from '../crystal/patina';
import { breakingTide, spray } from './breakers';
import { Sculpture, patina } from './sculpture';

/** PlaneGeometry faces +Z. Rotate it down, then turn around world Y; only
 * the original Z coordinate changes, so reprojecting a moving shade is safe. */
export function drapePlane(
  g: T.PlaneGeometry, terrain: RiftSurface, x: number, z: number, yaw: number, layer = 0, base = 0,
) {
  const p = g.getAttribute('position'), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i);
    p.setZ(i, floorHeight(terrain, x + c * a - s * b, z - s * a - c * b, layer) - base);
  }
  p.needsUpdate = true;
  g.computeBoundingSphere();
}

/** Keep the edge in world units.
 * Ground, rising debris and impact all retain the locked yaw, even if the
 * player subsequently spins the camera. */
export function strikeMark(scene: T.Scene, hunt: TitanHunt, index: number, terrain?: RiftSurface) {
  const { kind, radius: r, inner } = hunt.rules;
  const line = kind === 'stag',
    kiln = kind === 'kiln';
  const tint = line ? 0xc497ff : kiln ? 0xff631e : 0x43c9ff;
  const root = new T.Group();
  root.name = '巨兽 · 落点 ' + index;
  root.visible = false;
  scene.add(root);
  const clock = new T.Uniform(0),
    wind = new T.Uniform(0);
  // One small world-space visibility texture per lock. The same sight
  // rule clips the ground light and resolves damage behind solid cover.
  const width = (line ? 8 : 2) * r + 15,
    height = 2 * r + 15;
  const cols = Math.ceil(width / 2),
    rows = Math.ceil(height / 2);
  // The moving wave samples local height at each live crest. Pack it next
  // to the exposure to reuse both the projection and the texture lookup.
  const waves = !!terrain && kind === 'whale';
  const channels = waves ? 4 : 1;
  const pixels = new Uint8Array(cols * rows * channels);
  const shadow = new T.DataTexture(pixels, cols, rows, waves ? T.RGBAFormat : T.RedFormat);
  shadow.minFilter = shadow.magFilter = T.LinearFilter;
  let previous: TitanStrike | undefined;
  function light(mark: TitanStrike) {
    const c = Math.cos(mark.yaw),
      s = Math.sin(mark.yaw),
      p = { x: 0, y: 0 };
    for (let y = 0; y < rows; y++) {
      const z = (0.5 - (y + 0.5) / rows) * height;
      for (let x = 0; x < cols; x++) {
        const u = ((x + 0.5) / cols - 0.5) * width;
        p.x = mark.x + c * u - s * z;
        p.y = mark.y + s * u + c * z;
        const i = (y * cols + x) * channels;
        const upstairs = terrain && mark.layer === 1;
        pixels[i] = (!upstairs || validSurfaceLayer(terrain, p, 1)) && hunt.exposed(mark, p) ? 255 : 0;
        if (waves) {
          const offset = floorHeight(terrain, p.x, p.y, mark.layer) - root.position.y;
          const level = T.MathUtils.clamp(Math.round(offset * 32) + 32768, 0, 65535);
          pixels[i + 1] = level >> 8;
          pixels[i + 2] = level & 255;
          pixels[i + 3] = 255;
        }
      }
    }
    shadow.needsUpdate = true;
    previous = mark;
  }
  const field = new T.ShaderMaterial({
    uniforms: {
      clock,
      wind,
      exposureMap: { value: shadow },
      colour: { value: new T.Color(tint) },
      radius: { value: r },
      inner: { value: inner },
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
   varying vec2 p,vUv;
   void main(){vUv=uv;p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
    fragmentShader:
      grain +
      `
   varying vec2 p,vUv;
   uniform sampler2D exposureMap;
   uniform vec3 colour;
   uniform float clock,wind,radius,inner;
   void main(){
    float d=length(p);
    float edge=${line ? 'max(abs(p.x)-radius*4.,abs(p.y)-radius)' : kiln ? 'd-radius' : 'max(d-radius,inner-d)'};
    if(edge>7.||texture2D(exposureMap,vUv).r<.5)discard;
    vec2 q=${line ? 'p' : 'vec2(atan(p.x,p.y)*28.,d)'};
    float swirl=noise2(.09*q+vec2(clock*.00057,wind));
    float crack=noise2(q*vec2(.21,.31)+swirl*2.3);
    float rim=1.-smoothstep(.28,1.15,abs(edge));
    float fade=exp(-abs(edge)*.26);
    float dash=smoothstep(.22,.33,fract(q.x*.104))*(1.-smoothstep(.32,.96,abs(edge+3.)));
    float wave=pow(.5+.5*sin(edge*.46-clock*.005+swirl*1.2),6.);
    float lace=smoothstep(.44,.9,crack+swirl*.23);
    float beat=.78+.22*cos(.008*clock);
    float fill=(1.-step(.0,edge))*(.055+(.21+.21*wind)*lace+wave*.26);
    float flash=clock<0.?0.:exp(-clock*.007);
    vec3 c=(colour*(fill+fade*.41+dash*.26)*beat+rim*(colour+vec3(.38)))*(1.+flash*2.);
    gl_FragColor=vec4(c,(.67+.32*wind)*(1.-smoothstep(150.,930.,clock)));
   }`,
  });
  field.addEventListener('dispose', () => shadow.dispose());
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height,
    terrain ? Math.ceil(width / 4) : 1, terrain ? Math.ceil(height / 4) : 1), field);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.94;
  mesh.renderOrder = 6;
  root.add(mesh);
  const burst = new Sculpture(8491 + index);
  const { surface, pulse } = patina(tint, 0x1e2532, 0.005);
  const count = line ? 82 : 0;
  for (let i = 0; i < count; i++) {
    const x = (burst.rand() * 2 - 1) * 4 * r;
    const z = (burst.rand() - 0.5) * 1.93 * r;
    const h = 8 + burst.rand() * 42;
    const tilt = burst.rand() * 13 - 4;
    burst.sweep(
      [
        [x, 0, z, 2.3],
        [x + 1, h * 0.71, z + 2, 1.31],
        [x + tilt, h, z + 3, 0],
      ],
      i % 3 ? 0x7367b4 : 0x382d56,
      5,
      i % 3 ? 0.19 : 0,
    );
    burst.rod([x + 1, 1, z + 1], [x + tilt, h, z + 3], 0.21, 0xdab4ff, 0.71, 0.03, 4);
  }
  const impact = line ? burst.mesh(root, surface, '冠鹿 · 晶刺') : undefined;
  const particles: T.Mesh[] = [
    spray(root, hunt.rules, clock, shadow, 317 + index, true),
    spray(root, hunt.rules, clock, shadow, 319 + index, false),
  ];
  if (kind === 'whale') particles.push(breakingTide(root, hunt.rules, clock, shadow, waves));
  const spikes = impact?.geometry.getAttribute('position');
  const levels = terrain && spikes && new Float32Array(spikes.count);
  const profile = levels && spikes && Float32Array.from(levels, (_, i) => spikes.getY(i));
  function project(mark: TitanStrike) {
    root.position.set(mark.x, floorHeight(terrain, mark.x, mark.y, mark.layer), mark.y);
    root.rotation.y = -mark.yaw;
    light(mark);
    if (!terrain) return;
    drapePlane(mesh.geometry, terrain, mark.x, mark.y, -mark.yaw, mark.layer, root.position.y);
    const c = Math.cos(mark.yaw), s = Math.sin(mark.yaw);
    const offset = (x: number, z: number) => floorHeight(terrain,
      mark.x + c * x - s * z, mark.y + s * x + c * z, mark.layer) - root.position.y;
    if (levels && spikes) {
      for (let i = 0; i < spikes.count; i++) levels[i] = offset(spikes.getX(i), spikes.getZ(i));
    }
    for (const part of particles) {
      const src = part.geometry.getAttribute('startPoint');
      if (!src) continue;
      for (let i = 0; i < src.count; i++) src.setY(i, 1 + offset(src.getX(i), src.getZ(i)));
      src.needsUpdate = true;
    }
  }
  let shell: T.Mesh | undefined;
  if (kiln) {
    const coal = new Sculpture(104 + index);
    coal.oval([0, 0, 0], [10, 12, 10], 0xff4702, 1.46);
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996;
      coal.brick(
        [9 * Math.cos(a), coal.rand() * 18 - 9, 9 * Math.sin(a)],
        [5, 8, 6],
        a,
        i % 2 ? 0x36231c : 0x60291f,
        0.17,
        a,
      );
    }
    coal.sweep(
      [
        [0, 0, 0, 7],
        [0, 18, 0, 4],
        [0, 54, 0, 0],
      ],
      0xff8d32,
      5,
      2.2,
    );
    shell = coal.mesh(root, surface, '巨像 · 炉渣');
  }
  return (mark: TitanStrike | undefined, ms: number) => {
    root.visible = !!mark && ms < mark.dueMs + 950;
    if (!mark || !root.visible) return;
    if (previous !== mark) project(mark);
    const dt = ms - mark.dueMs;
    clock.value = dt;
    wind.value = Math.max(0, 1 + Math.min(0, dt) / hunt.rules.windupMs);
    for (const part of particles) part.visible = dt >= 0;
    const u = Math.max(0, dt) / 950;
    pulse.value = dt < 0 ? 0.2 : Math.exp(-u * 6) * 0.5;
    if (impact) {
      impact.visible = dt >= 0;
      const growth = Math.max(0.001, Math.sin(Math.PI * Math.sqrt(u)) * (1 - u * 0.52));
      if (levels && profile && spikes) {
        if (impact.visible) {
          // Grow relative to each root. Scaling the entire mesh would
          // collapse the terrain offset at the start and end of a strike.
          for (let i = 0; i < spikes.count; i++) spikes.setY(i, levels[i]! + profile[i]! * growth);
          spikes.needsUpdate = true;
          impact.geometry.computeBoundingSphere();
        }
      } else impact.scale.y = growth;
    }
    if (shell) {
      shell.visible = dt < 0 && dt > -690;
      shell.position.y = 9 + 235 * (1 - (1 + dt / 690) ** 2);
      shell.rotation.y = ms * 0.006;
    }
  };
}
