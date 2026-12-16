---
status: APPROVED
created-by: code agent (mode A)
created-date: 2026-07-22
last-modified: 2026-12-14
approved-date: 2026-07-22
changed-this-slice: true
note: Foundation Step 2。已通过独立技术审查并经人最终批准。**开发练习场（2026-08-20）**：独立 `gym.html`，入口 `docs/dev/gym.md`。角色程序像素 HOW：`docs/art/actor-pixels.md`。玩家加厚像素已接出击（DEC-068）。裂隙地面污染氛围簇已下线（DEC-104 / I8-G）。整团胀缩活层技术已锁（DEC-070）；应用改为占漆宿主（DEC-071 / DEC-104）。迷雾下亮度人终审 PASS（2026-08-28）。污染句法已接到出击（DEC-073 / DEC-076 / DEC-077），**COMPLETE（2026-08-28，体验已验证）**；遭遇识别旁白是同一套体系的识别面（DEC-074 / DEC-075）。**迭代 2 COMPLETE（练习场）。迭代 3（DEC-084）COMPLETE（2026-08-28，人试玩裂隙 PASS）。迭代 4（DEC-085 / DEC-086）COMPLETE（2026-08-28，人再滚甲大厅 PASS）。****迭代 5（DEC-087 / DEC-088 / DEC-098）：** 甲外形基因谱；`tools/contam-preview/` 论证不进 `src/**`；双路径 DEC-ARCH-013（I5-J 已交：出击 `d-mixed` 占地 = `attachJiaGenomeD`；不升生产 ramp）。I5-N：基因谱甲必须消费朝向与信号相。**I5-T：** 三种生物已翻出击（灯柱 / 栏柱仍 gym）。**迭代 6（DEC-088 / DEC-089 / DEC-090 / DEC-092 / DEC-093 / DEC-094）：** 碎片配色 / 世界美术；色温分组量化服务第二层；四张可生成（只开旧图书馆）；DEC-093 放弃底色色温承担身份；DEC-094 质量语法 / 渍色 / 划痕先等价再拆档；共享地面量化 DEC-ARCH-014。生产渲染器已迁入 `src/entities/form-renderers/`（I3-B）；A/B/C 冻结对照留 gym。合同 `docs/tasks/iteration-5.md`、`docs/tasks/iteration-6.md`。
---

# 技术架构

## 2026-12-12 正式菜单与读数

场景负责输入、暂停、存档与提交时序。Boot、MainMenu、Purification、Rift 使用同一个 960×640 的 `#dom-ui-root`。Boot 用加载事件更新进度条，场景退出时释放节点。主菜单由 `main-menu.css` 排版，`harbour-mark.ts` 绘制标题，`harbour-motion.ts` 使用 Phaser 的场景时钟驱动透明天气层。正式背景为 `keeper-at-dusk.webp`。失焦冻结天气，减少动态效果时清空该层。旧图的动画只在历史比较页注入。`panel-styles.ts` 在原布局后统一注入三组样式，`field-styles.ts` 管理颜色、字体和战况读数，`journal-styles.ts` 管理菜单、确认与结算，`pack-styles.ts` 负责库存、装备和污染选择。各入口共用 `engraving.ts` 绘制的装置图形。装饰图形不进入辅助名称，数值由游戏状态给出。

净化点左侧潮盘读取潮次与公开预兆。潮汐图只使用当前潮相。操作装置时，投影定位器在两侧都放不下完整度时，才尝试机身上下的位置。每个候选都检查角色、装置、菜单和视口边界。视野内的装置观察仍沿用原定位规则。裂隙左侧显示体况和污染，右侧读数由文本节点分段着色。背包按原规则允许世界继续，系统菜单暂停。所有界面沿用原存档和结算接口。当前入口与验证见 [菜单与 HUD 记录](qa/field-ui.md)。

## 正式场景的像素渲染与画面设置

`src/systems/render/pixel-film.ts` 供净化点、三个第一人称裂隙和陈列室小样共用。正式场景以 1080 × 720 的颜色与深度缓冲计算光照，各自先完成接触阴影或污染雾处理，再由 PixelFilm 在选定的网格上采样、抑制细线闪烁并计算轮廓。最后只做一次 ACES 色调映射和 sRGB 输出。实体保留明暗色阶和有序抖色，天空、光晕与远雾恢复连续渐变。最终输出画布按档位改变实际尺寸，低档仍沿用相同的光照缓冲。标题原画、DOM 菜单与 HUD 保持独立。

主菜单和 Esc 暂停菜单复用 `display-menu.ts`。`display-settings.ts` 从浏览器 `coh-display-height` 读取像素高度。缺失、无效或读取失败时使用 720p。设置与存档分开，写入失败会标记“仅本次”。暂停时渲染器复用当前帧，不推进模拟时间。场景销毁时释放订阅和缓冲。旧存档中的俯视场景沿用原有渲染方式。

## 2026-12-13 正式净化点 · 潮钟泵堂

`PurificationScene` 创建 `src/systems/haven/haven.ts` 的越肩场景。启动和归返均不加载旧净化点图层。下文历次 Last Light 烘焙与外景方案仅作历史记录。`last-light-layout` 对外提供行走面、障碍和操作边。相机把方位角交给 `LastLightLocomotion`，后者将输入旋转成世界水平向量，沿用脚圆扫掠与分层支撑规则。旧投影只供既有业务坐标和独立验证使用。

每帧，`Haven` 把碰撞后的实际水平行程交给守灯人的动作播放器。播放器通过 `keeper-pace.ts` 定义的 `KeeperGait` 返回当前步伐周期、移动权重、跑步权重和落脚标记。`shoulder-camera.ts` 读取同一周期与权重，结合实际位移方向和东廊坡面计算机位，最后检测遮挡。炉边起坐只插值人物的显示位置和镜头，不计入行程。设备与出发整备使用独立机位，`Haven` 从切换当帧的实际镜头开始过渡，聚焦用时 250 毫秒，返回用时 180 毫秒。

泵站默认使用[守灯人《潮痕》V3](art/workshop/keeper-review-01/README.md)（COH-F039、COH-F048）。BootScene 预载时并行请求 `public/haven/keeper-v3.glb`，等其他资源和角色都准备好再进入主菜单。正式资源沿用第 10 步的网格与材质，并追加慢走和跑步两段骨骼动画。游戏启动时向服务端核对同名模型的缓存版本，更新后的动画随模型一起载入。后续工坊记录不会自动覆盖它。`keeper-model.ts` 在同一页面复用解码后的网格和贴图，每次进入泵站都为角色创建独立的骨架和动作播放器。场景点光源跟随灯芯。守灯人背具以背罐中心和轴向定位，随胸椎运动。`keeper.ts` 的 `packIndicators` 分别按 V3 的罐壁与备用角色的皮带布置工具卡扣和同化纹。`haven.ts` 按装备状态显隐工具和卡扣，按同化值控制贴面纹路的可见长度与亮度。退出时释放动作、骨架和显卡资源。加载、解析或绑定失败时，泵站调用 `keeper.ts` 构造备用角色。

`keeper-playback.ts` 按实际行进距离推进步态，休息时衔接坐下、坐稳和起身的姿势，混合步态时根据鞋底位置修正骨盆高度。输入、碰撞、装置交互与存档仍由原游戏管理。陈列室、像素小样和工坊的“当前模型”直接使用正式文件，保留旧版对照。

[两层轮廓和斜阶](../data/tide-house-floors.csv)及[装置底座和操作方向](../data/tide-house.csv)由 `node tools/haven/layout.mjs` 编译到 `src/generated/tide-layout.ts`，加 `--check` 可查漂移。生成器将地面三角化，从裂口的两岸生成操作边，并把地面、立面和装置体积写成视线检测三角形。视线检测用简化遮挡体，越肩相机则对场景网格投射射线。旧 `src/generated/last-light-layout.ts` 留给历史样景。

`station.ts` 在 `Haven` 和[整关巡览](../model-showroom.html?study=tide)中搭建同一座泵堂。地面与石阶取自 `tide-masonry`，东廊、封窗和起重架取自 `tide-gallery`，北闸与跌水取自 `tide-gate`、`tide-waterfall`。六处操作对象由 `tide-devices` 安装，`tide-hearth` 负责休息处。角色、楼层、交互和状态数值由游戏持有。巡览单独创建角色和行走状态，只供试走，采用样例装置状态，不读写存档。沉城轮廓和近岸物件由 `drowned-city` 批量构建，`tide-sky` 提供天光、潮面和共享水波。

[逆海](../model-showroom.html?study=tide&stage=exterior&view=undertow)沿用 `drowned-city` 的时间。天空着色器和 `tide-skyline.ts` 共用暗日方位和海岸起伏参数。前者计算涡云、天顶潮沫、暗日遮光与入海反光，后者沿倾斜岸线布置倒城，将桥拱、残塔和断梁合并为一份网格。楼群保留观察位置产生的视差，顶点着色器只将深度压入相机远端。陈列室相机退到模型外时，视差逐渐减到零。碎石通过实例绘制沿暗日前的浪脊漂移。两个新增网格随天幕显示和释放，不加入相机遮挡、操作判定或存档。

`tide-weather` 把风雨、海雾和烟囱蒸汽放在世界坐标中。它们与泵轮和炉火使用同一场景时钟，暂停时一起静止，不进入相机碰撞体或装置判定。`forge` 生成材质并按刚体合批。`optics` 使用 WebGL 2 的半浮点颜色与深度缓冲，在色调映射前合成接触阴影、远景散射和泛光。Three.js 直接在透明的 Phaser 画布下方显示，按 Phaser 画布边界、相机缩放和震动同步定位。Phaser 在 960 × 640 逻辑坐标中处理输入和装置读数。设备轮廓点和人物边界随三维视图投影，原有面板决定读数位置。退出时场景解绑输入并释放材质、几何体、纹理、渲染目标和独立上下文。存档不保存镜头或绘制对象。

## 三个第一人称裂隙的分派（2026-12-16）

`createR100ProductionRecipe` 在新出发时记录本次视角和生物表。晶化林床使用 `first-person-v2`，余烬脊使用 `first-person-v3`，破膜盆地使用 `first-person-v4`。恢复行程时，生成器校验已保存的配方并复用原版本。原本没有第一人称标记的旧局保留旧视角。选关名单只影响新出发。

`CrystalRuntime` 用正式地图提供的世界标识选择场景、交互物件、模型和光照。三处共用守灯人的双臂和提灯。场景只加载本地两个人形文件和一份动物文件。余烬脊的窑场由 `cinder/ridge.ts` 搭建，破膜盆地由 `basin/basin.ts` 搭建。二者复用第一人称行走、碰撞和战斗接口，按各自的世界和物种选择动作、材质、命中与群落表现。

盆地的 `fissures` 沿地形空洞的边界铺设暗水与壳缘。`raiseBasin` 以出生和撤离位置为参照悬挂两艘船。`basinLandmarks` 按现场翻找进度、取空状态和可见度控制蚌壳、蚌心与浮灯。`Haze` 在合成近景双手前使用 `basin/refraction.ts` 回读当前画面的颜色和深度，计算滩面倒影与透过悬海的光束。陈列室的 `surveyBasin` 复用整关生成器，另外设置观察相机。

## 晶化林床的第一人称场景（2026-12-14）

失声潮林仅接在晶化林床的第一人称运行时。地图生成器提供地面网格、岩体、空洞、林缘和出生位。表现层在独立的随机序列中添加造型，不写回地图、掉落表或游戏存档。

`forest.ts` 将阻挡岩面的三角形向内细分，保留原始边界。非阻挡地形压成不足 1.19 单位的低浮雕。岩缝、盐线、水洼和雨圈根据表面位置着色，细节随屏幕采样范围衰减。`inlay.ts` 提供斜切晶体及林床方向。岩脊上的每根晶体在长度的四分之一处穿过实际岩面顶点。使用同一几何切面的断纤、骨甲和植株分别随自己的附着面运动。

`nacre.ts` 生成分根、鳍枝、垂须和嵌晶。森林生成器根据空洞主壳的实际高度定位根尖，根部贴在回流上沿，给黑核让出空间。`ford.ts` 生成近岸蕨叶、页岩、石阶、不可翻找的浅脊和界外测潮遗迹。水尺、残拱和泵塔布置前按旋转后的包围盒检查岸线。`cloud-break.ts` 用世界方向绘制多层卷云与断月。`drift.ts` 将浮盐锚定在世界空间。步行时，只有已经离开近景的贴地小物按空间格停止绘制。群落、地标、树冠和碰撞不依赖这一步。

`models.ts` 在晶化林床入场时并行读取五份 GLB，检查所需骨骼、节点和动画。游戏与陈列室共用这些数据。实例各自复制骨架，几何和贴图可以共享。`humanoid.ts` 在实例化行者和祭司时只保留当前档的嵌晶，按位移和步幅推进步行，根据真实的威胁阶段混合待机、蓄势、出手和恢复动作。`animal-motion.ts` 为猎犬和织晶蛛计算支撑足与腿部转角，`fauna-inlay.ts` 把动物的嵌晶挂到对应的骨节。`colony-shell.ts` 和 `colonies.ts` 按宿主的有效地面格与体积密度表现六种群落。单个地块内的植株按绝对坐标疏密生长，摧毁相邻活核不会重排存活植株。三档污染只切换外观与既有部署，不额外生成敌人。

`src/systems/motion/rig.ts` 记录本帧要改动的骨骼，下一帧采样原动画前先复原，再按手足目标解算两节肢体和足底高度。净化点的 `keeper-motion.ts` 在有完整骨架时根据脚踝位置、位移、转角和坐姿调整重心与提灯。旧模型由 `keeper.ts` 直接驱动髋、膝、手臂和提灯。`BootScene` 并行加载 `public/haven/keeper-v3.glb`。`keeper-model.ts` 为净化点复制独立骨架。`keeper-playback.ts` 用真实步距推进持灯行走，用转速和起停进度采样上身，按休息状态播起坐。待机时依次混入举灯观察和疲惫动作。

`CrystalRuntime` 先更新近景双臂，再让 `crystal/keeper-shadow.ts` 读取右手握点、伸手进度和当前持物状态。它复用已解码的守灯人资源，在独立骨架上调用工坊共用的 `motion/keeper-combat.ts`，只向场景的日光阴影写入深度。战斗、翻找和死亡由关内状态驱动，工坊演练的独立时钟只在预览里使用。启动时优先请求守灯人模型。若传输中断，`crystal/admission.ts` 会在下次进入晶化林床时与双臂并行重试。角色模型不可用时保留近景双臂。离场时先移除投影，释放其骨架与材质，保留共享的模型资源。

`actors.ts` 为每个移动污染体建立一个 `CastMember`，记录出手轮次、命中来向和最后可见姿势。表现层帧数组会复用槽位，因此退场时保留的是姿势副本。战斗系统与工坊通过 `attack-clock.ts` 共用判定后 80 毫秒出手、240 毫秒恢复的时间划分。生物动作不回写实体坐标。群落消失时仅保留按视野裁剪的组织，碎裂的结束时间仍从真实死亡事件算起。

`gear-fibres.ts` 按落点选取断纤晶结的形态，调用方没有传入奖励信息。`equipment.ts` 和晶结读取同一份翻找进度。打断后回到原姿，搜尽后收起断口，压低主束。`tide-relics.ts` 和 `gear-beacon.ts` 让逆流水丝、绞盘、刻度轮随场景时间转动。搜寻和撤离的距离、遮挡、交互及结算均由原系统裁决。

空洞的三维涌动由 absences.ts 驱动。建场时根据地形边线预计算四组波的顶点位移，每组用正弦和余弦两套偏移量形成行波。每帧按 CrystalRuntime 的表现时间计算权重，Three.js 的颜色、深度和阴影绘制共用变形后的主体。悬空裂块单独扭动。近地碎屑由顶点着色器沿各自的轴线升降，生成时写入的实例矩阵保持不变。内层光纹沿观察射线取样。动画无需积分或额外存档，暂停停止推进，继续行程时从恢复的时间计算形状。

第一人称近景由 `equipment.ts` 的 `Hands` 在独立的深度缓冲中绘制。`gear-hand.ts` 从屈伸动画中采样左右各 15 根指骨，根据握点和肘部目标解算掌、前臂、肘褶和上臂。`hand-lamp.ts` 让提梁的接触线留在左手内，灯罩绕侧轴摆动。翻找时右手将持物放到画框下方才松手。打断时反向收手。战斗接触时右手与持物临时保持，提灯照常运动。晶化林床的 `CombatSystem` 按 `data/crystal-swings.csv` 的顺序及实际接续时间选择动作。每击开始时，`motion/attack-speed.ts` 结合 `data/crystal-attack-speed.csv` 和 `RiftScene` 提供的装备、成长倍率算出本击间隔。`tools/csv-codegen/generate.mjs` 将两项系数单独写入 `survival-data.ts`，不改变存档使用的武器定义和战斗配置签名。`CrystalStroke` 保留本击与前一击的间隔，供战斗系统和双臂按同一速度推进、衔接与恢复。战斗系统按模拟时间倒数冷却和命中停顿，按动作进度判定接触。工坊从同一套参数还原指定时刻。`tools/crystal/bake-swings.mjs` 从 `hand-motion.ts` 和正式骨架采样持物端点，生成 `src/generated/crystal-swings.ts`。`crystal-contact.ts` 将目标方位换算成轨迹上的接触时刻。战斗系统在该时刻暂停本次挥击，恢复后重查下一目标。场景只在同步伤害回调中记录冲量和接触斜率，供生物反应与碎晶显示使用。握拳与肘部一起走弧线，主要旋转由前臂承担。工坊用同一份轨迹和停顿时长重建任意帧。玩家死亡后模拟计时停止，`CrystalRuntime` 用场景时间在既有结算延迟内更新双臂、视野俯仰和灯光。世界镜头的基准眼高为 31.375，垂直视角为 69°，近景双臂使用 66° 镜头。战斗计时、视距和照明范围由原系统决定。见[模型与动作的复建方法](../tools/crystal/README.md)。

Actors 把死亡事件交给 fracture.ts。Fractures 按序号消费一次，复制死亡位置并根据物种生成碎片，使用同一个三维实例批次渲染。它独立于最近 32 条事件的滚动窗口，按模拟时间回收。碎片仅存在于当前场景，暂停时停止，重载时不从存档重建。

正式新局与续局通过冻结的 crystalView 字段分流。入口在生成工作线程返回地图后，调用 prepareCrystal 按需加载 Three.js 与 Blender 导出的模型，计算宿主目标、声源与物品来源。取消时移除待接入对象。没有此字段的存档继续使用原有表现路径。

生成工作线程在核心区部署通过后调用 `growCrystalSpace`。它从地形中分离外缘与内部空洞，把带正负号的距离数组和逐个空洞的轮廓随 `MasterWorld.crystalSpace` 传给主线程。正值表示走向林缘还剩的距离，负值表示已到外侧。v2 扩展地面后重新生成通行网格，v1 仅派生距离和轮廓。控制器按距离变化方向衰减外行分量，`forest.ts` 和 `absences.ts` 分别读取连续地表与立体空洞。恢复时同一种子与配方重建这些数据，无须保存每个顶点。

在带有 crystalFamily 的新配方中，工作线程调用 populateCrystal，按原有出生点和宿主编号生成 crystalPopulation。地面 AI 读取替换后的基体。ContaminationHostSystem 每步检查活核覆盖格与漂移雾区，把候选接触交给 CrystalExposure 统一结算。宿主存档保存生效编号与下一次伤害前的剩余时间，玩家存档保存速度倍率。Colonies 使用宿主提供的格与实时密度绘制表面和局部体积，Affliction 从生效行读取 HUD、屏幕着色和接触声音。两者不向模拟写入伤害。

RiftScene 仍负责唯一的模拟、库存、伤害与存档。CrystalControls 将鼠标及方向键意图交给 Player。物理步结束后，场景把已提交的角色、战斗、搜取和工具状态传给 CrystalRuntime。Three.js 使用透视相机绘制世界，Haze 读取世界颜色和深度来合成远景。它从深度还原眼睛到各个表面的距离，以当前有效视距和林缘压力确定失焦强度。它将远景的颜色乘以失焦权重再缩小，保留权重供采样后归一化，避免近处发亮物体晕染远景。两层雾按世界坐标采样，沿视线折射远景。Haze 将线性颜色交给 PixelFilm 的合成缓冲，近景手臂和提灯写入同一颜色缓冲。PixelFilm 区分两台相机的深度，按有效视距淡出失焦区域的轮廓，避免重绘远处剪影。销毁场景时一并释放中间纹理和着色器。此过程只使用当前帧。

reveal.ts 接收模拟层已计算的可见度，用固定的像素覆盖图案在雾中逐步显露实体，并保留可见表面的深度。遮挡归零时立刻关掉模型、光晕与附带灯光，续局首帧直接采用实际值。画面与原有读数共用 #dom-ui-root 的固定缩放，画布不拦截鼠标，Phaser 主相机停绘。退出释放输入监听、音频、材质、缓冲区和 WebGL 上下文。水平角沿用 Player 存档，俯仰角保存在世界表现状态。旧局继续读原协议。

模型源脚本为 tools/crystal/export.py，输出 public/crystal/remnants.glb。Blender 为每种人形和动物分别计算凹陷处的遮蔽，写入顶点颜色 COLOR_0。patina.ts 根据关节局部坐标计算壳层裂痕、潮湿反光与纤维纹理，角色转身或攻击时纹理随关节移动。树冠的二级枝条与地平线使用独立随机序列，地形碰撞和搜取位置仍取自生成器。关卡生成、模型结构与配方隔离可用 npm run check:crystal 验证。

## 六维同化规则与新档底座（2026-10-24，B1）

`systems/assimilation-family/{types,contract,control,rules}.ts`负责固定精度向量、来源质量校验、永久等级/临时单槽控制、同源/异源统一投影及增长/疗愈纯变化。`csv-codegen/assimilation-family.mjs`生成独立候选参数，包含全库家族映射；不切换现行参数。GameState显式初始化候选新档后持有深冻结向量，总A只读派生，旧标量写入禁止。SaveManager的physiologyVersion:2沿现有原子事务保存，不另建存储后端，不做旧档转换。

正常开局仍persistent-v1；B1候选净化点保存/冷载已检验，在途整帧由B3绑定，未绑定时拒绝误存。UI/疗愈完整周期、3＋1发牌归B2，实际消费者归B3，学习与装备供给归B4。美术现有样件保留，当前主线不扩产。[限定QA](qa/assimilation-family-core-2026-10-24.md)。

## 六族同化灰材构型样件（2026-10-24，F054/F039，离线）

`tools/assimilation-gray-bodies/model.ts` 用现有 `Model` 表达六族实体、空腔与支撑，保留身体/工具/灯座/载物部的独立对象ID及作者空间功能锚点。`export.mjs` 复用Last Light相机和几何栅格，统一从几何法线与AO生成灰材、纯身体剪影、法线及深度；相同几何以Rift 0.8倍率另栅格一张尺度参照。灰材不读取材料纹理或自发光，轮廓差异不能由换色伪造。

产物仅写入 `docs/art/previews/assimilation-gray-bodies/`；没有新增场景入口、运行时依赖、存档或机制状态。当前锚点是制作输入，尚未通过全向动作、挥击相位及正式碰撞合同。导出耗时只计离线制作，不冒充Worker局部更新或GPU预算；后续动态表示须按[美术正文](art/assimilation-appearance-study.md#six-family-body-design)独立验证。[本批QA](qa/assimilation-gray-bodies-2026-10-24.md)记录实际范围。

## 连续吞光的正式视野（2026-10-20，F007/F012/F054）

用户已认可连续侵蚀样片并授权接入。`RiftScene.syncVisionState()`在首次可见帧及正常更新中统一绑定真实污染、持久同化和A人物肩灯；仅三开放原生世界的`persistent-v1`使用`light-eater`，旧150协议仍用legacy。显式DEV投影可覆盖，自动时间线和无伤仍只属于样片。

`vision-light-eater.ts`共用已认可的吸收、吞光反应、冷信号与接收光函数。正式暖灯半径由`getAssimilationModulators(P,0)`计算，可辨范围由`getAssimilationModulators(P,A)`计算；P/A不再重复乘入半径。Host、工具及防御副作用独立合成，光学查询、遮罩和真实地表灯共同消费倍率；LOS仍以VOID为遮挡源。共享灯的原始半径/强度由场景持有，切换模式或退出时恢复。普通实体不因此成为战术黑墙。

恢复条件增加可选`visionMultiplier`，缺省为1，保存本趟防御能力造成的视距变化，避免新路径冷续丢失；不从HUD文字重建机制。原污染/同化/疗愈/敌意参数及保存事务保持。实际验证范围归[正式接入QA](qa/light-eater-production-2026-10-20.md)；下节为开发对照的形成记录。

## Rift视野美术样片（2026-10-19至20，历史开发对照）

`dev/rift-vision-study.ts`通过既有内存gym载入三开放世界；`RiftDevFixture.readVisionPreview`只在DEV投影受控P/A。`VisibilitySystem`默认legacy，显式perceptual使用`vision-perception.ts`的2世界像素透射／缓慢污染场；范围及LOS几何缓存与动画绘制分开，原mask仍供角色revealBody使用。新canvas纹理按需分配、随VisibilitySystem销毁，静止污染以20Hz刷新、移动即时重建。不另建地表渲染器、不修改肩灯或生产默认；正式规则与验证范围见[视野spec](specs/system-movement-vision.md)及[三阶段任务](tasks/rift-experience-polish-2026-10-19.md)。

2026-10-20独立美术打版入口为`dev/rift-light-eater-study.ts`／`docs/art/previews/rift-light-eater-study/`。它显式传DEV `visionArtStudy:true`及`readVisionPreview`，使用内存存档并开启既有无伤观察。`light-eater`模式由`vision-light-eater.ts`统一采样连贯肩灯、吞光与同化冷信号；新模式的查询不再沿用旧锥形范围，LOS admission独立缓存，P/A与动画只重画像素透射层。正式默认仍legacy，未给正常菜单加入口。样片实际肩灯半径随P调整，切回旧模式和销毁时恢复；暂停冻结光学时钟与参数过渡。新入口与老样片分开，后者是已否决方向的历史对照。本轮仅验证美术可行性，不把新光学半径当正式平衡参数。

同日连续侵蚀打磨：`lightEaterReceivedLight(P)`同时驱动DEV原生肩灯的接收强度，场景保存原强度及半径，换灯、切旧模式和销毁均恢复。光学厚度贯穿近/中/远区，冷辨认不设外圈启用门；只在冷信号超过暖光时冷染。观察台用同一公式进行62秒平滑往返，手动输入停止自动时间线，暂停/隐藏时不推进。此演示时间线仅为美术检查，不是正式污染/同化进程。


## 持久同化与疗愈事务（2026-10-19，DEC-221）

`data/assimilation.csv` → `tools/csv-codegen/assimilation.mjs` → `generated/assimilation-data.ts` 单向提供策划参数；`systems/assimilation-system.ts` 只派生速率、视距、感知距离及疗愈值，不持有第二份状态。`GameState`拥有长期同化及疗愈周期计数，`ChaosSystem`只在新出发冻结的`persistent-v1`协议中投影/推进它；旧在途无标记则保持150混乱规则。新协议内部按满污染时刻与临时减缓到期分段积分，暂停不推进。RiftScene把共同投影交给原视野、速度与AI感知来源；不改变VOID、Host伤害和CHASE反击。

`managers/healing-cycle.ts`负责培养藏的一次疗愈事务：资格检查→当前潮汐正常预算的强制冲击→供奉/潮汐和真实成长经历→负向稳定度事实→部分降低同化→下一预告→完整保存。疗愈用独立`healing:<sequence>`身份，不伪造run、不消费出击工具趟数，也不授予成功归返或正稳定度。原`ImpactSystem`和`ContaminantSystem`仍分别拥有伤害/预告及供奉生命周期。

`SaveManager`将`physiologyVersion:1`、同化和疗愈周期纳入整帧/世界候选；只有三字段全缺才是合法旧基地档。新协议缺字段或在途内外同化不一致拒绝加载，不静默清零。写入失败冻结候选和操作，重试同一bytes而不重冲击；净化点retry期间Esc也不能穿透到系统菜单。GrowthPanel仅预览与发出一次疗愈动作，ImpactResultPanel展示真实周期结果。规则唯一正文为[同化与疗愈](specs/system-assimilation-healing.md)，实际检查范围见[QA](qa/assimilation-healing-2026-10-19.md)。

## 世界构型与怪物材料的正式接线（2026-10-16）

`data/enemy-world-materials.csv` → `tools/enemy-world-pilot/codegen.mjs` → `generated/enemy-world-materials.ts` 定义共享纤维／张膜语法，`entities/form-renderers/d/world-adaptation.ts` 合并世界已有色板。颜色不由每世界单独编写。`r100-package.ts` 在新出发配方中显式冻结两试点世界的完整 `enemyMaterial` 与版本，`world-runtime.ts` 只消费该冻结值，仅向 `human_remnant`／`fungal_mat` 转交；旧局和其它基体没有适配参数，保持原表现。

`data/rift-native-enemy-deployment.csv` → `tools/enemy-world-pilot/codegen-deployment.mjs` → `generated/r100-enemy-deployment.ts` 定义两世界三档的真实类人／菌毯投放，`native-enemy-deployment.ts` 校验合法形式。完整 `enemyDeployment` 与来源摘要一并进入配方身份。`r100-expedition.ts` 在巡路测量前选择真实类人，`r100-pollution.ts` 在形体／支撑烘焙前选择真实菌毯；`MasterWorld` 持有冻结合同。沿用对应原生类型行为及每档职责／数量，包含菌毯群落与核额度，不能以仅渲染换皮代替实际投放。

`human-model.ts` 在原骨架与动作锚上生成材料组织；`model-visual.ts` 缓存原始材质及逐像素位置／法向，当前姿态受光在副本上计算，避免重复乘暗。`paint-genome/world-material.ts` 只改组织与材质，不修改真实部署所确定的 alpha、危险格、支撑和 Host 生命周期。`RiftScene.attachSchemeD` 对真实 AI／Host 使用同一配方，通过惰性桥连接随后创建的 `MasterPresentation.worldMaterialLighting`；每帧姿态烘焙前同步当前肩灯。桥读取真实活动灯列表与世界高度，不生成演示灯。

`systems/r100-world/material-lighting.ts` 与地表使用相同的高度遮挡、8px VOID 光路和禁止穿角规则；第一盏肩灯遵守地表已有例外。FOV 独立控制角色／漆面 alpha，普通实体遮受光不成为战术黑墙。CPU 材料仍不覆盖地表 shader 的 specular／emission；不能将同场受光声称为全部 shader 数学等价。`tools/enemy-world-pilot/check-runtime.ts` 核冻结参数、动态光、VOID、真实视野裁切及资源释放；普通出发／冷续证据归本轮 QA。

`data/rift-native-construction-production.csv` 是四图正式注册开关，`tools/native-spatial/codegen-construction.mjs` 单向生成 `generated/r100-native-construction.ts`。`native-construction-recipe.ts` 将完整作者 CSV、断缘输入和源身份冻结到 r13 配方，`native-construction-generation.ts` 直接构造并测量真实几何；`r100-production-map.ts` 复用该几何进行最多8次内容尝试，保留实际配额、Host、未知撤离及完整路线验证。前7次请求seed派生，最后一次按请求seed从冻结认证库选择；`rift-native-construction-content-seeds.csv` 每世界／档至少2个不同出口的有效内容seed及输入身份，由离线完整生成认证，运行时仍重验全部路线门。输入变更使证书失效，整次生成仍60秒截止。`sourceGrade=medium` 固定本批已认可物理实例和完整assembly：出发时复制中档实例、保留所选污染档的气氛定义，assembly冻结为跨档使用；不会在冷续时读取现行世界库换主体。新地图的显式栅格预算为8M。未注册世界与旧存档继续沿独立 r11 执行器，不能读当前作者表重建旧局。实际准入状态与限制由注册开关和本轮 QA 共同记录，模块存在不等于已启用。

DEV `enemy-world-pilot.html` 保留为受控视觉回归入口，调用共享 baker／地表渲染；其固定灯、去雾巡演不作为正式 AI、Host 战斗或保存恢复证据。此前两关样片已获用户认可，本轮授权接入不替代正常视野下的最终体验判断。

## DEC-ARCH-021：R100 角色遮挡查询的场景内缓存（2026-10-09）

`src/systems/r100-world/actor-occlusion-field.ts` 由 `MasterPresentation` 独占：建场时按世界整数像素保存原 `roleAt` 为 solid 的 Float32 高度，其余为负无穷。`presentation.ts` 仍按每帧角色边界、脚点和原高度阈值生成相同遮挡条带；原角色缓存键、退役清理和遮挡语义保持。每行另建16px块最大高度索引，仅当整块最大高度严格低于原阈值时跳过逐像素比较，可能遮挡的块仍逐像素输出同一合并条带；不改变刷新频率、角色显隐或缓存键。2304×1792的额外索引为1,032,192字节，destroy同时释放两个数组。新世界与冷续建场各建一份，表现销毁时释放，不跨场景共享；不缓存视野、Host、AI、角色位置，也不写入存档或生成身份。

这项实现优化对应 I14 的性能问题 R100-P48。缓存增加按地图像素面积计算的 CPU 内存，构建成本、冷续首帧和销毁回落须分别验证；不将 Node 基准或像素等价当作浏览器性能通过。未新增玩法规则或调整画法，地图和移动规格继续为机制正文，实际范围见 [I14 QA](qa/rift-r100-i14.md)。

## 世界来源对应的翻找残骸（2026-10-03）

`data/rift-search-remains.csv` → `generate-search-remains.mjs` → `generated/rift-search-remains.ts` 定义世界来源对应的形制，纯像素生成器 `generation/world-study/search-remains.ts` 用当前WorldProfile色槽或已有材料原图绘制小型断裂残体。`systems/world-search-presentation.ts` 通过已有 `LootSearchCreateConfig.createVisual` 接入正式Rift、world-play及R100母版；Rift Gym复用正式入口。旧fragment身份和搜刮状态协议不变，独立场景的显式工厂仍优先。

`loot-search-presentation.ts` 只新增可替换外壳纹理接口，共用原翻找／揭晓表现。新纹理按来源、形制及最终像素指纹隔离；每个可视对象持有引用，最后一个销毁或场景关闭时释放。旧揭晓小纹理共用；销毁先取消对应Tween，重复清理幂等。未新增游戏HUD、按钮或UI样式。

翻找物显著性增量：`search-remains-ambient.ts` 从已有物体像素生成最多15个像素的局部受光覆盖，普通alpha混合，不注册灯或放大轮廓。每物件1个反光Image＋至多2个碎屑Rectangle；模拟delta驱动、不新建每帧Tween，跟随FOV、翻找与揭晓生命周期，并尊重系统减动。反光纹理与主体共用租约释放；旧碎片专用外观不强加新动效。

## 世界环境残骸接入（2026-10-12）

`data/rift-search-sites.csv` → `generated/r100-search-sites.ts` 冻结显式注册世界的来源策略；`search-site-types.ts` 定义 `R100SearchSitePolicy` / `R100SearchSitePlacement`。`search-site-placement.ts` 的 `SearchSitePlanner` 只在原合法候选中附加有上限的环境评分，`validateSearchSites` 核一节点一来源、真实三角形/材料与VOID视线。策略进入 `recipe.searchSitePolicy` 和身份，静态来源进入 `native.searchSites`；注册世界新出发为修订10，未注册项仍为8，历史1–9按封存执行器恢复。`legacy-r100-v8` 由固定 `7c744d3d` 的完整oracle派生无可变import恢复闭包，基线与投影合同见[专项QA](qa/pickup-grounding-2026-10-12.md)。

`r100-world/search-site-shapes.ts` 生成六材低矮几何；`search-site-bake.ts` 在Worker准备翻前/翻后四通道局部patch。`search-site-patches.ts` 校验身份、尺寸、不相交运输矩形和VOID裁切并组合初始态，`surface-preparation.ts` 传纯typed arrays；准备缓存身份包含来源描述摘要。`surface-renderer.ts` 持有两态buffer，`setSearchSiteCollected` 仅在状态变化时四次 `texSubImage2D`，`destroy` 释放；不新建GL上下文、不逐帧烘焙或上传。材料主体沿原地表shader接受实际灯场、遮挡与视野。

`MasterPresentation.afterUpdate` 在draw前以已有 `frame.piles` 的id/collected同步，续局首帧同样先同步；`RiftScene` 仅对 `native.searchSites` 启用 `createGroundedWorldSearchVisual`，无旧sprite主体或独立计时反光，只复用原翻动与揭晓粒子。`LootSearchSystem` API、存档collected和奖励事务保持。已揭晓掉落物仍沿F023。该接入记录不代表用户视觉终验；全108世界推广已获用户授权，逐批验证范围归专项QA。

2026-10-20低档补给：`rift-low-expedition.csv`及独立`rift-low-expedition-content-seeds.csv`经`tools/world-study/codegen-low-expedition.mjs`生成低档覆盖。仅三开放世界的新low工厂冻结6薪柴/2污染物与safe节点`allowWeapon:false`；两近程点不可被首次或随机武器替换。旧冻结配方缺字段时沿原规则；通用构型认证工具按基底内容输入验证，不能用现行低档覆盖改写中重证书。

低档紧凑构型由`data/rift-native-construction-low.csv`注册独立作者CSV、岸线、规划面积、主体倍率和宽区占比，经`tools/native-spatial/codegen-low-construction.mjs`生成。新low工厂冻结实际作者文本及最终`nativeSpatial`；内容认证身份包含这些输入。源`sourceGrade:medium`仍表示母体模型来源，不表示低档必须保留中档地床。旧局恢复直接消费已保存配方，不重新应用当前注册表。保持逻辑画布尺寸，收小实际可探索地面；不缩放20px身体和48px宽区半径，不在运行时补图或搜索轮廓。小图仍通过同一完整内容、遮蔽和撤离规则；宽区占比的低档校准、实际路线质量及验证范围见专项QA。

## R100 工程前置：正式出击与冷续局的异步准备

`PurificationScene.prepareRiftDeparture` → `managers/rift-recovery.ts` → `generation/rift-generation-client.ts` → 专用 `rift-generation-worker.ts`。主线程先固定一次配方，Worker 的 `rift-generation-execute.ts` 使用原冻结执行器生成并计算身份；`rift-generation-identity.ts` 是两端共用的纯签名算法。执行器/协议不依赖 Phaser、SaveManager 或其他有副作用的会话单例。每次请求独占 Worker，request id 拒绝旧响应，60秒硬截止；成功、取消、错误和消息反序列化失败均清计时器/监听并 terminate。

`rift-generation-protocol.ts`声明传输DTO：普通对象与typed array通过结构化克隆；`walkableMask`发为null，主线程用原tileMap重建TileGrid方法。接收端重算身份/签名，合法且请求仍有效才注册layout/world关联；layout缓存仍至多4条，末次准备分段指标只保留1份。没有把整个带Phaser/存档的恢复manager搬进Worker，也没有通过Promise包装同步生成假装离线程。

生成和表面准备的两个client共用`utils/worker-request.ts`。Worker收到逻辑请求后先发同id的`started`，再调用原纯执行函数。仅未确认任务开始的首个Worker错误可在120ms后创建一个替代Worker；请求及输入复用、无输入transfer，两个尝试共享原截止。旧Worker先脱钩再terminate，Worker引用和尝试编号共同拒迟到事件；abort同时覆盖重试延迟。克隆/传输、构造、明确计算错误及确认后的错误不重试。原浏览器错误不被隐藏，最终失败可保留`workerStartupFailure`诊断字段。没有新增存档字段、修改纯生成/烘焙、重新选种或在client内提交出击。

`prepareProceduralDeparture`返回准备身份，不消费库存。场景保存等待前的库存/cycle/修正与存档字节，成功后复核未变，再在`withPreparedProceduralRecovery`作用域内执行原出发事务。失败写入保留原候选和既有retry，不撤销或重开该趟。`session.loadExpedition`是首页与暂停菜单共用的Promise入口：`captureLoadSnapshot`只读包 → 按原identity预热 → 同步复核raw → prepared-only作用域内`load(undefined, snapshot)`；SaveManager入口本身也比较raw，未知/改变的快照不hydrate。

prepared-only作用域要求完整配方键缓存和身份吻合，任何miss/外来身份都抛错。`RiftScene.create`在真正建场帧再包住layout/world恢复，避免准备与场景启动之间的逐出重新引发主线程生成。同步create/restore仍用于离线工具；没有正式recovery身份的`import.meta.env.DEV`直入（`#rift`、pollution-review）和显式DEV fixture保留开发路径，有正式身份的恢复不能落入此例外。

净化点出发等待由暂停菜单的独立preparation模式承载，根为`#dom-ui-root`：真实layout/surface阶段逐行显示「临行」自语，最后一句复用既有出发过场；仅保留取消。场景模拟保持暂停，游戏PRE_RENDER只投影`updateChamberVisuals`的环境时钟；关闭/取消/销毁释放该监听。冷载入仍复用首页或记录菜单。会话载入互斥，等待期间新建拒绝；Scene/DOM各自保存controller所有权。取消、blur、SHUTDOWN及直接DESTROY终止请求；直接销毁可能已经清空ScenePlugin.manager，净化点先置退出标志并discard等待菜单，首页SHUTDOWN/DESTROY共用幂等release，迟到Promise与图片decode不能resume或重绘。非取消准备失败仍保留现有显式弃局救援，但必须是相同存档快照且基地/库存合法。机制唯一正文见[统一库存第7节](specs/system-field-inventory.md#7-死亡撤离与中断恢复)。

该改动不新增存档schema、正式世界或污染分级UI，不把I02母版推广，也不宣称I03完成。Worker迁移不等于总生成时长或建场性能合格；接收/重建/身份复核、完整准入的Host清单与AI配置、表面预烤及首次纹理提交仍按主线程阶段分别审核。新增`check-async-entry`、`check-async-destroy`、`check-generation-worker`进入既有恢复总检查，程序测试、真实浏览器与美术/性能门分别记录。

## R100 I03–I06：冻结的原生世界包与正式表现

`data/rift-native-worlds.csv` 和 `data/rift-expedition-grades.csv` 经各自编译器生成世界定义及低／中／重内容预算。`r100-package.ts` 固定 v3 的请求种子、世界定义、污染曲线、搜取预算、算法修订和实际材料依赖；随机选择只读启用条目，Gym 可显式打开未获资格的候选。旧 V1/V2 继续走原冻结执行器，不把新包伪装成旧版本。

`r100-production-map.ts` → `r100-master-world.ts` / `r100-pollution.ts` → `r100-expedition.ts`：先建立原生几何、8px 身体支持与独立观察/攻击权限，再布置真实 32px Host、敌人及搜取内容。20px 身体全幅寻路；搜取成本遍历 48px 范围内可达且有视线的实际站位，计入出生→站位→撤离相对直接撤离的额外距离。失败最多 8 次，保持同一世界、污染档和冻结配置。`r100-native-data.ts` 只传纯数据及 typed array；主线程按同一布局恢复查询方法。

`native-body-collision.ts` 为正式v3角色提供独立于保守导航格的20×20身体查询：所有solid同源XY三角形参与连续扫掠，VOID仍用原8px支撑，浮雕不擦除实体。静态三角AABB按64px桶构建CSR索引；查询完整身体或整段扫掠AABB，以复用bitset去重后按原三角顺序执行原SAT，保留同距法线、豁免、SEPARATION与4轮滑动。索引与布局沿原WeakMap生命周期释放，不写入存档；本轮实测额外常驻最大338,348字节。WASD、敌人推挤后的校正、工具扫掠与存档准入共用该查询；不改变旧v1/v2、生成器保守寻路或Host的32px投放。斜面接触保留切向运动；技能Body.reset后同步offset与前帧坐标，不能留下同帧身体偏移。详细契约归[移动规格](specs/system-movement-vision.md#r100-v3--实体足边与完整身体2026-10-04)。

当前新出发使用 v3（已注册环境残骸为 `algorithmRevision: 10`，未注册项为8）与内容定义 version 2；新碎片桥用于显式注册世界，独立作者批次逐项扩展，见下方[矩形碎片生产桥](#rectangle-fragment-production)。新增形体与选择合同见“I07—I09”，原材料与构造合同见“R100 世界区分度 · 修订4”；以下保留早期修订的巡路与恢复合同。`legacy-r100-v2/executor.js` 从 a089bf7 封存完整 50 项依赖闭包（无可变 import），统一保护原修订 1／2 的几何、部署和校验；`freeze-native-r100-revision2.mjs` 可从固定提交逐字重建，旧记录按保存修订分派，不使用当前世界 CSV。修订 2 不把选不到巡路的敌人降成原地守点，而是在出生候选阶段核验完整往返路线。`r100-patrol-windows.ts` 以生产速度、到点距离、停顿与转向合同检查未警觉巡路，在每个非安全区节点保留至少 2.4 秒的干燥全身体站位观察窗口。它是生成准入筛选，不模拟真实玩家接近、96px 翻找噪声、追踪或战斗；实际搜撤另验。新修订初始朝向保留六位小数，避免 `atan2` 末位差异进入恢复身份；旧修订不改数据或签名。原 v3 的跨运行时差异继续单独记录，不能用放宽比较修补。

`systems/r100-world-presentation.ts` 持有正式表现准备，DEV 母版只保留兼容导出。`surface-preparation-client.ts` / `surface-preparation-worker.ts` 是专用可终止准备 Worker：接收已准入的原生数据及共享解码像素，执行地表、材质光照、侵蚀字段和 `surface-bake.ts` 的四张 RGBA 烘焙，以 transferable 返回。等待期间提前创建并上传 WebGL 材质接收器；`MasterPresentation` 建场消费一次，正式路径缺准备时抛错，绝不临时同步补烤。异步取消、迟到响应、替换与两份上限的 LRU 均释放未消费的 GPU 资源；已消费资源由场景销毁。准备身份包含包身份、实际种子、构造 ID 和尺寸，源图片像素缓存与一次性 GPU 资源分离。

同一表面 Worker 还输出 `prepared-gameplay.ts` 的小型派生事实：真实 Host 目标顺序／核数、发光源像素位置、搜取来源区域。`rift-host-manifest.ts` 抽取原准入纯函数，复用该 Worker 已烤的占漆场，不再在首帧保存时完整重烤。返回端核对 Host 清单与发光源选择；事实按实际 layout 弱引用和包／种子身份注册。正式异步 v3 一旦缺少准备或身份不符必须拒绝，旧版本和离线同步准入保留原计算。未消费 GPU 与 CPU 事实共同取消／释放，已消费运行时保留准入事实；旧所有者不能清掉后来的同键准备。RiftScene 使用已准备来源区域，MasterPresentation 使用已准备 sourceCells，原掉落和画面算法均不变。

`systems/rift-staged-entry.ts` 将原生建场依赖顺序保留在单个 generator 中，以 requestAnimationFrame 后的新任务逐段推进。场景构造期间 camera 不显示半成品、Scene Time 与 Arcade 暂停；update/postUpdate 不执行玩法。取消和直接销毁清理待执行回调与部分资源，迟到回调不能再推进。Gym 不再把 CREATE 事件当成可玩就绪，而等完整画面和交控之后才启用操作。

`systems/rift-entry-frame-fence.ts` 管理正式原生场景的真实帧边界：最后建场段标记 finishConstruction 后，下一实际 engine frame 绘制完整的零时长画面并提交首个完整 checkpoint，收到该帧 `POST_RENDER` 后才交还玩法。它不使用固定毫秒假装渲染完成，不修改冷续的速度、输入向量、攻击进度或物理余量。准备期间的 pagehide 保留已持久化的出发／旧 checkpoint；提前请求暂停排到首次完整存档之后。绘制失败、保存失败、隐藏、取消、shutdown 和直接 destroy 不得放行；所拥有的暂停及渲染 listener 必须成对释放。显式 DEV 入场演出沿用其原时长合同。

失焦保护由 `RiftScene` 生命周期持有：blur/hidden共用系统菜单入口，自动请求绕过背包/菜单关闭防抖；原生建场与保存失败保留待处理标记，完整帧后兑现。退出成对解除监听。`main.ts` 不再暂停所有场景或创建独立失焦遮罩；净化点失焦保持现有交互，出发准备仍取消并关闭准备菜单。`pauseMenu` 统一暂停/恢复模拟及音频，并清键与消费关闭输入。

`systems/native-rift-body-recovery.ts` 是原生 v3 保存的身体坐标兼容边界。manager 在完整状态与库存校验后、Scene 在真正恢复玩家前调用同一纯函数。新世界状态写 `bodyGeometryVersion=1`；缺标记时仅允许已实测的旧 active paid catalog dash 省略 6px offset，且必须满足技能插值、锁输入和实际完整身体支持。它只返回身体位置副本，不重写保存或重放技能；v1/v2 沿原恢复分支。

场景创建中途失败时，`RiftScene.onShutdown` 调用表现包装器的 `disposeUnconsumed`。包装器捕获具体的准备对象，按引用释放；旧场景的延迟清理不能删除同一包／种子的下一次准备，已交给运行时的纹理也不受该清理影响。

`check-r100-library.ts` 以冻结 esbuild 执行器、隔离 Worker 和每例 60 秒截止跑固定批次，保留每个种子与重试过程；内容准入、Host 状态冷恢复及真正 transfer 重建均逐例执行。独立保留种子先提交 SHA-256，再在执行器冻结后揭示。`codegen-r100-packages.mjs --qualification` 输出既有包的每世界依赖收据：精确三档数据、实际材料及 SHA-256 代码依赖；不另建资格目录。运行、视觉、自然出行和完成状态仍由现有 R100 看板掌握，CPU 检查不授予美术资格。

## R100 I02：原生实体母版（DEV 制作中）

2026-10-03边界复修：作者`solid/relief`显式驱动`NativeVolumeSpec.blocking`，仅阻挡折板补低端真实厚度与短断面，原XY外足和保守碰撞格不变。`MasterSurfaceRenderer`区分有表面与阻挡实体，本地UV表达阻挡材料；不再统一提亮其边缘。`check-master-solid-foot.ts`保护投影、接地、法线、发光面和旧relief；原生多向接近证据独立于数值检查。

2026-10-03用户否决I01/I02后再次整改：`surface-fields.ts`沿真实物体断面生成灰绿侵蚀与实体完整边沿，显式吞光区保留黑内核；不以多贴污斑或提高全图亮度替代。`pollution.ts`复用原生占漆烘焙、32px Host部署及接触范围，物理地面仍8px；局部光通过 `readPollutionSources` 读取活体位置/存在状态，不维护独立生命周期。`RiftDevFixture.hostTileMap`仅供Host支持，`pollutionGrade`进入共享ChaosSystem的模拟时间曲线。Scene每帧组合占空视野倍率与混乱倍率，避免污染读数未跨显示阈值时视野不响应。新增数值与投放来源仍是CSV；正式等级选择、风险收益闭环未在本轮推广。

`rift-r100-masters.html` → `dev/rift-r100-masters/` 复用 `createRiftGymRuntime` 与正式 `RiftScene`。Gym 接口额外接受作者 `GeneratedRiftLayout` 和限定 fixture 覆盖；只有真实 `WorldProductionMap` 才注入 `productionWorld`，作者小场景不伪装正式生成准入。CSV 描述三种构造、三级配置与观察落点，生成模块由编译工具产出。

`native-volume-geometry.ts` 生成真XY顶视可见面、逐三角形法向、材质区和高度。`native-volume-raster.ts` 编译静态像素字段；高度只服务形体和受光，不授予吞光资格。CSV显式 `relief/solid` 与独立 `erosion`：8px物理网格含solid与侵蚀，观察网格仅侵蚀/缺失地面，攻击网格另阻挡solid。DEV `createCombatGrid` 分离观察与攻击，正式默认不变。部署在最终20px身体连通后进行。

`master-ground-field.ts` 先烤连续基材与成因分区，输出底色、浅高度、法向、粗糙度、AO；`MasterSurfaceRenderer` 将地表和同源实体字段交给WebGL2。构造贴地部分继承基床，GPU按肩灯和局部污染源实时着色，独立侵蚀DDA阻断光传播。4份RGBA输入、1份离屏目标和1份Phaser纹理副本计入显式GPU估算；驱动开销另列。字段烤好并上传后不在每帧分配或重扫全图。初始化失败/销毁释放context，context丢失显式报告。

`rift-master-materials.csv` → 材料编译器 → `generated-materials.ts` 声明三族各自的地面与实体绘制来源，实体表皮／断面区域、粗糙度及各自倍率由CSV编译。`painted-material.ts` 异步准备512像素母片，有界缓存三族六图（6MiB）；同族成对加载，任一失败即拒绝准备且可重试，并发复用同一请求。只有solid用独立实体图与几何大面法线，地面和浅起伏继续用原图；纹理色不生成法线。详见[材质分工](art/rift-r100-material-separation.md)。`build` 用序列token拒绝过期成功和过期错误。材料色映射不从亮度生成碰撞或高度；几何法向、浅起伏、粗糙度、接触暗部保持独立来源。原图与制作记录在 `public/assets/r100-materials/`。

`MasterMaterialAudio` 消费与材质压力相同的有效时间，复用现有环境摩擦/阻力音源。至多两个低优先级声部，最近真实接点提供距离与声像；静默、减动、销毁及时间跳变不补播历史。没有把装饰相位接成伤害、搜取或奖励反馈。声音行为检查与实际审听分别记录。

所有像素放回原生fog之下；本入口不调用 `revealProjectedTerrain`、不以高度场自阴影修改有限可见性。`materialLighting` 仅停用旧ADD平光贴图，肩灯由新材质接收，不影响范围、朝向、混乱或AI观察。player与enemies按实际显示包围盒及solid角色裁前景，可走浮雕不裁人物，武器不再被旧48px固定遮罩截断。

`PlayerConfig.readMovementInput` 只接受DEV巡查意图，真实键盘优先；`MasterPatrol` 在最终身体网格找路线，移动、加速、碰撞、动画仍归Player。作者小场景不计入108世界或324等级资格；I02实际美术和运行证据归[任务](tasks/rift-r100-i02.md)、[独立美术记录](art/rift-r100-i02-review.md)及[QA](qa/rift-r100-i02.md)。

## 裂隙空间推广 · 修订7（DEC-197）

`r100-spatial-world.ts`读取冻结`spatialPolicy`，输出2304×1792真实地面/VOID及实体几何。首批裂台/苍帆/余烬新增`authored-sectors`组织，通过四份sector CSV分配世界独立布局、切口和出生候选；仅新配方选表改变，旧保存的organization和全部policy值不读取今日映射。剩余105世界布局值不变：19通用、84完整仿射、2特殊。完整仿射仍由`authored-groups`冻结，重编组允许逐件布置但保留源role和构造。离线Python精确并集将旧整组岸和新sector cuts写入`authored-erosion.csv`，生成代码不依赖Python。所有placement/cut/anchor仍参加保存身份。

裂台最终两深切岸壁实测18,408三角（旧11,992），owner mesh typed buffers为2,032,690字节，较旧净增705,760字节。大图岸壁拒绝阈值由16,384增至20,480，小图2,048保持；8px支持、细分、顶点/三角顺序、UV与实际生成算法不变，已准入旧图输出不变。此资源预算调整需新地图实际运行测量，不继承旧预算通过。

`spatial-extraction-selection.ts` 在完整身体八向图上按路程层、空间区、种子选唯一撤离；DEV原型仅重导出同一选择器。临时地形只用于求真实撤离候选，最终master以该点重建Host/内容与诊断，不把旧出生附近的部署坐标搬过来。`r100-spatial-deployment.ts` 校验冻结搜取路程与Host分布边界；新图巡逻窗口站位另需出生连通分量支持，未传策略的旧母版保持原行为。

组织材质的本体UV与附加岸壁world UV有显式边界。mesh记录岸壁起始顶点/三角，raster每像素一bit标明最终获胜的岸壁面；本体独立fit连续源窗，岸壁保持world UV原生密度。修订7的15个带岸壁世界增加516,096字节，当前颜色变化仅压纤四角；原几何/碰撞/部署和其它表面通道不变。主缓冲随native/cache原生命周期释放，生成Worker归一transfer；表面准备Worker保持原clone输入模式，临时等量副本随成功/取消/超时terminate释放。旧修订6表面仍走封存闭包。

修订7空间表单向编入generated模块，并随配方和包依赖hash保存。`legacy-r100-v6`从4459d7c3封存生成/校验/表面与材料闭包，恢复投影仅含原108世界，不读取当前空间表。公开配方、生成与表面入口都拒绝未知修订；显式修订缺必需外观/策略同样拒绝。worker时限、4M像素预算及旧签名验证保持。扩大图的性能和有限实际搜撤证据独立记录，不继承旧小图结论。

## R100 I10—I12：地床分路与修订6（内部结案）

`native-volume-ground.ts`独立拥有构造版本4的宽断床、倒束、夹岸与撕膜；`native-volume-geometry.ts`显式按版本/profile分派，旧v1–v3不换实现。`native-volume-erosion.ts`共享CSV解析及冻结配方恢复校验；作者多边形编入原`MasterDefinition.erosion`，由同一个8px地表存在网格表达真实缺地；不因此生成Host或赋予普通实体吞光能力。`native-volume-ground-edge.ts`只在实际存在的地表格内建立浅断沿，归首个主材低浮雕所有，不另生阻挡层。完整身体路线在最终缺地和实体叠加后检查，不从仅含几何中心的路线推断可通。具体数据语法、大小和退化拒绝见[地图spec](specs/system-map-generation.md)。

`native-volume-organization.ts`增加短纤压体与有封底小孔的厚芯。`buildNativeVolume`只对显式v4 `compressed-wedge/porous-break`的完整皮面执行平滑法线，硬断面和孔壁保持几何面法线；旧profile仍返回原网格。`organization-sampling.ts`在准备worker中为每件主材实例建立固定连续源窗；`surface-bake.ts`仅在非空`materialOrganization`分支使用，副材和缺省世界保持既有采样。组织定义及独立源图来自CSV编译，不在渲染器按世界ID写特殊规则。能力接入、实际作者世界、正常图审及正式资格分别记录。

`native-volume-pleated-tear.ts`实现显式v3 `pleated-tear`的短裂口，裁去裂口内原顶面，补真实斜壁和封底；发光材质及joint同源。`native-volume-settled-sheet.ts`实现显式v4 `settled-sheet/settled-fan`：原轮廓分片经共享网格细分，沿边距离控制浅层逐渐贴入地表，无直立外围裙边或整片透明度补丁。`native-volume-settled-projection.ts`另为显式`settled-bundle/clamp`复用原builder的完整XY三角域，拆分重叠边段以取得合并后的外沿；共用高度场及局部UV让附接碎端保持相接，倒束只在新分支四分细化。四种浅层都只接收显式非阻挡且高度≤6px实例，不改变地表存在网格或人物碰撞。形体登记、CSV编译、恢复校验和包依赖一并包含五个新增profile；旧修订5闭包保持原实现并拒绝新profile。未注册的短纤候选builder不计入已启用架构或世界资格。

`legacy-r100-v5/executor.js`从`d194be4c`的68个依赖封存生成、验证及预烤；`freeze-native-r100-revision5.mjs --check`核对完整闭包。正式恢复引入独立`executor-recovery.js`：先由`derive-native-r100-revision5.mjs`移除内部不可能的历史分派，再由`project-native-r100-revision5.mjs`严格证明目录只有ID成员查询后只留52个ID；原始和两级派生文件均保留，未改外层revision1–5同步接口。`check-r100-revision5-projection.ts`逐一核对原156配方、完整地图与四层RGBA哈希。新包保持version3/内容version2并显式标记algorithmRevision6；保存的revision5由封存验证/生成/预烤处理，不读取新CSV重算。当前调用接口保持；108世界/324等级的来源连续性与内部资格已实际绑定，I10–I12按用户授权抽查范围结案。生成与正式进入/冷续证据、74性能样本及18混合生命周期的范围归[I10–I12 QA](qa/rift-r100-i10-i12.md)，I13经济和I14弱设备/听感/用户终验仍待。

## R100 I07—I09：扩展形体与连续选择

`native-volume-expansion.ts`只拥有constructionVersion3的显式shapeProfile，材料仍由family决定；CSV逐实例声明，编译器与配方校验同时拒绝未知profile或旧版本混带字段。开口必须是完整负空间，可见三角形同时生成法线/UV/完整身体足迹，不引入Z轴玩法。原20世界定义与v1/v2几何保持；新世界通过独立正常实帧、完整搜撤及两种子过程后逐批启用。

`legacy-r100-v4/executor.js`封存`f1c4158b`的62项生成/校验/预烤依赖；`freeze-native-r100-revision4.mjs --check`可逐字重建。`r100-production-map.ts`按revision分派；此轮MasterWorld带`algorithmRevision:5`，旧r4数据不注入该属性以保持完整载荷字节。`surface-bake.ts`对旧无appearance走r3、旧有appearance且无revision走r4；显式5–7现均走各自冻结预烤，显式8走当前预烤。`check-r100-revision4.ts`检查20×3完整恢复、当前旧世界几何以及四图RGBA等价。

`data/rift-world-selection.csv`→`generated/r100-world-selection.ts`→`r100-world-selection.ts`；选择器消费当前启用世界和`RiftWorldHistory`，按最近8次出发降低同世界/近邻概率，权重始终大于0。`InventoryStore.beginRun`的持久事务与history追加原子提交；`SaveManager`将行装schema3迁至4，取消/失败/冷续不改历史。近期选择策略不混入冻结地图签名，已经出发的局面仍只消费原配方。生成的当前候选数、启用数与审核通过数分别归R100台账，不由CSV长度推断完成。

## R100 世界区分度 · 修订4（2026-10-05）

`data/rift-world-appearance.csv` → `tools/world-study/codegen-r100-appearance.ts` → `generated/r100-world-appearance.ts`；`r100-world-appearance.ts`拥有合同、严格校验和实际profile投射，`world-material-pigment.ts`提供共享连续色阶及非周期材料组织。生产包冻结逐世界外观，Worker的`surface-bake.ts`在源图笔触、几何法线与污染mask之外处理材料色。`painted-material.ts`把已冻结配方交给翻找残骸，`search-remains.ts`复用同一映色函数；不另造全屏色调或逐帧读取CSV。

`native-volume-geometry.ts`按显式`constructionVersion`执行两套兼容构造；默认版本1保留，版本2提供六族深化形状。数据编译器校验CSV字段并写入各实例，碰撞、可走破口、面与材质坐标均来自同一网格。新角色色、HUD和污染数值不属于本次变更。

`legacy-r100-v3/executor.js`从固定`5788ef07`封存生成、配方校验、表面预烤闭包；`freeze-native-r100-revision3.mjs --check`核对摘要，旧修订3不导入当前材料与几何实现。`r100-production-map.ts`和`r100-world-presentation.ts`按revision路由。该节记录revision4的材料管线；I10的revision6及DEC-197的revision7现均已封存，DEC-206的碎片桥为revision8；108个已注册世界的环境残骸新局现均使用revision10；revision1–9封存保留。revision9从17476a4e固定来源封存生成、配方校验、hydrate、地表与残骸两态补丁，修订10仅增加真实主体表面来源确认，避免附加岸沿共用relief对象ID造成虚构母体。两项优化按作者批推广至108世界，实际完成与验证范围见[全库推广QA](qa/world-upgrades-rollout-2026-10-12.md)。验证与未覆盖范围见[本轮QA](qa/rift-r100-world-identity.md)。

## R100 I01：持久生成版本与DEV资格底座

`managers/rift-recovery.ts` → `generation/legacy-rift-generation.ts` → `legacy-rift-v2/executor.js`：正式v1/v2新局及续局、无generation旧图均使用固定ac9ddd7闭包；新局选池仍由当前CSV解析。`types/rift-checkpoint.ts`用封存recipe validator读取旧身份，避免live能力校验变动拒绝合法旧局。归档manifest、固定基线重建工具、跨进程完整世界金样共同保护；新算法必须注册新版本。恢复协议本身不新增字段。

旧 v2 的跨 V8 恢复在原生完整执行结果不匹配时，才运行两个显式历史 atan2 算术配置：V8 12.4 fdlibm 的普通二进制运算与 ARM64 FMA。`legacy-rift-v2/arithmetic-executor.js` 是原封存执行器的确定性适配，仅 14 个 atan2 调用点改为词法参数；原文件 SHA 不变，没有全局 Math 替换。每个候选都执行完整生成并要求原 identity 全部字段精确匹配；不接受近似签名。`binary64-fma.ts` 用有界误差区间快路与整数 ties-to-even 兜底表达历史机器运算。恢复缓存键包含完整配方和原签名，不能混用不同算术结果。V1 不增加候选规则；未来未知算法不自动接受。许可与来源随 ARITHMETIC-LICENSE 保留。

`data/rift-world-packages.csv` 与 `rift-pollution-grades.csv` → `tools/world-study/codegen-world-packages.ts` → generated模块与依赖manifest。`world-package.ts`拥有DEV包合同校验；`pollution-grade.ts`提供等级合同与纯数值积分供九格母版的ChaosSystem消费，不替代正式选级或资格判定；五份旧demo、十五个未实施级别不自动进R100已验收台账。哈希范围明确为生成依赖与合同，最终资产发布清单尚未实现。

`dev/rift-gym-performance.ts`由隔离Gym记录原生Phaser帧间隔与CPU提交时段：2秒预热，普通Gym默认12秒，R100母版显式60秒有界采样；暂停/失焦排除，JSON随原诊断和导出记录提供。灯光往返从新建入口沿可达路线行走65秒，记录输入有效时长与实际位移，两者不混称实际移动时间。不是GPU计时器、全硬件认证或正式游戏HUD；已有运行规则和存档隔离不变。

## 2026-10-02：Rift v2 地图巡览 gym

陈列室在 `study=pixel` 时动态加载 `pixel-study.ts`。它从模型库取出守灯人、负晶行者、泵站装置和晶林材质组装两处小景。PixelFilm 对小样的场景缓冲区使用四倍多重采样，从同一帧的颜色和深度缓冲区同时计算原图和像素版。晶林小样与正式场景共用 `forest.ts` 的材质。材质根据单个屏幕像素在模型上覆盖的范围过滤细纹，并按岩层局部坡度计算地面反光。两侧共用曝光补偿和 ACES 色调映射，像素侧在输出 sRGB 前单独量化实体的明度和色度。PixelFilm 用深度缓冲识别天空，按场景雾密度和相机深度计算远雾权重。浮点颜色缓冲的 alpha 超过 1 的部分表示叠加光晕的强度。天空保留连续色彩，远雾与光晕按权重恢复渐变，光晕在实体轮廓处减弱这种处理。小样和正式晶林的人形、动物与死亡碎片共用 `patina.ts` 的角色材质。它按模型局部纹理的坡度计算凹凸，随骨骼或碎片旋转，按屏幕采样范围过滤微小纹理与高光。小样的分屏、分辨率和曝光调整只影响陈列室。

陈列室在 `study=grove` 时加载 `grove-study.ts`。它调用正式生成工作线程，按所选污染档载入种子 156 的地形、点位和生物。试走使用真实地形碰撞。巡览全显地标，只播实体待机和群落动态，不写入存档。转台的 `grove` 仅截取一个空洞。`grove-blockout.ts` 与灰模导出共用地面网格。

工坊读取 `alsoFor` 将同一张独立设定图提供给多个相关模型。共用图只读，单件的评审与记录保持独立。旧版的模型分色图按技术参考展示。`workshop-motion.ts` 在明确的时间点调用造型函数，显示实际关节和指节的投影。动作预览不会驱动战斗。见[陈列室](dev/model-showroom.md)。

建模工坊（COH-F048）在陈列室以 `study=workshop` 加载。它复用模型目录和摄影棚，按模型编号和稳定的阶段编号查询版本。`workflow.ts` 按模型类型生成阶段序列，保留旧版归档入口。`workshop-motion.ts` 在工坊中独立驱动动画片段并投影骨骼。泵站旧守灯人的预览仅从陈列室实例采样，不写入正式角色或新版本。工坊将归档图片和 GLB 与实时模型分开显示。Vite 插件 `tools/showroom/workshop.ts` 在本机开发时提供 `showroom-workshop.json`，仅允许本机同源请求追加版本和评审。原件存于 `docs/art/workshop/`，独立于正式模型目录。构建时插件输出只读清单与附件。具体操作见[建模工坊](dev/model-showroom.md#建模工坊)。

[模型陈列室](dev/model-showroom.md) 使用独立入口 `model-showroom.html`。Vite 枚举 `public/` 的模型文件和 `src/**/*.models.ts` 的程序模型来源。陈列室调用净化点和晶化林床的生成器，通过 Three.js 的渲染层隔离部件，用一个渲染器绘制缩略图和主视口。临时替换的材质在绘制后恢复。正式游戏不导入陈列室，也不共享存档数据。

`rift-gym.html` → `src/dev/rift-gym.ts` 为独立DEV元界面；`gym.html?lesson=rift-world` 转入并保留选择查询。`rift-gym-model.ts` 从正式世界池与能力兼容的过程数据枚举组合，调用同一条件编译和生产地图准入；`rift-gym-worker.ts` 后台执行并烘焙共享地表，只序列化数据，主线程重建TileGrid的方法。取消会终止Worker，request ID隔离迟到响应；不缓存无限地图。

`rift-gym-runtime.ts` 在Boot前装内存SaveStorage，既有训练装备调用可选run版本参数。`RiftDevFixture.productionWorld` 与 `createLayout()` 必须指向同一已准入布局，场景复用正式productionWorld分支的8px物理/32px Host、原生地表、地标和文案，不注册第二套Rift。创建错误交由DEV宿主处理，正式恢复错误仍返回标题。进入、暂停、返回管理全局键盘捕获，结束仍保留原生结算；退出清场再重备库存。

预览的可走格/路线/部署为只读注解；试玩保持960×640逻辑分辨率和原生视野，不把全图展示值注入VisibilitySystem。开发控件位于场景外，原生HUD仍挂共享overlay根。操作合同与证据见 [gym入口](dev/gym.md) / [限定QA](qa/rift-gym-2026-10-02.md)。

## 2026-10-01：已认可联合首页与净化点正式接入

用户认可`48b700c`并授权推广，视觉合同归[联合规格](specs/art-opening-haven-continuity.md)。正式`MainMenuScene`默认读取`/assets/art/menu-refuge-f.png`，界面挂`#dom-ui-root`，样式为`src/ui/dom/main-menu.css`；标题、操作及记录摘要保留F左侧留白构图。继续、坏包覆盖确认、记录摘要及在途弃局恢复仍调用原session/SaveManager；新建与继续沿用`MenuEntryTransition`，坐姿首页到炉边站姿仍为短剪辑，未新增起身或转场时序。

`src/art/title-motion.ts`与`title-exterior.ts`承接已认可F的960×640图像域表现：源光/已有受光、核心密度、炉火烟灰及受作者空间窗口/前景轮廓遮罩约束的外景。Scene delta驱动30Hz重绘，失焦冻结，减动清空叠加层保留F静图，shutdown释放画布/监听。DEV原模块仅转导出共用实现；不把首页图像遮罩称为三维深度。

`tools/last-light/promote-joint.mjs`将`48b700c`已认可的联合资源原样复制到`public/assets/last-light/`，保留历史烘焙hash并另记promotion，未重烘。相机、站位、rest、导航、1035帧人物及其元数据保持。正式`LastLightVisual`默认profile启用`exteriorMotion: 'joint-depth'`，`last-light-joint-exterior.ts`的GLSL继续使用世界射线与视差调整后的resolved opaque depth裁切；近层/据点不叠加外景，事件窗口、分段屈折巨影、雾先后及其他已认可参数保持。实景复用Scene秒钟、减动time=0，Canvas降级未补同等动态。

[联合DEV入口](art/demos/opening-joint/index.html)继续通过Map隔离正式存档，复用正式菜单场景；`?title=0`及A–E保留历史静态比较。其独立资源profile仅DEV接受，生产构建忽略覆盖配置并使用正式默认包。生产资源/共享DEV生命周期及独立生产构建入口的限定验证已完成；执行范围归[正式推广QA](qa/2026-10-01-opening-production.md)，用户画面认可与正式业务/跨设备验证分别记录。

## 2026-10-01：三版首页DEV比较

`docs/art/demos/opening-three/index.html`、`entry.ts`、`style.css`组成独立DEV入口；`assets/a.png`、`b.png`、`c.png`为image_gen生成的1536×1024首页位图，生成提示保存于`prompts.json`。它不注册为生产默认首页，旧opening-master的同源几何换镜头候选已HUMAN-REJECTED，不再作为当前构图合同。

`index.html`在任何游戏模块导入前将当前页`localStorage`替换为Map内存实现，`entry.ts`再将其注入SaveManager；正式记录隔离须由专项QA实测。DEV标题复用`MenuEntryTransition`和`beginNewExpedition`进入真实`PurificationScene`，三版采用相同初始场景、时序与WASD/E/Tab操作，返回时只清临时记录。尚未实现每张首页到游戏的同位几何匹配或坐姿起身动画。当前DEV-IMPLEMENTED / LIMITED-VERIFIED / USER-NOT-SATISFIED，三版均未获选、不作定稿推进；实际结果与限制集中于[本轮QA](qa/2026-10-01-opening-three.md)，不以源码接线代替运行通过。

## 迭代31：修复收益、整趟回执与记录替换

`kindling-yield.ts`是实际翻找入账与修复、备行、存续报告的共同整数计算入口：`max(1, floor((baseValue + affinity) × modifier))`；三档示例读取现有LOOT基值。`GameState`复用同一装置效能函数生成当前与修复后出击条件，`getSortieModifiersAfterRepair()`为不消费资源的单笔投射，`getNextKindlingYieldRepair()`返回从当前状态一次注入、首次改变任一示例所得的最小总费用或null。投射计入作用互换、共鸣、一次性修复加成及固定100效能上限，不用当前储备限制远处阈值。界面按真正受该装置影响的效果显示；三列“小份 / 中份 / 大份”是收益示例，不承诺翻堆外观泄露内容。价格、掉率、修复和成长规则保持。

`InventoryStore`在出发消费catalog被动的同一事务中，将已揭晓名称、family、真实benefit与消耗/余次冻结为可选`RunInventoryLedger.passiveReceipts`。`run-passive-receipt.ts`负责创建、载入校验及结果投影；结算清除绑定或死亡遗失物件不会清除这份本趟事实。旧active档仍有已消费绑定时才可派生，旧settled档缺字段保持历史未知。结果页“本趟伴随 / 整趟生效”说明整趟被动，不转换成虚构触发次数，也不表示物件已存活带回。实际被动效果及扣次规则保持。

`SaveManager.getRecordPresence()`区分absent/present/unavailable，不把坏包或读取失败当作无记录。`prepareNewRecord()`只准备经明确授权的新候选，保留旧bytes并暂挂库存独立持久化；`session.beginNewExpedition()`成功准备后才重置运行态。新净化点首笔完整`setItem`成功时原子替换旧记录；拒写保留旧bytes、新候选进入既有冻结重试闸门。此保证是磁盘旧记录可保留，不承诺运行内存回退旧世界。标题和暂停菜单按存在性要求替换选择；不可访问存储不开始重置。

上述路径已接入正式场景，限定验证见[迭代31 QA](qa/iteration-31.md)，玩家对新读法的验收仍未知。I28经济长采样继续挂起，I30整体美术与动态待人审的边界保持。

## 迭代30 R11：Last Light 正式场景

2026-10-16 Rift 玩家模型三版 DEV 比较：`tools/rift-player-models/model.ts` 复用下述人物几何/步态，在作者阶段派生短摆、长襟、覆肩组合；`export.mjs` 通过同一相机及材质渲染器输出 64×80 透明帧、八朝向的静态/12 帧行走及 G-buffer，独立落在 `docs/art/previews/rift-player-models/assets/`。比较页同时显示原始仅肩灯与公开参数的统一检视照明，不把检视光当正式世界光源。正式 Player、武器 rig、碰撞和两场景渲染接线保持现状；用户选型前不翻生产默认。合同见 `docs/art/rift-player-three-models.md`。

正式 `PurificationScene` 使用 `LastLightVisual`、`LastLightLocomotion`。作者几何仍在Last Light目录与已选`purification-forecourt-options/option-a.ts`；构建期`tools/last-light/export.mjs`导出`public/assets/last-light/`，运行时不导入作者模型或执行离线光线烘焙。逻辑画布960×640、默认镜头1倍。`BootScene`预载，场景preload补齐缓存；现有菜单/出击/归返事务归原场景。

**同化形体与完整动作（2026-10-24更新）。** `assimilation-presentation.ts`读取真实A／持久来源谱；`assimilation-state-presentation.ts`独立投影旧晶纤／薄膜与获批凝胶／层片。`src/art/assimilation-joint/`是作者查看器和Worker共用的模型／动作／参考表面源，工具只重导出。`assimilation-model/joint-runtime.ts`对两新族做五检查点间几何对应、混合、座高、持具／灯／脚支点与四通道输出；未入选族沿`geometry.ts`原模板。不把最后访问世界冒充身体来源，不改机制／地图池。

正式`jointActions` profile用十五个真实攻击相位查询完整身体，库存决定撬棍品质／变体和显隐；恢复末帧回到原站姿。`motion.ts`将获批转身的外转段转为相邻朝向的两次换步，视觉转向不延迟走动／攻击；新形体每原行程周期走两个短步。Rift每向13站走＋15攻击＋4转向＝32帧，A0只建19动作帧，站走仍读原图集。Haven每向73帧、15向1095（呼吸、走／收步、坐姿及转向）。旧split-body profile保留兼容，正常场景已使用完整动作。

单共享Worker、最多4库／32MiB稀疏像素、32热点帧／2.5MiB解压、1100帧上限。完整库才原子替换；首次保持原准确动作，更新时沿上一完整形体。形体与家族权重按2.5个百分点量化；新两族参考材料随完整库切换，原材料连续更新。A0立即清除旧异化库，后台准备正常动作；计算不阻塞疗愈或输入。scene销毁释放租约；Rift预热同源Haven。新身体法线／深度与挂点同源；Rift接地mask按帧生成，Haven最多14胶囊阴影近似。`materialBaked`阻止旧侵蚀着色重复覆盖；Rift用`world-material-light.ts`的可选粗糙度高光输出，复用实际灯向／遮挡，默认漫反射不变。Haven复用原4角色采样器和4张64×80纹理，无新增场景pass；无WebGL2降级仍无同等形体。

两新族已接线但依用户决定暂作备用：当前开放三图无凝胶／层片来源。正式场景人审、浏览器整库延迟／GPU与长时性能未由本轮证明；有限离线证据见[QA](qa/assimilation-joint-runtime-2026-10-24.md)。

资源包含：无参考人物/肩灯的建筑与外景、固定光源贡献、真实法线/材质/相机深度、核心体积八帧、完整三层外景及四板独立深度、按真实相机/地面投影校准的站立/行走/坐姿图集。人物主层/上层和西坡的屏幕八向合并为14朝向，另保留精确坐姿朝向，共15列；8静息＋12行走＋48收步＋1坐姿组成69行、1035帧，atlas为960×5520。本轮仅重导人物，原静态场景与外景资源保持；三类资源分别记录来源与校验值，不将新人物来源记成整景重烘焙。透明RGB保留加性空气与能量晕光，PNG解码不预乘；不能用Canvas普通alpha覆盖丢掉这部分颜色。外景与haven存在交叉遮挡，不能固定haven最后覆盖，必须按各像素深度排序。

`last-light-exterior.ts`以连续世界XZ位置驱动观察偏移，不消费取整后的屏幕脚点或坡面高度。140ms平滑后，近层及建筑保持固定，中/远层位移分别限于3.5/6原生像素；不再用屏幕遮罩拉伸接根。每层颜色、深度、源光贡献与侵蚀字段共用同一UV，避免移动景观留下原位光影。

环境合成同时输出视差移动后的真实不透明深度，人物使用该深度而非旧屏幕坐标的静态G-buffer。核心体积另按当前帧密度透明合成到人物前后，不把八帧体积外包络当成实心遮挡。肩灯只作用于当前可见且材质一致的据点表面；培养藏与净化器各有独立源光贡献图，完整度变化同时作用于场景和人物。

`LastLightRenderer`离屏WebGL2完成分层景观、体积能量、人物及真实受光组合，经一张场景纹理交给Phaser镜头。核心/炉火/灰绿污染源读导出参数；肩灯挂接当前人物姿态。`LastLightShadowMaps`使用同源不透明三角形生成径向深度：固定光源一次绘入192px六面纹理数组，肩灯位置变化时重绘512px六面cubemap。片元逐像素比较解码后的深度，PCF采用几何法线偏置与接收平面校正；已替换旧4×4屏幕采样、低频CPU阴影更新和整个人物共用的三点遮挡率。人物仍逐像素与场景深度比较；投向环境的身体阴影采用随当前姿态变化的11段带球帽胶囊与有限光源半影，是关节近似而非完整人物网格阴影。材质响应在漫反射朝向小于.012时同时阻断镜面项，避免背面亮斑。

装饰时钟只消费场景delta，减少动态冻结装饰但保留人物移动/实时灯；无独立RAF。无WebGL2时使用明确Canvas兼容呈现并标`lastLightRenderer=canvas-degraded`，不宣称视觉等价。当前GPU路径已在限定浏览器编译和运行，画面复核仍在进行；这不代表人审通过或跨设备性能结论。

`export-layout.mjs`从同一A几何生成`last-light-layout.ts`的数据源：主层扣除断口/裂隙切口并保留回廊，上层单独建面，单西坡仅通过端部接缝切层。真实位置以米与楼层存储；每个局部表面反解投影输入后在世界XZ归一化，默认慢走 1 米/秒，按住 Shift 跑步 2.8 米/秒，不因投影方向改变，并保留共享速度修正。脚半径0.22m，半原生像素子步内连续求首触点并保留自由段；首触后切向比例<0.20时停止，足够切向意图则重分配剩余路程预算沿切线行走，保留请求步速而不增加总路程，避免距离步态被微小切向速度拖慢；每次切线重定向还须与原始子步输入归一化点积≥0.20，凹角不满足则停止而非倒退。圆障碍用真实圆求接触；最终candidate仍检查楼层/高差/完整脚圆支持，facing由整帧净位移统一更新而非末子步。最长消费100ms，不影响Rift原速度契约。

**2026-09-30操作面交互。** `src/systems/last-light-interaction.ts`负责七处profile与统一候选选择：实体装置取同源底座的操作正面＋左右前半侧沿，脚点到边的世界XZ距离≤1.4m；approach仅选正面与推荐站位，不再要求到唯一点24px内。裂隙没有装置式正背面：作者`RIFT_INTERACTION`从`RIFT_FOOTPRINT`导出闭合世界轮廓，经generated station的`interaction.perimeter`生成逐段外法线操作边，包裹内陆端及两岸的可达地面；仅内陆阈边的旧判定已取消，`edge/outward`只保留兼容类型。route必须相同，脚点与操作边及短路径采样的高差≤0.16m；实体沿面法线取边外0.245m安全点，裂隙沿最近边点指向玩家取min(当前距离,0.245m)安全点以保留凸角与窄岸，最近点不可用时沿同段≤0.06m搜索附近可用点（段内法线净空、端点径向），不放松距离及脚圆限制；短路径每≤0.06m检查同层地表与`canStandLastLight`完整脚圆，拒绝实体背面、隔物、无支撑断沿及跨层。纯函数`lastLightInteractionDistance`返回米制最近距离或Infinity，`chooseLastLightInteraction`在原目标仍合法时保留0.16m距离滞回，失格立即清除；无历史同距按固定七项顺序选择。

`LastLightLocomotion.update`在移动后缓存七项实际距离，`canInteract`、`canRest`、`getInteractionDistance`和`getNearestInteraction`读同一帧结果。`PurificationScene`将选中候选同时交给HUD提示与E分发，三模块不再自行追加24px屏幕圆；供奉与业务key的映射仅在场景适配层。观察读数仍走独立可见性合同，镜头聚焦和业务面板不改变本轮判定。`docs/qa/interactive/last-light-interaction-review.html` / `src/dev/last-light-interaction-review.ts`是DEV限定实机场景入口：页内Map替换storage后端，真实新记录、场景和E操作保持；只接受合法world脚点夹具并同步Player/locomotion，DOM读取正式诊断，不提供window命令桥，不进入生产构建。

`Player.externalPresentation=true`保留共享按键、移动冻结、速度与位置契约，但不创建旧身体呈现/灯晕/残影/持具；场景拥有新角色全部像素与灯锚。净化点的 LastLightLocomotion 按输入加减速。keeperPlayback 根据碰撞后的水平位移和混合步幅，同步采样慢走与跑步两段骨骼动画。keeperAccents 在换步时补偿支撑脚的前后偏移，跑步腾空时保留离地高度。PurificationScene 在左右脚落地时触发脚步声。晶化林床投影仍使用原行走片段。以下为旧版平面角色记录。`LastLightGait`以碰撞后实际XZ位移推进1.25m完整步周期，单脚支撑比0.56；1.8m/s对应172.8步/分钟，不按全局时间循环走路。作者两节腿保持0.335m/0.31m骨长，踝点为靴内0.13m而非靴筒口0.203m；刚体靴绕后跟/脚趾滚动。`bodyAt`按contact/down/passing/up关键高度组织承重，只有接地腿可以限制骨盆高度；`footAt`单独修正摆动脚可达，早收膝、末摆保留余量并连续接地。骨盆/胸部反向微转并承重侧移，躯干穿过腰部渐变，头部稳定与背包滞后作为刚体分部处理，肩肘腕按固定骨长摆臂；模型/手套/rig/实际肩灯共用各自分部函数。足底接点保持独立，不后移整条足迹或拉长腿骨掩盖半蹲。原地顶墙不推进步相；停止在0.44秒内经四阶段依次抬脚归位，最终进入8帧/3.2秒独立静息循环。最后收步帧与静息0帧的图像、灯锚和胶囊一致，不能把收步结束当永久行走姿态；坐下/起身或场景位移不累计成步幅。`last-light-facing.ts`由同一相机及水平面/坡面的Jacobian反解屏幕八向，离线朝向与真实移动一致，禁止把方向索引当世界yaw/45°。业务仍读投影脚底减10px的原角色中心。三模块观察沿真实3D作者面检测，44/58px选择与原完整度生命周期保持；读数避让使用新模型轮廓和实际人物alpha包围盒。

六处业务及原经济/存档字段不变。建筑残骸仅新增坐下/起身：冻结行走，切同身份坐姿，1.18倍轻推镜头，显示“石头还是冷的。火还没有熄。”；无回复、加速或等待机制。起身返回原合法站位，场景关闭清除文案/镜头tween/新图形资源。当前验证见[生产QA](qa/iteration-30-last-light-production.md)，历史R10结果不覆盖新接入。

## 历史实现 · 迭代30 R10：偏置结构、外景视差与可观察读数

`PurificationScene`仍拥有归来事务、库存、面板、保存和出击编排。`purification-chamber-layout.ts`为已投影脚底多边形/底座/操作点/出生点/相机单源；角色接口才转换为中心坐标（脚底Y−10）。两层、双宽坡的连续圆足扫掠与滑动归`PurificationChamberLocomotion`；原人物/武器/灯、八向输入与Rift默认路径保持。核心留在主层(141,305)，操作点(175,320)，新壳最高91px，轮廓bounds为[-30,-92,32,3]，34×20底座不变；R9地坪33620世界像素²、出生243/315，保持人物尺度并将房间左置。

**场景资产。** `assets/source/purification-r9/environment.ts`汇合`interior.ts/exterior.ts/schema.ts`，构成640×400具名面源，含室内architecture/floor/foreground与壳外far/middle/near；`chamber-authored-architecture.ts`把这些面和既有可走多边形栅格化为色图与表面图。铺砌/层积/接合以具名面制作，有限5阶底层色簇只改同一宿主的色；不根据亮度生成浮雕。`tools/art-pipeline/purification-chamber.ts`输出同源分层SVG、albedo/baked/normals/height PNG与面清单；无需维护另一套预览绘制。历史R7鼠啃缺口与22格色板冻结不再限制专用作者资产，角色像素尺度不改。

`purification-chamber-pixels.ts`保留`ChamberPixels`、静态装置壳与兼容出口，完整建筑转发给作者资产。`chamber-exterior-pixels.ts`提供三层生产入口、整图兼容入口与远景暗轮廓画法；`src/scenes/chamber-exterior-motion.ts`拥有纯人物视差、近侧接根权重与远景时间采样。三层depth−60/−55/−50，人物位移相对固定室内的补偿率为远.14/中.09/近.04；130ms平滑、±170px输入边界。旧仅camera平移驱动方案已被DEC-182替代，聚焦镜头不再拖动层差。`PurificationChamberVisual`持有三张缓存plate及近侧连续16px网格投影，接根/外接触周围48px固定、向外72px平滑到完整近层位移；固定加宽暗底防图层平移露边。`getExteriorState()`只读诊断，不改变表现或玩法。

三张外景plate在创建时沿原画幅边缘外扩32px，缓存为704×464；原画布仍640×400，室内/角色比例不变。近侧网格UV先还原到原画布再计算接根权重，避免有padding时锚点错位。三张Image（近层缓存Image隐藏）与近侧Mesh共借用一个固定在世界坐标0,0–640,400的GeometryMask，只让扩边补偿原画幅内的位移，画幅外不显示边缘重复条纹；遮罩跟随聚焦相机投影而不跟随视差。销毁先解除借用再释放mask与离屏Graphics。普通帧不上传纹理。

`ChamberExteriorAtmosphere`编译近处接触实体的冷面光/有限输运；接触位置与内侧公开损伤、边界声音共用layout的CHAMBER_CONTACTS；自发输运用近层albedo alpha实体掩膜；反射与反光尘用受光扫描段，二者不可互换。新增80×96缓存远景不完整暗影，位于−57.5，跟随远层偏移并按37秒中的6.2秒窗口缓显，近/中层实际遮挡；不产生敌人、玩法随机数或存档。正常帧只变换缓存对象，接触只重放Graphics。减少动态冻结当前视差并隐藏暗影，场景暂停冻结视觉时钟。visual统一负责创建、更新、幂等释放网格、Image、Graphics及纹理。

**表面与光。** `chamber-surface-map.ts`提供与颜色同栅格的覆盖、法线、高程、遮蔽、粗糙度。`ChamberPixels.rect/poly`在实际整数fillRect处写面；局部设备平移包含主层0/上层32，坡面32→0连续，脚底不重复投影。`setPlane(null)`保留宿主表面；可见面约定X=x、Y=y+height、Z=height，是作者提供的有限2.5D数据，不是完整闭合模型。

固定方向光和接触遮蔽在新绘原材色上缓存烘焙；动态光消费原始albedo，保留透明孔/黑腔/发光像素，避免将烘焙后的暗材误判成空洞。`chamber-light-field.ts`由实际地面、坡道、底座与面数据编译24档受光扫描段；同源设备alpha/高度提供所在水平面的短投影。建筑表面图常驻，六设备状态烘焙共享scratch，壳外/前景复用创建期临时表面图。

`purification-chamber-lighting.ts`统一核心、培养藏、净化器、壁灯和人物短影。核心源(141,246)、Z59，源强读取`sampleCoreMotion`，主体姿态与光共享一次动作；培养藏/净化器读`sampleDeviceLight`，不另写不同相位的sin。动态面光按80ms重放缓存，设备淡出与对应光层同步。公开运行效能使用min(1,hp/100)，不再用hp/maxHp削弱加厚后的活动和光；无未来冲击数据。`chamber-floor-light.ts`继续只承担原人物灯池的地面裁切；Player.externalLampGround关闭原Aura重复地面池，其他场景默认路径不动。

**装置活动。** `chamber-device-motion.ts`拥有确定性姿态/光采样、局部像素绘制、静态裂岸与沿缝活动的共享几何；`ChamberDeviceActivity`拥有6张裁切图集。核心36帧、供奉32帧、其余各24帧，共630,784像素，RGBA约2.41MiB（canvas与GPU各一份约4.82MiB，不含驱动开销）。正常更新只切帧，健康档位或空/有供物改变才局部重建；实例销毁删除所有图集与Image。视效不消费玩法RNG。

修复成功才触发对应1–2秒动作，成长成功触发培养藏；新供奉由成功库存提交的槽位变化触发锁合，`offering-complete`只由已持久化、报告结束后的实际转化结果触发释放。占槽比例仅为占用，不是充能/成熟。重复脉冲替换表现而不排队、不延迟权益；减少动态保留固定主体与简化结果，暂停/销毁不留额外循环。原六装置壳仍独立按100+底座Y排序，裂隙在地面18层，活层沿同一排序并随设备遮挡淡出。

**观察和读数。** `ChamberModule`保留原E资格；场景操作仍要求同层、24px操作锚距离与足部直达。`chamber-observation.ts`另算脚底到实际底座的最近距离，并从人物眼高向机体九个采样点检测同源建筑/前沿作者面；至少一个可见则允许观察。它不复用足部圆扫掠，也不凭route名否决坡口可见对象；建筑被实际地坪覆盖的understructure不误算遮挡，不把外景或纯装饰当墙。

`ChamberIntegritySelection`按44进入/58退出、120ms候选稳定与单一拥有者选择；`ChamberIntegrityLifecycle`让世界条和聚焦DOM共享160ms淡入、250ms离开保留＋180ms淡出、60ms换侧退场＋140ms入场。遮人立即隐去，安全侧稳定后原地出现，不让读数穿过人物。`chamber-integrity-placement.ts`共用真实轮廓、人物/持具/灯的`Player.getVisualBounds(out)`、其他设备、视口与面板保留区；世界条在POST_UPDATE后绘制，DOM在game PRE_RENDER按本帧镜头投影，关闭/shutdown解绑。仅hp/maxHp决定条长；稳定/受损/危险/失效按100/25/0固定HP阈值，颜色与文字归UI Kit。Tab完整报告和真实修复资格不扩大。

没有新增存档字段、价格、成长、碰撞或出击机制。旧TilemapRenderer、Boundary系统、VisibilitySystem、GroundDepthSorter、PurificationCollision不在正式净化点实例化；仍有其他调用或历史gym。下方I29/12圆膜与旧排序只记录历史实现，不能覆盖本节。R8整景已被用户否决，R9外景纵深与画质被用户要求整改；R10接入与有限测试不代表用户审美通过，现状与未覆盖证据归任务/QA索引。

## 迭代29：净化点投入表现与线性成长（R3）

`PurificationScene`依旧编排六处原锚点。`PurificationRenewalVisual`仅拥有静态承载补件/凹沟及状态覆盖，按真实加厚档、模块完整度和投资更新，储藏装饰随脚底排序；scene在购买、修复后同步，shutdown释放。供奉公开占用/潮汐压力驱动夹持内容，不读取未鉴定身份。培养藏内部改造按累计已购等级分阶段出现。地表共享基础见 `procedural-purification-surface.ts`，视觉合同见 `art/purification-renewal.md`。

`data/upgrades.csv`提供名称、body/base/equipment职责、效果与上限；`data/growth-route.csv`唯一提供22步顺序、目标等级、阶段、至多一个经历条件及各步费用。价格按`round(8 × 1.077^(n−1))`定稿为8至38、合计426；codegen校验覆盖、连续等级、正整数且非递减价格，并派生既有`UpgradeDef.costs`，加厚也直接读取路线费用，不留常量副本。`GrowthSystem.getNextStep/getRouteProgress`纯读取当前节点与已购数量，`getAvailability`仅向当前节点开放购买；`purchaseGrowth`使加厚也走同一线性门禁，所有已购能力保留。UI只展示下一项和只读已有收益，各轴标当前/最大等级；不向DOM输出未来节点条件。

`recordReturn`聚合四种永久事实，但购买只在第5/17步分别使用真实冲击、退潮。`growth-evidence.ts`从有效旧记录保守补事实，不用随机物件阻断整条线。事件在归来整帧事务中记录，普通拒写保留候选、封锁交互并重试；不发新奖励。

新 `GrowthState.schemaVersion=2` 表示供奉基础1、扩容0–3级。缺schema的旧档按旧范围0/1验证后映射2/3，保留原3/4位及物件引用、充能、其他能力。`save-manager`先校验旧原始域与checksum，再加载迁移；基地可直接写新版本，active/未结算原字节保持到下一笔合法完整帧/基地结算。新快照保留departure/checkpoint条件并重新计算checksum；未知schema/超范围等级拒绝。缺预告的旧基地首次迁移建预告，已有预告保持原承诺。旧非前缀购买在路线上按已购级跳过，完成数量不冒充当前节点序号。

`growth-purchases.ts`把扩槽库存草稿、等级、薪柴、稳定度和预告同笔保存；成功前不发布observer，拒写完整恢复。`InventoryStore.reconcileExpandedToolSlots`把旧最后被动位移到新最后位，不改物件和余次。`saveManager.trySaveBaseInventoryFrame`承接基地草稿存储。

`ImpactForecastState` version2在生成时按原命中分布冻结实际重点，`getForecastReading(level)`纯投影公开信息，低层不泄露高层字段；原始压力分配与结算共用纯函数。version1及旧双轮承诺自然消费，无读取重抽。`growth-presentation.ts`用同一模块公式计算加厚代价，最少补满成本仅把一次修复额度用一次；`growth-panel`首屏展示；HUD、报告和裂隙入口提示统一消费公开读数，入口不直接读取真实潮汐倍率。R3将净化器起始混乱也按固定100点完整度封顶计算，与核心/储藏一致：加厚只扩容不回血，100/100→100/115仍从0混乱出击。旧已冻结的departure/checkpoint保留原条件，新出击使用新公式。已购成长不补扣、不退款。


## 正式生产主线：俯视2D（DEC-169，2026-09-16）

**2026-10-02条件生成v2：** `rift-world-conditions.csv` → 专用codegen → `world-conditions.ts`（能力匹配、独立命名随机流、冻结参数、共同组织轴）→ `production-map.ts`（8个地貌候选及有界同地貌重排、完整Host准入）→ `semantic-deployment.ts`（最终形态感知场、8向路线、风险/额外成本布点）→ `world-scenery.ts` / 共享native material painters（座位绑定、低浮雕与可视局部动效）。`production-recipe.ts` 和 `rift-recovery.ts` 以version区分旧无快照/v1/v2，只有v2读取冻结conditions；旧签名不补新默认字段。`tools/world-study/compile-world-library.ts` 记录组合边界与正式选池回归，不替代运行时准入或人审。完整合同仍在原地图spec，本次未增加第二套移动、光照、掉落或场景引擎。

`index.html` → `src/main.ts` → `BootScene` → `MainMenuScene` → `PurificationScene` → `RiftScene` 是正式入口。`PurificationScene` 默认不传 `devFixture`；新出击经 `createProceduralDeparture` 选择 `rift-world-pool.csv` 的世界/空间候选，按version dispatch调用封存的 `createWorldProductionMap` 投放完整正式内容，原生 `TileGrid`、像素角色、视野/战斗/搜撤保持。逻辑分辨率960×640，`pixelArt` 与 `roundPixels` 保持开启。旧在途存档没有generation快照，仍按 `generateRiftLayout` 与原地表恢复；返回后下一趟使用新世界。完整合同见 `specs/system-map-generation.md`。

三维/绘制式关卡探索已由用户终止。下述迭代21–23扩展仅描述仍保留的归档DEV代码，不进入正式随机池，不再作为待推广的技术主线。2026-09-16回退时无运行接口、玩法、CSV或存档格式变更；其基线验证见 [2D记录](qa/rift-2d-baseline.md)。

## 归档DEV · 迭代23：连续三维地貌与绘制景物（DEC-168 / R8）

`living-landmass-stage.html` → `src/dev/living-landmass-stage.ts` → `living-landmass-stage/scene.ts`仍是独立DEV入口，不进入正式菜单或世界池。用户已否决R7将“网状探索”直接做成多孔实体网及满铺岩纹；R8前两次实际帧也未通过视觉评审。当前实现为**真实连续三维地形/碰撞＋唯一地表绘制图＋固定倾角绘制景物**，不再以纯程序三色块承诺完成近景画面。R6保存提交仍为`58b0605`，旧失败证据保留；当前技术通过不代替新合成实帧或用户终审。

`vista-model.ts`通过Vite raw解析九份`living-landmass-vista-*.csv`（轮廓/孔洞/岩石/区域/路线节点/连接/地层形体/局部断面/绘制落地足迹）。独立编排的主地约x350～1700/z620～1600，当前**0个内部孔洞**；世界2200×1904、8px通行格，入口(650,1450)。三个region与五个stratum共同定义前坡、后侧高坡、东侧浅洼及主壳/倒伏体埋根。`route-nodes.csv`只有id/region/x/y，`connectors.csv`只有id/from/to/nodes；**13节点、14邻接段、5条连接链、2个独立环路**只描述绕行与重连，不提供地貌宽高、不反向生成地形。R7的`cells.csv`与`build-vista-web.mjs`已退出现役。

`vista-strata.ts`给出高程与地层权重，`vista-terrain.ts`合成Float32顶面；运行时足点、接触阴影与身体支持消费实际三角重心高程。`vista-boundary.ts`与`vista-cliff.ts`共用有效轮廓及顶缘顶点。`vista-rocks.ts`保留不可走主壳wall(970,1080)、倒伏体fallen(1310,1315)与一块来源剥片：主壳三层、倒伏体两层有限厚板有实际埋根、出挑下表面及障碍足迹。model将wall/fallen合为隐藏主物代理，材质`colorWrite:false/depthWrite:false`，仍`castShadow:true`，主壳三层床保留同源碰撞；代理不写可见颜色或深度，不会叠在绘制外形前。fallen旧两床仅投影，其实际阻挡来自`painted-footprints.csv`独立24点宽浅基底：前沿按绘制底缘沿32°视线落到实际terrain，后沿收回4～60单位；不得继续用旧埋尾床碰撞。小剥片独立可见，继续用rock材质。只有一个可走高度场；主物和下方景观均不提供第二层通行。

[几何报告](qa/artifacts/iteration-23/vista-r8/terrain-check.json)记录5184顶面三角、高程11.472～105.065，总体及路线身体带最大坡度约.251254，分别满足<.6与<.3；6459次完整身体采样、268次网格射线及1712次长扫掠通过。664个实际Float32边界顶点与崖顶高程误差0，断面厚度约92～124.352；四处局部sections进入主崖网格。该报告证明对应版本的几何与支持，不证明绘制轮廓、遮挡读法或画面品质；最终运行证据另记录源/资产哈希。

`vista-material.ts`的ground材质使用`ground-atlas-r8.png`唯一地貌绘制图。scene调用`setSurfaceTexture`转交所有权，并把实际geometry boundingBox传给`setVistaAtlasBounds`；shader按世界xz边界归一化采样一次、翻转图像纵轴，Texture使用clamp与线性mipmap，**不平铺，不把地表图复用到主物/侧壁**。真实法线与阴影仍参与克制的体积调制。小剥片、下层根体和切面保留`createVistaMaterial(role)`及距离空气混合接口。第六张资源`cutface-r8.png`已由scene调用`setRockTexture`接入：rock材质map拥有贴图，rock与cliff通过`setVistaRockSampler`的userData uniform采样同一张专用切面图，ground不借用。崖面UV为沿边距离/620与1−深度比例，shader按实际法线调制切面绘制色；小剥片使用同一硬质切面图，主物hero/fallen仍走独立绘制牌面接口。

新`vista-painted-landforms.ts`由model拥有，`setHeroTextures(hero,fallen,options)`接收两张独立Texture。主壳`carapace-r8.png`以1536×1024源图左上像素crop(40,75,1453,732)绘制480×242世界牌面；倒伏体`fallen-r8.png`crop(13,201,1494,643)，牌面280×120.4。裁边在运行时转为UV offset/repeat，不离线改图；底部中心锚在各实际障碍最前z及该处实际地表高度。牌面固定x旋转−32°，不随人物或镜头转向，不宣称正交相机。材质为不透明MeshBasic、`depthTest/depthWrite:true`、`toneMapped:false`；alpha先`smoothstep(.50,.90)`再`.05`裁切，shader带独立cache key。可见像素写真实深度，让角色前后关系由场景深度决定；图内体积仍是绘制形象，并不等同于逐像素重建的立体表面，实际遮挡与碰撞投影一致性必须看正常行走原帧。

scene当前接入六张资源：远图`vista-r8.png`、唯一ground atlas、hero/fallen、独立`middle-carapace-r8.png`及`cutface-r8.png`。`vista-scenery.ts`由**3条真实下层根体＋1张世界固定中景绘制卡＋2层空气介质**组成。中景牌面2400×1600、48×32分段，位置(−650,−1550,−2300)、倾角−32°，接替旧光滑程序悬挑；该远处卡使用透明材质、真实depthTest但不写深度，alpha裁切与.30空气混合，不继承近景hero的不透明深度合同。三个根体首端(x,height,z)为western(410,−78,1370)、deep(750,−40,930)、response(1570,−45,1180)。最远clip-space图不写深度，彩度.92、空气混合.10；景观均不授予身体支持。

`vista-camera.ts`是长焦透视相机，工作俯角32°、scene显式跨度960，DEV可选28/32/36，distance2600、far15000；跟随焦点(x+60,y−350,height0)。绘制牌面按工作32°固定，其余DEV角度不自动重新对齐资产。原Player速度80、20×20身体扫掠不变，StagePlayer按实际视线调整绘制基底。逻辑960×640、内部1920×1280、MSAA及canvas缩放保持；ACES曝光.95、半球光1.2、主光1.4、反弹.22、补光.85，绘制材质`toneMapped:false`。这些参数不代替角色及脚前区域的实际可读性判断。 共用`stage/actor-pixels.ts`按实际相机类型写逐像素深度：正交保留原`gl_FragCoord.z − poseDepth/(far−near)`；透视由`gl_FragCoord.w`恢复viewZ，将姿态深度轴投影到相机Z后偏移，再按当前near/far重投影。两类相机切换逐帧更新uniform与分支，不能把正交线性深度偏移用于透视；像素画法、足点与物理不变。`check-actor-pixels.ts`以实际shader算式对照Three投影矩阵，并覆盖已记录的fallen前后遮挡数值反例，GPU合成及接触读法仍由专项实帧核对。

`vista-motion.ts`仍是26秒周期：中景绘制卡、下方主承体与响应根体的局部位移上限18/10/6，固定权重点零位移，响应延迟1.4秒；西根、可走地表与前景hero/fallen保持静态。静态顶点/权重预存，包围球预扩；中景是分段牌面形变，不再称真实悬挑壳厚度随动。`vista-audio.ts`沿用单一Context/BufferSource与PCM，音频时钟驱动运动、解锁前使用场景时钟；reduced-motion动作归零/静态底音，M静音不重建音源。

blur/focus/visibilitychange与Phaser事件统一暂停/恢复输入、物理及音频；SHUTDOWN/DESTROY/pagehide幂等释放资源。ground图与rock材质拥有的切面图随model释放树处理；cliff uniform仅借用切面图，不重复释放。paintedLandforms独占两张成功安装的图，替换时只释放不再引用的旧图，重复安装不重复释放，销毁后晚到图也释放。非法crop/尺寸在安装前拒绝、所有权留给调用方；两角色必须独立Texture以免UV变换串用。模块销毁先从model树移除，再释放自身材质/几何/贴图，避免树重复释放。scenery中景map随释放树处理，远景shader uniform图显式释放；各调用方不得在转交后另行释放同一GPU Texture。

只读`__livingLandmassStage.getState()`含地形/路线与`paintedLandforms`的实际图尺寸、crop、UV、世界锚点/尺寸/固定角及深度状态；`surfaceAtlas`读取实际map尺寸、wrap/repeat/offset、shader bounds和geometry bounds。`getDynamicState()`省略不变几何，保留actor/相机/AA/音频及形变anchor/flex/maxDisplacement。无测试状态写入口，无新增跳跃/攀爬、战术FOV、搜撤、库存或存档。技术、真实输入去回程、同族画法、自然感与空间记忆分别取证；当前证据及未验项见[QA](qa/iteration-23.md)，画法见[方向](art/living-landmass-direction.md)，任务见[迭代23](tasks/iteration-23.md)。正式悬海路径与旧局部不受本DEV研究影响。

## 归档DEV · 迭代23：生命大陆受力局部（DEC-159）

**DEC-160/161：以下描述已存在的冻结实现。** 用户已否决旧局部与生成概念静帧，当前制作上面的独立真实引擎场景；以下相机/地形工厂等现有接口不约束新方案。旧完整局部的运行时规则未随此研究改变，视觉验证通过后再决定保留、适配或重做。

`data/living-landmass-{scenes,supports,tension,placements}.csv`经既有codegen生成独立世界数据。`src/dev/living-landmass/world.ts`组合正式布局与单一8px三角高度格；CSV支撑控制基形及局部额外高度，`isFloor`只决定实际平面支撑。`src/worlds/living-landmass/tension-system.ts`拥有自然载荷、可撬资格、连续卸力与夹合接触。`runtime.ts`在Combat前准备同一时刻，正式命中后判接触，最后更新呈现；不新增玩家、AI、库存或物件账本。

共享Stage新增窄接口`StageWorldGeometry`及`createTerrain`、`sea:false`、`lighting`、`dynamicSupport`接点。未传参数的悬海与既有局部保持原路径；新世界不能静默回退海床。`terrain.ts`直接把权威三角格画成地面，断面和角色足点、原生翻堆、已揭晓物及效果落点消费同一高度。动态掉落只修改原几何的位置缓冲，不每帧重建。无海的Stage只绘一次世界，不多做海体的深度预渲染。玩家/落物先挂入释放树，再调用地表工厂；部分创建失败逐步清理，单个所有者析构抛错也须释放余下GPU/Observer/画布并恢复原透明度，原始创建异常保持。

`materials.ts/scenery.ts/pile-model.ts`拥有本世界的角质材质、下层承托巨体、连接与原生翻堆；近处危险/地表信息遵守真实感知，远景生命不泄露未知路线或拾获。宏观自然受力与被撬支路实际载荷分开，渲染不自行另算危险。全部实体共享一个Three场景、相机和深度。呈现按Stage生命周期释放资源，入场沿正式1200ms冻结与交控；首局部暂复用既有环境、脚步和命中音，专属音景归完整世界包。

`living-landmass.html`→`src/dev/living-landmass.ts`使用隔离内存训练、原`RiftScene`、正式搜寻/战斗/有限装备/撤离；入口不加入生产构建和随机池。只读`__livingLandmass`及连续记录供实际键鼠验收。世界DTO与呈现记忆可导出/校验/恢复，但尚未注册完整旅程的持久恢复；刷新训练页不能冒称续原局。开发入口见[生命大陆](dev/living-landmass.md)，实施/未验项见[迭代23 QA](qa/iteration-23.md)。

## 归档DEV · 迭代22：完整悬海内容包（DEC-157，用户已验收）

`data/suspended-sea-*.csv`经既有codegen生成`src/generated/suspended-sea-data.ts`，拥有两张编排、地形、自然孔、真实落水/侧溢/排水路径与七翻堆。`src/dev/suspended-sea/world.ts`校验明确世界ID、版本、种子及原子部署变体，组合`SpatialSliceWorld`并返回壳片合同/来源元信息；没有继承覆盖基类构造期的advance。真实来源为`suspended-sea`，不冒报旧图书馆；空reef不创建占地或显示实例。旧M/local数据与Vista默认不变。

`src/worlds/suspended-sea/types.ts`声明借用只读ShellView/SeaEntryView，`shell-system.ts`只拥有环境目标资格、击偏/回摆及单水源接触；没有第二个玩家、AI、库存或武器系统。`src/dev/suspended-sea/runtime.ts`将其与正式RiftScene及原SpatialSliceWorld组合：beforeCombat先prepare同一时刻，Combat按实际武器预算消费并命中，runtime再用核心与侧溢并集判水伤，afterUpdate只呈现与留存实际事件。旧world.advance继续原准备+接触路径，新runtime只调用准备并拥有唯一水源节流，不能重复判伤。注册目标返回幂等注销函数，结束/销毁不会留下旧目标。事件与异步snapshot复制借用视图，不能留可变数组引用。

RiftDevFixture显式注入1200ms入场、世界环境音、soil脚步、运行层地表和搜索物件工厂；RiftScene对短入场统一冻结物理与完整模拟，Enter跳过到同一交控态，held动作键须keyup后才恢复。只冻结自己拥有的物理暂停，Esc与已有菜单控制保持。RunController的可选getElapsedMs读取正式dev运行时钟，不计入场；未注入的旧场景沿原时钟。Phaser仍拥有真实地板、碰撞与感知；跳过的是被完整Three替代的旧地表绘制，不能跳过玩法。

`StagePresentationOptions`提供显式terrain/createPile/sea/createAttachment接点，所有未传的旧调用保持原表现。`src/dev/suspended-sea/seabed.ts`与`presentation.ts`实现沉积海床、来源翻堆、薄壳片及侧水/入场；同一个Three scene、camera、真实深度与StageVisibility负责显隐。原海体只在新world按CSV核心尺寸绘落水，附属侧流读ShellView，不独立算伤害。入场在最终合成画面上建立，不隐藏海体暴露未知地面，也不改机位/视野。薄唇显示锚点与实际命中点显式分开，排水在真实天井边下落，不生成可走的桥。

`src/dev/suspended-sea/audio.ts`读真实WaterFlowCycle与ShellView，以AudioManager的固定实例播放汇流/接地/断流/壳击；pause与destroy沿同一生命周期。六个离线合成音源注册于audio-catalog，独立生成脚本保参数与seed，源素材/公开副本一致。AudioManager新增按instanceId停止及只读voice诊断；不得以普通8轨准入阈值假称所有床轨也被严格限制为8。

来源数据`data/contaminant-sources.csv`生成`contaminant-sources-data.ts`；可选lootPoolId/allowWeapon经map-types、fixture及LootSearch传到原污染物/武器抽取。来源与品质分别抽，未知显式pool拒绝，allowWeapon=false先于首发现保障。InventoryStore仍唯一拥有揭晓物与装备，不新增背包账本。shore仅在已有build-lab-loadouts新增组合，现有五族机制不变。

`suspended-sea.html`与`src/dev/suspended-sea.ts`是独立DEV整趟入口，CREATE以后才允许probe采样；部分建场失败保留初始异常后释放原生资源。四配置、两编排、seed、实际元数据和连续事件进入同一训练记录，`__suspendedSea`提供只读状态。共享内存后端隔离正式存档，未加入生产随机池或默认构建；基地供奉往返与长期恢复在第三工作包。开发说明见[悬海入口](dev/suspended-sea.md)，当前验收见[迭代22 QA](qa/iteration-22.md)，四A持续供给仍未开始。

第三包隔离实现新增`suspended-sea-journey.html`：复用正式净化点的整备、供奉和归来冲击，在同一库存中往返悬海。默认memory页供真实多趟链验收；`?resume=1`使用独立的`coh-suspended-sea-journey:`存储空间，正式游戏存档不变。代码已按三方SHA核对合入主工程；模块/新进程路由与真实刷新、同字节重试、主动放弃/一次基地结算及下一趟移动验证通过。其它旧世界未注册完整恢复。

完整恢复分工：`RiftFrameCommit`负责POST_UPDATE整帧/500ms检查点与失败冻结，`InventoryStore`提供可选帧草稿，`SaveManager`一次写入基地/库存/世界且保留完整上一包。`commit-effects`仅延后成功呈现，机制事件保持同步。各Player/AI/Combat/Tool/Search/Run状态由原所有者导出和恢复；`rift-recovery-state`校验跨系统关系。悬海仍由`suspended-sea/recovery-validation`校验；迭代27正式2D新增`managers/rift-recovery.ts`，按原seed重建并核对生成/身体/Host核目标/搜寻节点清单，完整通过后才允许SaveManager hydrate。两种worldId显式区分，正式入口不接三维。地貌仅恢复G记忆、R重算；物理步长余数与镜头缓动保留。

`departure intent`先与beginRun/cycle同存；active续原局，终局保存独立回执，未结基地才进入PurificationScene一次冲击。run ID确定归来随机流与白板替补ID，存储失败后的重载不会重抽结果。任何未知世界或完整包损坏保留原记录。正式随机2D已注册适配；其他未适配世界不隐式获得恢复支持。


## 迭代21：正式系统的构筑对照入口（DEC-147，2026-09-11）

`build-lab.html`是仅开发环境可用的独立入口，直接挂载生产`RiftScene`。`data/build-lab-scenes.csv`、`build-lab-placements.csv`、`build-lab-loadouts.csv`经既有codegen生成`src/generated/build-lab-data.ts`，分别拥有场景几何、部署及普通配置；不复制玩家、敌人、技能或物件数值。

`src/dev/build-lab-fixtures.ts`构造完整布局及每趟新建的可变遮罩；`build-lab-session.ts`初始化隔离的普通训练库存、成长和出击；`build-lab-recorder.ts`只读正式事件和场景状态，区分实际消耗、死亡损失与中止，保存初始条件、采样、结果及训练标记；`build-lab.ts`组织配置、暂停/重开和JSON下载。页面改变配置须重开，不能继承上一趟的计时、拾获或AI。

`RiftScene`的DEV fixture替换布局输入并提供返回/暂停回调；F批另加创建前相机/视野显示配置与运行层生命周期钩子（见下）。正式移动、AI、技能消费、翻找和撤离/死亡不分叉。只读`probeBuildLabState()`限DEV fixture，供实验记录和实际输入测试观察。`SaveManager.setStorage()`将所有存储操作统一导向可注入后端，默认仍为正式`localStorage`；实验在初始化前注入内存后端，未完成的世界事务期间禁止切换存储。加载、保存、删除和失败重试均使用同一后端，不靠只替换`save()`隔离。

`RunController`的可选`onReturn`在正式出击账本结算、保存及退出事件之后执行，未提供时沿原生产归来路径。实验返回配置页，不进入基地`ImpactSystem`或供奉结算；训练库存、单趟携回不能作为完整基地循环或四A持续供给证据。刷新实验页也不是生产出击恢复方案。

2026-10-16（DEC-219）：`data/rift-player-presentations.csv` → `src/generated/rift-player-presentations.ts` 以冻结 `package.id` 选择 A。余烬脊／晶化林床／破膜盆地的三档新出发和有效 v3 冷恢复共用 `prepareR100Presentation` 预载 `public/assets/player-last-light-a/`；成功准备后 RiftScene 同步消费，取消传递 AbortSignal，其他世界不请求该资源。模型切换不修改冻结地图身份、存档 schema、20×20 身体或战斗数值。显式 DEV `playerModel=a` 仍可作隔离空手检视，不是正式出发路径。

`LastLightPlayerPresentation` 使用同源 104 帧原身体与 104 帧去右臂身体、120 帧右臂，共 328 帧；原站立／行走资产字节保持。右臂按原 Combat 的 windup/active/recovery 与 contact hold 选帧，真实肩／肘／腕和每像素深度合成，实际位移仍驱动原腿部步态；撬棍沿用现有品质／变体像素、钉真实腕点，前后层随腕深度，手套覆盖握柄。Rift展示统一为脚锚0.8倍：身体/接地/手套/持具、肩灯/腕点/受光空间偏移与步幅同步缩放；源图集、净化点、20×20玩法身体及战斗距离不变。`PlayerExternalVisuals` 将既有装备、挥击、受击 tint 与可见包围盒委托给场景表现，不新造战斗时钟。死亡取消挥击并清除闪白，场景关闭释放自有纹理。

图集深度反投影和 Y-up→Z-up 变换使像素法线、受光位置和肩灯锚点进入同一个世界灯场。材料 PNG 的 alpha 为发光数据，使用无预乘解码保留 alpha=0 的 AO。低受光非发光像素连续补偿上限28%，亮面、AO和灯不变。身体／持具在真实实体遮罩更新后，仅豁免自身 opaque 像素的地面 fog 二次遮暗；图像及 GeometryMask 临时转到 fog-local 后恢复，contact 不参与，FOV 查询与半径保持。有限验证见 [三关正式接入QA](qa/player-a-production-2026-10-16.md)。

`world-study.html`展示仓库中的世界意象与局部概念，读取`docs/art/iteration-21-worlds/manifest.json`；它和构筑对照入口均未加入生产打包入口或主菜单。开发合同见[build-lab](dev/build-lab.md)，几何/隔离/失败重试/真实操作证据见[迭代21 QA](qa/iteration-21.md)。尚未新增生产世界类型。

### M：三维长路线与正式物件反馈（DEC-156）

`data/stage-gameplay-*.csv`经原codegen生成`stage-gameplay-data.ts`，独立提供57×35格路线、两处封闭空洞、两个虫遭遇、三处翻堆及落水。`SpatialSliceWorld`接受显式`SpatialSliceData`，不传时继续使用原局部数据；自然孔、地形高度、落水接触与世界时钟仍由同一个world拥有。`stage-gameplay-fixture.ts`在创建前校验路线、种子、装配及合法敌人范围。原局部seed 7签名仍为`aa970f9f`；冻结Vista只开放local/bare，不继承新长路或技能配置。

共用`fixture.ts`按正式生成器规则映射基础敌人类型：sense_hear对应rewriter，其余为infiltrator；形态词素与基础类型的听觉预算同时核对。入口以Phaser CREATE完成事件为可采样边界，部分创建失败先记录原始异常，跳过最终状态采样再清理；不会用清理异常覆盖原因或把半建场景登记为运行中。

`stage/camera.ts`的`StageFollowCamera`保持35°俯角、yaw 0与1060世界单位跨度，按真实水平位移作有边界的平滑平移，不改变人物比例、物理或感知。死区围绕逻辑画面足点(480,385)，地图两端允许人物自然偏置；横向边界把现有海域人工侧截面保留在画幅外，并留8世界单位余量。静止转身和攻击不移动镜头；坡面高度只用于足点投影，不驱动相机起伏。`SpatialSliceRuntime`显式传入fixed/follow，原局部沿用固定相机。主光及阴影覆盖随相机平移保持相对方向，world projector使用实际Three相机。

`ToolSystem.getPresentationState()`返回`tool-presentation.ts`定义的借用只读视图：已成立的结线、压力区和声音诱饵实例、各自剩余时间、真实脉冲，以及siphon/muffle状态。显示端不能据此推进技能或消费；需要留存的观测先复制。`RiftScene`在正式模拟后将这些状态、敌人的实际控制姿态和揭晓物件品质写入呈现帧。出击结束后停止推进工具时钟，与已冻结的世界/出击时钟一致。

`stage/effects.ts`用实际状态绘制地表纤维、石块/压痕、投出壳物及真实攻击预兆，逐点采样地形并裁去无支撑位置；共享Stage实时感知纹理，不把地貌记忆当作当前实体可见性。`actors.ts`消费真实受控状态和承伤后壳缘，受伤事件与移动限制分开；压制移动不慢放攻击。`loot.ts`按正式定义及品质使用既有原生物件像素，在揭晓后显示实际物件。效果自身释放Points等GPU资源，不销毁借用的地形感知纹理。

首次长路实图暴露旧海层把地貌记忆投到连续高程查询面，产生矩形透明块，并额外显露旧岸壁。第一轮仅改为从实际表面取G后仍有栅栏；同帧几何/视线重建确认这些位置的即时视线均为0，退海仅由G驱动。M最终从海层彻底移除G退让：连续参考和不透明深度补偿都只消费R当前视线。G仍留在Terrain地貌记忆中，只有自然海孔或当前视线打开前方海体后，才看得到相应暗地貌。下沉面当前视线补偿保留，纹理查询须在有效世界UV内，不能靠ClampToEdge外推。没有新增地面/深度代理、扩大FOV或改变海体几何。

`stage/support.ts`明确当前能力：普通白板撬棍、insect_remnant/infiltrate地面体、bare/melee/light三组配置中的stitch/compress/siphon/kindle/muffle。未实现形态拒绝入场，不用同一虫模型代画。武器显示读取Combat当前整次挥击定义；相位内进度须从整次elapsed扣除前相位时长，末次耐久耗尽也保留完整收招。相关边界由专项检查与[长路线实机QA](qa/iteration-21-gameplay.md)分别验证，不据支持矩阵宣布全目录适配。

入口仍为独立DEV，记录route/loadout/cameraMode及`r8-stage-gameplay-foundation`。正式持久存档、完整悬海世界与基地循环尚未接入；四A持续供给仍NOT-STARTED。完整视觉合同见[三维游玩方向](art/iteration-21-worlds/stage-gameplay-direction.md)。

### K：Stage的开敞空洞、权威视线与海体显露（DEC-155）

`RiftDevFixture.createSightGrid(layout, physicalGrid)`是显式依赖注入口，未提供时继续使用原TileGrid。`src/dev/spatial-study/stage/sight-grid.ts`只将内部封闭VOID视为空气；外缘/越界/WALL仍遮视，底层版本变化需要重新分类。入口仅Stage提供该工厂；Vista与生产默认不启用。正式Visibility、AI视线、战斗和视线型工具/Host查询消费同一OccluderGrid，范围/角度/数值不变。

`src/systems/ai/physical-grid.ts`从WalkGrid派生身体通行遮挡并提供AABB位移扫掠。导航直行/平滑、推退与落点使用物理地表，不能因光线穿过空洞就让身体跨过。声音诱饵落地、穿墙落地与沿连通地表的揭示维持各自现有物理合同；开敞空洞不增加地面或通路。新增检查`tools/spatial-study/check-stage-sight.ts`涵盖这种分离和默认兼容。

Stage感知纹理改为RGBA：R实时视线（含空气）、G真实地貌记忆、B真实地表成员、A常量。只记真实地表，不记空气。`sea.ts`沿相机射线查询连续高度参考上的当前视线，故没有不透明深度的空洞也可让上方海体退让；此参考不生成渲染/碰撞面。既有不透明深度继续补偿下沉岸壁的真实投影。当前空气显露随转身收回，地表/断面已知记忆和当前实体显隐相互独立。

`terrain.ts`用同一海床纹理采样接到岩壁上端，向下才渐转低彩阴面，减少独立紫色横条。固定35°机位、断面几何、海体拓扑和落水规则沿用J/R4。试验记录新增`sightPolicy`并标记`r6-open-chasm-sight`；Stage与冻结Vista从此不是仅换显示的A/B，不能拿同数据签名声称视线规则完全相同。

### L：北沿侧面材质分面（DEC-155跟进）

`stage/materials.ts`新增仅岸壁使用的`sectionTexture`，沿既有侧面UV提供稀疏向下裂隙；原stone/cloth/shell纹理不变。`terrain.ts`把岸色延续限制在1.5–7世界单位薄唇内，其下用较暗的侧面受光，不再延续大面积地面横纹。材质仍经过原感知/记忆/根部衰减；不改几何、物理、海体显露或K的RGBA合同。仅调现有材质模块，无新玩法接口和UI。记录版本为`r7-north-shore-material`，sightPolicy仍是K规则。

### J：已选定三维方向的场景打磨（DEC-154，K之前记录）

用户认可三维像素舞台作为后续方向，Vista冻结于`fab67e2`的R4源码；这次调整仍仅在DEV局部，不自动将正式RiftScene/净化点或其它世界切换到Three。

`stage/palette.ts`拥有Stage的海、地层与灯光色彩常量。`sea.ts`在既有最近表面深度/14px海体拓扑上，用不同速度的宽尺度变形组织连续暗面和少量宽流光；移除没有再被使用的水纹纹理分配。水体体积、自然开口、统一高度反投影和`water-flow.ts`危险对应关系不变。角色依旧是实际像素绘制，HUD不换皮。

`stage/void-section.ts`只为真实FLOOR/VOID边界生成下沉地层，不对普通未知地面生成实体。断面顶点焊在原8px地表边界，向地层内部收折并下沉，末端无底盖；断面顶点的`stageAnchor`固定在所属岸边FLOOR内，`StageVisibility`沿该实际岸边继承可见/记忆状态，不能采屏幕投影点作为远处地面。变深只改变显示，不添加通行层/碰撞体、FOV通道或内部景物。各岸在同一相机深度中自然遮挡，不用overlay强行露出。

首次完整实图仍看不清断面，最终补正：Stage每帧先把已通过正式显隐/地貌记忆裁切的不透明场景绘入固定960×640离屏颜色/深度目标，再完成海体合成；第二次绘制复用阴影，不重复阴影重建。海材质通过深度纹理与相机逆矩阵取得实际可见表面位置，仅对低于同源地形2–7px的下沉面补透光，沿用原地面显露，防止把全部记忆地貌描成地图轮廓。深度目标由Stage创建、销毁，无第二份模拟/感知状态。已知断面材质另提供随贴图变化的有限暗部漫反射下限，再经过正式感知/记忆和根部衰减；不使用固定自发光板或填洞。

新材质/断面/灯光均只供Stage使用，冻结的Vista、共用CSV、world与水流规则保持逐字节一致；正式模拟依然唯一。最终实机与几何证据见[空间QA](qa/iteration-21-spatial.md)，剩余总计划仍见[扩展总台账](progress/content-expansion-plan.md)，四A持续供给未启动。

### H/I：两个完整空间局部（DEC-152 / DEC-153，开发试作）

`spatial-slices.html` / `src/dev/spatial-slices.ts`是新DEV入口。五张`data/spatial-slice-*.csv`经codegen生成`spatial-slice-data.ts`：真实31×27格环床与中央VOID、生产虫和翻堆、落水周期/不规则轮廓、五处自然海孔。`SpatialSliceWorld`唯一拥有自然孔、海体上下表面、局部前腹上卷、真实落水多边形与世界时钟；两个呈现不各自决定伤害范围。泛化fixture复用原布局构建，验证出口及每个巡逻点可达。

`SliceRuntime`接生产RiftScene的DEV生命周期。只读呈现帧包含玩家/敌人的正式位姿、挥击时钟、翻找/地面拾获/撤离、已生效受击及死亡事件；`CombatSystem`与`LootSearchSystem`仅补只读显示查询。`setWorldProjector`让已有屏幕方位提示使用当前呈现相机，不修改输入、碰撞或AI。

方向I的`stage/**`使用方位0、俯角35°的正交Three相机，角色、虫、地面、礁体和悬海走同一坐标/深度。Phaser仍运行唯一模拟与相机生命周期，原canvas仅隐藏像素输出；独立Three canvas对齐相同逻辑画幅且不截获指针。水体14px网格每点共用海柱/顶底法线，轮廓交点缓存并二分到子像素，避免每个三角面重复采样；流动孔的瞬时位姿由世界缓存。水体先写最近表面深度，再以相等深度着色，避免透明体背面穿出；上下表面与侧腹共享端点。只对见过的地貌缓存极暗轮廓，独立于实时感知，不反向写入正式FOV或放宽敌人显隐。结算后仅模型死亡余动画最多继续1秒，正式世界、危险与记录时钟保持冻结，暂停同时冻结余动画。销毁恢复canvas/projector并释放GPU对象。

方向II的`vista/presentation.ts`保留正式角色与正俯视操作。`void-regions.ts`从地图边界洪泛识别外部；可见外缘建立远景可见性，随玩家距离衰减，远处形体与近处光影共享世界位置。**内部VOID不可显示水、巨物或深层地貌**，最后以不透明未知面收口。海体自然孔仅影响前景水，不能新增道路或扩大实体视野。

I批增加`ground-height.ts`/`ground-mesh.ts`：8px网格的同源三角形插值供海床、人物/虫脚、拾获、礁骨、出口与落水使用，CSV提供五条坡脊/低地。浮点高度纹理供水材质反投影到真实海床；无跨层物理。`actor-pixels.ts`绘制有限色板的实际像素，同时提供像素姿态深度；`actors.ts`以alpha裁切和gl_FragDepth写入真实深度，保留生产动作时钟。`water-flow.ts`只改变表现：供水→下落前沿→断流→尾水落尽，接地危险时窗与旧规则逐毫秒一致。

两线继续使用内存训练session与正式归来/死亡账本，`__spatialSlices`只读观测和记录；Three仅由DEV入口引用，尚未进入生产场景或默认镜头。构图与操作验收均需新的实际画面，旧R1/R2测试不可继承为新视觉通过。入口、验证与边界见[空间局部合同](dev/spatial-study.md)及[QA](qa/iteration-21-spatial.md)；四A仍未开始。

### F：悬海空间研究（DEC-149 / DEC-150，R2历史）

R1空间视觉被用户以30/100否决；旧功能证据不继承为R2视觉PASS。`spatial-study.html` / `src/dev/spatial-study.ts`为DEV入口，沿用内存训练session、正式RiftScene与事件记录器。三张`data/spatial-study-*.csv`经codegen生成`src/generated/spatial-study-data.ts`，拥有地形、部署、海体基准高度、礁石及落水危险周期；不复制敌人定义。

`projection.ts`：B为主研究机位，zoomX=1.5、zoomY=.78，地面Y压缩.52；高度Z按`sqrt(1-k²)/k`投影。A为真实正俯视技术对照（k=1、高度投影0），取消人工侧边。`SpatialBillboardBridge`只包装显示对象的渲染父矩阵，按真实脚底补偿直立，不改对象位置、scale、20×20物理体或相机目标，销毁恢复原方法。仍只有Z=0行走平面，无自由相机或跨层寻路。

`sea-geometry.ts`生成随时间形变的闭合上下表面、圆转侧腹与独立下落水片；右侧前腹远退上卷，真实空气间隙露出体内源口，禁止用源点透明补丁。`sea-raster.ts`使用三角形重心深度光栅化；主体与下落体分别保存像素、表面类型与同度量深度，较大值靠近相机。`sea-volume.ts`封装复用缓冲、移动材质和只读统计。原`material.ts`侧边带已删除。既有`assets/sea-water-r1.png`作为动态UV材质，水片采用沿下降方向拉长的流束采样，生成来源见[材质记录](art/iteration-21-worlds/spatial-materials.md)。

`volume-composite.ts`按真实深度合成两类水面，仅改变玩家附近水体的透明度；不擦除原地面迷雾。`presentation.ts`组织海床、原Fog下的折光/接地泡沫（depth4）与水体（depth51）。礁石整体按`getGroundVisualDepth`参与原脚底排序；`VisibilitySystem.revealProjectedTerrain`在原Fog重建后，仅按可见礁石自身的不透明轮廓与基部可见性消除对应蒙层。礁石本体覆盖这些像素并保持实体排序，再由海体遮挡；逻辑FOV、地面查询、敌人显隐不改，不清出轮廓之外的地面雾带。

`water-curtain.ts`是周期与伤害接触的唯一状态。玩家逻辑中心进入CSV椭圆（144×88）并达到接触相位才调用正式`CombatSystem.applyHazardHit`；外接矩形角安全，按interval限频，结束后不施伤。同步致死结算后的microtask归档保留最后一次生效命中。礁石唯一碰撞墙格为25:16，旧并行墙已移除。

只读`__spatialStudy`提供生产状态、实际相机、身体碰撞、几何上下界、源口、深度、危险相位及事件；100ms采样可导出。DEV撤离穿雾定位光半径8，真实触发距离不变。入口不写正式存档、不进入基地供奉循环、未加入生产构建或默认镜头。开发合同见[空间样板](dev/spatial-study.md)，独立验收见[空间QA](qa/iteration-21-spatial.md)。**四A持续供给仍未开始，四A通过前不进入四B扩产。**

## 迭代19武器、供奉与统一物件（DEC-142，2026-09-09）

`src/art/crowbar-pixels.ts`输出32px世界武器与48px图标；正式成品由 `data/weapons.csv`、`weapon-qualities.csv`、`weapon-attack-profiles.csv` 经codegen生成，十款均已接玩家持握、地面与库存。`PlayerWeaponRig`绕握点以0.68倍率显示，动画沿用已获认可的身体动作。

`InventoryStore`是物品实例、位置、供奉槽、装备引用与出击账本的唯一所有者；`ContaminantSystem`只适配既有技能效果与事件。`EquipmentLifecycle`由武器/污染物各自payload唯一持有，不存重复镜像；`equipment-lifecycle.ts`统一查定义、创建未供奉/就绪武器。`getOfferingItems`投影完整槽位，`slotOffering` / `finishOfferingImpact`支持两类物件；技能引擎的旧污染物槽投影保留同样索引，武器以null占位，附加充能通过快照ID作用到完整槽位。

归来先完成 `ImpactSystem.run` 的防御和模块伤害，再以相同槽位快照统一充能与转化；武器没有虚构防御效果。正常冲击、收益、潮汐与baseSettled一次世界事务保存。世界供奉环装填档统计完整物件槽，不能只看技能投影。

`CombatSystem`在首个合法接触通过 `consumeWeaponUse` 先保存一次消费，同挥多目标只扣1；最后一次仍以冻结的 `swingWeaponId` 完成全部伤害与回收，随后卸去持武层。场景订阅领域状态刷新装备/HUD；无武器不能继续挥击。训练场同一计数，重开创建就绪满次训练实例；训练保存隔离。

`SaveDataV2.inventory` 内部schema版本2包含武器供奉和余次。旧内部v1无字段武器仅一次迁为就绪满次，原技能进度保留，后续加载不补满；畸形行/非法引用拒绝加载。活动出击的刷新/退出政策尚未确定，不能自动套死亡处罚。

`StatusPanel`的物件页嵌入 `InventoryPanel(catalog)`，统一总览并导航供奉；`InventoryPanel(prepare)`仅在裂隙入口装配，真实人物关联一个武器位及动态主动/被动槽；`InventoryPanel(rift)`只整理本趟拾获和附近物件。`InventoryPresenter`只投影同一领域实例，B独立库存已下线。净化点无重量上限/读数；出发校验真实携入负重，裂隙总重包括装备与拾获，打开Tab不停世界。

`src/art/contaminant-icons.ts`持有18类24px硬边物件图标，报告/供奉/备行/HUD共用 `contaminantIconUrl`；`tools/inventory/export-contaminant-icons.ts`导出PNG/SVG与contact sheet，并验证CSV覆盖、唯一轮廓、色板和透明边界。`RiftHud`按实例ID而非类型绑定装备与余次，保持空槽，避免同型技能串位。

正常出发→真实翻堆→撤离/死亡→归来结算已接通。`FieldLootInventory`持有可见附近地面投影、E取得与交换，`LootSearchSystem`揭晓新武器必须调用未供奉工厂。中断政策已锁DEC-158，悬海独立旅程已实现完整恢复；旧世界仍只有活动账本保护，不能把这项保护视为恢复完成。当前规格见 `system-field-inventory.md`，验证见 `docs/qa/iteration-19-unified-equipment.md`。

## R4-C 当前实体占空合同

R4-D尘絮返工：`dust-flow.ts`只负责可绝对时间重建的独立絮簇位置/尺度/朝向；`volume-presence.ts`缓存朝向基向量并采样同一破碎密度场；`volume-paint.ts`在絮簇局部坐标绘制稳定身份的纤维/卷片。没有额外粒子碰撞系统或装饰层的无形危区。

用户已批准 `gas_mass` 气团、`mist_bank` 雾团、`dust_swarm` 尘絮群进入敌人检视室和正式裂隙；余响保留原行为及画法。当前生产13基底（6地面、3漆、4空），所有占墙、散光、间距及街具继续仅历史gym。每图占空仍1名额；听觉主轴仍恰好1个占地巡游。

128正式种子当前结果：197个去别名形态行为组合、27个行为键、460个理论候选、382个职责可分配组合。占空实抽气团40、雾团27、尘絮群44、余响17；全量局部宿主审计7680个相位样本无空部署。计数不等于独立物种，美术品质由人审。

三实体的家族能力与地图权重由CSV生成；`contamination-volume-profiles.csv` → `contamination-volume-data.ts`拥有休整/聚合/释放/散开时长、半径、扫动范围、通行间隙及危险阈值。气团向内压缩后短促外胀；雾团以不同长短与漂移频率的非镜像薄层分流重聚，保留24px穿行通道；尘絮群旋聚、短扫、散开。新三者固定空间宿主并由自有周期变形，不叠加旧`dingLiveRect`微变形；余响沿旧路径。

`src/generation/terrain-safe-volume-seat.ts`在候选走廊内部求完整可走的轴对齐矩形，至少2×2格，优先面积大、同行列稳定决胜。可尝试所有走廊；没有合法座位则生成器重试该图，不能静默丢弃占空名额。Host/实际关卡/检视复用同一个纯选座函数；新presence的局部矩形全周期固定。额外保留尘絮扫动限幅，只在建立场时确定全轨迹范围，不在失败帧瞬移到上一位置。

`src/systems/volume-presence.ts`提供预分配`VolumePresenceFrame`、`createVolumePresenceFrame`、`updateVolumePresenceFrame`、`sampleVolumeDensity`和`isVolumeDangerousAt`。纯场包含世界坐标分量、相位/进度、活动门、危险门、实际可走核心位置；低/中/高覆盖仅影响材质和内部运动，不改变命中几何，不依赖另一个随机种子。所有实体密度先裁去墙/VOID；伤害、视野惩罚和脚下污染反馈读取同一危险采样，不能以外接AABB整盒收费。气/雾/尘只有release相位且实际节律/反视门打开时启用原`volume_field`混乱与视野通道；其他相位提供清晰安全节奏，不新增HP伤害或第二套计费。

Host `getVolumePresenceFrame(id)`返回新三者权威帧；余响返回undefined、保持旧合同。反视在实体外沿视线采样实际密度，在实体内部保留看向实际核心的角度条件；空隙和背墙不触发唤醒，转头可以休眠。可打核只能在可走且有实体密度处，雾层通行空隙中不凭空放核。

检视 `setVolumePreviewTime(id,timeMs,activeOverride?)`仅用于演示定格，null恢复正式时钟；`volumeTimeAtPhase`与`getVolumeProfile`提供同一周期的绝对时刻。离线renderer使用`FormVisualPose.volumeTimeMs`，真实Host存在时始终以权威帧为准。context可显式演示活动形体，arena和正式裂隙不传override。模型形态和污染三档仍待用户审美判断，机器检查不代替美术PASS。

## 历史 R4-A 移除阶段（DEC-129）

R4-A移除阶段当时只保留10个生产基底：6占地（虫、人形、兽、蠕虫、有机残影、残茎）、3占漆（菌毯、油膜、灰幕）、1占空（余响）。占墙整体退出生产；门框、墙锈、散光、间距与街具均仅保留历史gym兼容，敌人检视室不得展示。该阶段未实现新增项；当前已按上节R4-C批准新增三种实体占空。

R4-A移除阶段128正式种子结果：181个去别名形态行为组合、28行为键、424候选、346职责可分配；听觉全在地面（128图/128只），无墙宿主，当时所有占空皆余响。6地面家族/14主形/42覆盖配置不变。组合数不是物种数。

`contamination-substrates.csv`的scope是生产与检视目录共同来源；`contamination-dialects.csv`清除退休权重，`contamination-encounters.csv`墙听觉为0。`pickYiOrDing`同时检查生产family、权重和钉点，缺走廊不会回退墙；`supportsRuntimeForm`拒绝gym-only基底，成句也不能复活退休项。旧Host墙/散光/间距渲染与建筑选座模块仅兼容历史gallery，不删保留机制，也不冒充生产。检视室退休query回到虫，R4-A同场景环境当时仅3漆与余响，无墙座位前提。R4-C新增占空已注册，见上节。

下文I3–R3进度记录是历史，当前集合与分配以本节为准；未被R4改变的漆裁切、核选座和动作机制继续有效。


## 技术选型

| 层 | 选择 | 理由 | 备选 |
| -- | ---- | ---- | ---- |
| 游戏框架 | Phaser 3.80+ | 最成熟的 Web 2D 框架；内置物理/输入/音频/相机/场景管理；社区最大（AI vibe coding 友好）；TypeScript 支持完善 | PixiJS（仅渲染，需自建一切）、Excalibur（社区小） |
| 语言 | TypeScript (strict) | 类型安全 + AI 生成代码质量更稳定 | - |
| 构建工具 | Vite 5+ | 热更新快、零配置 TypeScript 支持、构建速度适合游戏开发迭代 | - |
| 物理引擎 | Phaser Arcade Physics | 俯视角 2D 够用（AABB 碰撞）；轻量；无需刚体旋转/多边形碰撞 | MatterJS（过重） |
| 寻路 | 自实现 A* (grid-based) | 地图是 tile-based，A* 实现简单且可控；避免外部依赖 | EasyStar.js（可作 fallback） |
| 可见性 | 自实现 Raycasting | Darkwood 式有限视野是核心体验；需精确控制光照形状和遮挡 | Phaser Light Pipeline（不够灵活） |
| 地图生成 | Voronoi + Cellular Automata 混合 | 宏观 Voronoi 切不规则碎片区域（世界观"时空碎片"）；微观 CA 生成有机洞穴地形；碎片间窄裂口连接；兼具方向感和探索感 | BSP（过于规则/建筑感）、WFC（调参困难） |
| 存档 | LocalStorage + JSON | 最简方案；单存档够用；无需后端 | IndexedDB（数据量大时升级） |
| 音频 | Phaser 内置 (WebAudio) | 框架自带，跨浏览器兼容已处理 | Howler.js（如需更精细控制） |
| UI (游戏内 HUD / 屏幕空间读数) | DOM overlay，挂 `#dom-ui-root`（与画布对齐） | 角锚 HUD 必须跟 letterbox/缩放走同一套根。Phaser `scrollFactor(0)` 不免除 camera zoom，会把四角甩出画面 | Phaser Text/Graphics 仅用于钉世界坐标的标记 |
| UI (复杂界面) | 原生 DOM overlay | 管理面板用 DOM 构建；不引入 React/Vue | - |
| 国际化 (i18n) | 自实现 JSON + TypeScript | 文本量有限（<300 条）；自实现零依赖、类型安全、无学习成本；支持简体中文/英文 | i18next（过重）、typesafe-i18n（额外构建步骤） |
| 部署 | 静态文件 (Vite build) | 产出纯静态文件，可部署到任何静态托管 | - |

### 屏幕空间 UI 挂载（本游戏填充）

屏幕空间读数与 DOM 面板一律挂 `#dom-ui-root`（`getDomUiRoot()` / `bindDomUiRootToGame()`），与画布 letterbox/缩放对齐。钉世界坐标的标记才走 Phaser 世界层。禁止用 `scrollFactor(0)` 在 `camera.zoom ≠ 1` 下画角锚 HUD。新 overlay 不要挂 `document.body`（小地图 / 场景过渡 / 失焦层已迁到 `#dom-ui-root`；debug 可仍挂 game-container）。共享样式入口：`src/ui/dom/panel-styles.ts`（`.game-panel` 墙机 + `.device-plate` 裂隙随身罩）。视觉基线：`docs/design-notes/ui-art-overhaul.md`。

DEC-119 新增开发验收入口 `ui-review.html` / `src/dev/ui-review.ts`：只在 DEV 实例化，复用生产场景和面板，内存示例状态覆盖空库与完整库存；该文档内隔离 SaveManager 的读写/删除，不访问正式存档。场景切换直接调用 SceneManager，避免 ScenePlugin 的延迟 stop 关闭刚重启的场景。入口不加入生产构建，也不挂主菜单。主菜单宣传图 `public/assets/art/menu-last-light.png` 经 BootScene 加载，由 MainMenuScene 按 960×640 构图显示；生成记录见 `docs/art/prompts/menu-last-light.md`。


### 净化点地面深度排序（DEC-120）

新增src/systems/ground-depth.ts：GroundDepthSorter(targets).update()按groundY回调及稳定id排序，向各applyDepth回调分配[20,38)内的实体基准层；每组附属层偏移小于1，最多18组，拒绝重复id。只在名次变化时写depth。此模块不依赖Phaser，也不接管场景生命周期。

PurificationScene拥有排序器，注册五台直立装置和Player，在Player.postUpdate之后同步，shutdown释放。Player.getGroundY()取固定中立脚底；Player.setGroundDepth()同时调整FacingLagGhost、主体和PlayerLampAura。PurificationModuleEntity.setGroundDepth(base,floorDepth,readoutDepth)统一主体/发光/读数，getBodyDepth()供短时修复闪光跟随；OfferingStandVisual/GrowthConsoleVisual.setDepth()接入同一排序。地面光池5、裂隙贴花1、世界生命读数40、遮罩50独立。RiftScene/Gym不调用新排序接口，原默认层级保留。

I12-C新增src/systems/purification-collision.ts：物理底座参数与五台装置位置同源，PurificationCollision管理静态组/collider；PlayerConfig.body可选矩形覆盖，净化点使用脚底12×8，裂隙保留默认体。装置碰撞和边界组的销毁须兼容Phaser先完成场景清理的顺序。BoundaryShape保留原角向cos钳制，追加真实局部安全圆盘极射线约束，补偿脚底体、8px边界方块、0.98内缩和1°角查表误差，地表/视野/碰撞仍共用唯一形状。

开发验证使用ui-review.html?sample=spatial：十个前后定位按钮、八向短时行走、真实E交互与最高潮汐按钮，驱动生产对象/输入与postUpdate；只读实际depth作诊断。沿用开发页存档隔离，不进入生产构建。

## 项目结构

```
src/
├── main.ts                     # 入口：创建 Phaser.Game 实例
├── config/
│   ├── game-config.ts          # Phaser 配置（分辨率/物理/场景注册）
│   └── constants.ts            # 游戏平衡常量（集中管理，方便调数值）
├── scenes/
│   ├── boot-scene.ts           # 资源预加载
│   ├── main-menu-scene.ts      # 标题画面
│   ├── menu-entry-transition.ts # 首页入场音画交接；new/continue两种节奏
│   ├── main-menu-atmosphere.ts # 首页炉火、肩灯、裂纹发光与尘，随场景释放
│   ├── main-menu-actor.ts      # 原图人物轮廓mesh待机与局部补底
│   ├── rift-scene.ts           # 裂隙探索（核心玩法场景）
│   ├── purification-scene.ts   # 净化点管理（基地场景）
│   ├── rift-entrance-visual.ts # 裂隙入口世界内外形（地面裂缝贴花；生产默认卡 5）
│   └── offering-stand-visual.ts # 供奉台世界内外形（卡 I 环；生产默认 DEC-115）
├── systems/
│   ├── purification-collision.ts # 净化点薄底座、脚底配置及场景物理生命周期
│   ├── ground-depth.ts         # 净化点按地面接触点排序；附属光效归组
│   ├── visibility-system.ts    # 视野/光照 raycasting（RiftScene + PurificationScene 共用）
│   ├── boundary-shape.ts       # 净化点边界几何：潮汐驱动的极坐标压力 blob（形状唯一真相）
│   ├── boundary-breath.ts      # 边界局部压力冲击与膜变形（纯视觉叠加层）
│   ├── boundary-atmosphere.ts  # 净化点边界外黑暗+模糊内容周期渲染（跟随 boundary-shape）
│   ├── procedural-surface.ts             # 裂隙地表逐像素程序化生成（DEC-018）；氛围簇应用已下线（DEC-104）
│   ├── cluster-pulse.ts          # 对照用：菌毯/灰幕旧皮呼吸；出击地面不再挂整图呼吸
│   ├── procedural-purification-surface.ts # 净化点地表逐像素程序化生成 + 边界 vignette
│   ├── last-light-interaction.ts # 正式净化点七处世界操作边、可达资格与主目标滞回
│   ├── interaction-trigger.ts  # 历史通用overlap抽象规划，非正式Last Light入口
│   ├── ai/
│   │   ├── state-machine.ts    # 通用 FSM 框架
│   │   └── behaviors.ts        # 具体行为（巡逻/警觉/追击）
│   ├── chaos-system.ts         # 混乱值计算与惩罚
│   ├── combat-system.ts        # 战斗逻辑
│   ├── contamination-host-system.ts # 乙缝核 / 丙簇核 / 丁体积（无第二 FSM）
│   ├── loot-search-system.ts   # 裂隙翻找读条（迭代 10；取代 overlap 触碰拾取）
│   ├── loot-search-presentation.ts # 翻堆外观 / 揭晓粒子（随碎片配色）
│   └── pathfinding.ts          # A* 寻路
├── entities/
│   ├── player.ts               # 玩家实体（移动/输入/状态）
│   ├── player-sprite.ts        # 旧方块人（boot 别名；不再驱动 Player）
│   ├── player-sprite-dense.ts  # 玩家加厚程序像素（出击成品，DEC-068）
│   ├── player-lamp-aura.ts     # 玩家灯尘/脚底暖斑（叠在加厚像素上）
│   ├── actor-motion.ts         # 步态帧选取 + 转向滞后剪影（不改玩法朝向）
│   ├── enemy-factory.ts        # 敌人工厂（渗透体 / 改写体，同一实体；迭代 3 甲带 ContaminationForm）
│   ├── infiltrator-sprite.ts   # 渗透体 32×32 密像素（成品，DEC-066；碰撞仍 20；I3-E 后为默认课回退）
│   ├── contam-flakes.ts        # 敌人青绿脱落尘（往外/下飘，非暖灯尘）
│   ├── rewriter-sprite.ts      # 改写体 32×48 程序像素（成品，DEC-066；I3-E 后为默认课回退）
│   ├── form-renderers/         # 污染体生产视觉层（方案 D；d-mixed + d/**；d/genome 占地基因谱；d/paint-genome 占漆拓扑；d/gym-attach.ts 练习场跨层分发；I5-J 出击占地 = attachJiaGenomeD；I7-S 出击油膜 = attachBingPaintGenome）
│   └── purification-module.ts  # 净化点三模块世界实体（核心 / 净化器 / 储藏走贴图；缺失回落几何体）
├── generation/
│   ├── outline-mask.ts         # C1：生长+腐蚀陆地掩膜（VOID / FLOOR）
│   ├── ruins.ts                # C2：按碎片语法落情景墙
│   ├── masses.ts               # C2 质量语法参数向量（I6-P 三预设等价；I6-Q 放开档位，簇是参数点）
│   ├── preview-paint.ts        # 画廊整图漆；裂隙地面烤一次（污染缺省崩坏簇）+ 天空/尘点低分辨率叠层
│   ├── palette-quantize.ts     # 色温分组 + 组内量化（I6-B；地面/敌人共用；I6-C/D 已接；DEC-110 残骸格）
│   ├── cie76.ts                # CIE76 ΔE*ab 共享实现（I6-E 地面闸 + I10 堆对比度闸同一份）
│   ├── dual-path.ts            # 规格 21 换路机器判定（生成器与 check:layout 共用）
│   ├── fragment-roll.ts        # 每次踏入抽 contaminationAge × ruinSeverity
│   ├── rift-layout.ts          # 出击布局：锚+抖动+换路硬保证+FragmentRoll
│   ├── contamination-draw.ts   # 污染句法抽卡纯函数
│   ├── contamination-pins.ts   # 墙缘 / 簇核 / 走廊盒钉层（只读格子；禁止改 collectWallEdges 集合）
│   ├── wall-edge-path.ts       # 墙缘格集合 → 有序墙皮路径（活机制与视觉钉共用；不改 collectWallEdges 集合）
│   ├── types.ts                # OutlineMask / RuinedMask / GeneratedRiftLayout 契约
│   └── index.ts                # 生成器出口（布点后续批次追加）
├── managers/
│   ├── game-state.ts           # 全局游戏状态（跨场景持久）
│   ├── save-manager.ts         # 存档读写（LocalStorage）
│   └── audio-manager.ts        # 音频播放控制
├── ui/
│   ├── contaminant-names.ts    # 残渣/工具中文名单一入口
│   ├── minimap.ts              # 裂隙圆形局部窗口（挂 #dom-ui-root）
│   └── dom/
│       ├── panel-styles.ts     # 共享面板样式层：全部 DOM 面板的单一 <style> 注入点
│       ├── rift-hud.ts         # 裂隙读数（DOM，非 Phaser hud.ts）
│       ├── rift-pressure-readout.ts # 右上三行点阵数字与连续压力色，DOM等价文本保留
│       ├── detection-pulse.ts  # 裂隙屏缘被发现干涉（#rift-detection-rim）
│       ├── encounter-narration.ts # 遭遇识别旁白（#rift-encounter-log）
│       ├── purification-hud.ts # 净化点贴顶装置读数 + 底栏提示条（.device-plate）
│       ├── module-identity-strip.ts # 三模块身份带 HTML（墙机同族）
│       ├── allocation-panel.ts # 净化点薪柴分配界面（DOM）
│       └── status-panel.ts     # 存续报告
├── i18n/
│   ├── index.ts                # i18n 初始化 + t() 函数导出
│   ├── types.ts                # 翻译 key 的类型定义（自动推导）
│   └── locales/
│       ├── zh-CN.ts            # 简体中文（默认语言）
│       └── en.ts               # English
├── core/
│   ├── event-bus.ts            # 类型安全的事件总线
│   └── object-pool.ts         # 通用对象池
├── utils/
│   ├── math.ts                 # 数学工具（向量/角度/距离）
│   └── random.ts              # 可种子随机数生成器
└── types/
    ├── game-types.ts           # 核心游戏类型定义
    ├── events.ts               # 事件类型枚举 + payload 定义
    └── save-data.ts            # 存档数据 schema

tools/
├── art-pipeline/               # 构建期离线美术资源后处理与机器验收工具
├── csv-codegen/                # data/*.csv → src/generated/*.ts
├── gym/                        # 陈列馆目录等练习场机器闸门
└── contam-preview/             # 论证一次性预览/量化（迭代 5）；不进 src/**，不进游戏包
```

## 构建期美术资源后处理工具

`tools/art-pipeline/` 是构建期/离线工具，独立于游戏运行时的 `src/`：它读取游戏层的后处理配置与锁定色板，处理外部生成的**单块资产原始图片（一张图 = 一个 tile 或一个 sprite）**并验证产物，不会被游戏打包或在 Phaser 场景中运行。整场景概念图只用于美术方向验证，不经此管线、不参与平铺。

- `npm run art:postprocess -- --config <配置路径>`：按配置执行资源后处理。
- `npm run art:verify -- --config <配置路径>`：执行机器验收；退出码为 0 表示通过，非 0 表示不通过。

具体游戏的尺寸、色板、处理阶段和验收阈值存放于 `docs/art/pipeline.*.config.json` 与 `docs/art/palette.json`，不写入通用工具代码。正式视觉资产的职责约定为：美术 Agent 维护配置与验收标准，程序 Agent 运行命令，人执行外部生图并完成最终审美判断。

## 外形基因谱论证工具（不进游戏）

`tools/contam-preview/` 是迭代 5 的一次性论证预览（现状甲/丙、原型骨架、方言对照、粗占格测量）。用 Phaser 桩在 node 里跑，**不进 `src/**`，不会被游戏打包**。生产实现必须另写；生产闸门是 I5-H 的 `check:contam-distinct`（已交：测 `bakeJiaGenome`，禁止 IoU）。地面青绿测量已吸收进 `check:contam-floor-contrast`（I6-E 已交；`measure:ground-teal` 是同口径包装）。`measure:l1-reach` 仍是诊断。样本在 `docs/art/samples/`。原型第三栏整只发光不采纳（DEC-088）。

## 模块通信方式

**主模式：类型安全事件总线（Event Bus）**

系统之间通过事件解耦。不允许系统 A 直接 import 并调用系统 B 的方法（管理器除外）。

> 事件契约的唯一真相是 `src/types/events.ts`（`GameEvent` 枚举 + `EventPayloads` 类型映射）。以下示例摘自该文件的现状，如与代码不符请以代码为准并回补本文档。

```typescript
// 事件定义（节选自 src/types/events.ts）
export enum GameEvent {
  CHAOS_CHANGED = 'chaos:changed',
  CHAOS_THRESHOLD_REACHED = 'chaos:threshold-reached',
  ENEMY_ALERT = 'enemy:alert',
  PLAYER_DAMAGED = 'player:damaged',
  KINDLING_COLLECTED = 'kindling:collected',
  RIFT_EXIT_REACHED = 'rift:exit-reached',
}

// payload 类型映射（节选自 src/types/events.ts 的 EventPayloads）
// CHAOS_CHANGED:           { value: number; delta: number; max: number }
// CHAOS_THRESHOLD_REACHED: { level: number }
// ENEMY_ALERT:             { enemyId: string; alertLevel: 'suspicious' | 'alert' | 'chase' }
// KINDLING_COLLECTED:      { amount: number; total: number }

// 使用方式（payload 字段由 EventPayloads 强制约束）
eventBus.emit(GameEvent.CHAOS_CHANGED, { value: 45, delta: 2, max: 100 });
eventBus.on(GameEvent.CHAOS_THRESHOLD_REACHED, ({ level }) => { /* apply penalty */ });
```

**辅助模式：**
- **Manager 直接调用**：GameState、SaveManager、AudioManager 提供直接方法调用接口（它们是全局服务，不是游戏逻辑系统）
- **Scene 数据传递**：场景切换时通过 `scene.start(key, data)` 传递初始化数据

**禁止：**
- 系统间循环依赖
- 绕过事件总线直接跨系统访问状态
- **可能形成循环的同步 emit 链**（见下方"事件回调中的 emit 规则"）

### 事件回调中的 emit 规则（可执行版本）

`eventBus.emit()` 是**完全同步**的（`src/core/event-bus.ts` 中直接遍历 listener 并调用），因此在回调里再 `emit` 会在同一调用栈内递归展开。若事件链能回到自身（A → B → A），会造成无限递归 / 栈溢出。规则如下：

- **允许**：在回调中同步 `emit` 单向的下游事件——即该事件不会（直接或间接）再触发回本条事件链。例：`combat` 处理伤害后同步 `emit(PLAYER_DAMAGED)`。
- **禁止**：可能构成环的同步 `emit`（A 的回调同步触发最终会回到 A 的事件）。
- **不确定是否成环、或明知需要回环**：不要同步 emit，改为**延迟派发**打破调用栈：
  - 下一个 microtask：`queueMicrotask(() => eventBus.emit(...))`
  - 下一帧（在 Phaser 场景内）：`this.time.delayedCall(0, () => eventBus.emit(...))`
- **开发期自检**：为一条事件链画出"谁监听 / 谁再 emit"，只要闭合成环就必须在环上至少一处改用延迟派发。

> 说明：当前 `EventBus` 未内建队列式 emit。上述延迟派发以标准 `queueMicrotask` / Phaser `delayedCall(0)` 约定实现，无需改动 EventBus。若后续多处需要队列语义，再评估在 EventBus 上新增 `emitDeferred()`。

## 模块注册表

> **状态**列以真实 `src/` 目录为准（Slice 5 T0 全量补核，核对日期 2026-08-12）。"已实现"= 文件真实存在且有实质实现；"规划中"= 目录/文件尚未创建，接口为设计意图，实现时以本表为契约起点并回填状态。已落地目录：`src/core/`、`src/i18n/`、`src/systems/`（含 `ai/`）、`src/entities/`、`src/utils/`、`src/managers/`、`src/ui/`（含 `dom/`）、`src/config/`、`src/types/`、`src/scenes/`、`src/generated/`、`src/generation/`（Slice 6 COMPLETE：陆地/残墙/布点/换路/FragmentRoll/氛围场）。

| 模块 | 路径 | 职责 | 对外接口 | 状态 |
| ---- | ---- | ---- | -------- | ---- |
| ChamberExteriorMotion | src/scenes/chamber-exterior-motion.ts | I30 R10纯人物视差、稳定接根权重与远层存在时间采样；不依赖相机或玩法RNG | ChamberExteriorMotion.update() / offsets；chamberNearParallaxWeight()；sampleChamberDistantPresence() | 已接正式PurificationChamberVisual，验证状态见R10清单 |
| EventBus | src/core/event-bus.ts | 类型安全的发布/订阅系统 | emit(), on(), off(), once(), destroy() | 已实现 |
| I18n | src/i18n/index.ts | 多语言文本查找与语言切换 | t(key, params?), setLocale(), getLocale() | 已实现 |
| GameState | src/managers/game-state.ts | 全局状态持有和查询（净化点/薪柴/三模块 CORE·STORAGE·PURIFIER/加厚档位/冲击强度/待生效副作用），module-level singleton | getKindlingReserve(), addKindling(n), spendKindling(n), getModules(), getModule(id), allocateToModule(id, kindling), applyDamage(id, damage), healModule(id, amount), getModuleEffect(type)（仅 CORE/STORAGE，分子 min(hp,100)/100）, getStartingChaos(), getModuleMaxHpTier() / getModuleMaxHp() / getNextModuleMaxHpCost() / canRaiseModuleMaxHp() / raiseModuleMaxHp(), getSortieModifiers()（含 startingChaos）, getSortieModifiersAfterRepair(type, kindling), getNextKindlingYieldRepair(type, affinity), getCycle(), incrementCycle(), getImpactIntensity(), setImpactIntensity(v), getPendingSideEffects(), addPendingSideEffects(effects), consumePendingSideEffects(), getRepairEfficiencyMult(), setRepairEfficiencyMult(v), getUpgradeDiscount(), setUpgradeDiscount(v), consumeUpgradeDiscount(), getState(), loadState(), reset() | 已实现（Slice 7：第三模块 + 加厚 + 起始混乱） |
| RiftGenerationPreparation | src/generation/rift-generation-{client,worker,execute,protocol,identity}.ts；src/managers/rift-recovery.ts | 专用Worker纯生成与DTO；身份复核、有界缓存及正式prepared-only准入 | prepareProceduralDeparture(options?), prepareProceduralRecovery(identity, options?), hasPreparedProceduralLayout(identity), withPreparedProceduralRecovery(identity, action), getProceduralPreparationMetrics() | 已接正式等待路径；不代表总耗时/建场门通过 |
| SaveManager | src/managers/save-manager.ts | 存档序列化/反序列化（收集各系统状态 → localStorage，加载时分发回各系统）。标题屏无副作用 peek（潮汐/相位/出击/稳定度）。Slice 7 持久化 `moduleMaxHpTier`；老档缺 PURIFIER / 档位则补 70 / 当前档 maxHp | getRecordPresence(), hasSave(), prepareNewRecord(confirmedReplacement?), hasUncommittedNewRecord(), save(), captureLoadSnapshot(), matchesLoadSnapshot(snapshot), load(mode?, snapshot?), deleteSave(), peekTideNumber(), peekTidePhase(), peekCycle(), peekStability(), peekRecordSummary() | 已实现（Slice 3；Slice 5.5 补 peek；Slice 7 加厚档） |
| AudioManager | src/managers/audio-manager.ts | 音频播放/停止/分层混音/空间衰减 | playBGM(), stopBGM(), playSFX(), playAmbient(), stopAmbient(), setLayerVolume(), playSpatialSFX(), pauseAll(), resumeAll(), unlock() | 已实现（Slice 9） |
| Player | src/entities/player.ts | 玩家移动/朝向/碰撞体/移速调制栈（Rift+Purification 共用）。贴图为加厚程序像素 + 灯尘（DEC-068）。转向滞后剪影不改玩法朝向 | create(scene, config), update(dt), postUpdate(), getPosition(), getFacingAngle(), getFacing4(), isMoving(), setSpeedModifier(), clearSpeedModifier(), setInputEnabled(), getGroundY(), setGroundDepth(base, floorDepth), getSprite(), destroy() | 已实现（T5；2026-08-20 步态帧；DEC-068 接线） |
| PlayerSprite | src/entities/player-sprite.ts | 旧 32×32 方块人。boot 仍画别名贴图；不再驱动 Player | generatePlayerPlaceholders(scene), playerMotionTexture(facing, gait, frame) | 已实现（档案） |
| PlayerSpriteDense | src/entities/player-sprite-dense.ts | 玩家加厚工业像素（面罩/背包/分腿/灯壳体；侧影加厚、暖灰）。出击成品（DEC-068） | generateDensePlayerPlaceholders, densePlayerMotionTexture | 已实现（2026-08-20） |
| PlayerLampAura | src/entities/player-lamp-aura.ts | 灯尘、脚底暖斑。叠在加厚玩家上（出击与练习场） | generatePlayerLampAuraTextures, PlayerLampAura | 已实现（2026-08-20） |
| ActorMotion | src/entities/actor-motion.ts | 步态帧选取与转向滞后剪影。不写 facingAngle、不转 GameObject | pingPongFrame, FacingLagGhost, isActorWalking | 已实现（2026-08-20） |
| GroundDepthSorter | src/systems/ground-depth.ts | Rift与练习场地面接触点排序，受限层段及稳定同y次序；I30净化点改由独立设备脚底深度负责 | constructor(targets), update() | 已实现（DEC-120） |
| PurificationCollision | src/systems/purification-collision.ts | 历史平面净化点薄底座与物理锚点；I30正式场景已改用ChamberLocomotion圆足扫掠 | PURIFICATION_PLAYER_BODY / DEVICE_FOOTPRINTS / DEVICE_ANCHORS / SPAWN_POINT, constructor(scene,player,anchors), destroy() | 已实现（I12-C） |
| VisibilitySystem | src/systems/visibility-system.ts | 玩家视野 raycasting + 32 层等照线带遮罩（带半径 = 参考光场等照线 ∩ 射程曲线，逐射线墙截断）+ teal 软内缘（v3 几何环）+ 双八度迷雾颗粒 + 热核光池曲线 + 混乱值调制（Rift+Purification 共用）。纹理与曲线纯函数 `src/systems/vision-textures.ts`（闸门共用，不是新运行时系统） | create(scene, config, occluders), update(origin, facing, dt), setRadiusScale(), setEdgeCorruption(), setScreenFlicker(), isPointVisible(), getVisibilityAt(), getEffectiveRadius(), registerGlowSource(), unregisterGlowSource(), getStats(), destroy() | 已实现（T5；I9-FINAL / DEC-107 表现层终审定版 2026-08-29） |
| GridRaycast | src/utils/grid-raycast.ts | 网格 DDA 射线（含对角缝隙规则）；无状态纯函数，视野与敌人 AI 共用同一套遮挡判定。`hasClearPath()` 是同一射线的双侧偏移版，回答"这么宽的身体过不过得去"（DEC-021），**不是视线判定，禁止用于感知** | castRay(), castRayDirection(), hasLineOfSight(), hasClearPath(), createRayHit() | 已实现（T5，T7 增 hasClearPath） |
| TileGrid | src/systems/tile-grid.ts | tile 数据的唯一真相，同时实现 OccluderGrid（视线）与 WalkGrid（寻路）；纯数据无 Phaser 依赖 | getTile(), isOpaque(), isWalkable(), isWalkableAt(), setTile(), tileToWorld(), worldToTile(), version | 已实现（T6） |
| TilemapRenderer | src/systems/tilemap-renderer.ts | tile 数据 → Phaser Tilemap 图层（共享场景管线，依赖 Phaser 视锥裁剪） | create(scene, map, config): TilemapLayer, getLayer(), getWorldSize(), destroy() | 已实现（T6） |
| AISystem | src/systems/ai/ | 两种感知剖面共用一份五态 FSM（10Hz tick / 单射线）+ 移动/巡逻 + 寻路预算调度；拥有敌人实体的生命周期。剖面来自 EnemyData，禁止第二份 FSM | create(scene, spawns, occluders, walk), update(dt, playerPos, playerIsMoving), postUpdate(dt), getEnemies(), getEnemyById(), reportNoise(pos, radius, level), reportDamage(enemyId, sourcePos), despawn(enemyId), onPlayerLost(), setVisibilityProvider(), setCueListener(), addWallCollider(layer), getSprites(), getStats(), destroy() | 已实现（T7；Slice 8 C1 剖面泛化） |
| ContaminationLexicon | docs/specs/system-contamination-lexicon.md | 污染句法：底材 × 孔谱 × 词素。出击已接甲填法 + 乙丙丁宿主 + 抽卡 CSV。迭代 3：方案 D 接入出击（DEC-084）。迭代 4：练习场陈列馆按视觉身份去重（DEC-085），不是玩法。迭代 5：甲外形基因谱（DEC-087 / DEC-088）。**I18 R3：** `street_wreckage` 退gym；门框仅wall；`lamp_pillar` / `railing_post` 收回 gym。**I5-T：** `insect_remnant` / `mammal_remnant` / `worm_remnant` 进 `SORTIE_SUBSTRATE_IDS`（灯柱 / 栏柱仍 gym）。**I8-Q：** 占漆只数按 `contaminationAge` 闭区间掷（新生 3–5 / 标准 6–8 / 古老 9–12，`mix32(seed, 'paint-count')`）；一份 form 复制 N 只；钉层 `paintFloors` | `drawSortie` / `rollPaintHostCount` / `paintFloors` / `encounter:identified` / `EnemySpawnData.form` | 迭代 1 逻辑已接（体验未验证）；渲染已接出击；陈列馆 I4-D 已交（迭代 4 仍等人浏览）；I5-J 已升出击默认甲；碎片配色迭代 6 COMPLETE；I8-Q 配额与贪婪钉点已交 |
| ContaminationHostSystem | src/systems/contamination-host-system.ts | 乙缝核邻格抽打、丙簇踩踏混乱、丁体积场。无走廊碰撞，无第二 FSM。`create` 的 combat / chaos 可缺（传 `null`）。迭代 3：出击传 `liveMotion: true`（I3-F 已接）；一份 `layout.contaminationDraw` 物化乙丙丁，禁止二次 `drawSortie`（I3-A）。地图课不传活开关，走静帧 tick。R3全部占漆：`setStepFloors`登记实际漆格，菌落危险取活核交集；`isPaintFloorActive`与材质同源。**I8-Q：** 出击按 `paintFloors[i]` 物化 N 只占漆，不再读 `clusterCores`。**I8-V：** `setSkipPaint` 藏默认方点，不藏菌落可打核；核图层深度 2（高于油膜 1）；场仍不画方点 | create(scene, layout, combat, chaos, getVisibilityAt, options?)（`options.liveMotion` 默认 false；旧名 `gymLiveMotion` 仅 gym 内部兼容）, bindPractice(..., options?), update, getSubjects, getLastDraw, getVolumeSightMult, setSkipPaint, setStepFloors, isPaintFloorActive, getVisualPin, getVisualSignal, getStrikeFloors, getVisualMoving, getVisualFacing, getLiveNucleusCount, destroy | 已实现（I3-F 出击活机制；地图课静帧；油膜场漆格踩踏；I8-Q 多宿主钉 `paintFloors`；I8-V 菌落核可见性） |
| EncounterNarration | src/ui/dom/encounter-narration.ts | 污染句法识别表面：随身罩一行角色低语，限频。无「识别。」前缀。节点仅 `observe` / `utterance_mark`。文案来自 `data/contamination-observe-lines.csv`。禁止头上名字。覆盖 / 基体 / 占位不上裂隙；三种生物短名仍不上裂隙 | create / tick / destroy；挂 `#dom-ui-root` / `#rift-encounter-log` | 进行中（迭代 1，审美待人终审；I8-N 低语已接） |
| ChaosSystem | src/systems/chaos-system.ts | 混乱值累积、阶段判定（safe/warning/danger/overflow）与惩罚调制器计算；`class ChaosSystem`（非模块级单例，RiftScene 持有实例）。出击初值一次写入（净化器 startingChaos + Σ initial_chaos），已越阈不播跨阈演出 | `new ChaosSystem(config?)`：update(deltaMs), getValue(), getRate(), getStage(), getPeak(), addChaos(source, amount), addImmediate(amount), setTemporaryRateMult(mult, durationMs), setPaused(paused), reset(startingValue?), destroy()；config.startingValue；模块函数 getChaosModulators(value) | 已实现（Slice 1-2；Slice 7 开局初值） |
| CombatSystem | src/systems/combat-system.ts | 玩家挥击/敌人反击/生命值/无敌帧/死亡触发 + 战斗占位表现（白色扇形、前摇细线、白闪、死亡淡出）。不改 AI FSM、不改混乱值，只 emit 事件 + 经注入回调转发噪声 | create(scene, occluders, player, ai, hooks), update(dt), requestPlayerAttack(), getHealth(), getMaxHealth(), isDead(), isInvulnerable(), getAttackState(), getEnemyHealth(id), isEnemyAlive(id), getStats(), setEnabled(), reset(), destroy() | 已实现（T8） |
| Pathfinding | src/systems/pathfinding.ts | 网格 A*（8 邻接 / octile / 禁止切角）+ 宽度感知的 string-pulling 平滑；共享服务模块（与 grid-raycast 同级，可被直接 import），预分配缓冲、结果写入调用方数组 | `GridPathfinder(walk, occluders, clearance)`：findPath(from, to, out, maxNodes), findNearestWalkable(x, y, out, maxRadius?), getStats() | 已实现（T7） |
| Gym | gym.html + src/gym/ | 开发练习场：独立 HTML，不进主菜单。课：历史污染句法 `?lesson=lexicon`（I18已重定向敌人检视室；以下为旧课说明：固定观察院子、默认无敌可开「感受伤害」、配置表点生成；默认 `#gym-lex-renderer` = 方案 D，A/B/C 冻结对照；`#gym-lex-fragment` 五选一偏色院子；相机拖移/滚轮，画布钉在右侧窗格）；油膜脉络抽卡 `?lesson=paint-vein-card`（历史对照课：A/B/C 树 tweak + 已被 DEC-101 锁定为生产的三支原形，六格打开即挂；不走句法课侧栏）；裂隙入口抽卡 `?lesson=rift-entrance-card`（外形对照，生产默认卡 5 击裂）；供奉台抽卡 `?lesson=offering-card`（生产默认卡 I 环，人终审 PASS，课不删）；培养藏抽卡 `?lesson=growth-card`（三卡，生产默认卡 A 立缸，DEC-116）；污染句法陈列馆 `?lesson=lexicon-gallery`（一次一厅、只 attach 方案 D、无玩家/Enemy/宿主；合同 `docs/tasks/iteration-4.md`；I5-J 后占地与裂隙同一份 `attachJiaGenomeD`；占漆练习场走 `d/paint-genome`）；敌人巡逻（默认院子，仍走现行像素直到与出击对齐）；玩家外形 `?lesson=player`；地图生成 `?lesson=map`（不打开 `liveMotion`；迭代 6 地面配色验证面；**I7-S** 乙丙丁宿主走出击同一份 `d-mixed` attach，油膜省略变体 = 种子采样）。Agent 入口 `docs/dev/gym.md`。 | `npm run gym` 或 `/gym.html`；污染句法 `/gym.html?lesson=lexicon`；油膜脉络抽卡 `/gym.html?lesson=paint-vein-card`；裂隙入口抽卡 `/gym.html?lesson=rift-entrance-card`；陈列馆 `/gym.html?lesson=lexicon-gallery` | 已实现；陈列馆课迭代 4 进行中（I4-D 已交，等人浏览）；占地基因谱已挂练习场与出击；I7-S 油膜三变体已接句法课 / 陈列馆 / 地图课 / 出击；R3菌毯 / 灰幕与油膜共用新paint-genome表面材质；碎片配色迭代 6 COMPLETE |
| GymFormRenderers | src/gym/form-renderers/ | A/B/C 冻结对照，仅句法课。gym registry 从生产路径 re-export 方案 D。禁止 `RiftScene` import 本目录 | `getFormRenderer`（A/B/C 本地 + D 来自 entities） | 已实现（对照保留，DEC-084） |
| GymLexiconGalleryCatalog | src/gym/lexicon-gallery-catalog.ts | 陈列馆视觉身份目录：合法填法 → 去重后的标本列表。无 Phaser attach。I4-B/C 只消费，不自己做笛卡尔。I5-S 占地 gym 行自动进甲下拉。街具残骸一厅。**I5-L：** 甲导航把哺乳动物拆成四个邻域入口（猫科 / 鹿科 / 爬行 / 类人）；`form.substrate` 仍是 `mammal_remnant`。**I5-H（波 12 code 已交）：** 甲占格「采样种子 8」；灯柱 / 栏柱不进目录。**I7-S：** 丙导航把油膜拆成三个变体入口（聚珠成滩 / 沾抹拖尾 / 薄滩收边）；`form.substrate` 仍是 `oil_film`；锁定数 `total=1974`（甲 1632 / 乙 18 / 丙 270 / 丁 54）。 | `enumerateGallerySpecimens` / `visualKeyOf` / `GALLERY_AXES` / `galleryDedupeCopy` / `galleryHallsOf` / `jiaSeedForMammalNeighborhood` / `jiaSeedForStreetWreckage` / `GALLERY_JIA_SEED_BUCKETS` / `oilFilmHallId` | 已实现（I4-A）；I5-S 目录随 gym 行膨胀；I5-L 甲哺乳动物四入口；I5-H 采样种子 8 已交；I7-S 油膜三入口已交 |
| GymGalleryVirtualize | src/gym/gallery-virtualize.ts | 陈列馆厅排法与挂载选集。无 Phaser。场景与 `check:gallery-catalog` 共用同一份上限 / 格距 / 厅最小缩放 / 逻辑分辨率。相交格必须进 keep；驱逐只在视野外。**I5-H：** 甲厅 8 采样种子后重算，甲 `GALLERY_ATTACH_CAP=48` / `GALLERY_ZOOM_MIN=1.1` 仍盖住（合法缩放最大相交 35）；乙丙丁未改 | `layoutGalleryHall` / `selectGalleryKeep` / `GALLERY_ATTACH_CAP` / `GALLERY_ZOOM_MIN` | 已实现（I4-D）；I5-H 重算甲浏览态纹理顶 |
| GymLexiconGallery | src/gym/gym-lexicon-gallery-scene.ts | 陈列馆课：厅导航 + 视口虚拟化 + 开发标签 + 检视全速活（切四朝向与四个信号相）。走 `attachGymFormVisual`（`d/gym-attach.ts`）：占地 `attachJiaGenomeD`；占漆 `attachBingPaintGenome`（油膜厅钉 `paintVeinVariant` 3/4/5）；占墙 / 占空仍生产 `d-mixed`。**基因谱占地消费 `facing4` / `signal` / `pose.moving`（I5-N 人过；I5-G 热修 code 已交 / DEC-098）。** 与视野相交的格子必须挂上（DEC-086）。 | `GymLexiconGalleryScene`；`?lesson=lexicon-gallery` | I4-D 已交；迭代 4 仍等人浏览；I5-B 占地已挂基因谱；I7-S 油膜三入口已交；I5-N 人过；I5-G 热修 code 已交，画面等人再看检视动画 |
| GymPaintVeinCard | src/gym/gym-paint-vein-card-scene.ts | **历史对照课：** 打开即六格挂 `attachBingPaintGenome`（`paintVeinVariant` 0–5）：A/B/C 树 tweak + D/E/F 已被 DEC-101 锁定为生产的三支原形。同一种子 / 改写档 / 油膜。不刷玩家、不创建 Enemy / 宿主。课不删。生产油膜不采样 0/1/2。禁止 import `d/genome`。 | `GymPaintVeinCardScene`；`?lesson=paint-vein-card` | 已实现（2026-08-27）；对照课保留 |
| GymRiftEntranceCard | src/gym/gym-rift-entrance-card-scene.ts | 裂隙入口外形对照课。五卡两行、6fps 八帧循环、约 4×：上排卡 5 击裂（生产默认，DEC-114）/ 卡 4 地缝（对照）；下排卡 7 错位 / 8 掀皮 / 9 网裂。键 4 / 5 / 7 / 8 / 9 高亮。底是出击同一份净化点混凝土（`createPurificationFloorTexture`），不是纯黑。复用 `rift-entrance-visual.ts` 图集。不刷玩家、不走出击。这里换卡不改生产默认 | `GymRiftEntranceCardScene`；`?lesson=rift-entrance-card` | 已实现（DEC-113 / DEC-114；7/8/9 对照中） |
| GymOfferingCard | src/gym/gym-offering-card-scene.ts | 供奉台外形抽卡课。九卡三行三列、6fps、5×。键 1–9。H/I 键 [ ] 切装填档。底是出击同一份净化点混凝土。生产默认 = 卡 I 环（DEC-115）；**人终审 PASS（2026-09-04）**；课不删 | `GymOfferingCardScene`；`?lesson=offering-card` | 生产已翻；对照课仍开 |
| GymGrowthCard | src/gym/gym-growth-card-scene.ts | 培养藏外形对照课。三卡一行、6fps。键 1–3。A 立缸 40×42 放大 4×（生产默认，DEC-116）；B / C 仍 32×36 放大 5×。底是出击同一份净化点混凝土。上一轮九张作废 | `GymGrowthCardScene`；`?lesson=growth-card` | 生产已翻；对照课仍开 |
| ContaminationFormRenderer | src/entities/form-renderers/ | 生产视觉层（方案 D：`d-mixed` + `d/**`）。接口只此一份。`RiftScene` 只允许 import 这里（I3-E 已接）。迭代 5：占地基因谱模块 `d/genome/`；**I5-J：** 出击 `d-mixed` 占地 = `attachJiaGenomeD`。**I7-S：** 出击 `d-mixed` 占漆：油膜 = `attachBingPaintGenome`（省略变体 = 种子采样）；菌毯 / 灰幕仍 `attachBingD` | `getFormRenderer('d-mixed')` / `attach` / `FormVisual.update` | 已实现（I3-E 已接裂隙；I5-J 出击占地走基因谱；I7-S 出击油膜走三变体） |
| JiaGenome | src/entities/form-renderers/d/genome/ | R3生产占地入口：attach/bake委派production-models六家族；共享body-pixel-material统一材质，家族独立解剖与动作。旧节点/算子/weld及街具/门框骨架仅留历史gym回退，不构成生产目录。 | attachJiaGenomeD / bakeJiaGenome / productionModelFor | I18 R3已实现，六家族14主形三档；美术终审待 |
| GymFormAttach | src/entities/form-renderers/d/gym-attach.ts | 练习场跨层分发器：占地 → `attachJiaGenomeD`；占漆 → `attachBingPaintGenome`；占墙 / 占空 → 生产 `d-mixed`。不属于任何基体目录。句法课 / 陈列馆从此 import。I7-S QA 偏差处置：从 `d/genome/attach.ts` 迁出。 | `attachGymFormVisual` | 已实现（I7-S 后迁出；闸门源码断言指向本文件） |
| PaintGenome | src/entities/form-renderers/d/paint-genome/ | 占漆拓扑基因谱：菌毯=实心多瓣团、油膜生产=聚珠/沾抹/薄滩三变体（DEC-101，省略 `paintVeinVariant` 时 `mix32(seed, 'oil_film_variant') % 3` 采样 3/4/5）、灰幕=环/薄覆层；`veinTree` 缺省仍是树（闸门对照 / 抽卡 A/B/C）。覆盖档=拓扑违规。烘焙消费感知 / 节律 / 连续性。句法课 / 陈列馆 occupancy `paint` 走 `attachBingPaintGenome`。出击 `d-mixed` 仅油膜走同一份；菌毯 / 灰幕仍 `attachBingD`。呼吸 DEC-070：每帧场形变（`live.ts`），禁止 4 帧切图。传了 `veinVariant` 3/4/5 时活层分模式；菌毯 / 灰幕 / 缺省树导向不变。陈列馆油膜三入口钉读法。练习场油膜可钉 0–5 或按种子采样。闸门 `check:paint-genome-topology`。不要代勾画面 PASS。 | `bakePaintGenome` / `attachBingPaintGenome` / `paintPaintGenomeLive` / `oilFilmProductionVeinVariant` / `resolvePaintVeinVariant` / `topologyOf` | 已实现（I7-S 油膜已升出击；R3菌毯 / 灰幕与油膜共用新paint-genome表面材质；I7-R 三变体活层已交） |
| ContamPreviewTools | tools/contam-preview/ | 外形基因谱论证预览与粗占格测量；L1 诊断；I6-E 对比度 / 青绿 / 烤图身份指纹闸门；I10-HOTFIX-1 堆 vs 地面对比度闸门。Phaser 桩离线跑。不进 `src/**`，不进游戏 | `npm run preview:contam-current` / `preview:contam-proto` / `measure:contam-distinct` / `measure:l1-reach` / `measure:ground-teal` / **`check:contam-floor-contrast`** / **`check:palette-quantize`** / **`check:loot-pile-contrast`** | 论证用（DEC-087）；`measure:contam-distinct` 仍测旧原型。生产闸门 `check:contam-distinct`（I5-H 已交：`tools/contamination-lexicon/check-contam-distinct.ts`，测 `bakeJiaGenome`，禁止 IoU）与 `check:contam-floor-contrast`（I6-E 已交）；堆对比度 `check:loot-pile-contrast`（I10-HOTFIX-1 / DEC-110） |
| EnemyFactory | src/entities/enemy-factory.ts | 敌人实体：碰撞体 + 程序像素回退（渗透体 32×32 / 改写体 32×48；GameObject 不旋转）+ teal 指示物 + 残影 + 脱落尘 + 木偶步态 + AI 状态块 + `spawnData.form`（I3-A；禁止再按 role 三元硬编码出击 form）。`setVisualSuppressed` 默认 false；I3-E 出击在方案 D ready 时调用（藏默认身体，保留 Arcade / AI / 既有 AI 态指示物） | createEnemy(scene, spawn, config, position, factoryConfig), createEnemyTypeConfig(role)；`Enemy`：getId/getRole/getForm/getPosition/getFacingAngle/getFacing4/getState/isEngaged/getDetection/setVisualSuppressed | 已实现（I3-A form 管线；I3-E suppress） |
| InfiltratorSprite | src/entities/infiltrator-sprite.ts | 渗透体密像素 32×32 四向 + 步态帧（前倾猎食）。碰撞仍 20。成品，不换精灵表 | generateInfiltratorPlaceholders(scene), infiltratorMotionTexture | 已实现（DEC-066） |
| ContamFlakes | src/entities/contam-flakes.ts | 敌人青绿 1px 脱落尘 + 改写体脚下污斑。迈步可爆发 | generateContamFlakeTextures, ContamFlakes, ContamStain | 已实现（2026-08-20） |
| RewriterSprite | src/entities/rewriter-sprite.ts | 改写体程序绘制 32×48 四向 + 步态帧（右侧崩坏、teal 簇 17）。成品，不换精灵表 | generateRewriterPlaceholders(scene), rewriterTextureFor | 已实现（DEC-066） |
| DetectionPulse | src/ui/dom/detection-pulse.ts | 裂隙屏缘干涉：`#rift-detection-rim` 挂 `#dom-ui-root`。16px 边带矩形齿，最多 2 方位，无数字。场景层翻译察觉度/方位，不 import AI | create(), update(dt, view, player, threats), destroy() | 已实现（Slice 8 C1） |
| ContaminantSystem | src/systems/contaminant-system.ts | 污染物库存管理与生命周期（防御 slot 承伤 → 冲击点数满 3 转化为工具 → 出击使用 → 耗尽破碎），module-level singleton | getAll(), getDefenseSlotted(), getSortieLoadout(), acquire(type, rarity), slotDefense(id, slotIndex), unslotDefense(slotIndex), slotSortie(id, slotIndex), unslotSortie(slotIndex), applyImpactCharge(isHighTide), useTool(id), getState(), loadState(), reset() | 已实现（Slice 3） |
| KindlingYield | src/systems/kindling-yield.ts | 实际翻找与收益读数的逐堆整数计算；三档示例读取现有LOOT基值 | calculateKindlingYield(baseValue, affinity, modifier), calculateKindlingYieldExamples(affinity, modifier) | 已接正式流程（I31；不改经济） |
| RunPassiveReceipt | src/systems/run-passive-receipt.ts | catalog整趟被动事实的创建、旧档校验/有限派生及结果投影；账本由InventoryStore唯一持有 | createRunPassiveReceipt(), restoreRunPassiveReceipts(), projectRunPassiveReceipts() | 已接正式流程（I31；旧settled缺字段仍未知） |
| LootSearchSystem | src/systems/loot-search-system.ts | 裂隙可翻找对象读条：按住 E 1200ms、48px、打断清零、开始一次 suspicious 噪音、揭晓入账。外观不泄露内容物。取代 LootSystem / ContaminantNodeSystem 的 overlap 触碰拾取 | create(scene, kindling, contaminants, config), update(delta, input), getCarriedKindling(), addBonusKindling(n), getUncollectedSearchPositions(), getCollectedContaminantPositions(), destroy() | 已实现（迭代 10 / DEC-109；I10-FINAL 翻生产） |
| LootSearchPresentation | src/systems/loot-search-presentation.ts | 统一残骸堆外观 + 翻找微动 + 揭晓粒子。堆色四槽查表（DEC-110 v2）：主体按 fragmentTypeId 查残骸格，渍缝 stainKey，底影 void-black，高光 metal-light。墙模拟 RGB 量化已退役。每碎片 3 个排布变体预生成 | ensureLootSearchTextures / createSearchObjectVisual / derivePileSlots | 已实现（迭代 10；I10-HOTFIX-1 配色 v2） |
| LootSearchHud | src/ui/dom/loot-search-hud.ts | `[E] 翻找` / `[E] 撤离` 提示、底部装置读数条、残渣 toast-inline。挂调用方 overlay 根 | create(overlayRoot, opts?), setPrompt, setChannel, flashResidue | 已实现（迭代 10） |
| DefenseEngine | src/systems/defense-engine.ts | 冲击结算时计算各防御 slot 的效果（减伤/薪柴增益/稳定度变化/副作用等），纯函数无 Phaser 依赖；`solidifyCounters` 是唯一跨冲击持久的内部状态（不进存档） | applyDefenseEffects(baseDamagePerModule, defenseSlots, context), resetDefenseEngine() | 已实现（Slice 4，`applyGenericDefense()` 内 6 处机制标注 `handled externally`/`future iteration` 待 Slice 5 T3 接线） |
| ToolSystem | src/systems/tool-system.ts | 十三族非武器污染物的消费前验证、来源隔离控制、有限效果和VFX寿命；旧族仅兼容 | create, useSlot, getLastUseFailure, update, syncHostVisuals, syncBodyVisuals, getActiveTimedEffects, getPresentationState, notifyEnemySuspicious, notifyProximityAvoid, reset, destroy | 迭代20正式接线；迭代21 M新增借用只读呈现状态，不增加第二份机制时钟；末次效果完整 |
| ToolBodyEcho | src/systems/tool-body-echo.ts | 真实姿态的独立像素快照；留影、记忆、凝滞、实体化 | captureBodyEcho → update / destroy | 三层缓存、源透明度/裁切/origin/scale保留、销毁幂等；不读失视目标实时姿态 |
| ToolGroundVfx | src/systems/tool-ground-vfx.ts | 技能物件、压痕、纤维、砂灰与压制材质 | drawToolObject, drawPressure, drawFootDrag, drawSeam, drawHostRestraint, muteSuppressedMaterial | 视觉消费权威状态，不产生机制；具体语言见tool-vfx-spec |
| GrowthSystem | src/systems/growth-system.ts | 永久改造购买、费用计算与效果聚合，module-level singleton | getLevel(id), getMaxLevel(id), getCost(id), canAfford(id, reserve), purchase(id), getModifiers(), getNextStep(), getRouteProgress(), getAvailability(id), getUpgradeDefinition(id), recordReturn(facts), getState(), loadState(), reset() | 已实现（迭代29 R2，6轴19级＋加厚3级，22步；2个定点经历门槛） |
| TideSystem | src/systems/tide-system.ts | 潮汐冲击强度状态机（Rise→Crest→Ebb→下一 Tide），替代线性递增，module-level singleton | getState(), getCurrentIntensity(), isHighTide(), advanceCycle(), loadState(), reset() | 已实现（Slice 3） |
| ImpactSystem | src/systems/impact-system.ts | 冲击伤害计算与结算（重点目标 + 其余承血模块均分残差、接入 DefenseEngine、写回 GameState），预告在全部三模块中抽 | getForecastDisplay(), getForecastLookahead(), resetForecastState(), run(defenseSlots?), generateForecast() | 已实现（Slice 2-4；Slice 7 三模块抽目标 + DefenseContext 三键） |
| StabilityTracker | src/systems/stability-tracker.ts | 净化稳定度积分与进度追踪（0-100，到达后 `reached` 永久为真），module-level singleton | getProgress(), isReached(), addProgress(reason, amount), getState(), loadState(), reset() | 已实现（Slice 3） |
| RunController | src/systems/run-controller.ts | 出击生命周期唯一出口：死亡/撤离 → 结算延迟 → 场景过渡；`runEnded` 标志防止双触发；`class` 由 RiftScene 持有实例 | create(scene, deps), isRunEnded(), getElapsedMs(), restart(), destroy() | 已实现（Slice 2+；Slice 6 C4：`restart()` 阵亡与撤离都回净化点） |
| ExtractionSystem | src/systems/extraction-system.ts | 撤离点脉冲标记渲染与撤离请求判定（不 import 其他系统，视野 glow 源经注入回调注册） | create(scene, extractionPoint, getPlayerPosition, isRunEnded, config?), update(deltaMs), canExtract(), requestExtract(), reset(), destroy() | 已实现 |
| LootSystem | src/systems/loot-system.ts | **已退役（迭代 10）**。overlap 触碰拾取与金色晶体外观由 `LootSearchSystem` 取代 | — | SUPERSEDED |
| TrailSystem | src/systems/trail-system.ts | 玩家足迹余迹渲染（仅视野内可见，随混乱值加速消退，仅绘制相机视口内 tile） | create(scene, mapWidth, tileSize, getVisibility), update(playerTileX, playerTileY, chaosValue, deltaMs), reset(), destroy() | 已实现 |
| BoundaryShape | src/systems/boundary-shape.ts | 旧平面/练习场兼容几何：潮汐驱动的极坐标压力 blob（椭圆 × 潮汐缩放 × 方向压力叶 × 交互点安全钳制）。每次 scene create 构建一次，构建后为无状态廉价查询 | `createBoundaryShape(config)`：radiusAt(angle), normalizedDist(x,y), isInside(x,y), pressureAt(angle), pressureDirection, tideScale, centerX/centerY | 已实现（Slice 4.5） |
| BoundaryBreath | src/systems/boundary-breath.ts | 边界局部压力冲击与膜变形的纯视觉叠加层（并发短弧向内扫入 + 虚空侵入楔形 + 膜线内凹）。不参与碰撞/可见性/gameplay | create(scene, shape, tidePhase), update(dt), destroy() | 已实现（Slice 4.5） |
| BoundaryAtmosphere | src/systems/boundary-atmosphere.ts | 旧平面净化点边界外粒子与apparition；I30正式场景由ChamberExteriorAtmosphere替代 | create(scene, shape), update(dt), destroy() | 已实现（Slice 2，Slice 4.5 改为跟随 blob） |
| ProceduralSurface | src/systems/procedural-surface.ts | 每次出击烤一次地表（含雾；尘点不烤死）；天空+尘点低分辨率叠层只改 phase，沿本趟 windX/Y。**氛围簇应用已下线（DEC-104 / I8-G）：** `bakeGround` 缺省不铺无主簇；出击与地图课不传整图呼吸。晶结 / 溶蚀 / 平涂只练习场对照。L1 渍/纹理/划痕仍在。`deriveContamRamp` 仍服务敌人四档与占漆配色。DEC-097：最终量化不再把虚空/暗地吸进青绿亮端 | RiftSurfacePainter.mount(scene, ruins, key, depth, opts?) / update / destroy | 已实现（Slice 6；尘点跟天空同一份 AtmosphereField；DEC-104 氛围簇下线；DEC-070/071 活层技术转占漆宿主；I6-C / I6-D / DEC-097 仍在） |
| ClusterPulse | src/systems/cluster-pulse.ts | **对照用。** 菌毯 / 灰幕旧皮仍可走 `paintClusterBreath`。出击地面不再挂整图呼吸（DEC-104） | paintClusterBreath(out, width, height, field, elapsedMs) | 已实现（氛围应用已下线；旧皮对照保留；迷雾下亮度人终审 PASS） |
| ProceduralPurificationSurface | src/systems/procedural-purification-surface.ts | 净化点地表逐像素程序化生成（7 层：石板噪声/冷暖径向/踩踏痕/接缝/暖屑/边界 vignette/teal 渗点）；vignette 直接读 BoundaryShape 的梯度带，软过渡替代硬墙 | createPurificationSurfaceTexture(scene, map, key, shape, interactionPoints) | 已实现（Slice 4.5） |
| PanelStyles | src/ui/dom/panel-styles.ts | 固定逻辑画布上的轻量界面共享样式：正文12px、标题20px、无实体罩HUD10–11px；主面板680×468，分配450×452；面板局部无衬线标题，静态SVG颗粒位于文字下方，半透明多层底色。视觉记录见当前UI Kit A节 | injectPanelStyles(), createCrtPanel(), getDomUiRoot(), bindDomUiRootToGame(), showToastInline(), showToastStamp() | 迭代11 R3；HUD已人PASS，面板材质待复评 |
| PanelRenderState | src/ui/dom/panel-render-state.ts | 供奉/装配/蜕变/报告共享的稳定渲染：选择更新只替换详情和底栏，保留列表DOM；全量更新恢复滚动位置；切页显式重置 | renderPanelContent(panel, html, selectionOnly, resetScroll?) | 迭代11 R2，滚轮回顶修复 |
| SideEffectLabels | src/ui/side-effect-labels.ts | 防御副作用（`PendingSideEffect`）的唯一人类可读文案来源，供裂隙开局 toast 与冲击结算面板的"本次产生的残留"披露共用，避免两处映射各自维护而漂移。混乱增速可见写法也从这里出（相对 1.0 的 ±N%） | describeSideEffectBody(e), describeSideEffectWithSource(e), formatChaosRateDelta(rate), formatChaosMultDelta(mult) | 已实现（Slice 5.5 C5 引入，本轮补登记；R9 收口混乱增速） |
| ContaminantNames | src/ui/contaminant-names.ts | 污染物中文名 + 库存排序的单一权威入口，替代各面板各自维护的本地名表（CLAUDE.md 策划数据源规则 + IA §S13/§S15 V8） | getToolName(type), getDefenseName(type), getRarityStars(rarity), sortContaminants(list) | 已实现（Slice 5.5 C2 引入，本轮补登记；C3 新增 getRarityStars/sortContaminants） |
| InspectDock | src/ui/dom/inspect-dock.ts | 检视层五层内容构建（L1 身份/L2 CSV `summaryDefense`/`summaryTool`/L3 数值/L4 与我的关系/L5 转化去向），替代原生 `title` tooltip（`.inspect-dock` 容器与样式在 PanelStyles） | buildDefenseInspectHtml(c, ctx), buildToolInspectHtml(c, ctx), INSPECT_EMPTY_HTML | 已实现（Slice 5.5 C3；R10 L2 读 CSV 摘要列） |
| PurificationModuleEntity | src/entities/purification-module.ts | 净化点模块视觉。**CORE** = 32×40 v6 贴图（默认 B 仪式；`?core=a\|b\|c` 与键 1/2/3 切对照）；**PURIFIER** = B1 横卧过滤罐 8 帧图集（观察窗介质翻滚 + 进排气微粒）；**STORAGE** = C1 顶压观察井 8 帧图集（DEC-112）。HP 三态 + 灯 + 脚下完整度条仍在。贴图由 BootScene 预加载 `public/assets/sprites/modules/`（DEC-ARCH-018）。裂隙入口不在本实体 | `new PurificationModuleEntity(config)`：id/type/x/y（getter）, create(scene), update(playerX, playerY), isInRange(), setProximityGlow(inRange), setCoreVariant(v), getEffectPct(), getHpData(), destroy() | 已实现（Slice 2+；Slice 7 第三模块；purif-visual-pass 三模块翻贴图） |
| MenuEntryTransition | src/scenes/menu-entry-transition.ts | 首页独占的跨场景黑罩，先声后画、微zoom落位、HUD与输入交还；Phaser时钟定里程碑，DOM compositor动画跟随scene暂停/恢复；shutdown释放 | new MenuEntryTransition(mode), depart(scene,text,onCovered), arrive(scene,revealHud,onReady), destroy() | 迭代14 COMPLETE，用户验收结案；ui-menu-entry-transition.md |
| MainMenuActor | src/scenes/main-menu-actor.ts | 原人物轮廓mesh，脚底固定的呼吸/重心变化；imagegen clean plate仅露出人物背后小区域，减少动态恢复原图，shutdown释放mesh/动态纹理/监听。由MainMenuScene创建在Atmosphere之前；首页相机不取整，人物cutout单独LINEAR采样以消除低幅动作跳步 | new MainMenuActor(scene), update(delta), lampOffset, destroy() | 迭代13 COMPLETE，含人物平滑热修，人终审PASS |
| MainMenuAtmosphere | src/scenes/main-menu-atmosphere.ts | 首页已锁原图上的炉光、双层肩灯、3片纹理裂纹发光、4条炉口火芯与20粒尘；减少动态时关闭、后台暂停、shutdown释放对象/纹理/监听；只由MainMenuScene持有，不进入世界照明系统 | new MainMenuAtmosphere(scene), setActorOffset(x,y), update(delta), destroy() | 迭代13 COMPLETE，人终审PASS |
| RiftEntranceVisual | src/scenes/rift-entrance-visual.ts | 净化点北侧裂隙入口的世界内外形。**生产默认 = 卡 5 击裂**（DEC-114）：40×56 × 8 帧、6fps 的**地面裂缝贴花**，画在地面平面内，锚点中心、depth 1（地板0 / 动态实体[20,38)（DEC-120）），玩家能踩过去。`?entrance=4|7|8|9` 与场景内键 4/5/7/8/9 切对照（卡 4 地缝是 DEC-113 留下的另一张）。贴图缺失回落旧呼吸圆点。不进 `PurificationModuleEntity`；交互（32px → 按 E 开出击装配）不因外形改变 | `ENTRANCE_FRAME_W/H` / `ENTRANCE_FRAMES` / `ENTRANCE_FPS` / `ENTRANCE_ORIGIN_Y` / `ENTRANCE_DEPTH` / `ENTRANCE_DEFAULT_VARIANT` / `entranceSheetKey` / `entranceSheetUrl` / `enqueueEntranceSheets` / `readEntranceVariantQuery` / `RiftEntranceVisual` | 已实现（DEC-113 / DEC-114） |
| OfferingStandVisual | src/scenes/offering-stand-visual.ts | 净化点西南供奉台的世界内外形。**生产默认 = 卡 I 环**（DEC-115）：32×32 × 32 帧（4 档 × 8 帧、6fps），立着 45° 等距，锚点脚底；默认depth20，净化点由GroundDepthSorter覆盖（DEC-120）。装填档跟槽里残渣个数走（空 / 一 / 二 / 三 = 0 / 1 / 2 / 3+）。贴图缺失回落旧呼吸圆点。不进 `PurificationModuleEntity`；交互（32px → 按 E 开防御槽）不因外形改变 | `OFFERING_FRAME_W/H` / `OFFERING_FRAMES` / `OFFERING_FPS` / `OFFERING_ORIGIN_Y` / `OFFERING_DEPTH` / `OFFERING_SHEET_KEY` / `enqueueOfferingSheet` / `OfferingStandVisual` / `offeringStandChargeFromSlots` | 已实现（DEC-115） |
| GrowthConsoleVisual | src/scenes/growth-console-visual.ts | 净化点西侧培养藏的世界内外形。**生产默认 = 卡 A 立缸**（DEC-116）：40×42 × 8 帧、6fps，立着 45° 等距，锚点脚底；默认depth20，净化点由GroundDepthSorter覆盖（DEC-120）。贴图缺失回落旧呼吸圆点。不进 `PurificationModuleEntity`；交互（32px → 按 E 开蜕变）不因外形改变 | `GROWTH_FRAME_W/H` / `GROWTH_FRAMES` / `GROWTH_FPS` / `GROWTH_ORIGIN_Y` / `GROWTH_DEPTH` / `GROWTH_SHEET_KEY` / `enqueueGrowthSheet` / `GrowthConsoleVisual` | 已实现（DEC-116） |
| Generated CSV Data | src/generated/ | CSV→TS 构建期产物（策划数据源规则强制，`npm run codegen` 生成，不手写）：`contaminant-data.ts` ← `data/contaminants.csv`；`upgrade-data.ts` ← `data/upgrades.csv` + `data/growth-route.csv`；`growth-route-data.ts` ← `data/growth-route.csv`；`rift-fragment-data.ts` ← `data/rift-fragments.csv`；`enemy-data.ts` ← `data/enemies.csv` | `CONTAMINANT_DATA`；`UPGRADE_DATA`；`RIFT_FRAGMENT_DATA` / `ENABLED_RIFT_FRAGMENTS`；`ENEMY_DATA` / `ENEMY_ROLES` | 已实现（Slice 4；Slice 6 C2 加碎片表；Slice 8 C1 敌人表） |
| LastLightInteraction | src/systems/last-light-interaction.ts | 正式净化点七处操作边profile、1.4m世界距离、同层/高差/脚圆短路径资格，0.16m主目标切换滞回 | LAST_LIGHT_INTERACTION_PROFILES, lastLightInteractionDistance(), chooseLastLightInteraction()；Locomotion缓存后由Scene同帧提供提示与E | 2026-09-30已接正式流程；不改业务与存档 |
| InteractionTrigger | src/systems/interaction-trigger.ts | 历史通用接近触发抽象规划，不是Last Light正式实现 | register(entity, callback)（规划） | 未实现；正式净化点空间判定已由LastLightInteraction承担，面板编排仍在Scene |
| InsectModel / InsectVisual | src/entities/form-renderers/d/insect-model.ts；insect-visual.ts | 迭代16独立虫模型、四向与动作投影；单实体单CanvasTexture，真实战斗相位驱动；生产与练习场共用，旧虫骨架不再驱动当前显示 | bakeInsectModel；attachInsectVisual；FormVisual.getFlashSource | R3用户PASS（2026-09-07） |
| HumanModel / HumanVisual | src/entities/form-renderers/d/human-model.ts；human-visual.ts | I17独立人形残余三档四向六动作，64×64脚底锚(32,42)，单实体动态纹理；真实攻击时钟与当前轮廓闪白 | bakeHumanModel；attachHumanVisual；FormVisual.getFlashSource | 内部验证已交，待人审 |
| PollutionReview | src/dev/pollution-review.ts；pollution-review.html | DEV隔离存档入口，调用正式RiftScene、可见输入按钮与只读轨迹；不进入生产构建 | probeEnemyReview；probeInspectEnemy；probeReviewHit | 迭代16验证入口 |
| MapGenerator | src/generation/ | 裂隙程序化布局。抽风格锚 + 新种子 + 邻域抖动；每次踏入抽 FragmentRoll（contaminationAge × ruinSeverity）。换路硬保证（规格 21：`evaluateDualPath`）。手写图仅夹具。扩空间见 `docs/design-notes/slice-6-layered-generation.md`「Agent 入口」。I3-A：一份 `contaminationDraw`（`mix32(seed, 'lexicon')`）喂甲 spawn.form 与宿主。**I8-Q：** 占漆钉 `paintFloors`（贪婪薪柴路径，偏咽喉）；不足掷出的 N 则本图重试，禁止钳小 | generateOutline；generateRecipeDraft；jitterRecipe；rollFragmentAxes；evaluateDualPath；generateRiftLayout；rollPaintHostCount；collectContaminationPins | 已实现（Slice 6 COMPLETE）。裂隙吃生成结果。画廊是样例。天空+尘点 phase 循环。无换路 = 坏图。I8-Q 占漆配额已接 |
| PaletteQuantize | src/generation/palette-quantize.ts | 色温分组 + 组内色相方向量化（I6-B）。L1 候选池与青绿家族供地面/敌人共用。禁止全色板 nearest 当 L1/L2 生产成功路径。地面 L2 已接（I6-C code）；敌人四档经 `deriveFragmentContamRamp` → `deriveContamRamp`（I6-D）。DEC-097：最终像素量化禁止对虚空/低亮走青绿组内色相方向提亮；虚空只落虚空黑三格。**DEC-110：** 残骸三格（debris-earth / debris-rust / debris-wood）均值 >55 不进 L1；`nearestPalette` 也跳过它们，避免地面 / 墙 / 污染再量化吸进堆主体色 | temperatureGroup；quantizeInGroup；quantizeL1；l1Pool；TEAL_FAMILY；DEBRIS_HEX；nearestPalette | 已实现（I6-B；地面接线 I6-C 整批已交，art 最短核合规过、好看不代勾；敌人接线 I6-D 已交；I6-C 热修 DEC-097 量化收口已交，**热修画面人 PASS**；DEC-110 残骸格已登记） |
| RiftHud | src/ui/dom/rift-hud.ts | 裂隙内游戏状态显示（完整度条/混乱条/薪柴数/工具槽/撤离提示/生效中行），`class RiftHud` 由 RiftScene 持有实例；结算面板已拆到 RiftResultPanel。生效行用 `.device-effect` 名+秒分节点；remainingMs 由场景每帧权威 set，HUD 不再自减。`CHAOS_CHANGED` 且 `delta > 0` 时条头填充一次 180ms 短促提亮（不按来源分色；挂载根仍是 `#dom-ui-root`） | create(config), update(deltaMs), setActiveEffects(effects), reset(), destroy() | 已实现（Slice 1+；Slice 5.5 迁 DOM；R10 工具剩余秒；CH-HUD-3 正增量强调） |
| RiftResultPanel | src/ui/dom/rift-result-panel.ts | 撤离/阵亡结果优先显示带回薪柴，次级战果和拾获可滚动；鼠标返回与 R 键汇入 RunController.restart() | isOpen(), show(data, onContinue?), close(), destroy() | DEC-119；继续回调新增，旧调用兼容 |
| Minimap | src/ui/minimap.ts | 裂隙圆形局部窗口：直径 33 格、画布 99 像素，跟随玩家当前格。已探索由场景层用真实视野累积后写入；玩家十字带朝向短臂；覆盖内撤离竖缝 / 深渊方点 / 节点菱形。`#rift-minimap.device-plate` 挂 `#dom-ui-root` | create(mapTiles, mapWidth, mapHeight, tileSize, extractionPos), markExplored(tileX, tileY), update(playerWorldPos, facing, deltaMs), reset(), destroy() | 已实现（Slice 5.5 迁挂载根、改标记形状；Slice 6 C6 圆窗 + 真实视野 + 朝向） |
| AllocationPanel | src/ui/dom/allocation-panel.ts | 模块投入、实际效果预览。三装置场景交互接收真实投影锚点，贴近实体读数与右侧操作；提交650ms反馈并防重复，清理rAF/计时器。其他分配仍用普通面板 | isOpen(), open(moduleId, onClose?, CoreAllocationContext), close() | R4核心人PASS，R5六点推广；旧调用兼容 |
| DefensePanel | src/ui/dom/defense-panel.ts | 供奉墙机：只读身份带（三格都暗）+ 上槽下库。无顶 Tab。库存空走空状态三件套 | isOpen(), open(onClose?), close() | 已实现（Slice 3+；I11-B4c 同族） |
| GrowthPanel | src/ui/dom/growth-panel.ts | 蜕变墙机：只读身份带（三格都暗）+ 六张刻入 + 第七张加厚。无顶 Tab | isOpen(), open(onClose?), close() | 已实现（Slice 3+；DEC-117 并进加厚；I11-B4c 同族） |
| ImpactResultPanel | src/ui/dom/impact-result-panel.ts | 保存成功后发布归来报告；正常冲击先读最大损伤，首次豁免通过 `options.firstReturnExempt` 读损伤0、完整度不变与供奉不积累；Enter / Esc / 合上共用一次消解出口，销毁清除旧监听/回调 | isOpen(), show(damages, intensity, onDone, options?), close(), destroy() | DEC-119 结果层级；2026-09-20 首归报告修复 |
| LoadoutPanel | src/ui/dom/loadout-panel.ts | 出击装配墙机：只读身份带 + 工具槽 + 只读出击预估三项（表名薪柴价值）。无顶 Tab | isOpen(), open(onConfirm, onClose?), close() | 已实现（Slice 3+；I11-B4c 同族） |
| StatusPanel | src/ui/dom/status-panel.ts | 存续报告墙机：身份带 + 顶 Tab（装置/残渣/潮汐/蜕变）+ 详情主-从。`open` 第二参是净化点最近 overlap 类型，用来亮走近的台 | isOpen(), open(onClose?, nearestOverlap?), close() | 已实现（Slice 3+；I11-B4a 主-从） |
| ModuleIdentityStrip | src/ui/dom/module-identity-strip.ts | 三模块身份带 HTML helper（名 + 条 + hp/maxHp）。效果百分比不进带。供存续报告 / 分配 / 蜕变 / 供奉 / 出击装配同族 | identityBandHtml(opts) | 已实现（I11-B4c 抽出，不是新系统） |
| PauseMenu | src/ui/dom/pause-menu.ts | 局内Esc场景菜单；普通入口保留记录操作，活动/待保存账本禁止错误载入。完整恢复入口只提供继续原局、明确确认放弃；关闭原样续玩 | isOpen(), open(scene, { onAbandon?, preparation? }), finishPreparation(resume?), close(), discard() | 迭代22恢复入口；R100可取消准备已接 |
| Session | src/managers/session.ts | 新档/读档共享启动；异步载入互斥、快照复核与取消，保留显式弃局救援 | hasReadableSave(), beginNewExpedition(scene, enter?, confirmedReplacement?), loadExpedition(scene, enter?, onInterrupted?, { signal?, onError? }) → Promise<ExpeditionLoadResult>；可选ExpeditionEntry回调接new/continue | 已实现（R100异步接线） |
| PurificationHud | src/ui/dom/purification-hud.ts | 净化点贴顶 `.device-plate` 读数（薪柴上行 / 潮汐与下次归来下行）+ 底栏 `#purif-prompt`（无目标弱 / 靠近两行），挂 `#dom-ui-root`。不套 `.game-panel` | create(), updatePrompt(target), refresh(), setPromptVisible(visible), destroy() | 已实现（Slice 2+；Slice 7 净化器目标名；DEC-117 去掉加厚底栏；I11-B3 容器化） |

> 另：`src/core/object-pool.ts`、`src/utils/math.ts`、`src/utils/random.ts`、`src/config/`、`src/types/`（含 `events.ts`/`game-types.ts`/`save-data.ts`/`map-types.ts`）、`src/scenes/` 已真实存在，但属于基础设施/类型/场景，不在本"系统模块"注册表内单列。其中：
> - `src/types/map-types.ts`（T6 新增）持有地图侧数据契约：`TileMapData` / `OccluderGrid` / `WalkGrid` / `EnemySpawnData` / `PatrolRouteData` / `KindlingNodeDef` / `ExtractionPointDef` / `RiftLayoutData`。
> - `src/types/ai-types.ts`（T7 新增）持有敌人 AI 契约：`EnemyView`（含 `getRole` / `getDetection`，T3/T4/屏缘脉冲/渲染层消费）/ `EnemyAIState`（可变运行时状态，仅 AI 系统写）/ `EnemyTypeConfig` / `Perception` / `AlertLevel` / `SightZone` / `AICueId`。剖面类型从 `src/generated/enemy-data.ts` 再导出。放在 `types/` 而非 `systems/ai/` 是为了打断循环依赖。
> - `src/config/invariants.ts`（T7 新增）把设计所依赖的常量关系写成可执行断言，dev 构建在 `main.ts` 启动时校验（DEC-020）。Slice 1 覆盖敌人 AI 的 I1–I6 + 一条跨 spec 补充检查。T8/T9 的 spec 不变量应追加进同一文件。
> - `src/scenes/rift-map-data.ts`（T6 新增）是 Slice 1 手工编排的固定裂隙地图**夹具**（ASCII tile 网格 + 布点），导出 `RIFT_MAP` 与 `validateRiftMap()`。旧在途裂隙走 `generateRiftLayout`，新出击走世界空间生产适配；夹具给对照 / 测试。
> - 四个场景均已是真实实现（Slice 5 T0 更新，此前本注仍称 `BootScene`/`MainMenuScene`/`PurificationScene` 为骨架，已过期）：`BootScene` 加载条 + dev 深链接（`#rift`/`#purif`）+ 占位纹理生成（`src/scenes/placeholder-textures.ts`，练习场共用）；`MainMenuScene` 新远征/继续（读写 SaveManager 与各系统 reset）；`RiftScene` 按出发身份恢复原生成器或世界空间生产布局 + Player + VisibilitySystem + AISystem + Combat/ContaminationHostSystem/Tool/Extraction/Loot/ContaminantNode/Trail/Minimap / DetectionPulse / EncounterNarration 等系统的场景层编排；`PurificationScene` 动态力场边界 + 三模块 + 培养藏卡 A + 六点安全区钳制 + 全部 DOM 面板编排。另有开发练习场 `gym.html`（`GymBootScene` / `GymScene` / `GymPlayerScene` / `GymMapScene` / `GymLexiconScene` / `GymLexiconGalleryScene` / `GymPaintVeinCardScene` / `GymRiftEntranceCardScene` / `GymOfferingCardScene` / `GymGrowthCardScene`，见 `docs/dev/gym.md`；视野对比课已随 DEC-107 下线）。场景层负责把战斗/流程事件翻译成 AI 的刺激入口（`bindAIStimuli()`：`ENEMY_DAMAGED → reportDamage`、`ENEMY_KILLED → despawn`、`PLAYER_DIED` / `RIFT_EXIT_REACHED → onPlayerLost`），并把敌人察觉度/方位翻译给屏缘脉冲。AI 与 Combat、AI 与 DetectionPulse 互不 import（DEC-002）。

## 关键架构决策

### DEC-ARCH-001: 选择 Phaser 3 而非 PixiJS

- **选择**：Phaser 3 作为游戏框架
- **理由**：内置场景管理、物理、输入、音频、相机系统。减少约 60% 基础设施代码。文档和社区规模是 Web 游戏框架中最大的，AI vibe coding 生成质量最稳定。
- **影响**：架构受 Phaser Scene 生命周期约束；物理限于 Arcade（AABB only）；渲染管线受 Phaser 控制。
- **风险**：Phaser 的 UI 能力有限 → 用 DOM overlay 补偿。

### DEC-ARCH-002: 事件总线而非 ECS

- **选择**：事件驱动 + 系统对象，不用 ECS 架构
- **理由**：本游戏实体数量有限（同屏 <50 个活跃实体），ECS 的批量处理优势体现不出来。事件总线更直观、更适合 AI 理解和生成代码。Phaser 本身不是 ECS 设计。
- **影响**：每个系统是一个类实例而非纯函数处理器；实体通过 Phaser GameObject 管理而非组件组合。
- **约束**：如果后期敌人数量显著增加（>100 同屏），需重新评估。

### DEC-ARCH-003: Voronoi + Cellular Automata 混合地图生成

- **选择**：宏观 Voronoi 分区 + 微观 Cellular Automata 有机地形 + 碎片间裂口连接
- **技术路线定位（重要）**：Voronoi+CA 混合是本项目**要认真验证并落地的核心技术路线**，不是临时方案。下述"风险/缓解策略"的目的是**把 Voronoi+CA 做成**（保证连通性、面积均衡、可玩性），而**不是**为回退到"纯 CA"或其他生成方案预留降级路径。明确：本架构**不设纯 CA 降级路径**——若验证中遇到问题，方向是修好混合方案本身（调参、修补、约束），而非放弃 Voronoi 分层。
- **理由**：世界观设定裂隙内部是"异时空碎片"——不规则、非建筑逻辑。BSP 产出的直角房间+走廊结构过于人工/有建筑感，与设定冲突。Voronoi 切割天然产生不规则碎片边界，CA 填充产生有机洞穴感。碎片间的窄裂口（"空间撕裂"）是天然决策点（进/不进？哪个方向？），同时提供视线遮挡和路线瓶颈。
- **设计**：
  - 宏观层：Voronoi 切出 4-6 个碎片区域，定义推进方向（起点碎片 → 目标碎片）
  - 微观层：每个碎片内用 CA 迭代 4-6 轮，产出开阔区+狭窄通道交替的有机地形
  - 连接层：相邻碎片通过 1-2 个窄裂口连通（宽度 2-3 tile），裂口位置在共享边界上选取
  - 后处理：确保连通性（flood fill 验证）、放置内容（spawn/exit/loot/enemies）
- **影响**：地图不再有"房间"概念，改为"碎片区域"。寻路仍基于 tile grid（CA 输出即为 tile 数据）。视线遮挡由有机墙体自然产生。
- **潜行需求保障**：
  - 视线遮挡：CA 产出的不规则墙体天然提供掩体
  - 多路径选择：碎片内 CA 地形有多条通道；碎片间可能有多个裂口
  - 开阔 vs 狭窄交替：CA 参数控制开阔度 + 裂口本身是瓶颈
  - 内容散布合理：content-placer 按碎片区域类型分配（安全区/巡逻区/高价值区）
- **风险与缓解（均服务于"把混合方案做成"，非退回 CA）**：
  - CA 可能产出不连通区域 → flood fill 连通性验证 + 自动打通 / 重连修补
  - Voronoi 碎片大小差异过大 → 约束最小/最大面积 + Lloyd 松弛迭代平衡
  - 裂口位置不理想 / 碎片过碎 → 在共享边界上按规则重选裂口、限制碎片数量区间
  - 上述任一缓解失败 → 在同一混合框架内重试 / 调参（重试上限内），而非切换到纯 CA 或其他生成器

### DEC-ARCH-010: Slice 6 外轮廓先交一块岛（生长+腐蚀）

- **选择**：C1 可走陆地 = 种子生长 + 腐蚀 + 最大四连通块。缓冲 64×42，界外格是 `TileType.VOID`（不可走、不画墙皮；视线口径原为不挡，**DEC-106（2026-08-29）翻转为挡光**：虚空吞光，`TileGrid.isOpaque` 对 WALL / VOID 均 true）。
- **与 DEC-ARCH-003**：003 的 Voronoi 分层仍是碎片内部 / 多块拼合的长期路线。本批不切 4–6 块 Voronoi 岛。人认的体验是「一块不规则陆地漂在虚空里」；约束 1 验收看看见的边，不看宏观分区是否先落地。
- **不退回**：BSP 方正房间。CA 不当墙的结构来源（墙是 C2 情景残块）。
- **坏图**：填满缓冲、啃边矩形、贴齐四边 → 丢弃重试，不换算法。
- **影响**：`TileType.VOID` 入枚举；`TileGrid.isWalkable` 只认地板/裂口。裂隙场景仍用手写图，直到 C4。

### DEC-ARCH-011: 污染体生产渲染器不住 gym（迭代 3）

- **选择**：方案 D（`ContaminationFormRenderer` / `d-mixed`）住 `src/entities/form-renderers/`。练习场 A/B/C 冻结对照留 `src/gym/form-renderers/`。`RiftScene` 只允许 import 生产路径。
- **理由**：层 B 的裂隙场景不得依赖开发练习场目录。人选方案 D 之后，继续把生产视觉放在 `src/gym/**` 是分层倒置。
- **不删**：A/B/C 源码。人还要在句法课并排对照。
- **影响**：I3-B 已搬家；接口只保留一份（entities）；gym registry 从生产路径取 D。I3-E 已把 `d-mixed` 接到 `RiftScene`。`check:lexicon` 断言 `rift-scene.ts` 不含 gym import，且 ready 时藏甲默认身体与乙丙丁几何漆、丁 depth < 50。

### DEC-ARCH-012: 陈列馆是观察工具；渲染器只开两条管道（迭代 4）

- **选择：** 练习场新课 `?lesson=lexicon-gallery` 只 attach 生产方案 D。不创建 `Enemy` / 宿主 / 玩家。`FormAttachContext` 增加可选 `textureNamespace`（丙/丁/甲纹理键前缀，防同键互删）与 `stainWorldPoint`（丁浊点锚点；缺省仍读相机中心）。出击不传这两个字段。
- **理由：** 陈列馆同一厅会并排 attach 键碰撞的丙/丁；丁浏览时相机中心会误触发浊点。改绘制语法会让目录不再等于出击外观。
- **不改：** `d/**` 像素配方、色板、帧、剪影。`RiftScene` 行为。CSV。
- **影响：** 陈列馆必须传唯一 namespace 并在浏览态把丁浊点钉到场地外。模块登记 `GymLexiconGallery` / `GymLexiconGalleryCatalog`。合同 `docs/tasks/iteration-4.md`。迭代 5 修订：切生产前陈列馆甲可挂基因谱模块（DEC-087 / DEC-ARCH-013），不是第三套方案。

### DEC-ARCH-013: 甲基因谱练习场先行，出击默认路径后切（迭代 5）

- **选择：** 甲组合式外形（骨架语法 + 共享构件 + 违规预算）新建模块，不原地改现行 `jia-silhouette` / `jia-paint` 让裂隙静默换皮。句法课与陈列馆甲先挂新模块。`RiftScene` 与默认 `deriveFragmentContamRamp` 在 I5-J 之前不动。`tools/contam-preview/` 只作论证，生产闸门 `check:contam-distinct` 测 `src/` 实现。**DEC-088 修订：** I5-J 只升甲绘制 + 街具残骸内容翻列，**不**把方言函数升为生产 ramp（生产量化归迭代 6 / DEC-ARCH-014）。
- **双路径收成生产默认（I5-J code 已交 2026-08-26）：** 生产模块 `src/entities/form-renderers/d/genome/`（节点 / 共享构件 / 违规算子 / `weld` / 按覆盖档选画布 / 街具残骸语法 / 门框语法 / 残茎语法 / 有机残影语法 / 虫语法 / 哺乳动物语法 / 大号蠕虫语法（永远横躺） / 朝向与信号相烘焙 / 可走步态）。出击 `d-mixed` 占地 = `attachJiaGenomeD`，与句法课 / 陈列馆同一份（`street_wreckage` / `doorframe` / `stalk_clump` / `organic_remnant` / `insect_remnant` / `mammal_remnant` / `worm_remnant` 走语法骨架再算子再 weld 再朝向/信号相；街具残骸与门框固着，残茎 / 有机残影 / 虫 / 哺乳动物 / 大号蠕虫可走）。旧 `attachJiaD` / `jia-paint` 只留给 A/B/C 冻结对照。**陈列馆检视会切朝向与信号相；基因谱甲消费 `facing4` / `signal` / `pose.moving`（DEC-098）。可走基体检视有 walk 帧，浏览仍静帧。** **I5-H 已交**陈列馆采样种子 8 + `check:contam-distinct`。不要代勾画面 PASS。I5-J 不升生产 ramp。
- **理由：** 生产甲已被裂隙消费。迭代 2→3 的先例是练习场点头再接线。覆盖档画布 48×64 会改变出击观感，必须先给人在无迷雾的馆里看。污染方言列当碎片身份已撤回。
- **不改（I5-J 仍守，I5-T 已覆盖最后一条）：** `src/scenes/rift-scene.ts` 尽量无 diff；乙丙丁形；A/B/C；色板；碰撞 20；`preview-paint.ts` 生产量化。三种生物已由 I5-T 翻出击（灯柱 / 栏柱仍 gym）。
- **影响：** 模块登记 ContamPreviewTools / JiaGenome；**I5-B 已落**基因谱空壳与练习场双路径；**I5-S 已落**基体表行；**I5-J 已翻列**（`street_wreckage` = sortie；`lamp_pillar` / `railing_post` = gym）；**I5-T 已翻列**（`insect_remnant` / `mammal_remnant` / `worm_remnant` = sortie；灯柱 / 栏柱仍 gym）；**I5-E 已落**街具残骸语法（`street-wreckage.ts`；灯柱 / 栏柱 / 标牌杆为种子邻域，不是三个基体；`check:jia-street-wreckage`）；**I5-F 已落**门框语法（`doorframe.ts`；中空开口，不是单杆+座；`check:jia-doorframe`）；**I5-N 人过**基因谱甲消费朝向与信号相（`bakeJiaGenome` / `check:jia-genome-pose`）；**I5-G 人未过 / 热修 code 已交**残茎 / 有机残影语法 + 可走步态（`stalk-clump.ts` / `organic-remnant.ts` / `gait.ts`；`check:jia-stalk-clump` / `check:jia-organic-remnant`；检视 walk 帧已接，画面等人再看，不要代勾好看）；**I5-K 人过（2026-08-26）**虫语法（`insect-remnant.ts`；足总数 4–10、可走；`check:jia-insect-remnant`；不要代勾画面 PASS）；**I5-L 暂过 / 馆藏目录四个邻域入口（2026-08-26）**哺乳动物语法（`mammal-remnant.ts`；一行基体；馆藏目录四个入口猫科/鹿科/爬行/类人；`check:jia-mammal-remnant`；不要代勾画面 PASS）；**I5-M 暂过（2026-08-26）**大号蠕虫语法（`worm-remnant.ts`；永远横躺，朝向换头端与贴地高低；`check:jia-worm-remnant`；不要代勾画面 PASS）；**I5-H 已交（2026-08-26）**陈列馆采样种子 8 + `check:contam-distinct`（测 `bakeJiaGenome`；目录锁 1866 / 甲 1632）；**I5-J 已交（2026-08-26）**出击默认绘制收口。合同 `docs/tasks/iteration-5.md`。

### DEC-ARCH-014: 碎片配色走共享地面量化，敌人与地面同一份函数（迭代 6）

- **选择：** L1 地板量化与 L2 `deriveContamRamp` / `deriveFragmentContamRamp` 抽成一份选色函数。`preview-paint.ts` 与敌人 ramp 禁止再各写一份无约束 nearest。地图课与出击同时变（DEC-071，无第二套地面 ramp）。对比度闸门 `check:contam-floor-contrast`（名以迭代 6 合同为准）由迭代 5 基因谱甲与本迭代地面/敌人共用。
- **理由：** 暖碎片 L1 塌到橄榄、地面簇零着色与敌人灰 ramp 是同一量化错误的三个后果。分叉会再制造一份同语义缺陷。
- **不改：** 地图连通算法；墙数组；每帧重烤地面；色板；地板亮度整体上调；迭代 5 出击默认甲绘制路径。I6-0 已选色温分组量化服务第二层（DEC-089）。**DEC-093：** `art-direction.md` 仅授权放宽 §5.2 规则 6 与 §1.2 规则 3（art 定稿）。禁止用「组内优先命名色格」或改偏置让量化落格互不相同来冒充身份。
- **影响：** I6-P 先等价重构 `buildMass`（并入 `gridWant`）；I6-Q 拆档；I6-G 只翻旧图书馆；I6-B 抽共享选色函数（不以底色落格为成功）；I6-F 按**新**配方填参数化列并删四列死数据（居民区公寓只改列、不启用）；I6-C 改地面；I6-D 接敌人（`deriveFragmentContamRamp` 调 `deriveContamRamp`，已交）；I6-E 对四张落闸门（`check:contam-floor-contrast`：CIE76≥18、青绿占比、烤图身份指纹；已交）。**DEC-097 / I6-C 热修：** 最终量化禁止对虚空与低亮走青绿组内色相方向提亮；虚空只落虚空黑三格；闸门追加虚空青绿 < 0.05% 与可走地无整格亮端四色（code 已交，**热修画面人 PASS**）。I6-H 已取消（`surface_material` 只接脚步）。居民区公寓本迭代不启用。合同 `docs/tasks/iteration-6.md`。模块 `ProceduralSurface` / `ContamPreviewTools`。

### DEC-ARCH-015: 占漆拓扑双路径（油膜已升出击；菌毯 / 灰幕仍旧皮）

- **选择：** 占漆外形另开模块 `src/entities/form-renderers/d/paint-genome/`（拓扑 → 漆 → 覆盖档拓扑违规）。句法课 / 陈列馆 occupancy `paint` 走 `attachBingPaintGenome`。**I7-S：** 出击与地图课 `d-mixed` 的 `case 'paint'`：`oil_film` → `attachBingPaintGenome`（省略 `paintVeinVariant` = `mix32(seed, 'oil_film_variant') % 3` 采样 3/4/5）；菌毯 / 灰幕仍 `attachBingD`。概念复用三层管线，禁止 import 占地 `d/genome` 的 `operators` / `weld` / 48×64 画布。论证原型 `tools/contam-preview/proto-bing.ts` 可移植算法，禁止 `src/**` import `tools/**`。
- **理由：** 占漆已被裂隙消费。菌毯 / 灰幕仍练习场先行，避免三类一起静默换皮。人锁定油膜三变体后，仅油膜这一支升出击（DEC-101）。
- **不改（I7 当时）：** 菌毯 / 灰幕裂隙默认；占墙 / 占空像素；CSV；A/B/C 冻结对照；占地已交骨架 / 算子；碰撞；迷雾。`veinTree` 缺省实现保留给闸门对照与抽卡 A/B/C。**DEC-104 / I8-G 已改** `preview-paint.ts` / `bakeGround`：生产不再铺氛围簇。
- **影响：** 模块登记 PaintGenome + GymFormAttach（`d/gym-attach.ts`）。闸门 `check:paint-genome-topology` 测 `bakePaintGenome`（缺省油膜仍是树对照）+ 接线断言。陈列馆 `check:gallery-catalog` 油膜三入口、目录 1974。不要代勾画面 PASS。I7-U 已收口 HOW 占漆油膜节与 gym.md。

### DEC-ARCH-016: 氛围簇烤漆离开生产路径（迭代 8）

- **选择：** `bakeGround` 缺省不再铺无主崩坏簇。出击与地图课不挂整图 `liveClusterBreath`。`cluster-pulse.ts` 文件暂留，只服务菌毯 / 灰幕旧皮。`deriveContamRamp` 仍服务敌人四档与占漆配色。占漆活层（DEC-070 / DEC-071）跟宿主自己走。
- **理由：** DEC-104。看得见的成片青绿必须是有主的漆。
- **不改：** 净化点 / 加厚三档；L1 渍/纹理/划痕；尘点 / 换路 / 天空巨影；占漆三变体与计费格。
- **影响：** 模块 `ProceduralSurface` / `ClusterPulse`。闸门 `check:contam-floor-contrast` 地面青绿改测上限。合同 `docs/tasks/iteration-8.md`。

### DEC-ARCH-017: 占漆配额读年龄、钉贪婪薪柴路径（迭代 8）

- **选择：** `rollPaintHostCount(seed, contaminationAge)` 用 `mix32(seed, 'paint-count')` 在闭区间均匀取整（新生 3–5 / 标准 6–8 / 古老 9–12）。`drawSortie` 抽一份占漆 form 复制 N 只，不再读簇、不再掷 70% 硬币。钉层改为 `paintFloors`：出生→争夺档/深档薪柴最短可走链，偏咽喉；放不下先降间距再扩候选，仍不足则 `generateRiftLayout` 整图重试。
- **理由：** DEC-104 / I8-R2。有主的漆要压在还敢不敢再拿薪柴的路上，且污染度跨度可感。
- **不改：** 甲巡逻条数；乙/丁互斥 1；油膜三变体仍按个体种子采样；漆不挡路；同身份 60s 旁白冷却。
- **影响：** `contamination-draw.ts` / `contamination-pins.ts` / `ContaminationHostSystem.create` 按 `paintFloors[i]` 物化。闸门 `check:paint-quota`。

### DEC-ARCH-018: 净化点世界模块走贴图管线（purif-visual-pass）

- **选择：** 核心、净化器、储藏不再以程序化几何体为生产默认。贴图住 `public/assets/sprites/modules/`，由 `BootScene.preload` 加载（核心三张静帧 + 净化器 8 帧图集 + 储藏 C1 8 帧图集）。`PurificationModuleEntity` 贴图缺失时回落到 Slice 7 几何体。
- **理由：** 几何体只完成「标识」、没完成「存在」（`docs/reviews/legacy-2026-08-28/purification-presentation-findings-for-director.md` P1）。这是游戏首条世界实体图片资源管线——角色仍是程序像素，污染体仍是程序像素，只有净化点这三台装置改贴图。
- **不改：** 模块规则 / 数值 / HP 三态阈值 / 脚下完整度条 / 交互半径；裂隙实体不改加载策略。
- **影响：** `purification-module.ts` 公开 `coreSpriteKey` / `PURIFIER_SHEET_KEY` / `STORAGE_SHEET_KEY` / `setCoreVariant`；场景键 1/2/3 切核心对照，生产默认 B。键 4/5/7/8/9 切裂隙入口外形对照（`rift-entrance-visual.ts`），生产默认卡 5 击裂（DEC-114）。Boot 另预加载供奉台 `offering-i-sheet.png`（DEC-115）与培养藏 `growth-a-sheet.png`（DEC-116）。DEC-111 / DEC-112 / DEC-113 / DEC-114 / DEC-115 / DEC-116 / DEC-117 / DEC-ARCH-019 / DEC-ARCH-020。

### DEC-ARCH-004: 自实现 Raycasting 做视野

- **选择**：自写 raycasting 算法生成视野多边形
- **理由**：Darkwood 式有限视野是三根体验支柱的直接支撑（"绝望边缘的紧绷"）。需要精确控制形状（锥形/圆形切换）、边缘柔和度、动态障碍物遮挡。第三方方案都不够灵活。
- **影响**：是性能瓶颈之一（每帧计算）。需要优化策略：光线数量限制、静止时缓存、分辨率降级。
- **参考实现**：2D Visibility algorithm (Red Blob Games)

### DEC-ARCH-005: DOM overlay 做复杂 UI

- **选择**：净化点分配/冲击结算等复杂界面用原生 DOM 实现，叠加在 Canvas 之上
- **理由**：Canvas 内构建表单/按钮/拖拽交互的成本极高。DOM 原生支持布局、事件、无障碍。不引入 React/Vue 因为界面不超过 3 个面板。
- **影响**：需要管理 DOM 层和 Canvas 层的显隐切换和输入焦点。
- **约束**：DOM UI 不能与游戏画面同时需要玩家输入（切场景时切换）。
- **[Slice 4.5 追加] 共享面板样式层**：面板数量从 3 个涨到 7 个后，每个面板各自写内联样式必然漂移（同一个"按钮"在两块面板长得不一样）。现在全部 DOM 面板共用 `src/ui/dom/panel-styles.ts`——单一幂等的 `<style>` 注入点 + 统一 `.game-panel` 类族（终端外观、右侧全高抽屉布局、条形/槽位/徽标组件）。**约束**：面板不得写自己的一套视觉基元；需要新组件时扩样式层，不在面板内联。视觉规范的真相在 `docs/design-notes/ui-art-overhaul.md` 与 `docs/art-direction.md` §6，样式层只是它们的实现。

### DEC-ARCH-006: LocalStorage 单存档

- **选择**：使用 LocalStorage 存储 JSON 格式的单存档
- **理由**：MVP 明确 out-of-scope 了多存档。LocalStorage 同步 API 简单可靠。单存档 JSON 预估 <100KB。
- **影响**：存档数据有 5-10MB 上限（因浏览器限制）；需要版本号做兼容迁移。
- **迁移路径**：如需多存档或数据量增大，升级为 IndexedDB。

### DEC-ARCH-007: 自实现 i18n 而非 i18next

- **选择**：自写 JSON 翻译文件 + TypeScript 类型推导，不使用 i18next
- **理由**：游戏文本总量有限（预估 <300 key），i18next 的插件体系、命名空间、后端加载等能力完全用不到。自实现方案零依赖、类型安全（key 拼写错误编译时报错）、代码量 <100 行。
- **影响**：不支持复数规则、日期格式化等高级 i18n 特性（本游戏不需要）。如未来语言超过 3 种或文本量爆炸，再考虑迁移。
- **设计规则**：
  - 默认语言：zh-CN（中文先行开发，英文后补）
  - locale 文件使用 TypeScript（非 JSON），享受类型检查
  - key 命名规范：`[domain].[context].[item]`，如 `hud.chaos.label`、`enemy.patrol.name`
  - 插值语法：`{variableName}`，运行时替换
  - 语言偏好存储在 localStorage（key: `coh_locale`）

### DEC-ARCH-008: 净化点为可行走空间（非纯 UI 界面）—— 核心功能决策

- **选择**：PurificationScene 是一个极小的俯视角可行走空间，复用共享移动/渲染管线，模块交互通过接近触发 DOM 面板
- **重要性（重要）**：这是本项目**核心的体验型功能决策，不是可选装饰**。它把"基地管理"从一张静态 UI 界面升级为可持续感知外部压迫的空间体验，直接支撑"孤独的仪式感""绝望边缘的紧绷"两根体验支柱。默认按本决策落地，不降级为纯 DOM/静态界面。
- **理由**：
  1. 复用渲染基础设施减少代码量（不需要为基地单独写一套 UI 系统）
  2. 可行走空间让"能看到外面的黑暗"成为持续的视觉体验而非静态背景图
  3. 接近触发 + DOM 面板 = 空间感（走向模块的过程）+ 操作效率（DOM 表单比 Canvas 交互好用）
  4. 边界外的动态黑暗内容强化"孤独的仪式感"体验支柱

- **共享移动/渲染管线的模块归属（消除"归属待定"）**：
  可复用的移动 / 视野 / tile 渲染**不属于任何单一场景**，抽为独立的"共享场景管线"模块，`RiftScene` 与 `PurificationScene` 均依赖它；各场景只保留自己独有的逻辑。归属如下：

  | 共享能力 | 归属模块（路径） | 说明 |
  | -------- | ---------------- | ---- |
  | 角色移动 | `src/entities/player.ts` | 同一 Player 实体实现，两场景共用输入 + Arcade 物理碰撞 |
  | 视野 / 光照 | `src/systems/visibility-system.ts` | 参数化复用（净化点内视野更大，主要用于边界外黑暗遮罩） |
  | Tile 渲染 | `src/systems/tilemap-renderer.ts`（新增共享模块） | 把 tile 数据渲染为 Phaser Tilemap；Rift 输入程序化数据、净化点输入手工静态数据。与 `src/generation/tilemap-builder.ts` 分工：builder 负责"生成数据→tile 数组"，renderer 负责"tile 数组→场景内可见图层" |

  场景独有逻辑（**不进共享管线**）：RiftScene 独有 AI / 混乱值 / 寻路 / 战斗；PurificationScene 独有 BoundaryAtmosphere / InteractionTrigger。

- **影响**：
  - 上述共享管线模块必须独立于任何场景实现（不能把移动/视野/tile 渲染硬编码在 RiftScene 内），否则 PurificationScene 无法复用
  - PurificationScene 地图是手工设计的静态小地图（非程序化）
  - 新增 BoundaryAtmosphere 系统（粒子+sprite 周期性渲染）
  - 新增 InteractionTrigger 系统（overlap 检测 + DOM 面板生命周期）
- **性能约束**：边界外渲染额外增加 30-50 粒子 + 最多 2 个 sprite，对帧率影响可忽略

### DEC-ARCH-019: 世界内交互点的外形分「地面贴花」与「立着的对象」两类挂法（裂隙入口，DEC-113）

- **决策：** 净化点的世界内交互点外形按**载体平面**分两类挂：
  - **地面贴花**（裂隙入口，`rift-entrance-visual.ts`）：像素画在地面平面内（与混凝土地面同一平面，顶视），Sprite 锚点取**中心**、depth **1**（地板0之上、动态实体[20,38)之下（DEC-120）），玩家可以踩过去。
  - **立着的对象**（核心 / 净化器 / 储藏 / **供奉台卡 I 环** / **培养藏卡 A 立缸**，前三台在 `purification-module.ts`，供奉台在 `offering-stand-visual.ts`，培养藏在 `growth-console-visual.ts`）：像素画成伪 3D（45° 等距），锚点取**脚底**，净化点按地面接触点动态排序（DEC-120）；默认depth20仅为创建初值。
- **理由：** 本作地面是顶视烘焙纹理，立着的对象是伪 3D 精灵——两者是两套投影。把地面上的东西按立着的相机画会被压成几乎看不见（裂隙入口那一版下俯 10° 就是这个问题）；把立着的东西按地面平面画会失去体积。载体平面选错，像素画得再好也不成立。
- **影响：** 新增世界内交互点外形时，先在身份锁里声明载体平面，再选锚点与 depth。`rift-entrance-visual.ts` 导出 `ENTRANCE_ORIGIN_Y = 0.5` 与 `ENTRANCE_DEPTH = 1` 作为地面贴花的基线。`offering-stand-visual.ts` 导出 `OFFERING_ORIGIN_Y = 26/32` 与 `OFFERING_DEPTH = 20` 作为立着供奉台的基线（DEC-115）。`growth-console-visual.ts` 导出 `GROWTH_ORIGIN_Y = 40/42` 与 `GROWTH_DEPTH = 20` 作为立着培养藏的基线（DEC-116）。Boot 预加载 `rift-e{4,5,7,8,9}-sheet.png` 与 `offering-i-sheet.png` 与 `growth-a-sheet.png`。画法纪律住 `.cursor/skills/pixel-models/SKILL.md`。

### DEC-ARCH-020: 培养藏卡 A 翻生产；加厚并进蜕变；安全区六点（DEC-116 / DEC-117）

- **选择：** 净化点西侧培养藏生产默认 = `growth-a-sheet.png`（40×42 × 8 帧）。加厚不再是世界交互点，并进蜕变面板第七张。边界安全区钳制改为六点（CORE / STORAGE / PURIFIER / 裂隙入口 / 防御点 / 改造祭坛）。
- **理由：** 人评卡 A「很好」并下令放入正式关卡。加厚是同一台培养藏上花薪柴抬上限，不需要场上第二根桩。
- **不改：** 加厚数值 / 存档 `moduleMaxHpTier` / 不进 `upgrades.csv` / 不吃折扣 / 不计稳定度 +3。对照课 `?lesson=growth-card` 留下，B/C 不删。
- **影响：** `growth-console-visual.ts` / `growth-panel.ts` / `purification-scene.ts` / `boot-scene.ts`。Boot 预加载 `growth-a-sheet.png`。DEC-116 / DEC-117。

### DEC-ARCH-009: 净化点边界的几何真相是曲面对象，不是 tile 网格

- **选择**：净化点边界由 `BoundaryShape`（极坐标压力 blob）定义；碰撞、可见性、地表 vignette、氛围粒子全部查询同一个形状对象。tile 网格降级为**仅供视野遮挡使用的不可见图层**。
- **理由**：边界要能被潮汐压缩、被方向性压力挤出不对称形态。tile 判定只能表达 32px 台阶状的圆，压缩时会出现可见的锯齿跳变，且"膜"这种 1-2px 的曲线结构无法落在 tile 边界上。把形状抽成可按角度查询的函数后，四个消费方自动保持一致——这是避免"碰撞边界和视觉边界差半格"这类经典 bug 的结构性手段。
- **影响**：
  - 碰撞：沿边界角度采样生成小静态体环（Arcade 只有 AABB，曲面墙只能用密排小体近似）
  - 可见性：`VisibilitySystem` 新增 `rayDistanceOverride` 注入点，净化点用 ray-blob 行进（步进 + 二分细化）替代网格 DDA；裂隙侧仍走 DDA。**这是 VisibilitySystem 唯一的场景差异化接口**
  - 形状每次进入净化点重算一次（潮汐状态变了），因此地表纹理必须同时失效重建
- **约束**：任何新增的"和边界有关"的表现或判定，必须查询 `BoundaryShape`，不得自己重算一个圆或读 tile。
- **风险**：静态体环的数量随边界周长增长；当前规模（约 180 个 8px 体）无性能问题，若净化点显著变大需改为逐帧动态生成玩家附近的碰撞段。

## 场景流转

```
BootScene (资源加载)
    ↓
MainMenuScene (标题/开始/继续)
    ↓
┌─────────────────────────────────────────────┐
│  核心循环                                    │
│                                             │
│  PurificationScene ←→ RiftScene             │
│  (基地管理/分配)      (裂隙探索/战斗)         │
│       ↑                    │                │
│       └── ImpactEvent ─────┘                │
│           (冲击结算后回到基地)                 │
└─────────────────────────────────────────────┘
```

- **RiftScene**：裂隙内的核心玩法（移动/潜行/战斗/搜刮/撤离）
- **PurificationScene**：净化点——极小可行走空间，复用俯视角渲染管线；玩家走近三个模块触发分配墙机，走近培养藏打开蜕变（含加厚）；边界外渲染黑暗+周期性模糊内容营造压迫氛围
- 两个场景共用同一套渲染基础设施（角色移动、视野系统、tile 渲染）
- 场景间通过 GameState 传递持久数据

## 核心系统交互图

```
┌─────────────┐     chaos:changed     ┌──────────┐
│ ChaosSystem │──────────────────────→│   HUD    │
└──────┬──────┘                       └──────────┘
       │ chaos:threshold                    ↑
       ↓                                    │ state updates
┌─────────────┐                       ┌──────────┐
│   Player    │←──player:damaged──────│  Combat  │
└──────┬──────┘                       └────┬─────┘
       │ position                          │
       ↓                                   │ enemy:damaged / enemy:killed
┌─────────────┐     enemy:alert      ┌────┴─────┐
│ Visibility  │──────────────────────→│    AI    │
└─────────────┘                       └────┬─────┘
                                           │ path request
                                           ↓
                                    ┌──────────────┐
                                    │ Pathfinding  │
                                    └──────────────┘
```

> 图中箭头是**数据流向**，不是调用关系。Combat → AI 的两条事件由 `RiftScene` 转译为 `reportDamage()` / `despawn()`；战斗的噪声（挥空也会发出，因此没有对应事件）走 `create()` 注入的 `CombatHooks.onNoise` 回调，同样由场景层转调 `AISystem.reportNoise()`。两个系统互不 import。

## 历史平面净化点方案（I30已替代，不作为当前合同）

### 设计概述

净化点不是纯 UI 界面，而是一个极小的可行走俯视角空间。玩家在其中移动，走到功能模块旁边触发 DOM 管理面板。关键氛围特性：能看到边界外的黑暗，黑暗中有隐晦的周期性内容暗示外部污染的存在。

### 空间规格

- **尺寸**：约 12x10 tile（几步路的范围）
- **内容**：
  - 玩家角色（可移动）
  - 三个功能模块实体（CORE 中心 / STORAGE 右 / PURIFIER 下，可交互，三态灯）
  - 供奉台（西南，卡 I 环；按 E 开防御槽）
  - 培养藏（中心左 3.5 tile，卡 A 立缸；按 E 开蜕变，加厚在面板内）
  - 裂隙入口（出击入口点）
  - 边界墙/栏杆（标记安全区域边缘）
- **边界外**：黑暗区域延伸到屏幕边缘（不是黑幕遮挡，是有内容的黑暗）

### 渲染管线复用

PurificationScene 复用 RiftScene 的以下基础设施：
- **角色移动**：同一个 Player 实体，相同的输入处理和物理碰撞
- **视野系统**：复用 VisibilitySystem，但参数不同（净化点内视野范围更大/全域，主要用于边界外的黑暗遮罩）
- **Tile 渲染**：静态小地图（手动设计，非程序化生成）
- **相机**：跟随玩家，但空间太小几乎不需要滚动

不复用的部分：AI 系统、混乱值、寻路、战斗（净化点内无敌人无威胁）。

### 动态力场边界（Slice 4.5 新增，取代静态圆形安全区）

Slice 4.5 前，净化点的边界是"tile 判定出的固定圆 + 边界外粒子"。现在**边界几何是一个独立的、被多方共用的形状对象**（`BoundaryShape`），世界模型是"被外界污染压力不均匀挤压的残余力场气泡"。

- **形状**：极坐标椭圆 × 潮汐强度缩放 × 两个高斯方向压力叶 × 交互点安全钳制（保证气泡永不挤破任何交互点）。压力方向按周期确定性生成，潮汐相位（crest / ebb）调制振幅。
- **生命周期**：每次 `PurificationScene.create()` 构建一次，之后是无状态查询对象（`radiusAt` / `normalizedDist` / `isInside`）。**不逐帧变形**——观感上的"呼吸"由独立的视觉层负责。
- **六个消费方**（这是本块最容易再次漂移的地方，改动 BoundaryShape 必须同步检查）：
  1. **tilemap 构建**：tile 中心在 98% 半径内即 FLOOR。该图层 `setVisible(false)`，**只作为视野遮挡网格存在**
  2. **程序化地表纹理**：用边界梯度带（inner / membrane / outer）画 vignette，软过渡替代硬墙
  3. **平滑 blob 碰撞体**：沿 98% 半径角度采样生成小静态体环，替代 tile 碰撞（曲面边界无法用 tile AABB 表达）
  4. **可见性**：`VisibilitySystem` 的 `rayDistanceOverride` 做 ray-blob 行进 + 二分细化，**替代 tile DDA**（见 DEC-ARCH-009）
  5. **BoundaryAtmosphere**：粒子/apparition 的生成与消亡半径跟随 blob
  6. **BoundaryBreath**：纯视觉叠加层——并发的局部短弧向内扫入 + 虚空侵入楔形 + 膜线内凹变形。视觉权重刻意压到背景级，无 gameplay 影响
- **设计权威**：规则与数值住在 `docs/specs/system-purification-impact.md`（边界规则组），不在本文档。

### 边界外黑暗氛围系统（Boundary Atmosphere）

这是净化点的核心氛围系统，目的是让玩家视觉上持续感受到"外面有东西在压迫"。

> **[Slice 4.5 更新]** 下文的"方案 A+B 混合（粒子 + 半透明 Sprite）"仍然成立，但它现在是**边界的氛围层，不是边界本身**：形状由 `BoundaryShape` 定义，粒子半径跟随该形状；地面到虚空的过渡由程序化地表的 vignette 承担，不再是"半透明黑雾层 + 硬墙"。原文中"圆形安全区""黑色底层 + 黑雾层"的描述按此理解。

**技术实现方案：**

```
渲染层级（从底到顶）：
1. 黑色底层（纯黑背景）
2. 模糊内容层（边界外的动态内容）
3. 半透明黑雾层（降低模糊内容的可见度，保持"隐晦"感）
4. 净化点地面/墙体（正常渲染）
5. 边界发光线（标记安全区边缘的微弱光线）
6. 实体层（玩家/模块/交互物）
7. HUD 层
```

**模糊内容层的实现：**

| 方案 | 实现 | 优势 | 适用场景 |
| ---- | ---- | ---- | -------- |
| A: 粒子系统 | Phaser ParticleEmitter，大颗粒、低 alpha、缓慢漂移 | 性能好、自然随机、Phaser 原生支持 | 通用"漂浮感" |
| B: 半透明 Sprite | 预制的模糊形状 sprite，周期性淡入/淡出/移动 | 可控性强、可设计具体形态 | 需要辨认出"类似形态"的暗示 |
| C: Shader（RenderTexture） | 自定义 fragment shader 做噪声扰动 | 最有机、最无缝 | 全屏均匀效果 |

**选择：A + B 混合**
- **底层**：粒子系统产出持续的微弱飘动（A）— 随机、低成本、有"活物"感
- **事件层**：少量半透明 Sprite 做周期性"浮现"（B）— 可控节奏、可设计具体形态暗示

**周期性行为设计：**
- 粒子持续存在（背景噪声），参数微调产生呼吸感（alpha 0.05-0.15 区间缓动）
- 每 8-15 秒（随机间隔），一个较大的模糊形态在边界外某处缓慢浮现 → 停留 2-3 秒 → 消散
- 浮现位置在边界不同方向轮换（不总是同一个地方）
- 冲击临近时频率加快、alpha 增强（与 GameState 的 impactIntensity 挂钩）

**性能约束：**
- 粒子数量上限：30-50 个（大颗粒、低频发射）
- Sprite 浮现同时最多 2 个
- 所有边界外内容在屏幕外不渲染（Phaser 自动裁剪）
- 不使用实时 blur shader（用预模糊的 sprite 资产代替）

### 历史平面模块交互机制

以下overlap zone仅记录旧平面方案。正式Last Light以本文件R11的2026-09-30操作面交互及`system-purification-impact.md`的P2为准，不能按旧1.5 tile圆回退。

- 每个功能模块是一个带碰撞体的 Sprite（有视觉状态：健康/受损/严重受损）
- 玩家进入模块周围的触发区（overlap zone，约 1.5 tile 半径）时：
  1. 显示交互提示（"按 E 管理"）
  2. 按下交互键 → 激活 DOM overlay 管理面板
  3. DOM 面板打开时：游戏暂停输入（玩家不能移动），Canvas 层加暗色 overlay
  4. 面板关闭时：恢复游戏输入
- 裂隙入口的交互逻辑相同，但触发的是"出击确认"面板

### 新增系统注册

| 模块 | 路径 | 职责 |
| ---- | ---- | ---- |
| BoundaryShape | src/systems/boundary-shape.ts | 历史平面/练习场兼容几何（I30不用作正式碰撞） |
| BoundaryBreath | src/systems/boundary-breath.ts | 边界局部压力冲击与膜变形（纯视觉） |
| BoundaryAtmosphere | src/systems/boundary-atmosphere.ts | 历史平面外部模糊内容；I30已换三层作者资产与局部接触活动 |
| ProceduralPurificationSurface | src/systems/procedural-purification-surface.ts | 净化点地表逐像素生成 + 边界 vignette |
| InteractionTrigger | src/systems/interaction-trigger.ts | 接近触发交互（overlap 检测 + 提示 + 面板激活） |

## 性能约束

| 指标 | 目标 | 检测方式 |
| ---- | ---- | -------- |
| FPS | 稳定 60（最低不低于 30） | Chrome DevTools Performance |
| 首屏加载 | < 3 秒 | Lighthouse / Network tab |
| 资产总大小 | < 10MB（首屏 < 2MB） | `npm run build` 后检查 dist/ |
| 内存泄漏 | 无（长时间运行无持续增长） | DevTools Memory timeline |
| Raycasting | < 2ms/帧（60 条光线内） | Performance.now() profiling |
| Pathfinding | < 5ms/次（单实体） | 定时器监控 |

### 性能规则

- **游戏循环禁止**：new Object / 数组字面量 / 字符串拼接（预分配所有临时变量）
- **对象池**：子弹、粒子、伤害数字、音效实例全部池化
- **Raycasting 优化**：玩家静止时缓存结果；降级策略（30fps 时减少光线数）
- **AI 分帧**：N 个敌人的寻路分散到 N 帧执行（每帧最多 1 次 A*）
- **Tilemap**：依赖 Phaser 内置视锥裁剪（Culling），不渲染屏幕外 tile

## 技术风险

| 风险 | 影响 | 概率 | 缓解策略 |
| ---- | ---- | ---- | -------- |
| 视野 raycasting 性能不足 | 帧率下降 | 中 | 光线数量限制（30-60）、静止缓存、WebGL shader 备选方案 |
| CA 地图不连通 | 无法通行 | 中 | Flood fill 验证 + 自动打通最大连通区域；碎片内重试上限 3 次 |
| Voronoi 碎片大小不均 | 体验不一致 | 低 | 约束最小/最大面积；Lloyd 松弛迭代平衡 |
| 多敌人寻路卡顿 | 帧率下降 | 低 | 分帧计算；路径缓存；远距离敌人用简化寻路 |
| Phaser 内存泄漏（场景切换） | 长时间运行崩溃 | 低 | 严格场景 shutdown 清理；定期检测 |
| 浏览器 LocalStorage 空间不足 | 存档丢失 | 极低 | 存档压缩；数据精简；错误提示 |
| 移动端音频 Autoplay 限制 | 无声 | 中 | 首次交互 unlock；静默播放检测 |

## 开发命令

- 启动开发：`npm run dev`
- 构建生产：`npm run build`
- 类型检查：`npm run typecheck`
- 预览构建：`npm run preview`
- 污染对比度 / 青绿 / 烤图身份指纹：`npm run check:contam-floor-contrast`
- 色板副本漂移：`npm run check:palette-quantize`
- 搜刮堆 vs 地面对比度（DEC-110）：`npm run check:loot-pile-contrast`

## 资产加载策略

- **Boot 阶段**：加载 loading bar 所需最小资源；并预加载净化点模块贴图（DEC-ARCH-018：`assets/sprites/modules/core-v6-{a,b,c}.png` + `purifier-b1-sheet.png` + `storage-c1-sheet.png`）与裂隙入口贴花（DEC-ARCH-019：`rift-e{4,5,7,8,9}-sheet.png`）与供奉台（DEC-115：`offering-i-sheet.png`）与培养藏（DEC-116：`growth-a-sheet.png`）
- **Preload 阶段**：按场景按需加载（Rift 资源 / Purification 资源分开）。模块贴图因体积小、场景必用，放在 Boot 而不是 PurificationScene 内再拉
- **格式要求**：
  - 图片：PNG（像素风，不需 WebP 压缩）
  - Spritesheet：模块图集按实体画布（净化器 32×44 × 8 帧）；角色 / 敌人仍是程序像素，不走本目录
  - 音频：MP3 + OGG 双格式（覆盖所有浏览器）
  - 字体：交互面板正文/标题同用系统中文无衬线，数字等宽；主菜单及低语沿用R2字体；不再加载COH Pixel或等待该字体文件。

## 音频技术规范

- **API**：Phaser 内置 Sound Manager（基于 WebAudio，fallback HTML5 Audio）。场景与系统不直打 `game.sound.pauseAll` / `resumeAll`。
- **加载**：BootScene 预加载全部 43 个 key 的 `.ogg` + `.mp3`（`/assets/audio/{bgm,ambient,sfx/...}/`）。Vite 从 `public/assets/audio/` 提供。
- **控制**：`AudioManager`（`src/managers/audio-manager.ts`）封装 playBGM / stopBGM / playSFX / playAmbient / stopAmbient / setLayerVolume / playSpatialSFX / pauseAll / resumeAll / unlock。分组常量 Master 1.0 / BGM 0.6 / Ambient 0.5 / SFX 0.8（本 Slice 无面板、不进存档）。
- **格式**：每个 key 非空 OGG + MP3（浏览器择一）。禁止运行时 OscillatorNode 冒充交付。
- **限制**：同时播放上限 8 轨。溢出踢最早/最低优先级的 game SFX；UI（`sfx-ui-*`）与循环床不可被踢。
- **首次交互解锁**：BootScene 绑定 pointerdown/keydown/touchstart；MainMenuScene 再绑一次（已解锁则空操作）。

## 存档数据结构（概要）

```typescript
interface SaveData {
  version: number;               // 存档版本号（向前兼容用）
  timestamp: number;             // 保存时间戳
  cycle: number;                 // 当前循环数（第 N 次出击）
  purificationPoint: {
    modules: ModuleState[];      // 各模块状态
    kindlingReserve: number;     // 薪柴储备
  };
  player: {
    health: number;
    inventory: ItemSlot[];
  };
  meta: {
    impactIntensity: number;     // 当前冲击基础强度
    totalKindlingEarned: number; // 累计获取薪柴（统计用）
  };
}
```

注意：裂隙内的状态（地图/敌人/混乱值）不存档。死亡或撤离后裂隙数据丢弃。只持久化净化点状态。

## 国际化 (i18n) 技术规范

### 支持语言

| 代码 | 语言 | 状态 |
| ---- | ---- | ---- |
| zh-CN | 简体中文 | 默认（先行开发） |
| en | English | 后续补充 |

### 架构设计

```typescript
// 使用方式（Phaser 场景 / DOM UI 中均可调用）
import { t, setLocale, getLocale } from '@/i18n';

// 简单文本
const label = t('hud.chaos.label');  // "混乱值" or "Chaos"

// 带插值
const msg = t('hud.chaos.value', { current: 45, max: 100 });  // "45 / 100"

// 切换语言
setLocale('en');
```

### Key 命名规范

```
[domain].[context].[item]

域名(domain):
  hud       — 游戏内 HUD 文本
  menu      — 菜单/标题界面
  rift      — 裂隙内提示
  purify    — 净化点界面
  item      — 物品名称/描述
  enemy     — 敌人名称/描述
  impact    — 冲击相关
  common    — 通用（确认/取消/返回等）

示例:
  hud.chaos.label        → "混乱值"
  hud.health.label       → "状态"
  menu.title             → "COH"
  menu.newGame           → "新远征"
  menu.continue          → "继续"
  rift.exitHint          → "撤离点已标记"
  purify.allocate.title  → "薪柴分配"
  item.distorter.name    → "干扰发生器"
  item.distorter.desc    → "释放异源干扰波。短暂致盲周围污染体。"
  enemy.patrolInfiltrate.name → "巡视渗透体"
  impact.warning         → "边界压力上升"
```

### 文本风格约束

所有翻译文本必须遵守 `world.md` 中定义的叙事语调规则：
- 冷峻克制、陈述事实、不渲染情绪
- 无人称或旁白体
- tooltip/简述不超过 15 字
- 详细描述不超过 40 字
- 禁止诗意化措辞、感叹号、修辞性疑问

### 语言切换机制

- 语言偏好存储在 `localStorage` (key: `coh_locale`)
- 首次加载：检测 `navigator.language`，匹配则用，否则 fallback 到 zh-CN
- 切换语言后需要刷新当前场景的所有文本（通过事件通知各 UI 组件更新）
- 切换入口：主菜单设置选项（MVP 可简化为 MainMenuScene 上的语言按钮）

### 性能注意

- locale 文件在 BootScene 时全量加载（文本数据量极小，<50KB）
- `t()` 函数是纯同步查找（对象属性访问），不涉及异步/IO
- 游戏循环中可安全调用 `t()`（无 GC 压力，返回已存在的字符串引用）
- 带插值的调用会创建新字符串——HUD 中频繁更新的数值文本应缓存结果，仅在值变化时重新调用


### 迭代11 R4核心样板接线

`PurificationScene`负责核心聚焦/恢复镜头与真实投影；`openCoreAllocationSample()`供开发页调用生产路径，`cancelCoreAllocationSample()`在开发切屏时即时取消。`PurificationModuleEntity.setInteractionReadoutActive()`仅在核心交互期隐藏世界HP条，退出恢复。核心确认用既有柔光纹理响应。`panel-styles.ts`只增加core-allocation作用域，不改已锁HUD。`ui-review.html?sample=core`为内存示例直达入口。


### 迭代11 R5：六点场景交互

`WorldInteractionContext` / `bindWorldInteraction` 位于 `src/ui/dom/world-interaction.ts`，只提供实际相机投影、面板局部class、独立实体名节点及rAF清理；列表重建不会移除实体名。三个分配复用实体读数；defense/growth的open可选第二参数context，loadout的open可选第三参数context。无context的旧调用仍兼容。

`PurificationScene.openWorldInteraction(target)`是六点开发入口，也调用正式E路径。焦点状态持有world point和可选Module，退出守卫共用；`cancelWorldInteraction()`支持开发切屏。scene shutdown时相机已经销毁，丢弃快照而非setScroll。入口确认沿用原出击回调，不先恢复镜头；转场归scene Clock，shutdown取消计时器与过渡DOM。出击交接在移除黑幕/主动资源清理之前立即`sys.setVisible(false)`，防止`scene.start`尚在队列时渲染半卸载的净化点；Phaser正常`Systems.start`恢复其可见性。

`ui-review.html?sample=world`自动内存示例，支持六点切换/重置/零库存；普通开发页另有长库存。开发页运行时异常以可见文本显示，不向正式构建添加调试入口。

### 迭代11 R6：场景菜单

`panel-styles.ts`以`.scene-menu`和`.scene-menu-backdrop`为报告、暂停/覆盖确认、撤离/阵亡及冲击结算提供无框排字与全屏渐隐暗场，均挂既有`#dom-ui-root`。各菜单添加专属定位类，无新增相机聚焦、数值或系统API。结果正文滚动、底部动作固定。失焦遮蔽在`main.ts`复用同一暗场；主菜单只统一字体。暂停悬停改为pointermove且仅选项变化才刷新，避免pointerover与DOM重建互相触发。

开发审查页增加`?record=saved`内存摘要，供暂停覆盖确认和主菜单继续态审查；所有save/load/delete仍隔离，正式构建不包含该页面。

### 迭代14验收入口

`ui-review.html?sample=entry` 增加新档、继续、坏档内存夹具与生产键盘启动、逐帧可见DOM报告、输入压力、暂停/恢复和中止重入。`motion=off` 仅在该开发文档模拟减少动态。记录音轨实例ID/实际音量、场景/罩/HUD/镜头、角色位置与save调用次数；不读取正式存档，也不注册生产菜单选项。证据与边界见 `docs/qa/iteration-14.md`。


### 迭代16接线补充（DEC-124）

`attachJiaGenomeD`在虫分支委派`attachInsectVisual`；离线`bakeJiaGenome`同一虫分支委派`bakeInsectModel`。其他家族保持原渲染器。`FormVisual`可提供当前形体闪白源，`CombatSystem`同步复制到自有池纹理以跨越实体销毁。`RiftScene`将真实攻击时钟写入可选`FormVisualPose.attack`；练习场没有战斗时钟时使用预览信号。

出击组合通过`supportsRuntimeForm`能力筛选，`floorMotionFor`统一固着/转面/巡游规则；完整字母表仍由CSV生成、陈列馆保留，生产池只抽有行为消费的部分。旧虫构件、帧数、色板与审美闸门属于历史实现，不约束迭代16新样板（用户FATAL）；此处仅记录技术路由，不将旧审美经验传播进新设计。

R2 DEV对照：`FormVisual.setReviewCoverage`为可选接口，仅虫实现且DEV守卫；`RiftScene.probeReviewCoverage`转发给当前visual。暂停刷新复用最后pose并传deltaMs=0，覆盖档进入帧缓存键；正式渲染默认仍读form.coverage，未新增纹理或机制状态。

### 迭代17接线（DEC-125）

新增CSV基底human_remnant，不复用organic_remnant身份。`attachJiaGenomeD`与`bakeJiaGenome`在人形分支直接转独立模型，与虫相同的战斗输入协议，但造型实现相互独立。GenomeCanvas支持64宽；HumanVisual使用64×64纹理、(32,42)原点、960ms步行周期。覆盖预览只改外观输入；真实CombatSystem保持伤害/射程/350+80+240ms阶段。池按源尺寸复制，64像素人形可沿用当前轮廓死亡反馈。

I17人形脚底以上高度增大，Enemy的状态点在人形方案D显示时提升至脚底y−44，避免原y−22/24的点落到胸部；状态含义、颜色与时序不变，其他模型偏移保持。


### 迭代18 R3生产合同（DEC-126，取代上文I3–I17与I18首版临时分支说明）

生成层读取五份 CSV：`contamination-families`（家族可实现能力）、`contamination-dialects`（地图权重与禁止）、`contamination-encounters`（听觉职责分配）、`contamination-behavior-profiles`（节律/感官时钟）、`contamination-body-profiles`（身体运动与攻击）。codegen 输出 family/capability/body 三份 typed data。抽样前执行交集过滤，成句不得绕过条件。R4全场恰好一个听觉职责，仅在占地；空间钉点、出生、朝向、路径和配额保持原合同。

`production-models.ts` 注册六个正式占地家族。虫、人各1主形；兽、蠕虫、有机残影、残茎各3主形，共14主形、三档42配置。门框在R3曾仅wall/anchor，R4连同墙锈整体退gym；街具仍gym，二者不再注册地面生产模型。`genome/attach` 和 `genome/bake` 均委派同一注册表，历史骨架只保留未注册gym底材的回退。`gym-attach` 直接沿用所选正式渲染器的分发，菌毯/油膜/灰幕全部共用paint-genome并有独立材质，练习场、检视室与出击不另选一套皮。

`model-animation` 以真实位移驱动步态，以 Combat 的 phase/progress/facingAngle 驱动攻击。`model-visual` 每体一张动态纹理（虫48×48，其余64×64），最多64个CPU帧，隐藏时不烤图或上传；销毁移除缓存与纹理。可选 `activity` 驱动休止、醒转、活动姿态；首次按当前状态初始化，后续240ms平滑过渡；收势接静止零相位。模型不改位置、碰撞或判伤。

AI 的 `activity-state` 在既有五态前设节律门，`contact-separation` 对包括同心/静止在内的身体做地形合法分离。Combat 从身体profile统一读取速度以外的攻击字段，真实扇区、预告与动画使用同一个时钟。Host 与 AI 共用格子LOS；新增墙窄视、墙听觉、反视体积，且经 `hearingPolicy` 共用消声倍率和扣次入口。墙预告直接读危险格与350ms实际预备，体积形体与透明度读真实活动门状态；余响/散光/间距已各有结构，不再生产同云换色。体积材质烤图限20Hz，位置与活动透明度仍逐帧更新。

`pollution-review.html` 仍只使用真实 RiftScene，隔离正式存档。可选占地或环境宿主，显示生成词素、真实activity/velocity/attack、帧率与纹理数，采集12秒轨迹，重进/伤害/死亡使用生产路径。覆盖下拉仅改变模型对照外观，不伪造机制或生成统计。页面不进入正式构建。


I18接地点排序：Rift/Gym复用`GroundDepthSorter`，通过可选`FormVisual.setGroundDepth`排列玩家与正式占地身体；POST_UPDATE读取真实接地点，生成、死亡与换模型重建列表。同Y按身份稳定排序。侦测标记与战斗闪白40、迷雾50保持独立，墙/漆/体积不参与身体排序；净化点实现未改。


I18物理收口：`AISystem`注册Arcade `worldstep`，累积实际物理时间后测量已完成位移；无物理步的渲染帧保留最近实际速度，避免120Hz画面/60Hz物理交替walk/idle。销毁移除监听。R3没有生产静态底座；门框仅Host，街具仅gym。`moveScale=0`底座碰撞及街具20×20历史body保留为gym回归，不代表退休角色仍上线；移动敌人保留原站距逻辑。`generation/static-body-access.ts` 以完整玩家体积和4px导航检查出口/拾取可达性，零静态快路；阻塞时原槽预先排除静态候选重抽，保留其他职责与几何，仍无解拒绝布局。新增验证`check:physics-runtime`与`check:static-body-access`。


### I18 敌人检视室：替代污染体练习场

`enemy-inspector.html` → `src/gym/enemy-inspector.ts`（开发DOM目录与模式控制）→ `EnemyInspectorPreview` / `EnemyInspectorArena`。模块分别住 `enemy-inspector-catalog.ts`、`enemy-inspector-preview.ts`、`enemy-inspector-arena.ts`，以及R3同场景校准`enemy-inspector-context.ts`。目录消费生成后的家族能力表及生产主形函数；预览消费生产 bake/renderer；实战消费生产 AI/Combat/Hosts，控制台样本不创建存档流程。两种模式传递同一 form/seed，退出销毁场景资源。旧 `?lesson=lexicon` 重定向且 GymLexiconScene 不再注册；其地图/表单 helpers 保持复用。其他 gym 课与真实 RiftScene 验收页不变。独立检视入口随 gym 构建，不挂正式主菜单。说明与验收入口见 docs/dev/gym.md。


### I18 R3 新模块与跨层合同

- `src/entities/form-renderers/d/body-pixel-material.ts`：六生物baker共享有限材质阶、部件坐标上的折痕与选择性像素内缘；解剖与动作仍由各家族拥有。不上移到屏幕空间，不修改碰撞/脚底或判伤。
- `src/entities/form-renderers/d/environment-pixels.ts`：墙、漆、空共享像素簇工具、材质墨色和真实activity读取。环境主体各自定义结构；不依赖旧云模板换色。
- `src/entities/form-renderers/d/paint-genome/material.ts`：菌毯/油膜/灰幕的材质与内部动作。`bake.field`仍是唯一表面足迹源；`bing.ts`代理`attachBingPaintGenome`，三个基底全部提供`stepFloors`。
- `src/generation/wall-host-placement.ts`（R4仅历史兼容）：纯`doorwayWallSeats(edges,grid)`返回建筑合法墙面座位与朝向地板。历史抽样将其存在性传入`hasWallOpenings`；Host复用同一选择。R4正式抽样无墙权重或合法墙基底，不走门框/墙锈fallback。
- `src/gym/enemy-inspector-context.ts`：`EnemyInspectorContext`使用`generateRiftLayout`真实地图及`RiftSurfacePainter`地面，摆放六个生产地面家族、所选环境宿主和生产Player做尺度/材质同场景比较。属于视觉校准，不伪称AI实战；实战仍由`EnemyInspectorArena`承担。场景按实际地图设物理world bounds，shutdown释放所有visual、Player、Host及surface。

`FormAttachContext.isWalkableFloor?(col,row)`由RiftScene、EnemyInspectorArena、EnemyInspectorContext显式传入，renderer按其裁切像素、危险沉积和`stepFloors`。Host独立使用`isWalkable`优先、`!isOpaque`兜底并拒绝越界；无网格的历史外部调用保留兼容。过滤后没有合法表面时禁用Host并清核，不发玩家击杀事件；核座位只能来自过滤后的footprint。菌落核按确定性完整二点/三点搜索选座，先争取Chebyshev间距≥3格，再退≥2格；裁切后的紧凑patch若确实放不下，允许最后使用两个不同的相邻合法格（≥1格，即32px），仍保持独立核心、命中和计费，不降成单核或重叠同格。若仅余1合法格则禁用部署；128正式种子审计必须证明没有此类配额蒸发。实现由`colonyNucleusSeatsInFloors`完整搜索小型footprint二点/三点组合，避免旧贪心起点漏解；先按坐标排序确保输入枚举顺序不影响结果。

`getVisualPin(bing)`固定返回`host.pin.cx/cy`。`relocateBingColonyNuclei`更新可打核心位置而不移动地表锚；RiftScene与检视室两个场景的cluster pose取visual pin，renderer沿固定ctx.pin做世界地形裁切与登记。`host.core`不能再次用于整张漆面原点，否则核重座会令图像和危险格错位。

Host `setStepFloors(id,floors)`与`isPaintFloorActive(id,col,row)`组成表面合同：已登记空表面禁用该Host且无危险；菌落使用表面与活核范围交集；无核场使用完整登记面。材质层消费同一活跃格判定，死核释放区衰暗。清空、purge、重建释放登记；practice不继承旧地图可走格缓存。墙动画读取`getAttackVisualState/getActivityVisualState/getStrikeFloors`，丁读取实时pin AABB与活动门，视觉不自行决定危险时刻。

R3历史范围为14生产基底（6占地/2墙/3漆/3空），当时128种子证据为232个去别名形态行为组合、47行为键、570候选/492职责可分配；R4现值见页首。不是物种计数，也不代替美术终审。旧模块表中的I5上线记录、历史抽卡厅和已锁定描述仅表示当时状态，若与当前范围冲突均已由R4取代。


R3附墙可见投影补充（R4仅历史兼容）：门框/墙锈主体沿真实面法线向地侧投影10px（渲染仍在迷雾之下），核保持原seam 0–2px、危险格不动。真实单帧strike触发140ms纯表现收势，后续windup即时显示，不延长伤害或延后预告；四向外伸限制在相邻32px格内。


### I19 正式武器与库存接线（DEC-138）

`data/weapons.csv`、`weapon-qualities.csv`、`weapon-attack-profiles.csv`、`weapon-loot.csv`、`weapon-first-discovery.csv` 经 codegen 生成 weapon-data；survival-attributes.csv 生成 survival-data。草案表不作为运行时源。

`weapon-swing.ts`拥有每次挥击抽样、时间窗口与共享目标预算，Combat统合身体及Host登记的核；Host不再独立轮询武器有效帧。`player-weapon-rig.ts`读取同一攻击姿态，脚底固定，拆分上身/双臂与32px武器握点。`crowbar-pixels.ts`共用于持握、地面物，PNG图标由同源导出。

`inventory-store.ts`是唯一实例/归属/装备/出击账本所有者；`inventory-presenter.ts`与DOM视图共享于报告物件页、入口备行及裂隙Tab拾获（B已由DEC-142下线）。`field-loot-inventory.ts`提交揭晓/取得/交换/落地，`weapon-loot.ts`使用独立确定性随机流。`survival-attributes.ts`从已提交库存派生抗性及负重速度，场景订阅后更新玩家、Chaos及HUD；预览不更改运行时属性。

2026-10-09备行按用户复评改为同一`inventoryPanel`内部的`pollution / equipment`两个顺序环节。污染页只选级并进入配置，`depart`与主动作入口都限制为行装页才允许出发；选级页Shift+Enter不绕过流程。配置复用净化点catalog的单列、48px行高、选中ID、列表/详情更新和上下逐项导航，仅装配动作能力随prepare上下文变化。装置三项读数留在已有StatusPanel存续报告，不在备行重复。两页往返仅改变UI会话状态，保留真实装配、筛选/选择与独立滚动，不改变库存所有权、存档schema、生成身份及出发保存事务。样式限定prepare，继续挂`#dom-ui-root`与960×640逻辑画布。`prepare-review.html` / `src/dev/prepare-review.ts`以Boot前注入的内存存储运行真实场景，夹具只用于DEV，不接触玩家记录。具体合同归`system-field-inventory.md`第5节，新验证归`docs/qa/preparation-flow-2026-10-09.md`；旧总览版本证据不自动覆盖本流程。

2026-10-10新增独立视觉展示 `docs/art/demos/preparation-threat-sample/index.html`，仅由开发 URL 打开，不注册到游戏入口、生产构建或存档流程。首版远景解读被用户纠正为整层半透明 UI 遮罩；之后 E201 版本又获“动态像静态、缺少切档过渡”的反馈，两轮证据均保留历史，不提升为当前动态达成。`background.ts` 只读消费正式 `LastLightRenderer`、布局及 Last Light 资产，固定静息相位后提供三档相同的世界底图和实际 `actorRegion`。

当前共享实现 `src/ui/dom/preparation-veil.ts` 拥有完整 960×640 WebGL2 画布和 RAF／资源生命周期，`veil-shader.ts` 绘制主层／薄层错方向输运与五处局部错相半卷场，`veil-motion.ts` 管理连续运动及切档外观；`uTime`独立传入连续模拟时间，局部伸入、横拉、残痕与运输共享暂停/隐藏/行装降速生命周期。低／中／重主流候选为 12／20／28 逻辑 px/s；切档主前沿升 0.82 秒／降 1.02 秒，滞后尾层最晚 1.34 秒结束；快速改选从当前值追随，不重置纹理时间或排队。层位是世界→CSS基础阅读暗场→veil→文字，人物保护固定、文字／命中区不位移。默认播放并提供显式动／静、氛围及隐藏文字按钮；本次动态演示不因 OS 减少动态偏好自动静止，不改变 OS 或正式游戏设置。行装降速；关闭先停 RAF/撤销监听，再删除GPU对象并通过`WEBGL_lose_context`释放本画布context，重开创建新画布；编译/必要uniform初始化失败同样释放已取得的context。正式面板和样例共享此生命周期，不能以DOM移除或等待GC代替context回收。没有静态降级冒充 WebGL2 动态可行性。

`capture.ts` 从实际 worldCanvas、CSS 暗场快照、实时 veilCanvas 和同 DOM 透明文字缓存合成 960×640 画布，用 captureStream／MediaRecorder 录制 10 秒低→中→重→低真实切档。DOM 预热在录像外完成，每帧不重新读 DOM、不重画另一套视效；WebGL preserveDrawingBuffer 支持真实帧采样。输出本地 WebM Blob，`sample.ts` 拥有视频／下载 URL 并在替换及销毁时释放。取消、隐藏、pagehide 和异常会释放录制 RAF、tracks 与监听；污染或空 SVG 快照明确报错。Root 已录得约 5 MB 的首个 960×640／10 秒片段，实际页面 console error 为空，包含 DOM.Iterable 的定向 strict 通过；最终帧序列及美术修订仍待本轮复核。记录归 `docs/reviews/artifacts/preparation-threat-motion-2026-10-10/validation.md`／`art-review.md`，不以技术通过代签观感。

`sample.ts` / `sample.css` 保留独立 A/B 排字和单列行装承接；候选文案读本目录 `copy.csv`，普通撬棍身份／耐久只读现有 CSV。B 常驻审稿，预览无声、不实例化业务库存、不读写存档、不执行装配或出发。样例内 `#dom-ui-root` 与画布同为960×640，预览包裹层以 ResizeObserver 等比缩放舞台；不是游戏响应式布局。页面/HMR销毁撤销自身事件、ResizeObserver、动画、录制与背景资源。样例保留独立审稿入口；正式游戏现从 panel→presenter→PurificationScene 接状态桥，样例的overlay/motion/shader转引生产共享实现，避免视效分叉。制作与验证范围归[威胁表达计划](tasks/preparation-threat-ux.md#当前独立视觉样例2026-10-10)。

出发先保存beginRun，再转换场景；RunController先保存死亡/撤离settleRun，结果只读实际returnedIds。基地收益/冲击/潮汐/baseSettled通过SaveManager.commitWorldTransaction保存一次；失败保留会话结果并锁下一次出发，重试只写快照。开发ui-review的此事务也隔离真实存档。

未完成出击的刷新/退出政策尚未确定；当前session阻止active账本载入基地，保留原记录并说明无法继续。该保护不是裂隙快照恢复。


### I19 战斗试验场（DEC-140）

`combat-lab.html` → `src/gym/combat-lab.ts` / `combat-lab.css` → `CombatLabScene`（`combat-lab-scene.ts`）。`combat-lab-types.ts`声明配置及观察状态；`combat-lab-runtime-ground.ts`将受控场地适配到生产`RiftSurfacePainter`。逻辑画布960×640；独立开发入口纳入Vite多页构建，敌人检视室提供跳转，不挂正式主菜单。

武器/工具消费生成表，敌人消费检视室共享的合法家族与形态目录；运行时直接复用Player、CombatSystem、AISystem、Host、ToolSystem、ChaosSystem、生产模型和深度排序。场地是固定试验几何；不模拟完整迷雾、搜寻或出击结算。所有攻击及受伤走真实系统，免伤选项默认关闭。

入口加载完生产依赖后及场景初始化时显式`inventoryStore.setPersistence(null)`，训练实例仅在本页内存重建，不加载或写入正式存档。配置修改重开并暂停，点击场地恢复；清场/倒地可自动续场，R手动重开。结束回合关闭伤害与移动但继续消退战斗表现，shutdown释放纹理、实体和监听。

`tools/inventory/check-combat-lab.mjs`在独立浏览器上下文验证真实输入、伤害、消费、配置和生命周期，并以存档哨兵检查保存隔离；执行结果见`docs/qa/iteration-19-combat-lab.md`。


### I19 首次体验反馈（DEC-141）

`entities/hit-reaction.ts`拥有按subjectId订阅的纯表现冲量与220ms回弹曲线；`d/model-visual.ts`在原动作/材质之上应用变换，销毁时注销监听。Combat通过真实命中入口触发，固定8槽Graphics池承担身体/核心局部接触与碎屑，结束/重置/销毁清理。场景无需另接一套受击模型；物理、AI时序、攻击规则均由原系统持有。

`PlayerWeaponRig`以0.68倍率围绕原握点显示32px武器图，原动作时钟保持。W8的独立B随身入口已由DEC-142替换为净化点Tab报告与裂隙Tab拾获，当前接线见本文迭代19统一物件节；W8身体与核心受击反应继续有效。


## 迭代20 A 模块登记（DEC-143）

- `src/systems/enemy-control-state.ts`：敌人拥有的来源隔离控制值，AI写入与投影，Combat只读攻击资格；真实正伤害经窄接口通知解除可打破来源，不直接写FSM。
- `src/systems/tool-targeting.ts`：纯函数最近可见目标选择与单格实墙连续swept-AABB安全落点，供正式Rift与战斗试验场共用。
- `src/systems/environment-hazard-control.ts`：Host拥有的来源计时与恢复预兆状态，无伤害/库存权限。Host公开活动污染源压制及未释放危险推迟；两件正式异物已接消费。压制资格包括各自然相位，排除恢复等待/已压制/仍暂缓的源，查询与执行共用校验。
- `ToolSystem`拥有区域实例source、听觉遭遇与已回收节点记录；场景注入可见性、共享LOS、存活查询与安全位移。定向目标不再无条件遍历全图命中。
- `volume-presence` / `dust-flow`拆分phaseElapsedMs（危险预兆/释放）与elapsedMs（流动），保持模型与真实危区共用同一相位。

架构边界的窄补充：Combat可以在正伤害接受后通知AI解除damage-breakable控制，其余reportDamage/noise/despawn仍通过场景层。控制与背包持久化失败不应先改世界。

### 迭代20 B：首8异物样板

- `contaminant-qualities.csv` → `contaminant-quality-data.ts` → `contaminant-quality.ts`：四品质、次数、掉落与旧实例只读投影。InventoryStore仍是实例唯一所有者。
- ToolSystem通过场景注入视觉诱饵、声音投掷落点/声源、Host危险查询/压制/清理；RiftScene与CombatLabScene用同一条接线。`findSoundLureLanding`用连续射线阻止墙/VOID穿透。
- AISystem区分玩家、视觉诱饵和声音调查来源；ChaosSystem由场景提供归属查询，屏缘被发现提示过滤诱饵事件。Host声音接口不等价于声音诱饵，未混接。
- `contaminant-icons.ts`共享身份几何生成24px图标/32px世界硬像素，field-loot、库存、供奉与备行传实例quality；combat-lab增加四品质选择和所选物件图标/完整用途。
- A/B阶段首8替换定义；后续C/D已完成13族全量目录（见下节），不改变武器耐久/死亡全丢/开包不停。

### 迭代20 C/D/E：全量接线与经济迁移

- `contaminants.csv.active`生成ACTIVE_CONTAMINANT_TYPES / DATA，唯一生产13族清单；旧5族数据只供解析。检视/试验菜单和正式掉落均用生产清单。
- `contaminant-migrations.csv`、`contaminant-loot.csv`→`contaminant-economy-data.ts`。`contaminant-migration.ts`在InventoryStore载入、导入、加入和揭晓边界正规化实例，保留ID引用，不操作保存账本的退出政策。
- Rift生成节点携带风险tier，LootSearch用runSeed+节点ID稳定抽取族/品质；揭晓仍为InventoryStore事务，取丢/重试不重抽。
- ToolSystem接Host下一次释放延迟、实际伤害后的短时抗性、结线穿越停步、区域纯移动减速和可达位置快照；RiftScene与CombatLabScene提供相同生产适配，minimap只持有快照读数。旧归并重复被动累加可消费余次，实际提交仍按实例。
- GameState持有一次性repairBonusHp；SaveManager.allocateToModule将真实修复与扣薪柴/额度一同保存，失败全部回滚。ImpactSystem只在实际供奉冲击后挣得下一轮真实预告，保留旧已承诺记录。
- DefenseEngine输出13族防御反应，转移守恒/不击毁接收装置；逐槽整数挡下对齐模块最终伤害，转移单列，冲击后修复单列。
- 完整验证索引见`docs/qa/iteration-20-final.md`；独立审查`iteration-20-final-audit.md`。世界效果和用户体验的最终批准仍由用户作出。


### 迭代20：敌人承受技能反馈与描述性名称

`ToolSystem.getEnemyRestraintPose`只读聚合实际仍生效的压力/结线来源。RiftScene与CombatLabScene将投影传给同一个`attachAnimatedModel`；`RestraintReaction`只负责身体入效顿挫、持续沉降和退出回稳，与HP、物理、感知和攻击时钟无写耦合，真实HitReaction独立叠加。六类生产地面基底共用此入口，迷雾可见性仍由场景提供。

物件显示名由`data/contaminants.csv`生成，供奉态/工具态同名，内部ID、品质、实例余次与迁移不变。正文和界面使用完整描述性短语，旧验收证据保留拍摄时名称。

单薄墙安全落点指一格厚的墙面；正交横穿时可覆盖同墙面相邻砖块，避免在砖缝处无理由失败。第二层墙、斜角第二障碍、VOID及身体不净空仍由连续swept-AABB拒绝。试验场在左侧增加单格厚连续墙供真实按键验证。

## 裂隙图志：独立世界生成样板（2026-09-17）

`rift-worlds.html` → `src/dev/world-study.ts` → `generation/world-study/`。独立Canvas入口纳入Vite构建；空间配方与材料配方分别编译、独立采样，再静态烘焙。完整设计仍为 `docs/design-notes/rift-world-space.md` 中的提案，实际范围见 `docs/dev/rift-world-study.md`。当前共享组织见下方迭代26节；2026-09-20正式池接线见下方迭代28修复节。

### 空间数据与运行时质量

`data/rift-world-spaces.csv` → `tools/map-preview/codegen-world-spaces.mjs` → `src/generated/rift-world-space-data.ts` → `space-profile.ts`。`SpaceProfile` 声明侵蚀面积目标、短裂口比例、尺度、方向性和聚集；入口验证支持范围，不依赖世界材料/名称。

`layout.ts` 的 `generateWorldSample(profileOrId, topologyId, seed, spaceProfile?)` 保留旧调用，并接受直接传入的 `WorldProfile` 与可选空间配方对象。旧 `loops` / `channels` 映射到空间预设；显式空间参数控制同一套 `open-space.ts` 连续陆地侵蚀算法，不再分别生成旧平台环或平行长带。`WorldSample` 继续提供支撑/空洞掩码、formations、出生/出口与流向/沉积场。

`space-quality.ts` 检查全地面连通、宽地面比例、多方向开放度、内陆局部窗口、宽通行核心连通/双轴贯穿、内部夹道和身体净宽。`shape.ts`重建后由`support.ts`生成8px权威支撑；20×20完整AABB用于路径扫掠，渲染／碰撞／遮光同源。失败在同参数与种子下有界确定性重抽，达到 `MAX_SPACE_ATTEMPTS` 则明确拒绝；没有按世界 ID 或特定 seed 修补/回退。

### 材料组合与烘焙

`data/rift-world-profiles.csv` → `tools/map-preview/codegen-world-profiles.mjs` → `src/generated/rift-world-profile-data.ts`。`WorldProfile` 提供色板及 `SurfaceRecipe`；基础八项字段为 `substrate`、`coating`、`coverage`、`wear`、`deposits`、`scale`、`relief`、`contrast`。层岩/晶体/釉是可复用的绘制基元，均可参与底材与覆盖组合。世界 ID 只用于查表与展示，不进入材料绘制分支；当前五份世界数据不是组合数量上限；组织字段见迭代26节。

`material-field.ts` 读取布局历史；`surface-field.ts` 分别建立覆盖/磨损/沉积/露底/方向场，并缓存于样本弱引用。`ground-material.ts` 合成底材、覆盖、露底、薄层接触边和碎屑。`material-forms.ts` 从整个受支持陆地取样局部形体，既可在边缘也可在开阔内部；不新增隐形碰撞。`surface.ts` 最后将全部空洞回写不透明纯黑。

`material-response.ts` 缓存实际材料上的反射样本，`material-light.ts` 根据灯的位置、材料法向与反射锐度着色，随后过原视野遮罩。它不添加新光源；空洞既没有材质也不受光。

### 角色、移动、灯光与入口边界

`renderDensePlayerFrame` 同时服务正式atlas与此入口，原角色32帧不变。`movement.ts` 复用正式基础速度/启停常量，并与实际 `Player.stepVelocity` 对照；默认步行zoom同正式1.5，无Shift加速、未模拟负重/混乱。

`light-field.ts` 复用 `vision-textures.ts` 的光场数学/32级强度并按本图空洞截断视线。它尚未等价接入完整生产 `VisibilitySystem`：当前四向照明、侧向射程与暖色加法灯光差异保留，本轮不修改；未知地面无残影。

viewer 的世界与空间选项分别来自 `WORLD_PROFILES` / `SPACE_PROFILES`；`?space` 承载独立空间选择，兼容旧 `?topology`。新增已有能力内的记录无需修改控件分支或绘制分支。最终URL兼容、参数实效、未命名组合、运行质量与实图验证结果待本轮收尾补齐；有限种子检查不构成全部组合或生产接入已验的结论。


### 迭代26 · 世界组织与正式2D验证接线（DEC-170）

- `generation/world-study/region-field.ts`：共享片区构成（patches/bands/clusters）、静区、强调色面积，接surface-field并服务地表及形体，不按世界ID选择算法。
- `generation/world-study/support.ts`：8px最终支撑权威，`getWorldSupportGrid/worldSupportAt/canStandWorld`；20×20真实AABB，查看器／地表／正式TileGrid同源。
- `generation/world-study/material-response.ts`：带像素写入版本的稀疏反射所有权，后绘同色也退役被盖材料；新增形体在完成自身绘制后登记反射。
- `rift-world-play.html`及`dev/world-play*`、`generation/world-study/play-map.ts`：通过原RiftDevFixture进入原RiftScene，内存session，复用原角色／视野／AI／翻找／结算。适配结果和失败日志由DEV只读接口供检查；此入口仍是隔离体验，正式出击另由production-map投放完整内容。`systems/world-space-surface.ts`由DEV re-export与正式共用，烘焙地面并以520px局部透明纹理、15Hz更新同源反射，原可见性再裁切。

实施状态和最终文件登记在[迭代26](tasks/iteration-26.md)回填。颜色自由不改变游戏动作和缺失空间语义；固定正式逻辑分辨率960×640。

迭代26 DEV表现选项：`suppressVoidNoise`仅改变未知背景噪声／底色，未见地面与空洞同为黑色；`extractionGlowRadius=8`保住支持范围内提示，旧在途地图不变，2026-09-20新世界正式接线也采用这两项呈现设置。`RiftResultData.returnLabel`／fixture同名字段选择真实返回目的地，缺省仍是“返回净化点”，现有面板样式和按键不变。


### 迭代27 · 购买、知识与恢复边界（DEC-171）

- `managers/growth-purchases.ts`是成长/加厚的持久化应用服务：快照游戏、成长、稳定度，执行真实消费与升级，一次保存后发布成功事件；拒写完整回滚，活动出击/未结算纪录阻止购买。UI只消费结果，不自行扣资源或先发奖励。数据仍由CSV与既有系统常量定义。
- `Minimap`保留原66px显示窗与约1056世界像素范围（32px地图33格，8px地图132格）及真实可见细格累积，只为已见撤离口加圆外方向刻记；不生成通路/揭示未知。可选 `abyss` 保存旧目标位置及剩余/总时钟，恢复不重新查询目标。66px原生画布及简短已记状态挂原overlay根。
- Rift HUD沿`#dom-ui-root`固定960×640屏幕空间：左上状态／效果共用纵向流式容器（组距8px），右上薪柴／负重／同化共用纵向容器（行距4px），空项不占位；装备保留24px图标并缩至2px行距。
- `RiftHud`按用户要求移除操作帮助入口及正文；生命/污染保持即时主层；DEC-223纠正后，同化常驻右上次级短读数，Tab“随身”的身体小节提供详细效果，均不显示冲击增幅。`InventoryPresenter`从场景注入的新/旧协议判据生成身体投影，`RiftHud.refreshAssimilation()`与`InventoryPanel.refreshPhysiology()`在完整帧提交后刷新显示精度变化的字段；后者只在已打开时更新，不重建列表。初始读数由实际系统状态hydrate，恢复不重发拾取/阈值事件；随身阅读仍不停世界。
- `managers/rift-recovery.ts`拥有正式随机2D的生成身份、有限布局缓存与入场预校验。最终recipe仅校准，不强制覆盖原seed生成器的重试分支。Host核清单复用生产油膜纯烘焙/可走裁切/核位选择，保持生成遍历顺序；固定搜寻节点绑定种类、位置、基础产值与来源，包不能自行定义合法对象。
- `ContaminationHostSystem`导出活动/反相节律、受伤核、危险源与抑制时钟，先恢复Host权威时钟，再由Tool恢复来源和显示；不重演施放。AI恢复全体正式甲身体/活动及视觉诱饵，Combat绑定真实身体与Host核ID。临时效果可引用已死对象，但只能引用原始清单。Player/Search的maxHealth与kindlingAffinity同时受存档成长等级约束。
- `SaveManager`的基地入场闸门校验模块完整身份、HP/tier容量、CSV成长级别、潮汐阶段与时钟、稳定度及库存。显式`load('abandon-active')`只剥离世界包，仍完整校验基地/库存，随后Session才做一次正式弃局结算；不存在“损坏即重置全档”的分支。
- `PurificationScene`在Phaser关闭插件前逐资源清理并收集阶段错误，update在移交/清理中短路；失败回标题，已提交意图仍在。普通存储拒写保持原整帧候选重试；运行态校验失败则提供持久的返回标题入口，只丢弃未提交内存候选、保留原bytes。`TrailSystem.create/destroy`重置本趟时钟，恢复才载回同一趟的时间，不能在Scene复用时带入上一趟。


迭代27工具恢复：`systems/tool-runtime-extended.ts`是当前13族工具的JSON边界，作为既有`ToolRuntimeState.version=1`的可选扩展，旧五族包仍可读；独立时钟、控制来源和末次耗尽后的效果继续存在。`tool-body-echo.ts`在捕获时保存原姿态RGBA与锚点/比例，恢复重建同一残影，不从当前敌人/人物重新取图。延迟/压制的Host计时先由Host恢复，Tool重建表现与来源，不再施放或消费；正式2D入场接线与交叉校验由本节登记的`managers/rift-recovery.ts`和Scene负责。

## 迭代28 · 鉴定目录与能力版本（DEC-174）

- 正式内容：`data/contaminant-{abilities,items,offerings,appearances,source-affinities,loot-profiles}.csv`与quality.extra_uses、inventory-rules → `tools/csv-codegen/contaminant-catalog.mjs` → `generated/contaminant-catalog-data.ts`。扩池先CSV，generator验证引用、单轴档差、权重、壳独立性，不按能力件数写死runtime。旧contaminants.csv仅legacy。
- `contaminant-catalog.ts`负责版本定义解析与唯一公开投影；`contaminant-drop-plan.ts`负责纯函数固定抽样；`contaminant-source-regions.ts`负责可达地理片区，与单堆隐藏内容独立。
- InventoryStore仍唯一实例所有者，新增发现集合、供奉回执、出发被动绑定与节点计划。SaveManager保留world事务，场景只在提交成功后发布揭晓反馈。
- ToolSystem持有`CatalogAbilityRuntime`，按族及resolvedParams执行；活动效果不以仍持有源物为生存条件。AI/Host拥有真实控制间隔、行动声音和危险时钟；Combat无无敌短冲特例。RiftScene接真实几何、子步和公共反馈。
- RiftDeparture/Checkpoint与RunLedger锁目录/掉落/战斗版本；旧缺省是legacy。总恢复核对dropPlan地图身份、源参数、AI/Host与effect引用及一次动作回执，不只校验JSON形状。
- UI经`projectItemForPlayer`→`contaminant-presentation`→原背包/供奉/报告/落地呈现。发现页只读公开定义，不能改变新实例的未知状态。`contaminant-catalog-icons*`为新独立24/32/16原帧，old icons专供旧物。
- 迭代清单见`docs/tasks/iteration-28.md`；实现与内部证据不等于用户审美验收。


### 2026-09-20 · 首归报告与世界空间生产接线

- `data/rift-world-pool.csv` → `tools/map-preview/codegen-world-pool.mjs` → `generated/rift-world-pool-data.ts`：当前5世界/2空间等权候选，以及独立的已有内容方言引用；新增配方必须经此表显式启用。
- `generation/world-study/production-recipe.ts`：确定性选池及完整快照校验。`RiftCheckpoint.identity.generation` 可选，version1记录requestedSeed/profile/space/contentFragmentTypeId；旧identity不变。
- `generation/world-study/production-map.ts`：复用 `deployRiftContents` 的完整投放；8px物理与32px保守Host图并存。开放地形保留可达/不同绕行路线门，不沿用旧洞穴长短/贴墙偏好；20px身体、静态敌人、巡逻折点、占漆烘焙核及原配额共同准入。失败最多8候选，不降配、不退回旧池。
- `managers/rift-recovery.ts`：新出击选择并冻结配方，签名包括渲染配方和Host图；续局按快照重建，旧档仍用旧生成器。Host清单按32px裁切；AI、探索、翻找使用8px图。掉落方案继续使用run中已存结果。
- `systems/world-space-surface.ts`：DEV与正式唯一地表实现；Scene独立管理两张纹理及反射时钟，不冒充DEV运行态，不添加新的游戏状态所有者。反射、基础地表裁切及碰撞同源，VOID和未知背景均黑。
- `RiftScene`：新世界实际Host以32px范围运行、识别与裁切；人物/AI/灯光用8px物理支撑。原翻堆物件外形沿用体验场既有户外残骸材质，搜寻来源保留真实world-study ID。新世界撤离标识显示glow8px，交互距离不变。
- 首归：真实返程即使ImpactSystem因cycle<=1豁免，持久化成功后仍打开既有 `ImpactResultPanel`；只显示真实0损伤与未积累，不播放冲击反馈。详见冲击系统正文和专项QA。


### 2026-10-02 氛围旁白接入

`data/atmosphere-lines.csv` 经 `tools/atmosphere-copy/generate.mjs`（合入 codegen）生成具名池。`src/narrative/atmosphere.ts` / `narration-memory.ts` 提供实际呈现时才消费的无放回轮换，装饰性 localStorage 与业务存档/玩法 RNG 分离；坏存储降级内存。

2026-10-10 用户授权正式接入。`preparation-narration-pools.csv` 的12池登记为production，正文仍由同一CSV生成独立类型表；原32池保持。`PreparationNarrationAdapter`在Boot安装，订阅InventoryStore提交前后快照及保存成功后的成长事件，只从已提交变化采集成熟、有效武器增强、实际归来收获和真实携带损失；载入/重置清近期事件，不从旧等级推断刚升级。`PurificationScene`每次到场创建`PreparationNarrationJourney`，关闭面板保留每档预算和全程一次额外机会，场景销毁释放。`InventoryPresenter`将只读port/暂停状态/真实人物投影传给prepare模式；UI停稳250ms后显示6秒，暂停冻结、隐藏撤销待选、关开不刷句。独立轮换历史继续使用`NarrationMemory`，业务存档及玩法RNG不新增字段或消费。

`HavenNarration` 由 PurificationScene 持有，负责到场、交互物驻足和坐下；Rift 的 `EncounterNarration` 共用单行承接遭遇、环境和阈值，由成功帧 delta 驱动。暂停事件临时隐藏并冻结，恢复继续，退出销毁。`rift-result-panel` / `impact-result-panel` 依据实际结算数据选一条辅助句，保留原事实和操作。世界匹配只读冻结 profile.id，未知/DEV 走 generic；完整恢复预算未知时不补环境句，不添加恢复字段。

规则唯一正文：[氛围旁白](specs/system-atmosphere-narration.md)；污染形态/身份仍归句法 spec。无配音、新机制、新UI容器或美术素材重制。


### 余烬脊空间审阅入口（2026-10-10，DEV）

`rift-spatial-prototype.html` / `src/dev/rift-spatial-prototype.ts` 仅在开发模式运行，专用 CSV 经 `tools/spatial-prototype/codegen.mjs` 编译后由 `rift-spatial-prototype-world.ts` 构造一个新空间样本。复用 MasterWorld、原生实体碰撞与 MasterSurfaceRenderer，完整地面烘焙不叠玩家视野迷雾；审阅路线/地点和碰撞是可关闭的第二张 canvas，不改变地形。无正式出征接线、保存读写、敌人/经济放大或玩家 HUD 改动。已烘焙帧静止展示，不启动游戏帧循环；重建与离页释放独立 GPU 上下文。范围见 `docs/tasks/cinder-spatial-prototype.md`。`spatial-extraction-selection.ts`在实际20px身体八向可达图上筛选全图撤离候选，按距离层/空间区/位置种子抽选；`rift-spatial-prototype-world.ts`用选定坐标重新部署MasterWorld，确保布局、污染排除和诊断使用同一撤离点。没有近侧配对或最远点回退；参数来自专用CSV，不改变正式冻结生成器。

### 2026-10-11 · 正式空间作者分区与开放地面整改（DEC-198/199）

`rift-spatial-sector-{cuts,layouts,anchors}.csv` 与 `rift-spatial-sectors.csv` 是 `authored-sectors` 的作者源；外岸/内部缺地经 `build-r100-authored-shores.py` 的严格并集写入 erosion CSV，再由 spatial/package codegen 编译。新r7配方冻结实际空间、部署策略和原生定义；旧在途配方继续消费冻结内容，不跟随当前CSV重建形状。原生实体阻身体，真实缺地阻视线，二者不混用。

DEC-199当前只改余烬脊的作者数据；其余107世界保持基线。`check-production.mjs` 对作者分区仅记录地表fill，不再套非作者repeat的0.50–0.76筛查窗；完整身体连通、内容配额、巡逻、绕行和随机探索撤离门保持。`check-representative-scope.mjs` 支持明确的基线与世界白名单，并比较未改世界的完整作者分区。

原DEV prototype使用独立CSV，不是这些正式改动的预览。当前材质/游戏取证走隔离内存 `r100-gym.html` 的正式worker与RiftScene；去雾图是实际已准入接收面副本，普通视野验证仍走真实玩家输入。证据与用户验收状态见[本次整改QA](qa/rift-spatial-open-damage-2026-10-11.md)，技术通过不提升地图质量状态。


### 正向地床轮廓（2026-10-11，DEC-201）

`rift-spatial-land-plates.csv` 的正向板片经 `build-r100-authored-shores.py` 严格联合为 `rift-spatial-land-outlines.csv`，spatial codegen编入对应作者分区的可选 `terrainOutline`。它通过 `r100-spatial-types.ts` / `r100-spatial-world.ts` / `r100-package.ts` 冻结到空间策略，展开后的运行时MasterDefinition携带该环；recipe.nativeDefinition保留原尺寸母版并拒绝outline字段，避免双源覆盖。`native-volume-erosion.ts` 共同校验简单外环和内部孔的包含关系。无字段路径保持旧冻结身份及结果，首批只有余烬脊 opt in；不是其他107世界已重做。

`r100-master-world.ts` 在新路径直接从外环生成8px matter，再减内部VOID，粗32px材料采样从matter派生；身体、视线、小地图和撤离都消费同一结果。断沿上下文使用外环与孔边，`systems/r100-world/surface-fields.ts` 同样接纳外部缺地，不新增另一个渲染蒙版。原材质、实例role及ground-edge唯一所有者规则不变；无新生产模块、UI或玩法收益。

当前轮廓宏形与生产实图、冻结兼容、技术边界见 `docs/tasks/rift-spatial-rollout.md` 与 `docs/qa/rift-spatial-positive-ground-design.md`。算法能表示非矩形不等于每个作者输入已通过形状质量；独立宏形评审和用户终审分别记录。


<a id="rectangle-fragment-production"></a>

### 矩形碎片共享作者能力与修订8生产桥（DEC-205 / DEC-206）

`generation/world-study/fragment-shape/index.ts` 暴露 `generateRectilinearFragment` 与 `fragmentContoursToWorld`；`types.ts`定义版本/单位/预算，`rectilinear-fragment.ts`完成矩形集合运算与种子断缘，`validation.ts`拒绝不合法输入及拓扑。模块为纯函数，不读取CSV、DOM、存档或当前游戏世界。v1固定作者单位×2到世界像素；消费者通过唯一转换函数跨坐标边界。

独立预览 `docs/art/previews/world-fragment-open-field/edge-treatment.mjs` 适配旧展示数据并调用同源实现，浏览器经esbuild打包；Node检查使用 `--import tsx`。`tools/fragment-shape/accepted-v1.json`锁定ada26f43获认可母版，`check.mjs`只读比较，不自刷基准。冻结策略不代表自动完成宏观关卡编排。

生产作者源为 `data/rift-spatial-fragment-{layouts,rectangles,worlds}.csv` → `tools/world-study/codegen-r100-fragments.mjs` → `generated/r100-fragment-data.ts`，分别声明布局/单位、land与void矩形次序、世界绑定与seed策略。原六图为已认可构型回归基线，后续世界逐项注册独立layout；认可研究的1152×896作者画布和2倍换算保持，sector CSV继续拥有实体布置与出生候选。108世界现已逐项注册；旧保存保持原策略，当前全库验证范围见专项QA。注册数不代替完整地图、材质或探索体验验收。`codegen-r100-spatial.mjs` 读取fragment绑定表并计入sourceHash，只对显式注册条目跳过已被最终fragment替代的旧erosion数量前置，其余世界原检查保持。

`r100-fragment-shape.ts` 负责生产冻结桥：`createR100SpatialPolicy(worldId, requestedSeed)` 把完整layout、算法版本、layoutId、来源hash、seed策略/salt及edgeSeed冻结为 `fragmentShape`，新策略版本为2，并保存同源编译出的 `terrainOutline` / `erosion`。edgeSeed固定为 `(requestedSeed + seedSalt) >>> 0`，三档共享同一请求seed的外岸与孔；部署的至多8个候选只变化其内容/实例seed，不重新选边缘。恢复校验精确新增字段与版本、重新编译保存的作者输入，并逐点核对保存轮廓，随后核验包依赖回执；不与当前CSV逐值比较，不从当前表补字段。未知算法/缺字段/seed漂移/轮廓漂移明确拒绝。

展开后的 `MasterDefinition.fragmentShapeVersion` 显式选择新轮廓预算；原尺寸 `recipe.nativeDefinition` 拒绝夹带该标志或世界外环。`native-volume-erosion.ts` 对该分支允许每环2048点、孔组总8192点、至多128孔；共享编译器另约束含外环的总输出点数8192，旧默认校验及归档r7的32点合同保持。认可80点外环原样进入8px matter，外岸减内孔共同驱动VOID、完整身体、LOS与撤离；32px材料存在性由matter派生，最终逐像素地表/岸壁仍受同一matter裁切。序列化保留definition与最终几何，Worker接收侧只重建查询方法；不新增渲染专用遮罩或实体吞光规则。

`legacy-r100-v7` 从固定 `b2d73790` 以三阶段保留历史闭包：`freeze-native-r100-revision7.mjs` 生成完整oracle，`derive-native-r100-revision7.mjs` 仅剥除已由公开入口分派的修订1–6，`project-native-r100-revision7.mjs` 再按经证明的ID成员用途精简恢复目录并移除新配方工厂。原始、派生和recovery执行器及manifest均保留，零可变外部import。公开 `r100-package.ts` / `r100-production-map.ts` / `surface-bake.ts` 的修订7校验、生成和材质分别进入归档 `executor-recovery.js`；修订8沿新桥，首次发包与恢复共用该分派，不重编旧局。

本节记录实际接入与兼容边界；完整准入、旧局等价、运行预算及玩家终审分别记录在[推广任务](tasks/rift-spatial-rollout.md)与[独立代码复核](qa/rift-fragment-rollout-code-review.md)。生成/表面Worker的60秒截止、2304×1792画布、4,194,304像素预算及原搜撤配额不变；机制接入不提升I14/P49或其余102世界的质量状态。


**跨材料验证工具（DEC-206续行）**：`tools/fragment-shape/check-r8.mjs` 按world/seed/grade参数检查完整地图与材质同源；`check-r8-snapshots.mjs` 按当前绑定集合验证保存不受作者表变化影响。`check-r8-previous.mjs` 从固定Git入口、同提交tsconfig及Phaser stub捕获旧配方/完整结果/四层RGBA，当前代码只重放旧配方并精确比较；大二进制结果可由固定源再生，公开hash/recipe保留。`check-spatial-registration.mjs` 在临时CSV沙盒测试非法绑定、重复/孤立矩形及未注册世界的旧约束，不修改生产表。新增作者不变更r8执行器语义；实际验证与失败范围见[跨材料QA](qa/rift-fragment-expansion-2026-10-12.md)。

<a id="spatial-augmentation-production"></a>

### 共享空间补全与修订11（DEC-207，F011/F012/F019/F044）

`data/rift-spatial-augmentation-policy.csv` 与 `data/rift-spatial-augmentation-profiles.csv` 经 `tools/spatial-augmentation/codegen.mjs` 生成 `generated/r100-spatial-augmentation.ts`。策略冻结算法 `spatial-completion-v1`、完整参数与材料族从属形体目录；没有 worldId 分支。正式 authored fragment 要求所有补全模板为 construction 4，codegen逐行与冻结policy校验共同拒绝v3；单体mesh合法不等于与作者侵蚀地形兼容。12模板的尺寸两端另经真实mesh构造和地形ownership能力闸，构造不兼容不得记成空间无解。`production-recipe.ts` 的 r11 `augmentationPolicy` 整体参与依赖身份。recipe 保留增补前的作者实例和 fragment 输入；恢复用冻结算法与参数重新执行，不读今日 CSV。候选随机支流由 requestedSeed、worldId、冻结策略 algorithm/version/sourceHash 与当前几何 attempt seed 固定派生；真实 mesh 构造/评价保持同一几何 seed。一个 attempt 的两个 finalist 不重抽增补，进入原有下一个几何 attempt 则重新测量，不承诺不同 attempt 的形体相同。增加独立实例 ID，不复用 sourceIndex、不复制缩小某张地图的独特主景。

`native-terrain.ts` 从既有 `createMasterWorld` 提取网格、几何、完整身体支持和连通阶段，不创建材质栅格或 Host。`spatial-augmentation-measure.ts` 分别测实际 solid 三角足迹净距与权威 8px VOID 边，忽略 groundEdge；固定基底样本上评估物理负担和共享 VOID-only LOS 的独立光学负担。移除原站位、端点或断开支持不能删除原成本。新增 solid 面积护栏使用真实三角与 8px cells 相交后的 union 保守上界，不使用 bbox 作为占地。宽核锚点按原宽核分量分组，候选必须保留净空且同组仍连接；不存在的基底核心比率为 null，不写通过比例1。普通 solid 仍不阻挡玩家/敌人视线。

`spatial-augmentation-candidates.ts` 在三个热点槽内对 solid、VOID、组合各枚举两个变体；双轴未达时优先轴至多占两个槽，另一轴保留至少一个，整轮上限18。相同光学负担按真实净空稳定排序。实体提案偏移按原生 mesh 投影与原宽核半径推导；孔用矩形投影范围推导。完整真实几何仍须通过后续门，提案计算不代替可行性证明。新增关系群接受归一尺寸/朝向去重、近共线等距三组检查；材料参数来自 Art CSV，不通过世界特例补救。

`spatial-augmentation-selection.ts` 最多四轮，按轴目标优先级和各轴自身改善选择，另一轴不得退化，不使用可以互相抵扣的权重总分。原地面损失、身体站位损失、可达比例、宽核与最大开放核保留、原主体支撑、几何净距、对象容量都是硬门。原 solid 和非地皮 relief 的真实 XY 足迹保留支撑；承担全图地皮的 groundEdge owner 允许按原地面损失/宽核/连通门开孔。光学改善需有本次新增实际 VOID 遮断共享 LOS，以及沿20×20身体可走短路换位80–720px后在224px参照视距内再见的见证；其初始观察点必须处于当前候选热点影响半径内，不能借完整轮廓重编后远处的新断缘证明局部候选。该见证及有限采样不等于整图潜行体验通过。

VOID 候选追加原冻结 layout 的 `voidRects`，仍调用未修改的 `rectilinear-fragment-v1` 完整编译。返回的实际 `fragmentShape`、`terrainOutline`、`erosion` 同时驱动支持、碰撞、LOS、材质裁切和岸壁。完整重编可能改变旧断缘细节，因此 r11 不承诺旧环逐点不变；相对基底宏形与损失门限制变化。`diagnostics.spatialAugmentationFragmentShape` 留存实际最终 snapshot；recipe 不把它回写成基底再重复增补。

`r100-spatial-world.ts:createR100SpatialWorldCandidates` 位于作者/材料实例展开之后、撤离选择及完整内容部署之前，保留最多两个小几何方案，逐次 yield 才创建全图栅格。优选准备失败记录 `spatialAugmentationPreparationRejected` 后继续前一合法方案；每个方案仍受原撤离与完整部署门。`r100-production-map.ts` 每个 seed attempt 最多消费两个 finalist，首个成功即关闭 generator；沿用最多8个外层 attempts，即完整内容部署最坏16次。60秒 Worker 总截止不延长，不减配额，不根据运行时计时选择不同地图。

小型确定性 trace 位于 `native.diagnostics.spatialAugmentation`：分别保存基底/剩余两轴缺口、有限候选拒绝原因、实际选择、视线换位见证及 fallback。`disabled`、`no-feasible-improvement`、`budget-exhausted` 不代表完成；`policy-targets-met` 只表示冻结策略有限目标达到，基底双轴为零另标 `no-deficit`。部署层另记录 `spatialAugmentationDeployment` 的选择和拒绝。trace 与所选几何身份参与 checkpointChecksum，不保存全部候选地图或非确定性耗时。

r10 的完整执行/恢复/材质/翻找闭包从固定 `99998703` 冻结：`legacy-r100-v10` 的88个依赖先产生 r10-only oracle（约2.925MB），再作仅ID成员用途投影得到 recovery（约871KB），零可变外部 import、无旧版嵌套。`r100-package`、`r100-production-map`、native hydrate、search placement、surface/search bake、公开 validate 对 r10 均路由该归档。r11 新世界沿共享管线；r10 及更早的冻结 recipe 不读取新策略。兼容性以旧12个身份完整 map 与代表两态四层 RGBA 实际回放为证，见本轮 QA；注册108个入口只说明共同算法可达，实际启用、批次范围与品质状态由专项证据记录，不能据此称全库体验通过。

### 原生联合布局 r12 与 r11 归档（2026-10-14，实施中）

DEC-211入口隔离：普通配方工厂与正常玩家出发的全部108世界统一r11，显式`createR100NativeSpatialDevelopmentRecipe`及gym的`nativeSpatial=1`才创建r12。旧保存配方仍按原修订恢复，validator及冻结输入身份保持；这是入口选择，不是失败后降级。324份普通配方身份、15份显式DEV身份和旧r12配方校验已有限定证据，未代表重新生成324图。

DEC-212三图入口：`native-construction.html`／`src/dev/native-construction.ts`读取双脊渡口既有参考CSV、`rift-native-construction-gel-rafts.csv`、`rift-native-construction-ash-strata.csv`及各自岸线CSV，固定中档seed20261012。一次构型／初始几何测量后，另编译一次带岸壁视觉terrain及raster，核对地面mask一致，使用正式painted material、烘焙和`MasterSurfaceRenderer`去雾全图。`surface-world.ts`定义仅供渲染所需的`MasterWorld`字段子集；ground／fields／bake／renderer入参收窄，不伪造完整部署世界，既有调用行为不变。每图只缓存两张2D画布和诊断，临时WebGL渲染器立即销毁；切模式／回访不重新构造。该页不运行旧r12布局搜索、不生成内容或出口、不读写存档，未完整准入状态保持可见。固定截图与操作验证见[三图QA](qa/native-three-samples-2026-10-15.md)。

`native-spatial-construction-reference.ts`是隔离的DEV纯构造适配器，读取`data/rift-native-construction-reference.csv`的完整L/H/S/母体及出生探针；`native-spatial-construction-shore.ts`消费独立岸线CSV，只在原始土地并集外岸构造不等长内缺/外伸，保护H、搭接和完整物件支撑；短尾并段，最终外轮廓按共线合并测CSV最长直边上限。结果与原L/H一起交给同一fragment-v1，复用真实模型、几何与遮视门；不存在正常玩家调用方或原布局搜索。`tools/native-spatial/check-construction-reference.mjs`记录参考/岸线/组合来源身份与实际门，只有几何及遮视通过才调用共享完整候选链。计数分别列出初始fragment/geometry与后续Master尝试/full，不能称所有物理数据仅编译一次。普通r12 recipe不能单独重放参考图，必须保留独立完整CSV及岸线来源；当前参考仍未完整准入，阶段耗时和失败见[本批QA](qa/native-construction-2026-10-14.md)。

DEC-213把宏观构型与岸线细节分开验证：三份参考CSV先声明长片／错位块群／偏置宽臂，物件与内孔随骨架平移重排；无需改变fragment-v1或普通生产入口。`native-spatial-construction-macro.ts`以最终单外环作纯计量，面积积分PCA、包围盒／凸包填充率及凹入袋不受内孔或共线加点干扰；DEV页面一次计算后随样本缓存显示。诊断flags从`data/rift-native-construction-macro-policy.csv`读取，独立于原身体／遮视／内容准入，不作为总通过位。前后图册保留旧图并重新采集真实材质与剪影，旧证据不回写。

DEC-215将固定样本注册移至`rift-native-construction-samples.csv`，同一DEV查看器支持原三图与新增四种材质。四世界在原生空间意图/完整主体/从属形体CSV登记后单向生成，不改其正式配色和源主体。四图使用相同扩展与断缘实现；新增样本组显式申请最高8M原生栅格预算，原三图5M与普通生产默认4M保持。采集工具`QA_DIVERSE=1`生成四图材质总览、逐图剪影及来源/质量回执。

DEC-214增加次级宽地块构造层：`native-spatial-construction-extension.ts`消费共享`rift-native-construction-extension.csv`，从原地块外露岸构造短肩和偏置宽臂，L/H/S作为有限提案一起进入最终fragment编译前的布局，不修改成图raster。原主体物件不移动或缩放；新增模块独立记录数量／净面积预算与拒绝原因。DEV诊断用显式派生输入衡量扩展后的目标面积和计数，原G1–G3及真实支撑／孔身份仍重测。参考身份包括扩展策略和实现版本；画布增长及整体平移只服务新增土地容纳，前后截图按同一世界像素比例比较。正常r11及旧保存恢复不调用该层。

扩展模式为未变的原岸保留原随机身份；新增／改变的岸段按几何身份取随机流，避免插入岸段重新洗掉远端旧轮廓。原生材质栅格默认4,194,304像素预算保持；构造DEV入口显式请求5,242,880像素以容纳增大的1:1画框，通用配置硬上限8,388,608。异常仍显式失败，不缩分辨率或切回旧图。

DEC-208/209批准将新布局生产改为联合求土地、内部VOID和实体。`generation/world-study/native-spatial-types.ts`定义冻结policy、世界目标、孔形、作者assembly和候选trace；`native-spatial-geometry.ts`编译真实地形、20px身体及固定8邻居扫掠图，不消费r11增补成本；它还从实际VOID建立运行期`actualVoid`分区（外海/B mask与一一匹配的内部H cells），身份有歧义时不给缓存并记录原因；`native-spatial-structures.ts`定义最终有效空间组而非CSV行/mesh实例计数；`native-spatial-measure.ts`以最终孔分量、作者组与实际足迹测资格、G1最坏空白和G3宽地核。`native-spatial-land.ts`按冻结主体/肩片范围从真实外露岸生成偏置搭接提案，肩片沿core岸法向外伸且不能接在其他肩片上，原始联合的面积、岸段和独有面积只作诊断，不代替美术审查；`native-spatial-bay-layout.ts`在完整布局阶段选取来源明确的外岸负空间B，规划地床采用L−B，B不抵扣内部H/S覆盖；`native-spatial-bay-measure.ts`按最终8px VOID验证局部通海厚度、来源及宽搭接保护。`native-spatial-final-support.ts`检验solid/relief的完整三角投影支撑，避免仅顶点落地的漏检。`native-spatial-layout.ts`共同安排孔组与作者实体，输出完整几何及对象来源；`native-spatial-g1-field.ts`独立枚举8px最大空白精评场并保留真实岸边见证，缓存单物件扫描的其余结构距离，批次检查请求截止；不参与16px可放域/deep/wide/均值。该模块还将上一份真实VOID的H格边界转为局部G1预测足迹；与measure共用`nativeVoidCellBoundary`，原位同源、平移后仍为预测。H/作者身份双射及格来源不合法即拒绝，fresh明确保留raw来源。production fresh使用原rough域至多12合法精评、仅零合法时原field后备和最后H同预算资格的有界落位。`native-spatial-initial-placement.ts`的全对象职责匹配因固定c3综合退化已撤出默认，仅供`reinitializeNativeSpatialLayout`诊断；12全状态及纯计算截止仍保留，不作为运行时失败fallback。`native-spatial-joint-refinement.ts`在单物件约束停滞后，以有因双物件原子移位替换一次既有扫描，最多3个主对象槽、48个共同站位，完整母体和附属relief保持；实际几何身份各获一次机会，控制器跨工作front清空保留已消耗记录。候选选择与原子事务已取得限定验证，尚无局部改善或完整地图通过。`native-spatial-wide-domain.ts`使用实际8px外海/B及内部孔mask预测移位后的宽域连通，只平移当前对象并支持撤销，约束最大违规、违规总和优先于平均空白成本。完整规划精评同时使用一次缓存测量的wideCount与最大连通比例，以前份真实身体数作面积预测分母；原位可精确复核，移位后不假定身体数不变。该预测不代替每份提案重新编译后的实际门。`native-spatial-generation.ts`管理有限几何求解与全图候选，在同一预算内保存至多4份未耗尽的真实非支配工作候选，并单独保留全局最佳证据与精确几何身份历史，耗尽候选不再阻止新提案细化；G1/G3宽地失败时不执行昂贵G2，失败反馈只能产生下一份完整提案。每份工作候选可携带其实际VOID缓存，用于下一份未完成布局的移位预测；最多4份工作front及1份全局best持有缓存，缓存不进入冻结recipe，也不替代重新编译和全部真实准入。`native-spatial-visibility.ts`用真实身体路径、VOID单孔消融建立q/v/t见证及覆盖；`native-spatial-routes.ts`在完整内容后核对平滑路径的横向开口、首次遭遇及区域去重。`native-spatial-extraction.ts`在最终主体上选未知出撤；`native-spatial-recipe.ts`构造仅消费冻结输入的运行合同；`native-spatial-validation.ts`校验输入边界。`r100-production-map.ts:completeNativeSpatialCandidate`是正常求解与固定布局诊断共用的完整执行入口，要求G1/G3及G2已通过，依次选择未知出口、构造master、完整expedition、测G4、序列化；进入出口阶段先消耗full名额，错误保留阶段与原诊断，截止外传。成功保存前使用typed `nativeSpatialReplayAttempts`投影删除明确的CPU耗时/初始化性能计数，真实候选、工作额度、失败、门和机制时长保留；原运行期账本不变，失败报告仍含耗时。此修复已过有限纯数据检查，凝胶群岛20261012中档真实完整map及精确重放通过。实现接线与实际准入分开记录；历史r12五代表首批仅凝胶群岛一图通过完整生成/重放，其余四图仍失败；该证据不覆盖新的DEV直接构造。

`generation/legacy-r100-v11`从固定`ef50f137413284d2e1d796adb8d3a358f1e7df59`按精确AST规则派生再投影，保留独立源manifest、完整r11执行器及恢复闭包，无旧版本递归嵌套和可变import。`tools/recovery/derive-native-r100-revision11.mjs`与`project-native-r100-revision11.mjs`可重复生成；`check-native-r100-revision11-freezing.mjs`用未改Git源作为独立oracle。`r100-package.ts`校验、`r100-production-map.ts`生成、`r100-native-data.ts`hydrate、`search-site-placement.ts`校验、surface和search-site bake共六个边界按r11显式分派。三张旧中档地图的完整map、hydrate以及翻前/翻后四通道已通过公开入口对照，限定范围见专项QA。

`native-spatial-void-identity.ts`为初始资格及最终结构测量共享8px VOID四连通、20px地条合并和作者H关联；`native-spatial-hole-qualification.ts`在fresh选定唯一完整L/B/H后检查一次真实孔身份，拒绝则整计划结束，不补挑其他站点。`native-spatial-generation.ts`的运行期geometry-work账本同时计入外层完整提案和嵌套真实资格编译，同一attempt最多72份；最终测量实际开始数另列，失败不退费。预算与身份模块的针对性验证不代表整图通过。 运行期`checkpoint()`供纯计算检查原截止；初始化失败的域/冲突/状态记录及真实layoutSeed保留在有界trace。`evaluateNativeSpatialGeometry`可选`NativeSpatialGeometryDiagnosticObserver`只在诊断调用时复制真实deep/deepBody/wide、距离场与组件；回调不参与准入，默认路径不复制，不进入配方。

`data/rift-native-spatial-{policy,worlds,hole-profiles,assemblies,subordinate-profiles,bay-profiles}.csv`经`tools/native-spatial/codegen.mjs`单向生成`src/generated/r100-native-spatial.ts`。r12配方冻结这些输入，拒绝夹带r11的spatialPolicy/augmentationPolicy。当前仅五个已标注世界有r12意图，全部普通入口仍为r11；显式DEV的r12请求若求解失败不得回退旧图。`tools/native-spatial/`保存反例检查、整图准入、真实几何诊断和材质图册，诊断候选不能冒充通过地图。完整覆盖与实际耗时以专项QA为准。

本轮G1将两种距离分开：正式最大空白采用实际supported中心到所有真实VOID／solid的最小距离加原单元误差，旧合格内部H/S最大距离保留诊断，deep与内部均方成本仍沿内部结构距离。规划端只对max增加固定外海/B/frame限制，实际H的填充占用随对象移动，旧孔位置随之填回；single、complete和joint一致，实际几何重新编译仍为准入依据。

2026-10-14成本纠正：正常完整生成取消逐路线均匀度的probe闭环；`native-spatial-route-feedback.ts`与`native-spatial-route-layout.ts`保留供旧诊断工具调用。`native-spatial-routes.ts`区分硬`reasons`与`qualityDiagnostics`，实际整体首遇比例/可达性/连续窄段约束参与准入，局部类型比例、六窗与窄段占比不再驱动搜索。完整几何、遮视、内容门与原预算保持。

H单物件细化原位占既有12评分槽，只对严格更好的H站位按分数进行whole-H实际身份资格检查；首个合格站位才提交，全拒则保留原位。资格工作与最终测量共用72额度，专用预算异常和截止向外传播。`nativeSpatialRefinementAdmission`将失效H、缺失实际VOID、结构/来源支撑及固定B失败排除出可细化front，但保留其完整诊断、全局最佳与hash历史；错误后继只计原有效base的停滞，不能驱逐或伪装进展。最新正常请求48份实际测量均有有效VOID，原种子c17通过几何与遮视门，完整内容仍在safe物品投放阶段失败；并不等于地图准入。

作者数据生成运行`npm run generate:native-spatial`，只读一致性校验运行`npm run check:native-spatial-data`；两者均通过`TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx`加载校验器的TypeScript及项目别名。几何、完整生产与CPU诊断工具须显式提供新的报告路径，拒绝覆盖已有失败证据，不放入会覆写固定报告或反复运行重型生成的默认数据校验。


2026-10-14：`r100-expedition.ts:r100ExtraTravelPx`统一有限三段最短路的非负额外路程，避免理论0因浮点残差落入safe下界之外；非有限段保留Infinity。资源选点失败附原候选过滤漏斗及已选点，不修改原格点、排序、配额或间距。保存c17同图从3个错误候选恢复为99个实际safe候选并完成完整部署；随后G4仍拒绝，完整正常请求结果另见QA。r1–r11继续提前分派到各自冻结执行器。


G4类型交换的候选枚举已用c17真实失败校正：全部surplus实际事件与全部missing对象产生完整交换，反向失败证据/完整support尺寸/距离只用于排序；按对象端点轮次均衡，entries跨route去重，与窄段候选交替进入原48共享域。唯一完整合法性入口仍先计费再检查，未扩大几何或full预算。保存c17替代域48次找到3个合法tuple，原域22次均非法；合法性与实际门改善分别记录。

### 怪物世界材料自动适配（2026-10-23，DEC-225）

人形识别回修的显式候选入口为 `HumanModelRequest.anatomyVersion=2` → `human-retained-model.ts`。共用 `createModelRaster`／逐像素法线与 `lightModelPixels`，不设另一套预览画法；正式调用方不传此字段，默认及冻结局仍沿原结构。`tools/enemy-world-pilot/render-human-stages.ts` 离线烘焙六家族×三覆盖×四向×44帧，使用上一图册已保存的正式地面材质作背景，带旧版同灯对照；不初始化 Phaser、AI 或存档。不改 in-game UI，图册属于独立美术审阅页。

`data/enemy-world-materials.csv` 六家族→codegen全目录路由→`world-adaptation.ts` 小型参数缓存。新正式配方附 `enemyAppearance@3`，其签名绑定原包/seed/污染档/完整材料；独立于地形版本。validator校验后剥离该字段交旧几何executor，完整Rift身份仍含原recipe，因此旧地图结果不改而新外观可冷恢复。

`RiftScene.attachSchemeD` 优先读新冻结材料，旧局读原enemyMaterial；`world-runtime.ts` 按外观版本分派：v2保留人形及organic借人形／三占漆；v3对五类非人形地面选择各自native baker，对三种物理占空读取原Host density并绘制本土组织，对余响保留原宿主盒与活动/危险合同，由`native-echo.ts`绘制无底框的错位压力褶线（6秒视觉循环）。`native-tissue.ts` 共用六家族附着结构，`native-vapour.ts`负责雾团卷层与尘絮独立絮束，`native-volume-paint.ts`保留气团画法，`volume-light.ts`每4px光学格至多一次每盏灯光查询；密度、VOID、接触和伤害不变。动态光保留场景引用，静止时亦刷新受光，隐藏跳过像素工作。占漆三基体继续共用原权威密度/接触格。人形候选未切正式。AI与世界开放池不由美术规则控制。新家族不扩玩家同化既有两形体；未知形体来源仍使用中性色桥。

美术合同在 `docs/art/contamination-forms.md`；测试 `npm run check:enemy-world`／`npm run check:enemy-native`／`npm run check:enemy-air`，图册 `npm run atlas:enemy-world`／`npm run atlas:enemy-native`，构建前检查CSV生成一致性。既有每体64帧LRU／单GPU纹理／隐藏跳过／销毁清理保持。性能及验收边界见 `docs/qa/enemy-world-automation-2026-10-23.md`。
