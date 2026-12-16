import * as T from 'three';
import { Clay, TAU } from '../cinder/craft';
import { randomStream } from '../crystal/forest';

// A spindle-shaped fish with a dark back, a fine silver line on either
// flank and a forked tail. Its local +X axis points along the current.
function sprat() {
  const fish = new Clay();
  const sections = [
    [0.53, 0.003],
    [0.38, 0.063],
    [0.19, 0.083],
    [-0.025, 0.069],
    [-0.188, 0.047],
    [-0.33, 0.018],
    [-0.36, 0.016],
  ] as const;
  const ink = [0x163138, 0x17353a, 0xccede7, 0x6c968c, 0x274249, 0x6c968c, 0xccede7, 0x17353a];
  const ring = ink.length;
  for (const [k, [x, h]] of sections.entries()) {
    for (let i = 0; i < ring; i++) {
      const a = (i * TAU) / ring;
      const index = fish.point([x, h * Math.cos(a), h * 0.73 * Math.sin(a)], ink[i]!);
      const next = index + (i + 1 === ring ? 1 - ring : 1);
      if (k) fish.face(index - ring, next - ring, next, index);
    }
  }
  for (const s of [-1, 1]) {
    fish.quad(
      [-0.32, 0, 0],
      [-0.32, 0.018 * s, 0],
      [-0.56, 0.137 * s, 0.012],
      [-0.448, 0, 0],
      0x748f86,
      0x1b3339,
    );
    fish.quad(
      [0.225, -0.025, s * 0.036],
      [0.154, -0.026, s * 0.049],
      [-0.04, -0.067, s * 0.178],
      [0.027, -0.045, s * 0.089],
      0xc3ded7,
      0x283838,
    );
  }
  fish.quad([0.017, 0.068, 0], [-0.059, 0.14, 0], [-0.098, 0.135, 0], [-0.16, 0.048, 0], 0x285153);
  return fish.geometry();
}

// Two narrow runs high above the masts. Each fish follows the tangent of
// its own orbit. Its tail beats from side to side as it banks into the turn.
export function shoals(seed: number, time: T.Uniform<number>, ship: T.Vector3, wreck: T.Vector3) {
  const r = randomStream(seed ^ 0xa37eaa);
  const fish = sprat();
  const g = new T.InstancedBufferGeometry();
  g.setIndex(fish.index);
  for (const name of ['position', 'color']) g.setAttribute(name, fish.getAttribute(name));
  const centre = [],
    route = [];
  for (const [i, p] of [ship, wreck].entries()) {
    const count = i ? 39 : 25;
    for (let k = 0; k < count; k++) {
      const u = k / count;
      const scatter = 32 + 71 * Math.sin(u * Math.PI);
      centre.push(
        p.x + 91,
        513 + u * 68 + 22 * Math.sin(u * 6.1) + scatter * (r() - 0.5),
        p.z + (i ? -69 : 177),
        i === 0 ? 0.053 : 0.061,
      );
      route.push(
        333 + (r() - 0.5) * scatter * 1.3,
        1.82 * (u - 0.5) + 0.177 * r() - 0.47,
        33 + 32 * r(),
        TAU * r(),
      );
    }
  }
  g.instanceCount = route.length / 4;
  g.setAttribute('centre', new T.InstancedBufferAttribute(new Float32Array(centre), 4));
  g.setAttribute('route', new T.InstancedBufferAttribute(new Float32Array(route), 4));
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: { seconds: time },
    vertexShader: /*glsl*/ `
      attribute vec4 centre,route;
      uniform float seconds;
      varying vec4 gleam;
      void main(){
        float angle=centre.w*seconds+route.y;
        vec3 radius=vec3(cos(angle),0.,sin(angle));
        vec3 forward=vec3(-radius.z,0.,radius.x);
        vec3 up=vec3(0.,1.,0.);
        float bank=.75*sin(seconds*.82+route.w)+.48*sin(angle*6.);
        float kick=sin(4.83*seconds+route.w+5.4*position.x);
        vec3 p=position;
        p.z+=.15*kick*pow(max(0.,.5-p.x),2.);
        vec3 offset=forward*p.x+up*(p.y*cos(bank)-p.z*sin(bank))
          +radius*(p.y*sin(bank)+p.z*cos(bank));
        vec3 at=centre.xyz+radius*route.x+up*(sin(seconds*.61+route.w)*4.+21.*sin(angle*3.));
        vec3 world=at+offset*route.z;
        float light=pow(max(.0,cos(bank*4.+route.w+angle*3.)),6.);
        float depth=distance(cameraPosition,at);
        gleam=vec4(color*(.24+light*1.66)+vec3(.021,.054,.053),.79*(1.-smoothstep(830.,1470.,depth)));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `varying vec4 gleam;void main(){gl_FragColor=gleam;}`,
  });
  m.forceSinglePass = true;
  const net = new T.Mesh(g, m);
  net.frustumCulled = false;
  net.renderOrder = -8;
  net.name = 'basin/sprats';
  return net;
}
