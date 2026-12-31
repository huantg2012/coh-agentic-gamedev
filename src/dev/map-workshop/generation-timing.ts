import type { RiftGenerationPhase, RiftGenerationStep } from '@/generation/rift-generation-protocol';

export const phaseName: Record<RiftGenerationPhase, string> = {
  terrain: '地形与视线',
  master: '出口、地面与群落',
  deployment: '物资和巡逻',
  routes: '通路检查',
  surface: '桥屋、地表与整图',
  identity: '地图签名',
};

type Part = { title: string; ms: number };
type Span = Part & { attempt: number };

function sumParts(spans: readonly Span[]) {
  const totals = new Map<string, number>();
  for (const { title, ms } of spans) totals.set(title, (totals.get(title) ?? 0) + ms);
  return Array.from(totals, ([title, ms]) => ({ title, ms }));
}

/** Events and generationMs use the same clock on the worker. The time spent
 * before its first terrain proposal belongs to validation, not to attempt 0. */
export function generationTiming(steps: readonly RiftGenerationStep[], generationMs: number) {
  if (!steps.length || steps[0]?.phase !== 'terrain' || steps[steps.length - 1]?.phase !== 'identity') return;
  const spans: Span[] = [{ title: '配方检查', attempt: -1, ms: steps[0].atMs }];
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
    spans.push({ title, attempt: step.attempt, ms: dt });
    attempts[step.attempt] = (attempts[step.attempt] ?? 0) + dt;
  }
  return { attempts, phases: sumParts(spans), spans };
}

/** Separate changes of terrain from new content on a retained terrain. The
 * first roll can prepare data that later rolls use, even if the roll fails. */
export function generationScopes(
  timing: NonNullable<ReturnType<typeof generationTiming>>,
  history: readonly { reuse: boolean; message: string }[],
) {
  const scopes: { label: string; phases: Part[]; note: string }[] = [
    { label: '全部尝试', phases: timing.phases, note: '' },
  ];
  if (history.length < 2 || history.length !== timing.attempts.length) return scopes;
  const terrain = timing.spans.filter((s) => s.title === phaseName.terrain);
  if (history.some((s, i) => s.reuse === terrain.some((t) => t.attempt === i))) return scopes;
  const finalStart = terrain[terrain.length - 1]!.attempt;
  if (finalStart > 0) {
    scopes.push({
      label: '此前放弃的地形',
      phases: sumParts(timing.spans.filter((s) => s.attempt >= 0 && s.attempt < finalStart)),
      note: '前 ' + (terrain.length - 1) + ' 张地形，含在这些地形上尝试的所有部署。',
    });
  }
  scopes.push({
    label: '最终地形',
    phases: sumParts(timing.spans.filter((s) => s.attempt >= finalStart)),
    note:
      '第 ' +
      (finalStart + 1) +
      ' 次起沿用此地形，含首次构建和 ' +
      (history.length - finalStart - 1) +
      ' 次重排。',
  });
  for (const [i, step] of history.entries()) {
    scopes.push({
      label: '第 ' + (i + 1) + ' 次 · ' + (step.reuse ? '同图重排' : '新地形'),
      phases: sumParts(timing.spans.filter((s) => s.attempt === i)),
      note: step.message + '。' + (history[i + 1]?.reuse ? '下一次重排会复用本次准备的部分数据。' : ''),
    });
  }
  return scopes;
}

export function duration(ms: number) {
  return ms >= 1000
    ? (ms / 1000).toFixed(2) + ' 秒'
    : ms > 0 && ms < 1
      ? '不足 1 毫秒'
      : Math.round(ms) + ' 毫秒';
}
