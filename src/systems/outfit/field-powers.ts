import * as T from 'three';
import { deckRise, floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { coverage } from '../crystal/reveal';
import { riftUnitsPerMetre } from '@/config/rift-distance';
import { keeperMotionSource, prepareKeeper } from '../haven/keeper-model';
import { inventoryStore } from '../inventory-store';
import { dressKeeper, readWornModels, type WornModels } from './dressing';
import { ModelSlot, rigidCopy } from './assets';

type Power = RiftPresentationView['tools']['powers'][number];
type Point = Readonly<{ x: number; y: number; layer?: number }>;
type Sight = (p: Point) => number;
const { sin, cos, PI } = Math;
const TAU = PI * 2;
const { clamp, smoothstep, lerp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0);
const phase = (n: number) => n - Math.floor(n);

/** One instanced draw for all the short fibres, wave fronts and mineral facets.
 * Depth and the simulation's visibility both apply. These do not cast light. */
class Threads {
  private readonly transform = new T.Object3D();
  private readonly direction = new T.Vector3();
  private readonly tint = new T.Color();
  private readonly samples = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({
    transparent: true, opacity: .95, blending: T.AdditiveBlending, depthWrite: false, fog: false,
  }), 720);

  layer = 0;
  constructor(world: T.Scene, private readonly surface?: RiftSurface) {
    this.samples.name = '潮痕';
    this.samples.frustumCulled = false;
    this.samples.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.samples.setColorAt(0, this.tint);
    this.samples.instanceColor!.setUsage(T.DynamicDrawUsage);
    this.samples.count = 0;
    world.add(this.samples);
  }
  begin() { this.samples.count = 0; }
  line(x: number, h: number, z: number, X: number, H: number, Z: number, size: number, color: number, light: number) {
    const i = this.samples.count;
    if (i >= this.samples.instanceMatrix.count || light < .012 || size <= 0) return;
    // A wide ripple on a deck must terminate at its edge instead of
    // stretching the last segment down to the lower floor.
    if (this.layer && this.surface && !this.surface.decks.some(d => deckRise(d,x,z) && deckRise(d,X,Z))) return;
    h += floorHeight(this.surface, x, z, this.layer);
    H += floorHeight(this.surface, X, Z, this.layer);
    const vector = this.direction.set(X - x, H - h, Z - z);
    const len = vector.length();
    if (len < .001) return;
    const m = this.transform;
    m.position.set((x + X) / 2, (h + H) / 2, (z + Z) / 2);
    m.quaternion.setFromUnitVectors(up, vector.multiplyScalar(1 / len));
    m.scale.set(size, len * .618, size);
    m.updateMatrix();
    this.samples.setMatrixAt(i, m.matrix);
    this.samples.setColorAt(i, this.tint.setHex(color).multiplyScalar(light));
    this.samples.count++;
  }
  ring(x: number, h: number, z: number, radius: number, start: number, arc: number,
    size: number, color: number, power: number, tilt = 0, count = 36) {
    for (let i = 0; i < count; i++) {
      const a = start + arc * i / count, b = a + .96 * arc / count;
      this.line(x + sin(a) * radius, h + cos(a) * tilt, z + cos(a) * radius,
        x + sin(b) * radius, h + cos(b) * tilt, z + cos(b) * radius, size, color, power);
    }
  }
  end() {
    this.samples.visible = this.samples.count > 0;
    this.samples.instanceMatrix.needsUpdate = true;
    this.samples.instanceColor!.needsUpdate = true;
  }
  dispose() {
    this.samples.removeFromParent();
    this.samples.geometry.dispose();
    this.samples.material.dispose();
    this.samples.dispose();
  }
}

/** The decoy is a separate keeper in the original keeper's idle pose, bound
 * to the combat system's fixed lure point. No pathfinding or target logic. */
