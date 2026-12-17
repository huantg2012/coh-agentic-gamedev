// Keep stage IDs stable across revisions. The order here only determines the displayed step numbers.
const robotV1 = {
  id: 'robot-v1',
  name: '机器人建模',
  version: 'v1',
  status: '历史版',
  sequence: [
    [
      'concept',
      '角色原画',
      '确认整机轮廓、比例、装甲分色和左右差异。区分原画可见的细节与需要推断的结构。',
      '原始设定图与设计说明',
    ],
    [
      'views',
      '整机正交视图',
      '整机三视图和补图都必须达到原画精度，保留轮廓、装甲分层、外露关节、材质和左右差异。用同一中立姿势对齐关节高度和地线。简化定位图只用于核对。',
      '原画级正、侧、背三视图及另一侧与俯视补图',
    ],
    [
      'frame',
      '机械骨架设计',
      '检查装甲装好后静止和活动时能看到的部位。外露关节、套环和连杆尽量还原原画。仅在始终被遮住的地方简化内芯和关节间的连接梁。叠合核对关节中心。',
      '去装甲三视图、整机叠图与外露部位近景对照',
    ],
    [
      'joints',
      '关节与装配设计',
      '保留外露细节，内部只设动作所需的转轴。标明各部件的连接、转动中心与装甲跟随关系，区分原画可见的结构与推断。',
      '关节装配图、剖视图与拆件图',
    ],
    [
      'range',
      '运动范围设计',
      '对照中立姿势与两端极限姿势，标出转动或伸缩范围。检查随动装甲的避让空间和线缆余量。',
      '分关节的运动范围图与待验证假设',
    ],
    [
      'blockout',
      '机械结构灰模',
      '用可独立运动的简化零件搭出整机。对照设计图检查正交转面、支点和足底接触。',
      '可动灰模 GLB 与模型正交视图',
    ],
    [
      'kinematics',
      '运动学验证',
      '用灰模逐轴测试，再组合抬腿、转身和下蹲。检查穿插、脱节、滑步和极限位置，记录需要回改的结构。',
      '带测试动作的灰模 GLB、关键帧与验证记录',
    ],
    [
      'structure',
      '机械结构精模',
      '依据通过运动测试的灰模细化内架。检查关节弯曲、装甲错开后露出的连接件，避免悬空和缺面。',
      '内架精模 GLB 与活动部位近景',
    ],
    [
      'armor',
      '外装甲精模',
      '按运动归属拆分固定、随动和浮动装甲。核对板件厚度、接缝与活动间隙。',
      '装甲分件 GLB 和拆装对照图',
    ],
    [
      'binding',
      '装配与绑定',
      '让刚性零件绕各自的轴运动，柔性连接随姿态弯曲。复测极限姿势，确认装甲不拉伸、线缆不断开。',
      '整机绑定 GLB 与关节复测图',
    ],
    [
      'animation',
      '动作制作',
      '逐帧检查待机、起步、行走和转向的重心、落足与动作衔接，观察活动件是否同步。',
      '带动作片段的 GLB 与步态分解图',
    ],
    [
      'surface',
      '材质与纹理',
      '比较涂层、裸露金属和柔性件的受光。对照原画检查标识、磨损位置与远处的辨识度。',
      '材质模型、贴图与光照对照',
    ],
    [
      'optimization',
      '游戏性能优化',
      '比较不同观察距离下的细节层级（LOD）。记录三角面数、材质、绘制调用和帧耗时，复核简化后的轮廓与动作。',
      '优化前后模型、同机位对照与性能记录',
    ],
    [
      'review',
      '实机验收',
      '在游戏实际镜头下检查比例、动作、接地、光照和帧耗时。对照原画与模型转面，列出尚未验证的结构。',
      '实机截图、动作对照与验收记录',
    ],
  ],
} as const;

