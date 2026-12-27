import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import { grain } from '../crystal/patina';
import { weight } from './passage';

// Each row is an emitter on the imported rig. Offsets are in the bone's
// own frame (+Y towards its tip), in the same units as the final mesh.
type Source = readonly [string, number, number, number, number];
const sources: Record<TitanRules['kind'], readonly Source[]> = {
  whale: [
    ['Root', 0, -22, 42, 17],
    ['Flukes', 0, 3, 0, 26],
    ['FlipperL', 0, 32, 0, 5],
    ['FlipperR', 0, 32, 0, 5],
  ],
  kiln: [
    ['Root', 0, 46, 9, 7],
    ['Firebox', 0, 0, 3, 11],
    ['PalmL', 0, 9, 0, 5],
    ['PalmR', 0, 9, 0, 5],
  ],
  stag: [
    ['Crown', 0, 22, 0, 14],
    ['Crest', 0, 23, 0, 22],
    ['TasselL', 0, 12, 0, 5],
    ['TasselR', 0, 12, 0, 5],
  ],
};

// Match the 370 triangles reserved for the wake by the creature budget.
const buckets = 18,
  count = 185,
  interval = 0.083;
type Sample = (time: number, attack: boolean, reduced: boolean) => number;

/** Emit into the locked coordinate frame, then let go. Only the birth poses
 * of the last 1.49 seconds are needed. Reconstruct missing ones on a seek,
 * never integrate from render deltas or drag old spray along with a turn. */
