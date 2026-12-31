import type { Field } from './model';

const stages = { extraction: '出口选择', master: '地形与群落', deployment: '对象与巡逻', routes: '路线检查' };

function explain(reason: string, stage: string) {
  if (reason.includes('Automatic joint assignment rejected')) return '孔洞与岩体未找到可用组合';
  if (reason.includes('body-route-to-cover-exceeds-limit')) return '通往掩体的可行走路线过长';
  if (reason.includes('walk-area-outside-intent')) return '通行面积超出范围';
  if (reason.includes('No full-body patrol crossing')) return '巡逻线路无法容纳完整身体';
  if (reason.includes('No complete search window')) return '可安全翻找的连续时间不足';
  if (reason.includes('No supported patrol')) return '缺少可站稳的巡逻路线';
  return stage + '未通过';
}

/** Rejected seeds have two meanings. Before deployment they identify
 * the land. In the full-candidate loop they identify the content roll. */
export function generationReport({ meta, spatial }: Field['record']) {
  const attempts = spatial.attempts;
  if (!attempts || attempts.length !== meta.attempt + 1 || meta.rejected.length !== meta.attempt) return;
  const steps = attempts.map((trace, index) => {
    const rejected = meta.rejected[index];
    const failure = trace.deploymentRejections[0];
    const stage = failure ? stages[failure.stage] : '地形';
    return {
      geometry: trace.geometrySeed,
      content: !rejected ? spatial.automaticConstruction.contentSeed : failure ? rejected.seed : undefined,
      reuse:
        index > 0 && trace.layoutProposals === 0 && attempts[index - 1]!.geometrySeed === trace.geometrySeed,
      reason: rejected?.reason,
      message: rejected ? explain(rejected.reason, stage) : '采用本方案',
    };
  });
  const rerolls = steps.filter((s) => s.reuse).length;
  return { steps, rerolls, proposals: steps.length - rerolls };
}
