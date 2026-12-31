import type { RiftGenerationPhase, RiftGenerationStep } from '@/generation/rift-generation-protocol';

export const phaseName: Record<RiftGenerationPhase, string> = {
  terrain: '地形与视线',
  master: '出口、地面与群落',
  deployment: '物资和巡逻',
  routes: '通路检查',
  surface: '桥屋、地表与整图',
  identity: '地图签名',
};

/** Events and generationMs use the same clock on the worker. The time spent
 * before its first terrain proposal belongs to validation, not to attempt 0. */
export function generationTiming(steps: readonly RiftGenerationStep[], generationMs: number) {
  if (!steps.length || steps[0]?.phase !== 'terrain' || steps[steps.length - 1]?.phase !== 'identity') return;
  const totals = new Map<string, number>([['配方检查', steps[0].atMs]]);
  const attempts: number[] = [];
  for (const [i, step] of steps.entries()) {
    const dt = (steps[i + 1]?.atMs ?? generationMs) - step.atMs;
    const title = phaseName[step.phase];
    if (
      !(dt >= 0) ||
      !Number.isFinite(dt) ||
      !(step.atMs >= 0) ||
      !title ||
      !Number.isInteger(step.attempt) ||
      step.attempt < 0 ||
      step.attempt > attempts.length ||
      step.attempt < attempts.length - 1
    )
      return;
    totals.set(title, (totals.get(title) ?? 0) + dt);
    attempts[step.attempt] = (attempts[step.attempt] ?? 0) + dt;
  }
  const phases = Array.from(totals, ([title, ms]) => ({ title, ms }));
  return { attempts, phases };
}

export function duration(ms: number) {
  return ms >= 1000
    ? (ms / 1000).toFixed(2) + ' 秒'
    : ms > 0 && ms < 1
      ? '不足 1 毫秒'
      : Math.round(ms) + ' 毫秒';
}
