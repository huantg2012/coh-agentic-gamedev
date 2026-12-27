// Prepare a declared test loadout before entering the field. No run state is edited.
export async function kit(page, job) {
  if (!job.kit && !job.tools) return;
  await page.evaluate(async (job) => {
    const mod = async (path) =>
      import(
        /* @vite-ignore */ performance
          .getEntriesByType('resource')
          .map((r) => r.name)
          .reverse()
          .find((n) => n.includes('/src/' + path + '.ts')) ?? '/src/' + path + '.ts'
      );
    const { inventoryStore: store } = await mod('systems/inventory-store');
    const { specimen } = await mod('systems/arsenal/cases');
    const { catalog, isWeapon, armorSlot } = await mod('systems/arsenal/catalog');
    const { createCatalogContaminant } = await mod('systems/contaminant-catalog');
    const state = store.getState(),
      eq = state.equipment;
    if (job.kit) {
      if (!job.keepStarter) {
        for (const v of state.items) if (v.location.kind === 'carried') v.location = { kind: 'stash' };
        eq.toolIds = eq.toolIds.map(() => null);
      }
      for (const spec of job.kit) {
        const v = specimen(spec);
        const b = catalog[(v.weapon ?? v.apparel).definitionId];
        eq[isWeapon(b) ? 'weaponId' : armorSlot(b) + 'Id'] = v.id;
        state.items.push(v);
      }
      if (!store.loadState(state)) throw Error('Invalid kit ' + job.kit);
    }
    for (const [i, [definitionId, mode]] of (job.tools ?? []).entries()) {
      const id = 'route-' + i;
      const item = createCatalogContaminant({
        id,
        definitionId,
        appearanceId: 'wax_parcel',
        offeringProfileId: 'resist_25',
        quality: 'ordinary',
        acquiredOrdinal: 100 + i,
      });
      for (const r of [
        store.addContaminant(item),
        store.slotOffering(id, 0),
        store.finishOfferingImpact([id], 3, {}, 'grant-' + i),
        store.prepareTool(id, i, mode ?? undefined),
      ])
        if (!r.ok) throw Error(definitionId + ': ' + r.error);
    }
    const weight = store.getCarryWeight(),
      cap = store.getCapacity();
    if (
      weight > cap ||
      (job.weight !== undefined && weight !== job.weight) ||
      store.getItems().some((v) => v.location.kind === 'carried' && !store.isEquipped(v.id)) ||
      store.getAssembly().conflicts.length
    )
      throw Error('Invalid loadout ' + weight + '/' + cap);
  }, job);
}
