import * as T from 'three';
import { LAST_LIGHT_DATA } from '../../generated/tide-layout';
import { type Foundry, mesh, seed, tau } from './forge';
import { finish, Shoals, sunset, swell, tideSky, waterline } from './tide-sky';

const limestone = 0x8a8f96,
  slate = 0x4a4e55,
  basalt = 0x2c2e33,
  copper = 0x905338;
const iron = 0x283134,
  patina = 0x41635d,
  timber = 0x61463b,
  pennant = 0x5d483e;
const salts = 0xb4a593;

type XY = [number, number];
type Paint = { time: { value: number }; grain: { value: T.DataTexture } };

// Render the shoreline as eight batches with per-vertex paint and
// displacement weights. Build the actual apertures rather than painting on
// a black pattern, so patches of sky and sunlight come through from either side.
class Stonework {
  private positions: number[] = [];
  private pigments: number[] = [];
  private indices: number[] = [];
  private frame = new T.Matrix4();
  private p = new T.Vector3();
  private tint = new T.Color();
  constructor(private random: () => number) {}
  at(x: number, y: number, z: number, yaw: number, tilt = 0, scale = 1) {
    this.frame.makeRotationFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'));
    this.frame.scale(this.p.setScalar(scale));
    this.frame.setPosition(x, y, z);
    return this;
  }
  position(x: number, y: number, z: number) {
    return new T.Vector3(x, y, z).applyMatrix4(this.frame);
  }
  private vertex(x: number, y: number, z: number, motion = 0) {
    const p = this.p.set(x, y, z).applyMatrix4(this.frame);
    this.positions.push(p.x, p.y, p.z);
    this.pigments.push(this.tint.r, this.tint.g, this.tint.b, motion);
  }
  private quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, c, d, a);
  }
  cut(color: number, z: number, d: number, a: XY, b: XY, c: XY, e: XY, topDepth = d, motion = 0) {
    const i = this.positions.length / 3;
    this.tint.setHex(color).multiplyScalar(0.63 + this.random() * 0.53);
    for (const sign of [-0.5, 0.5]) {
      this.vertex(...a, z + d * sign, motion);
      this.vertex(...b, z + d * sign, motion);
      this.vertex(...c, z + topDepth * sign, motion);
      this.vertex(...e, z + topDepth * sign, motion);
    }
    this.quad(i + 3, i + 2, i + 1, i);
    this.quad(i + 4, i + 5, i + 6, i + 7);
    for (let k = 0; k < 4; k++) {
      const j = i + ((k + 1) % 4);
      this.quad(i + k, j, j + 4, i + k + 4);
    }
  }
  block(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    top = 1,
    shift = 0,
    motion = 0,
  ) {
    this.cut(
      c,
      z,
      d,
      [x - w / 2, y],
      [x + w / 2, y],
      [x + (w * top) / 2 + shift, y + h],
      [x - (w * top) / 2 + shift, y + h],
      d * top,
      motion,
    );
  }
  tie(c: number, z: number, w: number, d: number, x1: number, y1: number, x2: number, y2: number) {
    const k = (w * 0.5) / Math.hypot(x2 - x1, y2 - y1),
      dx = k * (y2 - y1),
      dy = k * (x1 - x2);
    this.cut(c, z, d, [x1 - dx, y1 - dy], [x1 + dx, y1 + dy], [x2 + dx, y2 + dy], [x2 - dx, y2 - dy]);
  }
  crag(w: number, h: number) {
    const start = this.positions.length / 3;
    const sides = 6,
      lean = (this.random() - 0.48) * 0.77;
    this.tint.setHex(this.random() < 0.63 ? basalt : slate).multiplyScalar(0.61 + this.random() * 0.56);
    const tipX = lean * h,
      tipZ = 0.23 * w;
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.33 * this.random()) * tau) / sides;
      const x = Math.cos(a) * w,
        z = Math.sin(a) * w;
      this.vertex(x, -0.7, z);
      this.vertex(x * 0.84 + tipX * 0.53, h * (0.25 + this.random() * 0.49), z * 0.81);
      this.vertex(x * 0.36 + tipX, h * (0.75 + this.random() * 0.23), z * 0.37 + tipZ);
    }
    this.vertex(tipX, h, tipZ);
    for (let i = 0; i < sides; i++) {
      const a = start + 3 * i,
        b = start + 3 * ((i + 1) % sides);
      this.quad(a, b, b + 1, a + 1);
      this.quad(a + 1, b + 1, b + 2, a + 2);
      this.indices.push(a + 2, b + 2, start + 3 * sides);
    }
  }
  ribbon(x: number, y: number, z: number, size: number) {
    this.tint.setHex(pennant);
    let first = this.positions.length / 3;
    for (let k = 0; k <= 15; k++) {
      const t = k / 15,
        u = x - size * t,
        v = y - size * t * t * 0.28;
      const bite = k === 13 ? 0.058 : k === 11 ? 0.024 : 0;
      this.vertex(u, v - size * bite, z, t * size);
      const torn = k === 12 ? 0.57 : k === 8 ? 0.41 : 0;
      this.vertex(
        u + (k === 15 ? 0.045 * size : 0),
        v - size * (0.33 - 0.13 * t) * (0.7 + this.random() * 0.3 - torn),
        z,
        t * size,
      );
      if (k > 0) this.quad(first - 2, first - 1, first + 1, first);
      first += 2;
    }
  }
  // Arcade in local XY. The keystone and individual broken edges retain
  // their mass even at a grazing angle.
  arch(x: number, y: number, z: number, r: number, depth: number, start = 0, end = 1, n = 10) {
    const point = (a: number, radius: number): XY => [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
    for (let i = Math.floor(n * start); i < n * end; i++) {
      const a = (i * Math.PI) / n,
        b = ((i + 1) * Math.PI) / n;
      const top = y + r * (1.23 + this.random() * 0.042);
      const cap = (u: number): XY => [x + Math.cos(u) * r, top];
      this.cut(slate, z, depth, point(a, r), cap(a), cap(b), point(b, r));
      this.cut(
        limestone,
        z,
        depth * 1.13,
        point(a, r * 0.94),
        point(a, r * 1.09),
        point(b, r * 1.09),
        point(b, r * 0.94),
      );
    }
  }
  append(detail: Stonework) {
    const first = this.positions.length / 3;
    for (const value of detail.positions) this.positions.push(value);
    for (const value of detail.pigments) this.pigments.push(value);
    for (const index of detail.indices) this.indices.push(first + index);
  }
  mount(scene: T.Scene, id: string, uniforms: Paint) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('pigment', new T.Float32BufferAttribute(this.pigments, 4));
    g.setIndex(this.indices);
    // Studio clay and normal inspection use the geometry directly.
    g.computeVertexNormals();
    const m = new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      defines: id === 'ruins' || id === 'inverted' ? { MASONRY: 1 } : id === 'bones' ? { OXIDE: 1 } : {},
      vertexShader: `
        uniform float time;
        attribute vec4 pigment;
        varying vec3 pos,paint;
        ${swell}
        void main(){
          pos=(modelMatrix*vec4(position,1.)).xyz;
          paint=pigment.rgb;
          if(pigment.a>0.) {
            float gust=sin(pos.x*4.6+time*4.5+pos.y*.81);
            pos.z+=pigment.a*(.23*gust+.13*sin(pos.x*2.8+time*3.1));
            pos.y+=pigment.a*(.07*gust+.19*sin(time*1.41+pos.z));
          } else if(pigment.a<0.) {
            pos.x+=.41*sin(time*.49+pos.z);
            pos.y+=swellAt(pos.xz).y;
          }
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }
      `,
      fragmentShader:
        sunset +
        `
        varying vec3 pos,paint;
        void main(){
          vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
          vec3 toCity=pos-cameraPosition;
          float radius=length(toCity);
          vec3 d=normalize(toCity);
          float sun=max(0.,dot(n,normalize(vec3(-.735,.64,-1.))));
          float up=max(0.,n.y);
          vec2 uv=abs(n.x)>abs(n.z)?pos.zy:pos.xy;
          if(abs(n.y)>.72)uv=pos.xz;
          float salt=noiseAt(uv*.19);
          vec2 tex=texture2D(grain,uv*1.1).rg;
          float wear=.33+.65*salt+.64*tex.x+.44*(tex.y-.5);
          vec3 base=paint*wear;
          #ifdef MASONRY
            // Laid courses on the arches, with broken mortar on the exposed
            // faces. Suppress the pattern on irregular rock and metal.
            float visible=(1.-smoothstep(22.,47.,radius))*(1.-smoothstep(.22,.46,abs(n.y)));
            visible*=smoothstep(.029,.093,paint.g)*smoothstep(-1.73,-.05,pos.y);
            vec2 courses=uv*vec2(.97,2.22)+vec2(.031,.084)*(tex.x-.5);
            courses.x+=floor(courses.y)*.38;
            vec2 edge=abs(fract(courses)-.5);
            float seam=max(edge.x,.5-(.5-edge.y)*.52);
            float mortar=smoothstep(.471,.495,seam);
            float lip=smoothstep(.43,.474,seam)*(1.-mortar);
            float speckle=noiseAt(floor(courses)*.137);
            base*=1.+visible*(.43*(speckle-.5)-.61*mortar+.26*lip);
          #endif
          if(pos.y<1.2){
            float moss=smoothstep(.52,.72,salt*.52+tex.x*.5+.087*(tex.y-.5)+up*.15);
            float saltline=abs(pos.y+1.42+.67*(tex.x-.5)+.3*(salt-.5));
            float chalk=(1.-smoothstep(.014,.18,saltline))*smoothstep(.43,.66,tex.y);
            base=mix(base,vec3(.096,.114,.054)*(.61+tex.y*.97),moss*.7);
            base+=vec3(.112,.119,.094)*chalk;
          }
          base=mix(base,vec3(.037,.048,.021),smoothstep(.62,.81,.72*salt+.31*tex.x)*.68);
          vec3 c=base*(vec3(.124,.173,.192)+vec3(.59,.595,.55)*sun+.16*up);
          c*=.74+.26*smoothstep(-1.9,-.67,pos.y);
          #ifdef OXIDE
            float rim=pow(1.-abs(dot(n,d)),2.);
            float corrosion=smoothstep(.56,.79,salt*.28+tex.x*.65+.28*(tex.y-.5));
            c=mix(c,vec3(.069,.032,.023)*(.63+sun),corrosion*.85);
            float gleam=pow(max(0.,dot(reflect(d,n),normalize(vec3(.6,.82,-.49)))),31.);
            c+=vec3(.19,.192,.18)*(.4+tex.y)*(.36*rim+gleam)*(1.-corrosion);
          #endif
          float wet=1.-smoothstep(-1.95,-.19,pos.y);
          float sheen=pow(clamp(dot(reflect(d,n),eclipse),0.,1.),25.);
          c+=wet*(vec3(.31,.364,.378)*sheen+.043*up*vec3(.66,.95,1.))*(.45+tex.x);
          // Sea spray clings to the bases. Towers stay readable above it.
          float spray=noiseAt(pos.xz*.038+vec2(-time*.009,.0));
          float low=1.-smoothstep(-1.8,2.1+spray*4.2,pos.y);
          float distanceFog=1.-exp(-.000115*radius*radius);
          vec3 mist=mix(vec3(.034,.074,.092),horizon(d),smoothstep(31.,116.,radius));
          c=mix(c,mist,distanceFog*seaAir());
          c=mix(c,horizon(d),seaAir()*low*smoothstep(14.,82.,radius)*(.35+.58*spray));
          float cloud=smoothstep(20.,41.,pos.y+salt*2.+spray*3.5);
          c=mix(c,vec3(.067,.101,.12),seaAir()*cloud*.52);
          gl_FragColor=vec4(c,1.);
      ` +
        finish,
    });
    const part = mesh(scene, g, m);
    part.name = id;
    return part;
  }
}