const robotV2 = {
  id: 'robot-v2',
  name: '机器人建模',
  version: 'v2',
  status: '探索中',
  sequence: [
    ['survey', '原画分析与相机匹配',
      '保存干净原件和独立标注层。逐图登记可见结构、遮挡、来源和冲突。用临时体块拟合镜头与姿势，保留独立验证点。',
      '原画证据、标注图、比例读数、相机参数与试配叠图'],
    ['multiview', '多视角原画生成与核对',
      '优先采用制作人提供的独立视图。结合 01 约束补足正、侧、背、另一侧和俯视。保留原画级机械层次和左右差异，生成图只辅助设计。',
      '多视角原画、参考顺序、生成记录及逐视角差异'],
    ['proportions', '参数化 Blockout',
      '用简单体块重建整机比例与体积。轴线、截面和覆盖边界由同一组参数驱动。恢复原画机位核对，再从中立姿势输出等比例正交投影。从本阶段起逐个模型特征分级。',
      '体块白模 GLB、尺寸表、轴线图、原画叠图和同源正交投影'],
    ['design', '机械结构与装配设计',
      '按运动与接触关系拆分总成。研究关节原理，确定支承、行程、限位、接口与装甲随动关系。冻结内骨骼和外装甲共用的装配基准。',
      '总成与零件归属、接口尺寸、轴线行程、剖面、爆炸图和机械依据'],
    ['skeleton', '内骨骼建模',
      '沿 04 的接口搭建可独立运动的内架。先试摆功能白模，再精修关节和运动时外露的机构。始终隐藏的连接梁保持简单。可与 06 并行。',
      '去甲分件白模 GLB、结构映射、轴线与剖面、试摆、近景和转光对照'],
    ['shell', '外装甲建模',
      '沿用 04 的装配基准。先定剪影与主型面，再建分层和功能开口，最后处理翻边、倒角与接缝。逐级核对后再加细节。可与 05 并行。',
      '分件装甲精模 GLB、三级形体对照、截面、局部试装及白模转光图'],
    ['assembly', '整机装配与运动验证',
      '将分别通过验收的内骨骼与外装甲装回整机。对照着甲与去甲状态，在中立位、少量关键极限位和复位检查干涉、脱节与随动。',
      '完整可动白模 GLB、接口对照、关键姿势和最小间隙记录'],
    ['fidelity', '整机质量验收',
      '独立复核整机原画还原度、机械合理性、硬表面质量和证据可信度。重点追查跨总成比例、装配累积误差和整体视觉协调性。未变局部引用已有证据。',
      '同机位整机叠图、转光图、累计偏差及综合验收记录'],
    ['binding', '游戏模型制作',
      '制作游戏拓扑、刚性绑定和不同观察距离使用的细节层级。对比精模与游戏白模，复测剪影、接缝、刚性运动和光照表现。',
      '绑定游戏模型 GLB、各级网格、姿势与转光对照'],
    ['game', '游戏适配与验收',
      '在实际游戏镜头中检查角色可读性、接地、光照与远近切换。记录运行环境、面数、绘制调用和帧耗时。',
      '游戏资产、实机画面与性能记录'],
  ],
} as const;

// The first entry is the default for newly opened models.
export const robotPipelines = [robotV2, robotV1] as const;

export function robotWorkflow(model: string, id?: string) {
  if (!model.startsWith('robot/')) return undefined;
  return id === undefined ? robotPipelines[0] : robotPipelines.find((p) => p.id === id);
}

// Bookmarks copied before version selection only carried a stage or a revision.
export function robotBookmark(pipeline: string | null, revision: string | undefined, stage: string | null) {
  return pipeline ?? revision ?? (robotV1.sequence.some(([id]) => id === stage) ? robotV1.id : undefined);
}

