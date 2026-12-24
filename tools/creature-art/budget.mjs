import assert from 'node:assert/strict';

// Per active creature or the showroom's single example of a colony.
// The game draws a different number of colonies and actors in every frame.
const limits = {
  human: [50000, 15000, 5000],
  animal: [32000, 12000, 3500],
  titan: [60000, 24000, 10000],
  colony: [10000, 4300, 1600],
};

export function checkFaces(id, near, far, distant) {
  const family = /^titans?\//.test(id)
    ? 'titan'
    : /(?:^|\/)(Hound|Loom)(?:\/|$)/.test(id)
      ? 'animal'
      : /(?:^|\/)(Bearer|Choir)(?:\/|$)/.test(id)
        ? 'human'
        : 'colony';
  const [closeLimit, farLimit, distantLimit] = limits[family];
  assert(
    Number.isSafeInteger(near) && near > 0 && near <= closeLimit,
    id + ' 近景 ' + near + ' / ' + closeLimit,
  );
  assert(
    Number.isSafeInteger(far) && far > 0 && far <= farLimit && far < near,
    id + ' 远景 ' + far + ' / ' + farLimit,
  );
  assert(
    Number.isSafeInteger(distant) && distant > 0 && distant <= distantLimit && distant < far,
    id + ' 第三档 ' + distant + ' / ' + distantLimit,
  );
}

// The two animals and all three growth tiers in a file never draw together.
// Count scene nodes (including instances), not the inventory of primitives.
export function checkModel(key, g) {
  const animals = /\/(beasts|remnants)$/.test(key);
  const titan = key.startsWith('titans/');
  const ids = animals
    ? ['Hound', 'Loom']
    : [titan ? key : /\/(bearer|diver|stoker)$/.test(key) ? 'Bearer' : 'Choir'];
  for (const id of ids)
    for (const grade of titan ? ['severe'] : ['low', 'medium', 'severe']) {
      let near = 0,
        far = 0,
        distant = 0,
        hasDistant = false;
      function count(index) {
        const node = g.nodes[index];
        if (animals && /^(Hound|Loom)$/.test(node.name) && node.name !== id) return;
        const tier =
          node.extras?.ashGrade ??
          node.extras?.basinGrade ??
          /^Crystal(Low|Medium|Severe)$/.exec(node.name)?.[1].toLowerCase();
        if (tier && tier !== grade) return;
        if (node.mesh !== undefined)
          for (const p of g.meshes[node.mesh].primitives) {
            near += g.accessors[p.indices].count / 3;
            const middle = p.extras?.cohFar;
            const last = p.extras?.cohFar2;
            if (last !== undefined) {
              assert(
                Number.isInteger(middle) &&
                  Number.isInteger(last) &&
                  g.accessors[last]?.type === 'SCALAR' &&
                  g.accessors[last].count < g.accessors[middle].count &&
                  g.accessors[last].count % 3 === 0,
                key + ' 无效的第三档索引',
              );
              hasDistant = true;
            }
            far += g.accessors[middle ?? p.indices].count / 3;
            distant += g.accessors[last ?? middle ?? p.indices].count / 3;
          }
        node.children?.forEach(count);
      }
      g.scenes[g.scene ?? 0].nodes.forEach(count);
      const wake = titan ? 370 : 0;
      assert(hasDistant, key + '/' + id + '/' + grade + ' 缺少第三档');
      checkFaces(titan ? key : key + '/' + id + '/' + grade, near + wake, far + wake, distant + wake);
    }
}

export function archiveFile(path) {
  const [world, stem] = path.split('/');
  const name = stem.replace(/\.glb$/, '');
  if (world === 'titans') return 'docs/art/workshop/titan-' + name + '-review-03/final.glb';
  const stage = ['beasts', 'remnants'].includes(name) ? 'rig' : 'binding';
  return 'docs/art/workshop/fauna-' + world + '-' + name + '-' + stage + '-02/final.glb';
}
