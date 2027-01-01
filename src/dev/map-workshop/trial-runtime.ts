import type { TrialInput } from './trial';

// Install before loading ANY game modules. The gym supplies its own in-memory
// save manager, but initializers for settings and narration also use Storage.
class TrialStorage implements Storage {
  private readonly data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.data.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}

const status = document.querySelector<HTMLElement>('#status')!;
const controller = new AbortController();
const { signal } = controller;
window.addEventListener('pagehide', () => controller.abort(), { once: true });

function message(text: string) {
  status.hidden = false;
  status.textContent = text;
}
function fail(error: unknown) {
  if (!signal.aborted) message('无法开始试玩。' + (error instanceof Error ? error.message : String(error)));
}
async function play({ wire, draft, entry: requested }: TrialInput) {
  for (const name of ['localStorage', 'sessionStorage'])
    Object.defineProperty(window, name, { value: new TrialStorage() });

  message('正在校验地形与群落…');
  const { compileTrial } = await import('./trial-map');
  const { sampleVisit } = await import('./walkthrough');
  const { visitedContacts } = await import('./trial-contacts');
  if (signal.aborted) return;
  const { recipe, map, entry } = compileTrial(wire, draft, requested);
  message('正在准备第一人称场景…');
  const [{ createRiftGymRuntime }, { prepareR100Presentation }, { setArtStudyNarrationStorage }] =
    await Promise.all([
      import('../rift-gym-runtime'),
      import('@/systems/r100-world-presentation'),
      import('@/narrative/atmosphere'),
    ]);
  if (signal.aborted) return;
  setArtStudyNarrationStorage(null);
  await prepareR100Presentation(recipe, { signal, world: map });
  if (signal.aborted) return;
  const observe = visitedContacts(map.layout.enemySpawns);
  const runtime = createRiftGymRuntime({
    onWorkshopFrame(frame) {
      const contacts = observe(frame);
      if (!contacts) return;
      const { probe } = runtime.getState();
      if (!probe || probe.elapsedMs !== frame.elapsedMs) return;
      window.parent.postMessage(
        { kind: 'workshop-sample', point: { ...sampleVisit(probe), contacts } },
        location.origin,
      );
    },
    onReady() {
      runtime.start(map, 'bare', {
        productionRecipe: recipe,
        pollutionGrade: recipe.nativeDefinition.grade,
        assimilationMode: 'primary-v2',
        workshop: true,
        workshopStart: entry,
      });
    },
    onState(state) {
      if (state.running) {
        if (state.probe) {
          window.parent.postMessage(
            { kind: 'workshop-sample', point: sampleVisit(state.probe) },
            location.origin,
          );
        }
        if (state.paused) message('暂停中 · 点击这里或按 Esc 继续');
        else status.hidden = true;
      }
    },
    onReturn: () => window.parent.postMessage('workshop-exit', location.origin),
    onError: fail,
  });
  // Like the other development gyms, expose a read-only probe. No controls,
  // storage handles, scene objects or references to the draft cross out.
  Object.assign(window, {
    __mapTrial() {
      const { running, paused, probe } = runtime.getState();
      return {
        running,
        paused,
        probe,
        weather: { ...map.native.surface.weather },
        layoutSpawn: { ...map.layout.spawnPoint },
      };
    },
  });
  status.onclick = () => {
    if (runtime.getState().paused) runtime.togglePause();
  };
}

function receive(event: MessageEvent<TrialInput>) {
  if (
    event.origin !== location.origin ||
    event.source !== window.parent ||
    event.data?.kind !== 'workshop-start'
  )
    return;
  window.removeEventListener('message', receive);
  play(event.data).catch(fail);
}
if (import.meta.env.DEV && window.parent !== window) {
  window.addEventListener('message', receive);
  window.parent.postMessage('workshop-ready', location.origin);
} else message('请从开发版地图工坊打开第一人称试玩。');