// The agent and workshop use the same instructions. Every v2 stage needs a comparison and a repair path.
type RobotStage = (typeof robotV2.sequence)[number][0];
// Methods retain the production instructions and independent checks, without separate archive slots.
const methods = {
  'analysis': ['初始原画分析', '保留原件。在单独的标注层编号，记录轮廓、接缝、可见轴端、疑似轴心范围及遮挡。注明各图出处、独立性、冲突和未知区域。此处只记录观察，模型从 03 开始分级。', '干净原件、同画幅标注图与证据清单'],
  'camera': ['原画相机匹配', '用整机的粗略体块试配原画的视角、透视和姿势。对齐肩、髋、膝和足底，记录无法同时对齐的位置。保存相机和姿势，供后续各步复用。', '相机参数、参考姿势与原画叠图'],
  'multiview': ['多视角原画生成与核对', '已有独立原件优先，缺少的方向才按需补画。由初始原画结合 01 的机位与粗体块约束生成原画级正、侧、背三视图，补另一侧和俯视。统一姿势、尺度和地线，保留机械层次、分色及左右差异。生成图只辅助设计，未知处另标范围。', '原画级五视图、生成提示词与参考顺序、逐视角差异记录'],
  'proportions': ['比例与体积重建（参数化 Blockout）', '用圆柱、切角体和楔形体重建整机构型。由共用参数驱动轴心、截面和覆盖边界。区分肩肘轴距、上臂外露长度、肩甲覆盖量和肘径。保留可见结构的位置与空间，暂缓零件精修。从此按模型特征标注六类来源。', '三维体块白模 GLB、关节中心与轴线图、参数化尺寸表、原画机位叠图'],
  'orthographic': ['整机正交投影与核对', '从同一主模型输出等比例的正、侧、背视图，以白模保留原画可证的外露机构、装甲层次与左右差异。未知处只标范围。发现尺寸冲突时先修正主模型，再更新各视图。', '同源白模正、侧、背、另一侧与俯视投影及待回填项'],
  'assemblies': ['机械总成划分', '把共同装配和运动的一组零件划为一个总成。沿实际连接处分件，标明每块装甲跟随哪个部件运动、相邻总成如何定位和连接。', '整机拆分图、零件归属表与接口尺寸'],
  'mechanisms': ['关节机械原理设计', '为每个活动部位确定转轴或滑动方向，说明支撑、连接、限位和避让方式。用剖面区分轴盖与真实转轴，推断仅限运动必需的最简接口，无依据的内部细节留空并标注。', '关节轴线与行程图、装配剖面及爆炸图'],
  'blockout': ['机械结构白模', '先用功能白模试装本路径的零件，用共用接口和避让范围代替尚未完成的配合件。按主模型的尺寸和轴线搭出可独立运动的实体零件。用中立姿势和少量极限姿势检查干涉、脱节与装甲间隙，再回到原画机位核对比例。', '分件白模 GLB、关键姿势与原画机位对照'],
  'basis': ['上游设计依据审查', '按本次范围核实实际输入的来源、版本、适用部位和核对结论。冻结机位、尺寸、轴线和接口，首稿登记原始资料与缺口。', '基准与证据清单'],
  'features': ['原画局部结构解析', '逐特征标注轮廓、截面、层次和负空间。映射到零件编号，未知和冲突区域也须定位。', '原件引线图与模型特征分级清单'],
  'references': ['机械参考研究', '按自由度和支承方式选参考，列明出处、适用边界、备选方案和排除理由。类比不能证明原件细节。', '机械依据与方案取舍'],
  'joint-design': ['精细机械装配设计', '沿轴线剖开，指出固定件、运动件、支承和限位。按装配方向拆开，检查定位面和避让空间。', '剖面、爆炸图和零件关系'],
  'parameters': ['参数化几何设计', '用同一装配坐标系驱动截面、轴座、开口和绑定。明确各参数依赖，禁止单件独立重估共用尺寸。', '尺寸轴线图与参数依赖'],
  'detailing': ['机械零件精细建模', '按接触面分件，制作独立实体。对照编号逐件检查轴向堆叠、原点、厚度和连接面。', '分件精模 GLB 与对象映射'],
  'finishing': ['硬表面精修', '核对曲面转折、孔口、翻边、倒角及法线。在相同机位转光，关闭辅助贴图后复看白模。', '同机位白模近景和转光对照'],
  'fit': ['局部装配与运动检查', '用精模重摆中立位、关键极限和复位，记录最小间隙、穿插、脱节与活动后露出的结构。', '姿势对照、间隙及未测范围'],
  'acceptance': ['分总成独立核对', '外观和机械两位核对者分别盲查，锁定初判后再查看清单。逐项留证，四项均符合才可继续。', '四项独立验收记录'],
  'assembly': ['整机装配与结构修正', '按共用接口装回各总成。检查同轴关系、承接面、板件厚度、接缝和活动空间。尺寸冲突时修改共用参数，同步更新受影响的零件与正交视图。', '整机装配模型、接口近景和修正记录'],
  'fidelity': ['原画还原度复核', '用第 01 步保存的相机与姿势叠合原画。逐项复核轮廓、轴心、部件比例、遮挡和外露机构。将偏差追溯到相机、尺寸或具体零件，修正后从同一机位复看。', '整机和局部叠图、偏差记录与未决推断'],
  'binding': ['骨骼与机械绑定', '让骨骼沿已确定的机械轴驱动刚性零件，柔性件随动。只用少量姿势检查转轴、伸缩、线缆余量与装甲避让，避免刚性件变形。', '绑定模型与关键姿势对照'],
  'topology': ['游戏模型拓扑', '依据精模重建游戏网格，保留剪影、装配缝、活动边界和外露内壁。检查几何法线、曲面与边界，确认简化后各部件仍可独立运动。', '游戏白模、高低模轮廓与法线对照'],
  'surface': ['白模光照检查', '固定机位，转动主光检查曲面、接缝、薄壁和倒角。临时分色或贴图仅辅助辨认零件，关闭后用纯白模复看。', '白模转光对照与几何问题近景'],
  'game': ['游戏适配', '在实际游戏镜头下核对轮廓、关节可读性、接地和光照。按观察距离调整模型细节层级，记录面数、绘制调用与帧耗时。', '游戏资产、实机画面与性能记录'],
  form: ['装甲三级形体', '从设计语言、分件和关键截面开始。一级查主平面、体量和负空间，二级查装甲层次、开口和内壁，三级查装配缝、倒角、翻边和有依据的紧固件。', '每级同机位快照及独立判断，可合并为一张分栏图'],
} as const;
type Method = keyof typeof methods;
type CheckPlan = readonly [compare: string, repair: string, criterion: string];
const checks: Record<Method, CheckPlan> = {
  form: [
    '先看纯黑剪影和多向截面，再看主型面、结构层次、转光白模及安装间隙。逐级对照原件与上一层。',
    '回到最早失真的形体层修正，保持共享接口。禁止靠刻痕、贴图、磨损或密集倒角补偿形状偏差。',
    '轮廓、体积、型面、机械结构、工业表面质量和装配合理性分别有证据。每一级均保留独立结论。',
  ],
  analysis: [
    '隐藏标注再看原画，逐处指出轮廓、轴端和遮挡边界的图像依据。区分可见事实与推断。',
    '撤回没有依据的轴位或连接关系。在独立标注层圈出遮挡、冲突和不可见范围。',
    '所有可见结构和遮挡区均有编号和出处。记录基准高度、关键点与读数区间，冲突不取平均。',
  ],
  camera: [
    '叠合原画和试渲染，用肩、髋定位，再用未参与定位的膝、足底等位置检查偏移。',
    '先检查画幅、透视和姿势。保存相机后重新渲染，记录仍无法同时对齐的点。',
    '每幅图分别记录机位、姿势、拟合点与独立验证点。比较归一化投影误差，不靠局部缩放消差。',
  ],
  multiview: [
    '独立 Agent 先对照初始原画，再跨五视图查轮廓、轴高、遮挡、负空间与左右归属。对比机体两侧前臂，复核上臂外露量和膝侧结构。',
    '回到原件和相机约束，重画有偏差的视图并联查其余视角。删除无依据的细节，另标未知区，不能用生成图裁决冲突。',
    '五视图同姿势、同尺度，已知外露机械细节达到原画精度。逐图可追溯输入与提示词，新增解释单列，不作为独立尺寸或直接还原依据。',
  ],
  proportions: [
    '固定原画机位与姿势，对比肩肘轴心在画面中的距离、上臂外露长度、肩甲覆盖量和肘部直径。注明单位，另记三维轴距。',
    '区分镜头、姿势、遮挡和尺寸偏差。修改共用参数，重出受影响的体块、轴线与叠图，复测同一组位置。',
    '核实体块、轴线图、尺寸表、叠图四项一致。分列投影比例与三维轴距的基准、实测和偏差。复核截面、覆盖、足底和左右差异，不以简化几何放宽比例容差。',
  ],
  orthographic: [
    '把各视图与同一主模型的等比例正交投影叠合，检查地线、关节高度、左右差异，再对照原画检查外露细节。',
    '尺寸错位先改主模型并重出各视图。补回有依据的外露结构，未确认细节不补画。',
    '同姿势、同尺度下共用轴心高度、宽深和外轮廓一致。已知外露结构的边界与位置无遗漏，未完成的细节逐项登记，精模后回填。',
  ],
  assemblies: [
    '把拆分图与整机对照，从躯干沿连接面追到每个末端，检查每块随动装甲的归属和接口。',
    '补齐遗漏或重复归属的零件，再按接口重组，确认轮廓和轴位没有变化。',
    '拆分前后零件编号、装配坐标和接口尺寸逐项对应。随动关系唯一，已确认结构无丢失。',
  ],
  mechanisms: [
    '对照原画轴端、剖面与爆炸图，逐轴指出固定件、运动件、支撑与限位。检验机械可行性，圆盖本身不能证明存在转轴。',
    '若轴线或支撑关系冲突，回查总成接口，修改剖面并沿运动方向再次检查间隙。',
    '逐关节记录自由度、轴线、支承与行程依据。运动链闭合，无凭空增加的内部构造。',
  ],
  blockout: [
    '打开白模，在中立位与少量极限位检查接触、穿插和脱节。复位后用原画机位检查剪影与轴心。',
    '回改轴位、行程或零件边界。重摆出问题的姿势，再检查复位后的投影。',
    '轴心、轴向和刚体长度与主模型一致。列出试摆范围、最小间隙和未测项，不能由静态图推断全程。',
  ],
  basis: [
    '逐一打开本阶段适用的原始资料及实际依赖稿，检查机位、图纸、参数、接口和实物模型的版本与范围。',
    '对缺项或版本冲突回查对应稿件，冻结已确认的基准后再继续。',
    '各稿覆盖相同试验范围，原始尺寸、单位、容差和上游结论可追溯。制作方先自检，每稿独立盲查后逐项复核，最后交制作人评审。',
  ],
  features: [
    '在未标注原件上独立重提剪影、截面、层次、孔口和遮挡关系，与引线图双向查漏。',
    '补回漏项，拆开依据不同的特征。无法确认的细节分级留空或预留包络。',
    '每个编号能定位到原件区域或明确的未知区。色带和阴影不得冒充机械分件。',
  ],
  references: [
    '复查机械参考的版本、剖面、自由度、适用范围及不支持的解释。',
    '排除与支承、运动或空间约束不符的候选。找不到独立依据时标明缺口。',
    '出处可查，取舍能解释，类比没有升级为直接还原。',
  ],
  'joint-design': [
    '从剖面和爆炸图复原装配顺序，沿轴向查固定端、运动端、定位肩、连接面和避让空间。',
    '修正悬空支承、装入方向或装甲归属，再核对剖面与拆件编号。',
    '装配关系与实际接口一致，运动件有明确支承，拆件位移不代替装入验证。',
  ],
  parameters: [
    '核对局部坐标系、轴距、截面和参数依赖，区分投影读数、三维尺寸与推断区间。',
    '消除重复定义，用共用基准驱动相关零件，再测同一组轴线与接口。',
    '共用轴心、轴向、厚度、开口与绑定基准可追溯，原始误差区间未放宽。',
  ],
  detailing: [
    '回读分件 GLB，与原件和剖面对照，逐件核对轴座、套环、接触面、原点和单位。',
    '缺件或上臂显短时回查轴距与遮挡，修正实体并重新导出核对。',
    '特征编号与对象双向对应，已确认层次和连接面完整，活动件独立，未知细节未虚构。',
  ],
  finishing: [
    '同机位对照原件与白模，转光并结合线框、法线与剖面检查曲面、壳厚、翻边和倒角。',
    '先定位异常来自实体截面还是法线。修正后关闭辅助贴图，复看相同灯位。',
    '有意折角与光顺区域符合设计，开孔真实，无异常夹缝、破面或轮廓漂移。',
  ],
  fit: [
    '精模装回后重测中立、关键极限与复位。观察运动后露出的部位、刚体长度与最小间隙。',
    '定位出错零件对，回改轴线、接口、行程或壳体，再按同一条件复测。',
    '姿势、最小间隙和未测区间有记录。已测范围无干涉、脱节或复位偏移。',
  ],
  acceptance: [
    '两位独立核对者分别盲查，保存初判再看清单。回到原始依据检查总偏差与上游增量。',
    '有偏差时回到对应阶段修正并另存新稿。缺证时标明缺口，重新独立核对。',
    '原画还原度、机械合理性、硬表面质量和证据可信度逐项符合，两个方向都可继续。',
  ],
  assembly: [
    '将装配结果与接口尺寸、各总成及原画叠图对照，检查同轴、贴合、接缝和活动空间。',
    '从共用参数修正累积偏移。重新装配受影响的相邻零件，复看接口和整机轮廓。',
    '对比装回前后的轴偏、缝宽、总宽和接触关系。同时检查相邻接口与整机累计误差。',
  ],
  fidelity: [
    '用保存的相机和姿势把整机直接叠回原画，逐项复测早期记录的偏差，并放大肩肘、腰髋和膝踝。',
    '把偏差追溯到相机、主模型或具体总成。修正后并列同机位前后图，说明剩余偏差。',
    '回到独立来源逐视角复测，列出最大偏差的位置与方向。每个已确认特征都能在白模上定位。',
  ],
  binding: [
    '对比绑定前后的中立姿势，逐轴试摆少量关键姿势，检查零件是否绕机械轴刚性运动。',
    '修正枢轴、父子关系或权重。复测出错姿势和复位状态，观察线缆与装甲。',
    '复位后的关节中心、零件相对距离和剪影与绑定前一致。刚性件不缩放或弯曲。',
  ],
  topology: [
    '同机位切换精模和游戏网格，检查剪影、接缝、几何法线与外露内壁，再试摆活动件。',
    '恢复丢失的结构边界，修正网格或法线，再看同一距离和姿势。',
    '逐距离比较精模与游戏网格的轮廓差、孔口、活动缝和法线。关节仍能独立运动。',
  ],
  surface: [
    '同机位用正面光和掠射光检查折痕、夹缝、倒角连续性及高光跳变，再对照法线和剖面。',
    '区分几何、法线与光照假象。修正问题后用原灯位复看，不用纹理掩盖缺口。',
    '相同几何在多灯位下保持轮廓与真实缝宽。可疑高光能由法线或截面解释，无贴图遮掩。',
  ],
  game: [
    '在实际游戏镜头中对照精模，查看远近切换、接地与关节轮廓，记录测量环境及帧耗时。',
    '调整受影响的细节层级或几何，在同机位复测。没有实机证据时标明未验证项。',
    '说明实机镜头、距离和取样条件，检查各级切换的投影跳变与落足。实机未测须明示。',
  ],
};

