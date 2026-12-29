import * as T from 'three';
import type { RiftPresentationView as Frame } from '@/dev/spatial-study/stage/bridge';
import { CATALOG_ITEMS, type CatalogAbilityFamily } from '@/generated/contaminant-catalog-data';
import { inventoryStore } from '../inventory-store';
import { ModelSlot, rigidCopy } from './assets';
import { outfitBaseId } from './catalog';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { readWornModels, type WornModels } from './dressing';

const hue: Record<CatalogAbilityFamily, number> = {
  solidify: 0x85e3ee, sight: 0xddedb4, resistance: 0x8edbb0, dash: 0xf1c891,
  silence: 0x8ab6e2, sound_lure: 0x63efd1, tripwire: 0xffad6c, slow_zone: 0xa9b2ef,
  image_lure: 0x90d4dc, survey: 0x80f0bc, suppress: 0xff7645, capacity: 0xfbb168,
};
const archiveTint: Record<string, number> = {
  solidify: hue.solidify, scatter: 0xaed4ff, retrograde: 0xffc976, delay: 0xd6bf82,
  siphon: hue.resistance, expand: 0x687fa2, muffle: hue.silence, kindle: hue.sound_lure,
  stitch: hue.tripwire, compress: hue.slow_zone, mirror: hue.image_lure, abyss: hue.survey, combust: hue.suppress,
};
const filterStyle: Record<string, number> = {
  salt: 1,
  lens: 2,
  twin: 3,
  shell: 4,
  mask_ear: 4,
  mask_range: 2,
  mask_filter: 3,
};
const weaves: Record<string, number> = {
  quilt: 1,
  cargo: 2,
  plate: 3,
  nacre: 4,
  coat_shoulder: 3,
  coat_canvas: 1,
  coat_frame: 2,
};
const { smoothstep, clamp } = T.MathUtils;
const vertex = `
  varying vec2 v;
  void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
// Linear-light highlights in the existing close pass. The central field stays
// clear. Each filter fogs differently and each weave responds only on a hit.
const fragment = `
  varying vec2 v;
  uniform float clock,pressure,mask,weave,hit,hitSign,carry,resist,mute,dash,sight,activation;
  uniform vec3 tint;
  uniform vec2 crest;
  float sq(float v){return v*v;}
  float ridge(float x, float r, float w){return 1.-smoothstep(w*.3,w,abs(x-r));}
  float hash(vec2 p){return fract(sin(dot(p,vec2(141.7,33.4)))*43253.452);}
  float grain(vec2 p){
    vec2 a=floor(p),b=fract(p);
    b=b*b*(3.-2.*b);
    return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
  }
  void main(){
    vec2 q=v*2.-1.;
    vec2 p=abs(q);
    float r=length(vec2(q.x,q.y*.78));
    float rim=smoothstep(.83,1.22,r);
    float fog=max(0.,sin(clock*1.7-.63))*(.46+.54*pressure);
    vec3 color=vec3(0.);
    if(mask>0. && r>.76){
      float a=atan(q.y,p.x);
      float water=grain(v*vec2(14.,9.)+vec2(.4*sin(clock),-.82*clock));
      float arc=length(vec2(q.x,q.y*.72));
      if(mask==1.){
        float salt=smoothstep(.88,.997,grain(v*vec2(310.,205.)));
        color+=vec3(.26,.53,.55)*rim*(fog*water*.59+salt*.34);
        color+=vec3(.06,.096,.10)*ridge(arc,1.103,.009)*(.34+fog);
      }else if(mask==2.){
        float sweep=sq(max(0.,cos(6.*a-1.65*clock)));
        float ring=ridge(arc,1.02,.0038)+ridge(arc,1.035,.011)*.21;
        color+=vec3(.25,.73,.76)*(.035*rim+ring*(.033+.12*sweep+.6*sight));
      }else if(mask==3.){
        float valve=max(0.,sin(clock*1.7)*sign(q.x));
        float bank=rim*smoothstep(.0,.8,-q.y);
        color+=vec3(.59,.27,.16)*bank*valve*water*(.16+.38*pressure);
        color+=vec3(.24,.42,.46)*bank*water*(.08+.19*valve);
      }else{
        float ribs=.3+.7*sq(cos(18.*a));
        color+=vec3(.89,.49,.17)*ribs*(ridge(arc,1.068,.008)*(.062+.1*fog)+.038*rim);
        color+=vec3(.16,.53,.47)*rim*water*fog*.26;
      }
    }
    if(hit>0. && weave>0. && r>.62){
      vec2 t=vec2(p.x,q.y);
      float fan=atan(t.y+.15,1.24-t.x);
      float force=hit*smoothstep(.60,1.14,r)*(.45+.55*step(0.,hitSign*q.x));
      if(weave==4.){
        vec3 pearl=.52+.48*cos(vec3(0.,2.1,4.2)+18.*r+hit*4.);
        color+=force*pearl*(.46+.39*cos(33.*r-hit*12.));
      }else{
        float bands=weave==1.?60.:weave==2.?12.:36.;
        float glint=pow(max(0.,sin(fan*bands+grain(t*4.))),32.);
        float seams=pow(max(0.,cos(36.*r-hit*11.)),7.);
        vec3 sparks=weave==1.?vec3(.73,.54,.31):weave==2.?vec3(.42,.57,.52):vec3(1.,.37,.12);
        color+=sparks*force*(seams*.24+glint*(weave==3.?1.7:.5));
      }
    }
    if(dash>0. && r>.52){
      float fan=atan(q.y,q.x), f=cos(fan*58.+sin(27.*fan));
      color+=vec3(.66,.46,.24)*dash*smoothstep(.55,1.28,r)*pow(max(0.,f),12.);
    }
    if(resist+mute+carry+sight>0.){
      float line=ridge(r,1.19,.056);
      color+=vec3(.16,.52,.38)*resist*(line*.22+rim*.17);
      color+=vec3(.15,.28,.44)*mute*rim*(.22+.14*cos(18.*q.y+clock));
      color+=vec3(.82,.52,.22)*carry*smoothstep(.56,1.,-q.y)*sq(p.x)*.31;
      color+=vec3(.35,.75,.72)*sight*ridge(r,.78+.33*sight,.017)*.23;
    }
    if(activation>0.){
      vec2 delta=(v-crest)*vec2(1.5,1.);
      float d=length(delta);
      float band=ridge(d,.073+.022*(1.-activation),.0026);
      float angle=atan(delta.y,delta.x);
      color+=tint*activation*(.15*exp(-d*20.)+band*(.42+.3*cos(angle*7.+clock*5.)));
    }
    gl_FragColor=vec4(color,1.);
  }
