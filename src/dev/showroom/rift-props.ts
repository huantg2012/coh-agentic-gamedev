// Shared by the map inspector and the showroom. Keys follow the playable
// district archetypes. The workshop keeps the same prop IDs across revisions.
export const propNames = {
  grove: { looseCover: '夹根闸箱', outcrop: '攀晶断层', cradle: '截流筛床', apron: '双弧水尺' },
  ridge: { looseCover: '封火风阀', outcrop: '倒卷灰页', cradle: '三耳支烧托', apron: '回火地风口' },
  inlet: { looseCover: '止锚绞盘', outcrop: '退潮壳浪', cradle: '破网抄斗', apron: '导缆滑靴' },
} as const;

export type PropKey = keyof (typeof propNames)['grove'];
