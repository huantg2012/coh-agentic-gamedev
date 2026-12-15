import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Foundry, mesh, seed } from './forge';
import { finish, swell, waterline } from './tide-sky';

const noise = `
  uniform float time;
  uniform sampler2D grain;
  float field(vec2 p) { return texture2D(grain,p).r; }
`;

// The east shutter leaves a narrow gap beside the pier. Its weaker jet
// hits nearer the masonry. Use the same impact points for spray and wash.
const lipZ = 1.625,
  lipY = 0.725,
  impactTime = Math.sqrt((lipY - waterline) / 4.905);
const outlets = [
  { x: -2.1, width: 2.58, speed: 1.66, force: 1 },
  { x: 1.079, width: 0.619, speed: 0.888, force: 0.46 },
];
const jets = outlets.map(
  ({ x, width, speed, force }) => new T.Vector4(x, lipZ + impactTime * speed, width * 0.365, force),
);

// Map V to seconds since passing the stone lip. Gravity lengthens the white
// threads as they accelerate downwards, without stretching the entire texture.
function curtains() {
  const planes: T.PlaneGeometry[] = [];
  for (const { x, width, speed } of outlets)
    for (const face of [0, 1, 2, 3]) {
      const grid = new T.PlaneGeometry(1, 1, face < 2 ? Math.ceil(width * 20) : 1, 24);
      const p = grid.getAttribute('position'),
        uv = grid.getAttribute('uv');
      for (let i = 0; i < p.count; i++) {
        const edge = uv.getX(i),
          back = face === 1 || (face > 1 && edge > 0);
        const u = face < 2 ? edge : face - 2,
          t = (1 - uv.getY(i)) * 1.19 - 0.35,
          fall = Math.max(0, t);
        const taper = 1 - 0.101 * fall - (back ? 0.077 : 0);
        p.setXYZ(
          i,
          x + (u - 0.5) * width * taper,
          lipY - 4.905 * fall * fall - (back ? 0.083 : 0),
          lipZ + t * speed * (back ? 0.68 : 1),
        );
        uv.setXY(i, u, t);
      }
      planes.push(grid);
    }
  return mergeGeometries(planes);
}

const jetVertex =
  noise +
  `
  varying vec2 flow;
  void main(){
    flow=vec2(position.x,uv.y);
    vec2 q=vec2(position.x*.62,(uv.y-time)*.91);
    float crest=field(q)-.5;
    float swell=field(q*vec2(2.17,1.34))-.5;
    vec3 p=position;
    float drop=max(0.,uv.y);
    p.z+=drop*(crest*.38+swell*.28)+drop*sin(p.x*17.)*.06;
    p.x+=drop*(swell*.22+crest*.18);
    p.y+=(crest+swell)*.08;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`;

const jetFragment =
  noise +
  `
  varying vec2 flow;
  void main(){
    float t=flow.y;
    vec2 p=vec2(flow.x,(t-time));
    float crest=field(p*vec2(.62,.91));
    float run=field(vec2(p.x*.58,p.y*.12));
    float curl=field(p*vec2(.91,1.04)+crest*.31);
    p.x+=(curl-.5)*(.042+max(.0,t)*.143);
    float narrow=field(vec2((p.x+crest*.093)*2.4,p.y*.69));
    float streak=field(vec2(p.x*.48+crest*.014,t*.017+time*.016));
    float fine=field((p+run*.033)*vec2(3.5,2.31));
    float foam=.226*run+.213*narrow+.265*streak+.081*crest+.161*fine+.063*curl;
    float fizzle=smoothstep(.34,.83,t);
    float froth=smoothstep(.53,.72,foam+.047*fizzle-.04*step(0.,flow.x));
    vec3 water=mix(vec3(.012,.022,.025),vec3(.119,.179,.168),smoothstep(.21,.78,crest));
    vec3 white=vec3(.337,.412,.406)*(.85+.41*fine);
    vec3 c=mix(water,white,froth);
    c+=vec3(.122,.151,.155)*smoothstep(.61,.77,narrow)*run;
    float bubbles=field(vec2(p.x*4.1,p.y*6.91)+.22*curl);
    c+=smoothstep(.59,.77,bubbles)*vec3(.143,.151,.159);
    c*=.27+.73*smoothstep(-.08,.23,t);
    gl_FragColor=vec4(c,1.);
` +
  finish;

