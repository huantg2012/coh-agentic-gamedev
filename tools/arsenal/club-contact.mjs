// node --import tsx tools/arsenal/club-contact.mjs [baseball_bat cane telescopic_baton crowbar short_spear long_spear trident boar_spear hook_spear short_knife dagger machete sabre boning_knife]
// Test the whole moving model, including the butt, lamp bail,
// torso and raised trim. check-grips separately measures the small gap
// between each intended strike vertex and the leather.
import assert from 'node:assert/strict';
import * as T from 'three';
import { gripModels } from './grip-models.mjs';
import { gripController } from '../../src/dev/showroom/grip/controller.ts';
import { mm } from '../../src/dev/showroom/grip/contact.ts';
import { hasMotionStudy } from '../../src/arsenal/motion-workshop.ts';
import { bladeTake } from '../../src/dev/showroom/blade-take.ts';
import { clubTake } from '../../src/dev/showroom/crowbar-take.ts';
import { spearLift, spearPunch } from '../../src/dev/showroom/short-spear-follow.ts';
import { spearTake } from '../../src/dev/showroom/short-spear.ts';
import { strikePad } from '../../src/dev/showroom/strike-pad.ts';
import { poseAt } from '../../src/systems/arsenal/choreography.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';

// Each rigid piece gets a local tree of triangle bounds. Moving the cage
// or recoiling the head then requires only a new relative transform.
function tree(items) {
  const box = new T.Box3();
  for (const item of items) box.union(item.box);
  if (items.length <= 8) return { box, items };
  const span = box.getSize(new T.Vector3());
  const axis = ['x', 'y', 'z'].reduce((a, b) => span[a] >= span[b] ? a : b);
  items.sort((a, b) => a.center[axis] - b.center[axis]);
  const half = items.length >> 1;
  return { box, left: tree(items.slice(0, half)), right: tree(items.slice(half)) };
}

function build(root, omit) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const items = [];
  function visit(obj) {
    if (obj === omit || !obj.visible) return;
    if (obj.isMesh) {
      const { index, attributes: { position } } = obj.geometry;
      const local = inverse.clone().multiply(obj.matrixWorld);
      const points = Array.from({ length: position.count }, (_, i) =>
        obj.getVertexPosition(i, new T.Vector3()).applyMatrix4(local));
      const at = i => points[index ? index.getX(i) : i];
      for (let i = 0, n = index?.count ?? points.length; i < n; i += 3) {
        const face = new T.Triangle(at(i), at(i + 1), at(i + 2));
        if (!face.getArea()) continue;
        const box = new T.Box3().setFromPoints([face.a, face.b, face.c]);
        items.push({ face, box, center: box.getCenter(new T.Vector3()), label: obj.name || obj.geometry.type });
      }
    }
    obj.children.forEach(visit);
  }
  visit(root);
  assert.ok(items.length, '没有可检查的实体 ' + root.name);
  return { root, node: tree(items) };
}

function contactTest(weapon) {
  const source = build(weapon);
  const relative = new T.Matrix4(), transformed = new T.Triangle();
  const ray = new T.Ray(), intersection = new T.Vector3();
  let stamp = 0;
  function crosses(p, q, face) {
    ray.origin.copy(p);
    ray.direction.subVectors(q, p);
    return ray.intersectTriangle(face.a, face.b, face.c, false, intersection) &&
      intersection.distanceToSquared(p) <= ray.direction.lengthSq();
  }
  function intersects(a, b) {
    return crosses(a.a, a.b, b) || crosses(a.b, a.c, b) || crosses(a.c, a.a, b);
  }
  function bounds(node) {
    if (node.stamp !== stamp) {
      node.stamp = stamp;
      node.transformed ??= new T.Box3();
      node.transformed.copy(node.box).applyMatrix4(relative);
    }
    return node.transformed;
  }
  function test(a, b, descend) {
    if (!bounds(a).intersectsBox(b.box)) return;
    if (!a.items && (descend || b.items)) return test(a.left, b, false) || test(a.right, b, false);
    if (!b.items) return test(a, b.left, true) || test(a, b.right, true);
    for (const item of a.items) {
      const box = bounds(item);
      if (!box.intersectsBox(b.box)) continue;
      transformed.copy(item.face);
      transformed.a.applyMatrix4(relative);
      transformed.b.applyMatrix4(relative);
      transformed.c.applyMatrix4(relative);
      for (const other of b.items) {
        if (box.intersectsBox(other.box) &&
          (intersects(transformed, other.face) || intersects(other.face, transformed))) {
          const local = intersection.clone().applyMatrix4(relative.clone().invert());
          return item.label + ' / ' + other.label + ' 挂点坐标 ' + local.toArray().map(x => x.toFixed(5)).join(', ');
        }
      }
    }
  }
  return (other, advance) => {
    stamp++;
    relative.copy(other.root.matrixWorld).invert();
    if (advance) relative.multiply(new T.Matrix4().makeTranslation(advance));
    relative.multiply(weapon.matrixWorld);
    return test(source.node, other.node, true);
  };
}