`;

/** The transient impression above the lamp is the actual activated item,
 * including the last charge when its inventory instance has already gone. */
export class FieldLens {
  private readonly readout = new T.Group();
  private readonly item = new ModelSlot((source, id) => {
    const object = rigidCopy(source, .168);
    object.name = id;
    const owned = new Set<T.MeshStandardMaterial>();
    object.traverse(node => {
      if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return;
      const material = node.material = node.material.clone();
      material.emissive.setHex(0xb3986b).multiplyScalar(.13);
      owned.add(material);
    });
    this.readout.add(object);
    return () => { object.removeFromParent(); owned.forEach(m => m.dispose()); };
  });
  private readonly sight: boolean;
  private readonly capacity: boolean;
  private readonly uniforms = {
    clock: new T.Uniform(0), pressure: new T.Uniform(0), hit: new T.Uniform(0), hitSign: new T.Uniform(0),
    mask: new T.Uniform(0), weave: new T.Uniform(0),
    resist: new T.Uniform(0), mute: new T.Uniform(0), dash: new T.Uniform(0), sight: new T.Uniform(0),
    carry: new T.Uniform(0), activation: new T.Uniform(0), tint: new T.Uniform(new T.Color()),
    crest: new T.Uniform(new T.Vector2()),
  };
  private readonly veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, transparent: true,
    blending: T.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private lastPickup = -Infinity;
  private weight = 0;
  private unsubscribe?: () => void;
  private clock = 0;
  constructor(view: T.Scene, sampleOutfit?: WornModels) {
    const worn = sampleOutfit ?? readWornModels();
    const mask = outfitBaseId(worn.mask ?? ''), coat = outfitBaseId(worn.coat ?? '');
    const filter = APPAREL_DATA[mask]?.effect ?? mask;
    const weave = APPAREL_DATA[coat]?.effect ?? coat;
    this.uniforms.mask.value = filterStyle[filter ?? ''] ?? 0;
    this.uniforms.weave.value = weaves[weave ?? ''] ?? 0;
    this.sight = filter === 'lens' || CATALOG_ITEMS[worn.tools[worn.tools.length - 1] ?? '']?.familyId === 'sight';
    this.capacity =
      weave === 'cargo' || CATALOG_ITEMS[worn.tools[worn.tools.length - 1] ?? '']?.familyId === 'capacity';
    this.veil.renderOrder = 90;
    this.veil.frustumCulled = false;
    view.add(this.veil, this.readout);
    if (sampleOutfit) return;
    this.weight = inventoryStore.getCarryWeight();
    this.unsubscribe = inventoryStore.subscribe(() => {
      const next = inventoryStore.getCarryWeight();
      if (next > this.weight) this.lastPickup = this.clock;
      this.weight = next;
    });
  }

  update(frame: Frame, pressure: number, reduced: boolean) {
    const u = this.uniforms, tools = frame.tools;
    this.clock = frame.elapsedMs * .001;
    u.clock.value = reduced ? 1 : this.clock;
    u.pressure.value = clamp(pressure * .01, 0, 1);
    u.hit.value = 0;
    for (let i = frame.events.length - 1; i >= 0; --i) {
      const event = frame.events[i]!;
      if (event.kind !== 'player-hit') continue;
      const age = frame.elapsedMs - event.elapsedMs;
      if (age >= 0 && age < 400) {
        u.hit.value = (1 - age / 400) ** 2 * (reduced ? .27 : 1);
        u.hitSign.value = Math.sign(event.direction.x * Math.sin(frame.player.facing) - event.direction.y * Math.cos(frame.player.facing));
      }
      break;
    }
    const entry = reduced ? 0 : 1 - smoothstep(this.clock, .38, 1.9);
    u.sight.value = this.sight ? entry : 0;
    u.carry.value = this.capacity
      ? Math.max(entry * .5, 1 - smoothstep(this.clock - this.lastPickup, 0, .46)) : 0;
    u.resist.value = tools.siphonRemainingMs > 0 ? .58 : 0;
    u.mute.value = tools.muffleEpisodeActive ? .6 : 0;
    u.dash.value = 0;
    for (const effect of tools.powers) {
      if (effect.family === 'dash' && !reduced) u.dash.value = Math.sin(Math.PI * effect.remainingMs / effect.durationMs);
      if (effect.family === 'resistance') u.resist.value = clamp(effect.remainingMs / 600, 0, 1);
      if (effect.family === 'silence') u.mute.value = clamp(effect.remainingMs / 600, 0, 1);
    }
    const use = tools.uses[tools.uses.length - 1];
    const age = use ? (tools.elapsedMs - use.timeMs) / 940 : 1;
    const active = use && age >= 0 && age < 1;
    u.activation.value = active ? smoothstep(age, 0, .12) * (1 - smoothstep(age, .6, 1)) : 0;
    this.readout.visible = !!active;
    if (active) {
      const family = CATALOG_ITEMS[use.model]?.familyId;
      u.tint.value.setHex(family ? hue[family] : archiveTint[use.model] ?? 0xbedac8);
      const t = reduced ? .5 : age;
      const x = .371 + .036 * t, y = .335 + .072 * t;
      u.crest.value.set(x, y);
      this.readout.position.set((x - .5) * 2.34, (y - .5) * 1.56, -1.2);
      this.readout.rotation.set(.16, -.29 + .86 * t, -.12 + .2 * t);
      this.readout.scale.setScalar(reduced ? .91 : u.activation.value);
      void this.item.set(use.model);
    } else void this.item.set(null);
    this.veil.visible = !!(u.mask.value || u.hit.value || u.activation.value || u.carry.value ||
      u.sight.value || u.resist.value || u.mute.value || u.dash.value);
  }
  dispose() {
    this.unsubscribe?.();
    this.item.clear();
    this.readout.removeFromParent();
    this.veil.removeFromParent();
    this.veil.geometry.dispose();
    this.veil.material.dispose();
  }
}
