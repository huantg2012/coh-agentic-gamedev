import * as T from 'three';

// Each mote follows a repeatable path in world space. Only the outer, already
// invisible copy can wrap. Moving across a cell never shifts the whole cloud.
export function saltDrift(random: () => number, span = 384, height = 128, count = 710, crust = 0) {
  const time = new T.Uniform(0),
    centre = new T.Uniform(new T.Vector2()),
    fringe = new T.Uniform(0);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { seconds: time, bank: fringe, centre, span: new T.Uniform(span), crust: new T.Uniform(crust) },
    vertexShader: `
    uniform vec2 centre;
    uniform float seconds, bank, span, crust;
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
      // Loose pollen tumbles freely. As the vein advances the splinters
      // align with it and slow down along with the canopy.
      float shard=step(.25,crust);
      float size=(.45+speed*speed*1.31)*(1.+.36*bank+.96*crust);
      float a=t*1.7+sin(t);
      vec2 axis=(mat3(viewMatrix)*vec3(.31+.18*sin(t),1.,.39+.24*cos(phase))).xy;
      vec2 dir=mix(vec2(cos(a),sin(a)),axis/max(.28,length(axis)),shard);
      mat2 twist=mat2(dir,vec2(-dir.y,dir.x));
      size=min(size,max(0.,-eye.z)*.036);
      eye.xy+=twist*(position.xy*vec2(1.,.73-.38*shard))*size;
      coord=uv*2.-1.;
      density=fade*(.29+.51*speed)*(.59+.41*sin(t*2.27))*smoothstep(20.,59.,-eye.z*384./span);
      vec3 pollen=mix(vec3(.98,.54,.17),vec3(.58,.75,.39),step(.52,cos(phase*2.32)));
      tint=mix(pollen,mix(vec3(.23,.93,.81),vec3(.74,.46,1.18),max(0.,2.*crust-1.)),shard);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    uniform float crust;
    varying float density;
    varying vec3 tint;
    varying vec2 coord;
    void main(){
      float r=dot(coord,coord);
      float grain=.24*(1.-smoothstep(.05,1.,r))+.76*exp(-15.*r);
      float prism=1.-smoothstep(.62,.95,abs(coord.x)+abs(coord.y));
      float facet=prism*(.42+.62*smoothstep(-.17,.04,coord.y-.31*coord.x));
      float power=mix(grain,facet,step(.25,crust));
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
