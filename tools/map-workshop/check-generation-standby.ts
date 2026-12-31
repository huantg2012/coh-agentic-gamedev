import assert from 'node:assert/strict';
import { RiftGenerationClient, type RiftGenerationWorkerPort } from '@/generation/rift-generation-client';
import { generationScopes, generationTiming } from '@/dev/map-workshop/generation-timing';
import type {
  RiftGenerationStep,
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
assert(!('measure' in workers[1]!.request!));
workers[1]!.complete();
assert.equal((await request).generationMs, 73);

const idle = main.prewarm();
workers.at(-1)!.onerror!({ message: 'module unavailable' } as ErrorEvent);
assert.equal(workers.at(-1)!.closed, 1);
main.prewarm();
idle();
const signal = new AbortController();
const observed: RiftGenerationStep[] = [];
const pending = main.generate(input, signal.signal, (step) => observed.push(step));
const measuring = workers.at(-1)!;
const current = measuring.request!.id;
assert.equal(measuring.request!.measure, true);
const reply = measuring.onmessage!;
const update = (id: number, step: RiftGenerationStep) =>
  reply({ data: { id, started: true, step } } as MessageEvent<RiftGenerationResponse>);
const terrain: RiftGenerationStep = { phase: 'terrain', attempt: 0, atMs: 2 };
update(current - 1, terrain);
assert.equal(observed.length, 0);
update(current, terrain);
assert.deepEqual(observed, [terrain]);
signal.abort();
update(current, { phase: 'master', attempt: 0, atMs: 12 });
assert.deepEqual(observed, [terrain]);
await assert.rejects(pending, { name: 'AbortError' });
assert.equal(workers.at(-1)!.closed, 1);
const a = main.prewarm();
const first = main.generate(input),
  other = main.generate(input);
a();
workers.at(-2)!.complete();
workers.at(-1)!.complete();
await Promise.all([first, other]);
const measured = main.generate(input, undefined, (step) => observed.push(step));
const last = workers.at(-1)!;
const sample: RiftGenerationStep[] = [
  { phase: 'master', attempt: 0, atMs: 10 },
  { phase: 'deployment', attempt: 0, atMs: 22 },
  { phase: 'master', attempt: 1, atMs: 36 },
  { phase: 'deployment', attempt: 1, atMs: 42 },
  { phase: 'routes', attempt: 1, atMs: 53 },
  { phase: 'surface', attempt: 1, atMs: 59 },
  { phase: 'identity', attempt: 1, atMs: 70 },
];
for (const step of sample)
  last.onmessage!({
    data: { id: last.request!.id, started: true, step },
  } as MessageEvent<RiftGenerationResponse>);
last.complete();
const ms = (await measured).generationMs;
const timing = generationTiming(observed, ms)!;
assert.deepEqual(timing.attempts, [34, 37]);
assert.deepEqual(
  timing.phases.map((p) => p.ms),
  [2, 8, 18, 25, 6, 11, 3],
);
assert.equal(
  timing.phases.reduce((sum, { ms }) => sum + ms, 0),
  ms,
);
const full = { reuse: false, message: '新地形' };
const reroll = { reuse: true, message: '同图重排' };
const sum = ({ phases }: { phases: { ms: number }[] }) => phases.reduce((n, p) => n + p.ms, 0);
// Validation is billed once. On this proposal the first attempt's terrain
// was reused and only the final content roll passed inspection.
assert.deepEqual(generationScopes(timing, [full, reroll]).map(sum), [73, 71, 34, 37]);
assert.deepEqual(generationScopes(timing, [full, full]).map(sum), [73]);
assert.deepEqual(generationScopes(timing, []).map(sum), [73]);
const changed = generationTiming(
  [
    { phase: 'terrain', attempt: 0, atMs: 2 },
    { phase: 'master', attempt: 0, atMs: 4 },
    { phase: 'master', attempt: 1, atMs: 7 },
    { phase: 'terrain', attempt: 2, atMs: 9 },
    { phase: 'terrain', attempt: 3, atMs: 11 },
    { phase: 'master', attempt: 3, atMs: 16 },
    { phase: 'master', attempt: 4, atMs: 22 },
    { phase: 'identity', attempt: 4, atMs: 24 },
  ],
  25,
)!;
const scopes = generationScopes(changed, [full, reroll, full, full, reroll]);
assert.deepEqual(scopes.map(sum), [25, 9, 14, 5, 2, 2, 11, 3]);
assert.deepEqual(
  scopes[1]!.phases.map((p) => p.ms),
  [4, 5],
);
assert.deepEqual(
  scopes[2]!.phases.map((p) => p.ms),
  [5, 8, 1],
);
assert(!generationTiming(observed.slice(0, -1), ms));
assert(!generationTiming(observed, 65));
assert(!generationTiming(observed.slice(1), ms));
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
