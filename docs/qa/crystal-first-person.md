# 晶化林床第一人称验证记录

当前版本为失声潮林，采用断纤晶结。下方按日期保留关卡验证和早期试验。

## 2026-12-14 · 正式场景动作 · COH-E360、COH-E361

- `tools/crystal/check-motion.mjs` 使用正式模型检查行者、祭司、猎犬和织晶蛛的三次起手，以及受击、目标被移除后的倒地、视线遮挡和碎裂回收。玩家部分检查近景与全身的四个挥击姿势、翻找时收起持物、死亡时保留最后握姿和退场释放。
- 单独取样 `keeper-v3.glb`。净化点待机、行走、起收步、转向、起坐、举灯观察和疲惫七段动作都取得了有效混合权重。裂隙里对照握点和头部高度检查了伸手、受击与倒地。投影不向主相机写入颜色或深度。
- 在隔离副本中把测试装备倍率改成 1.25，把一项蜕变的每级增量改为 0.1，生成数据并按 3 级取值。装备倍率和成长倍率相乘后间隔约 384.62 毫秒，原武器目录逐字节相同。正式表格保留 1 和 0。
- 静态核对六种群落的接入。`ContaminationHostSystem` 按宿主编号发送受击和死亡事件，`RiftScene` 记录事件，`Colonies` 按同一编号驱动回弹和收缩。
- 从正式构建的统一启动页打开主菜单。每次使用独立的临时浏览器存档。轻污染使用种子 3，中、重污染使用种子 156。三档均从净化点经出击门进入，使用守灯人 V3 和五份裂隙模型。轻污染的四次出手依次为正手、反手、重落和横扫，每击保存的间隔均为 625 毫秒。验证了玩家受击、阵亡及归返。另一次与鸣骨祭司遭遇时，目标生命从 75 降到 50、22，反手命中后击杀数从 0 增至 1，画面保留倒地和碎裂。中、重污染都步行靠近断纤晶结，按住 E 完成翻找，已搜节点从 0 增至 1。三档均能锁定视角、打开行装并释放鼠标。
- 真实遭遇只核对了鸣骨祭司。其余三种移动污染体按正式模型离线检查，六种群落只核对事件调用。高负载下的早期尝试各出现过一次角色回退和一次地图生成超时。调整角色加载和重试后，最终构建的三档都已进入。地图生成原有的 60 秒上限保持不变。没有访问玩家存档，没有进行全图或长期平衡验收。

正式构建截帧

[净化点持灯](artifacts/crystal-first-person/live-20261214/keeper.jpg) · [拨开断纤晶结](artifacts/crystal-first-person/live-20261214/reach.jpg) · [重污染翻找](artifacts/crystal-first-person/live-20261214/reach-severe.jpg) · [祭司追近](artifacts/crystal-first-person/live-20261214/approach.jpg) · [击中祭司](artifacts/crystal-first-person/live-20261214/landed.jpg) · [倒地](artifacts/crystal-first-person/live-20261214/fall.jpg) · [碎晶](artifacts/crystal-first-person/live-20261214/shatter.jpg) · [玩家受击](artifacts/crystal-first-person/live-20261214/player-hit.jpg)

## 2026-12-14 · 默认攻速与倍率 · COH-E359

- 在 `npm run check:crystal-swings` 中，默认间隔为 625 毫秒，正中接触时刻依次约为 237.2、193.0、298.5、230.7 毫秒。以每秒 60 帧推进至接招边界时，极小的浮点余量曾使下一击延迟一帧。修正后两种步长下均能按时接续。四击和双目标顺序在 0.5、1.0、2.0 倍攻速下均符合预期。
- 提前按键后改变装备和成长倍率，当前一击维持原节奏，下一击按两项乘积出手。核对了无倍率的旧进度、变速后的恢复和命中停顿中恢复。工坊连续命中与空挥的关键姿势和战斗帧一致。两段从开始出手至回稳的抽样中，左腕和右腕最大弯折约 10.8°、10.9°。
- 在独立预览中逐帧推进，默认从第 624 到 625 毫秒、旧速从第 499 到 500 毫秒切入反手。反手中从 1.25 倍调回 1.0 倍，重落采用新间隔。`npm run check:crowbar-combat`、类型检查和临时目录构建通过。未进入正式关卡或读写游戏存档，移动敌人、走位压力和实际连击手感仍待体验。

## 2026-12-14 · 第一人称挥击与接续（调速前） · COH-E357、E358