const practice: Record<RobotStage, Method[]> = {
  survey: ['analysis', 'camera'],
  multiview: ['multiview'],
  proportions: ['proportions', 'orthographic'],
  design: ['assemblies', 'mechanisms', 'references', 'joint-design', 'parameters'],
  skeleton: ['features', 'references', 'joint-design', 'parameters', 'blockout', 'detailing', 'finishing', 'fit', 'acceptance'],
  shell: ['features', 'joint-design', 'parameters', 'blockout', 'form', 'detailing', 'finishing', 'surface', 'fit', 'acceptance'],
  assembly: ['assembly', 'fit'],
  fidelity: ['fidelity', 'surface'],
  binding: ['topology', 'binding', 'surface'],
  game: ['game'],
};

// Original records keep their own evidence contracts. Only the navigation groups them.
export function mainStage(pipeline: string | undefined, stage: string) {
  if (pipeline !== robotV2.id || robotV2.sequence.some(([id]) => stage === id)) return stage;
  if (stage === 'basis') return 'skeleton';
  return robotV2.sequence.find(([id]) => practice[id].some((key) => key === stage))?.[0] ?? stage;
}

export function robotMethods(stage: string) {
  const id = robotV2.sequence.find(([id]) => stage === id)?.[0];
  const keys: Method[] = id ? ['basis', ...practice[id]] : [];
  return keys.map((key) => ({ key, method: methods[key], checks: checks[key] }));
}

