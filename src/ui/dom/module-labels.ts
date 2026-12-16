import type { ModuleType } from '@/managers/game-state';

export const MODULE_ORDER: readonly ModuleType[] = ['CORE', 'STORAGE', 'PURIFIER'];

export const MODULE_LABEL: Record<ModuleType, string> = {
  CORE: '核心',
  STORAGE: '储藏',
  PURIFIER: '净化器',
};
