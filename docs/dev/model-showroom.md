# 模型陈列室

双击项目根目录的 `启动最后的守灯人.command`（macOS），或在项目根目录运行 `npm start`，即可打开[统一启动页](http://127.0.0.1:3177/launcher.html)。正式游戏、模型陈列室、建模工坊和[行装图录](../art/outfit/index.html)各自在新标签页打开。已有开发服务时，在它的地址后加 `/launcher.html` 即可。`npm run dev` 默认也会打开启动页。

原有的 `启动模型陈列室.command` 和 `启动正式游戏.command` 仍可直达陈列室和游戏主菜单。三个启动器共用本机服务，优先检查 127.0.0.1 的 3177、3000 和 3188 端口。首次启动服务的终端窗口需要保持打开。浏览器按地址与端口区分存档，换端口后可能看不到原有进度。

## 查看角色动作

打开建模工坊，在「动作制作」选择「当前模型」，从下方片段列表挑选动作。点暂停后可以逐帧前进、后退或拖动时间条。复制链接会保留片段，暂停时还会保留时间。带历史版本号的归档链接仍打开对应文件。

第一人称双臂按[三个第一人称裂隙的默认攻速](../specs/system-combat.md#攻速倍率)播放。用 1 倍播放观察出手节奏，放慢播放可以查看接触和回稳。工坊的播放速度不会改变角色属性。

- 在第一人称双臂的[正手斜落](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=3)、[反手回扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=4)、[纵向重落](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=5)和[横向挥扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=13)之间切换。对照[四次命中](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=14)和[全部空挥](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=15)，可以看出持物碰到目标后如何停住和回弹。用 0.25 倍速播放[横扫双目标](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=16)可观察两次停顿。工坊只显示动作，接触时刻由预设目标方位计算。
- [守灯人全身演练](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=9)可对照[双臂反手回扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=4)和[空手撑扶](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=12)。工坊与正式游戏共用守灯人 V3 的全身骨骼控制。工坊可单独观察发力和重心。正式裂隙里，第一人称双臂按玩家输入连击，日光下的全身投影跟随真实握点、受击和倒地过程。泵堂内不开放战斗。
- [负晶行者跪倒与碎裂](../../model-showroom.html?study=workshop&model=Bearer&stage=animation&view=live&clip=11)、[鸣骨祭司振扇探掌](../../model-showroom.html?study=workshop&model=Choir&stage=animation&view=live&clip=5)、[裂颌猎犬侧扑](../../model-showroom.html?study=workshop&model=Hound&stage=animation&view=live&clip=5)和[织晶蛛回钩](../../model-showroom.html?study=workshop&model=Loom&stage=animation&view=live&clip=5)均可切换追逐、三种攻击、左右受击和死亡。「死亡」保留最终落姿，「倒地与碎裂」展示落地到碎晶散开的衔接。六种群落可以单独查看受击和消散。

## 其他打开方式

制作人可以在 COH 项目里说“陈列室”“查看模型”或“查看模型 织晶蛛”。本机的 Codex 口令由个人技能 `coh-showroom` 处理。其他机器可以在项目根目录执行 `npm run showroom`、`npm run 陈列室` 或 `npm run 查看模型 -- 织晶蛛`。启动器会优先复用已运行的本地服务，直接打开 `model-showroom.html`。页面独立运行，不访问游戏存档。

## 整关建模

### 裂隙 · 悬潮船墓

[整关工坊](../../model-showroom.html?study=workshop&model=soundings&stage=concept)收录破膜盆地的十个制作阶段。检索「破膜盆地」可查看整关、11 件场景与交互物件、10 种生物各三档，共 42 项。选[负蚌潜夫](../../model-showroom.html?study=workshop&model=soundings%2FBearer&stage=views)可比较三视原画和实物转面。切到[扇壳藏薪蚌](../../model-showroom.html?study=workshop&model=soundings%2Ffan&stage=animation&view=live)可以播放开壳与取空的动作。

[整关漫游](../../model-showroom.html?study=soundings&grade=severe&view=grove)在独立页面使用正式生成器，请求种子 156。机位包括[悬船](../../model-showroom.html?study=soundings&grade=low&view=packet)、[覆舟](../../model-showroom.html?study=soundings&grade=severe&view=whaler)与[返潮浮灯](../../model-showroom.html?study=soundings&grade=severe&view=exit)。切换到步行即可沿实际通行边界移动。漫游不创建存档。翻找和战斗的现场记录见[实机验收](../qa/ruptured-film.md)。

### 裂隙 · 倒灰窑场

[整关工坊](../../model-showroom.html?study=workshop&model=kilns&stage=concept)记录余烬脊从原画到[实机验收](../../model-showroom.html?study=workshop&model=kilns&stage=review)的十个阶段。第三步可旋转三档灰模，第六步列出重污染样本里的十种生物，第九步可逐帧比较灰流、风幡、吊斗和回风钟。

[整关漫游](../../model-showroom.html?study=kilns&grade=severe&view=grove)使用正式生成器和种子 92。可以在低、中、重污染间切换，单看行走灰模、窑场结构、天幕与远景。选步行后用 WASD 移动，按住右键或用方向键转向。漫游不启动战斗、翻找或存档。游戏内的出发与实走见[专项记录](../qa/cinder-ridge.md)。

工坊为余烬脊归档了 45 个条目，包括整关、14 件场景与交互物件、10 种生物各三档。输入「余烬脊」也能找到原始模型文件。共用的原画、骨架和成品也会在对应阶段显示。可对照[重污染负窑人](../../model-showroom.html?study=workshop&model=kilns%2FBearer%2Fsevere&stage=binding)、[低污染司风者](../../model-showroom.html?study=workshop&model=kilns%2FChoir%2Flow&stage=binding)，也可以拖动[瓷巢翻找](../../model-showroom.html?study=workshop&model=kilns%2Fnest&stage=animation)的时间轴。

### 裂隙 · 失声潮林

[整关工坊](../../model-showroom.html?study=workshop&model=grove&stage=concept)有十个阶段。布局、行走灰模和路线各有低、中、重污染三个样本。第 03 步可切换三个静态灰模 GLB，第 06 步附猎犬与织晶蛛的基础 GLB。两个人形的完整骨架、动作和三档晶体网格分别保存在各自的绑定阶段。点「当前模型」可以检查游戏采用的动作和嵌晶。[第 10 步](../../model-showroom.html?study=workshop&model=grove&stage=review)的三档记录来自独立临时存档。定点接敌的截图单独标明。

[整关巡览](../../model-showroom.html?study=grove&grade=severe&view=spawn)可选三档污染，种子固定为 156。切换完整场景、行走灰模、林床结构、天幕与远景。选择出生点、空洞、信标、地貌或生物机位，按暂停键可固定画面。点「从出生点步行」后用 WASD 移动，用右键或方向键转向。这里不触发战斗、翻找或存档。

共 108 个条目，含整关、30 种生物与分档组合、23 个地貌样本、26 个手臂和物件条目、27 个环境与动态景观条目，以及破碎晶簇。低、中、重污染各用独立模型条目，输入「裂隙 猎犬 重污染」可缩小范围。旧的薪柴堆链接会跳到[断纤晶结](../../model-showroom.html?model=landmark%2Ffractured-fibres)。[拨纤动作](../../model-showroom.html?study=workshop&model=hands%2Freach&stage=rig&view=live&bones=1&at=0.65)可暂停、逐帧或反向拖动。没有固定周期的场景动态提供 30 秒观察窗口。

九组设定共十张 AI 原画。另有三张建模前的三视原画，与实际模型转面并列。设定图由主条目保管，其余条目标明「共用设定」，独立评审不共用。旧版分色图仅作历史技术参考。详见[实机与陈列室验证](../qa/crystal-first-person.md)。

[双臂](../../model-showroom.html?study=workshop&model=hands&stage=views)、[负晶行者](../../model-showroom.html?study=workshop&model=Bearer&stage=views)、[鸣骨祭司](../../model-showroom.html?study=workshop&model=Choir&stage=views)各有十个阶段。第二步可对照造型原画与模型。素模、骨架、服装、装备和绑定阶段提供独立 GLB。两个人形各自的三档共用未分档的素模、骨架、服装和装备，绑定后才切换实际嵌晶。原始人形文件默认展示中污染组合。双臂的第一人称机位取自实际近景镜头。可在右手特写中单看掌骨和十五根指骨，或切换到油布袖口查看肘腕关节。四个可编辑的 Blender 文件和从空目录复建的命令见[制作记录](../../tools/crystal/README.md)。

### 净化点 · 潮钟泵堂

选择「净化点 · 潮钟泵堂」，进入[建模工坊](../../model-showroom.html?study=workshop&model=station&stage=concept)。左侧按整关概念图、空间与分区、可行走灰模、动线与碰撞、建筑与结构、装置与陈设、海域与远景、材质与光照、机关与环境动态、整关验收依次留档。第 03 步有独立的灰模 GLB。每一步的版本菜单都可切换初版与第二版。[第 07 步「海域与远景」](../../model-showroom.html?study=workshop&model=station&stage=exterior)另有 V3「逆海」，从该步进入整关巡览会直接打开[逆海机位](../../model-showroom.html?study=tide&stage=exterior&view=undertow)。选「沉城」可回到第二版的取景角度。第 01 步初版为整关原画，第二版为三维取景的氛围修订稿。第 10 步另有重建前的历史泵站、初版反馈和[同机位对照](../art/workshop/station-review-02/compare.jpg)。历史泵站不参与潮钟泵堂的版本编号。归档图片与 GLB 是当时的快照，“当前模型”和“整关巡览”始终反映工作树或构建包中的实现。

从页头打开[整关巡览](../../model-showroom.html?study=tide)。左键拖动环绕，右键平移，滚轮缩放。机位菜单可以快速定位到双闸、温室或炉边。切到完整场景或行走灰模，点“从出生点步行”，使用 WASD 移动。灰模与成品共用行走和碰撞规则。巡览可以暂停环境动态，保留自由移动。它不读写游戏档案，E 键操作、真实装备、修复及出击请在[正式游戏](../../index.html)验证。

整关源文件和复现命令见[净化点实机记录](../qa/haven.md)。泵堂和潮林分别使用 `station` 与 `grove` 的整关阶段，不会改变人物、单体装置和怪物的步骤。新增产出或评审仍沿用工坊原有的追加保存规则。

[行者转面](../../model-showroom.html?study=pixel&model=Bearer&lines=720&view=original)从背筒一侧观察。拖动旋转，滚轮推近，按空格对比原图和像素画面，按 F 复位。

## 建模工坊

在陈列室选中模型，点击顶部的“建模工坊”。[守灯人整体验收](../../model-showroom.html?study=workshop&model=keeper&stage=review)默认打开《潮痕》V3 的成品模型。版本菜单保留重做前的光照画面。返回陈列室时会恢复所选模型和进入时的显示模式。

在工坊顶部点击“搜索模型”或按 `/`，输入名称、编号、分组、所属场景或源文件路径。用空格组合关键词，例如“提灯 装备”。列表优先显示名称或编号完全匹配的模型。按 ↑ ↓ 选择，回车打开，也可直接点击结果。按 Esc 或点击其他区域取消。取消或选中当前模型时，阶段、版本与正在查看的文件保持不变。

### 守灯人《潮痕》V3

工坊已留档 10 步。可在[穿戴绑定](../../model-showroom.html?study=workshop&model=keeper&stage=binding)查看三组动作，或在[成品](../../model-showroom.html?study=workshop&model=keeper&stage=review&clip=5)打开举灯观察，再切换其余六段动作。第 09 步有布料、皮革、金属和玻璃的近景。第 10 步保留多角度画面、像素小样与泵站实景。[动作短片、Blender 源文件与检查记录](../art/workshop/keeper-review-01/README.md)存放在项目里。

[摄影棚](../../model-showroom.html?model=keeper)、[灯与晶](../../model-showroom.html?study=pixel&model=keeper)和[正式游戏泵站](../../index.html)默认使用 `public/haven/keeper-v3.glb`。正式游戏从主菜单开始或继续时读写本机存档。可在陈列室单独选择[守灯人（旧版）](../../model-showroom.html?model=keeper-legacy)对照。

### 制作阶段

| 模型 | 阶段顺序 |
| --- | --- |
| 玩家与人形 NPC（角色分类） | 原画 → 三视图 → 人体素模 → 骨骼绑定 → 服装建模 → 装备建模 → 服装与装备绑定 → 动作制作 → 材质与纹理 → 整体验收 |
| 第一人称双臂 | 沿用角色十步，重点检查手指、袖口、握点和镜头遮挡 |
| 怪物 | 原画 → 三视图 → 形体素模 → 骨骼与变形 → 动作制作 → 材质与纹理 → 整体验收 |
| 装置和带动画片段的源文件 | 造型原画 → 三视图 → 形体素模 → 关节与约束 → 运转动画 → 材质与纹理 → 整体验收 |
| 静态装备、环境、地貌和其他静态源文件 | 造型原画 → 三视图 → 形体素模 → 材质与纹理 → 整体验收 |
| 机器人（v2 · 探索中） | 初始原画与相机 → 多视角原画 → 参数化 Blockout 与正交投影 → 机械结构与装配设计 → 内骨骼、外装甲分别建模 → 整机装配与质量验收 → 绑定、游戏网格与实机适配 |
| 机器人（v1 · 历史版） | 原画与结构设计 → 可动灰模与运动验证 → 精模与绑定 → 动作、材质、性能与实机验收 |

### 机器人建模 v2 · 探索中

在建模工坊搜索「机器人」并选择[机器人 01](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=survey)，默认打开 v2 的 10 个主阶段。左侧「流程版本」可切换 v1 和 v2。工坊按模型、流程版本和阶段分别显示产出、评审和留档进度。没有本地试验稿时，机器人 01 仍可打开全部阶段并记录首稿。归档原画后，v2 空白阶段可借用原画作参考，不继承 v1 的阶段成果或评审结论。

**执行依据**　制作方先读[白模结构与独立核对手册](robot-v2.md)。独立核对者在初判前只使用 --blind 提供的通用章节和本步标准，不读机器人 01 的专项案例。完整手册可从工坊每一阶段的「结构分级与建模手册」打开。[阶段定义](../../src/dev/showroom/robot-workflow.ts)逐步规定目标、交付物、对照方法、结构标准与偏差处理。先保住结构比例和已确认的机械细节，三维模型只要求白模。02 生成图仍须保留原画级造型、机械细节与色彩，03 在体块定稿时单独核对三维投影。

| 主阶段 | 原 23 步中的方法与核对重点 |
| --- | --- |
| [01 原画分析与相机匹配](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=survey) | 原 01、02。保留原件与独立标注，逐视图记录已知和未知、拟合点、保留点及试配误差。 |
| [02 多视角原画生成与核对](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=multiview) | 原 03。原画级正、侧、背、另一侧及俯视，逐项核实左右差异。生成视图只辅助理解设计。 |
| [03 参数化 Blockout](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=proportions) | 原 04、05。用低复杂度体块保住比例，核对肩肘轴距、外露段、覆盖量和肘径，再核对同源正交图。 |
| [04 机械结构与装配设计](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=design) | 原 06、07，结合原 11～13。按真实接触面拆总成，冻结接口、归属、轴线、支承、行程和避让。 |
| [05 内骨骼建模](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=skeleton) | 原 08、10～17 的内架部分。去甲验证独立运动，简化隐藏梁，精修可见和运动时外露的机构。 |
| [06 外装甲建模](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=shell) | 原 08、10、12～17 和 22 的外甲部分。按主型面、功能结构和工业边缘逐层造型与核对，局部试装。 |
| [07 整机装配与运动验证](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=assembly) | 原 16 的联合试摆和原 18。两条路径均验收后装回，核对相邻接口、最小间隙、接地、穿插及复位。 |
| [08 整机质量验收](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=fidelity) | 原 19、22。对照原件和上游基准复测整机，并核对跨总成光影、机械表现和累计偏差。 |
| [09 游戏模型制作](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=binding) | 原 20、21 与 22 的优化后复查。游戏拓扑、绑定、细节层级和白模转光对照。 |
| [10 游戏适配与验收](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v2&stage=game) | 原 23。在游戏观察距离核对接地、运动、光照、远近切换和性能。 |

原 09 上游设计依据审查合入所有主阶段的输入检查。原 17 的两位核对者和四项验收分别应用于 05、06，原 16 的局部检查也分别保留。右侧「执行方法与核对规范」按当前阶段列出具体方法、留证、对照、达标条件和偏差处理。每项技术操作可留过程证据，无需单独创建主阶段。原画证据库、参数化主模型、结构特征清单、独立核对记录按版本复用，见[共享资料与变更追踪](robot-v2.md#四项共享资料与变更追踪)。

新机器人使用独立的 `robot/<编号>`、`pipeline: "robot-v2"` 与 `stage: "survey"` 建立首稿，干净原画放第一张。旧 analysis 和 camera 稿件仍按原始字段读取和独立核对，在 01 的版本菜单中分别标为原画和机位。原 multiview 归入 02。历史图纸、标题及核对记录中的旧编号保留原义，按阶段标识及稿件目录追溯。旧链接仍可使用，v1 进度与结论独立。

#### Agent 逐稿核对

**每步执行。** 制作 Agent 先运行 `node --import tsx tools/robot/check.ts proportions` 查看第 03 阶段要求，其他步骤用对应的阶段标识。先审查实际输入，确认版本和范围，按方法制作并自检。对原始依据及已确认的上游尺寸做双重比较，保留可复测的无标注导出文件。建模、归档与改稿由制作方负责，独立核对由另外的 Agent 执行，制作人最后决定评审结论。

**每稿留档。** 在项目根目录将 shell 变量 REV 设为该稿在 docs/art/workshop 下的目录名。制作 Agent 逐项提交证据或结构清单，不能覆盖已登记清单。01～02 存图像证据。03 起存模型特征的来源与决策，图纸沿用特征编号。

```sh
node --import tsx tools/robot/check.ts "$REV" --list < structures.json
```

制作 Agent 在本步开始前固定结构清单和量测依据，随稿登记以下字段。核对者不能替制作方补造证据。

| 字段 | 内容 |
| --- | --- |
| maker、scope、origin | 制作 Agent 标识、本次范围、不可随上一步偏差而移动的原始依据及版本 |
| upstream | 实际依赖的同机体 v2 稿件目录名数组。初始分析可用空数组。局部试验可直接引用有关基准稿，修订时包括被修改的上一稿 |
| items | 每项填写 id（稳定编号）、location（对象名或图中位置）、basis（含不确定性的来源依据）、baseline（数值或结构关系）、tolerance（容差及其来源，定性项写判据） |
| items 中的判定 | 01～02 仅填 observation（可见、遮挡、未知、冲突、派生），从 03 起仅填 grade（D、G、M、P、U、X）。两种字段互斥，首次从观察转为模型决策时保留证据编号 |
| items 中的 reference | 证据路径，如 `原件稿目录名/1.png`。D 必须指向已核对的 01 原件，其他等级可链接相应原画局部或论证图。basis 说明具体区域、推导步骤、适用范围和候选解释 |
| prompts | 02 按生成顺序记录数组。每项 views 写视角，inputs 按顺序列输入稿、来源及版本，prompt 写实际提示词。若采用已有原件，记录未生成及实际排版、参考来源和缺失方向，不能假造提示词。差异和未知区域在 items 中逐视角登记 |
| dimensions | 03 逐参数登记数组。name 写参数名与端点，value 写数值或区间，unit 写单位，basis 写依据和误差，drives 写驱动对象或被检验的关系。这些字段用字符串。note 保留可复现的参数源文件或脚本位置及版本 |
| changes | 变更数组，每项填写 id 和 reason。说明新增、改级、拆并、删除、范围排除、基准或容差变动，并注明关联编号。无变更填空数组 |

模型导出时在 GLB 节点的 extras.featureId 写入稳定编号，Blender 可通过导出自定义属性传递。一个特征可对应多个节点。同一零件的不同依据应拆分为分别可选的特征节点，仍共用刚性父级。D、G、M、P 映射网格，U、X 用随相应部件运动的空节点定位。清单中的等级保存在模型旁，避免导出颜色或节点名称泄露盲查结论。每份用于核对的 GLB 与本稿清单按同一范围导出。工具双向检查默认场景中的编号和节点类型，独立 Agent 检查实际位置和来源。

工坊查看 01 原件时，拖动「原件／标注」滑杆叠加同画幅标注。查看模型时，点击「结构来源」切换分色，点击等级隐藏或恢复，Shift 单击隔离，点击结构或空间标记定位到右侧依据。点击证据链接回看原件或局部图，转光或切换显示模式恢复正常材质检查。

工具比较声明的上游稿。遗漏旧编号、改级、基准或容差文字变化必须有变更说明。说明本身不能批准放宽容差。独立 Agent 还须核实引用是否完整、改动是否有证据支持。

**先独立观察。** 调度者每稿新建一个从未参与制作的 Agent，设置 `fork_turns="none"`。仅传阶段、审查范围、实际原始资料路径、无结论的尺寸和机位基准、干净输出路径与下列命令。不要传入制作对话、历史判断、偏差猜测或参考答案。若文件名或图层泄露结论，先提供中性副本。核对者先打开实际文件，复测并用 --first 保存初判，输入 JSON 包含 reviewer（本人标识）和 finding（独立测量、证据位置、遗漏与不确定项）。到这里暂停，不能提前读工坊记录、分级、历史结论和针对本机的旧方案。手册初看只用通用方法，复核阶段再读专项案例。

```sh
node --import tsx tools/robot/check.ts "$REV" --blind
node --import tsx tools/robot/check.ts "$REV" --first < first.json
```

**再核清单。** 调度者保留初判后再允许同一位核对者读取稿件目录中的 structures.json、标注图及适用的历史基准。核对者独立检查漏项和误分级，发生争议时列出双方证据。独立 Agent 自行提交以下记录，制作方不得代签。若没有可用的独立 Agent，保持待核对并说明原因。

```sh
node --import tsx tools/robot/check.ts "$REV" --save < check.json
```

| 字段 | 内容 |
| --- | --- |
| reviewer | 本次独立 Agent 的真实标识，不能与 maker 相同 |
| reference | 独立依据的文件、版本、区域、适用条件、量纲及来源关系 |
| evidence | 实际查看的文件数组。本稿用 record.json 中的 file，沿用上游证据时填 `稿件目录名/文件名` |
| continuity | 复查上游选择和变更，说明是否存在无依据的删改或精度损失 |
| omissions | 清单外漏项数组，每项填写新 id、location、basis 和该阶段的 observation 或 grade，确认无遗漏填空数组 |
| conflicts | 原画间和物理约束的冲突、查证与处置，无冲突时说明检查过的约束 |
| results | 每项填写 id、独立判定的 observation（01～02）或 grade（03 起）、comparison（原始基准、实测与累计偏差或定性证据）、delta（上游实测与本次增量，首稿或新特征写明无上游的理由）、outcome（符合、偏差、缺证） |
| action | 具体修正建议、再测条件或未验证项。修正后另建新稿并由新 Agent 独立复核 |
| status | 可继续、需修正、证据不足 |

保存时工具按 reviewer 取回已提交的初判，不能用终判改写。逐项符合且未发现清单外遗漏才可继续。P、U 只能确认占位或留空是否恰当，不能宣称未知结构已还原。X、分级不一致、缺证和超差阻止整稿记为可继续。有独立工作时另立范围继续。工具检查标识、条目覆盖、文件及结论一致性。上下文隔离、来源真伪和实际几何判断由调度与核对 Agent 负责，命令不会自动启动 Agent 或认证身份。

清单和历次核对记录分别存入稿件目录的 structures.json 与 check-*.json。执行 `node --import tsx tools/robot/check.ts "$REV"` 查看本稿最近结论。刷新工坊可查看清单、逐项结论和证据。左侧尚无人工评审时显示待标注、待核对或未决结论。可继续后显示待评审。有人工评审时左侧同时保留未决核对提示和人工结论。

#### 各阶段产出与引用

工坊按主阶段保存文件、证据或结构清单、独立结论与人工评审。制作说明写在本稿 note。运行 `node --import tsx tools/robot/check.ts 阶段标识` 查看输入、证据角色和全部方法。初判者只用 --blind。上游只填实际采用的稿件目录名，工具沿引用校验通过状态和证据。额外引用不能代替必需输入。局部试验按对应的总成范围留证，不要求将无关总成重新归档。

| 主阶段 | 标识 | 上游 | 本稿证据与说明 |
| --- | --- | --- | --- |
| 01 原画分析与相机匹配 | survey | 原件 | original 干净原件放第一张，annotated 同画幅标注图，cameraMatch 机位试配叠图。多幅独立原件可单独成稿，保留姿势与独立验证点 |
| 02 多视角原画生成与核对 | multiview | 01 | turnaround 三视图、supplement 另一侧与俯视补图，附 prompts 和未知区。历史上分别核对的 analysis 与 camera 可共同代替 survey |
| 03 参数化 Blockout | proportions | 02 | massModel 体块 GLB、axes 轴线图、overlay 原画叠图、projections 同尺度正交图，附 dimensions。轴线图和原画叠图分开 |
| 04 机械结构与装配设计 | design | 03 | section 剖面、exploded 爆炸图、dimensions 接口尺寸与轴线图，说明机械参考、备选取舍、总成归属和参数依赖 |
| 05 内骨骼建模 | skeleton | 04 | features 局部引线图、model 去甲精模 GLB、matched 同机位近景、light 转光图、motion 局部试摆图，记录粗模到精模的间隙变化 |
| 06 外装甲建模 | shell | 04 | 与 05 使用相同的五个证据角色，内容为独立外装甲。另交 primary、secondary、tertiary 三级形体快照 |
| 07 整机装配与运动验证 | assembly | 05 和 06 | assembledModel 整机 GLB、fit 着甲与去甲关键姿势及装配对照，记录最小间隙、零件对、活动范围和未测区域 |
| 08 整机质量验收 | fidelity | 07 | comparison 同机位整机叠图、lighting 整机转光，记录局部复用依据、整机最大偏差、接缝与相邻接口影响 |
| 09 游戏模型制作 | binding | 08 | gameModel 游戏模型 GLB、meshComparison 高低模与细节层级对照、pose 绑定前后姿势、gameLight 优化后转光复查 |
| 10 游戏适配与验收 | game | 09 | inGame 实机画面，记录镜头距离、面数、绘制调用、帧耗时和未验证条件 |

同类型有多个候选文件时，使用 structures.json 的 proofs 明确文件名，例如 `"proofs": {"section":"1.png","exploded":"2.png","dimensions":"3.png"}`。仅一个候选时自动关联，原件和标注必须显式指定并分开。允许用一张分栏图保存多项证据，注明各栏及其对应角色。图件必须能看清细节，不能用同一画面冒充多个时期。保留源文件位置、版本、GLB 回读结果和模型编号映射。

普通阶段可继续时，evidence 填写本稿各角色实际文件名。02、03、08 另引用可追溯的 01 原始文件路径。08 还须引用 07 的 assembledModel 和 fit，核对者在 --save 中添加 audit，含 fidelity、mechanics、surface、traceability 四项整机判断。按实测结果写明偏差、证据位置及处置。已有局部未变时沿用原证据，集中检查跨总成问题。05、06 采用下述分方向规则。

#### 内骨骼与外装甲独立核对

05、06 共享 04 的装配设计，互不作为对方的开工或提交前提。各自沿用 04 的 section、exploded 和 dimensions。局部细化导致图纸更新时，在本稿 proofs 覆盖相应角色。共用接口变化先修订 04，再更新受影响的分件。各路径在上游审查时核查[八类设计依据](robot-v2.md#上游设计依据审查)，沿用证据不重复上传。

**两位核对者。** 按上面的逐稿流程分别启动外观和机械核对者，两者都不继承制作方或另一核对者的对话。各自的 --first 输入在 reviewer 和 finding 之外加 track，值为 visual 或 mechanical。两份初判都保存后才开放结构清单。每人用 `node --import tsx tools/robot/check.ts "$REV" --reveal "$REVIEWER"` 读取清单，REVIEWER 填本人的初判标识。该命令不展示对方初判和终判。每稿每方向锁定一份初判，核对者在提交终判前不打开完整工坊或其他人的记录。两人分别完成常规逐特征记录以及各自的两项验收，独立提交 --save。不得将另一人的初判或结论放进任务说明。未完成时保留待核对。

每份 --save 输入增加 acceptance 对象，含与初判一致的 track 和两条 criteria。每条含 id、outcome（符合、偏差、缺证）、finding（独立判断与实测）、evidence（实际查看的本稿文件名或上游路径数组，须包含在本次总 evidence 中）。从 --reveal 返回的 sources 中取各项已归档的证据路径。每项记为符合时至少引用下表所列的文件。工具按文件名核对，不能仅填角色键。

| track | id | 独立结论 | 最少证据 |
| --- | --- | --- | --- |
| visual | fidelity | 原画还原度 | features、matched、dimensions |
| mechanical | mechanics | 机械合理性 | section、exploded、model、motion |
| visual | surface | 硬表面质量 | model、section、light |
| mechanical | traceability | 证据可信度 | features、dimensions |

06 的外观核对者还应在 acceptance.layers 中为 primary、secondary、tertiary 分别填写独立结论，evidence 包含三级图证。六个维度按[外装甲规范](robot-v2.md#06-外装甲建模)分别写入对应结果，任一层有偏差或缺证都应反映在分项和总判定中。

07 的 upstream 必须引用当前装配所用的 05 和 06 核对稿，两条路径沿用同一版参数化主模型。工具会复查其四项独立验收，失效的依据须替换后再提交。缺任一方向、分项有偏差或缺证、逐特征不符合、输入失效，都不能汇总为可继续，也不能写入人工「已通过」。其余人工意见可正常记录。四项全部符合且两个方向均可继续后，等待制作人裁定。结构、尺寸、归属或依据发生变化必须新建稿件，重新取得独立核对结论。命令校验记录一致性，不能自动证明参考权威性、身份隔离、模型精度或运动可行性。

### 机器人建模 v1 · 历史版

在工坊搜索「机器人」，选择[机器人 01](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=concept)。此处保留首轮建模试验的流程和记录。第 01 步收录制作人提供的单视角原画。尚未接入三维模型时，空白阶段仅展示原画供对照，不计入该阶段留档。

| 步骤 | 制作与复核 |
| --- | --- |
| 01 角色原画 → [02 整机正交视图](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=views) | 整机正、侧、背面及另一侧与俯视补图均按原画精度绘制。保留外形、材质、装甲层次和不对称细节。统一姿势、比例和关节高度。 |
| [03 机械骨架设计](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=frame) → [04 关节与装配设计](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=joints) → [05 运动范围设计](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=range) | 静止时外露和活动时露出的关节、套环与连杆都尽量还原原画。仅简化始终被遮住的连接梁和内芯。用剖视与拆件图区分活动轴和随动外件，说明推断依据。定位示意图仅供核对。 |
| [06 机械结构灰模](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=blockout) → [07 运动学验证](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=kinematics) | 用简化的可动模型复核设计。对照正交转面，逐轴和组合测试穿插、脱节与落足。出现问题时回到对应设计阶段修订。 |
| [08 机械结构精模](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=structure) → [09 外装甲精模](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=armor&at=3.5) → [10 装配与绑定](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=binding) | 细化活动时露出的内架，按随动关系拆分装甲。复测刚性件和柔性连接在极限姿势下的表现。 |
| 11 动作制作 → 12 材质与纹理 → 13 游戏性能优化 → 14 实机验收 | 检查步态、表面与光照。对照优化前后的细节层级和帧耗时，最后在游戏镜头中复核。 |

机器人 01 的第 02、03、10 步可以切换整张图和单个视角。打开[左侧内架](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=frame&panel=2)或[整机与原画叠合](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=binding&item=1&panel=1)，拖动滑杆可以叠看两层，放大和拖动会同步作用于两层。[建模参考说明](../art/workshop/robot-01-views-01/README.md)收录了 Blender 单视角参考、各步绘图提示词和装配推断。

第 08～10 步的模型可单独查看头与躯干、任意一侧的手臂或腿。选中[机体左腿](../../model-showroom.html?study=workshop&model=robot%2F01&pipeline=robot-v1&stage=binding&part=left-leg)，点击「隐藏外甲」可以保持镜头不动，检查腿内的支点与连杆。复制链接会保留部位、外甲显示状态和暂停位置。第 09 步在 3.5 秒处完全展开。第 10 步默认显示中立姿势。模型源文件和分件说明见[机器人 01 的第 05～10 步](../art/workshop/robot-01-binding-01/README.md)。

### 操作与评审

1. 左右方向键切换阶段。阶段用稳定编号归档，调整顺序后仍可打开旧链接和历史记录。标注“旧版参考”的版本保留原件与评审，不计入本轮留档进度。没有产出的阶段显示“待制作”。
2. 每个阶段完成一稿后，点击“记录产出”，填写版本名和制作说明，选择 PNG、JPG、WebP 或自带资源的 GLB。一次可以记录 1 到 12 个文件，合计上限 64 MB。查看三维模型时也能直接保存当前视图的 PNG 截图。需要以后重新旋转查看时，保存独立的 GLB 文件。
3. 在“版本记录”中选择版本和文件。滚轮缩放图片，放大后拖动平移。三维文件沿用陈列室的旋转、缩放、白模、纹理等功能。点击“当前模型”可查看陈列室现状，点击“归档产出”可返回原文件。“复制链接”保留当前模型、阶段、版本和文件。
4. “写评审”将结论与意见追加到选中版本。每个新版本初始为“待评审”。左侧阶段状态取最新版本的最后一条评审。旧版的意见始终保留。通过要由制作人确认。留档进度只统计本轮有产出的阶段，评审结论单独显示。

### 绑定与动作检查

- [第 4 步骨骼绑定](../../model-showroom.html?study=workshop&model=keeper&stage=rig)没有独立版本时，工坊可借用最新素模版本中的 GLB，并标明“素模参考”。带骨架的模型可以切换骨架透视，数字代表骨骼数。连线显示关节父子关系，末端没有独立子关节时只显示关节原点。截图包含当前可见的骨架。
- [第 7 步服装与装备绑定](../../model-showroom.html?study=workshop&model=keeper&stage=binding)单独保存穿戴后的变形和跟随测试。检查抬臂、屈膝、迈步时的袖口、衣摆、软管和握点。该步骤由制作人检查，工坊不会自动判定穿模。
- [第 8 步动作制作](../../model-showroom.html?study=workshop&model=keeper&stage=animation)可切换 GLB 中的动作片段，拖动时间轴即暂停。上帧和下帧按每秒 30 帧检查，时间以秒显示。播放支持 0.25、0.5、1、2 倍速和循环。打开“过渡”后，播放中切换片段会混合最多 0.25 秒。暂停时切换直接查看新片段的起点。复制链接可保留骨架开关、片段和暂停位置。
- 守灯人的“当前模型”保留七段原动作和六段全身演练，另有净化点正式使用的[慢走](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=13)与[跑步](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=14)。旧版从程序姿势采样出待机、慢走、坐下与起身、跑步。第 03 步素模只含骨架，未带动作片段。参考预览均不自动生成阶段版本。其他仅由程序实时驱动的模型可以暂停和调速，缺少独立片段时不显示时间轴。

本机开发服务把文件保存在 `docs/art/workshop/<版本编号>/`。每版独立存放 `record.json`、原件与后续的 `review-*.json`。换浏览器后访问同一项目服务即可查看。更新工作树后刷新页面。工坊只在本机开发服务中允许追加记录，静态构建包含当时全部原件和评审，只支持查看与下载。存入工坊不会自动提交 Git 或替换游戏中的模型。

守灯人的四组旧版留档均由陈列室现有模型导出，包含外套白模、面罩、背具、提灯、全身纹理和光照视图。守灯人重做的[原画 V3](../art/workshop/keeper-concept-03/keeper-concept.png)和[三视图 V3](../art/workshop/keeper-views-03/keeper-views.png)使用 A 姿势，提灯放在原画的角色旁边。两阶段各有三版，见[绘制记录](../art/workshop/keeper-prompts.md)。制作人已选定 V3。[第 3 步人体素模](../../model-showroom.html?study=workshop&model=keeper&stage=body&revision=keeper-body-01)已收录独立 GLB、素模三视图、V3 轮廓对照与关节图。尺寸依据和 Blender 源文件见[素模记录](../art/workshop/keeper-body-01/README.md)。

## 灯与晶 · 像素小样

点击陈列室顶部的“像素小样”打开 `model-showroom.html?study=pixel`。顶部可以切换泵站守灯人和晶林负晶行者。拖动旋转、滚轮拉近、F 复位。空格在全像素画面和分屏对比间切换，分屏中线可拖动。暂停后仍可调整镜头和抖色。

两组小场景使用独立布景和灯光。负晶行者使用冷灰雾、铁灰晶柱和暖色逆光，青绿色集中在眼部、晶簇和裂纹。切换回泵站会恢复原有灯光。“原图”展示小样当前机位未经像素化的画面。像素版默认使用 720p，16∶9 画面按 1280 × 720 采样，其他画幅按比例调整宽度。也可切换至 480p、360p 或 240p。链接中的 lines 参数保留所选档位。原图和像素版共用同一条曝光和色调映射曲线。像素版在 Oklab 色彩空间里分别处理实体的明暗和颜色，按深度差加深局部轮廓。天空保留连续渐变。远处的浓雾和叠加光晕逐渐减弱色阶。开启抖色后，实体使用有序明度抖色，天空仅在输出时加入不足一级的灰度变化。底部的曝光补偿可在 −1.5 到 +1.5 EV 之间调整，点击数值恢复默认。正式净化点和晶化林床共用这套像素处理。陈列室的控制项独立，正式游戏在主菜单或 Esc 菜单的“画面设置”中选档。正式游戏为 3∶2 画幅，默认 1080 × 720。

原图和像素版都使用四倍多重采样来平滑晶刺边缘。小样和正式晶林共用晶柱与岩地材质。晶柱的细纹随距离逐渐并入较宽的矿脉，地面反光跟随岩层起伏。可在负晶行者画面暂停后缓慢拖动镜头，查看右上方晶柱和右下方湿地。拉近后可检查负晶行者肩部晶簇、面罩、前臂和下颌细丝。详见[角色近景验证](../qa/crystal-first-person.md#负晶行者近景coh-e329)和[环境运镜验证](../qa/crystal-first-person.md#晶林运镜稳定性coh-e328)。

[泵站对比](../qa/artifacts/pixel-study/keeper-compare.png) · [晶林对比](../qa/artifacts/pixel-study/bearer-compare.png) · [近景](../qa/artifacts/pixel-study/detail.png)

## 查看模型

- 用左侧分类筛选角色、怪物、装备、装置、环境、地貌和源文件。按 `/` 搜索名称、编号或文件路径。按回车显示第一项，方向键左右切换筛选结果。
- 左键旋转，右键平移，滚轮缩放。`F` 恢复取景，`Z` 切换专注模式。点击右侧模型结构中的节点可单独查看，点击“显示全部”还原。
- 数字键 `1` 到 `6` 依次切换光照、白模、纹理、线框、法线和 UV 棋盘格。UV 是贴图与模型表面的对应坐标。暗红表示没有这组坐标。程序纹理可直接按空间位置计算，模型没有 UV 也可以有纹理。
- “对比”在相同机位下显示两种效果，可以拖动分界线。主光方位、曝光和背景可调。“转台”旋转视角，“动画”暂停或恢复已接入的动态效果。
- “复制链接”保留模型编号和查看模式。“导出画面”保存当前视口的 PNG，包含背景及已启用的网格，不包含面板。
- 摄影棚采用独立布光。纹理模式对标准材质保留贴图、顶点色和程序底色，去掉光照计算。体积雾、空间空洞等自定义着色器保留原效果，在白模、线框等模式下显示用于渲染效果的几何体。面数和顶点数按可见实例累加。动态模型的读数取选中时刻。

## 自动收录范围

`COH-F048` 在开发服务中实时读取模型目录。打包时 Vite 把当前目录写入 `dist/showroom-models.json`。静态部署更新需要重新构建。

1. `public/` 及子目录下的 GLB、glTF、OBJ、FBX、PLY、STL 文件会按路径收录。多个顶层节点可以单独查看。OBJ 读取几何，建议使用自带材质的 GLB。Blender 工程请先导出游戏使用的模型。
2. `src/dev/showroom/` 中的接入代码直接调用游戏生成器。怪物使用与游戏相同的生成数据，修改 CSV 后沿用该表的正式生成流程。泵站、沉城、林床和地貌按场景节点、装置或形状枚举收录。动态场景使用固定预览输入。模型结构可以继续查看子节点。程序生成的随机世界展示代表性样本。
3. 新增独立程序生成器时，在 `src/` 下提供 `*.models.ts`，默认导出一个接收 `Registry` 的函数。调用生成器后用 `add` 提供稳定编号、中文名称、分类、来源路径、所属场景、根节点以及可选的动画更新函数。参照 `haven.models.ts`。Vite 自动发现这类文件。构建检查会标出依赖图中未被接入的、直接创建三维网格的生产模块。它无法推断任意新函数的调用参数，也无法判断已接入模块内所有条件分支是否被采样。
4. 收录范围是游戏三维模型。二维贴图、旧像素精灵、全屏后处理、纯粒子天气和独立实验原型不单列。总条目数包含场景组合、可拆部件和源文件。

## 验证

`node tools/qa/check-workshop.mjs` 启动隔离的临时项目，检查搜索、键盘选取、输入法合成事件、取消与旧版保留、分类流程、骨架透视与截图、动作切换和逐帧、暂停链接、文件直达、图片缩放、GLB 绘制、截图、评审、版本留存、切换模型、返回显示模式及本机写入限制。与陈列室检查共用 Playwright 和 Chrome 的环境变量。

`tools/qa/check-pixel-study.mjs` 分别检查两名角色躯干的颜色数量和晶林天空的渐变，覆盖四档分辨率与 720p 抖色开关。COH-E330 同机位补测时，关闭抖色，负晶行者右侧暖色天空 131 × 282 像素区域中，相邻两行同列任一 RGB 通道相差超过 7 的像素对由 898 降至 46，共 36,811 对。星屑也会计入。

`tools/qa/check-showroom.mjs` 通过浏览器检查名称直达、筛选、部件、分屏、导出和逐模型渲染。可用 `SHOWROOM_URL` 指定 Vite 服务根地址。`tools/qa/check-showroom-sync.mjs` 会创建临时资产目录，自动验证增、改、删。测试读取 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH`，也可直接使用环境中的 Playwright 与 Chromium。
