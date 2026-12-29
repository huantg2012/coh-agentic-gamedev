import { bases, catalog, category, isWeapon, type Base, type WeaponBase } from '@/systems/arsenal/catalog';
import { gradedModelId, outfitIcon, outfitModels } from '@/systems/outfit/catalog';
import { qualities } from '@/generated/arsenal-data';
import type { GearRank } from '@/types/inventory-types';
import { describe, trial } from '@/systems/arsenal/describe';
import { baseWear, type Showcase } from './presentation';
import { mark } from './ornament';
import { hasMotionStudy } from './motion-workshop';

// Rest-pose close-ups are expressed in the centred, unit-height space of
// rigidCopy. They only position the inspection camera. In particular the
// flexible weapons' heads hang below the tops of their chains.
type CloseUp = [caption: string, x: number, y: number, zoom: number, yaw: number];
export const studies: Record<WeaponBase['id'], CloseUp> = {
  crowbar: ['弯钩', -0.017, 0.344, 3.05, 0.22],
  baton: ['侧柄', -0.033, 0.146, 1.82, 0.38],
  baseball_bat: ['棒头', 0, 0.299, 2.24, -0.31],
  cane: ['弯柄', 0, 0.394, 3.21, 0.24],
  telescopic_baton: ['套筒', 0, 0.163, 2.26, -0.37],
  short_spear: ['矛头', 0, 0.323, 2.13, -0.18],
  long_spear: ['矛尖与旗', 0.012, 0.343, 2.27, -0.34],
  trident: ['戟头', 0, 0.253, 1.966, -0.24],
  boar_spear: ['横挡', 0, 0.268, 1.86, -0.25],
  hook_spear: ['钩刃', -0.012, 0.312, 2.32, -0.21],
  iron_hammer: ['锤头', 0, 0.33, 1.714, -0.33],
  claw_hammer: ['锤爪', -0.012, 0.297, 1.53, -0.256],
  mallet: ['木槌', 0, 0.32, 1.68, 0.43],
  pick_hammer: ['锤尖', -0.067, 0.33, 1.55, -0.137],
  flail: ['链球', -0.171, -0.218, 1.662, 0.19],
  short_knife: ['刀刃', 0, 0.234, 2.13, -0.31],
  dagger: ['护手', 0, -0.054, 2.7, -0.2],
  machete: ['刀身', -0.008, 0.196, 1.88, -0.24],
  sabre: ['护手', -0.032, -0.155, 2.86, -0.24],
  boning_knife: ['刀尖', 0.034, 0.228, 2.13, -0.26],
  sickle: ['镰刃', 0, 0.289, 1.946, -0.29],
  serrated_sickle: ['锯齿', 0, 0.22, 1.509, -0.27],
  long_sickle: ['长刃', 0, 0.283, 1.58, -0.269],
  double_sickle: ['双刃', 0, 0.211, 1.546, -0.25],
  chain_sickle: ['链刃', -0.187, -0.045, 1.54, 0.195],
  harpoon: ['倒钩', 0, 0.286, 2.32, -0.3],
  gig: ['叉齿', 0, 0.307, 1.684, -0.251],
  barbed_harpoon: ['倒钩', 0, 0.305, 1.827, -0.225],
  whaling_harpoon: ['叉头', 0, 0.228, 1.654, 0.41],
  speargun: ['发射器', 0, 0.065, 1.69, -0.33],
};
export type Framing = 'whole' | 'head' | 'grip';
export const isArm = (s: Showcase) => !!catalog[s.id] && isWeapon(catalog[s.id]!);

export function neighbours(spec: Showcase) {
  const { id } = spec;
  // Browsing compares the same degree of change. Affixes belong only to
  // the original trial, and are restored when the player returns to it.
  const rank = outfitModels.get(spec.modelId ?? id)?.qualityRank ?? 1;
  const b = catalog[id];
  if (!b || (isWeapon(b) && !hasMotionStudy(b.id))) return;
  const weapons = isWeapon(b),
    pool = bases.filter((o) => isWeapon(o) === weapons && (!weapons || hasMotionStudy(o.id)));
  const n = pool.indexOf(b);
  const family = pool.filter((o) => category(o) === category(b));
  const previous = pool[(n + pool.length - 1) % pool.length]!,
    next = pool[(n + 1) % pool.length]!;
  const side = (prev: boolean, dest: Base) =>
    `<button data-jump="${dest.id}" title="${prev ? '上一件 [' : '下一件 ]'}　${dest.name}" aria-label="${prev ? '上一件' : '下一件'}">${mark(prev ? 'left' : 'right')}</button>`;
  const stepper = `<span class="stepper">${side(true, previous)}<em>${n + 1} / ${pool.length}</em>${side(false, next)}</span>`;
  const strip = `<nav aria-label="同类实物" class="sample-set"><b>${category(b)}</b>${family.map((o) => `<button data-jump="${o.id}" title="${o.name}" aria-label="查看${o.name}" aria-pressed="${o === b}"><img src="${import.meta.env.BASE_URL}${outfitIcon(gradedModelId(o.id, rank)).slice(1)}" alt=""></button>`).join('')}</nav>`;
  return { previous, next, strip, stepper, rank };
}
export function basicSpec(b: Base, rank = 1): Showcase {
  const wear = baseWear(b, rank);
  const plan = describe(trial(b, (rank - 1) as GearRank)).a;
  const name = wear.modelId === b.id ? b.name : qualities[rank - 1]!.display_name + ' · ' + b.name;
  return { id: b.id, name, plan: plan ?? undefined, ...wear };
}