// The current pulls seawater back into the cut faces of the overturned
// aqueduct. All streams share a single strip buffer. Their local vertical
// coordinate is measured in metres, so the foam rises at a common speed.
class Undertow {
  private positions: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  draw(x: number, z: number, y: number, yaw: number, width: number) {
    const first = this.positions.length / 3;
    for (let j = 0; j <= 20; j++) {
      const t = j / 20,
        radius = width * (0.39 + 0.8 * (1 - t) ** 9 + 0.26 * t ** 6),
        height = (y - waterline + 0.63) * t;
      for (const side of [-1, 1]) {
        const dx = side * radius + width * Math.sin(t * 3.7) * 0.27;
        this.positions.push(x + dx * Math.cos(yaw), waterline - 0.4 + height, z - dx * Math.sin(yaw));
        this.uv.push(side, height);
      }
      if (j === 0) continue;
      const i = first + j * 2;
      this.indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
    }
  }
  mount(scene: T.Scene, uniforms: Paint) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const material = new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 pos;
        varying vec2 flow;
        uniform float time;
        void main() {
          flow=uv;
          pos=(modelMatrix*vec4(position,1.)).xyz;
          pos.x+=.075*sin(uv.y*2.-time*3.1+pos.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:
        sunset +
        `
        varying vec3 pos;
        varying vec2 flow;
        void main() {
          vec3 delta=pos-cameraPosition;
          float dist=length(delta);
          float h=flow.y-1.76*time;
          float drift=noiseAt(vec2(pos.z*.16+.15*flow.x,h*.051));
          vec2 uv=vec2(flow.x+.33*(drift-.5),h);
          float streak=noiseAt(uv*vec2(1.39,.093));
          float eddy=noiseAt(uv*vec2(.48,.19)+vec2(drift,-.048*time));
          float lace=.57*streak+.31*eddy+.25*drift;
          float foam=smoothstep(.56,.73,lace+.18*abs(flow.x));
          float alpha=(1.-smoothstep(.2,.91,abs(flow.x)+(.62-lace)*1.7))*(.69+.31*foam);
          vec3 c=mix(vec3(.013,.04,.055),vec3(.43,.511,.504),foam);
          c=mix(c,horizon(normalize(delta)),seaAir()*smoothstep(16.,110.,dist));
          gl_FragColor=vec4(c,alpha);
      ` +
        finish,
    });
    mesh(scene, g, material).name = 'inverted';
  }
}

