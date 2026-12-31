import type { ReportGenerationStep, RiftGenerationInput, RiftGenerationRequest, RiftGenerationResponse, RiftGenerationWire } from './rift-generation-protocol';
import { requestWorker } from '@/utils/worker-request';

export const RIFT_GENERATION_TIMEOUT_MS = 60000;
/** Minimal worker boundary permits deterministic cancellation tests without a DOM. */
export interface RiftGenerationWorkerPort {
  onmessage: ((event: MessageEvent<RiftGenerationResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage(message: RiftGenerationRequest): void;
  terminate(): void;
}
export type RiftGenerationWorkerFactory = () => RiftGenerationWorkerPort;
const browserWorker: RiftGenerationWorkerFactory = () =>
  new Worker(new URL('./rift-generation-worker.ts', import.meta.url), { type: 'module', name: 'rift-generation' });
let requestSequence = 0;

export class RiftGenerationClient {
  private standby?: { worker: RiftGenerationWorkerPort; release(): void; detach(): void };

  constructor(private readonly createWorker: RiftGenerationWorkerFactory = browserWorker,
    private readonly timeoutMs = RIFT_GENERATION_TIMEOUT_MS) {
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > RIFT_GENERATION_TIMEOUT_MS)
      throw new Error('Generation timeout must be positive and at most 60000 ms');
  }

  /** Load only the module graph while the player packs. No request, random
   * choice, inventory read or simulated trip runs before confirmation. */
  prewarm(): () => void {
    if (this.standby) return this.standby.release;
    let worker: RiftGenerationWorkerPort;
    try {
      worker = this.createWorker();
    } catch {
      // Optional acceleration. A real request still has its normal error path.
      return () => {};
    }
    const detach = () => {
      clearTimeout(expiry);
      worker.onerror = null;
      worker.onmessageerror = null;
      this.standby = undefined;
    };
    const release = () => {
      if (this.standby?.worker !== worker) return;
      detach();
      worker.terminate();
    };
    const expiry = setTimeout(release, 45000);
    this.standby = { worker, release, detach };
    worker.onerror = release;
    worker.onmessageerror = release;
    return release;
  }

  private acquire(): RiftGenerationWorkerPort {
    const idle = this.standby;
    if (!idle) return this.createWorker();
    idle.detach();
    return idle.worker;
  }

  generate(input: RiftGenerationInput, signal?: AbortSignal, report?: ReportGenerationStep): Promise<RiftGenerationWire> {
    const request = { id: ++requestSequence, input, ...(report ? { measure: true } : {}) };
    return requestWorker(() => this.acquire(), request, data => {
      if ('error' in data) throw new Error(data.error);
      if (!('result' in data)) throw new Error('Malformed generation response');
      return data.result;
    }, { signal, timeoutMs: this.timeoutMs, label: 'Generation',
      onUpdate(message) {
        if ('step' in message && message.step) report?.(message.step);
      },
    });
  }
}
