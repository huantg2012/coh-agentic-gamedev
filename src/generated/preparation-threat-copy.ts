// AUTO-GENERATED from data/preparation-threat-copy.csv — DO NOT EDIT
export const PREPARATION_THREAT_COPY = {
  "low": {
    "name": "低污染",
    "risk": "威胁较低",
    "facts": "入口有落单守卫，沿途有结伴巡逻。污染积累较慢。",
    "response": "首杀会掉防具。也可等他们走远再翻找。",
    "resources": "较少"
  },
  "medium": {
    "name": "中污染",
    "risk": "威胁升高",
    "facts": "猎手会扑击、包抄。久留会加快污染积累。",
    "response": "迎面截住双敌，或绕过掩体甩开追兵。",
    "resources": "较多"
  },
  "severe": {
    "name": "重度污染",
    "risk": "高度危险",
    "facts": "守卫会呼援，污染更早加速。|巨兽无法击杀，会反复袭击。",
    "response": "别在预兆里停步。满污后仍可撤离。",
    "resources": "最多"
  }
} as const;