// A cut through the aqueduct folded its foundation over the road. The
// underside carries the same voussoirs as the intact viaduct, upside down.
function overturn(
  stone: Stonework,
  water: Undertow,
  shoals: Shoals,
  x: number,
  y: number,
  z: number,
  yaw: number,
  cant: number,
  size: number,
) {
  const fracture = seed(529);
  stone.at(x, y, z, yaw, Math.PI + cant, size);
  function siphon(u: number, v: number, w: number, r: number) {
    const foot = stone.position(u, v, w);
    water.draw(foot.x, foot.z, foot.y, yaw, r * size);
    shoals.mark(foot.x, foot.z, r * size * 0.72);
  }
  const west = z < 0;
  for (const [u, depth] of [
    [0, west ? 0.42 : 9],
    [11.2, west ? 9 : 4],
  ] as const) {
    stone.block(basalt, u, -depth, 0, 3.46, depth, 4.45, 0.66);
    stone.block(limestone, u, -0.6, 0, 2.89, 0.72, 3.98);
    stone.block(slate, u, 0, 0, 2.28, 5.6, 3.64);
    for (const sign of [-1, 1]) {
      stone.block(iron, u + 0.81 * sign, -depth, 1.88, 0.28, depth + 5.8, 0.26);
      stone.block(slate, u + sign * 1.23, -depth, 0.46, 0.75, depth + 0.4, 2.54, 0.44);
    }
    for (let k = 0; k < 7; k++) {
      const h = 0.53 + fracture() * (west && u === 0 ? 0.51 : 3.41);
      stone.block(
        basalt,
        u + fracture() * 3 - 1.5,
        -depth - h,
        fracture() * 3 - 1.5,
        0.25 + fracture(),
        h + 0.75,
        0.96,
        1.21,
      );
    }
  }
  stone.arch(5.6, 0, 0, 4.48, 3.56);
  if (!west) stone.arch(-5.6, 0, 0, 4.48, 3.56, 0, 0.21);
  stone.arch(16.8, 0, 0, 4.48, 3.56, 0.68, 1);
  stone.block(slate, 5.6, 5.5, 0, 17.07, 0.43, 3.92);
  stone.block(basalt, 5.9, 5.91, 0, 16.88, 0.24, 4.12);
  // The bell room now hangs below street level.
  stone.block(limestone, 0, 6.08, 0, 4.4, 0.41, 4.49);
  for (const face of [-1, 1]) {
    const w = 1.76 * face;
    stone.arch(0, 9.48, w, 1.29, 0.82);
    for (const side of [-1, 1]) {
      const u = side * 1.64;
      stone.block(basalt, u, 6.39, w, 0.84, 4.64, 0.97);
      stone.block(slate, u, 10.94, w, 0.78, 1.5 + fracture(), 0.8, 0.33);
      stone.tie(iron, w, 0.11, 0.14, u, 6.5, u + side * 0.61, 5.59);
    }
    stone.block(slate, 0, 11.01, w, 4.15, 0.36, 1.05);
  }
  stone.block(basalt, 0, 11.14, 0, 3.63, 0.84, 3.77, 0.8);
  if (west) {
    stone.block(patina, 0, 11.91, 0, 2.92, 3.72, 3.12, 0.09);
    stone.block(iron, 0, 15.27, 0, 0.16, 1.04, 0.16);
  } else {
    stone.block(basalt, -0.47, 11.91, 0.25, 1.92, 1.06, 1.82, 0.74);
    for (let k = 0; k < 6; k++)
      stone.tie(iron, k * 0.32 - 0.87, 0.17, 0.16, 0.17, 11.69, 0.11 - fracture(), 12.89 + fracture() * 2.17);
  }
  for (let j = 0; j < 33; j++) {
    const u = 1.95 + fracture() * 11.48;
    const length = 0.1 + fracture() ** 2 * 3.12;
    stone.block(
      j % 3 ? slate : basalt,
      u,
      6.11,
      fracture() * 3 - 1.5,
      0.15 + fracture() * 0.63,
      length,
      0.74,
      0.63,
    );
    if (j % 5 === 0) stone.tie(iron, 1.6, 0.08, 0.08, u, 6.03, u + 0.26, 8.32 + fracture() * 2.08);
  }
  for (let j = 0; j < 14; j++) {
    const u = -1.22 - fracture() * 1.52;
    const r = 0.14 + fracture() ** 3 * 0.88;
    stone.block(basalt, u, 1.36 + fracture() * 4.95, fracture() * 3 - 1.5, r, r * 1.2, r, 0.68, 0.29 * r);
  }
  // The torn subsoil still runs into the low cloud ceiling. Its profile
  // is contiguous with one long pier; the other ends at the fracture.
  const bank = west ? 17.7 : -3.6;
  for (let i = 0; i < 46; i++) {
    const u = bank + (fracture() - 0.49) * 16.4;
    const tip = (west ? 10.4 : 8.3) + (west ? u - bank : bank - u) * 1.11 + fracture() * 7.1;
    const height = (west ? 6 : 5) + fracture() * 9;
    const offset = -1 + fracture() * 6;
    const w = fracture() * 1.74 + 0.47;
    stone.block(
      i % 3 ? basalt : slate,
      u,
      -tip - height,
      offset,
      w,
      height,
      2.4,
      0.12,
      fracture() * 3.1 - 1.49,
    );
    if (i % 4 === 0) stone.block(slate, u, -tip, offset, w * 0.47, 0.34 + fracture() * 0.88, w * 0.43, 0.85);
    if (i % 5 === 0)
      stone.block(basalt, u, -tip + 0.82 + fracture() * 2.97, offset, 0.61, 0.88, 0.53, 0.37, 0.16);
  }
  stone.arch(west ? 16.8 : -5.6, 0, 0, 4.48, 3.56, west ? 0 : 0.57, west ? 0.5 : 1);
  // Cut-off pier opposite the broken arch. Its fluted face and salt
  // courses show how far the fault has displaced that end of the road.
  const pier = west ? 21.72 : -10.21;
  stone.block(slate, pier, -15.6, 0, 3.94, 14.87, 3.97, 0.57);
  for (const sign of [-1, 1]) {
    stone.block(basalt, pier + sign * 1.32, -14.61, 0.25, 0.72, 13.21, 3.83, 0.54, -sign * 0.27);
    stone.block(iron, pier + sign * 0.68, -13.8, 1.66, 0.33, 11.99, 0.36, 0.71);
    stone.tie(slate, 0, 0.62, 2.81, pier + sign * 2.87, -10.43, pier, -6.52);
  }
  for (const level of [-2.2, -7.5, -8.17, -13.61]) {
    stone.block(limestone, pier, level, 0, 3.89 - level * 0.071, 0.36, 4.43, 0.96);
  }
  stone.arch(pier + (west ? 5.6 : -5.6), -1.13, 0, 4.48, 3.56, west ? 0.8 : 0, west ? 1 : 0.28);
  for (let j = 0; j < 16; j++) {
    const u = pier + (fracture() - 0.5) * 5.3;
    const t = fracture() * 1.91 + 0.11;
    stone.block(slate, u, -3.87, 2, fracture() * 0.56 + 0.1, t, 0.86, 0.5);
  }
  siphon(10.96, 6.1, 1.45, 3.31);
  siphon(12.31, 6.1, 1.45, 0.96);
  siphon(9.1, 6, 1.91, 0.43);
  siphon(-1.87, 6.04, 1.24, 2.03);
  siphon(-2.45, 6.04, 0.72, 0.47);
}

