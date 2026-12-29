import { mechanics, type Gate } from '@/systems/arsenal/catalog';
import { meets, type GearTotal } from '@/systems/arsenal/projection';

export interface GearWord {
  label: string;
  text: string;
  mechanism?: string;
  condition?: Gate;
  disabled?: boolean;
}

/** Name a missing prerequisite only when it is known from the outfit.
 * Effects requiring a future target, hit or payment retain their rule text. */
export function wordLabel(word: GearWord, total: Pick<GearTotal, 'condition' | 'exchange'>) {
  if (word.disabled) return word.label;
  if (word.condition) return word.label + (meets(word.condition, total.condition) ? '' : ' · 未触发');
  const fx = word.mechanism && mechanics[word.mechanism];
  if (!fx) return word.label;
  const c = total.condition;
  if (fx.group === 'trade' && total.exchange?.name === fx.name)
    return fx.name + (total.exchange.paid ? ' · 已生效' : ' · 条件不足');
  if ((fx.fact === 'high' || fx.fact === 'full') && !meets(fx.fact, c)) return fx.name + ' · 未触发';
  if (fx.group === 'sink' && c.fire < fx.a) return fx.name + ' · 余火不足';
  if (fx.fact === 'bank' && meets('light', c)) return fx.name + ' · 未触发';
  return fx.name;
}