const plans: Record<RobotStage, CheckPlan> = {
  survey: ['对照无标注原件，区分已见与推断。用肩髋拟合，另用膝与足底等保留点复测。', '回查裁切、透视和姿势，修订标注与试配并复测。', '每幅图的出处、特征编号、姿势、拟合点和独立验证误差均可复查。'],
  multiview: checks.multiview,
  proportions: ['固定原画机位核对体块与轴线，另用同尺度投影检查宽深、地线和左右差异。', checks.proportions[1], '分开核对三维肩肘轴距、外露段、肩甲覆盖量和肘径。尺寸表、模型、叠图及正交图同源，模型投影不能自证还原度。'],
  design: ['沿每条运动链，对照原画、机械参考、剖面与爆炸图复原支承和装配顺序。', checks.mechanisms[1], '逐件明确归属、轴向、行程、定位面和避让空间。固定与随动件分清，内部推断仅限必要结构。'],
  skeleton: ['去甲后逐轴看支承、连接、刚体长度与试摆，再看所有外露部位的原画叠图和转光图。', checks.fit[1], '内架独立承接，活动不脱节，隐藏内梁简洁，已知外露结构完整。外观和机械分别独立盲查，四项分别验收。'],
  shell: [checks.form[0], checks.form[1], checks.form[2] + '外观和机械分别独立盲查，四项分别验收。'],
  assembly: ['按共用接口重组内架和装甲，复测装回前后轴偏、总宽、缝宽及活动时最小间隙。', checks.assembly[1], '两条路径均已独立通过且版本兼容。试摆无穿插、脱节或复位漂移，列出未测范围。'],
  fidelity: [checks.fidelity[0], checks.fidelity[1], '整机剪影、遮挡与体态回到独立原件复测。交叉检查装配、跨件高光和证据，报告最大偏差及增量。'],
  binding: ['同机位对照精模和游戏网格，比较各级剪影、薄壁、接缝和转光，检查绑定前后关键姿势。', '定位网格简化、枢轴、权重或法线误差，回改并在相同姿势和灯位复测。', checks.topology[2] + checks.binding[2]],
  game: checks.game,
};

