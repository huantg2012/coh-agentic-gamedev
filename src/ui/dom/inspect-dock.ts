import { getContaminantQualityName, getContaminantMaxUses, supportsContaminantQuality } from '@/systems/contaminant-quality';
/**
 * Inspect dock content builder — "选中即检视" five-layer text
 * (`docs/design-notes/ux-information-architecture.md` S13, `ui-art-overhaul.md` A5-13).
 *
 * This module only builds the HTML string for the fixed `.inspect-dock` container
 * (styles + container element live in `panel-styles.ts`). Focus tracking (keyboard
 * cursor + mouse hover) is wired per-panel in `defense-panel.ts`.
 *
 * Five layers per item:
 *   L1 身份   — name (CSV-authoritative via contaminant-names.ts) · rarity · stage · category
 *   L2 摘要   — one-line mechanism summary from CSV `summaryDefense` / `summaryTool`
 *               (≤15 字；禁止再截断长描述).
 *   L3 数值   — the CSV numeric fields the IA flagged as "从未上屏": defenseReduction /
 *               toolRangePx / toolDurationMs / toolUses, plus live runtime state
 *               (charge progress / uses remaining).
 *   L4 与我的关系 — cost & fit: side effect (defense) or trigger key + equip eligibility
 *               (tool), always stating what's missing when not equippable (IA §0.3).
 *   L5 转化去向 — the defense↔tool conversion payoff, same-screen on both sides
 *               (IA's "纠结感的结构基础").
 */

import { projectItemForPlayer } from '@/systems/contaminant-catalog';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { getDefenseName, getRarityName, getToolName } from '@/ui/contaminant-names';
import type { Contaminant } from '@/types/game-types';
import { distance, seconds } from '@/systems/arsenal/wording';

/** Shown when no item currently has keyboard/mouse focus (A5-13's default state). */
export const INSPECT_EMPTY_HTML = '<div class="inspect-empty">选择供奉台或库存中的物品，查看效果与使用条件。</div>';

const LINE_CLASSES = ['inspect-l1', 'inspect-l2', 'inspect-l3', 'inspect-l4', 'inspect-l5'];

function wrapInspectLines(lines: string[]): string {
  return lines.map((line, i) => `<div class="${LINE_CLASSES[i]}">${line}</div>`).join('');
}

export interface DefenseInspectContext {
  /** Impact charges needed before this item auto-transforms into its tool form. */
  chargeThreshold: number;
  slotState: 'slotted' | 'unslotted';
  /** Only consulted when `slotState === 'unslotted'`. */
  canEquip: boolean;
  readOnly?: boolean;
}

/** Build the five-layer inspect content for an item read as its **defense** form. */
export function buildDefenseInspectHtml(c: Contaminant, ctx: DefenseInspectContext): string {
  if (c.type === 'catalog') {
    const view = projectItemForPlayer(c);
    const remaining = Math.max(0, view.offeringCharges - view.impactCharges);
    return wrapInspectLines([
      `${view.name} · 未鉴定`, view.offeringSummary,
      `品质 ${getContaminantQualityName(c)} · 供奉进度 ${view.impactCharges}/${view.offeringCharges}`,
      ctx.slotState === 'slotted' ? '归来时先发挥供奉效果，再增加供奉进度' : ctx.readOnly ? '前往供奉台放入物品' : ctx.canEquip ? '可放入空位' : '没有空位，先取下一件',
      `再供奉 ${remaining} 点，就能认出物品并查看用途`,
    ]);
  }
  const def = CONTAMINANT_DATA[c.type];
  const name = getDefenseName(c.type);
  const quality = supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : getRarityName(c.rarity);
  const reductionPct = Math.round(def.defenseReduction * 100);

  const l1 = `${name} ${quality} · 供奉 · ${def.defenseCategory}`;
  const l2 = def.summaryDefense;
  const l3 = ctx.slotState === 'slotted'
    ? `减伤 ${reductionPct}% · 供奉进度 ${c.impactCharges}/${ctx.chargeThreshold}`
    : `减伤 ${reductionPct}%`;
  const l4 = ctx.slotState === 'slotted'
    ? (def.defenseSideEffect && def.defenseSideEffect !== '无' ? `副作用 · ${def.defenseSideEffect}（${def.sideEffectDuration}）` : '归来时先发挥供奉效果，再增加供奉进度')
    : (ctx.readOnly ? '未供奉 · 前往供奉台放入物品' : ctx.canEquip ? '可放入空位' : '没有空位，先取下一件');
  const remaining = Math.max(0, ctx.chargeThreshold - c.impactCharges);
  const l5 = remaining > 0
    ? `还差 ${remaining} 点供奉进度。完成后可用 ${getContaminantMaxUses(c)} 次 · ${def.summaryTool}`
    : `供奉即将完成，可用 ${getContaminantMaxUses(c)} 次 · ${def.summaryTool}`;

  return wrapInspectLines([l1, l2, l3, l4, l5]);
}

