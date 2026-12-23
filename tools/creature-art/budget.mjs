import assert from 'node:assert/strict';

// Per active creature or the showroom's single example of a colony.
// The game draws a different number of colonies and actors in every frame.
const limits = {
  human: [50000, 15000],
  animal: [32000, 12000],
  titan: [60000, 24000],
  colony: [10000, 4300],
};

export function checkFaces(id, near, far) {
  const family = /^titans?\//.test(id)
    ? 'titan'
    : /(?:^|\/)(Hound|Loom)(?:\/|$)/.test(id)
      ? 'animal'
      : /(?:^|\/)(Bearer|Choir)(?:\/|$)/.test(id)
        ? 'human'
        : 'colony';
  const [closeLimit, farLimit] = limits[family];
  assert(
    Number.isSafeInteger(near) && near > 0 && near <= closeLimit,
    id + ' 近景 ' + near + ' / ' + closeLimit,
  );
  assert(
    Number.isSafeInteger(far) && far > 0 && far <= farLimit && far < near,
    id + ' 远景 ' + far + ' / ' + farLimit,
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
        far = 0;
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
            far += g.accessors[p.extras?.cohFar ?? p.indices].count / 3;
          }
        node.children?.forEach(count);
      }
      g.scenes[g.scene ?? 0].nodes.forEach(count);
      checkFaces(titan ? key : key + '/' + id + '/' + grade, near, far);
    }
}

export function archiveFile(path) {
  const [world, stem] = path.split('/');
  const name = stem.replace(/\.glb$/, '');
  if (world === 'titans') return 'docs/art/workshop/titan-' + name + '-review-02/final.glb';
  const stage = ['beasts', 'remnants'].includes(name) ? 'rig' : 'binding';
  return 'docs/art/workshop/fauna-' + world + '-' + name + '-' + stage + '-01/final.glb';
}
