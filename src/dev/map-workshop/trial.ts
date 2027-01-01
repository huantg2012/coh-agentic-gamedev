import type { RiftGenerationWire } from '@/generation/rift-generation-protocol';

import type { Facing4, Vector2 } from '@/types/game-types';
import { appendVisit, newVisit, type Visit } from './walkthrough';
import { trialGuide, type GuidedTrial } from './route-guide';

/** The visitor may enter elsewhere without moving the map's spawn landmark. */
export interface TrialStart extends Vector2 {
  layer: 0 | 1;
  facing: Facing4;
  /** Camera angles in radians, from a live inspection or an entrance tangent. */
  look?: { yaw: number; pitch: number };
}

export interface TrialInput {
  kind: 'workshop-start';
  wire: RiftGenerationWire;
  draft: string;
  entry?: TrialStart;
}

// Keep game singletons (including audio, inventory and input) in a disposable
// document. The parent always owns the exit control, even on a broken load.
export function openTrial(
  wire: RiftGenerationWire,
  draft: string,
  collect: (v: Visit) => void,
  entry?: TrialStart,
  guide?: GuidedTrial,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#trial-window')!;
  if (dialog.open || !import.meta.env.DEV) return;
  const exit = document.querySelector<HTMLButtonElement>('#trial-exit')!;
  const reset = document.querySelector<HTMLButtonElement>('#trial-reset')!;
  let frame: HTMLIFrameElement | undefined;
  let visit = newVisit();
  // A restarted frame only supersedes its predecessor after a valid sample.
  let latest: Visit | undefined;
  const overlay = guide && trialGuide(guide, () => frame?.focus());
  function start() {
    frame?.remove();
    visit = newVisit();
    overlay?.update();
    frame = document.createElement('iframe');
    frame.title = '试玩当前裂隙草案';
    frame.src = './map-trial.html';
    dialog.append(frame);
  }
  function receive(event: MessageEvent) {
    if (event.origin !== location.origin || !frame || event.source !== frame.contentWindow) return;
    if (event.data?.kind === 'workshop-sample') {
      appendVisit(visit, event.data.point);
      if (visit.samples.length) {
        latest = visit;
        overlay?.update(visit.samples[visit.samples.length - 1]);
      }
    }
    if (event.data === 'workshop-exit') dialog.close();
    if (event.data === 'workshop-ready') {
      // postMessage makes one structured clone. Never transfer buffers from
      // the editor: undo, comparison and the next trial still need them.
      const input: TrialInput = { kind: 'workshop-start', wire, draft, entry };
      frame.contentWindow?.postMessage(input, location.origin);
      frame.focus();
    }
  }
  window.addEventListener('message', receive);
  dialog.oncancel = (e) => e.preventDefault();
  exit.onclick = () => dialog.close();
  reset.onclick = start;
  dialog.onclose = () => {
    window.removeEventListener('message', receive);
    exit.onclick = reset.onclick = dialog.onclose = dialog.oncancel = null;
    frame?.remove();
    frame = undefined;
    overlay?.close();
    if (latest) collect(latest);
  };
  dialog.showModal();
  start();
}