[工坊片段](../dev/model-showroom.md#查看角色动作) · [轨迹生成与离线核对](../../tools/crystal/README.md#修改第一人称挥击)

- `npm run check:crystal-swings` 从手部骨架重算轨迹，并用战斗系统核对。正中目标的接触时刻依次为 189.8、154.4、238.8、184.5 毫秒。四击的停顿姿势都经过准星，行走时同时受击没有把持物端点推离判定位置。
- 重排握拳和肘部运动后，左手会随提梁转动，右手主要靠前臂旋转完成弧线。用工坊四次命中和全部空挥两个片段，从首击起每 8 毫秒取样至 2250 毫秒。左腕与右腕的最大弯折分别约 10.7°、10.9°，镜头里掌背轴与前臂轴的最大夹角约 6.9°。另看了正手打到右侧目标的近景。数值仅代表上述采样，未涵盖任意受击、死亡或翻找混合。
- 左右各 24° 的两个目标在每步 100 毫秒和每秒 60 帧两种采样下顺序相同。正手先右后左，反手先左后右，重落落空，横扫先右后左。另查转向、提前输入去重、遮挡、耐久提交失败、后续目标移出、停顿时恢复及旧规则顺序。
- 工坊的命中与空挥连段按指定时刻抽样，右手、持物、左手及灯体与战斗帧一致。离线网页使用项目双臂、负晶行者和战斗系统，核对了正面构图和两侧各 23° 的连续出手。网页只提供固定目标，未接入正式场景、敌人 AI 或存档。
- `check-motion.mjs`、`check-props.mjs`、`npm run check:crowbar-combat` 通过。未运行整关。实际遭遇中移动目标的手感和美术效果待制作人确认。

## 2026-12-14 · 守灯人与生物动作 · COH-E355、E356

[动作选择和定点链接](../dev/model-showroom.md#查看角色动作) · [离线检查命令](../../tools/crystal/README.md#查看和复核动作)

- 四种移动污染体各自的三次蓄势有不同姿势。移除模拟实体后，最后可见的身体可以继续倒地。遮挡时不显示，死亡后满 7 秒不再留下碎晶。站姿、行走、蓄势、出手、回收和静止的足底抽样发现，祭司蓄势时右脚会轻微穿地。补入鞋底内侧支撑点后，同一组抽样的最大穿地量由约 0.0024 降至 0.000023 场景单位。该抽样不覆盖任意混合和地形。
- 双臂的三次挥击均可从后往前拖回同一姿势。另查空手、指节、受击、翻找打断和断纤收拢。工坊实页分别打开[双臂上挑](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=4&at=0.47)、[守灯人斜落](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=9&at=0.35)和[行者倒地](../../model-showroom.html?study=workshop&model=Bearer&stage=animation&view=live&clip=11&at=0.94)，核对片段、时间与逐帧前进。
- 动作演示用工坊模型离线渲染，包含四种移动污染体、六种群落和两种玩家视角。全身演练需要守灯人 V3。未启动正式游戏、读写存档或重跑整关。关内受击方向、阵亡镜头和群体遭遇的实际观感仍待确认。

## 如何试玩

启动开发服 `npm run dev -- --port 3177`。用[固定种子练习](http://127.0.0.1:3177/r100-gym.html?world=crystal-fibre&grade=low&seed=156)直接进入第一人称场景。练习页只写内存。[正式游戏](http://127.0.0.1:3177/) 从净化点按 A 向左走，按 E 踏入裂隙。2026-12-12 正式新出发只进入第一人称晶化林床。低、中、重污染共用这个入口，地图种子仍随机生成。余烬脊、破膜盆地及旧版晶化林床已有的有效行程可以继续。开发服可使用[定向出发](http://127.0.0.1:3177/?rift=crystal-fibre&seed=156)指定晶化林床，主入口仍读写该站点存档。历史俯视在途局继续按存档中的配方恢复。

单击场景后移动鼠标环视，也可以用方向键或右键拖动。WASD 移动。锁定后单击左键或按空格挥击，按住 E 拨开断纤晶结，在逆流水丝穿过的青白信标旁按 E 撤离。近战用水平朝向判定。

## 2026-12-13 · 失声潮林的晶体嵌合与断纤晶结 · COH-E349、E350

[断纤晶结](../art/workshop/rift-landmark-fractured-fibres-concept-02/fibres.png) · [实际翻找](artifacts/crystal-first-person/inlay/reach.mp4) · [三档巡览](../../model-showroom.html?study=grove&grade=severe&view=spawn) · [关卡工坊](../../model-showroom.html?study=workshop&model=grove&stage=review)

### 2026-12-14 · 入场时的通行检查 · COH-E351

只在 `crystal-fibre` 的 `first-person-v2` 配方中启用。地图生成器逐个检查岩体三角面和空洞覆盖区。角色中心走一步最多沿每轴移动 8 像素，再加上 10 像素半身宽，每个面只需检查外扩 18 像素内的格心。角色在同一位置必须通过所有相交面的判定。实机碰撞、地图生成限时、随机种子和选点规则保持原样。

用种子 156 对比本地提交 `f5f04b92` 与本次版本。比对三档关卡布局、原生地形数据和宿主地图各自的 SHA-256，九组结果一致。另在测试进程中截取生成器收到的实际多边形，交替用两个版本计算每组通行结果。在边界外再测一圈，89,565 个格心的站立结果和八方向通路逐一相同。表中耗时取 Node 进程计算这些通路的用户态 CPU 毫秒数。每档只测一次，不代表整关加载时间。

| 污染档 | 模板数 | 多边形数 | 格心数 | 原算法（毫秒） | 本次（毫秒） |
| --- | ---: | ---: | ---: | ---: | ---: |
| 低 | 12 | 3036 | 8713 | 264.5 | 84.2 |
| 中 | 18 | 4450 | 14364 | 715.9 | 47.8 |
| 重 | 72 | 24676 | 66488 | 6518.4 | 156.2 |

运行 `npm run check:crystal` 可复查 7,290 个边界样本和固定种子的地图、布点、场景实例摘要。系统高负载时曾在加载模型前触发 60 秒地图生成超时。在独立副本重新构建，随后用完整版 Chromium 与 Metal 硬件渲染，从主菜单开始，每档各用独立临时存档，固定为种子 156。低、中、重三档从发出地图请求到收到结果分别约为 7.9、12.6、32.7 秒，各自成功加载五份模型。三档均可锁定鼠标、转向、打开并退出行装。轻量无界面浏览器在独立的空白页面也拒绝锁定鼠标，因此锁定测试使用完整版浏览器。此处只记录单轮结果，未测全种子和低配设备。

复现时先运行 `npm run build`，再分别运行 `node tools/crystal/smoke.mjs --fixture=low`、`node tools/crystal/smoke.mjs --fixture=medium` 和 `node tools/crystal/smoke.mjs --fixture=severe`。不带参数时正常随机出发。`--defeat` 单独用种子 3 检查阵亡和归来。测试需要 Playwright 及支持 WebGL 2 和鼠标锁定的浏览器，外部安装可设置 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH`。

### 2026-12-14 · 复用同一地形的距离 · COH-E353

仅在第一人称晶化林床中启用。规划器会把同一块岩体或空洞移到多个候选位置。只要平移量是 8 像素的整倍数，同一格心相对物体的距离就可以复用。计算时保留双精度，范围外的点仍逐一测量。一个物件的临时距离表最多占用 2 MiB。规划器还会先检查污染源和浮雕的整体范围，只有明确分离时才跳过逐面碰撞检查。两者接近或重叠时，原有的精确判定仍然生效。

运行 `npm run check:crystal` 会把新路径与逐面的完整计算对照。种子 156 的低污染首次布局通过，重污染首次布局因通路不足被淘汰。两条路径得到相同的完整方案和淘汰原因，限时检查次数分别为 469 和 918。三档最终生成的布局、原生数据和宿主地图共九组 SHA-256 与 `db85aa8f` 相同。

在临时副本中另测低污染种子 156、3、98，中污染种子 156、42、178，重污染种子 156、108、128、253。共逐次比对 19 次几何布局尝试，包括固定的后续候选。两版均接受 16 次，淘汰 3 次，返回内容和检查次数逐项相同。测试另外重算了 21,946,720 次复用距离和 84,150 次跳过的碰撞检查，未发现差异。这些候选包含为对照而单独运行的尝试，不能用来估计实际出发成功率。

同一轮 Node 测试中，19 次布局计算的用户态 CPU 时间合计从 34.9 秒降至 24.7 秒。该值只计布局计算。用独立构建和三份临时存档在完整版 Chromium 与 Metal 硬件渲染下，从主菜单按种子 156 出发，低、中、重三档从请求地图到收到结果分别约为 8.8、20.5、13.9 秒。三次均加载五个模型并通过转向、锁定与行装检查。另用种子 3 测试阵亡返回。浏览器数据各取一次，不能排除系统繁忙或其他种子触发 60 秒超时。

### 三档连续试走

测试脚本每次新建独立的临时 Chrome 存储。开发服使用晶化林床种子 156。脚本在主菜单按回车，进入净化点后按 A 走到裂隙门前，按 E 打开出发选择，选档后从出生点出发。脚本按键走到第一处断纤晶结，短按 E 中断一次，确认控制器和纤维回到初姿。重新按住 E，完成后检查主束降至原高的 42%、蜜色断面关闭。沿碰撞可通行路径走到信标，按 E 撤离，结算后按 R 返回净化点。步行期间不设置玩家坐标。另运行 `node tools/crystal/grade-walk.mjs --resume`，三档分别在搜尽后刷新页面，继续时位置和薪柴数量保持，晶结的形态、高度和断面状态与刷新前相同。下表中的重载记录列出刷新前后的位置、薪柴数量和恢复后的晶结状态。

| 污染档与过程记录 | 地图与静态路线 | 晶结 | 空洞 | 实际出现的种类 | 撤离时完整度 | 带回薪柴 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [低](artifacts/crystal-first-person/inlay/low-walk.json) · [重载](artifacts/crystal-first-person/inlay/low-resume.json) | [地图](../art/workshop/grove-layout-02/low.png) · [路线](../art/workshop/grove-routes-02/low.png) | 17 | 6 | 5 | 88 | 1 |
| [中](artifacts/crystal-first-person/inlay/medium-walk.json) · [重载](artifacts/crystal-first-person/inlay/medium-resume.json) | [地图](../art/workshop/grove-layout-02/medium.png) · [路线](../art/workshop/grove-routes-02/medium.png) | 16 | 10 | 8 | 100 | 1 |
| [重](artifacts/crystal-first-person/inlay/severe-walk.json) · [重载](artifacts/crystal-first-person/inlay/severe-resume.json) | [地图](../art/workshop/grove-layout-02/severe.png) · [路线](../art/workshop/grove-routes-02/severe.png) | 16 | 14 | 10 | 94 | 1 |

[重污染入场](../art/workshop/grove-review-02/severe-entry.jpg) → [拨纤](../art/workshop/grove-review-02/severe-reach.jpg) → [搜尽](../art/workshop/grove-review-02/severe-spent.jpg) → [撤离](../art/workshop/grove-routes-02/severe-exit.jpg) → [结算](../art/workshop/grove-review-02/severe-settled.jpg)。三种晶结姿态由位置选择，与收益无关。

在工坊复核[鸣骨祭司关节](artifacts/crystal-first-person/inlay/choir.png)与[拨纤指节](artifacts/crystal-first-person/inlay/reach.png)。另用定点接敌检查[遇敌](../art/workshop/grove-review-02/04-encounter.jpg)和[破碎](../art/workshop/grove-review-02/06-fracture.jpg)。这组测试会设置位置，不能证明自然遭遇了所有敌人。每次破碎产生 72 枚晶片。碎晶从出现时刻起保留 7 秒，以到期时刻判断清除。用 3500.3 毫秒的小数起点验证第 6999 毫秒仍有 72 枚，第 7000 毫秒全部收回。构建版从正式入口核对[随机出发](artifacts/crystal-first-person/inlay/random.png)和[种子 3 阵亡](artifacts/crystal-first-person/inlay/defeat.png)后返回。

### 双臂、提灯和两个人形

原试作的人形由脚本拼件完成，双人图绘于该试作之后。旧版双臂和两具人形被否决，均已替换。新版在建模前先完成独立的三视设计，再从净化点守灯人的连续人体素模制作各自的几何、骨架、服装和装备。图像工具负责绘制原画，Blender 脚本根据造型和动作要求制作网格。见[原画来源、可编辑工程与复建命令](../../tools/crystal/README.md)。

| 对象 | 原画与成品 | 实际关节和晶体 |
| --- | --- | --- |
| 双臂 | [原画](../art/workshop/rift-hands-views-02/design.png) · [模型](../art/workshop/rift-hands-views-02/orthographic.png) · [实机翻找](artifacts/crystal-first-person/inlay/reach.mp4) | [左右各 19 根骨骼](artifacts/crystal-first-person/inlay/hands.png)，每只手各有 15 根指骨 |
| 负晶行者 | [原画](../art/workshop/rift-bearer-views-02/design.png) · [模型](../art/workshop/rift-bearer-views-02/orthographic.png) | [70 根骨骼](artifacts/crystal-first-person/inlay/bearer.png)，低、中、重各 2、4、17 枚晶体 |
| 鸣骨祭司 | [原画](../art/workshop/rift-choir-views-02/design.png) · [模型](../art/workshop/rift-choir-views-02/orthographic.png) | [88 根骨骼](artifacts/crystal-first-person/inlay/choir.png)，低、中、重各 3、10、47 枚晶体 |

每只手的皮手套主面有 12393 个顶点，每侧检查 81 个屈伸姿势，未见主面自交。左手紧握时检查四指和弯提梁，测得指腹对握柄表面的压入量为 0.022 至 0.49 毫米。灯具检查覆盖 45 个通风孔、17 个摆角、玻璃内外壁和握点。游戏侧逐段检查行走、空手、换手势、挥击接触、受击回护和翻找打断，包括移动时的右手停顿与左灯摆动。陈列室从不同位置拖到翻找末尾，手势须完全一致。

负晶行者在 229 个姿势下检查了 5267 个晶根接触，844 次支撑足取样的最大离地误差约 0.23 毫米。鸣骨祭司的三档合计 60 枚晶体均检测到嵌合，五段动作取样 257 次，手掌未穿过检查目标。另在重污染临时局分别移近两个人形，检查默认俯仰角下待机、蓄势、出手和恢复时的取景。此项只验证近身画面。

在空目录重建四套工程，核对游戏四份 GLB 和工坊十一份前序网格。成品除了切线方向末位的舍入差异，其余数据一致。复拍 107 张同机位图时，106 张 WebP 文件逐字节相同。唯一不同的是双臂素模。改用 PNG 复测，1136960 个像素中有 16 个像素不同。手部截面封口会改变顶点与面的导出顺序，按朝向核对三角形后，素模及骨架阶段的各面顶点属性均相同。

### 实际视野、碰撞与空气运动

[同一点低污染](../art/workshop/grove-surface-02/vision-low.jpg)与[高污染](../art/workshop/grove-surface-02/vision-high.jpg)的角色辨认距离从约 216 缩至 134。录制时改变角色污染，地图档位不变。重载后遮挡仍然有效。本轮近、中、远三处的对比度读数约为 127.2、41.7、4.8。提高污染后近处仍为 127.2。

[空洞固定视点](artifacts/crystal-first-person/inlay/void.mp4)按场景时间重放。高空洞的根尖原先会穿入黑核。现在根尖落在空洞主壳高度的 69% 附近。对三档 30 个空洞分别检查根脚高度，并从六个方向观察。相邻空洞和生物会自然遮住部分机位。见[调整后近景](../art/workshop/grove-animation-02/low-full-hollow.jpg)。49 组几何、537264 个顶点和 1470 条射线检查了实体边界、眼高和空洞的遮挡关系。天幕每两秒、空洞每半秒采样，变化像素比例最低分别约 6.94% 和 43.02%。种子 156 的低、中、重档地表分别检查 2368、3479、4884 根同向晶体。其中 21、35、64 根嵌入岩脊。另有 712、888、1040 根界外晶体。泵塔、残拱、断桩和水尺均在边界外。静态路径不计敌人和接触伤害。

### 2026-12-14 · 负晶行者转面与工坊版本 · COH-E352

在[负重侧全身图](artifacts/crystal-first-person/inlay/bearer-orbit.png)中可以同时看清面罩、肩部嵌晶和背筒。镜头绕前倾的胸廓转动，晶面使用关卡里的林冠反光。把暖光移到背筒一侧后，[面罩近景](artifacts/crystal-first-person/inlay/bearer-comb.png)里的细齿能与垂丝分开。

运行 `node tools/qa/check-grove-motion.mjs`。脚本在陈列室暂停动作，用同一段鼠标拖动测 18 帧。原图、像素模式分别保留原来的 7 个区域和原阈值，另加背筒晶体、肩部、前臂、面罩、镜片、垂丝和细齿等 8 个区域。旧框落在新构图的不同位置，两版读数不能直接相除。按连续三帧的相邻亮度变化之差统计跳变，绝对值大于 48 记一次。在 1280 × 720 的这段转动中，面罩细齿的原图与像素图跳变分别占 3.26% 和 2.71%，垂丝为 2.17% 和 1.73%，均低于 5.5%。两种视图的 30 组检查均通过。切回守灯人后，画面指纹恢复。

版本与评审栏在工坊读取记录后显示。用 `node tools/qa/check-workshop.mjs` 在临时目录创建、评审、重载和切换两版，正式记录保持不变。该项验证关注显示时序和读取结果，未代替人工评审。

### 陈列室与复核方式

[整关设定](../art/workshop/grove-concept-02/record.json)收录两张原画，其余八张分属另八组。部分设定与建模并行或绘于试作之后。新版双臂和两个人形的三张建模前三视原画单独收录。其余转面、素模、关节、表面与实机图来自三维模型。共 108 个条目、583 份第二版阶段记录、757 项附件引用，含 19 份 GLB。其中三份为关卡灰模，一份为猎犬与织晶蛛的共用文件，其余十五份为双臂、提灯和两个人形的阶段与成品文件。四套 Blender 工程与对应成品一起保存在工坊目录。

在项目根目录运行 `npm run check:crystal`。道具检查命令为 `TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/crystal/check-props.mjs`。将文件名依次换成 `check-feet.mjs` 和 `fauna-inlay-check.mjs`，分别核对支撑足和嵌晶。以 `DEV_URL` 指向开发服并设置 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH`，依次运行 `tools/crystal/` 下的 `grade-walk.mjs`、`journey-smoke.mjs`、`encounter-smoke.mjs`、`model-smoke.mjs --live`、`vision-smoke.mjs`、`fauna-smoke.mjs`、`surge-smoke.mjs`、`weather-check.mjs`、`study-smoke.mjs`、`check-workshop.mjs`。构建版用 `node tools/crystal/smoke.mjs` 和 `node tools/crystal/smoke.mjs --defeat`，分别用 `CRYSTAL_SCREENSHOT` 和 `CRYSTAL_DEFEAT_SCREENSHOT` 指定入场和阵亡画面的保存路径。浏览器测试全部使用临时存储。地图种子、机型与测试动作有限，不能替代制作人对视觉和操作感的评审。

## 历史第一版 · 失声潮林 · COH-E347、E348

[整关原画](../art/workshop/grove-concept-01/concept.png) · [同机位改造前](../art/workshop/grove-review-01/before-level.png) · [当时版本](../art/workshop/grove-review-01/level.png) · [整关巡览](../../model-showroom.html?study=grove&view=spawn) · [分步档案](../../model-showroom.html?study=workshop&model=grove&stage=concept)

### 空间与实际操作

第一人称三档新局继续由晶化林床配方生成。低污染 156 的眼高为 30。原图上有 6 个空洞、17 处遗留物、2 个游荡敌人和 3 处环境群落。[平面图](../art/workshop/grove-layout-01/plan.png)来自正式生成结果。[灰模](../art/workshop/grove-blockout-01/mass-plan.jpg)显示同一张地图的遮挡体。用身体宽高 20 × 20 做[碰撞寻路](../art/workshop/grove-routes-01/route.png)，存在一条约 965 世界像素、分成四段的路径。它只证明静态可通行，不计敌人和接触危险。

[第一处营地](../art/workshop/grove-review-01/02-search.jpg) → [取得薪柴](../art/workshop/grove-review-01/03-found.jpg) → [遇敌](../art/workshop/grove-review-01/04-encounter.jpg) → [击碎](../art/workshop/grove-review-01/06-fracture.jpg) → [撤离](../art/workshop/grove-review-01/08-exit.jpg) → [结算](../art/workshop/grove-review-01/09-settled.jpg) → [返回泵堂](../art/workshop/grove-review-01/10-return.jpg)。脚本从出生点按 W 到第一堆，长按 E 搜寻，锁定鼠标并单击交战，步行接近出口后按 E 撤离，带回 1 份薪柴，按 R 返回。战斗和接近出口前各定位玩家一次。这次分段测试主要核对战斗和交互。

独立的连续试走使用同一张地图。玩家从出生点按 W 和 A 绕过空洞，途中搜寻并穿过噬光苔，走到[信标出现撤离提示](artifacts/crystal-first-person/grove/walk-exit.jpg)时完整度为 88，污染为 24。按 E 结算 1 份薪柴后按 R 返回泵堂。全程没有改写坐标，也没有安排定点战斗。复测时运行 `node tools/crystal/journey-smoke.mjs --walk`。

构建版另测[随机出发](artifacts/crystal-first-person/grove/random.png)的指针锁定、行装和解锁，以及[种子 3](artifacts/crystal-first-person/grove/defeat.png)的阵亡与返回。视野测试确认远处营灯随真实可见度渐显，高污染时消失，重载后遮挡有效。固定视点观察空洞，每半秒比较一次，12 次都超过原有 8% 变化要求。重放同一时间得到一致图像，脚线和 29、32 高度的锚点不动。

### 个体与工坊

重污染 156 的以下图片拍自正式场景。固定游戏时间，将观察者放到每个目标附近有支撑且视线可达的地点。工坊的「当前模型」另有独立的演示节奏，战斗时长以正式游戏为准。

| 形态 | 实机近景 | 检查重点 |
|---|---|---|
| 人形 | [负晶行者](../art/workshop/rift-bearer-review-01/field.jpg)、[鸣骨祭司](../art/workshop/rift-choir-review-01/field.jpg) | 分辨负壳、偏心听扇、短摆与垂袖 |
| 动物 | [裂颌猎犬](../art/workshop/rift-hound-review-01/field.jpg)、[织晶蛛](../art/workshop/rift-loom-review-01/field.jpg) | 对角支撑、八足换步、下颌与腹晶 |
| 占漆 | [髓蜜囊](../art/workshop/rift-resin-review-01/field.jpg)、[噬光苔](../art/workshop/rift-moss-review-01/field.jpg)、[镜血膜](../art/workshop/rift-slick-review-01/field.jpg) | 囊壁、褶扇和逆向刃片贴合地表 |
| 占空 | [逆潮雾](../art/workshop/rift-brume-review-01/field.jpg)、[烬尘群](../art/workshop/rift-cinder-review-01/field.jpg)、[髓息母](../art/workshop/rift-veil-review-01/field.jpg) | 气核与密度随宿主变化，接触、减速、伤害和离开均复测 |

四体最终导出 75,388 个三角面。[接地抽样](../art/workshop/grove-animation-01/contact.png)按每种六组动作、每组 120 帧计算，最低支撑点离地 0.009 至 0.022。遍历全身顶点也未测到衣摆或附肢穿地。双手回归覆盖 10 个装备定义、空手、半开箱盖、灯火熄灭与掉落物复用。死亡测试检查 72 片碎晶的弹跳、落地和消退。

整关、双臂各十步，另有十种生物、四个手部组件、四个地标与掉落物、一组碎晶、九种环境模型、二十三个地貌样本。共 53 个条目、323 个阶段、396 份文件。工坊保留两份不同阶段的生物 GLB。独立剪影与技术图由同一份几何体渲染。整关原画、四体原画、早期灰模和实机截图单独归档。23 个地貌是生成器的形状库，实际地图只选取部分实体。陈列室全库 96 项，309 次视图采样均有内容。负晶行者像素对照页的远近镜头分别检查了原图与像素版的运动亮度。

### 复现与兼容

- 运行 `npm run check:crystal`，再用 `node_modules/.bin/tsx --tsconfig tools/contam-preview/tsconfig.json` 分别执行 `tools/crystal/check-feet.mjs` 和 `tools/crystal/check-props.mjs`。同一执行方式运行 `tools/crystal/route.mjs <输出目录>` 可以重新生成两张地图。
- 在本机开发服务运行 `node tools/crystal/<脚本>.mjs`，依次检查 `vision-smoke`、`surge-smoke`、`fauna-smoke`、`model-smoke`、`journey-smoke`、`study-smoke`、`check-workshop`。用 `DEV_URL` 指向服务，`PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 可指定测试工具路径。`plates.mjs <输出目录>` 可重新渲染单件技术图。运行 `tools/qa` 下的 `check-showroom.mjs`、`check-workshop.mjs` 和 `check-grove-motion.mjs` 做陈列室回归。
- `npm run build` 后运行 `node tools/crystal/smoke.mjs`，再加 `--defeat` 验证返回。生产预览复查了工坊文件、分层试走和机位切换。构建仍有大分块提醒。
- 旧版第一人称配方标识保持 `f24e492d`。在引入物种族之前的 156 低污染配方上，旧渲染器的混合指纹为 `5bcd3cb32c880084`。从原版单独提取的地格、敌人、撤离点与交互目标指纹以 `55deba397a476b92` 开头，新版逐字节匹配。加入新渲染实例后混合指纹为 `9680e36683c64dd8`。当前低污染 156 两次均为 `5c745751c8cb6aa1`，中污染为 `c81b6a8cd03da225`，重污染为 `7153cb3ba039dd0e`。旧版俯视世界只核对了配方分流，未逐份加载历史玩家档。
- 以上验证使用本机 Chrome 独立浏览器数据。视觉风格、动作观感及不同显卡上的帧率仍需分别评估。

## 历史验证

2026-12-12 · COH-E312 · Chrome，独立浏览器存储

## 晶林运镜稳定性（COH-E328）

在开发服运行 `node tools/qa/check-grove-motion.mjs`。Chrome 以 1280 × 720 显示负晶行者小样，暂停场景动画，鼠标从（640，400）拖至（649，396）后松开，按固定时钟记录 18 帧。脚本分别检查右上晶柱与右下湿地。对每个像素，若前后两次帧间亮度变化之差的绝对值超过 48（亮度范围 0–255），就计一次跳变。分母是每个区域的像素数乘以 16。移动的轮廓也会计入，只比较同一运镜。

| 画面 | 晶柱修复前 → 修复后 | 湿地修复前 → 修复后 |
| --- | --- | --- |
| 原图 | 7.08% → 1.77% | 13.99% → 3.03% |
| 像素版 | 7.20% → 2.78% | 12.24% → 2.88% |

另通过 `tools/qa/check-pixel-study.mjs` 的双场景四档检查和 `npm run build`。运行 `node tools/crystal/smoke.mjs` 后，正式包可从主菜单经净化点进入随机晶林，锁定鼠标、转动视角并打开背包。正式包未执行同轨亮度测量，也未评估不同显卡的帧率。

## 负晶行者近景（COH-E329）

`tools/qa/check-grove-motion.mjs` 同时检查默认机位和拉近机位（滚轮 deltaY 为 −390）。两者都从初始视角独立启动，使用上文同一段 18 帧运镜与统计方法。下表为角色近景中大幅亮度跳变的采样占比。

| 区域 | 原图修复前 → 修复后 | 像素版修复前 → 修复后 |
| --- | --- | --- |
| 肩部晶簇 | 8.26% → 1.45% | 8.76% → 1.04% |
| 面罩 | 4.48% → 1.30% | 4.38% → 0.85% |
| 前臂 | 9.04% → 2.36% | 9.78% → 1.31% |
| 下颌细丝 | 7.70% → 2.79% | 5.19% → 1.80% |

原图肩部平均亮度从 94.84 变为 100.61。默认机位原图肩部跳变从 6.71% 降至 1.48%，晶柱、地面读数与 COH-E328 一致。双场景四档画面回归通过。`tools/crystal/model-smoke.mjs` 从主菜单经净化点进入低污染晶林，验证敌人受击、72 枚碎片的落地、遮挡及消散。此处定量结果仅对应陈列室负晶行者的静止姿态，未测所有物种、动作及光照组合。

## 空间空洞涌动（COH-E319）

[6 秒固定机位录像](artifacts/crystal-first-person/void-surge.webm) · 2026-12-12 · Chrome · 低污染种子 156

从正式菜单进入净化点并出发。正常运行时，玩家静止超过 640 毫秒，空洞主体的变形权重发生变化。随后暂停自动更新，将观察位置固定在可站立的 (220, 641)，朝向 0.055 弧度，俯仰 0.2 弧度。保持手部、相机、光源和污染雾时钟不动，只让森林中的空洞从第 20 秒开始变化。录像由正式 WebGL 画布的 144 帧按每秒 24 帧编码，不含 DOM 读数和声音，不用于评估帧率。

- 启动 3177 开发服，运行 `node tools/crystal/surge-smoke.mjs`。可设置 PLAYWRIGHT_MODULE 与 CHROME_PATH。将 CAPTURE_DIR 指向已有目录即可逐帧保存。读取画面中央 320 × 310 像素，每半秒对照一次，RGB 三通道绝对差之和超过 26 的像素占比在 37.8% 至 53.7% 之间。时间回到第 20 秒后，超过该阈值的像素为零。
- `npm run check:crystal` 从三维网格读取实际变形后的顶点，比较不同时刻的空间位置，检查接地线、视线带、上下层越界、时间回放、视线与通行。覆盖低、中、重污染样本，不代表全部种子。生成数据沿用原有校验值。
- 单独运行三档回归通过，低、中、重污染种子 156 分别检查 6、10、14 处空洞。与构建和视频编码同时运行时，重污染样本曾在生成阶段超过 60 秒限制，未修改该限制。生产构建通过，仍有大文件提示。
- `node tools/crystal/vision-smoke.mjs` 通过。刷新继续行程后，位于 (261.34, 652.36) 的角色能看见前方目标，表现层将同一目标移至空洞后的 (373.34, 716.36) 时模型隐藏。WebGL 未报告错误。
- 本次只调整世界内的空洞及其周围碎屑，未更改玩家操作、界面、伤害与存档结构。

## 提灯、挥击与碎晶（COH-E318）

2026-12-12，Chrome 独立存储，正式菜单进入净化点，选择低污染，固定种子 156。开发服运行时执行 `node tools/crystal/model-smoke.mjs`。可设置 PLAYWRIGHT_MODULE、CHROME_PATH 和 CAPTURE_DIR。只改三维近景与世界表现，未改 HUD 布局、装备数值和命中规则。

动画设计参考 [Fatshark 的第一人称近战动画开发记录](https://store.steampowered.com/news/posts/?appids=552500&enddate=1603283546&feed=steam_community_announcements)中通过起势表达动作意图的方法，以及[樱井政博的攻击动画分段讲解](https://www.youtube.com/watch?v=LewXWM7HDd8)。手臂和撬棍使用本项目自定的三维姿势与时间曲线。

- [待机与提灯](artifacts/crystal-first-person/model-idle.jpg)可见左手握在提梁上方。脚本单独输入步态，检查提梁摆角会变化。
- [起手](artifacts/crystal-first-person/model-stroke-110.jpg)、[扫入](artifacts/crystal-first-person/model-stroke-135.jpg)、[经过准星](artifacts/crystal-first-person/model-stroke-150.jpg)、[扫出](artifacts/crystal-first-person/model-stroke-165.jpg)、[随挥](artifacts/crystal-first-person/model-stroke-219.jpg)、[回位](artifacts/crystal-first-person/model-stroke-350.jpg)。镜头宽度归一到 −1 至 1 后，棍尖在 120、150、180 毫秒时的横坐标分别约为 −0.755、−0.005、0.659。分别对照 119/120、179/180、399/400 毫秒的握点与旋转，并扣除呼吸起伏检查回位。
- [鸣骨祭司存活](artifacts/crystal-first-person/model-alive.jpg)、[死亡后 130 毫秒](artifacts/crystal-first-person/model-shards-130.jpg)、[落地](artifacts/crystal-first-person/model-shards-1100.jpg)、[4.5 秒](artifacts/crystal-first-person/model-shards-4500.jpg)、[6.1 秒](artifacts/crystal-first-person/model-shards-6100.jpg)、[7.05 秒](artifacts/crystal-first-person/model-shards-7050.jpg)。普通撬棍三次命中后，75 点生命的敌人从 AI 名单移除，生成一批 72 片碎晶。命中停顿期间手腕旋转保持，结束后恢复。遮挡查询返回零时整簇隐藏，清空事件历史不影响已生成的晶簇，最后实例数与残留记录都归零。

以上逐帧检查暂停场景的自动更新，将玩家定位到敌人附近的合法位置，分步推进正式战斗与渲染时钟。没有直接修改生命值或制造击杀事件。遮挡检查使用受控可见度输入。截图中的 HUD 不参与分步计时。未覆盖所有种子、帧率和独立显卡环境，手感留待试玩。

另用 `node tools/crystal/model-smoke.mjs --live` 的重污染场景在正常运行中走动、按空格、锁定鼠标后按左键。两个输入分别触发独立挥击并回位。随后仅向表现层注入十种怪物、13 个个体的同时死亡事件，核对 936 个实例在第 7 秒清零。此项验证批量渲染容量，不代表十种怪物均可用撬棍击杀。生产构建与打包版随机出发检查通过。

## 远景失焦与污染雾（COH-E317）

2026-12-12 工作树，Chrome 独立存储，低污染种子 156。入口朝前能看见两处晶芽。向后走到外缘，观察第二处晶芽怎样隐入雾里，再向前走。转向左侧晶林可观察枝梢与雾流的相对运动。

| 观察位置 | 对照一 | 对照二 |
| --- | --- | --- |
| 入口正前方 | [改动前](artifacts/crystal-first-person/vision-before.jpg) | [改动后](artifacts/crystal-first-person/vision-after.jpg) |
| 左侧晶林 | [改动前](artifacts/crystal-first-person/vision-trees-before.jpg) | [改动后](artifacts/crystal-first-person/vision-trees-after.jpg) |
| 步行后同一位置 | [污染 16](artifacts/crystal-first-person/vision-low.jpg) | [污染 94](artifacts/crystal-first-person/vision-high.jpg) |

前两组在暂停的独立场景中固定位置、方向与表现时间，只用于画面对照。第三组使用实际行走和模拟，在原地通过 ChaosSystem 增加 78 点污染。没有改动视野查询或已探索范围。

- 启动 3177 开发服，运行 `node tools/crystal/vision-smoke.mjs`。可通过 PLAYWRIGHT_MODULE 和 CHROME_PATH 指定浏览器依赖，通过 CAPTURE_DIR 指定已有的截图目录。脚本从正式入口出发，用 S 后退、W 接近，核对第二处晶芽的可见度、模型与光晕。在一轮采样中，x 约为 67、118、153 时，可见度依次为 0、0.19、0.79，光晕不透明度为 0、0.25、0.44。高污染时视距从约 216 降至 134，第二处晶芽消失。刷新继续后位置与隐藏结果保持。
- 续局后步行至首个空洞旁。脚本只移动表现层的测试敌人。距角色 38 个世界像素时可见。位于 (372, 716) 的支撑点处于灯光范围内，遮挡查询返回零，模型随即隐藏。模拟层未移动敌人。
- 通过当前 WebGL 渲染器绘制周期为 4 个屏幕像素的明暗条纹，在中央读取连续 128 个像素。固定参考视距 216，距眼 35、197、350 个世界像素时，绿色通道明暗差分别约为 189、63、0.06，近处的高污染对照仍为 189。相机位置和雾纹相位会影响中远景读数。测试验证实际空间滤波，未用统一降亮度代替模糊。
- `npm run check:crystal`、六种危险域浏览器测试、`npm run build` 和打包版随机出发测试通过。Vite 仍有大文件提示。只验证本机 Chrome，未测低配显卡的帧率与显存峰值。

## 晶化怪物族（COH-E316）

2026-12-12 工作树。可在[重污染种子 156](http://127.0.0.1:3177/r100-gym.html?world=crystal-fibre&grade=severe&seed=156)一次看到全部 10 种、13 个个体。打开「地形诊断」可以暂停并查看[初始分布图](artifacts/crystal-first-person/fauna-map.jpg)，点击「返回实景」继续。图中标记占空的活动区域中心，实际雾团会漂移。入口附近北侧有噬光苔，南侧有烬尘群。正式存档在下一次新出发时采用新怪物族。低档 5 个个体，中档 9 个个体，物种随种子轮换。

### 近景与接触

四张行动者近景来自暂停实景后移动模型的对照机位。它们用于检查关节、污染晶簇和材质。地表与雾体由程序实时生成。下表中的场景与接触图来自同一重污染实机行程，脚本把角色定位到合法支撑点，未修改生命、污染、抗性或危险判定。

| 类别 | 物种近景 | 识别与行为 |
| --- | --- | --- |
| 人形 | [负晶行者](artifacts/crystal-first-person/fauna-Bearer.jpg) | 单眼、残颌和青绿肩晶 |
| 人形 | [鸣骨祭司](artifacts/crystal-first-person/fauna-Choir.jpg) | 听声追击，偏侧骨扇长出浅金晶片 |
| 动物 | [裂颌猎犬](artifacts/crystal-first-person/fauna-Hound.jpg) | 四足奔行，背晶和开合的裂颌随扑击前倾 |
| 动物 | [织晶蛛](artifacts/crystal-first-person/fauna-Loom.jpg) | 八足交错，蓄力时抬起前足，腹部簇生橙晶 |

| 类别 | 场景 | 接触与提示 | 减速 | 每秒伤害 | 每秒基础污染 |
| --- | --- | --- | ---: | ---: | ---: |
| 占漆 | [髓蜜囊](artifacts/crystal-first-person/fauna-Resinview.jpg) | [黏缚](artifacts/crystal-first-person/fauna-Resin.jpg) | 42% | 3 | 1.5 |
| 占漆 | [噬光苔](artifacts/crystal-first-person/fauna-Mossview.jpg) | [孢蚀](artifacts/crystal-first-person/fauna-Moss.jpg) | 22% | 4 | 3 |
| 占漆 | [镜血膜](artifacts/crystal-first-person/fauna-Slickview.jpg) | [割裂](artifacts/crystal-first-person/fauna-Slick.jpg) | 28% | 6 | 1 |
| 占空 | [逆潮雾](artifacts/crystal-first-person/fauna-Brumeview.jpg) | [凝滞](artifacts/crystal-first-person/fauna-Brume.jpg) | 34% | 3 | 2 |
| 占空 | [烬尘群](artifacts/crystal-first-person/fauna-Cinderview.jpg) | [灼肺](artifacts/crystal-first-person/fauna-Cinder.jpg) | 18% | 5 | 2.5 |
| 占空 | [髓息母](artifacts/crystal-first-person/fauna-Veilview.jpg) | [窒息](artifacts/crystal-first-person/fauna-Veil.jpg) | 26% | 4 | 4 |

HUD 列出当前生效的物种与基础数值，细线显示距离下一次伤害的剩余间隔。占漆从画面下方泛色，雾体在视野周边泛色。玩家污染抗性、无敌时间会影响实际结果。接触减速与其他移速修正相乘，合并倍率最低为 0.5。多个危险域相交时只结算减速最强的一种。

### 验证范围

- `npm run check:crystal` 核对 CSV 与生成物，加载四种 GLB 模型，检查关节和凹陷遮蔽。对六种接触分别验证一秒污染量、持续伤害、进出、共享计时、重叠和快照恢复。对三种雾体复查密度中心移动、半径变化与时间重放。覆盖 72 组选关，低档 156 重复生成，另含低档 3、中档 156 和重档 156。v1 原签名为 `f24e492d`。改动前 v2 低档 156 的部署与场景摘要仍为 `5bcd3cb32c880084`。
- 使用独立 Chrome 存储，从主菜单进入净化点，经备行页选择重污染。在开发服运行 `node tools/crystal/fauna-smoke.mjs`，默认使用 3177 端口，可通过 DEV_URL 指定开发服。浏览器脚本支持通过 PLAYWRIGHT_MODULE、CHROME_PATH 指定 Playwright 模块和 Chrome 可执行文件。六次接触均核对首击伤害、污染增长、移速倍率、音频管理器中正在播放的进入音效、HUD 各项数值和脱离清除。另一次观察中，烬尘群漂离静止玩家后，减速和提示自行解除。
- 低档 156 的实机在 (848, 400) 踏入噬光苔，完整度从 100 降至 96、92。刷新后从标题[继续](artifacts/crystal-first-person/fauna-resume.jpg)，角色位置不变，完整度仍为 92，伤害倒计时从 698 毫秒续至 567 毫秒。离开后移速修正中不再有 crystal_contact，HUD 隐藏。
- 低档种子 2 使用脚本辅助转向，W 接近裂颌猎犬，[实际交战](artifacts/crystal-first-person/fauna-hunt.jpg)时记录到前摇和恢复，玩家完整度从 100 降至 85。用空格反击，撬棍耐久从 60 降至 57，记录到 ENM_INF_01 的命中和死亡事件。
- `npm run build` 及打包版 `node tools/crystal/smoke.mjs` 通过。独立练习页显示 10 种、13 个个体，切换诊断图后再回实景，画面和 HUD 正常恢复。Vite 仍有大文件提示。未穷举全部种子、长期生存平衡或低配机帧率。音效测试核对实际播放状态，未进行听感终审。

## 渐进林缘与立体空洞（COH-E315）

2026-12-12 工作树。可用上方固定种子练习直接观察。种子 156 低污染出生时，沿正前方走向第二处金色晶芽，抬头观察近处空洞，再从左侧绕过。要看边界，可在出生后转身向林中走，直到草叶增高、雾气变浓、前进逐渐变慢。向后走即可离开。练习使用独立内存，不覆盖正式在途存档。

- 正式流程实机。Chrome 独立存储，从首页经净化点和备行页出发。测试脚本调用入口并辅助转向，以 W/S 输入移动。向西越过原先 x=72 的林缘后，向外速度从约 79 降到 52、19、9，最后降到每秒约 1 个世界像素。松键时[林缘位置](artifacts/crystal-first-person/space-edge.jpg)为 (30.76, 665.80)。刷新页面、从标题[继续](artifacts/crystal-first-person/space-resume.jpg)，位置和朝向一致。按 S 退回，速度回到约 79，转身向前走到[空洞近处](artifacts/crystal-first-person/space-walk.jpg)。
- 另一次低污染 156 从 (148, 652) 出发，脚本按实际身体支撑查询路线，用 W 行走，绕过首处空洞北侧，经 (364, 588) 前往[退路](artifacts/crystal-first-person/space-exit.jpg)。进入 (1084, 476) 周围 48 像素的触发范围，完整度为 100，按 E 得到[撤离成功](artifacts/crystal-first-person/space-extracted.jpg)。此趟没有搜取物品。
- 固定机位。主入口生成同一地图后暂停模拟，移动调试相机，核对[正面](artifacts/crystal-first-person/space-near.jpg)、[侧面](artifacts/crystal-first-person/space-side.jpg)和[高处俯看](artifacts/crystal-first-person/space-above.jpg)的同一空洞。头顶暗区与下方体积之间可见天空，碎片前后遮挡随角度变化。高处机位仅供检查，游戏角色不具备飞行能力。
- `npm run check:crystal` 覆盖 72 个选关组合。低污染 156 重复生成，低污染 3 和中、重污染 156 分别生成。每例用 20 × 20 身体逐段扫掠验证核心区到撤离点的可达性，检查空洞边线、遮挡、不可通行、水平双向及自上而下的三维射线命中。低档两张图各有 6 处，中档 10 处，重档 14 处。低档 156 比 v1 增加 5096 个地面格，原有物品、敌人、撤离点和内部空洞保持原位。改动前保存的 v1 低档 156 地图校验值为 `f24e492d`，按旧协议重放一致。
- 开发服固定种子 156 练习页的低、中、重污染三档均进入第一人称，切换总览后正常隐藏三维场景。本机这次记录的生成时间依次为 5.69、8.52、28.13 秒。同时运行了其他验证，耗时仅供参考。
- `npm run build` 和 `tools/crystal/smoke.mjs` 通过。打包版用随机种子从主菜单进入净化点，步行到入口，在备行界面出发后确认 WebGL 有效，锁定鼠标再打开行装，指针正常释放。Vite 仍提示部分打包文件超过 500 kB。抽样不覆盖全部种子、低配帧率和整局平衡。

## 林床和人形近景重制（COH-E314）

玩家看到的青绿细脉从地表延伸到污染体表面。晶片与垂丝在一侧集中生长，保留另一侧被覆盖的颌骨或眼窝。提灯照近时，矿化外壳、深缝和潮湿纤维分别响应光线。两种模型在 Blender 中按静止姿势独立烘焙凹陷处的遮蔽，每个顶点采样 28 条射线。关节运动时表面纹理随各自部位移动。攻击阶段的暖色光晕、受击和控制反馈仍读取战斗状态。

- 低污染种子 156 的[出发实机](artifacts/crystal-first-person/fibre-entry-156.jpg)与[近战实机](artifacts/crystal-first-person/fibre-encounter-156.jpg)。下方 E312 的同种子旧画面可作对照。
- 低污染种子 3 的[出发实机](artifacts/crystal-first-person/fibre-landscape.jpg)与[近战实机](artifacts/crystal-first-person/fibre-combat.jpg)。两局均从开发服主菜单进入，使用脚本辅助寻路和转向，按 W 和空格交战，均受击两次、击杀一名改写者，余 70 完整度、56 耐久。未修改角色位置、伤害或血量。
- [渗透体](artifacts/crystal-first-person/fibre-bearer-preview.jpg)与[听觉改写者](artifacts/crystal-first-person/fibre-choir-preview.jpg)是调试阶段固定机位的材质预览，使用暂停后的渲染对象摆位，单独用于检查轮廓与表面。最终版本进一步降低了拾取物亮度，调整了地平线和裂缝发光。
- 新模型为 36156 和 51962 个三角形，合计约 2.1 MiB。测试检查了所有网格的遮蔽值域和明暗分布。新增林间细枝使用单独的随机数序列，相关指纹包含装饰物的变换矩阵，不能直接与旧版指纹对比。低配帧率、全种子和人工视觉验收待核实。
- 本轮 `npm run build` 与 `npm run check:crystal` 均通过。种子 156 低污染两次指纹均为 37ec47477310dc32，中污染为 42218b397df3768f，重污染为 15d0576cd9a07780。改用低污染种子 3 后为 3bd4bdeafdef47d4。

## 唯一出发世界（COH-E313）

正式新出发的三档均只选晶化林床。选关策略测试分别使用空历史和滚动历史，各抽取 32768 次，都只有晶化林床。专项检查还覆盖 3 档、6 个种子、4 种满历史，共 72 次正式出发配方，均保留请求种子、污染档位和第一人称版本。开发服和本次打包版均从首页进入，不带查询参数，以独立浏览器存储从净化点步行到入口，成功以随机种子进入第一人称，验证指针锁定、行装与解锁。未修改旧存档的准入判定。

## 打包版入口

在 Vite 预览服务中打开生产构建，使用独立浏览器存储。按 Enter，从净化点出生处按住 A 向左走，出现「踏入裂隙」时按 E。选择低污染、整理行装、出发。测试只在这次出发时把随机数固定为 3，游戏使用正式选关逻辑选择晶化林床。已确认[打包版场景](artifacts/crystal-first-person/production.jpg)与开发服 156 的地形、搜取位置不同。角色停在原地会被接近的敌人击倒，结算带回 0。

构建后运行 `node tools/crystal/smoke.mjs` 可用随机种子验证入场、指针和行装。运行 `node tools/crystal/smoke.mjs --defeat` 可以复测主菜单、步行入场、WebGL 上下文、锁定鼠标、打开行装和解锁、阵亡及按 R 归返。本次通过。脚本用 Vite 临时启动本地预览并在结束时关闭。需要 Playwright 与 Chromium。若使用外部安装，可用环境变量 PLAYWRIGHT_MODULE 指向 Playwright 模块入口，用 CHROME_PATH 指向浏览器可执行文件。CRYSTAL_SCREENSHOT 可指定截图路径。

## 开发服正式流程的受控实测

Playwright 在新浏览器上下文打开主菜单，按 Enter 到净化点，调用该场景自身的 enterRift 打开准备界面。选择低污染，点击「整理行装」和「踏入裂隙」。没有跳过生成、加载、碰撞、伤害或结算。模拟路线读取地图碰撞与目标位置，向视角控制器输入转角，再按 W、空格和 E。没有传送、修改生命、派发击杀或直接发放奖励。

- 单击锁定后，鼠标横纵移动能改变朝向与俯仰，下一次单击进入攻击起手。一次独立试跑中搜到 1 薪柴后被击倒，结算带回 0，按 R 回到净化点。
- 低污染 156 前进搜取 1 薪柴，转动视角、暂停、刷新页面、从标题继续。恢复的水平角、俯仰角、位置和薪柴与刷新前相同。
- 接近听觉改写者，三次有效挥击，撬棍耐久从 60 变为 57，完整度剩余 85。抵达退路后按 E，结算带回 1 薪柴，击杀 1。按 R 返回净化点，三维画布已移除。
- 最后一次复测中，刷新前后位置均为 (188.68, 652)，水平角 −0.5520，俯仰角 −0.4393。受击两次后，完整度为 70，耐久为 56，63 秒撤离，仍带回 1 薪柴、击杀 1。按 R 后只有净化点场景处于活动状态，三维画布数量为 0，指针已释放。以下四张图取自这次复测。
- [出发](artifacts/crystal-first-person/entry.jpg) · [近战](artifacts/crystal-first-person/encounter.jpg) · [退路](artifacts/crystal-first-person/beacon.jpg) · [撤离结算](artifacts/crystal-first-person/result.jpg)

## 第一版生成和渲染（E312，以下为重制前记录）

训练页的三次浏览器测试均请求并取得种子 156。三档均显示 WebGL 画面，切换到地形总览时画布隐藏。下表的耗时取自页面诊断，测试期间另有构建和回归任务并行运行，不能当作独占性能基准。

| 污染档 | 薪柴 | 污染物 | 地面敌人 | 准备秒数 |
| --- | ---: | ---: | ---: | ---: |
| 低 | 13 | 4 | 2 | 13.41 |
| 中 | 10 | 6 | 3 | 17.16 |
| 重 | 9 | 7 | 4 | 44.27 |

- `npm run check:crystal` 通过。Blender 导出的两个模型分别有 3620 和 4798 个三角形。低档 156 两次指纹同为 fc67e0b3b25b7c30，改为种子 3 后为 4c7e96f21271f7e6。中、重档为 b88631f68d95da35、1f890f2fc2f8ffb2。另验配方隔离、关节、菌群及目标清单。
- `npm run check:crowbar-combat` 和 `npm run build` 通过，构建仍提示有较大的脚本分块。
- 旧表现路径的 `tools/enemy-world-pilot/check-runtime.ts` 通过，覆盖旧版地面、菌群和占空体以及视野与光照。
- 全世界目录检查在未开放的 ash-strata 低档失败。用改动前 HEAD 的源码独立运行也在此处失败，未改动该世界。
- 功能索引已刷新，共 54 项功能、313 条证据。基线指上次核对过的文件版本。npm run state:check 返回 2，与基线不一致的登记来源由 1733 增至 1759，新增 26 条均为本轮涉及的来源。另有 6 个未归属的旧工具，与改动前一致。本次未重置全库基线。

这些测试未覆盖玩家自主寻路、全种子、所有装备、长期难度、低配性能或人工视觉验收。中、重档只验证了生成与入场。
