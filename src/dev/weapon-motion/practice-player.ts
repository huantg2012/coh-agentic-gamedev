import * as T from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { clubDust } from '../showroom/club-dust';
import { padFloor, padHeight } from '../showroom/strike-pad';
import { applyImpact, applySpearRush } from './impact-view';
import { practiceCombo } from './practice-combo';
import { practiceContact, type PracticeHit } from './practice-contact';
import type { Item, Take } from './library';
import type { WeaponStudy } from './weapon-study';

const eyeHeight = 1.58;
const foot = eyeHeight - padHeight / handScale;

// Keep the head at eye height without scaling the padded surface or changing
// the distance covered by an authored thrust. The post is below the hit area.
export function practicePost() {
  const root = new T.Group();
  const steel = new T.MeshStandardMaterial({ color: 0x333c40, metalness: .55, roughness: .52 });
  const brass = new T.MeshStandardMaterial({ color: 0xac844b, metalness: .69, roughness: .43 });
  function band(y: number, h: number, top: number, bottom = top, mat = steel) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 48), mat);
    mesh.position.y = y + h / 2;
    mesh.castShadow = true;
    root.add(mesh);
  }
  band(0, .065, .21, .23);
  band(.065, .015, .21, .21, brass);
  band(.08, .15, .085, .17);
  band(.23, foot - .23, .061, .084);
  band(.23, .024, .09, .09, brass);
  band(foot - .049, .049, .103, .079, brass);
  function dispose() {
    for (const mesh of root.children) if (mesh instanceof T.Mesh) mesh.geometry.dispose();
    steel.dispose();
    brass.dispose();
  }
  return { root, dispose };
}

export function practicePlayer(study: WeaponStudy, item: Item, world: T.Scene, body: T.Object3D,
  result: (index: number, hit?: PracticeHit) => void) {
  const { scene, pad, makeTake, plan } = study.practiceRig(item.combo?.draft ?? 5);
  const post = new T.Group();
  const dust = clubDust();
  post.scale.setScalar(1 / handScale);
  post.position.copy(pad.root.position).multiplyScalar(-1 / handScale);
  post.position.y += foot - padFloor / handScale;
  // Translating the eye by the same amount as the mounted pad recreates
  // the workshop's authored contact position in the initial stance.
  const spawn = post.position.clone();
  if (!item.combo) spawn.set(0, eyeHeight, plan.mode === 'shot' ? 2.7 : Math.min(.96, plan.reach / 57));
  post.add(pad.root);
  pad.root.traverse(mesh => { if (mesh instanceof T.Mesh) mesh.castShadow = true; });
  world.add(post, dust.root);
  dust.root.scale.setScalar(1 / handScale);
  const contact = practiceContact(pad.root);
  const forward = new T.Vector3(0, 0, -1);
  const origin = body.position;
  let hit: PracticeHit | undefined, age = 0, last = 0, hold = 0;
  const thrust = item.combo?.edition?.id === 'drive';

  function evaluate(take: Take, index: number) {
    const strike = take.strikes[index]!;
    const aim = forward.clone().applyQuaternion(body.quaternion);
    // The cast/rail clips describe only the release. Test the line of
    // fire, rather than interpreting the near model as an extended arm.
    if (plan.mode === 'shot') return contact(origin, origin.clone().addScaledVector(aim, plan.reach / 24), .014);
    // Sweep a fixed material point through the impact window. Include the
    // incoming chord and the first part of free travel even at low fps.
    let previous: T.Vector3 | undefined;
    for (const offset of [-48, -24, 0, 22, 42]) {
      take.sample((strike.at + offset) / 1000);
      const point = strike.point.position().divideScalar(handScale).applyQuaternion(body.quaternion).add(origin);
      if (previous) {
        const touch = contact(previous, point, thrust ? .018 : .034);
        if (touch) return touch;
      }
      if (!offset && take.physicalArc) {
        // At close quarters the striking end may already be behind the
        // leather. Include the last section of the shaft, never the hand.
        const inside = point.clone().lerp(origin, thrust ? .48 : .32);
        const touch = contact(inside, point, .022);
        if (touch) return touch;
      }
      previous = point;
    }
    // The unchoreographed single swings are the existing gameplay clips.
    // They use directed reach and have no authored dummy contact pose.
    if (!take.physicalArc) return contact(origin, origin.clone().addScaledVector(aim, plan.reach / 52), .032);
  }

  const combo = practiceCombo(makeTake, !!item.combo, (take, index): boolean => {
    const point = evaluate(take, index);
    result(index, point);
    if (!point) return false;
    hit = point;
    last = index;
    age = combo.ms - take.strikes[index]!.at;
    return true;
  });
  function reset() {
    body.position.copy(spawn);
    body.rotation.set(0, 0, 0, 'YXZ');
    combo.reset();
    pad.sample(0);
    hit = undefined;
    dust.root.visible = false;
  }

  const camera = new T.PerspectiveCamera(66, 1, .016, 40);
  const near = new T.PerspectiveCamera(66, 1, camera.near * handScale, camera.far * handScale);
  function react() {
    if (thrust) pad.thrust(age, [7, 8, 6][last]!, last === 2 ? 520 : 293, hold);
    else pad.sample(age - hold, last === 2 ? undefined : 260, last === 1);
  }
  function draw(renderer: T.WebGLRenderer, dt: number, follow: boolean, walk: number, step: number) {
    if (hit) {
      age += dt * 1000;
      react();
      if (age > 700) hit = undefined;
    }
    const previousHit = hit;
    combo.advance(dt);
    dust.sample(age, hit?.point);
    const { take, ms, index } = combo;
    const strike = take.strikes[index]!;
    if (hit && hit !== previousHit) {
      hold = strike.hold;
      react();
    }
    const elapsed = ms - strike.at;
    study.sleeve?.show(thrust && index === 2);
    const aspect = renderer.domElement.width / renderer.domElement.height;
    if (aspect !== near.aspect || (near.fov === 66 && aspect === 1)) {
      camera.aspect = near.aspect = aspect;
      camera.fov = near.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.tan(33 * Math.PI / 180) *
        Math.min(1.55, Math.max(1, 1.4 / aspect))));
      near.updateProjectionMatrix();
      camera.updateProjectionMatrix();
    }
    near.position.set(0, 0, 0);
    near.quaternion.identity();
    if (follow) {
      if (thrust && index === 2) applySpearRush(near, elapsed, strike.hit);
      else if (strike.hit) applyImpact(near, elapsed, index === 2, index === 1, thrust);
      near.position.x += Math.sin(step) * walk * .041;
      near.position.y += Math.cos(2 * step) * walk * .035;
    }
    camera.position.copy(near.position).divideScalar(handScale).applyQuaternion(body.quaternion).add(origin);
    camera.quaternion.multiplyQuaternions(body.quaternion, near.quaternion);
    // Equal projection and scaled clipping planes let the two passes share
    // depth, so the tip can disappear behind the head at close range.
    renderer.shadowMap.enabled = true;
    renderer.render(world, camera);
    renderer.autoClear = false;
    try {
      renderer.shadowMap.enabled = false;
      renderer.render(scene, near);
    } finally {
      renderer.autoClear = true;
    }
  }
  function dispose() {
    post.removeFromParent();
    dust.dispose();
  }
  return { combo, reset, draw, dispose };
}