export function drownedCity(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const random = seed(3579),
    shoals = new Shoals();
  const city = new Stonework(random),
    windows = new Stonework(random),
    hanging = new Stonework(random),
    machines = new Stonework(random),
    debris = new Stonework(random);
  function causeway(
    x: number,
    z: number,
    angle: number,
    count: number,
    spacing: number,
    height: number,
    slope = 0,
  ) {
    const r = spacing * 0.401,
      depth = r * 1.12;
    city.at(x, waterline, z, angle);
    hanging.at(x, waterline, z, angle);
    for (let i = 0; i <= count; i++) {
      const u = spacing * i,
        h = height + u * slope;
      shoals.mark(x + u * Math.cos(angle), z - u * Math.sin(angle), depth * 0.62);
      const gap = i === count || i === 0 || i === Math.floor(count * 0.52);
      const crown = gap ? h - r * (0.24 + random() * 0.43) : h;
      const pillar = spacing * 0.2;
      city.block(slate, u, -1, 0, pillar, crown + 1, depth);
      city.block(basalt, u, -1, 0, pillar * 1.49, 1.6 + random(), depth * 1.31, 0.88);
      city.block(limestone, u, crown - 0.32, 0, pillar * 1.3, 0.41, depth * 1.25);
      if (spacing >= 6) {
        city.block(basalt, u, crown - 0.47, 0, pillar * 1.18, 0.14, depth * 1.15);
        city.block(slate, u, 0.11, 0, pillar * 1.22, 0.29, depth * 1.22);
        for (const side of [-1, 1]) {
          for (const face of [-1, 1]) {
            city.block(
              slate,
              u + side * pillar * 0.39,
              -0.11,
              face * depth * 0.45,
              pillar * 0.36,
              crown - 0.28,
              0.55,
              0.63,
            );
          }
          city.block(iron, u, 0.07, side * depth * 0.503, pillar * 0.33, crown * 0.71, 0.08, 0.86);
          city.block(limestone, u, crown * 0.7, side * depth * 0.507, pillar * 0.44, 0.18, 0.18);
          city.block(limestone, u, crown - 0.39, side * depth * 0.584, pillar * 0.28, 0.73, 0.21);
        }
      }
      if (gap) {
        city.block(
          basalt,
          u + pillar * 0.21,
          crown,
          0,
          pillar * 0.48,
          random() * r * 0.98,
          depth * 0.95,
          0.4,
        );
      } else {
        const top = h + 1.25 * r;
        city.block(slate, u, crown, 0, pillar, r * 1.25, depth);
        city.block(limestone, u, top, 0, pillar * 1.33, 0.34, depth * 1.18);
        city.block(basalt, u, top, 0, pillar * 0.42, 0.34 + random() * 0.8, depth * 0.52);
      }
      if (i === count) break;
      const broken = gap || i === Math.floor(count * 0.52) - 1 || i === count - 1;
      const right = i === count - 1 || i === Math.floor(count * 0.52) - 1;
      if (gap && right) continue;
      city.arch(u + spacing * 0.5, h, 0, r, depth, right ? 0.63 : 0, broken && !right ? 0.38 : 1, 10);
      if (!broken) {
        if (spacing > 6) {
          const middle = u + spacing * 0.5;
          for (const side of [-1, 1]) {
            city.block(limestone, middle, h + 0.85 * r, side * depth * 0.53, 0.41, r * 0.4, 0.37, 1.43);
            city.block(iron, middle, h + 0.87 * r, side * depth * 0.604, 0.23, r * 0.29, 0.091);
          }
        }
        city.tie(basalt, 0, 0.3, depth * 1.22, u, h + 1.24 * r, u + spacing, h + spacing * slope + 1.27 * r);
        for (let k = 0; k < 7; k++) {
          const len = 0.08 + random() ** 3 * r * 0.69;
          const a = u + (spacing * (k + 0.15)) / 7;
          const b = h + 1.27 * r + (a - u) * slope;
          city.block(
            k % 3 === 1 ? basalt : slate,
            a,
            b - 0.08,
            0,
            0.12 + random() * 0.58,
            len,
            depth * (0.37 + random() * 0.42),
            0.74,
          );
          if (k % 2 === 0) city.block(iron, a, b, depth * 0.47, 0.094, r * 0.33, 0.094);
        }
        if (spacing > 5)
          city.tie(
            iron,
            depth * 0.47,
            0.098,
            0.105,
            u,
            h + 1.52 * r,
            u + spacing,
            h + spacing * slope + 1.52 * r,
          );
      } else {
        for (let k = 0; k < 5; k++) {
          const a = u + (right ? 0.29 : 0.71) * spacing + (random() - 0.5) * r * 0.26;
          const tail = random() * (h + r) * 0.65;
          hanging.tie(
            iron,
            0.07 * k,
            0.035 + random() * 0.07,
            0.11,
            a,
            h + r * 1.12,
            a - 0.19 * random(),
            h + r - tail,
          );
        }
      }
    }
  }
  function spire(x: number, z: number, yaw: number, size: number, height: number, broken = false) {
    shoals.mark(x, z, 3 * size);
    city.at(x, waterline, z, yaw, 0, size);
    windows.at(x, waterline, z, yaw, 0, size);
    const h = height / size;
    city.block(slate, 0, -1, 0, 4.08, h + 1, 3.91, 0.92);
    for (const side of [-1, 1]) {
      city.block(basalt, side * 1.93, -1, 0, 0.68, h + 1.39, 4.29);
      for (let k = 0; k < 6; k++) {
        const u = (random() - 0.5) * 4,
          d = 2 + random() * 1.7;
        city.block(basalt, side * d, -1, u, 0.87, random() * h * 0.77 + 1, 0.79, 0.43, side * 0.16);
      }
      city.block(limestone, side * 1.99, -1, 0.44, 1.33, h * 0.72, 4.72, 0.48);
      city.block(slate, side * 3.02, -1, 0, 1.48, h * 0.52 + random() * 1.12, 2.12, 0.62);
      city.block(slate, side * 3.16, h * 0.47, 0, 0.61, 2.91, 0.84, 0.27);
      city.tie(limestone, 0.9, 0.63, 0.85, side * 3.07, h * 0.51, side * 1.85, h * 0.87);
      for (let y = h - 2.53; y > 1; y -= 3.44) {
        windows.block(iron, side * 0.74, y, 1.98, 0.66, 1.73, 0.06);
        windows.block(basalt, side * 0.74, y - 0.19, 2, 0.97, 0.21, 0.15);
        windows.block(iron, side * 0.74, y + 1.67, 1.98, 0.66, 0.48, 0.06, 0.15);
      }
    }
    city.block(limestone, 0, h, 0, 4.51, 0.4, 4.38);
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const drop = broken && i === 1;
        city.block(slate, 1.73 * i, h + 0.35, side * 1.69, 0.62, drop ? 1.2 : 3.32, 0.73);
        if (!drop) city.block(limestone, 1.73 * i, h + 3.48, side * 1.69, 0.77, 0.23, 0.85);
      }
      city.arch(-0.86, h + 3, side * 1.69, 0.61, 0.65, 0, 1, 5);
      if (!broken) city.arch(0.86, h + 3, side * 1.69, 0.61, 0.65, 0, 1, 5);
      for (const sign of [-1, 1]) {
        if (broken && sign === 1) continue;
        const u = sign * 1.89;
        city.block(basalt, u, h + 0.24, side * 1.89, 0.48, 4.11, 0.48, 0.78);
        city.block(slate, u, h + 4.23, side * 1.89, 0.54, 1.5 + random(), 0.54, 0.13);
      }
    }
    if (!broken) {
      city.block(basalt, 0, h + 3.71, 0, 4.36, 0.39, 4.36);
      city.block(patina, 0, h + 4.11, 0, 3.68, 1.12, 3.68, 0.68);
      city.block(slate, 0, h + 5.13, 0, 2.58, 1.03, 2.58, 0.89);
      city.block(patina, 0, h + 6.09, 0, 2.71, 3.27, 2.71, 0.067);
      city.block(iron, 0, h + 8.73, 0, 0.17, 2, 0.17, 0.38);
    }
  }
  // Separate the old road into drowned spans and two fragments that
  // now draw the sea upwards. Keep the eclipse visible in the west gap.
  const streams = new Undertow();
  overturn(hanging, streams, shoals, -25.34, 12.69, -27, 0.607, -0.113, 0.618);
  overturn(hanging, streams, shoals, -33, 21.2, 29, 2.02, 0.427, 0.87);
  spire(-33, -72, 0.54, 1.46, 7.7, true);
  causeway(-79, -5, 0.836, 3, 9, 4.2, 0.054);
  causeway(-32, -30, 0.7, 6, 5.2, 1.92, -0.046);
  causeway(-54, -37, 0.46, 4, 5.09, 2.23);
  causeway(-27, -10, 0.56, 3, 4.1, 0.96);
  causeway(-7, -52, -0.39, 6, 8.7, 7.6, -0.05);
  causeway(21, -34, -1.31, 5, 7.88, 7.2);
  causeway(33, 17, -2.27, 5, 6.7, 4.8);
  causeway(-35, 31, 0.26, 7, 7.2, 6.09);
  causeway(-61, 16, -0.69, 3, 7.6, 6.2);
  causeway(-48, -3, -1.75, 3, 5.3, 3.41);
  for (const [x, z, s, h] of [
    [-7, -52, 1.4, 9.5],
    [29, -60, 1.2, 13],
    [41, -26, 1.65, 23],
    [63, 18, 2.65, 17],
    [27, 32, 0.96, 7.1],
    [-55, 26, 1.47, 9.3],
    [-81, -6, 2.6, 26],
  ] as const)
    spire(x, z, Math.atan2(4 - x, -z), s, h, x !== 63);

  // A receding row of ruined quays and broken chimneys, kept lower under
  // the sun. Distant buildings are silhouettes without interior geometry.
  for (let i = 0; i < 102; i++) {
    const a = (i * tau) / 102,
      r = 65 + random() * 44,
      low = Math.abs(a - 0.588) < 0.34;
    const w = 3 + random() * 5,
      h = (2 + random() ** 2 * 17) * (low ? 0.31 : 1);
    const x = 4 - r * Math.sin(a),
      z = -r * Math.cos(a);
    city.at(x, waterline, z, a + random() * 0.42, (random() - 0.5) * 0.12);
    city.block(slate, 0, -1, 0, w, h + 1, w * 0.82);
    for (let j = 0; j < 4; j++) {
      const u = (random() - 0.5) * w;
      city.block(basalt, u, h - 0.4, 0, 0.27 + random(), 0.47 + random() * 3, w * 0.38, 0.84);
    }
    if (i % 3 === 0) city.block(limestone, 0, h - 0.87, 0, w * 1.09, 0.32, w * 0.89);
  }

  // Crystalline outcrops pierce the abandoned flood works. Keep the broad
  // western channel open between them so that the low bridge is reflected.
  function reef(x: number, z: number, w: number, h: number, n: number) {
    shoals.mark(x, z, w * 0.84);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i / n) * w,
        scale = 1 - i / n;
      const rise = h * (0.24 + 0.8 * random()) * scale;
      const width = w * (0.11 + random() * 0.19) * (0.44 + scale);
      city.at(x + Math.sin(a) * r, waterline, z + Math.cos(a) * r, a * 0.75);
      city.crag(width, rise);
    }
  }
  for (const [x, z, width, height, n] of [
    [-10.8, -8.8, 3.1, 2.8, 26],
    [-7.1, -4.2, 1.84, 1.59, 17],
    [-8.68, 2.4, 2.53, 2.17, 24],
    [-5.22, 5.4, 1.61, 1.43, 15],
    [-2.83, 9.35, 2.4, 1.05, 19],
    [0.26, 7.3, 1.25, 0.74, 11],
    [7.94, 9.12, 1.83, 1.44, 18],
    [15.6, 5.86, 2.3, 1.93, 21],
    [16.25, -1.86, 2.46, 2.29, 20],
    [11.1, -9.32, 4.1, 2.63, 29],
    [6.31, -10.1, 2.54, 2.02, 21],
    [-2.15, -10.45, 1.99, 1.45, 14],
    [-23, -13, 3.4, 2.57, 23],
    [-16.3, 8.72, 4.4, 2.17, 27],
    [-4.28, 20.4, 5.5, 2.87, 21],
    [14.36, 14.14, 4.75, 3.23, 27],
    [27.5, 3, 5.8, 4.66, 24],
    [24, -17, 4.91, 3.67, 23],
  ] as const)
    reef(x, z, width, height, n);
  for (const contour of [LAST_LIGHT_DATA.contours.main, LAST_LIGHT_DATA.contours.upper]) {
    contour.forEach((a, i) => {
      const b = contour[(i + 1) % contour.length]!;
      const x = a[0]!,
        z = a[2]!,
        x1 = b[0]!,
        z1 = b[2]!;
      const length = Math.hypot(x1 - x, z1 - z);
      for (let j = 0; j < length; j++)
        shoals.mark(x + ((x1 - x) * j) / length, z + ((z1 - z) * j) / length, 0.83);
    });
  }
  for (const x of [-10.8, -2.25, 1.85, 5.95]) shoals.mark(x, -10.2, 1.96);

  // Remains of the tidal machinery: a double-rimmed wheel with fragments of
  // the drive rack still attached to the upper quadrant, seized among scree.
  const studs = new Stonework(seed(139));
  function engine(x: number, z: number, angle: number, tilt: number, scale: number) {
    const m = machines.at(x, waterline - 0.55, z, angle, tilt, scale);
    studs.at(x, waterline - 0.55, z, angle, tilt, scale);
    const point = (i: number, r: number): XY => [Math.cos((i * tau) / 48) * r, Math.sin((i * tau) / 48) * r];
    for (let i = -6; i <= 29; i++) {
      if (i > 21 && i < 25) continue;
      const ironRim = i % 7 === 1 || i % 9 === 4 ? copper : patina;
      const [ax, ay] = point(i, 4.18);
      if (i % 2 === 0) {
        studs.block(iron, ax, ay - 0.074, 0.505, 0.144, 0.14, 0.061);
        studs.block(salts, ax, ay - 0.041, 0.547, 0.084, 0.084, 0.059, 0.77);
      }
      studs.cut(
        i % 3 === 0 ? copper : basalt,
        0.469,
        0.069,
        point(i, 4.01),
        point(i, 4.063),
        point(i + 1, 4.063),
        point(i + 1, 4.01),
      );
      studs.cut(iron, 0.47, 0.064, point(i, 4.26), point(i, 4.31), point(i + 1, 4.31), point(i + 1, 4.26));
      for (const depth of [-0.35, 0.35]) {
        m.cut(ironRim, depth, 0.21, point(i, 4), point(i, 4.31), point(i + 1, 4.31), point(i + 1, 4));
        if (i % 2 === 0) m.tie(copper, depth, 0.29, 0.26, ...point(i, 3.95), ...point(i, 4.42));
      }
      m.cut(basalt, 0, 0.88, point(i, 3.36), point(i, 3.51), point(i + 1, 3.51), point(i + 1, 3.36));
      m.tie(iron, 0, 0.11, 0.58, ...point(i, 3.36), ...point(i, 4.22));
      if (i % 4 === 0) {
        m.tie(patina, 0, 0.25, 0.63, ...point(i, 0.48), ...point(i, 3.53));
        m.tie(copper, 0.33, 0.081, 0.075, ...point(i, 0.65), ...point(i, 3.47));
        m.tie(iron, 0, 0.17, 0.32, ...point(i, 0.85), ...point(i + 1, 3.42));
      }
      if (i <= 10 || i >= 18)
        m.cut(basalt, 0, 0.73, point(i, 4.12), point(i, 4.59), point(i + 0.57, 4.59), point(i + 0.57, 4.12));
    }
    for (let k = 0; k < 12; k++) {
      const i = k * 4;
      const [ax, ay] = point(i, 0.67);
      studs.block(iron, ax, ay - 0.088, 0.796, 0.176, 0.176, 0.117, 0.85);
      studs.block(salts, ax, ay - 0.048, 0.876, 0.089, 0.096, 0.064, 0.83);
      m.cut(copper, 0, 1.52, point(i, 0.3), point(i, 0.84), point(i + 4, 0.84), point(i + 4, 0.3));
      m.cut(iron, 0, 2.1, point(i, 0), point(i, 0.43), point(i + 4, 0.43), point(i + 4, 0));
    }
    // Slanted supports splay out from the axle. Loose strips catch the wind.
    for (const side of [-1, 1]) {
      m.tie(basalt, side * 0.87, 0.42, 0.35, side * 2, -3.3, 0, 0.13);
      m.tie(slate, side * 0.91, 0.36, 0.27, -side * 1.69, -3.3, 0, 0.13);
    }
    for (let k = 0; k < 7; k++) {
      const a = 2.16 + k * 0.154,
        b = 0.78 * random();
      const [u, h] = point((a * 48) / tau, 4.1);
      m.tie(iron, 0.32, 0.043, 0.043, u, h, u + 0.14, h - 1.1 - b);
    }
    if (scale < 1.2) return;
    hanging.at(x - 2.28 * scale, waterline, z - 0.14, angle, -0.18, scale);
    hanging.block(timber, 0, -1, 0, 0.21, 7.28, 0.2, 0.65);
    hanging.block(salts, 0, 5.32, 0, 0.21, 0.105, 0.21);
    hanging.ribbon(0, 6.21, 0, 2.07);
  }
  engine(-16.3, 8.72, 1.48, 1.1, 0.92);
  engine(24, -17, -0.46, 0.68, 1.36);

  // Half-sunk quay piles, mooring irons, loose boards and the remains of a
  // pulley gantry give scale between the promenade and the distant viaduct.
  for (const [x, z, yaw, scale] of [
    [-9.62, -1.1, 1.13, 1.1],
    [-7.86, 8.7, 2.27, 0.81],
    [0.13, 13.4, 2.9, 1.22],
    [10.05, 11.76, -2.47, 0.73],
    [19.15, 2.2, -1.33, 0.93],
    [17.45, -7.66, -0.64, 1.37],
  ] as const) {
    const m = machines.at(x, waterline, z, yaw, -0.095, scale);
    for (let i = 0; i < 3; i++) {
      const u = i * 1.75,
        h = 0.45 + random() * 1.85;
      shoals.mark(x + u * Math.cos(yaw), z - u * Math.sin(yaw), 0.59);
      m.block(timber, u, -1, 0, 0.39, h + 1, 0.45, 0.84);
      m.block(basalt, u, h - 0.24, 0, 0.43, 0.12, 0.46);
      m.block(copper, u, h - 0.39, 0, 0.42, 0.07, 0.44);
      m.block(timber, u - 0.06, h - 0.06, 0, 0.13, 0.29 * random() + 0.08, 0.31, 0.52);
      if (i === 0 && scale > 1) {
        m.block(iron, 0, h - 0.09, 0, 0.086, 1.28, 0.086);
        m.ribbon(0, h + 1.17, 0, 1.36);
      }
    }
    m.tie(timber, 0.29, 0.25, 0.12, -0.2, 0.32, 3.91, 0.66);
    m.tie(basalt, 0.29, 0.15, 0.15, 1.81, 0.78, 2.78, -0.35);
    for (let i = 0; i < 7; i++) m.block(basalt, 1.75, 0.64 + i * 0.045, 0, 0.43, 0.027, 0.48);
  }
  for (let i = 0; i < 96; i++) {
    const a = random() * tau,
      r = 8.3 + random() * 18;
    const x = 4 + r * 1.35 * Math.sin(a),
      z = r * Math.cos(a);
    const length = 0.19 + random() ** 2 * 1.31;
    debris.at(x, waterline, z, random() * tau, (random() - 0.5) * 0.31);
    debris.block(
      random() > 0.27 ? timber : iron,
      0,
      -0.047,
      0,
      length,
      0.065 + random() * 0.074,
      0.12 + random() * 0.23,
      0.93,
      0,
      -1,
    );
  }

  // Torn sections of the iron water main along the closest aqueduct.
  // Vines settle just under the iron brackets and the salt-stained cornices.
  const braces = machines;
  braces.at(-35, waterline, 31, 0.26);
  const vines = seed(179);
  for (const i of [1, 2, 4, 5, 6]) {
    const u = i * 7.2;
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1]) {
        const z = side * 1.61,
          t = u + edge * 0.58;
        braces.block(patina, t, 0.86, z, 0.092, 5.13, 0.146);
        for (let k = 0; k < 4; k++) {
          const y = 1.13 + 1.36 * k;
          braces.block(copper, t, y, z, 0.16, 0.093, 0.195);
        }
      }
      braces.block(slate, u, 4.9, side * 1.63, 0.57, 0.14, 0.44);
      braces.block(basalt, u, 5.14, side * 1.66, 0.51, 0.13, 0.35);
      braces.block(patina, u, 6.18, side * 1.68, 0.42, 0.83, 0.27);
      braces.block(copper, u, 6.83, side * 1.69, 0.55, 0.19, 0.31);
      braces.block(iron, u, 7.04, side * 1.67, 0.29, 1.63, 0.33);
      for (let k = 0; k < 13; k++) {
        const a = u + (vines() - 0.5) * 2.14;
        const b = 5.89 - vines() * 1.24;
        braces.tie(
          k % 3 === 1 ? basalt : 0x3b4c2f,
          side * 1.83,
          0.033 + vines() * 0.08,
          0.049,
          a,
          5.96,
          a - 0.13 * vines(),
          b,
        );
      }
    }
  }

  const time = { value: clock.value };
  const uniforms = { time, grain: { value: f.noise } };
  city.mount(scene, 'ruins', uniforms);
  windows.mount(scene, 'windows', uniforms);
  hanging.mount(scene, 'inverted', uniforms);
  machines.append(studs);
  machines.mount(scene, 'bones', uniforms);
  debris.mount(scene, 'debris', uniforms);
  streams.mount(scene, uniforms);
  tideSky(scene, f, time, shoals);
  return () => {
    time.value = clock.value;
  };
}
