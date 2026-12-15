import * as T from 'three';
import { skyProfile, skyRuins } from './tide-skyline';
import { type Foundry, mesh, seed } from './forge';

export const waterline = -2.15;
export const sunset = `
  const vec3 eclipse = normalize(vec3(-${skyProfile.west},.295,-1.));
  const float diskRadius=.101;
  uniform float time;
  uniform sampler2D grain;
  float noiseAt(vec2 p) { return texture2D(grain,p).r; }
  // The showroom can orbit far outside the diorama. Suspend atmospheric
  // extinction there, otherwise all geometry fades into one solid colour.
  float seaAir() {
    return 1.-smoothstep(21.,69.,length(cameraPosition-vec3(5.,2.,0.)));
  }
  vec3 horizon(vec3 d) {
    float forward=max(0.,dot(normalize(d.xz+vec2(0.,.0001)),normalize(eclipse.xz)));
    return vec3(.088,.142,.163) + vec3(.087,.102,.097)*pow(forward,3.)
         + vec3(.175,.141,.107)*pow(forward,38.);
  }
`;
export const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Seamless field of irregular cells for the folds of the clouds. Generating
// this once avoids a neighbourhood search at each octave of every sky pixel.
function billows() {
  const n = 9,
    size = 256,
    rand = seed(811);
  const cells = Array.from({ length: n * n }, () => [rand(), rand(), rand() * 0.28] as const);
  const bytes = new Uint8Array(size * size);
  for (let i = 0; i < bytes.length; i++) {
    const x = ((i % size) * n) / size,
      y = (Math.floor(i / size) * n) / size;
    let distance = 2;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 1; k++) {
        const [a, b, r] = cells[((j + n) % n) * n + ((k + n) % n)]!;
        distance = Math.min(distance, (k + a - x) ** 2 + (j + b - y) ** 2 - r);
      }
    }
    bytes[i] = T.MathUtils.clamp(197 - distance * 210, 0, 255);
  }
  const texture = new T.DataTexture(bytes, size, size, T.RedFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Both halves of the world turn around the same bearing. The height of the
// drowned coastline also sets the slope of the hanging buildings.
const ceiling = `
  const vec2 north = normalize(eclipse.xz);
  const vec2 east = vec2(-north.y,north.x);
  vec2 bearing(vec3 d){
    return vec2(dot(d.xz,east),dot(d.xz,north));
  }
  float shoreHeight(vec2 h){
    // h = (sin(azimuth),cos(azimuth)); avoid a seam in the texture derivatives.
    return ${skyProfile.base}+${2 * skyProfile.swell}*h.x*h.y
         + ${skyProfile.tilt}*h.x-${skyProfile.sag}*h.y*(4.*h.y*h.y-3.);
  }
  const vec2 pole = vec2(0.,length(eclipse.xz)/(1.+eclipse.y));
  const float poleScale = 1.23;
  const float inclination = .28;
  float crestAt(float s) {
    return -.027-.019*exp(-abs(s)*9.)+.51*s*s-.014*s;
  }
  vec2 turn(vec2 p,float a){
    float s=sin(a),c=cos(a);
    return mat2(c,s,-s,c)*p;
  }
`;

const sky =
  sunset +
  ceiling +
  `
  varying vec3 dir;
  uniform sampler2D folds;
  float cloud(vec2 p) { return texture2D(folds,p).x; }
  const vec3 spume=vec3(.56,1.03,.89);
  const vec3 bone=vec3(1.24,1.03,.77);

  // Project distance from the swallowed sun onto the local tangent plane.
  // The silver edge splits into different currents above and below the cut.
  vec3 umbra(vec2 p,float r,vec3 air){
    vec2 n=p/max(.0001,length(p));
    vec2 orbit=turn(n,.041*time);
    float eddy=noiseAt(.44*orbit);
    float scar=noiseAt(2.7*orbit+vec2(r*.8,0.));
    float grainy=noiseAt(p*14.+orbit*4.9);
    float rim=diskRadius+.0027*(eddy-.5)+.0013*(scar-.5);
    float e=r-rim;
    float breakage=smoothstep(.26,.78,.55*eddy+.31*scar+.14*grainy);
    float current=clamp(.51+.54*dot(n,vec2(.46,-.81))+.29*(eddy-.5),.0,1.);
    vec3 c=mix(spume,bone,current);
    float ray=.16+.84*breakage;
    vec3 abyss=vec3(.0005,.0015,.0032);
    float w=exp(-abs(e)*95.);
    abyss+=w*(vec3(.009,.016,.026)+vec3(.042,.078,.089)*scar);
    air=mix(abyss,air,smoothstep(-.0006,.0014,e));
    air+=c*exp(-abs(e)*106.)*ray*(.42+current*1.34);
    air+=c*exp(-abs(e)*706.)*(1.6+5.7*current)*ray;
    // A displaced sliver of the dark limb is still visible under the surf.
    float echo=length((p+vec2(.012,-.009))*vec2(1.,.96))-.092;
    float arc=smoothstep(.18,.58,dot(n,vec2(.88,-.47)))*smoothstep(.005,.021,-e);
    air+=spume*(.13+.86*breakage)*exp(-abs(echo)*409.)*arc;
    return air;
  }

  // Compression waves in the overturned sea. Each incoming crest splits
  // around the same blind spot, taking the surface foam into orbit.
  vec3 undertow(vec3 bg,vec2 p,float r,float wisp){
    float reach=(1.-smoothstep(.21,.86,r))*smoothstep(.063,.118,r);
    vec2 axis=turn(p,-inclination);
    float s=axis.x;
    vec2 flow=turn(p,1.22*log(r+.027)-.71+sin(.064*time)*.032);
    float slip=.48*noiseAt(flow*3.1+vec2(.008,0.)*time)+
               .29*noiseAt(flow*8.7-vec2(0.,.006)*time)+.23*wisp;
    float offset=(slip-.5)*(.03+.13*r);
    float wake=flow.y+.29*flow.x+.016+offset;
    vec2 foamUV=vec2(flow.x+time*.008,wake*7.);
    float surf=noiseAt(foamUV*3.);
    float torn=.43*surf+.31*noiseAt(foamUV*7.)+.26*slip;
    float wave=wake-.057*r-.016;
    float white=exp(-abs(wave)*264.)+exp(-abs(wake-.005)*121.)*.71;
    float foam=smoothstep(.36,.76,torn);
    vec3 milk=mix(vec3(.18,.78,.77),bone,smoothstep(.08,.49,-p.x+.19));
    bg*=1.-reach*.84*smoothstep(-.004,.01,wave)*(1.-smoothstep(.018,.052,wave));
    bg+=milk*reach*(.068+1.67*foam)*(white+.31*exp(-abs(wave)*40.));
    bg+=milk*reach*.54*smoothstep(.45,.86,torn)*exp(-abs(wake+.035)*31.);
    // Light glancing along the torn lower face of the sea passes in
    // front of the black disc; a gap in the strands keeps its centre dark.
    float plane=axis.y-crestAt(s);
    float rip=plane+offset*.52;
    float span=1.-smoothstep(.105,.41,abs(s));
    float salt=.57*noiseAt(vec2(2.1*s+.025*time,21.*rip))+
               .43*noiseAt(vec2(6.*s+.064*time,52.*rip));
    float gap=smoothstep(.02,.12,abs(s+.041));
    span*=.31+.69*gap;
    float fracture=abs(rip+.006*(salt-.5));
    float ray=exp(-fracture*642.)+.49*exp(-abs(rip-.006)*317.)+.18*exp(-fracture*48.);
    float under=exp(-abs(rip+.011)*86.)*(.58+.42*salt);
    bg*=1.-span*.93*under;
    bg+=mix(bone,spume,.46+.49*gap)*span*ray*(.28+gap*2.32)*(.24+salt*1.53);
    return bg;
  }

  void main(){
    vec3 d=normalize(dir);
    vec2 h=bearing(d);
    vec2 a=h/max(.001,length(h));
    float alt=asin(clamp(d.y,-1.,1.));
    float coast=alt-shoreHeight(a);
    vec2 p=h/max(.72,1.+d.y);
    vec2 o=(p-pole)*poleScale;
    float r=length(d-eclipse);
    vec2 local=vec2(h.x,d.y*length(eclipse.xz)-h.y*eclipse.y);
    vec2 wind=vec2(-.004,.001)*time;
    float gust=noiseAt(p*1.7+wind);
    float spray=noiseAt(p*6.8+wind*1.9);
    float tide=noiseAt(p*.78+wind*.34);
    float turbulence=(gust-.5)*.8+(spray-.5)*.2;
    float surge=1.-smoothstep(.08,.74,r);
    float fire=exp(-3.4*r);
    // A spiral of denser vapour crossing the ordinary storm deck. Rotate
    // points faster near the centre and stretch their cross section.
    float spiral=log(r+.035)*2.18+time*.008+turbulence*.17;
    vec2 q=turn(o,spiral);
    q=vec2(q.x*.86,q.y*1.27)+vec2(-.04,.025)+wind*.4;
    float broad=cloud(q*.59);
    float narrow=cloud(q*1.42-wind*.6);
    float veins=noiseAt(q*4.1+wind);
    float fine=noiseAt(q*11.-wind*.95);
    float field=.33*broad+.13*narrow+.24*gust+.17*tide+.14*veins+.075*fine+.08*spray;
    float shadow=.73*cloud(q*.59-normalize(q+vec2(.0001))*.021)+.27*cloud(q*1.42-vec2(.029,.0)-wind*.6);
    float facet=clamp(.48+1.87*(broad*.73+narrow*.27-shadow)+.44*(fine-.5),0.,1.);
    float strip=abs(q.y+.215*q.x-.028);
    float arm=exp(-strip/(.025+.27*r));
    float rib=exp(-strip/(.009+.064*r));
    field+=.14*arm-.09*(1.-arm)*surge-.23*(1.-smoothstep(.09,.17,r));
    float mass=smoothstep(.553,.665,field);
    float rim=1.-smoothstep(.58,.74,field);
    vec3 glow=mix(vec3(.30,.52,.58),bone,surge*.77);
    vec3 air=mix(vec3(.11,.21,.25),vec3(.023,.072,.103),smoothstep(.1,.78,d.y));
    air+=vec3(.16,.26,.25)*(.71*gust+.27*tide+.4*spray);
    air+=glow*(.13+.91*fire)*(.39+.79*gust);
    vec3 bank=mix(vec3(.065,.113,.149),vec3(.006,.017,.035),smoothstep(.1,.6,d.y));
    bank+=vec3(.036,.062,.075)*(.5*narrow+.5*spray);
    bank*=.25+.42*tide+facet*.59;
    bank+=glow*(.061+fire*.58)*(.14*facet+rim*(.22+.86*facet));
    bank+=glow*pow(rim,4.)*(.14+fire*.49)*(.35+facet);
    vec3 bg=mix(air,bank,mass);
    bg+=spume*surge*(.18+.82*veins)*rib*(.3+.9*facet);
    // Strain the incoming cloud banks into long torn streaks of surf.
    vec2 swirl=turn(o,1.16*log(.035+r)-.5+.03*time+turbulence*.12);
    float rift=swirl.y+.12*swirl.x;
    vec2 wake=vec2(swirl.x*.74,rift*4.4);
    float film=.52*noiseAt(wake*2.7+wind)+.31*noiseAt(wake*6.8-wind)+.17*fine;
    float curl=abs(rift+.025*(film-.5)-.01);
    float streaks=smoothstep(.37,.73,film)*exp(-curl/(.018+.036*r));
    bg*=1.-.86*surge*exp(-abs(r-.109)*13.)*(1.-.59*streaks);
    bg+=spume*streaks*(.07+1.5*surge);


    // The sea is overhead. Bright capillaries travel against the wind
    // along the tilted underside; the broken edge sheds sheets of spray.
    float altitude=mix(coast,alt-.5,smoothstep(.87,.997,d.y));
    float edge=altitude+.13*turbulence+.046*(tide-.5);
    vec2 current=vec2(p.x-p.y*.38,edge+.072*turbulence);
    float foam=noiseAt(current*vec2(2.4,6.8)+vec2(.008,-.004)*time);
    float shoal=noiseAt(current*vec2(1.3,2.9)+wind*.5);
    float filaments=noiseAt(current*vec2(4.8,22.)+vec2(.012,-.009)*time);
    float wave=.46*foam+.25*filaments+.29*shoal;
    float breakLine=edge+.088*(wave-.5);
    vec3 deep=mix(vec3(.002,.008,.019),vec3(.023,.074,.083),smoothstep(.26,.67,wave));
    float light=exp(-abs(breakLine)*4.3);
    deep+=vec3(.019,.082,.109)*smoothstep(.43,.73,wave)*(.28+light);
    deep+=spume*pow(smoothstep(.4,.95,wave),3.)*(.11+.35*light);
    deep=mix(deep,bank,.46*smoothstep(.42,.76,field));
    // Long, luminous fissures shear through the waves overhead. Both
    // shoulders border the same trough but catch light at different depths.
    float seam=altitude+.09*(shoal-.5)+.14*turbulence+.024*(filaments-.5);
    float depth=seam-.18-.10*h.x-.097*h.y;
    float ribs=exp(-abs(depth)*149.)+.43*exp(-abs(depth-.029-.037*(foam-.5))*201.);
    float abyss=exp(-abs(depth-.037)*27.);
    float flash=smoothstep(.23,.74,shoal+.18*(gust-.5));
    deep*=1.-.91*abyss;
    vec3 lightSea=mix(vec3(.061,.38,.43),vec3(.36,.98,.76),smoothstep(.36,.71,tide));
    deep+=lightSea*flash*(.14*exp(-abs(depth)*8.)+.82*ribs)*(.4+.64*filaments);
    float lip=exp(-abs(breakLine)*32.);
    deep+=spume*lip*(.06+.65*wave*wave)*(.17+surge*.65);
    // A narrow sky of its own under the high waterline. Silvery
    // backlighting separates the overturned houses from the vapour.
    float gleam=exp(-abs(edge+.106)*9.4);
    bg+=vec3(.16,.37,.35)*gleam*(.24+1.48*wave)*(.22+.93*gust);
    bg=mix(bg,deep,smoothstep(-.028,.014,breakLine));
    vec2 falls=(p+vec2(.13,-.05))*vec2(1.,.76);
    float brine=noiseAt(falls*7.+vec2(0.,-.09)*time);
    float trail=noiseAt(a*5.1+vec2(.42,.0)*turbulence*.12);
    float veil=smoothstep(.44,.84,.56*trail+.21*gust+.23*brine);
    float rain=smoothstep(-.31,.0,edge+.065*(brine-.5))*(1.-smoothstep(.0,.083,edge));
    bg=mix(bg,vec3(.075,.158,.177)+.08*fire,.47*rain*veil*smoothstep(.07,.12,r));
    if(r<.86) bg=undertow(umbra(local,r,bg),o,r,spray);
    // Crosswind and surface fog obscure the bottom of the opening.
    vec2 scud=vec2(p.x+.41*p.y,d.y*5.2)+wind;
    float low=.46*noiseAt(scud*1.35)+.32*noiseAt(scud*3.)+.22*spray;
    float slash=abs(d.y-.127-h.x*.13+.073*(low-.5));
    float shreds=(1.-smoothstep(.002,.027,slash))*smoothstep(.28,.69,low);
    bg=mix(bg,bank*.71+vec3(.014,.032,.039),.73*shreds);
    bg=mix(horizon(d),bg,smoothstep(.009,.089+low*.049,d.y));
    gl_FragColor=vec4(bg,1.);
` +
  finish;

// Three crossing swell trains carry the near flotsam and split the reflection
// into short dashes. Keep the same phases in the geometry and normal passes.
export const swell = `
  vec3 swellAt(vec2 p) {
    vec3 phase=vec3(dot(p,vec2(.57,1.04))+time*1.15,
                    dot(p,vec2(-1.41,.62))-time*1.44,
                    dot(p,vec2(1.,2.81))+time*1.93);
    vec3 slope=cos(phase)*vec3(.135,.067,.041);
    return vec3(dot(slope,vec3(.57,-1.41,1.)),
                dot(sin(phase),vec3(.135,.067,.041)),
                dot(slope,vec3(1.04,.62,2.81)));
  }
`;
// A world-space map of footings. The water uses the same projected shape
// for the broken reflection, the dark contact band and moving whitewater.
export class Shoals {
  private size = 384;
  private texels = new Uint8Array(this.size * this.size);
  mark(x: number, z: number, r: number) {
    const scale = this.size / 144,
      sx = this.size * 0.5 + x * scale,
      sz = this.size * 0.5 + z * scale;
    const radius = r * scale,
      reach = radius + scale * 1.75;
    for (let j = Math.max(0, Math.floor(sz - reach)); j < Math.min(this.size, sz + reach); j++) {
      for (let i = Math.max(0, Math.floor(sx - reach)); i < Math.min(this.size, sx + reach); i++) {
        const dist = Math.hypot(i + 0.5 - sx, j + 0.5 - sz);
        const shade = 1 - T.MathUtils.smoothstep(dist, radius * 0.5, reach);
        const index = j * this.size + i;
        this.texels[index] = Math.max(this.texels[index]!, shade * 255);
      }
    }
  }
  map() {
    const mask = new T.DataTexture(this.texels, this.size, this.size, T.RedFormat);
    mask.minFilter = mask.magFilter = T.LinearFilter;
    mask.needsUpdate = true;
    return mask;
  }
}
const sea =
  sunset +
  swell +
  `
  uniform sampler2D shoreline;
  float shore(vec2 p){
    return texture2D(shoreline,clamp(p/144.+.5,vec2(.0),vec2(1.))).r*
           (1.-smoothstep(68.,72.,max(abs(p.x),abs(p.y))));
  }
  varying vec3 pos;
  void main(){
    vec3 d=normalize(pos-cameraPosition);
    vec2 p=pos.xz;
    vec2 line=normalize(eclipse.xz);
    vec2 wind=vec2(dot(p,line.yx*vec2(-1.,1.)),dot(p,line));
    float detail=1.-smoothstep(.24,1.3,length(fwidth(p)));
    vec3 wave=swellAt(p)*(.06+.94*detail);
    vec2 drift=wind*vec2(.165,.49)+vec2(-.013,.139)*time;
    float ripple=noiseAt(drift);
    float current=noiseAt(wind*.058-vec2(time*.009,time*.026));
    float spray=noiseAt(drift*2.1-vec2(time*.07,0.)+current*.16);
    vec2 lean=wave.xz+vec2(ripple-.51,spray-.5)*vec2(.28,.38)*detail;
    vec3 n=normalize(vec3(-lean.x,1.,-lean.y));
    vec3 reflected=reflect(d,n);
    float dist=distance(pos,cameraPosition);
    float gloss=pow(1.-clamp(dot(-d,n),0.,1.),3.);
    vec3 c=mix(vec3(.002,.007,.013),vec3(.025,.076,.086),
               clamp(.18+wave.y*1.4+current*.46+.29*ripple,0.,1.));
    c+=vec3(.061,.089,.107)*gloss*(.41+.75*spray);
    float align=max(0.,dot(normalize(d.xz+vec2(.0001)),line));
    float halo=pow(align,61.);
    // Fold the reflected corona across the actual wave normals. Rough
    // water at a distance broadens the glints without relighting the disc.
    float offAxis=length(reflected-eclipse);
    float roughness=.033+.049*(1.-detail);
    float edge=(offAxis-diskRadius)/roughness;
    float spec=exp(-edge*edge)*detail;
    float shade=.4+.6*smoothstep(.036,.125,offAxis);
    c*=shade;
    float sunlight=smoothstep(.39,.71,ripple*.66+spray*.34+wave.y*.5);
    vec3 shaft=mix(vec3(.36,.82,.74),vec3(1.04,.92,.75),smoothstep(.0,.26,reflected.y));
    c+=shaft*(.29*halo*sunlight*gloss*shade+.87*spec);
    c+=vec3(.54,.49,.43)*pow(align,172.)*smoothstep(.59,.77,spray-.47*wave.y)*gloss;
    vec2 sight=normalize(d.xz+vec2(.0001));
    vec2 shear=vec2(spray-.5,ripple-.5)*1.7;
    float atFoot=shore(p);
    float silhouette=shore(p+sight*1.9+shear*.45)*.7+
                     shore(p+sight*5.35+shear)*.46+
                     shore(p+sight*10.+shear*2.)*.25;
    c*=1.-clamp(atFoot*.63+silhouette,0.,.71);
    float lace=noiseAt(wind*vec2(.52,.73)+current*.34+time*.061);
    float breakers=smoothstep(.3,.85,atFoot)*smoothstep(.56,.74,.54*lace+.34*spray+.19*ripple+.38*wave.y);
    float crest=max(breakers,smoothstep(.75,.866,.8*ripple+.23*spray+.75*wave.y+.18*(current-.5)));
    c=mix(c,vec3(.325,.433,.462),crest*(.43+.52*spray));
    c=mix(c,horizon(d),smoothstep(14.,99.,dist)*.95*seaAir());
    gl_FragColor=vec4(c,1.);
` +
  finish;

// The inverted city is a single distant mesh sharing the sky's clock. Its
// original kilometre-scale positions give the towers a little parallax.
// Compress only clip-space depth into the final metres of the camera range.
function hangingShore(
  dome: T.Object3D,
  uniforms: { time: { value: number }; grain: { value: T.DataTexture } },
) {
  const coast = mesh(
    dome,
    skyRuins(),
    new T.ShaderMaterial({
      uniforms,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.OneFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
      vertexShader: `
      attribute float burial, patina;
      varying vec3 sight, face;
      varying float level, fog;
      void main(){
        face=normal;
        level=burial;
        fog=patina;
        // The catalogue camera orbits outside the diorama. Suppress
        // parallax there so the skyline still meets the overhead tide.
        sight=position-cameraPosition*(1.-smoothstep(30.,105.,length(cameraPosition)));
        vec4 projected=projectionMatrix*vec4(mat3(viewMatrix)*sight,1.);
        projected.z=projected.w*(1.-(1500.-length(sight))*.000000141);
        gl_Position=projected;
      }`,
      fragmentShader:
        sunset +
        ceiling +
        `
      varying vec3 sight, face;
      varying float level, fog;
      void main(){
        vec3 d=normalize(sight);
        vec2 p=bearing(d)/(1.+d.y);
        float chop=noiseAt(p*2.7+vec2(-.004,.001)*time);
        float brine=noiseAt(p*11.+vec2(.01,-.004)*time);
        float foam=level+.064*(chop-.5)+.029*(brine-.5);
        float nearSun=exp(-3.3*length(d-eclipse));
        float haze=smoothstep(.1,1.,fog);
        float glint=max(0.,dot(face,normalize(eclipse-.88*d)));
        vec3 stone=vec3(.004,.011,.018)*(.47+.44*brine+.3*fog);
        stone+=vec3(.071,.145,.168)*glint;
        vec3 vapour=vec3(.086,.151,.174)+vec3(.31,.32,.31)*nearSun;
        float mist=clamp(.29*haze+.046*chop+.044*brine,.0,1.);
        vec3 c=mix(stone,vapour,mist);
        float opacity=(1.-smoothstep(-.025,.023,foam))*(.98-.14*haze);
        gl_FragColor=vec4(c,opacity);
    ` +
        finish,
    }),
  );
  coast.name = '倒悬海岸';
  coast.frustumCulled = false;
  coast.renderOrder = dome.renderOrder + 1;
  // Keep the catalogue bounding box inside the dome.
  coast.scale.setScalar(0.1);
}

// Chips torn from the viaduct drift in broken shoals along the slanted
// surface in front of the eclipse. Their path is in the same stereographic
// coordinates as the surf, not in screen space.
function drift(dome: T.Object3D, clock: { value: number }) {
  const random = seed(691);
  const chips = new T.IcosahedronGeometry(1);
  const batch = new T.InstancedBufferGeometry();
  batch.setAttribute('position', chips.getAttribute('position'));
  batch.setAttribute('normal', chips.getAttribute('normal'));
  const paths: number[] = [];
  for (let i = 0; i < 21; i++) {
    const start = random(),
      speed = 0.003 + 0.006 * random();
    const height = (random() - 0.5) * 0.068;
    const count = 4 + Math.floor(random() * 13);
    for (let j = 0; j < count; j++) {
      const size = 0.0011 + 0.0037 * random() ** 4 + (j === 0 ? 0.0065 * random() : 0);
      paths.push(
        start + (random() - 0.5) * 0.094,
        speed,
        height + (random() - 0.5) * (0.012 + 0.1 * random() ** 2),
        size,
      );
    }
  }
  batch.setAttribute('path', new T.InstancedBufferAttribute(new Float32Array(paths), 4));
  batch.instanceCount = paths.length / 4;
  const rock = mesh(
    dome,
    batch,
    new T.ShaderMaterial({
      uniforms: { time: clock },
      vertexShader:
        sunset +
        ceiling +
        `
      attribute vec4 path;
      varying float glint, haze;
      void main(){
        float phase=fract(path.x+time*path.y);
        float s=(phase-.5)*.79;
        float crest=crestAt(s);
        vec2 p=turn(vec2(s,crest+path.z),inclination)/poleScale+pole;
        float square=dot(p,p);
        vec2 plane=(p.x*east+p.y*north)*2.;
        vec3 loc=vec3(plane.x,1.-square,plane.y)/(1.+square);
        float spin=path.x*173.+time*path.y*18.;
        vec3 facet=normal;
        facet.xy=turn(facet.xy,spin);
        facet.xz=turn(facet.xz,spin*.66);
        vec3 b=position*vec3(1.62,.61,1.);
        b.xy=turn(b.xy,spin);
        b.xz=turn(b.xz,spin*.66);
        float size=path.w*(1.-smoothstep(.24,.39,abs(s)));
        vec3 stone=loc+b*size;
        glint=max(0.,dot(facet,normalize(eclipse-loc)));
        haze=.21+.46*smoothstep(.1,.4,abs(s));
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*stone,1.);
        clip.z=clip.w*(.99987+.00002*dot(b,loc)*size);
        gl_Position=clip;
      }`,
      fragmentShader:
        `
      varying float glint,haze;
      void main(){
        vec3 salt=vec3(.31,.44,.45);
        gl_FragColor=vec4(vec3(.006,.014,.023)+salt*(haze*haze+.72*pow(glint,5.)),1.);
    ` + finish,
    }),
  );
  rock.renderOrder = dome.renderOrder + 2;
  rock.name = '悬桥碎石';
  rock.frustumCulled = false;
}

export function tideSky(scene: T.Scene, f: Foundry, clock: { value: number }, shoals = new Shoals()) {
  const folds = billows();
  const uniforms = { time: clock, grain: { value: f.noise } };
  const domeMaterial = new T.ShaderMaterial({
    uniforms: { ...uniforms, folds: { value: folds } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*dir,1.)).xyww;
      }`,
    fragmentShader: sky,
  });
  domeMaterial.addEventListener('dispose', () => folds.dispose());
  const dome = mesh(scene, new T.SphereGeometry(145, 32, 20), domeMaterial);
  dome.name = 'sky';
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  hangingShore(dome, uniforms);
  drift(dome, clock);
  // Concentrate the grid where the player can actually look down on waves.
  const plane = new T.PlaneGeometry(2, 2, 132, 132);
  const points = plane.getAttribute('position');
  const spread = (v: number) => v * (24 + v * v * 110);
  for (let i = 0; i < points.count; i++) points.setXY(i, spread(points.getX(i)), spread(points.getY(i)));
  const shoreline = shoals.map();
  const water = mesh(
    scene,
    plane,
    new T.ShaderMaterial({
      uniforms: { ...uniforms, shoreline: { value: shoreline } },
      side: T.DoubleSide,
      vertexShader: `
      uniform float time;
      varying vec3 pos;
      ${swell}
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        pos.y+=swellAt(pos.xz).y*(1.-smoothstep(15.,61.,length(pos.xz)));
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
      fragmentShader: sea,
    }),
    0,
    waterline,
    0,
  );
  water.material.addEventListener('dispose', () => shoreline.dispose());
  water.name = 'tide';
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 3;
}
