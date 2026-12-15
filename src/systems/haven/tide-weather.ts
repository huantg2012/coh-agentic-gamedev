import * as T from 'three';
import { type Foundry, type XYZ, seed } from './forge';

// Both cameras see the same wind. All particles stay in the world depth buffer's
// test, with no independent timers or camera overlay when the pump is paused.
export function saltWind(scene: T.Group, f: Foundry, clock: { value: number }) {
  const random = seed(418);
  const puffs: number[] = [],
    life: number[] = [],
    corners: number[] = [],
    indices: number[] = [];
  const source = (origin: XYZ, count: number, steam = false) => {
    for (let i = 0; i < count; i++) {
      const offset = puffs.length / 3;
      const phase = (i + random() * 0.8) / count,
        speed = 0.14 + random() * 0.109;
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        puffs.push(...origin);
        life.push(phase, speed, steam ? 1 : 0);
        corners.push(u, v);
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
    }
  };
  // At the sea wall spray skims the parapet. Steam leaves the bent stack in faint pulses.
  source([-5.68, 0.23, -2.64], 6);
  source([-0.68, 0.16, -5.39], 7);
  source([10.63, 2.77, -1.89], 4);
  source([13.73, 8.55, -8.12], 13, true);
  const sheets = new T.BufferGeometry();
  sheets.setAttribute('position', new T.Float32BufferAttribute(puffs, 3));
  sheets.setAttribute('life', new T.Float32BufferAttribute(life, 3));
  sheets.setAttribute('uv', new T.Float32BufferAttribute(corners, 2));
  sheets.setIndex(indices);
  const mist = new T.Mesh(
    sheets,
    new T.ShaderMaterial({
      uniforms: { time: clock, grain: { value: f.noise } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float time;
      attribute vec3 life;
      varying vec4 field;
      varying float density;
      void main(){
        float t=fract(life.x+time*life.y);
        vec3 drift=vec3(4.2*t,.11*sin(t*6.28),t*(.7+sin(life.x*87.)));
        vec3 steam=vec3(3.3*t*t,3.32*t-.6*t*t,.3*sin(8.*t));
        vec3 center=position+mix(drift,steam,life.z);
        vec4 eye=modelViewMatrix*vec4(center,1.);
        vec2 scale=mix(vec2(3.2, .67)*(.7+t),vec2(.49+2.9*t),life.z);
        eye.xy+=(uv-.5)*scale;
        field=vec4(uv-.5,life.x,t);
        density=4.*t*(1.-t)*smoothstep(1.,4.,-eye.z)*mix(.135,.29,life.z);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      uniform sampler2D grain;
      varying vec4 field;
      varying float density;
      void main(){
        vec2 q=field.xy*.37+vec2(field.z,field.w*-.14);
        float n=texture2D(grain,q+texture2D(grain,q*1.9).r*.07).r;
        float rim=1.-smoothstep(.12,.5,length(field.xy));
        gl_FragColor=vec4(.238,.303,.324,rim*density*smoothstep(.23,.84,n));
      }`,
    }),
  );
  mist.frustumCulled = false;
  mist.renderOrder = 6;
  scene.add(mist);
  const drops: number[] = [],
    tip: number[] = [];
  for (let i = 0; i < 1380; i++) {
    const start = [random() * 27 - 10, random(), random() * 21 - 11];
    drops.push(...start, ...start);
    tip.push(0, 1);
  }
  const rain = new T.BufferGeometry();
  rain.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
  rain.setAttribute('tip', new T.Float32BufferAttribute(tip, 1));
  const streaks = new T.LineSegments(
    rain,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: clock },
      vertexShader: `
      uniform float time;
      attribute float tip;
      varying float opacity;
      void main(){
        float t=fract(position.y+time*(.78+position.y*.32));
        vec3 p=vec3(position.x+3.4*t,10.-11.*t,position.z+.87*t);
        p+=vec3(.038,-.11,.009)*tip;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float gust=.58+.32*sin(.33*p.x-time*1.64)+.1*cos(p.z*.4+time);
        opacity=.14*gust*mix(.06,1.,tip)*smoothstep(.7,2.4,-eye.z)*(1.-smoothstep(9.,25.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){gl_FragColor=vec4(.35,.43,.48,opacity);}
    `,
    }),
  );
  streaks.frustumCulled = false;
  streaks.renderOrder = 7;
  scene.add(streaks);
}
