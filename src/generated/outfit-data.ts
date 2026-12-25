// Generated from apparel.csv and outfit-loot.csv. Do not edit.
export type ApparelSlot = 'mask' | 'coat' | 'head' | 'wrist' | 'hand' | 'waist' | 'leg' | 'foot';
export interface ApparelDefinition { readonly id: string; readonly name: string; readonly slot: ApparelSlot; readonly rank: number; readonly weight: number; readonly offeringCharges: number; readonly effect: string; readonly detail: string; readonly resistance: number; readonly sight: number; readonly guard: number; readonly capacity: number }
export const APPAREL_DATA: Readonly<Record<string, ApparelDefinition>> = {
  "mask_bilge": {
    "id": "mask_bilge",
    "name": "舱底滤面",
    "slot": "mask",
    "rank": 1,
    "weight": 6,
    "offeringCharges": 3,
    "effect": "salt",
    "detail": "螺纹陶芯截住浮尘，呼气时凝出盐雾。",
    "resistance": 9,
    "sight": 0,
    "guard": 0,
    "capacity": 0
  },
  "mask_watch": {
    "id": "mask_watch",
    "name": "守望镜面",
    "slot": "mask",
    "rank": 2,
    "weight": 8,
    "offeringCharges": 3,
    "effect": "lens",
    "detail": "翻起小镜，青玻璃上的回光滑向远处。",
    "resistance": 3,
    "sight": 14,
    "guard": 0,
    "capacity": 0
  },
  "mask_quay": {
    "id": "mask_quay",
    "name": "封港双罐",
    "slot": "mask",
    "rank": 3,
    "weight": 15,
    "offeringCharges": 3,
    "effect": "twin",
    "detail": "两只绛红滤罐交替排气，在浓雾里压低侵蚀。",
    "resistance": 23,
    "sight": 0,
    "guard": 0,
    "capacity": 0
  },
  "mask_tide": {
    "id": "mask_tide",
    "name": "退潮螺面",
    "slot": "mask",
    "rank": 4,
    "weight": 12,
    "offeringCharges": 3,
    "effect": "shell",
    "detail": "贝脊分流雾气，琥珀色眼缝收住远光。",
    "resistance": 14,
    "sight": 9,
    "guard": 0,
    "capacity": 0
  },
  "coat_sail": {
    "id": "coat_sail",
    "name": "绗帆防护服",
    "slot": "coat",
    "rank": 1,
    "weight": 15,
    "offeringCharges": 3,
    "effect": "quilt",
    "detail": "叠起厚帆缝进肩背，受击时扬起碎纤维。",
    "resistance": 0,
    "sight": 0,
    "guard": 12,
    "capacity": 0
  },
  "coat_pilot": {
    "id": "coat_pilot",
    "name": "领航防护服",
    "slot": "coat",
    "rank": 2,
    "weight": 19,
    "offeringCharges": 3,
    "effect": "cargo",
    "detail": "斜挎带的四只皮匣能多装几件寻回物。",
    "resistance": 0,
    "sight": 0,
    "guard": 5,
    "capacity": 50
  },
  "coat_diver": {
    "id": "coat_diver",
    "name": "沉钟防护服",
    "slot": "coat",
    "rank": 3,
    "weight": 35,
    "offeringCharges": 3,
    "effect": "plate",
    "detail": "冲击沿三层铜肩甲卸开，迸出细短火星。",
    "resistance": 0,
    "sight": 0,
    "guard": 30,
    "capacity": 0
  },
  "coat_pearl": {
    "id": "coat_pearl",
    "name": "珠母防护服",
    "slot": "coat",
    "rank": 4,
    "weight": 26,
    "offeringCharges": 3,
    "effect": "nacre",
    "detail": "护肩的贝鳞层层咬合，承力时泛起潮光。",
    "resistance": 10,
    "sight": 0,
    "guard": 17,
    "capacity": 0
  }
};
export const OUTFIT_LOOT = {
  "safe": {
    "search": 13,
    "kill": 33,
    "kinds": [
      26,
      26,
      16,
      32
    ],
    "ranks": [
      66,
      26,
      8,
      0
    ]
  },
  "contested": {
    "search": 19,
    "kill": 48,
    "kinds": [
      23,
      23,
      20,
      34
    ],
    "ranks": [
      27,
      46,
      23,
      4
    ]
  },
  "deep": {
    "search": 25,
    "kill": 65,
    "kinds": [
      21,
      21,
      22,
      36
    ],
    "ranks": [
      9,
      31,
      43,
      17
    ]
  }
} as const;
