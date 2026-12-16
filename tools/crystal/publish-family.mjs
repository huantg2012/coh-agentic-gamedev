/** Publish proofed output only. Never include a low-resolution look test. */
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export function publish({ roles: family, folder, workshop, gradeKey }) {
  const base = fileURLToPath(new URL('../..', import.meta.url));
  assert(process.argv[2], '请提供 Blender 成品目录');
  const source = resolve(process.argv[2]);
  const check = process.argv.includes('--check');
  const queue = [];
  function deliver(role, filename, directory, output = filename) {
    const dest = join(base, directory);
    const from = join(source, role, filename);
    const bytes = readFileSync(from);
    if (filename.endsWith('.glb')) {
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(4), 2);
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      if (filename === 'final.glb') {
        const names = new Set(gltf.nodes.map((o) => o.name));
        for (const node of role === 'beasts'
          ? ['Hound', 'Loom', 'LoomFoot7', 'HoundFoot3']
          : ['CrystalLow', 'CrystalMedium', 'CrystalSevere', 'Eye', 'FootL', 'FootR'])
          assert(names.has(node), node);
        if (role !== 'beasts')
          assert.deepEqual(gltf.animations.map((a) => a.name).sort(), [
            'Idle',
            'Recover',
            'Strike',
            'Walk',
            'Windup',
          ]);
        else
          for (const grade of ['low', 'medium', 'severe'])
            assert(gltf.nodes.filter((n) => n.extras?.[gradeKey] === grade).length === 2);
      }
    }
    const target = join(dest, output);
    if (check) assert(bytes.equals(readFileSync(target)), target);
    else queue.push({ from, dest, target });
  }
  const selected = process.argv.slice(3).filter((arg) => arg !== '--check');
  const roles = selected.length ? selected : family;
  for (const role of roles) {
    assert(family.includes(role));
    const dir = 'docs/art/workshop/' + workshop + '-' + role + '-';
    if (role !== 'beasts')
      for (const id of ['body', 'rig', 'cloth', 'gear']) {
        deliver(role, id + '.glb', dir + (id === 'cloth' ? 'clothes' : id) + '-01');
      }
    deliver(role, role + '.blend', dir + 'binding-01');
    deliver(role, 'final.glb', dir + 'binding-01');
    deliver(role, 'final.glb', 'public/' + folder, role + '.glb');
  }
  // Check the complete batch before changing the workshop or live game files.
  for (const { from, dest, target } of queue) {
    mkdirSync(dest, { recursive: true });
    copyFileSync(from, target);
  }
}
