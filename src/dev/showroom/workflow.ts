// Stage IDs belong to the archive format. Only their position and labels vary by subject.
const characterStages = [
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

const levelStages = [
  ['concept', '整关概念图', '从抵达视角确认暗日、断拱、泵机和炉边的主次关系。', '整关原画与构图推演'],
  ['layout', '空间与分区', '沿泵井检修盖检查分路、楼层、装置朝向和海岸边界。', '标高与分区平面图'],
  ['blockout', '可行走灰模', '在灰模中试走，核对人物尺度、通道宽度和远景视线。', '体量模型或灰模实拍'],
  ['routes', '动线与碰撞', '核对上下层连接、裂口避让、装置前沿与返回路线。', '真实行走轨迹或碰撞图'],
  [
    'architecture',
    '建筑与结构',
    '检视断拱、闸墩、起重架和工坊屋面的承重关系。',
    '建筑剖视、骨架模型或结构图',
  ],
  ['districts', '装置与陈设', '从走道辨认各个操作位置，检查器具、灯火和人物的尺度。', '功能分区与近景'],
  ['exterior', '海域与远景', '绕场查看暗日、桥群、海面和废城的远近层次。', '环景或远景分层图'],
  ['surface', '材质与光照', '对照潮湿石板、铜锈、玻璃和织物，查看逆光与室内亮度。', '光照与材质对照'],
  ['animation', '机关与环境动态', '观察活塞、闸口泄水、倒悬桥下的逆流和风中的吊钩。', '运转过程或分时刻实拍'],
  ['review', '整关验收', '以守灯人实机镜头走完一圈，检查遮挡、行走、交互和回程。', '实机画面与操作记录'],
] as const;
const groveStages = [
  ['concept', '整关概念图', '从持灯者视点检查弓形晶肋、天光和断纤晶结的主次。', '失声潮林原画与设计推演'],
  ['layout', '空间与分区', '查看本次出发的林缘、空洞、藏物与撤离地点。', '实机生成平面图'],
  ['blockout', '可行走灰模', '以守灯人的视点试走，检查岩体、树冠和断纤晶结的尺度。', '步行与鸟瞰灰模'],
  ['routes', '动线与碰撞', '沿实际通行面绕开空洞，核对通往撤离信标的路径。', '可行走区与碰撞轨迹'],
  ['architecture', '树冠与地貌', '检查晶肋根脚、鳍枝、垂须和被侵蚀的层岩。', '结构分解及轮廓'],
  ['districts', '残渣与生物', '观察断纤晶结、信标、地面群落与游荡生物各自的辨识距离。', '局部结构与生物谱系'],
  ['exterior', '云隙与林缘', '从林间查看天光的缺口、悬枝、断渠和泵塔。', '天幕和林缘实景'],
  ['surface', '材质与光照', '比较深绿斜断晶、蜜色断层、湿岩与蚀铜。', '材质近景与灯光'],
  ['animation', '空洞与潮流', '检查空洞翻涌时的固定边界、枝梢风向和群落动作。', '分时实拍与变形对照'],
  ['review', '整关验收', '在正式游戏检查踏入、搜寻、遭遇和撤离。', '实机交互记录与成片'],
] as const;
export const stages = [
  ...characterStages,
  ...levelStages.filter(([key]) => !characterStages.some(([id]) => id === key)),
];

type StageId = (typeof stages)[number][0];
type Stage = readonly [StageId, string, string, string];
type Subject = { id: string; group: string; animated: boolean };
type Profile = { name: string; omit?: StageId[]; labels?: Partial<Record<StageId, Stage>> };

function profile(subject: Subject): Profile {
  if (/^outfit\/(coat|mask)_/.test(subject.id)) return {
    name: '穿戴装备',
    omit: ['clothes', 'gear', 'binding'],
    labels: {
      concept: ['concept', '装备原画', '对照守灯人的油布大衣、呼吸器和提灯，检查材质、磨损与部位识别。', '面罩或外套设计'],
      views: ['views', '三视图', '对照正侧背结构，检查镜片、衣领、固定带和背罐的相对位置。', '正侧背结构图'],
      body: ['body', '穿戴素模', '检查轮廓、分层和厚度，确认廓形能包住里层衣物。', '无材质的装备模型'],
      review: ['review', '整体验收', '在行装界面与游戏镜头中比较轮廓、活动间隙和材质辨识度。', '成品模型、转面和物品图'],
      rig: ['rig', '穿戴绑定', '核对原角色骨骼、面部与衣摆的贴合程度。', '带权重的穿戴件'],
      animation: ['animation', '穿戴动作', '切换慢走、跑步、转身和举灯，检查轮廓与关节。', '动作片段和穿戴对照'],
    },
  };
  if (subject.group === '角色' && subject.id.startsWith('hands/'))
    return {
      name: '双臂动作',
      omit: ['clothes', 'gear', 'binding'],
      labels: {
        concept: ['concept', '双臂设计', '核对掌形、手套与袖口的连接。', '动作设计或共用设定'],
        views: ['views', '姿态三视图', '比较双手在相同动作时刻的位置。', '姿态正、侧、背面图'],
        body: ['body', '双臂素模', '观察油布袖、手套口和指节随动作变化的体积。', '双臂素模与第一人称视角'],
        rig: ['rig', '指节与握姿', '检查指节屈伸、腕部朝向和袖筒连接。', '关节与动作对照'],
        animation: ['animation', '动作分解', '检查手指、肘部和提灯的配合。', '动作关键帧或实机画面'],
      },
    };
  if (subject.id === 'hands')
    return {
      name: '第一人称',
      labels: {
        concept: ['concept', '双臂设计', '核对油布、皮革包边、握持方式和灯具比例。', '近景造型与装备设计'],
        views: [
          'views',
          '三视图',
          '对照手背、虎口和掌面，再检查持握时的手臂轮廓。',
          '手部三视原画和模型转面',
        ],
        body: ['body', '双臂素模', '检查前臂比例、手指弧度和镜头内的遮挡范围。', '双臂素模与掌侧细节'],
        rig: [
          'rig',
          '手臂与指骨',
          '查看每只手的十五节指骨。检查拇指向掌内收拢和腕部屈伸时的皮面。',
          '连续手部蒙皮与屈伸测试',
        ],
        clothes: [
          'clothes',
          '服装建模',
          '沿手背三道省缝检查皮面张力，观察皮革袖口与油布褶皱的连接。',
          '手套与油布袖试穿模型',
        ],
        gear: ['gear', '装备建模', '检查提灯吊环的握段、摆轴和灯罩，再对照右手握点。', '提灯和持物模型'],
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
  if (/^(?:Bearer|Choir|fauna\/(?:Bearer|Choir)\/(?:low|severe))$/.test(subject.id))
    return {
      name: '人形污染体',
      labels: {
        concept: [
          'concept',
          '角色原画',
          '先读清负重的方向、面具和长指，再看背后的嵌晶。',
          '造型设计与晶化部位',
        ],
        views: ['views', '三视图', '对照肩胛、面骨、背具和手腕的位置。', '正侧背结构对照'],
        body: ['body', '人体素模', '去掉外衣和背具，检查连续人体、长指和前倾重心。', '无衣装素模与比例图'],
        rig: ['rig', '骨骼绑定', '沿脊柱检查头颈、锁骨、长指与足底的动作。', '关节与蒙皮测试'],
        clothes: [
          'clothes',
          '服装建模',
          '观察残片和湿布如何贴住身体，检查下摆与足底的位置。',
          '分层衣装模型',
        ],
        gear: ['gear', '装备建模', '检查面具、悬挂件和背具的固定位置。', '背负结构与悬挂件'],
        binding: [
          'binding',
          '装备与晶体绑定',
          '检查晶体在关节弯曲后是否仍嵌在承托面上，注意肩胛与腕部。',
          '动作中的晶根与穿戴关系',
        ],
        animation: [
          'animation',
          '动作制作',
          '拖动时间轴，查看足底支撑、蓄势、出手和收势。',
          '五段动作和预览',
        ],
      },
    };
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
  const flow = [
    'forest/absence',
    'forest/sky',
    'forest/grass',
    'forest/bed',
    'ford/fern',
    'canopy/hook',
    'canopy/fork',
    'canopy/lean',
    'forest/cords',
    'forest/silk',
    'fracture',
  ].includes(subject.id);
  const moving =
    flow ||
    (subject.group === '装置' && !subject.id.startsWith('landmark/')) ||
    subject.animated ||
    subject.id.startsWith('hands/');
  return {
    name: moving ? '可动模型' : '静态模型',
    omit: moving ? ['clothes', 'gear', 'binding'] : ['rig', 'clothes', 'gear', 'binding', 'animation'],
    labels: {
      concept: ['concept', '造型原画', '确认用途、尺度、轮廓与材质分区。', '设计方案或场景参考'],
      views: ['views', '三视图', '核对正、侧、背面的尺寸与部件关系。', '结构视图或尺寸图'],
      body: shape,
      rig: flow
        ? ['rig', '变形约束', '检查根部、固定轮廓、风向与形变范围。', '几何结构与运动约束']
        : ['rig', '关节与约束', '检查活动部件的转轴、行程、连接点和活动范围。', '部件层级和运动范围测试'],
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
  if (subject.id === 'grove') return { name: '整关建模', sequence: [...groveStages] as Stage[] };
  if (subject.id === 'station') {
    const sequence: Stage[] = [...levelStages];
    for (const stage of characterStages)
      if (
        !sequence.some(([id]) => stage[0] === id) &&
        records.some((r) => r.model === 'station' && r.stage === stage[0])
      )
        sequence.push(stage);
    return { name: '整关建模', sequence };
  }
  const { name, omit, labels } = profile(subject);
  // Keep old links and archived stages accessible even after reclassifying a model.
  const archived = new Set(records.filter((r) => r.model === subject.id && !r.legacy).map((r) => r.stage));
  const sequence = characterStages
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
  /** Other grades may share a construction stage. Reviews stay with its owner. */
  alsoFor?: string[];
  id: string;
  model: string;
  stage: string;
  title: string;
  date: string;
  note: string;
  files: { file: string; name: string }[];
  reviews: Review[];
}
