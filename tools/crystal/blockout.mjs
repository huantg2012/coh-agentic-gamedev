// Export the production footprint and a fixed sample of the real hollow walls.
// Deliberately omit sky, creatures, landmarks and nonblocking scenery.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const dir = process.argv[2];
assert(dir, 'Specify a destination folder outside the workshop');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const url = new URL('/grove-blockout', process.env.DEV_URL ?? 'http://127.0.0.1:3177');
  await page.route(url.href, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><link rel="icon" href="data:,">' }),
  );
  await page.goto(url.href);
  const basin = process.argv.includes('--basin');
  const kilns = process.argv.includes('--kilns');
  const grades = process.argv.slice(3).filter((v) => v !== '--kilns' && v !== '--basin');
  if (!grades.length) grades.push('low', 'medium', 'severe');
  await mkdir(dir, { recursive: true });
  for (const grade of grades) {
    assert(['low', 'medium', 'severe'].includes(grade));
    const { encoded, names } = await page.evaluate(
      async ({ grade, kilns, basin }) => {
        const [
          T,
          { GLTFExporter },
          { walkableBed },
          { RiftGenerationClient },
          { hydrateRiftGeneration },
          { hydrateR100MasterWorld },
          { createR100ProductionRecipe },
          { growForest },
          { raiseKilns },
          { raiseBasin },
          { keeperEyeHeight },
        ] = await Promise.all([
          import('/@id/three'),
          import('/@id/three/examples/jsm/exporters/GLTFExporter.js'),
          import('/src/dev/showroom/grove-blockout.ts'),
          import('/src/generation/rift-generation-client.ts'),
          import('/src/generation/rift-generation-protocol.ts'),
          import('/src/generation/world-study/r100-native-data.ts'),
          import('/src/generation/world-study/r100-package.ts'),
          import('/src/systems/crystal/forest.ts'),
          import('/src/systems/cinder/ridge.ts'),
          import('/src/systems/basin/basin.ts'),
          import('/src/systems/crystal/equipment.ts'),
        ]);
        const [id, seed] = basin ? ['ruptured-film', 156] : kilns ? ['cinder-ridge', 92] : ['crystal-fibre', 156];
        const wire = await new RiftGenerationClient().generate(
          { kind: 'departure', generation: createR100ProductionRecipe(id, seed, grade) },
          new AbortController().signal,
        );
        const { layout, world } = hydrateRiftGeneration(wire);
        const map = hydrateR100MasterWorld(world.native, layout);
        const stage = new T.Scene();
        const forest = (basin ? raiseBasin : kilns ? raiseKilns : growForest)(stage, map);
        forest.update(layout.spawnPoint.x, layout.spawnPoint.y, 7.25);
        const scene = new T.Scene(),
          group = new T.Group();
        group.name = [id, grade, seed].join('-');
        scene.add(group);
        const substrate = walkableBed(layout);
        substrate.name = 'floor';
        group.add(substrate);
        const clay = new T.MeshStandardMaterial({ color: 0xbdb6a4, roughness: 0.86, side: T.DoubleSide });
        const wall = new T.MeshStandardMaterial({ color: 0x639094, roughness: 0.93, side: T.DoubleSide });
        const entry = new T.MeshStandardMaterial({ color: 0x996035 });
        const marker = new T.Mesh(new T.CapsuleGeometry(8, keeperEyeHeight - 16, 5, 12), entry);
        marker.name = 'entry-height-' + keeperEyeHeight;
        marker.position.set(layout.spawnPoint.x, keeperEyeHeight / 2, layout.spawnPoint.y);
        group.add(marker);
        for (const [i, node] of forest.hollowParts
          .map(o=>basin ? o.getObjectByName('basin/pool') : o)
          .filter((o) => o.name === (basin ? 'basin/pool' : kilns ? 'kilns/flue' : 'crystal-absence'))
          .entries()) {
          const g = new T.BufferGeometry();
          const count = node.geometry.attributes.position.count;
          const v = new Float32Array(3 * count),
            p = new T.Vector3();
          node.updateWorldMatrix(true, false);
          for (let j = 0; j < count; j++)
            node
              .getVertexPosition(j, p)
              .applyMatrix4(node.matrixWorld)
              .toArray(v, j * 3);
          g.setAttribute('position', new T.BufferAttribute(v, 3));
          if (node.geometry.index) g.setIndex(node.geometry.index);
          g.computeVertexNormals();
          const surface = new T.Mesh(g, wall);
          surface.name = 'hollow-' + i;
          group.add(surface);
        }
        const bodies = basin
          ? stage.children.filter((n) => n.name === 'basin/reef' || n.name === 'basin/bank')
          : kilns
          ? stage.children.filter((n) => n.name === 'kilns/shoulder' || n.name === 'kilns/fan')
          : stage.children.slice(stage.children.indexOf(forest.bed) + 1);
        for (const [i, body] of map.meshes.entries()) {
          if (!body.spec.blocking) continue;
          const src = bodies[i];
          if (
            !src.isMesh ||
            src.name !== (basin ? 'basin/reef' : kilns ? 'kilns/shoulder' : (body.spec.shapeProfile ?? body.spec.family))
          )
            throw Error('mismatched native volume');
          const volume = new T.Mesh(src.geometry, clay);
          volume.name = 'rock-' + i + '-' + src.name;
          volume.position.copy(src.position);
          volume.scale.copy(src.scale);
          group.add(volume);
        }
        group.position.set(
          -layout.tileMap.cols * layout.tileMap.tileSize * 0.5,
          0,
          -layout.tileMap.rows * layout.tileMap.tileSize * 0.5,
        );
        scene.updateMatrixWorld(true);
        const bin = await new GLTFExporter().parseAsync(scene, { binary: true });
        const encoded = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result.split(',')[1]);
          r.onerror = reject;
          r.readAsDataURL(new Blob([bin]));
        });
        return { encoded, names: group.children.map((o) => o.name) };
      },
      { grade, kilns, basin },
    );
    assert.deepEqual(errors, []);
    assert(names.some((n) => n.startsWith('hollow-')));
    const data = Buffer.from(encoded, 'base64');
    assert.equal(data.toString('ascii', 0, 4), 'glTF');
    assert.equal(data.readUInt32LE(8), data.length);
    const description = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
    assert.equal(description.meshes.length, names.length);
    await writeFile(join(dir, grade + '.glb'), data);
    console.log(grade, names.length, 'meshes', data.length, 'bytes');
  }
} finally {
  await browser.close();
}
