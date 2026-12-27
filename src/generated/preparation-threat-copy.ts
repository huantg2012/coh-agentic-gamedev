// AUTO-GENERATED from data/preparation-threat-copy.csv — DO NOT EDIT
export const PREPARATION_THREAT_COPY = {
  "low": {
    "name": "低污染",
    "risk": "视野开阔",
    "facts": "异常稀少，污染累积较慢。|留意路上的巡逻队。",
    "response": "等守卫走远再翻找。首次击败守卫能拿到防具。",
    "resources": "较少"
  },
  "medium": {
    "name": "中污染",
    "risk": "雾气渐浓",
    "facts": "异常散布在路旁。猎手会扑击，也会从侧面包抄。",
    "response": "绕过地上的污迹，借掩体甩开追兵。",
    "resources": "较多"
  },
  "severe": {
    "name": "重度污染",
    "risk": "浓雾遮路",
    "facts": "异常密集，守卫会呼援。|巨兽无法击杀，会反复袭击。",
    "response": "看到袭击预兆就离开险区。污染满后仍能撤离。",
    "resources": "最多"
  }
} as const;