// A rough whitewater patch follows all three sea waves, sharing the very
// same phases as the open water. Only the broken crests carry a bright edge.
const washVertex =
  noise +
  swell +
  `
  varying vec2 plane;
  void main(){
    plane=position.xz;
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    p.y+=swellAt(p.xz).y+.032;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
const washFragment =
  noise +
  `
  varying vec2 plane;
  uniform vec4 jets[2];
  float distanceToJet(vec4 jet) {
    vec2 d=plane-jet.xy;
    d.x=max(0.,abs(d.x)-jet.z);
    return length(d*vec2(1.,.79))/jet.w;
  }
  void main(){
    float r=min(distanceToJet(jets[0]),distanceToJet(jets[1]));
    vec2 q=plane*vec2(.43,.39);
    float froth=field(q-vec2(.09,.63)*time);
    float filaments=field(q*2.41+froth*.13+time*.254);
    float surge=.5+.5*cos(r*15.-time*6.7+froth*6.);
    float rim=smoothstep(.42,.73,.23*surge+.42*filaments+.46*froth);
    float a=1.-smoothstep(.13,1.76,r+.39*froth);
    vec3 c=mix(vec3(.051,.098,.105),vec3(.391,.485,.472),rim);
    gl_FragColor=vec4(c,a*(.21+rim*.69));
` +
  finish;

function sprayGeometry() {
  const rng = seed(773),
    geo = new T.BufferGeometry();
  const vertices: number[] = [],
    uvs: number[] = [],
    data: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < 461; i++) {
    const jet = jets[i % 8 === 0 ? 1 : 0]!;
    const x = jet.x + (rng() - 0.5) * jet.z * 2.39;
    const z = jet.y + (rng() - 0.61) * 0.51 * jet.w;
    const phase = rng(),
      life = (0.23 + 0.55 * rng()) * jet.w,
      speed = rng() - 0.5;
    const size = (i < 78 ? 0.42 + 0.63 * rng() : 0.014 + 0.046 * rng()) * jet.w;
    for (let j = 0; j < 4; j++) {
      vertices.push(x, waterline, z);
      uvs.push(j & 1, j >> 1);
      data.push(phase, life, speed, size);
    }
    const k = i * 4;
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('spray', new T.Float32BufferAttribute(data, 4));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  geo.boundingSphere!.radius += 2.2;
  return geo;
}

const sprayVertex =
  noise +
  swell +
  `
  attribute vec4 spray;
  varying vec4 puff;
  void main(){
    float phase=fract(time/spray.y+spray.x);
    float t=phase*spray.y;
    float mist=step(.18,spray.w);
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    p.y+=swellAt(p.xz).y+.046+4.905*t*(spray.y-t)*(1.-.32*mist);
    p.x+=t*spray.z*1.83;
    p.z+=t*spray.x*1.61;
    vec4 eye=viewMatrix*vec4(p,1.);
    eye.xy+=(uv-.5)*spray.w*(1.+mist*phase);
    puff=vec4(uv-.5,phase,mist);
    gl_Position=projectionMatrix*eye;
  }
`;
const sprayFragment =
  noise +
  `
  varying vec4 puff;
  void main(){
    float edge=max(0.,1.-length(puff.xy)*2.);
    float alpha=edge*4.*puff.z*(1.-puff.z);
    if(puff.w>.5) alpha*=.37*field(puff.xy*.57+puff.z*.13);
    gl_FragColor=vec4(.45,.55,.56,alpha);
` +
  finish;

export function spillways(parent: T.Group, f: Foundry, clock: { value: number }) {
  function water(geo: T.BufferGeometry, vertexShader: string, fragmentShader: string, order: number) {
    const transparent = order > 0;
    const material = new T.ShaderMaterial({
      uniforms: { time: clock, grain: { value: f.noise }, jets: { value: jets } },
      vertexShader,
      fragmentShader,
      transparent,
      depthWrite: !transparent,
      side: transparent ? T.FrontSide : T.DoubleSide,
    });
    f.materials.add(material);
    const obj = mesh(parent, geo, material);
    obj.renderOrder = order;
  }
  water(curtains(), jetVertex, jetFragment, 0);
  water(
    new T.PlaneGeometry(9.42, 4.72, 42, 22).rotateX(-Math.PI / 2).translate(0, waterline, 2.83),
    washVertex,
    washFragment,
    4,
  );
  water(sprayGeometry(), sprayVertex, sprayFragment, 5);
}
