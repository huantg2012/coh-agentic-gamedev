import type { SiteTool } from './design';

/** Parts are named by function at the showroom. At cutaway only roof
 * disappears. The playable floor, occluders and on-site cues must stay. */
export const members = ['shell', 'heart', 'fittings', 'bed', 'roof'] as const;
export type Member = (typeof members)[number];
export type HabitatTools = Record<Member, SiteTool>;
export type HabitatDrawing = (tools: HabitatTools) => void;
export const memberLabels = {
  grove: {
    shell: '护岸与渠壁',
    heart: '分水墩和晶簇',
    fittings: '测潮尺与铜管',
    bed: '分洪渠底',
    roof: '鲸肋根拱',
  },
  ridge: {
    shell: '窑裙与装料券',
    heart: '封闭火膛',
    fittings: '绞轮与炉箅',
    bed: '运炭轨与环廊',
    roof: '叠涩窑肩与烟颈',
  },
  inlet: {
    shell: '船壳与破舷',
    heart: '水密隔板与断桅',
    fittings: '索具和盐壳',
    bed: '残存舱底',
    roof: '兜水筋膜',
  },
} satisfies Record<string, Record<Member, string>>;
