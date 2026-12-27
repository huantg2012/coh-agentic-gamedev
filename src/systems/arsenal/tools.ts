import { breach, uses } from '@/generated/arsenal-data';
import type { Contaminant } from '@/types/game-types';
import type { BreachKind } from '@/types/inventory-types';
import { getCatalogDefinition, getContaminantSlot } from '../contaminant-catalog';
import { getContaminantMaxUses } from '../contaminant-quality';
import { debts, type Cost } from './catalog';
import { breachEffect } from './wording';

const legacy: Record<string, BreachKind> = {
  solidify: 'heal',
  stitch: 'heal',
  combust: 'purge',
  delay: 'purge',
  compress: 'shield',
  mirror: 'shield',
  siphon: 'shield',
  muffle: 'free',
  expand: 'free',
  abyss: 'trace',
  retrograde: 'trace',
  kindle: 'rush',
  scatter: 'rush',
};
export const useOf = (family: string) => uses.find((x) => x.family === family);
export const breachOf = (kind: BreachKind) => breach.find((b) => b.kind === kind)!;
export function toolDebt(c: Contaminant): Cost | undefined {
  const slot = getContaminantSlot(c);
  if (!slot || c.stage !== 'tool') return;
  const family = getCatalogDefinition(c)?.familyId;
  return (family && useOf(family)?.debt) || (slot === 'passive' ? 'stiff' : 'sting');
}
export function specialty(c: Contaminant): BreachKind | undefined {
  if (c.stage !== 'tool' || !getContaminantSlot(c)) return;
  if (c.type !== 'catalog') return legacy[c.type];
  const family = getCatalogDefinition(c)?.familyId;
  return family ? breach.find((b) => b.name === useOf(family)?.open)?.kind : undefined;
}
export function doseFor(kind: BreachKind, special: BreachKind, grade: number, left: number, max: number) {
  const entry = breachOf(kind);
  if (
    !entry ||
    ![0, 1, 2, 3].includes(grade) ||
    !Number.isInteger(left) ||
    left < 1 ||
    !Number.isInteger(max) ||
    max < 1 ||
    left > max
  )
    return 0;
  const full =
    special === kind
      ? [entry.weak, entry.g1, entry.g2, entry.g3][grade]!
      : kind === 'heal'
        ? 10
        : kind === 'purge'
          ? 8
          : 0;
  const scale = kind === 'rush' ? 1 / 50 : kind === 'free' || kind === 'trace' ? 20 : 1;
  return Math.floor((full * scale * (max + left)) / (2 * max) + 1e-9) / scale;
}
export function breachPlan(c: Contaminant, kind: BreachKind) {
  const special = specialty(c);
  if (!special || !c.usesRemaining || c.catalog?.runBinding) return;
  const grade = getCatalogDefinition(c)?.grade ?? 1;
  const amount = doseFor(kind, special, grade, c.usesRemaining, getContaminantMaxUses(c));
  if (!amount) return;
  const entry = breachOf(kind);
  const charges: Cost[] = [entry.debt];
  if (entry.extra !== '-') charges.push(entry.extra);
  return {
    kind,
    amount,
    charges,
    entry,
    short: (kind === special ? '' : '简易') + entry.name,
    label: (kind === special ? '' : '简易') + entry.name + ' · ' + breachEffect(kind, amount),
    time: kind === 'rush' ? 1200 - amount : entry.time,
    sound: Math.max(...charges.map((k) => (k === 'pulse' || k === 'burst' ? debts[k]!.value : 0))),
    pollution: charges.reduce((n, k) => n + (k === 'blood' || k === 'sting' ? debts[k]!.value : 0), 0),
  };
}
export function breachOptions(c: Contaminant) {
  return breach.flatMap((v) => {
    const plan = breachPlan(c, v.kind);
    return plan ? [plan] : [];
  });
}
