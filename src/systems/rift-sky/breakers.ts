import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import { grain } from '../crystal/patina';
import { Sculpture } from './sculpture';

// Two breaking fronts separate, curl and fall back into the ring. Both
// are built around the locked centre, including the safe inner shore.
export function breakingTide(
  parent: T.Group,
  rules: TitanRules,
  clock: T.Uniform<number>,
  shadow: T.DataTexture,
  terrain = false,
) {
  const geometry = new T.BufferGeometry(),
    positions: number[] = [],
    indices: number[] = [];
  const slices = 176,
    rows = 12;
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= slices; i++) {
      const a = (i * Math.PI * 2) / slices;
      for (let j = 0; j <= rows; j++) {
        const k = positions.length / 3;
        positions.push(Math.cos(a), sign * (0.01 + j / rows), Math.sin(a));
        if (i < slices && j < rows) indices.push(k, k + 1, k + rows + 1, k + 1, k + rows + 2, k + rows + 1);
      }
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      clock,
      radius: { value: rules.radius },
      inner: { value: rules.inner },
      exposureMap: { value: shadow },
    },
    vertexShader:
      grain +
      `
      uniform float clock,radius,inner;
      uniform sampler2D exposureMap;
      varying vec3 point;
      varying vec4 motion;
      void main(){
        float age=clamp(clock*.001,0.,1.);
        float dir=sign(position.y),lift=abs(position.y)-.01;
        vec2 axis=position.xz;
        float crest=noise2(axis*8.+dir+age);
        float chop=noise2(axis*21.+crest+vec2(7.,dir));
        float edge=dir>0.?radius:inner;
        float front=edge-dir*(12.-14.*sqrt(age)+chop*4.);
        float curl=lift*lift*(4.+26.*age)*dir;
        float t=clamp(age*(1.22+.35*chop),0.,1.);
        float h=(.63+.37*dir*.4)*(18.+28.*crest+21.*chop)*sin(3.14159*pow(t,.7));
        vec2 xz=axis*(front+curl+lift*3.*crest);
        point=vec3(xz.x,-.83+lift*h,xz.y);
        motion=vec4(lift,age,crest,chop);
        vec3 projected=point;
        ${terrain ? `
        vec2 uv=.5+vec2(point.x,-point.z)/(2.*radius+15.);
        vec2 packedLevel=texture2D(exposureMap,uv).gb;
        projected.y+=dot(packedLevel,vec2(256.,1.))*(255./32.)-1024.;` : ''}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(projected,1.);
      }`,
    fragmentShader:
      grain +
      `
      uniform sampler2D exposureMap;
      uniform float radius;
      varying vec3 point;
      varying vec4 motion;
      void main(){
        vec2 uv=.5+vec2(point.x,-point.z)/(2.*radius+15.);
        if(texture2D(exposureMap,uv).r<.5)discard;
        vec2 q=vec2(point.x*.57-point.z*.46+point.y*.12,point.y*.31-motion.y*6.);
        float swash=noise2(q*.48+motion.w);
        float foam=noise2(q*1.89+swash*2.6);
        float lace=noise2(q*4.33+foam*2.);
        float fray=.62*swash+.33*foam+.19*lace;
        float water=1.-smoothstep(.45+fray*.64,.56+fray*.7,motion.x);
        float cap=smoothstep(.51,.86,abs(motion.x-.22)+.32*foam+.28*lace-.04*swash);
        vec3 deep=mix(vec3(.012,.069,.12),vec3(.087,.51,.6),swash);
        vec3 rgb=mix(deep,vec3(.59,.97,1.15),cap*fray);
        float alpha=(.12+.64*fray+.31*cap)*water*(1.-smoothstep(.25,.8,motion.y));
        gl_FragColor=vec4(rgb,alpha*smoothstep(4.,20.,1./gl_FragCoord.w));
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.name = '负舟鲸 · 碎浪';
  parent.add(mesh);
  return mesh;
}

/** Launch spindrift, sparks, ash or crystalline fragments. Every particle
 * has its own flight time and rides a ballistic path, including on reload.
 * A single batch per layer keeps the volley independent of particle count. */
export function spray(
  parent: T.Group,
  rules: TitanRules,
  clock: T.Uniform<number>,
  shadow: T.DataTexture,
  seed: number,
  smoke: boolean,
) {
  const line = rules.kind === 'stag',
    kiln = rules.kind === 'kiln',
    water = rules.kind === 'whale';
  const rng = new Sculpture(seed + (smoke ? 1903 : 0));
  const samples = smoke ? 49 : water ? 643 : kiln ? 256 : 186;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const start: number[] = [],
    launch: number[] = [],
    turn: number[] = [];
  for (let i = 0; i < samples; i++) {
    const a = i * 2.39996;
    const r = rules.radius * (kiln ? 0.1 + 0.71 * rng.rand() : 0.72 + 0.28 * rng.rand());
    const radius = water && i % 3 === 0 ? rules.inner + 12 * rng.rand() : r;
    const x = line ? (rng.rand() - 0.5) * rules.radius * 7.98 : Math.cos(a) * radius;
    const z = line ? (rng.rand() - 0.5) * rules.radius * 1.95 : Math.sin(a) * radius;
    const dir = line ? rng.rand() * 6.28 : a + 0.5 - rng.rand();
    const v = (smoke ? 11 : water ? 24 : kiln ? 70 : 51) * (0.19 + rng.rand());
    const size = (smoke ? 12 : water ? 0.53 : kiln ? 0.51 : 0.63) * (0.23 + rng.rand() ** 2);
    const rise = smoke ? 13 + 31 * rng.rand() : 58 + 149 * rng.rand();
    start.push(x, 1, z, rng.rand() * (smoke ? 0.19 : 0.092));
    launch.push(Math.cos(dir) * v, rise, Math.sin(dir) * v, size);
    turn.push(a, rng.rand(), rng.rand(), rng.rand());
  }
  geometry.setAttribute('startPoint', new T.InstancedBufferAttribute(new Float32Array(start), 4));
  geometry.setAttribute('flight', new T.InstancedBufferAttribute(new Float32Array(launch), 4));
  geometry.setAttribute('turn', new T.InstancedBufferAttribute(new Float32Array(turn), 4));
  geometry.instanceCount = samples;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: smoke ? T.NormalBlending : T.AdditiveBlending,
    uniforms: {
      clock,
      exposureMap: { value: shadow },
      span: { value: new T.Vector2((line ? 8 : 2) * rules.radius + 15, rules.radius * 2 + 15) },
    },
    vertexShader: `
      uniform float clock;
      uniform vec2 span;
      attribute vec4 startPoint,flight,turn;
      varying vec2 stamp,origin;
      varying vec3 intensity;
      void main(){
        float t=max(0.,clock*.001-startPoint.w);
        float gravity=${smoke ? '7.' : '207.'};
        vec3 p=startPoint.xyz+flight.xyz*t;
        p.y-=gravity*t*t;
        vec4 centre=modelViewMatrix*vec4(p,1.);
        vec2 axis=normalize((modelViewMatrix*vec4(flight.xyz-vec3(0.,gravity*2.*t,0.),0.)).xy+vec2(.0001));
        float r=turn.x+(turn.w-.5)*t*3.;
        vec2 right=${smoke ? 'vec2(cos(r),sin(r))' : 'vec2(axis.y,-axis.x)'};
        float width=flight.w*${smoke ? '(1.+t*2.4)' : '1.'};
        float stretch=${smoke ? '1.' : line ? '2.8' : kiln ? '2.+turn.z*5.' : '1.4+turn.z*3.'};
        centre.xy+=width*(position.x*right+position.y*stretch*vec2(-right.y,right.x));
        gl_Position=projectionMatrix*centre;
        stamp=position.xy;
        origin=.5+vec2(startPoint.x,-startPoint.z)/span;
        float life=smoothstep(0.,.061,t)*(1.-smoothstep(.34,.88,t))*smoothstep(0.,4.,p.y+(1.-startPoint.y))*smoothstep(4.,22.,-centre.z);
        intensity=vec3(life,turn.y,t);
      }`,
    fragmentShader:
      grain +
      `
      uniform sampler2D exposureMap;
      varying vec2 stamp,origin;
      varying vec3 intensity;
      void main(){
        if(intensity.x<=0.||texture2D(exposureMap,origin).r<.5)discard;
        float fog=1.-smoothstep(.08,1.,dot(stamp,stamp));
        vec3 hue=${water ? 'vec3(.38,.82,1.)' : kiln ? 'vec3(1.,.227,.032)' : 'vec3(.58,.39,.98)'};
        ${
          smoke
            ? `
        vec2 cloud=stamp*1.68+vec2(intensity.y*16.,intensity.z);
        float tuft=noise2(cloud*1.31);
        float soot=noise2(cloud*3.7+1.8*tuft);
        float fibres=noise2(cloud*9.2+soot*1.9);
        float irregular=smoothstep(.38,.91,tuft*.49+soot*.36+fibres*.31);
        vec3 body=${kiln ? 'vec3(.046,.019,.017)+hue*1.3*exp(-intensity.z*7.)*soot' : 'mix(hue,vec3(.87,.94,1.),.43)'};
        gl_FragColor=vec4(body,intensity.x*fog*irregular*${kiln ? '.84' : '.32'});
        `
            : `
        gl_FragColor=vec4(hue+vec3(.5,.6,.68)*(intensity.y*pow(fog,4.)),intensity.x*fog*(.38+intensity.y));
        `
        }
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = smoke ? '冲击 · 翻涌' : '冲击 · 飞溅';
  mesh.frustumCulled = false;
  mesh.renderOrder = smoke ? 8 : 9;
  parent.add(mesh);
  return mesh;
}
