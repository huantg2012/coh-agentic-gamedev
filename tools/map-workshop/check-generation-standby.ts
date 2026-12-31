import assert from 'node:assert/strict';
import { RiftGenerationClient, type RiftGenerationWorkerPort } from '@/generation/rift-generation-client';
import type {
  RiftGenerationRequest,
  RiftGenerationResponse,
  RiftGenerationInput,
} from '@/generation/rift-generation-protocol';
const input = { kind: 'departure', generation: {} } as RiftGenerationInput;
const workers: FakeWorker[] = [];
class FakeWorker implements RiftGenerationWorkerPort {
  onerror: RiftGenerationWorkerPort['onerror'] = null;
  onmessage: RiftGenerationWorkerPort['onmessage'] = null;
  onmessageerror: RiftGenerationWorkerPort['onmessageerror'] = null;
  request?: RiftGenerationRequest;
  closed = 0;
  constructor() {
    workers.push(this);
  }
  postMessage(m: RiftGenerationRequest) {
    assert(!this.request);
    this.request = m;
  }
  terminate() {
    this.closed++;
  }
  complete() {
    assert(this.request);
    this.onmessage!({
      data: { id: this.request.id, result: { generationMs: 73 } },
    } as MessageEvent<RiftGenerationResponse>);
  }
}
const main = new RiftGenerationClient(() => new FakeWorker());
const leave = main.prewarm();
assert.equal(main.prewarm(), leave);
assert.equal(workers.length, 1);
assert.equal(workers[0]!.request, undefined);
leave();
leave();
assert.equal(workers[0]!.closed, 1);
const release = main.prewarm();
const request = main.generate(input);
leave();
release();
assert.equal(workers[1]!.closed, 0);
assert.equal(workers[1]!.request!.input, input);
workers[1]!.complete();
assert.equal((await request).generationMs, 73);

const idle = main.prewarm();
workers.at(-1)!.onerror!({ message: 'module unavailable' } as ErrorEvent);
assert.equal(workers.at(-1)!.closed, 1);
main.prewarm();
idle();
const signal = new AbortController();
const pending = main.generate(input, signal.signal);
signal.abort();
await assert.rejects(pending, { name: 'AbortError' });
assert.equal(workers.at(-1)!.closed, 1);
const a = main.prewarm();
const first = main.generate(input),
  other = main.generate(input);
a();
workers.at(-2)!.complete();
workers.at(-1)!.complete();
await Promise.all([first, other]);
let block = true;
const failing = new RiftGenerationClient(() => {
  if (block) throw Error('not ready');
  return new FakeWorker();
});
failing.prewarm()();
block = false;
const fallback = failing.generate(input);
workers.at(-1)!.complete();
await fallback;
for (const worker of workers) {
  assert.equal(worker.closed, 1);
  assert.equal(worker.onmessage, null);
  assert.equal(worker.onerror, null);
}
console.log('空闲线程未接收生成请求。离开、接管、并发、脚本加载失败与取消均释放恰好一次。');
