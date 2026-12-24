import { MathUtils } from 'three';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { titanFile } from '@/systems/crystal/models';
import { titanActor } from '@/systems/rift-sky/titan-view';
import type { Registry } from './catalog';

const sites = {
  stag: ['晶化林床 · 失声潮林', 0.56, '低头聚晶'],
  kiln: ['余烬脊 · 倒灰窑场', 0.43, '开炉三击'],
  whale: ['破膜盆地 · 悬潮船墓', 1.12, '扬尾起潮'],
} as const;

export default function titans({ add, assets }: Registry) {
  for (const r of RIFT_TITANS) {
    const { group, perform } = titanActor(r, assets);
    const [level, yaw, action] = sites[r.kind];
    const wind = r.windupMs / 1000;
    const spacing = r.spacingMs / 1000;
    const last = wind + 2 * spacing;
    const attack = (t: number) => {
      const u = t - 0.6;
      const power = MathUtils.smoothstep(u, 0, wind) * (1 - MathUtils.smoothstep(u, last, last + 0.72));
      const strike = spacing
        ? wind + Math.min(2, Math.max(0, Math.floor((u - wind) / spacing))) * spacing
        : wind;
      perform(t, power, u < strike ? 0 : Math.exp((strike - u) * 3.7), u);
    };
    const seconds = last + 2;
    add({
      id: 'titan/' + r.kind,
      name: r.name,
      context: level + ' · 重污染巨兽',
      group: '怪物',
      roots: [group],
      lod: { kind: 'titan', key: 'titan/' + r.kind },
      source: 'public/' + titanFile(r.kind),
      pitch: 0.075,
      yaw,
      previewSeconds: seconds,
      tick: (t) => attack(t % seconds),
      takes: [
        { name: action, seconds, sample: attack },
        { name: '巡游', seconds: 8, sample: (t) => perform(t, 0, 0) },
      ],
    });
  }
}
