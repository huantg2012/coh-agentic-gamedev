// AUTO-GENERATED from data/preparation-threat-copy.csv — DO NOT EDIT
export const PREPARATION_THREAT_COPY = {
  "low": {
    "name": "低污染",
    "risk": "威胁较低",
    "facts": "区域较小，巡逻稀疏。污染积累较慢。",
    "response": "等守卫走过，再靠近薪柴。",
    "resources": "较少"
  },
  "medium": {
    "name": "中污染",
    "risk": "威胁升高",
    "facts": "区域更广，猎手会包抄。污染积累更快。",
    "response": "借掩体甩开追兵，留意侧后方。",
    "resources": "较多"
  },
  "severe": {
    "name": "重度污染",
    "risk": "高度危险",
    "facts": "区域辽阔，巡逻密集。污染更早加速。|巨兽无法击杀，会反复袭击。",
    "response": "看准地面预兆，及时躲避。",
    "resources": "最多"
  }
} as const;