export function robotCheckPlan(pipeline: string | undefined, stage: string) {
  if (pipeline !== robotV2.id) return undefined;
  if (stage === 'analysis' || stage === 'camera') return checks[stage];
  return robotV2.sequence.some(([id]) => id === stage) ? plans[stage as RobotStage] : undefined;
}

export const checkDecisions = ['可继续', '需修正', '证据不足'] as const;
export const structureGrades = {
  D: '直接还原',
  G: '几何推导',
  M: '机械推断',
  P: '包络占位',
  U: '未知留空',
  X: '冲突待决',
} as const;
export type Grade = keyof typeof structureGrades;
export const observations = ['可见', '遮挡', '未知', '冲突', '派生'] as const;
export function evidenceOnly(stage: string) {
  return ['survey', 'analysis', 'camera', 'multiview'].includes(stage);
}
interface Classification {
  grade?: Grade;
  observation?: (typeof observations)[number];
}
interface Feature extends Classification {
  id: string;
  location: string;
  reference?: string;
  basis: string;
}
export interface StructureList {
  proofs?: Record<string, string>;
  prompts?: { inputs: string; prompt: string; views: string }[];
  dimensions?: { name: string; value: string; unit: string; basis: string; drives: string }[];
  maker: string;
  scope: string;
  origin: string;
  upstream: string[];
  changes: { id: string; reason: string }[];
  items: (Feature & { baseline: string; tolerance: string })[];
}

