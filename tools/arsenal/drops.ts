/** Exercise the real ground renderers. All meshes come through the same
 * workshop GLB loader as a live pickup, including pending replacements. */
import { strandedItem, wetFibre } from '../../src/systems/crystal/gear-fibres';
import { recovered } from '../../src/systems/cinder/landmarks';
import { jetsam } from '../../src/systems/basin/landmarks';
import type { RiftPresentationItem } from '../../src/dev/spatial-study/stage/bridge';

export async function checkDrops() {
  const fixtures = [() => strandedItem(wetFibre()), recovered, jetsam];
  const counts: number[] = [];
  for (const make of fixtures) {
    const drop = make();
    const holder = drop.root.getObjectByName('workshop-slot')!;
    const place = (kind: RiftPresentationItem['kind'], modelId: string, visibility = 1) => {
      const item = {
        id: kind,
        kind,
        modelId,
        definitionId: kind === 'contaminant' ? 'catalog' : modelId,
        position: { x: 12, y: 24 },
        visibility,
      };
      return drop.place(item, 1);
    };
    const check = (id?: string) => {
      const list = holder.children;
      if (
        id
          ? list.length !== 1 || list[0]!.name !== 'workshop/' + id || !list[0]!.getObjectByProperty('isMesh', true)
          : !!list.length
      )
        throw Error('地面模型失配 ' + (id ?? '空') + ' / ' + list.map((m) => m.name));
    };
    try {
      check();
      await place('weapon', 'trident', 0);
      if (drop.root.visible) throw Error('遮挡时不应显示物件');
      check();
      const loading = place('weapon', 'trident');
      check();
      await loading;
      check('trident');
      const old = place('apparel', 'foot_rain');
      check();
      const shell = place('contaminant', 'wax_parcel');
      await Promise.all([old, shell]);
      check('wax_parcel');
      const later = place('weapon', 'flail');
      drop.release();
      await later;
      check();
      await place('apparel', 'foot_rain');
      check('foot_rain');
      counts.push(holder.children[0]!.getObjectsByProperty('isMesh', true).length);
      await place('apparel', 'unpublished-test-object');
      check();
    } finally {
      drop.release();
    }
  }
  return counts;
}