async function check(id, edition) {
  const grade = Number(process.env.ARSENAL_DYE ?? 0);
  assert([0, 1, 2, 3, 4].includes(grade));
  const { hands, frame, bar, lantern, mount } = await gripModels(grade);
  await mount(id);
  const shoulders = [hands.leftArm, hands.rightArm].map((arm, i) => {
    const s = new T.Object3D();
    s.position.y = arm.rig.userData.upper_mm / 1000;
    arm.rig.getObjectByName(i ? 'R_Upper' : 'L_Upper').add(s);
    return s;
  });
  const grip = gripController(hands, id, shoulders, bar, lantern);
  const thrust = catalog[id].type === '矛';
  const blade = catalog[id].type === '刀';
  const take = blade ? bladeTake(grip, bar, lantern, id) : thrust ? spearTake(grip, bar, lantern, id, edition) : clubTake(grip, bar, lantern, id, edition);
  const pad = strikePad();
  if (blade) pad.alignCuts(take.target, take.cuts);
  else if (thrust) pad.alignThrusts(take.target, take.contact);
  else pad.alignSweeps(take.target, take.edition === 'impact');
  const plan = describe(trial(catalog[id], 0), false, true).a;
  const cage = lantern.getObjectByName('Cage');
  const head = pad.marks[0].parent, torso = head.parent;
  const lampOnly = Object.entries({ 提梁: build(lantern, cage), 灯身: build(cage) });
  const crown = build(head), chest = build(torso, head);
  const dummy = Object.entries({ 靶头: crown, 躯干: chest, 底座: build(pad.root, torso) });
  const withPad = [...lampOnly, ...dummy];
  const gloveBounds = new T.Box3(), partBounds = new T.Box3();
  let test, frames = 0;
  function inspect(label, ms, step, showPad) {
    grip.restore();
    frame.elapsedMs = 0;
    frame.player.attack = poseAt(plan, 0, step.hit, 1);
    hands.sample(frame, 0, 0);
    take.sample(step.version, step.elapsed, step.hit, step.transition);
    bar.updateWorldMatrix(true, true);
    lantern.updateWorldMatrix(true, true);
    if (showPad) pad.root.updateWorldMatrix(true, true);
    test ??= contactTest(bar);
    for (const [name, part] of showPad ? withPad : lampOnly) {
      const overlap = test(part);
      assert.ok(!overlap, catalog[id].name + ' ' + label + ' @ ' + ms + ' ms 穿入' + name + ' ' + overlap);
    }
    // A negative intersection result alone could mean the club missed.
    // Each driven thrust stays against the same patch of moving leather.
    // Test the whole contact window, including the last attached frame.
    const clip = take.clips[step.version];
    const dt = step.elapsed - clip.contact;
    const follow = step.version === 7 && take.contact?.punch ? spearPunch
      : step.version === 8 && take.contact?.lift ? spearLift : step.version === 6 && take.follow;
    const attached = blade ? Math.floor(clip.hold * .47) : follow ? follow.separate : thrust ? clip.hold : 0;
    if (step.hit && dt >= 0 && dt <= attached) {
      const point = take.points[step.version].position();
      const direction = blade ? head.localToWorld(new T.Vector3(0, .56, 0)).sub(point)
        : thrust ? new T.Vector3(0, 1, 0).applyQuaternion(bar.quaternion) : take.target.clone().sub(point);
      const surface = thrust && (step.version === 7 || !follow) ? chest : crown;
      assert.ok(test(surface, direction.setLength(.5 * mm)), catalog[id].name + ' ' + label + ' @ ' + ms + ' ms 未触靶');
    }
    frames++;
  }

  for (const [i, version] of [7, 8, 6].entries()) {
    const clip = take.clips[version], release = clip.contact + clip.hold;
    for (const hit of [false, true]) {
      for (let ms = 0; ms <= clip.interval; ms++) {
        if (blade && hit) pad.slice(ms - clip.contact, version, clip.interval - clip.contact, clip.hold);
        else if (thrust && hit) pad.thrust(ms - clip.contact, version, clip.interval - clip.contact, clip.hold);
        else if (hit) pad.sample(ms - release, version === 6 ? undefined : clip.interval - release, version === 8);
        const label = '第' + (i + 1) + '击' + (hit ? '命中' : '挥空');
        inspect(label, ms, { hit, version, elapsed: ms }, hit);
        // Check that the grip clears the dummy as the shaft hits the
        // head. Rebuild the deformed leather at approach, plant and exit.
        const follow = take.follow && (version === 6 || take.contact?.punch) && ms >= clip.contact && ms <= release;
        if (hit && ((blade && ms >= clip.contact - 34 && ms <= release + 35 && ms % 3 === 0) || ms === clip.contact - 12 || ms === clip.contact || ms === release + 12 || follow)) {
          hands.rightArm.anchor.updateMatrixWorld(true);
          // Use current skinned vertices, not the static bind-pose bounds.
          // A separated pair needs no 40k-triangle tree rebuilt this frame.
          gloveBounds.setFromObject(hands.rightArm.glove, true);
          let gloveTest;
          for (const [name, part] of dummy) {
            partBounds.copy(part.node.box).applyMatrix4(part.root.matrixWorld);
            if (!gloveBounds.intersectsBox(partBounds)) continue;
            gloveTest ??= contactTest(hands.rightArm.glove);
            const overlap = gloveTest(part);
            assert.ok(!overlap, catalog[id].name + ' ' + label + ' @ ' + ms + ' ms 手套穿入' + name + ' ' + overlap);
          }
        }
      }
    }
  }
  function combo(hits, loop) {
    const { duration, strikes, sample } = take.combo(hits, loop);
    const label = hits.map(h => h ? '中' : '空').join('') + (loop ? '循环' : '');
    const showPad = hits.some(Boolean);
    for (let ms = 0; ms <= duration; ms++) {
      if (showPad) pad.sequence(ms, strikes, duration, loop, take.finish);
      inspect(label, ms, sample(ms), showPad);
    }
  }
  for (let mask = 0; mask < 8; mask++) {
    const hits = [1, 2, 4].map(bit => !!(mask & bit));
    if (mask < 4) combo(hits.slice(0, 2), false);
    combo(hits, false);
    combo(hits, true);
  }
  grip.restore();
  pad.dispose();
  console.log(catalog[id].name + (blade ? '挥砍版' : thrust ? edition === 'turn' ? '转体版' : '重刺版' : edition === 'impact' ? '重击版' : '蓄势版') + ' · 单击、前两击、三连击和循环逐毫秒采样 ' + frames +
    ' 次，武器与提灯、假人的相交检查及命中前后手套检查通过。');
}

const ids = process.argv.slice(2);
for (const id of ids.length ? ids : Object.keys(catalog).filter(id => ['棍', '矛', '刀'].includes(catalog[id].type) && hasMotionStudy(id))) {
  if (catalog[id]?.type === '刀') {
    await check(id, 'cut');
    continue;
  }
  if (catalog[id]?.type === '矛') {
    await check(id, 'turn');
    await check(id, 'impact');
    continue;
  }
  assert.equal(catalog[id]?.type, '棍', id);
  for (const edition of ['impact', 'windup']) await check(id, edition);
}
