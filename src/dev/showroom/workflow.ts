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
const kilnStages = [
  ['concept', '整关概念图', '从提灯视角确认红砂、悬窑和冷釉的明暗节奏。', '倒灰窑场原画与设计图'],
  ['layout', '空间与分区', '对照三档污染的实际落点、岩脊、空洞与窑场边缘。', '实机生成地形'],
  ['blockout', '可行走灰模', '切到第一人称，查看缺失地面和阻挡物的轮廓。', '三档灰模与视角对照'],
  ['routes', '动线与碰撞', '核对守灯人从落点绕开空洞、翻找和抵达回风钟的路线。', '真实通行轨迹'],
  ['architecture', '瓶窑与索道', '检查窑砖、火膛、铁箍、索塔和吊斗的轮廓。', '结构及三视图'],
  ['districts', '瓷巢与生物', '检查瓷巢、回风钟和十种生物的尺寸与辨识度。', '陈设、角色及群落'],
  ['exterior', '天幕与风蚀带', '观察斜阳下的窑群、风幡和场外断面。', '窑场天际线'],
  ['surface', '材质与光照', '比较粗铁砂、粉灰、瓷釉开片和窑砖受光。', '地层与瓷片近景'],
  ['animation', '倒灰与风幡', '观察逆升的灰流、离散的岩片和幡尾。', '分时动态与倒悬窑口'],
  ['review', '整关验收', '从净化点出击，检查灯下搜寻、存档恢复、遭遇和撤离。', '实机记录与截图'],
] as const;
const basinStages = [
  ['concept', '整关概念图', '从潮床仰望海面，确认船腹、透光薄膜与卷浪的剪影。', '悬潮船墓原画'],
  ['layout', '空间与分区', '比较三档污染中的泄口、礁脊、搜寻点和返程位置。', '实机地形图'],
  ['blockout', '可行走灰模', '检查落脚面与暗水的分界，沿钙化的浪缘绕行。', '俯瞰和人眼高度灰模'],
  ['routes', '动线与碰撞', '核对从落点到翻蚌、绕行和撤离的路线。', '实际通行轨迹'],
  ['architecture', '船体与悬索', '沿龙骨和桅杆找到薄膜的受力点，检查悬挂尺度。', '船体、索具与卷浪'],
  ['districts', '潮床与生物', '从玩家视角区分可搜寻的蚌、浮灯、活动敌人与危险群落。', '陈设和生物'],
  ['exterior', '悬海与礁岸', '从低处看水面透光，沿岸观察远处浪峰的层次。', '天幕与边界'],
  ['surface', '材质与光照', '查看湿滩倒影、珠母内层、盐结与薄膜的透光。', '材质近景'],
  ['animation', '潮汐与漂浮', '观察破膜受潮流牵引、浮灯起伏和水光变化。', '分时对照'],
  ['review', '整关验收', '从净化点出发，检查翻找、续局、遭遇与撤离。', '实机记录与截图'],
] as const;
export const stages = [
  ...characterStages,
  ...levelStages.filter(([key]) => !characterStages.some(([id]) => id === key)),
];

type StageId = (typeof stages)[number][0];
type Stage = readonly [StageId, string, string, string];
type Subject = { id: string; group: string; animated: boolean; workshopKind?: 'weapon' | 'apparel' };
type Profile = { name: string; omit?: StageId[]; labels?: Partial<Record<StageId, Stage>> };