export function wake(
  group: T.Group,
  kind: TitanRules['kind'],
  pulse: T.Uniform<number>,
  cover: T.Uniform<number>,
  anchor: T.Object3D,
  inWorld: boolean,
) {
  const kiln = kind === 'kiln',
    whale = kind === 'whale';
  const chains = kiln && inWorld;
  const motes = count - (chains ? 6 : 0);
  const clock = new T.Uniform(0),
    amount = new T.Uniform(1);
  const inverse = new T.Matrix4();
  const emitters = sources[kind].map(([name, x, y, z, width]) => ({
    joint: group.getObjectByName(name)!,
    offset: new T.Vector3(x, y, z),
    width,
  }));
  let seed = 59183;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const geometry = inWorld ? new T.InstancedBufferGeometry() : new T.BufferGeometry();
  const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  const order = [0, 1, 2, 2, 3, 0];
  if (geometry instanceof T.InstancedBufferGeometry) {
    geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3));
    geometry.setIndex(order);
    geometry.instanceCount = count;
  } else {
    // The workshop measures literal faces and vertices. Keep its original
    // 185 unindexed quads, with the same winding as the live instance.
    const position = [],
      uv = [];
    for (let i = 0; i < count; i++) {
      for (const j of order) {
        const x = corners[j * 3]!,
          y = corners[j * 3 + 1]!;
        position.push(x, y, 0);
        uv.push(x, y);
      }
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  }
  const stream = () =>
    (inWorld
      ? new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
      : new T.BufferAttribute(new Float32Array(count * 6 * 4), 4)
    ).setUsage(T.DynamicDrawUsage);
  function write(a: T.BufferAttribute, k: number, x: number, y: number, z: number, w: number) {
    if (inWorld) a.setXYZW(k, x, y, z, w);
    else for (let j = 0; j < 6; j++) a.setXYZW(k * 6 + j, x, y, z, w);
  }
  const origin = stream(),
    flight = stream(),
    flow = stream();
  geometry.setAttribute('origin', origin);
  geometry.setAttribute('flight', flight);
  geometry.setAttribute('flow', flow);
  const material = new T.ShaderMaterial({
    uniforms: {
      clock,
      pulse,
      cover,
      amount,
      inversePass: { value: inverse },
      light: { value: new T.Color(whale ? 0x69dbfc : kiln ? 0xff762d : 0xe2ceff) },
    },
    depthWrite: false,
    transparent: true,
    premultipliedAlpha: true,
    vertexShader: `
    uniform float clock,cover,amount;
    uniform mat4 inversePass;
    attribute vec4 origin,flight,flow;
    varying vec4 motion;
    varying vec2 at;
    void main(){
     float age=max(0.,clock-origin.w);
     float t=clamp(age/flight.w,0.,1.);
     float veil=step(2.,flow.z);
     float spin=6.283*flow.x+clock*1.13;
     vec3 vel=flight.xyz;
     vec3 point=origin.xyz+vel*age;
     float g=flow.y;
     point.y-=g*age*age;
     vel.y-=2.*g*age;
     mat4 view=modelViewMatrix*inversePass;
     ${
       chains
         ? `
     // From the moving upper clevis to a fixed hoist above the cloud bank.
     if(flow.z<0.){
       vec4 pin=modelViewMatrix*vec4(origin.xyz,1.);
       vec4 winch=view*vec4(flight.xyz,1.);
       vec2 line=normalize(pin.xy*winch.z-winch.xy*pin.z+vec2(.001));
       float u=position.y*.5+.5;
       vec4 cable=mix(pin,winch,u);
       cable.xy+=1.68*position.x*vec2(line.y,-line.x);
       gl_Position=projectionMatrix*cable;
       motion=vec4(u,-1.,length(pin.xyz-winch.xyz),cover);
       at=position.xy;
       return;
     }`
         : ''
     }
     vec4 p=view*vec4(point,1.);
     vec2 axis=normalize((mat3(view)*vel).xy+vec2(.0001));
     float a=mix(atan(-axis.x,axis.y),spin*.34,veil);
     vec2 q=position.xy;
     q.y*=mix(1.24+min(4.,length(vel)*.044),.76,veil);
     float size=flow.z*mix(1.,.62+t,veil);
     p.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*q*size;
     gl_Position=projectionMatrix*p;
     float range=smoothstep(-560.,-148.,p.z)*smoothstep(24.,87.,-p.z)*smoothstep(1.,15.,point.y);
     motion=vec4(t,veil,flow.x,range*flow.w*cover*amount);
     at=position.xy;
    }`,
    fragmentShader:
      grain +
      `
    uniform float pulse;
    uniform vec3 light;
    varying vec4 motion;
    varying vec2 at;
    void main(){
     ${
       chains
         ? `
     if(motion.y<0.){
       float d=motion.x*motion.z;
       float link=fract(d*.197);
       float ring=abs(length(vec2(at.x,2.21*link-1.105))-.68)-.24;
       float edge=max(abs(at.x)-.34, .21-abs(link-.5));
       float width=clamp(fwidth(at.x),.07,.29);
       float metal=1.-smoothstep(-width,width,min(ring,edge));
       float a=metal*motion.w*(1.-smoothstep(62.,194.,d));
       vec3 c=vec3(.018,.013,.016)+vec3(.087,.045,.021)*smoothstep(.1,.74,at.x)*link;
       gl_FragColor=vec4(c*a,a);
       return;
     }`
         : ''
     }
     float age=motion.x;
     float opacity=smoothstep(.0,.12,age)*(1.-smoothstep(.41,1.,age))*motion.w;
     if(opacity<.001)discard;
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
       c=light*(.58+motion.z+1.3*pulse);
     }
     gl_FragColor=vec4(a*c,a);
    }`,
  });
  const dust = new T.Mesh(geometry, material);
  dust.name = '巨兽 · 余流';
  dust.renderOrder = 2;
  group.add(dust);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 286);

  const positions = Array.from({ length: buckets + 1 }, () => emitters.map(() => new T.Vector3()));
  const v = new T.Vector3(),
    velocity = new T.Vector3();
  let previous = -Infinity,
    previousAttack: boolean,
    previousReduced: boolean;
  function emit(time: number, attack: boolean, reduced: boolean, sample: Sample) {
    clock.value = time;
    amount.value = reduced ? 0.24 : 1;
    if (previousAttack !== attack || previousReduced !== reduced) previous = -Infinity;
    previousAttack = attack;
    previousReduced = reduced;
    const now = Math.floor(time / interval);
    // On a seek include the frame *before* the oldest particle, so even
    // its initial velocity is independent of the last frame drawn.
    const seek = now < previous || now - previous > buckets;
    for (let n = seek ? now - buckets : previous + 1; n <= now; n++) {
      const slot = ((n % buckets) + buckets) % buckets;
      const born = n * interval;
      const phase = sample(born, attack, reduced);
      const release = attack && whale ? weight(phase, -0.3, -0.03, 0.14, 0.36) : 0;
      const points = positions[n === now - buckets ? buckets : slot]!;
      const last = seek && n === now - buckets + 1 ? buckets : (slot + buckets - 1) % buckets;
      // Work in model space before applying the sampled passage. The parent
      // group's actual yaw and translation belong to the current lock only.
      for (let j = 0; j < emitters.length; j++) {
        const { joint, offset } = emitters[j]!;
        const point = points[j]!.copy(offset);
        for (let node: T.Object3D | null = joint; node && node !== group; node = node.parent) {
          node.updateMatrix();
          point.applyMatrix4(node.matrix);
        }
        point.applyMatrix4(anchor.matrix);
      }
      if (n === now - buckets) continue;
      seed = (n * 9173 + 59183) >>> 0;
      const first = Math.floor((slot * motes) / buckets);
      for (let k = first; k < Math.floor(((slot + 1) * motes) / buckets); k++) {
        const i = k - first,
          j = i % emitters.length;
        const cloud = i < 2,
          hot = kiln && j <= 1;
        const splash = j === 1 ? release : 0;
        const spread = emitters[j]!.width;
        v.copy(points[j]!);
        velocity
          .subVectors(v, positions[last]![j]!)
          .multiplyScalar(0.27 / interval)
          .clampLength(0, 72);
        const scale = cloud ? 10 + rand() * 10 + splash * 9 : 0.24 + rand() * 0.52 + splash * 0.48;
        const side = rand() - 0.5;
        write(origin, k, v.x + side * spread, v.y + (rand() - 0.5) * 5, v.z + (rand() - 0.5) * spread, born);
        const fall = hot ? -7 : cloud ? 12 : whale ? 49 : 39;
        const lift = hot ? 19 + rand() * 22 : (rand() - 0.5) * 13 + splash * 34;
        write(
          flight,
          k,
          velocity.x + side * (13 + 47 * splash),
          velocity.y + lift,
          velocity.z + (rand() - 0.5) * (13 + 40 * splash),
          cloud ? 1.44 : 0.74 + rand() * 0.61,
        );
        write(flow, k, rand(), fall, scale, (whale ? 0.74 : 0.91) + splash * 1.42);
      }
      origin.needsUpdate = flight.needsUpdate = flow.needsUpdate = true;
    }
    previous = now;
  }
  // The six brass fittings use the same trunnion measurements as the
  // original mesh in tools/titans/kiln.py. Keep them on the moving Root.
  const root = group.getObjectByName('Root')!;
  if (chains) {
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? 1 : -1,
        h = i % 3;
      flight.setXYZW(motes + i, 398 + h * 26, 351, side * (85 + 25 * h) - 38, 1);
      flow.setXYZW(motes + i, 0, 0, -1, 1);
    }
  }
  function place() {
    // The caller restores the actual pose last, including when no new
    // bucket was emitted. This inverse cancels only the actor's motion.
    inverse.copy(anchor.matrix).invert();
    if (!chains) return;
    root.updateMatrix();
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? 1 : -1,
        h = i % 3;
      v.set(side * (h === 1 ? 251 : 183), 316, -127 - 54 * h)
        .multiplyScalar(0.166)
        .applyMatrix4(root.matrix);
      origin.setXYZW(motes + i, v.x, v.y, v.z, 0);
    }
    origin.needsUpdate = true;
  }
  return { emit, place };
}