function createAfterimage(world: T.Scene, worn: WornModels) {
  const keeper = keeperMotionSource();
  if (!keeper) return;
  const actor = clone(keeper.scene);
  actor.name = '留影';
  actor.scale.setScalar(riftUnitsPerMetre);
  actor.visible = false;
  const uniforms = { age: { value: 0 }, alpha: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, side: T.FrontSide, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      varying float rim;
      varying float height;
      void main(){
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix*vec4(transformed,1.);
        height=(modelMatrix*vec4(transformed,1.)).y;
        rim=1.-abs(dot(normalize(normalMatrix*objectNormal),normalize(-mv.xyz)));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float alpha,age;
      varying float height,rim;
      void main(){
        float wave=sin(height*3.37-age*7.);
        float flicker=.62+.38*wave*wave;
        float scan=pow(max(0.,cos(.33*height-2.*age)),18.);
        gl_FragColor=vec4(mix(vec3(.19,.53,.61),vec3(.99,.83,.54),scan),alpha*flicker*(.047+.46*rim*rim+.2*scan));
      }`,
  });
  const skeletons = new Set<T.Skeleton>();
  function glow(mesh: T.Mesh) {
    // The projection is additive. A solid shadow of just its equipment
    // would reveal a dark coat and a floating weapon even as it fades.
    mesh.material = material;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.frustumCulled = false;
  }
  actor.traverse(node => {
    // The keeper GLB contains a real light under Wick. A projected keeper
    // emits no light. Showing the clone must not add a sixth point light
    // and force every world material to relink during a pursuit.
    if (node instanceof T.Light) node.visible = false;
    if (node instanceof T.Mesh) {
      if (node instanceof T.SkinnedMesh) skeletons.add(node.skeleton);
      node.userData.outfitSurface = node.material.name;
      if (['thread','edge','glass','glint','ember','smoke'].includes(node.material.name)) node.visible = false;
      glow(node);
    }
  });
  const outfit = dressKeeper(actor, { configureMesh: glow });
  let ready = false;
  let uploaded = false;
  void outfit.set(worn).then(() => { ready = true; });
  const mixer = new T.AnimationMixer(actor);
  const idle = T.AnimationClip.findByName(keeper.animations, '持灯待机');
  if (idle) mixer.clipAction(idle).play();
  world.add(actor);
  const samples: T.Mesh[] = [];
  function releaseSamples() {
    for (const mesh of samples) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    samples.length = 0;
  }
  function hide() {
    if (samples.length) releaseSamples();
    actor.visible = false;
    // Hidden actors still pay for recursive world matrix updates.
    if (actor.parent) actor.removeFromParent();
  }
  return {
    prepare() {
      // Equipment attaches asynchronously. Warm the rigid prop and the
      // skinned fits used by the belt and trousers without loading models.
      // These zero-vertex samples borrow the material and skeleton only.
      const body = actor.getObjectByProperty('isSkinnedMesh', true);
      if (!(body instanceof T.SkinnedMesh) || samples.length) return;
      const layouts = worn.leg ? [0, 1, 3] : worn.waist ? [0, 1] : [0];
      for (const count of layouts) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute([], 3));
        geometry.setAttribute('normal', new T.Float32BufferAttribute([], 3));
        if (count) {
          geometry.morphTargetsRelative = true;
          geometry.morphAttributes.position = Array.from({ length: count }, () => new T.Float32BufferAttribute([], 3));
        }
        const mesh = count ? new T.SkinnedMesh(geometry, material) : new T.Mesh(geometry, material);
        if (mesh instanceof T.SkinnedMesh) {
          mesh.userData.worn = true;
          mesh.bind(body.skeleton, body.bindMatrix);
        }
        mesh.visible = false;
        samples.push(mesh);
        actor.add(mesh);
      }
    },
    // compile() prepares programs but does not upload the rig's fitted
    // lining, bone textures or garment morphs. Submit them once with zero
    // additive contribution, no depth writes, no lights and no shadows.
    // Always detach before the next simulation step.
    prime() {
      if (!ready || uploaded) return;
      releaseSamples();
      uploaded = true;
      if (!actor.parent) world.add(actor);
      uniforms.alpha.value = 0;
      actor.visible = true;
      return hide;
    },
    start(facing: number, selection: WornModels) {
      releaseSamples();
      uploaded = true;
      if (!actor.parent) world.add(actor);
      actor.rotation.y = PI / 2 - facing;
      // Match what was worn at this use, even if it spent the last charge.
      // ModelSlot keeps unchanged pieces and rejects obsolete async mounts.
      void outfit.set(selection);
    },
    hide,
    draw(p: Point, age: number, alpha: number, elevation = 0) {
      actor.position.set(p.x, elevation, p.y);
      actor.visible = alpha > .01;
      if (!actor.visible) return;
      mixer.setTime(age * .44);
      uniforms.age.value = age;
      uniforms.alpha.value = alpha;
    },
    dispose() {
      releaseSamples();
      actor.removeFromParent();
      outfit.dispose();
      material.dispose();
      mixer.stopAllAction();
      skeletons.forEach(s => s.dispose());
    },
  };
}

function canProject(worn: WornModels) {
  const eq = inventoryStore.getEquipment();
  return worn.tools.some((id, slot) => {
    const item = eq.toolIds[slot];
    return id && CATALOG_ITEMS[id]?.familyId === 'image_lure' && !(item && eq.breach?.[item]);
  });
}

function makeAnchor(scene: T.Scene) {
  const group = new T.Group();
  group.visible = false;
  scene.add(group);
  const slot = new ModelSlot((source, id) => {
    const mesh = rigidCopy(source, 6.4);
    mesh.name = id;
    mesh.traverse(node => { node.castShadow = false; });
    group.add(mesh);
    return () => mesh.removeFromParent();
  });
  return {
    group, slot,
    dispose() { slot.clear(); group.removeFromParent(); },
  };
}

export class FieldPowers {
  private brush: Threads;
  private echo?: ReturnType<typeof createAfterimage>;
  private echoId?: string;
  private anchors = new Map<string, ReturnType<typeof makeAnchor>>();
  private sample = { x: 0, y: 0, layer: 0 };
  constructor(private world: T.Scene, private sight: Sight, private sampleOutfit?: WornModels,
    private readonly surface?: RiftSurface) {
    this.brush = new Threads(world, surface);
  }
  private visibility(p: Point) {
    this.sample.x = p.x;
    this.sample.y = p.y;
    return coverage(this.sight(this.sample));
  }
  // WebGLRenderer.compile traverses hidden meshes during level loading.
  // A restored projection can outlive the tool's last charge.
  prepare(worn: WornModels, powers: readonly Power[] = [], resumingImage = false) {
    if (!this.echo && (resumingImage || canProject(worn) || powers.some(p => p.family === 'image_lure'))) {
      this.echo = createAfterimage(this.world, worn);
      this.echo?.prepare();
    }
  }
  primeAfterimage() {
    if (!this.echoId) return this.echo?.prime();
  }
  update(frame: RiftPresentationView) {
    const powers = frame.tools.powers;
    this.brush.begin();
    let echo = false;
    for (const [id, anchor] of this.anchors) {
      if (!powers.some(p => p.id === id)) {
        anchor.dispose();
        this.anchors.delete(id);
      } else anchor.group.visible = false;
    }
    const player = frame.player.position;
    for (const e of powers) {
      this.sample.layer = this.brush.layer = e.layer ?? 0;
      const { x, y: z } = e.point;
      const age = (e.durationMs - e.remainingMs) * .001;
      const strength = (CATALOG_ITEMS[e.model]?.grade ?? 1) * .1 + .78;
      const power = strength * smoothstep(age, 0, .13) * clamp(e.remainingMs / 380, 0, 1);
      const light = this.visibility(e.point) * power;
      if (e.family === 'image_lure') {
        echo = true;
        if (this.echoId !== e.id || (!this.echo && keeperMotionSource())) {
          this.echoId = e.id;
          const worn = this.sampleOutfit ?? readWornModels();
          this.echo ??= createAfterimage(this.world, worn);
          if (this.echo) this.echo.start(frame.player.facing, worn);
          else void prepareKeeper();
        }
        if (!this.echo) this.anchor(e, e.point, age, light, 17);
        this.echo?.draw(e.point, age, light * smoothstep(Math.hypot(player.x - x, player.y - z), 6, 21),
          floorHeight(this.surface, x, z, e.layer));
        this.brush.ring(x, .64, z, 8.2, age, TAU, .13, 0x9fd3bc, light);
      } else if (e.family === 'tripwire' && e.line) {
        const { pointA: a, pointB: b } = e.line;
        // The authoritative centre is the actor's origin for this ability;
        // the line endpoints, not that centre, determine where to draw.
        this.thread(e, a, b, age, power);
      } else if (e.family === 'slow_zone') {
        this.ripple(e.point, e.radius, age * .75, power, 0x9dabbc);
        this.ripple(e.point, e.radius * (1 - phase(age * .39)), -age, power * .58, 0x82cedb);
        this.anchor(e, e.point, age, light, 2.8);
      } else if (e.family === 'survey' && age < 1.1) {
        this.ripple(e.point, e.radius * age / 1.1, -.4, power * (1 - age / 1.1), 0x8cedca, 2.3);
      } else if (light > 0) {
        switch (e.family) {
          case 'sound_lure': {
            const beat = e.pulseMs / 1000;
            this.anchor(e, e.point, age, light, 5.5 + 1.3 * sin(PI * beat));
            this.ripple(e.point, e.radius * beat, age, power * (1 - beat), 0x59efde, 1.5);
            for (let i = 0; i < 3; i++) this.brush.ring(x, 3 + 2 * i, z, 3.9 + 3 * beat + i,
              age + i * 2, TAU * .67, .19, 0x8effe2, light * (.83 - .45 * beat), 1.1, 18);
            break;
          }
          case 'suppress':
            for (let i = 0; i < 3; i++) {
              const f = phase(age * .56 + i / 3);
              this.brush.ring(x, 2 + (1 - f) * 18, z, 6.5 + f * 5, age + i, TAU * .95,
                .28, 0xffad64, sin(PI * f) * light, 1.7, 26);
            }
            for (let i = 0; i < 9; i++) {
              const a = i * TAU / 9;
              this.brush.line(x + 11 * sin(a), 1, z + 11 * cos(a), x + 6 * sin(a), 11,
                z + 6 * cos(a), .54, 0xd16436, light);
            }
            break;
          case 'solidify':
            for (let i = 0; i < 2; i++) this.brush.ring(x, 8 + 6 * i, z, 10.8, age * .31 + i * 3, TAU,
              .18, 0x6ce4e1, light * .95, i ? 2.6 : -2.6, 28);
            for (let i = 0; i < 17; i++) {
              const a = i * TAU / 17, tip = 5 + 11 * phase(i * .618) + 2 * sin(age + i);
              this.brush.line(x + 11.4 * sin(a), 1, z + 11.4 * cos(a), x + 9.3 * sin(a), tip,
                z + 9.3 * cos(a), .4 + .37 * sin(a * 5), 0x65c3df, light);
            }
            break;
        }
      }
    }
    if (!echo && this.echo) {
      this.echo.hide();
      if (this.echoId && !this.sampleOutfit && !canProject(readWornModels())) {
        this.echo.dispose();
        this.echo = undefined;
      }
    }
    if (!echo) this.echoId = undefined;
    this.brush.end();
  }
  private anchor(e: Power, p: Point, age: number, light: number, height: number) {
    if (!light) return;
    let mount = this.anchors.get(e.id);
    if (!mount) {
      mount = makeAnchor(this.world);
      this.anchors.set(e.id, mount);
      void mount.slot.set(e.model);
    }
    mount.group.visible = true;
    mount.group.scale.setScalar(smoothstep(light, 0, .44));
    mount.group.position.set(p.x, height + floorHeight(this.surface, p.x, p.y, e.layer), p.y);
    mount.group.rotation.set(.17 * sin(age * 3), age * .86, -.11);
  }
  private thread(effect: Power, a: Point, b: Point, age: number, power: number) {
    const w = this.brush;
    const light = this.visibility(a) * power;
    this.anchor(effect, a, age, light, 3.2);
    for (const p of [a, b]) {
      const visible = this.visibility(p) * power;
      w.line(p.x, .2, p.y, p.x, 8, p.y, .51, 0xffb26a, visible);
      w.ring(p.x, 4.2, p.y, 1.34, age, TAU, .24, 0xffbb6c, visible, 0, 10);
    }
    for (let i = 0; i < 36; i++) {
      const s = i / 36, t = s + 1 / 36;
      const p = this.sample;
      p.x = lerp(a.x, b.x, s); p.y = lerp(a.y, b.y, s);
      const light = power * this.visibility(p);
      const dip = (n: number) => 4.2 - sin(n * PI) * (1.6 + .26 * sin(n * 19 - age * 6));
      w.line(p.x, dip(s), p.y, lerp(a.x, b.x, t), dip(t), lerp(a.y, b.y, t),
        .202, i % 3 === 0 ? 0xffdf97 : 0xd57650, light * (1 + .6 * sin(i * .18 - age * 3)));
    }
  }
  private ripple(center: Point, radius: number, angle: number, light: number, hue: number, height = .66) {
    if (radius < 1 || light < .01) return;
    const n = 64;
    for (let i = 0; i < n; i++) {
      const a = angle + TAU * i / n;
      const p = this.sample;
      p.x = center.x + sin(a) * radius;
      p.y = center.y + cos(a) * radius;
      const w = this.visibility(p) * light;
      if (w > .01) this.brush.line(p.x, height, p.y, center.x + sin(a + .089) * radius, height,
        center.y + cos(a + .089) * radius, i % 4 ? .22 : .42, hue, w);
    }
  }
  dispose() {
    this.brush.dispose();
    this.echo?.dispose();
    for (const anchor of this.anchors.values()) anchor.dispose();
    this.anchors.clear();
  }
}