function profile(subject: Subject): Profile {
  if (subject.workshopKind === 'weapon')
    return {
      name: '手持武器',
      omit: ['clothes', 'gear', 'binding'],
      labels: {
        concept: [
          'concept',
          '武器原画',
          '看器形、材质分区、磨损位置和持握方式。同类武器去掉颜色后也应能辨认。',
          '独立造型设计',
        ],
        views: ['views', '三视图', '核对正侧背面的比例、截面、接合和活动部件。', '正、侧、背结构设计'],
        body: ['body', '武器素模', '核对柄径、重心、尖端和连接，检查内外侧是否都有体积。', '无材质武器模型'],
        rig: [
          'rig',
          '持握绑定',
          '检查右手虎口和手柄贴合。活动件核对枢轴、链节接点和行程。',
          '带守灯人骨架的绑定模型',
        ],
        animation: [
          'animation',
          '动作检查',
          '用归档动作检查全身持握、活动件和模型穿插。第一人称回放与精调请打开武器动作工坊。',
          '守灯人动作与双视角对照',
        ],
        surface: [
          'surface',
          '材质与纹理',
          '在侧光下分别看刃口、接头和握柄，转到背面检查纹理接缝和使用痕迹。',
          '带材质模型与细部转面',
        ],
        review: [
          'review',
          '整体验收',
          '对照实物、角色出手和第一人称。逐把检查轮廓辨识、握点、动作节拍与物品图。',
          '成品、物品图与近景对照',
        ],
      },
    };
  if (subject.workshopKind === 'apparel' || /^outfit\/(coat|mask)_/.test(subject.id)) return {
    name: '穿戴装备',
    omit: ['clothes', 'gear', 'binding'],
    labels: {
      concept: ['concept', '装备原画', '对照守灯人的油布大衣、呼吸器和提灯，检查材质、磨损与部位识别。', '对应部位的独立造型设计'],
      views: ['views', '三视图', '核对正侧背结构，检查开口、接缝和固定带的位置。', '正侧背结构图'],
      body: ['body', '穿戴素模', '检查轮廓、分层和厚度，确认廓形能包住里层衣物。', '无材质的装备模型'],
      rig: ['rig', '穿戴绑定', '核对守灯人骨骼、关节权重以及与相邻护具的叠穿空间。', '带权重的穿戴件'],
      animation: ['animation', '穿戴动作', '切换慢走、跑步、转身和举灯，检查轮廓与关节。', '动作片段和穿戴对照'],
      review: ['review', '整体验收', '在行装界面与游戏镜头中比较轮廓、活动间隙和材质辨识度。', '成品模型、转面和物品图'],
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
  if (/^soundings\/(Bearer|Choir)(\/(low|severe))?$/.test(subject.id))
    return {
      name: '人形污染体',
      labels: {
        concept: ['concept', '角色原画', '确认潜水盔、贝壳头纱和身上压着的海物。', '悬潮船墓船员原画'],
        views: ['views', '三视图', '核对盔颈、背索、贝壳和衣摆的相对位置。', '正侧背结构对照'],
        gear: ['gear', '装备建模', '逐件查看潜水盔、贝壳、绳结和听潮器。', '装具与背负结构'],
        binding: ['binding', '装备与甲壳绑定', '查看衣物在动作中如何牵动绳索与甲壳，比较三档生长。', '带蒙皮的正式模型'],
        animation: ['animation', '动作制作', '检查足底支撑、蓄势、出手与收势。', '五段动作与实机演出'],
      },
    };
  if (/^kilns\/(Bearer|Choir)(\/(low|severe))?$/.test(subject.id))
    return {
      name: '人形污染体',
      labels: {
        concept: ['concept','角色原画','先看头部的火格和釉缝，再看背负结构与步态。','余烬脊人形原画'],
        gear: ['gear','装备建模','确认面具、砖窑、束带和风轮的受力关系。','装具结构模型'],
        binding: ['binding','装备与瓷甲绑定','检查窑甲、风叶在动作中的承托关系，比较三档污染生长。','带蒙皮的正式文件及对照'],
        animation: ['animation','动作制作','拖动时间轴检查蓄势、出手、收势与脚底接触。','五段基础动作及在场演出'],
      },
    };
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
  if (subject.id === 'soundings') return { name: '整关建模', sequence: [...basinStages] as Stage[] };
  if (subject.id === 'kilns') return { name: '整关建模', sequence: [...kilnStages] as Stage[] };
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
  /** Optional exact source revision and editable project, supplied by the art archive. */
  basedOn?: string;
  project?: string;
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

// The editor and the local archive must agree on shared studies and retired turntables.
export function archiveRevision(r: Revision): Revision {
  if (
    r.stage === 'views' &&
    /^(rift|kilns|soundings)-/.test(r.id) &&
    /(?:^|\/)(?:Bearer|Choir|Loom|Hound|Moss|Slick|Resin|Cinder|Brume|Veil)(?:\/|$)/.test(r.model)
  ) {
    // The old single WEBP was a turntable, not a pre-production drawing.
    // Preserve its URL, original reviews and position in the file picker.
    const render = (file: string) => /^(views\.webp|orthographic\.(png|webp))$/.test(file);
    const onlyRenders = r.files.every((f) => render(f.file));
    const biped = /^rift-(bearer|choir)-views-02$/.test(r.id);
    const references = biped
      ? {
          alsoFor: ['low', 'severe'].map((grade) => 'fauna/' + r.model + '/' + grade),
          basedOn: 'rift-bearer-concept-02',
        }
      : /^kilns-(stoker|reader)-views-01$/.test(r.id)
        ? { basedOn: 'kilns-workers-concept-01' }
        : /^soundings-(diver|cantor)-views-01$/.test(r.id)
          ? { basedOn: 'soundings-crew-concept-01' }
          : {};
    return {
      ...r,
      ...references,
      legacy: onlyRenders || r.legacy,
      title: onlyRenders ? r.title.replace('三视图', '旧模型转面') : r.title,
      files: r.files.map((f) => (render(f.file) ? { ...f, name: '旧模型投影 · ' + f.name } : f)),
    };
  }
  if (!/^(grove|rift)-.*-01$/.test(r.id)) return r;
  // The first archive bundled recoloured model renders with some paintings.
  // Identify those exports at display time. Never rewrite a reviewed record.
  const old = { ...r, legacy: true };
  if (r.stage !== 'concept' || !r.files.some((f) => f.file === 'concept.webp')) return old;
  old.title = r.files.length === 1 ? '模型分色图 · 技术参考' : '旧设计与模型分色图';
  old.note = '旧版分色图由模型画面生成，仅用于检查外轮廓。' + r.note.replace('轮廓推演采用分色剪影。', '');
  old.files = r.files.map((f) => (f.file === 'concept.webp' ? { ...f, name: '模型分色图 · 技术参考' } : f));
  return old;
}
