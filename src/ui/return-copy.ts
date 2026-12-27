import { gameState } from '@/managers/game-state';
import { growthSystem } from '@/systems/growth-system';
import { impactSystem, isImpactExempt } from '@/systems/impact-system';

export const FIRST_RETURN_NOTICE = '首次归来免受冲击';

/** Keep the frozen forecast for settlement and healing. The hub only tells the
 * player about damage the next ordinary outing can actually cause. */
export function nextReturnPreview() {
  const exempt = isImpactExempt(gameState.getCycle(), 'before-departure');
  return {
    exempt,
    forecast: exempt ? null : impactSystem.getForecastReading(growthSystem.getLevel('growth_forecast_clarity')),
  };
}

export function fieldLossNotice(phase: 'warning' | 'result') {
  const loss = phase === 'warning' ? '都会遗失' : '都已遗失';
  return `随身的武器、防具、污染物和本趟收获${loss}。初始衣物、提灯、已解锁的挂饰、库存和改造都保留。`;
}

export function abandonWarning(cycle: number | null) {
  const impact = cycle === null
    ? '首次归来免受冲击，此后每次归来都要承受一次冲击。'
    : isImpactExempt(cycle, 'return')
      ? FIRST_RETURN_NOTICE + '，供奉进度不变。'
      : '归来时，净化点将承受一次冲击。';
  return fieldLossNotice('warning') + impact;
}