export interface ToolInspectContext {
  slotState: 'slotted' | 'unslotted';
  /** Hotkey letter, only meaningful for slotted active tools. */
  hotkeyLabel?: string;
  /** Only consulted when `slotState === 'unslotted'`. */
  canEquip: boolean;
  readOnly?: boolean;
  unavailableReason?: string;
}

/** Build the five-layer inspect content for an item read as its **tool** form. */
export function buildToolInspectHtml(c: Contaminant, ctx: ToolInspectContext): string {
  if (c.type === 'catalog') {
    const view = projectItemForPlayer(c), passive = view.slot === 'passive';
    if (view.identification === 'unidentified') return buildDefenseInspectHtml(c, { chargeThreshold: view.offeringCharges, slotState: 'unslotted', canEquip: false, readOnly: true });
    if (view.inert) return wrapInspectLines([view.name, view.description, '已解锁提灯挂饰', '出发前可选一件挂在提灯上', '丢弃原件后仍可选用']);
    return wrapInspectLines([
      `${view.name} · ${getContaminantQualityName(c)} · ${passive ? '全程生效' : '主动'}`, view.description,
      `剩余 ${view.usesRemaining}/${view.maxUses} ${passive ? '趟' : '次'}`,
      ctx.slotState === 'slotted' ? passive ? '已装备 · 出发时消耗 1 趟' : `已装备 · [${ctx.hotkeyLabel ?? '?'}] 使用`
        : ctx.readOnly ? '前往裂隙入口准备出击' : ctx.canEquip ? '可装备' : ctx.unavailableReason ?? '没有空位',
      passive ? '最后一趟仍会全程生效，结束后物品消失' : '成功使用才消耗次数，最后一次也能完整生效',
    ]);
  }
  const def = CONTAMINANT_DATA[c.type];
  const name = getToolName(c.type);
  const quality = supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : getRarityName(c.rarity);
  const isPassive = def.toolType === 'passive';
  const typeLabel = isPassive ? '被动' : '主动';

  const l1 = `${name} ${quality} · 工具 · ${typeLabel}`;
  const l2 = def.summaryTool;
  const rangeLabel = def.toolRangePx > 0 ? ' · 范围 ' + distance(def.toolRangePx) : '';
  const durationLabel = def.toolDurationMs > 0 ? ' · 持续 ' + seconds(def.toolDurationMs) : '';
  const l3 = (c.usesRemaining > getContaminantMaxUses(c) ? `剩余 ${c.usesRemaining} 次 · 原有 ${getContaminantMaxUses(c)} 次` : `剩余 ${c.usesRemaining}/${getContaminantMaxUses(c)} 次`)
    + (c.type === 'muffle' || c.type === 'scatter' ? ' · 遇敌时自动生效' : rangeLabel + durationLabel);

  let l4: string;
  if (ctx.slotState === 'slotted') {
    l4 = isPassive ? '已装备 · 自动生效' : `已装备 · 按 [${ctx.hotkeyLabel ?? '?'}] 使用`;
  } else if (ctx.readOnly) {
    l4 = '未装备 · 可在裂隙入口整理行装';
  } else if (ctx.canEquip) {
    l4 = isPassive ? '装备后自动生效' : '可放入空位';
  } else {
    l4 = ctx.unavailableReason ?? '没有空位，先取下一件';
  }

  const l5 = `次数用完后物品消失。${def.narrativeOrigin}`;

  return wrapInspectLines([l1, l2, l3, l4, l5]);
}
