import * as T from 'three';

// Each mote follows a repeatable path in world space. Only the outer, already
// invisible copy can wrap. Moving across a cell never shifts the whole cloud.
export function saltDrift(random: () => number, span = 384, height = 128, count = 710) {
  const time = new T.Uniform(0),
    centre = new T.Uniform(new T.Vector2()),
    fringe = new T.Uniform(0);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { seconds: time, bank: fringe, centre, span: new T.Uniform(span) },
    vertexShader: `
    uniform vec2 centre;
    uniform float seconds, bank, span;
    varying float density;
    varying vec3 tint;
    varying vec2 coord;
    void main(){
      vec3 origin=instanceMatrix[3].xyz;
      float phase=origin.y*.39+origin.x*.76;
      float t=phase+seconds*.65;
      float speed=.14+.86*abs(sin(phase*8.5413));
      vec3 p=origin;
      p.xz+=vec2(3.5*sin(t)+1.6*cos(t*.63),4.*sin(t*1.25));
      p.xz+=vec2(-.87,.31)*seconds*(1.12+speed);
      p.y+=4.*sin(phase+seconds*.88)+3.*sin(p.x*.06+seconds*.47);
      vec2 delta=mod(p.xz-centre+.5*span,span)-.5*span;
      float fade=(1.-smoothstep(118.,184.,length(delta)*(384./span)))*smoothstep(0.,9.,p.y);
      p.xz=delta+centre;
      vec4 eye=modelViewMatrix*vec4(p,1.);
      float size=(.41+speed*speed*1.34)*(1.+.64*bank)*smoothstep(1.,18.,-eye.z);
      float a=t*1.7+sin(t);
      mat2 twist=mat2(cos(a),sin(a),-sin(a),cos(a));
      eye.xy+=twist*(position.xy*vec2(1.,.54+.29*abs(sin(t))))*size;
      coord=uv*2.-1.;
      density=fade*(.35+.51*speed)*(.59+.41*sin(t*2.27));
      tint=mix(vec3(1.,.53,.17),vec3(.39,.84,.74),step(.52,cos(phase*2.32)));
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    varying float density;
    varying vec3 tint;
    varying vec2 coord;
    void main(){
      float r=dot(coord,coord);
      float power=.24*(1.-smoothstep(.05,1.,r))+.76*exp(-15.*r);
      gl_FragColor=vec4(tint,density*power);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const cloud = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, count);
  const transform = new T.Matrix4();
  for (let i = 0; i < cloud.count; i++) {
    transform.makeTranslation(
      (random() - 0.5) * span,
      4 + height * random() ** 1.47,
      (random() - 0.5) * span,
    );
    cloud.setMatrixAt(i, transform);
  }
  cloud.name = 'salt-drift';
  cloud.frustumCulled = false;
  return {
    cloud,
    update(x: number, z: number, t: number, edge: number) {
      time.value = t;
      centre.value.set(x, z);
      fringe.value = edge;
    },
  };
}