export interface RobotCheck {
  audit?: Record<(typeof acceptanceCriteria)[number][0], string>;
  acceptance?: AcceptanceReview;
  reviewer: string;
  omissions: Feature[];
  conflicts: string;
  continuity: string;
  results: (Classification & { id: string; comparison: string; delta: string; outcome: '符合' | '偏差' | '缺证' })[];
  date: string;
  status: (typeof checkDecisions)[number];
  reference: string;
  evidence: string[];
  finding: string;
  action: string;
}

// Dependencies refer to stable stage IDs, never to displayed numbers.
const inputs: Record<RobotStage, RobotStage[]> = {
  survey: [],
  multiview: ['survey'],
  proportions: ['multiview'],
  design: ['proportions'],
  skeleton: ['design'],
  shell: ['design'],
  assembly: ['skeleton', 'shell'],
  fidelity: ['assembly'],
  binding: ['fidelity'],
  game: ['binding'],
};
const partProofs = ['features', 'model', 'matched', 'light', 'motion'];
const outputs: Record<RobotStage, string[]> = {
  survey: ['original', 'annotated', 'cameraMatch'],
  multiview: ['turnaround', 'supplement'],
  proportions: ['massModel', 'axes', 'overlay', 'projections'],
  design: ['section', 'exploded', 'dimensions'],
  skeleton: partProofs,
  shell: [...partProofs, 'primary', 'secondary', 'tertiary'],
  assembly: ['assembledModel', 'fit'],
  fidelity: ['comparison', 'lighting'],
  binding: ['gameModel', 'meshComparison', 'pose', 'gameLight'],
  game: ['inGame'],
};

