# 守灯人的装备系统检查

**2026-12-27 更新**　[新行程的连击、检视和九组实战](field-melee.md)列出当前开放的 18 件武器。下方三十把武器的逐件录像是调整前的归档，保留旧件的查阅入口。

2026-12-24 · 正式新行程第八版　/　2026-12-25 更新单件装备图谱检查

**[打开三十把武器逐件回放](artifacts/arsenal/index.html)**　可以在普通浏览器中离线打开。搜索名称或类型，按左右方向键换武器。每把都有慢放、实战持握、首次命中、第二次挥空和动作分解。也可以[连看完整影片](artifacts/arsenal/weapons.mp4)。影片长约 1 分 57 秒，1920 × 1080，30 帧每秒，无声。

[六类武器总图](artifacts/arsenal/weapons-wall.webp)　[八处防具总图](artifacts/arsenal/armor-wall.webp)　[雨靴的成品、穿戴与四场实战](artifacts/arsenal/index.html#foot_rain)

点击「防具反查」或实战记录里的任一件穿戴，可对照工坊成品、角色穿戴和使用过该物件的实战。第一人称看不到脚，靴子的形变请看穿戴动作。搜索武器与类型优先，没有匹配时按身上穿戴反查。按 Esc 返回。离线版直接读取本仓库的工坊和游戏物品图，移动文件时须保留相对目录。

## 从玩家入口检查

在项目根目录运行 `npm start`，从启动页选择「装备系统」。图谱和实战读同一套数据。图谱展示所有可能性，玩家拥有的实物仍以存档为准。图谱不修改存档。

### 在游戏里发放装备和查看帧率

打开正式游戏，在净化室或裂隙中按 **F2** 或反引号，也可以按 Esc 后点「调试控制台」。**发放会写入当前存档**，建议用单独的测试档。控制台打开期间游戏暂停。从暂停菜单进入时，关闭控制台会回到该菜单。

1. 在「发放物品」中选分类或搜索中文名，如「矛」「手腕」「被动」。选择实物后可调整品质、词缀、数量和去向。点下方的命令可以把选项填回输入框，点金色按钮才会发放。
2. 在「调试信息」中分别开关帧率、场景、坐标、战斗、行装。点击「位置」切换屏幕四角，避免遮住小地图。设置保存在当前浏览器。
3. 「命令帮助」中的示例点击后只填入命令，按 Enter 才执行。输入 `gr` 后按 Tab 可补全命令。输入部分物品名后用 ↑ ↓ 选择、Tab 补全。输入框留空时按 ↑ 可找回本次运行里执行过的命令。

| 命令 | 结果 |
| --- | --- |
| `grant 长矛 卓越 equip` | 在净化室装配一把卓越长矛，原武器回仓库 |
| `发放 钢盔 精良 2` | 两顶精良钢盔入库 |
| `grant 琥珀甲虫 普通 bag` | 在裂隙放入随身背包，受负重和阵亡规则约束 |
| `fps on` 或 `帧率 开` | 显示帧率与平均帧耗时 |
| `hud off` | 关闭所有调试信息，保留正常游戏界面 |

运行 `npm run check:arsenal:console` 检查物品、词缀、错误输入和保存失败。运行 `npm run check:arsenal:browser -- console` 在隔离浏览器中从新游戏测试到裂隙续局。构建后可用 `npm run check:arsenal:browser -- release console` 复测正式包。

| 想确认什么 | 操作与记录 |
| --- | --- |
| 物件、词缀和构筑之间的关系 | [打开总览](artifacts/arsenal/overview.webp)，按 `/` 搜索物件、用途或代价。从物件打开一条可用后缀，再返回其适用物件和相关构筑。 |
| 刃口、握柄与轮廓 | 打开实物，选择[戟头](artifacts/arsenal/focus-head.webp)或[握柄](artifacts/arsenal/focus-grip.webp)，再旋转和缩放。也可看[手机上的局部](artifacts/arsenal/focus-mobile.webp)。 |
| 全身和第一人称是否同时接触 | 在三叉戟详情查看[双视角](artifacts/arsenal/pair.webp)，选择命中、挥空、连击。跳到接触，按 `,` 或 `.` 前后微调 10 毫秒。按 `[` 或 `]` 换武器。 |
| 从图谱查画面 | 在[武器详情](artifacts/arsenal/weapon-detail.webp)点「实战对照」，在防具详情点「穿戴记录」。对照[雨靴试穿](artifacts/arsenal/boots.webp)和[手机反查](artifacts/arsenal/rain-index.webp)。另开页面只读录制时的装备与敌人，不继承图谱试算的词缀。 |
| 实物装配 | 进入正式游戏，走到裂隙，选择污染档位再整理行装。核对[整套属性](artifacts/arsenal/bench.webp)、[试挥](artifacts/arsenal/swing.webp)、[探索偏好](artifacts/arsenal/discovery.webp)与[定向供奉](artifacts/arsenal/direct.webp)。试装操作只影响副本。 |
| 破封和消耗 | 比较[缝肉](artifacts/arsenal/heal.webp)和[析污中途续玩](artifacts/arsenal/recover.webp)。同一污染物只占一个位置，成功使用才消费。 |
| 撤离和遗失 | 看[成功撤离](artifacts/arsenal/extracted.webp)、[当趟记录](artifacts/arsenal/kept.webp)和[放弃本趟](artifacts/arsenal/receipt.webp)。对照真实消耗、装备余量和带回物件。 |

<a id="study"></a>

### 从护目镜查到构筑

从[总览](artifacts/arsenal/overview.webp)点「用护目镜试配词缀」，或按 `/` 搜索护目镜。图谱只在当前页记住每件装备的试配。刷新页面或用复制的链接打开时，装备恢复到普通品质。

1. **看自带效果。** [护目镜](artifacts/arsenal/goggles.webp)自带抗污 +3 点、视距 +14 点。异化「僵指」使每次翻找多用 120 毫秒。下方的 9 个常驻前缀、10 个条件后缀、6 个机制后缀都是候选。最多选一个前缀和一个后缀，两类后缀共用一个位置。
2. **试配并换词缀。** 点「加衬」旁的「试配」。同样增加减伤的「警戒」和「顽强」会标明冲突原因。再试配[疾行](artifacts/arsenal/goggles-condition.webp)，切到被追击状态，移速提高 6%。把后缀换成[掩声](artifacts/arsenal/goggles-exchange.webp)，视距从 14 点降到 5 点，武器消声增加 18%，翻找消声增加 20%。加衬和僵指都保留。
3. **追查联动。** 试配[渴饮](artifacts/arsenal/goggles-feed.webp)，确认精良的「加衬护目镜·渴饮」增加 4 点减伤。点击「渴饮」的名称查看规则，选择[余火去向](artifacts/arsenal/feed-graph.webp)。这一圈只列出五种能消耗余火的机制。点「回到护目镜」，刚才的试配仍在。
4. **比较同一场战斗。** 点「重置」，打开「搭配示例」中的[高污突围](artifacts/arsenal/goggles-compare.webp)。原搭配为鱼枪·献祭、护目镜·渴饮和毡帽·护身。起始生命 16、污染 79，按伤害下限计算。两组都打出 43 点伤害。展开「对照每一步」，原搭配在第一击获得 1 余火，受击时消耗它发动护身，剩 3 点生命。换成普通护目镜后没有这点余火，受击后生命归零。点「套用该件词缀」后，两组都剩 3 点。这些结果只对应案例设定。
5. **试试其他装备。** [三叉戟](artifacts/arsenal/swap-spear.webp)没有直接收录的案例。用「换装比较」选「长矛穿阵」，核对页面标出的替换对象。其余部位不变，换装前后的条件各按当时状态判定。手机上从[物品页](artifacts/arsenal/goggles-mobile.webp)点「查看试配」，[展开后](artifacts/arsenal/trial-mobile.webp)可以切换品质和档位。收起后能继续选词缀或[比较结果](artifacts/arsenal/case-mobile.webp)。

`npm run check:arsenal` 遍历 86 件装备的 2,452 个词缀候选，同一词缀适配多件装备时分别计数。按两种选择顺序检查 14,408 对合法组合和 688 对同属性冲突。另检查 1,101 种同部位换装，其中普通品质有 5 种因超重被拦下。把 85 件案例装备逐件按原词缀放回后，结算数值和每一步的结果都与原记录一致。

### 两条分开的实战记录

1. **空白档**。从标题页「新游戏」进入泵堂，走到入口，选择低污染。[备行](artifacts/arsenal/fresh-depart.webp)可以看到普通撬棍与回响。先[挥空](artifacts/arsenal/fresh-strike.webp)，保留 60 耐久。敌人靠近后，准线[预计命中](artifacts/arsenal/fresh-aim.webp)与翻找入口同时可见。两次命中实增污染 10，消耗耐久 2。首杀[橡胶手套落地](artifacts/arsenal/fresh-salvage.webp)，走近按 E 拾起。[背包](artifacts/arsenal/fresh-carry.webp)中为同一件待供奉手套，重量 0.5，总负重 3.5。刷新后从标题页[继续游戏](artifacts/arsenal/fresh-resumed.webp)，核对实物编号、余量、揭晓、攻击回执和发现记录。以上过程只读隔离档做断言，通过菜单和按键操作，未注入物品。
2. **撤离与供奉**。隔离档预置装备，攻击场内巡逻者。靠近[加衬护肩外套](artifacts/arsenal/ground.webp)，核对场内工坊模型、图标、名称和重量。按 E 拾取后测试把角色放在撤离点，仍由游戏判定交互优先权并结算。撤离后将库存副本重新载入，按每次 1 点调用正式供奉接口，检查同笔重试、未满不能穿、3 点成熟后可以穿。全程对照实物编号和词缀。另两次分别取得护肘和皮靴。这个步骤没有模拟完整的撤离路线或自然经历三轮冲击。

在另一份正式构建的空白档中，守灯人持普通撬棍，三次命中增加 15 点污染。巡逻者掉落[潜水面罩](artifacts/arsenal/release-drop.webp)，拾取后[负重为 4.2](artifacts/arsenal/release-bag.webp)。[重新进入行程](artifacts/arsenal/release-resume.webp)后武器剩余 57 耐久，面罩编号、未成熟状态与三次命中记录均保留。

以上检查分别使用新的浏览器上下文。没有读取玩家的浏览器资料，也没有修改玩家存档。实际物件由对应行程种子决定。

长矛的另一组对照记录了受击和出手同时发生的情况。[第一击](artifacts/arsenal/guard.webp)中代伤承担剩余 8.1 点，连同防具共挡下 10 点，守灯人没有失血。[第二击](artifacts/arsenal/defeat.webp)击倒巡逻者。两击的污染共增加 8.8 点，武器耐久从 4 降到 2。

## 武器和工坊

- [三叉戟](../art/outfit/index.html#trident)可从[原画](../art/workshop/outfit-trident-concept-01/concept.webp)追到[结构图](../art/workshop/outfit-trident-views-01/views.webp)、[成品](../art/workshop/outfit-trident-review-01/review.webp)和[近景](../art/workshop/outfit-trident-review-02/first-person.webp)。可以再核对[链锤](../art/workshop/outfit-flail-review-01/review.webp)、[鱼枪](../art/workshop/outfit-speargun-review-01/review.webp)以及[雨靴](../art/workshop/outfit-foot_rain-review-01/review.webp)。
- 在正式包中从建模工坊的[动作阶段](artifacts/arsenal/animation.webp)切到[成品与复核版本](artifacts/arsenal/review.webp)，可查看同一把三叉戟的素模动作、完成材质与近景图。八件沿用防具在图谱、档案和陈列室以现用名展示，旧名可检索，原始记录保持不变。
- 本次 30 把武器、48 件新防具都按造型原画、三视设计、素模、绑定、动作、材质、整体验收七步归档。另沿用 8 件防具。连同原有武器、污染物、外壳和旧藏，共 165 件、997 道工序。另有 51 份第一人称复核，工坊历史共 1,048 条。见[归档要求](../art/outfit/README.md)。
- [三处世界的掉落检查](../../tools/arsenal/drops.ts)依次尝试遮挡、加载三叉戟、把雨靴换成蜡封外壳、在链锤挂载前回收、重新加载雨靴及请求不存在的款式。三处都只能显示当前可见的工坊物件，加载期间只有地面标记。
- 回放影片取自装备系统实际渲染的模型和双视角动作，使用普通武器、无词缀、无防具。实战图则逐把从临行测试档出发，八个部位轮换全部 56 件防具，自动对准真实巡逻者。战斗系统确认接触后暂停画面。随后转身朝反方向攻击，越过判定点后再次截帧。30 次首击都呈现命中和实际污染，耐久从 60 降至 59。30 次后续挥空均不再增加命中污染或消耗耐久。角色仍有可能受到反击。对照链锤的[入场](artifacts/arsenal/field/flail-field.webp)、[命中](artifacts/arsenal/field/flail-impact.webp)和[挥空](artifacts/arsenal/field/flail-miss.webp)。两组画面各自保留当时的条件，实战攻速、命中时刻与展示值可以不同。
- 持握和蓄力校准移入动作表前后，按半速、原速、双速取样，正向、反向、命中、挥空和横扫扩幅都纳入动作对照。每次在接触前后各取 60 个间隔，含起止共 121 帧。同一把武器调整前后比较手臂、躯干、灯、发射和反冲，共 52,272 组结果一致。检查覆盖动作参数，不代表每种试验速度和扩幅都可由正式物件获得。
- 30 件基础武器共检查 44 条攻击轨迹，每条取 49 帧。六种破封也分别核对第一人称和全身。自动脚本只检查轨迹、资源、出处和结算。制作人审美评审仍由本人填写。未穷举所有装备组合下的穿插或视线遮挡。

<a id="rephoto"></a>

### 工坊原件与复拍画面

游戏模型、图标、绑定、动作和发布的工坊文件按字节核对。**像素容差只适用于用本机浏览器重新拍摄的画面。** 对照时先比较图片文件。文件有差异时，按六个姿势分别统计每像素最大的通道差，范围为 0 至 255。每格的均方根差不得超过 1，最大通道差不得超过 32，超过 16 级的像素不得多于十万分之一。脚本打印涉及的物件、姿势与数值。增加 `-- --exact` 后，任何字节差异都会报错。

同一批素材曾完整重现 51 张原图。最终一轮有 50 张文件逐字节一致，鱼枪的一张复拍图在像素容差内。另一次有 6 张文件出现差异，逐格统计的最大均方根差为 0.629。对照鱼枪的单独拍摄和整批拍摄，压缩前的两张 2,628 × 1,168 原图仅 2 个像素不同，最大通道差分别为 4 和 5。有损 WebP 编码使邻近像素也出现差异。测试另外使用鱼枪画面代替三叉戟画面，检查确实拒绝了错误的物件。归档原件、图标和制作人的评审未改变。

## 复测与边界

| 命令 | 本次核对 |
| --- | --- |
| `npm run check:arsenal` | 86 件基础物品、72 条数值与 27 条机制词缀、14,408 对合法前后缀，360 组击数分布、时间与污染独立复算。44 件可用污染物、六种破封和四件灯饰，70 项机制、消耗和时序边界。另核对工坊工序及来源。 |
| `npm run check:arsenal:browser` | 独立 Chrome 上下文检查新游戏、首杀带回、图谱、试装、供奉、入场、失陷、恢复、常规翻找、抢收与地面伤害。图谱遍历 381 个条目，解析 155 张物品图，完成 2,042 次详情渲染。 |
| `npm run check:arsenal:browser -- study` | 从搜索进入[护目镜试配](#study)，检查自带属性、冲突提示、替换、反查、返回、换装、存档隔离和 12 种浏览器宽度。 |
| `npm run check:arsenal:browser -- weapons` | 逐把实战。若设置 `ARSENAL_PROOFS`，按物件编号保存入场、命中、挥空帧和本次结算。 |
| `npm run check:arsenal:browser -- salvage` | 另从标题页空白档出发，以键盘接敌和拾取。从保存的朝向和最近目标位置计算按键方向，等画面实际出现伤害预估后出击。新档世界、掉落、伤害和帧长可变。 |
| `npm run check:rift-recovery` | 存档保护、在途中断、旧版身份、地图恢复及异步生成回归。 |
| `npm run build`、`npm run check:arsenal:dist` | 先构建，再逐份核对打包文件与工坊原件、模型索引和工序索引。 |
| `npm run check:arsenal:near` | 工坊使用现行镜头重拍 30 把武器、7 副手套、7 件腕部和 7 件躯干防具，与已有第一人称分解图逐张比较。 |
| `npm run check:arsenal:release` | 构建后启动本机预览，检查新游戏、图谱入口、单件试配与换装、按需加载、工坊、双视角与实战跳转。另用本地文件检查 3,509 帧影片的 30 段起止、120 张武器图、112 张防具图及 240 处穿戴记录。在窄屏下从雨靴跳到砍刀实战再返回。 |

浏览器检查使用本机 Chrome 和项目开发依赖中的 Playwright。`PLAYWRIGHT_MODULE` 可以指定 Playwright 入口文件，未指定时导入 `playwright-core`。脚本默认启动本机 Vite，设置 `ARSENAL_URL` 可使用已启动的本机服务器。`cold` 和 `salvage` 也能在本机构建预览上运行。使用开发样例或读取源模块的其他检查需要开发服务。

需要更新实战图时，先把 `ARSENAL_PROOFS` 指向空目录，运行逐把实战检查。确认本批三十把记录齐全，检查原图后再运行 `node tools/arsenal/sorties.mjs 输出目录`。它会核对武器、部位、时刻和结算，替换回放页的实战数据与 90 张截帧。影片剪辑和工坊文件保持原样。

[构筑对照](../design-notes/keeper-builds.md)包含 17 组逐项替换，每组 6 种穿法，另有 5 套同装分别在 3 个场景下测试 216 种伤害组合。受限条件下枚举的 7,292 种组合中，229 种通过全部三处场景，其中 16 种没有被其他组合全面超过。该数字只说明给定目标与条件下存在不同取舍。

**[COH-ARS-03 关卡与污染节奏](keeper-field.md)** 单列三个世界和三档压力下的实际交战、构筑触发、用物、带货和撤离。本文的首击、动作与装备检查保留当时的条件。长期使用意愿仍需真人判断。
