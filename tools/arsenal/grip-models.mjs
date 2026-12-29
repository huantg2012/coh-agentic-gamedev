// Headless workshop tests use the shipped skeleton, weights and geometry.
// Skip only the texture decoder, which needs a browser.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Hands } from '../../src/systems/crystal/equipment.ts';
import { alignWeapon } from '../../src/systems/arsenal/choreography.ts';
import { rigidCopy } from '../../src/systems/outfit/assets.ts';
import { gradedModelId } from '../../src/systems/outfit/catalog.ts';
import { hammerTake, hammerDrafts } from '../../src/dev/showroom/hammer-take.ts';
import { createPresentationFrame } from '../../src/dev/spatial-study/stage/bridge.ts';

globalThis.self ??= globalThis;
const loader = new GLTFLoader().register(parser => {
  parser.loadMaterial = async () => new MeshBasicMaterial();
  return { name: 'geometry-only' };
});

async function model(name) {
  const proof = process.env.OUTFIT_GRIP_PROOF === '1' && /^outfit\/\w+_d[1-4]$/.test(name);
  const bytes = await readFile(proof ? join(process.env.OUTFIT_PROOFS, name.slice(7), 'surface.glb')
    : new URL('../../public/' + name + '.glb', import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  return { root: gltf.scene, clips: gltf.animations };
}

export async function gripModels(grade = 0) {
  const assets = new Map();
  for (const file of ['crystal/arms', 'crystal/lantern', 'outfit/crowbar_plain']) {
    assets.set(file + '.glb', await model(file));
  }
  const hands = new Hands(assets);
  const bar = hands.scene.getObjectByName('bar'), lantern = hands.scene.getObjectByName('lantern');
  let hammer;
  const frame = createPresentationFrame();
  frame.player.facing = -Math.PI / 2;
  async function mount(id, combo = false) {
    hammer?.restore();
    frame.player.weaponDefinitionId = id;
    const shaft = alignWeapon(rigidCopy((await model('outfit/' + gradedModelId(id, grade))).root), id);
    shaft.name = id;
    bar.children[0].clear().add(shaft);
    hands.sample(frame, 0, 0);
    hammer = combo || id === 'claw_hammer' ? hammerTake(hands, bar, lantern, id) : undefined;
    hammer?.sample(hammerDrafts[4], 0, true, false);
    return shaft;
  }
  return { hands, bar, lantern, get hammer() { return hammer; }, frame, mount };
}
