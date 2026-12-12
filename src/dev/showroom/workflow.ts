// Stage IDs belong to the archive format. Only their position and labels vary by subject.
export const stages = [
  ['concept', '角色原画', '确定角色的身份、轮廓、服装和配色。', 'A 姿势角色原画或设计方案'],
  ['views', '三视图', '对齐正面、侧面和背面的身高、关节与装备位置。', '三视图整稿或分开的正、侧、背面图'],
  ['body', '人体素模', '先看身体比例、骨骼位置和站姿重心，暂时去掉服装和装备。', '人体素模或多角度截图'],
  [
    'rig',
    '骨骼绑定',
    '透视骨架，检查旋转中心。抬臂、屈膝和转腰时，观察关节周围的网格是否塌陷或扭曲。',
    '带骨架和蒙皮的 GLB、关节变形测试或复位对照',
  ],
  ['clothes', '服装建模', '检查衣物如何搭在肩腰上，观察布料厚度、拉伸和堆褶。', '服装模型或白模细节图'],
  ['gear', '装备建模', '核对固定方式、握持位置与负重，检查装备和身体的接触。', '装备模型、拆件图或穿戴细节'],
  [
    'binding',
    '服装与装备绑定',
    '检查抬臂、迈步和坐下时的衣物穿插。确认握点稳定、背具贴合，软管和悬挂物能自然跟随。',
    '穿戴绑定后的 GLB、跟随与穿模测试',
  ],
  [
    'animation',
    '动作制作',
    '检查待机、行走、转身与交互时的重心和脚底接触。慢放查看动作衔接及循环接缝。',
    '包含动作片段的 GLB 或关键帧对照图',
  ],
  ['surface', '材质与纹理', '对比布料、皮革、金属与玻璃，检查粗糙度和磨损位置。', '材质球、纹理图或材质模型'],
  [
    'review',
    '整体验收',
    '以实机镜头检查静态轮廓、动作、光照和像素表现，核对与场景的接触。',
    '最终模型、实机画面或验收截图',
  ],
] as const;

type StageId = (typeof stages)[number][0];
type Stage = readonly [StageId, string, string, string];
type Subject = { id: string; group: string; animated: boolean };
type Profile = { name: string; omit?: StageId[]; labels?: Partial<Record<StageId, Stage>> };

function profile(subject: Subject): Profile {
  if (subject.id === 'hands')
    return {
      name: '第一人称',
      labels: {
        body: ['body', '双臂素模', '检查前臂比例、手指弧度和镜头内的遮挡范围。', '双臂素模与第一人称对照'],
        rig: ['rig', '骨骼绑定', '检查腕部旋转、手指屈伸和虎口变形。', '带骨架和蒙皮的双手 GLB 或握持测试'],
        binding: [
          'binding',
          '服装与装备绑定',
          '核对手套、袖口和握点，观察提灯跟随与镜头遮挡。',
          '握持和跟随测试',
        ],
        animation: [
          'animation',
          '动作制作',
          '以第一人称检查待机、移动、提灯和交互动作的衔接。',
          '第一人称动作 GLB 或实机对照',
        ],
      },
    };
  if (subject.group === '角色') return { name: '角色' };
  const shape: Stage = ['body', '形体素模', '核对比例、轮廓、支撑点和结构层次。', '独立素模或多角度截图'];
  if (subject.group === '怪物')
    return {
      name: '怪物',
      omit: ['clothes', 'gear', 'binding'],
      labels: {
        concept: ['concept', '怪物原画', '确认轮廓、身体结构、材质和运动方式。', '造型与运动设计'],
        body: shape,
        rig: ['rig', '骨骼与变形', '按身体结构检查关节、附肢、软组织或程序变形。', '骨架或变形测试'],
        animation: ['animation', '动作制作', '核对移动节奏、受力、预兆和动作衔接。', '动作 GLB 或实机对照'],
      },
    };
  const moving = subject.group === '装置' || subject.animated;
  return {
    name: moving ? '可动模型' : '静态模型',
    omit: moving ? ['clothes', 'gear', 'binding'] : ['rig', 'clothes', 'gear', 'binding', 'animation'],
    labels: {
      concept: ['concept', '造型原画', '确认用途、尺度、轮廓与材质分区。', '设计方案或场景参考'],
      views: ['views', '三视图', '核对正、侧、背面的尺寸与部件关系。', '结构视图或尺寸图'],
      body: shape,
      rig: ['rig', '关节与约束', '检查活动部件的转轴、行程、连接点和活动范围。', '部件层级和运动范围测试'],
      animation: [
        'animation',
        '运转动画',
        '慢放检查启动、运转与停止过程中的干涉和循环。',
        '运转 GLB 或实机对照',
      ],
    },
  };
}

export function workflow(subject: Subject, records: Revision[], requested?: string | null) {
  const { name, omit, labels } = profile(subject);
  // Keep old links and archived stages accessible even after reclassifying a model.
  const archived = new Set(records.filter((r) => r.model === subject.id).map((r) => r.stage));
  const sequence = stages
    .filter(([id]) => !omit?.includes(id) || archived.has(id) || requested === id)
    .map<Stage>((s) => labels?.[s[0]] ?? s);
  return { name, sequence };
}
export const verdicts = ['待评审', '需修改', '已通过'] as const;
export const maxBytes = 64 * 1024 * 1024;
export interface Review {
  date: string;
  status: (typeof verdicts)[number];
  note: string;
}
export interface Revision {
  legacy?: boolean;
  id: string;
  model: string;
  stage: string;
  title: string;
  date: string;
  note: string;
  files: { file: string; name: string }[];
  reviews: Review[];
}