export function stageRequirements(stage: string) {
  if (stage === 'analysis') return { inputs: [], outputs: ['original', 'annotated'] };
  if (stage === 'camera') return { inputs: ['analysis'], outputs: ['cameraMatch'] };
  return { inputs: inputs[stage as RobotStage] ?? [], outputs: outputs[stage as RobotStage] ?? [] };
}

export const acceptanceCriteria = [
  ['fidelity', '原画还原度', 'visual', '独立重提原画特征。对比同机位投影、外露长度、遮挡与左右差异。无遗漏，累计偏差和新增偏差均有依据。', ['features', 'matched', 'dimensions']],
  ['mechanics', '机械合理性', 'mechanical', '验证实际支承、连接、自由度、轴向、限位与精模运动间隙。装回和复位后无断链、穿插或轴心漂移。', ['section', 'exploded', 'model', 'motion']],
  ['surface', '硬表面质量', 'visual', '截面与壳厚准确，平面、转折和曲面连续性符合设计。开孔、倒角与接触面在转光和剖面下均能成立。', ['model', 'section', 'light']],
  ['traceability', '证据可信度', 'mechanical', '双向查漏，逐特征核对来源、等级、推断边界和变更。无虚构细节、循环举证或未决冲突。', ['features', 'dimensions']],
] as const;

export type ReviewTrack = (typeof acceptanceCriteria)[number][2];
export const armorLevels = { primary: '一级形体', secondary: '二级形体', tertiary: '三级形体' } as const;
export interface AcceptanceReview {
  layers?: Record<keyof typeof armorLevels, string>;
  track: ReviewTrack;
  criteria: {
    id: (typeof acceptanceCriteria)[number][0];
    outcome: '符合' | '偏差' | '缺证';
    finding: string;
    evidence: string[];
  }[];
}

export function isAcceptance(row: { pipeline?: string; stage: string }) {
  return row.pipeline === 'robot-v2' && (row.stage === 'skeleton' || row.stage === 'shell');
}

export interface CheckedRevision {
  pipeline?: string;
  stage: string;
  structures?: StructureList;
  checks?: RobotCheck[];
  inspectionIssues?: string[];
}

// Archive order is newest first. The last reviewer on one track cannot sign off the other.
export function inspectionStatus(row: CheckedRevision) {
  if (!isAcceptance(row)) return row.inspectionIssues?.length ? '证据不足' : row.checks?.[0]?.status;
  if (!row.structures) return undefined;
  const status = (['visual', 'mechanical'] as const).map((track) =>
    row.checks?.find((c) => c.acceptance?.track === track)?.status);
  if (status.includes('需修正')) return '需修正';
  if (row.inspectionIssues?.length || status.includes('证据不足')) return '证据不足';
  return status.every((s) => s === '可继续') ? '可继续' : '待核对';
}

export function approvalBlocked(row: CheckedRevision) {
  return row.pipeline === 'robot-v2' && inspectionStatus(row) !== '可继续';
}
