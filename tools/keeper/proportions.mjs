import assert from 'node:assert/strict';
import * as T from 'three';

// Match the comparison plate (first frame, no gameplay accents). Measure the
// dressed mesh, including seams and buckles. All distances are millimetres.
export function proportions({ scene, animations }) {
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(T.AnimationClip.findByName(animations, '持灯待机')).play();
  mixer.update(0);
  scene.updateMatrixWorld(true);
  const joint = (name) => scene.getObjectByName(name).getWorldPosition(new T.Vector3()).multiplyScalar(1000);
  const meshes = scene.getObjectsByProperty('isSkinnedMesh', true).map((mesh) => {
    const { attributes, index } = mesh.geometry;
    const points = Array.from({ length: attributes.position.count }, (_, i) => {
      const p = mesh.getVertexPosition(i, new T.Vector3()).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000);
      const bone = mesh.skeleton.bones[attributes.skinIndex.getX(i)].name;
      return { p, bone };
    });
    return { points, index, name: mesh.material.name };
  });
  const x = new T.Vector3(1, 0, 0), y = new T.Vector3(0, 1, 0);
  // Intersect triangle edges with a plane. Picking the nearest row of
  // vertices would make the measurement depend on fold density.
  function width(materials, joints, axis = x, normal = y, level = null) {
    let low = Infinity, high = -Infinity;
    function add(value) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    for (const { points, index, name } of meshes) {
      if (!materials.test(name)) continue;
      if (level === null) {
        for (const { p, bone } of points) if (joints.test(bone)) add(p.dot(axis));
        continue;
      }
      for (let i = 0; i < index.count; i += 3) {
        let a = points[index.getX(i + 2)];
        for (let k = i; k < i + 3; k++) {
          const b = points[index.getX(k)];
          const u = a.p.dot(normal) - level, v = b.p.dot(normal) - level;
          if ((u < 0) !== (v < 0) && joints.test(a.bone) && joints.test(b.bone))
            add(T.MathUtils.lerp(a.p.dot(axis), b.p.dot(axis), u / (u - v)));
          a = b;
        }
      }
    }
    assert.ok(high > low, 'Empty section ' + joints + ' at ' + level);
    return high - low;
  }

  const report = {
    hood: width(/^cloth$/, /^(head|neck)/),
    scarf: width(/^scarf$/, /^(neck|chest)/),
    shoulders: width(/^cape$/, /./),
    chest: width(/^cloth$/, /^(ribs|chest)/, x, y, 1215),
    belt: width(/^(leather|edge)$/, /^pelvis$/, x, y, 1100),
    skirt: width(/^cloth$/, /^(skirt|hem)/),
  };
  for (const side of ['L', 'R']) {
    const wrist = joint('hand' + side);
    const elbow = joint('forearm' + side);
    const arm = elbow.sub(wrist).normalize();
    const across = new T.Vector3(arm.y, -arm.x, 0).normalize();
    const forearm = new RegExp('^forearm' + side + '$');
    const foot = new RegExp('^(shin|foot|toe)' + side + '$');
    const section = (height, axis = x) => width(/./, foot, axis, y, height);
    report['sleeve' + side] = width(/^cloth$/, forearm, across, arm, wrist.dot(arm) + 160);
    report['cuff' + side] = width(/^(leather|edge)$/, forearm, across, arm, wrist.dot(arm) + 55);
    report['calf' + side] = Math.max(...Array.from({ length: 21 }, (_, i) => section(350 + i * 5)));
    report['bootTop' + side] = section(250);
    report['strap' + side] = section(215);
    report['ankle' + side] = section(160);
    report['ankleDepth' + side] = section(160, new T.Vector3(0, 0, 1));
    report['sole' + side] = section(30);
    report['ankleToCalfPct' + side] = (100 * report['ankle' + side]) / report['calf' + side];
  }
  mixer.stopAllAction();
  return report;
}
