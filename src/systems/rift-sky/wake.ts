import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import { grain } from '../crystal/patina';

/** Spindrift leaves the baleen, ash rises from the grate, dust falls
 * from antler tips. Large plumes and sharp motes share a single draw.
 * Anchor the cloud to the animal's bones, then let it drift vertically
 * in world space, so turns and pauses never drag a veil across the lens. */
export function wake(group: T.Group, kind: TitanRules['kind'], pulse: T.Uniform<number>) {
  const kiln = kind === 'kiln',
    whale = kind === 'whale',
    clock = new T.Uniform(0);
  let seed = 59183;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const position: number[] = [],
    uv: number[] = [],
    flow: number[] = [];
  for (let i = 0; i < 185; i++) {
    const cloud = i < 28,
      side = i % 2 ? 1 : -1;
    let x, y, z;
    if (kiln) {
      x = (rand() - 0.5) * (cloud ? 10 : 24);
      y = (cloud ? 43 : -22) + rand() * 8;
      z = cloud ? 6 + rand() * 7 : 34 + rand() * 6;
    } else if (whale) {
      z = rand() * 114 - 44;
      x = side * (6 + 14 * Math.cos((z - 13) * 0.023)) * rand();
      y = cloud ? -18 : -22;
    } else {
      x = side * (13 + rand() * 24);
      y = (cloud ? 21 : 25) + Math.abs(x) * 0.31;
      z = -42 + rand() * 85;
    }
    const phase = rand(),
      rate = (0.32 + rand() * 0.35) * (cloud ? 0.63 : 1);
    const scale = cloud ? 12 + rand() * 12 : 0.19 + rand() * 0.53;
    const drift = rand() - 0.5;
    for (const j of [0, 1, 2, 2, 3, 0]) {
      position.push(x, y, z);
      uv.push(j === 1 || j === 2 ? 1 : -1, j >= 2 ? 1 : -1);
      flow.push(phase, rate, scale, drift);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow, 4));
  const material = new T.ShaderMaterial({
    uniforms: { clock, pulse, light: { value: new T.Color(whale ? 0x69dbfc : kiln ? 0xff762d : 0xe2ceff) } },
    depthWrite: false,
    transparent: true,
    premultipliedAlpha: true,
    vertexShader: `
    uniform float clock,pulse;
    attribute vec4 flow;
    varying vec4 motion;
    varying vec2 at;
    void main(){
     float t=fract(clock*flow.y+flow.x);
     float veil=step(2.,flow.z);
     float spin=6.283*flow.x+clock*1.13;
     vec4 p=modelViewMatrix*vec4(position,1.);
     float up=${kiln ? '1.' : '-1.'};
     float dist=${kiln ? 't*(54.+flow.w*25.)' : 't*t*(48.+flow.w*24.)'};
     vec3 delta=vec3(flow.w*dist*.69+sin(spin+t*4.)*3.*t,up*dist,flow.w*dist*.42);
     p.xyz+=mat3(viewMatrix)*delta;
     float size=flow.z*mix(1.,.8+t,veil);
     vec2 q=uv;
     q.y*=mix(${whale ? '2.4+t*4.' : kiln ? '1.7' : '2.1'},.76,veil);
     float a=mix(spin*${whale ? '.03' : '1.'},flow.x+flow.w*t,veil);
     p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q*size;
     gl_Position=projectionMatrix*p;
     motion=vec4(t,veil,flow.x,smoothstep(-620.,-175.,p.z)*smoothstep(20.,92.,-p.z));
     at=uv;
    }`,
    fragmentShader:
      grain +
      `
    uniform float pulse;
    uniform vec3 light;
    varying vec4 motion;
    varying vec2 at;
    void main(){
     float age=motion.x;
     float opacity=smoothstep(.0,.14,age)*(1.-smoothstep(.41,1.,age))*motion.w;
     vec3 c;
     float a;
     if(motion.y>.5){
       vec2 p=at*2.7+motion.z*63.+vec2(age,age*2.);
       float billow=noise2(p+1.6*noise2(p*2.3))+noise2(p*6.)*.28;
       a=opacity*(1.-smoothstep(.04,.97,dot(at,at)))*smoothstep(.4,.92,billow)*.28;
       c=${kiln ? 'vec3(.039,.022,.02)+light*(.33+pulse)*pow(1.-age,3.)' : 'light*(.29+.22*billow+.08*pulse)'};
     }else{
       float d=abs(at.x)+abs(at.y)*.74;
       a=opacity*(1.-smoothstep(.17,1.,d));
       c=light*(.58+motion.z+1.8*pulse);
     }
     gl_FragColor=vec4(a*c,a);
    }`,
  });
  const dust = new T.Mesh(geometry, material);
  dust.name = '巨兽 · 余流';
  dust.renderOrder = 2;
  // Quads drift up to a full body length away from their emitter.
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 105;
  group.add(dust);
  return (seconds: number) => {
    clock.value = seconds;
  };
}
