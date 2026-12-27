# 净化点实机记录

## 2026-12-28 · 炉边起坐、慢走与跑动

两次画面刷新之间快速按下并松开 E，旧版会漏掉这次交互。现在净化点会记下按键时显示的交互对象，并在下一帧核对它是否还在身边。角色离开、切到另一个对象、游戏暂停或窗口失焦时，这次输入作废。接近座位途中短按 Esc 仍能取消。开发版测试让时钟在两次按键事件之间停止，确认下一帧角色会靠近座位、取消或站起。正式版使用浏览器的实际短按。

另在两帧之间轻点 Tab 打开存续报告，先按 E 再按 Esc 关闭报告，验证长椅没有收到旧的 E。用 Esc 暂停后，在菜单里先按 E，再按 Enter 继续游戏。赶在下一帧前按右方向键，镜头立即转动，暂停期间的 E 没有触发长椅。打开调试台前按住右方向键，在调试台里松开并按住 E，关闭后继续让 E 连发，镜头停转，角色保持站立。行走检查还对照了按 W 前后的水平位置。

在隔离浏览器里从主菜单进入净化点，运行 `node tools/qa/check-keeper-haven.mjs`，复测了中途按 Esc 取消、重新坐下、起身、行走、重载、续局和备用模型。另用每秒 30 帧推进游戏，记录 420 帧正式越肩镜头。起立时角色留在身前的落脚点，按 W 后慢走速度稳定在每秒 1.18 米，按住 Shift 加速至每秒 2.8 米，松开后回到每秒 1.18 米。

运行 `node --import tsx tools/qa/check-keeper-motion.mjs`。长椅四周按 10 厘米间隔抽取了 686 个可交互位置，分配到每秒 10 至 120 帧的六档步长，均可入座。测试覆盖五个取消或起身时机。正式骨架在本次路径中，从开始屈膝到伸膝结束，两脚最大水平偏移为 2.64 毫米。沿双肩连线测得的双肘距离峰值，慢走为 52.42 厘米，跑动为 52.46 厘米。检查使用基础服装，未穷举全部外观组合。

在每秒 30、60、120 帧下分别中断举灯观察、起步、转身和坐下。每秒 60 帧时，从举灯转为入座，灯芯单帧最大的垂直位移由 26.57 厘米降到 3.54 厘米。`node tools/haven/smoke.mjs` 从正式标题进入，依次到达六处交互点，随后沿原路回到长凳。

同一项检查还把 18 件可用武器分别挂在守灯人的背带上。原来长矛在入座时会穿过椅面约 36 厘米。现在当守灯人靠近长椅并屈膝时，长柄会顺着背带向上滑，矛尖稍向后让开兜帽。离开后武器回到原位。每秒 60 帧复测坐下、起身和半途取消，武器最低点高出木板至少 1.7 厘米，最高点不超过 2.29 米，单帧滑动最大 2.45 厘米。每九帧检查一次头罩和双手的模型顶点，与武器外轮廓至少相隔 1.2 厘米。结果来自基础服装下的骨架和模型测量。

## 2026-12-27 · 守灯人肩肘与全身比例（COH-F006、COH-F048）

[第 04 版对照与检查输出](../art/workshop/keeper-review-04/README.md)。从正式包主菜单进入净化点，复测了坐下、起身、步行、重载、续局和备用模型。工坊十个步骤及历史版本切换通过。当前工坊成品、游戏目录和正式包中的模型逐字节一致。另用游戏动作播放器从八个时刻开始坐下再起身，检查 1,680 帧，修正后未再检出右手擦进外套。逐件验证了 56 件防具的穿脱，未穷举不同装备组合的动作。

## 2026-12-27 · 守灯人站姿与披肩（COH-F006、COH-F048）

[同机位对照、实机图与测量结果](../art/workshop/keeper-review-02/README.md)。开发服务和正式包都从主菜单进入净化点，复测了坐下、起身、步行、重载和续局。另在开发服务采样 190 次，检查背罐在姿势变化时跟随胸部。工坊归档、游戏目录和正式包中的模型逐字节一致。隔离存档与工坊检查均未写入玩家进度或评审。

## 2026-12-15 · 正式包守灯人动画（COH-F006、F026、F039、COH-E364）

本地旧包内的守灯人只有七段动画。重新构建后，`dist/haven/keeper-v3.glb` 与正式源文件逐字节一致，包含新增的慢走、跑步共九段动画。通过隔离浏览器从正式包主菜单进入净化点，读取 Three.js 动画播放器的实际混合权重。按 W 后慢走权重达到 0.959，按住 Shift 后跑步权重达到 0.942，松开 Shift 后慢走回到 0.960，松开 W 后持灯待机达到 0.950，同时还在播放收步。数值取自各段过渡中的单帧。本次检查限于正式包载入和走跑切换。

## 2026-12-15 · 越肩镜头（COH-F006、F026、F039、COH-E363）

隔离浏览器从开发服务主菜单进入正式净化点，使用守灯人 V3 与正式越肩镜头。以每秒 30 帧推进游戏，记录开场、炉边坐下与起身、拖动环视、慢走、按住和松开 Shift、转向、登上东廊、横移和停步。直接采集三维场景的 390 帧画面，共 13 秒，不含界面和音频。

起身首帧的镜头位移从调整前的约 0.88 米降到约 0.08 米。垂直视野从 58° 逐渐放宽到 61°，减速后回到 58°。角色上升 2.6 米，录像中人物始终可见，头部中心距画面左边缘约为画宽的 26% 至 38%。

本次只检查这条路线上的人物姿态、配速和镜头衔接。未实测下楼、近墙遮挡、设备切换或减少动态效果，也未做全流程验收。

## 2026-12-15 · 慢走和跑步（COH-F006、F026、F039、COH-E362）

隔离浏览器从开发服务主菜单进入正式净化点。临时使用全身侧面镜头，以每秒 30 帧推进游戏并采集 200 帧。按 W 起步，第 75 帧按下左 Shift，第 129 帧松开 Shift，第 162 帧松开 W，帧号从 0 开始。按实际水平位移换算，第 45、60 帧为 1 米/秒，第 87 至 128 帧稳定跑速为 2.8 米/秒，第 140 帧已恢复为 1 米/秒，第 171 帧静止。全身取样可见慢走的双脚承重、跑步时的屈肘、后脚回收、短暂腾空与落地缓冲。

仅观察守灯人 V3 的配速、姿态与走跑衔接。没有开展交互、音频、备用模型、全关或性能验收。

## 2026-12-13 · 天海「逆海」（COH-F042、F048、COH-E346）

制作人反馈天空不够疯狂，氛围感不足。重做范围是天海与远景。第二版整关留档不变，最新天海在[第 07 步 V3](../../model-showroom.html?study=workshop&model=station&stage=exterior)。[逆海机位](../../model-showroom.html?study=tide&stage=exterior&view=undertow)可直接看动态。

[外海及仰望对照](../art/workshop/station-exterior-03/compare.jpg) · [抵达、休息及上层对照](../art/workshop/station-exterior-03/walk.jpg) · [正式构建抵达](artifacts/haven/undertow/release.png) · [背向暗日](artifacts/haven/undertow/reverse.png) · [外海暂停](artifacts/haven/undertow/sea.png) · [播放后](artifacts/haven/undertow/sea-late.png) · [脚本输出](artifacts/haven/undertow/checks.txt)

- 透视越肩，720p 档。暗日与投在水上的高光共用方向和半径。城楼、桥孔和悬索沿倾斜海岸显形，边界由实体和雾决定。泵堂下雨，悬桥吸水。出生点能看到低处暗日，坐下时日面退到画面上沿。朝南的二层机位可对照近处正立拱和远处倒拱。天空在远景保留连续色阶，未改屏幕调色与人物材质。
- 开发服务运行 `node tools/qa/check-tide-sky.mjs`，通过 `HAVEN_SHOTS` 指定输出目录。用隔离浏览器进入游戏，指定镜头角度，按 E 休息起身，按 W 经过斜阶上楼。游戏前后图的镜头角度相同，行走落点和采样时间略有差异。外海前后图同机位，均固定在第 1.2 秒。新增倒城 18,996 个三角面，189 块碎石，两个批次与天幕共用场景时间。外海画面顶部六分之一暂停时逐像素相同，恢复播放约 1.8 秒后每个颜色通道的平均绝对差约 4.10（满量程 255）。
- `node tools/haven/smoke.mjs` 以键鼠走过两层六站后回到长椅。核对接近、面板开启与退出、核心净化储藏的完整度读数和整备角色边界。未执行供奉、购买或消耗。
- `npm run build` 通过，保留大文件提示。以 `SHOWROOM_URL` 指向构建预览，执行 `tools/haven/check-workshop.mjs`、`tools/qa/check-showroom.mjs` 与 `tools/qa/check-keeper-haven.mjs`。十步共加载 50 份当期文件，四种分层、暂停、灰模和完整层登楼、返回均通过。陈列室 93 项共 300 次采样无缺失或报错。正式构建进入、休息、行走、继续和角色加载回退通过。巡览的逆海及沉城机位固定到第 1.2 秒，开发服务与构建预览截图逐字节一致。

本次仅在本机 Chrome 验证。海面采用近似反光，未测跨设备性能，氛围待制作人终审。

## 2026-12-13 · 守灯人背具（COH-F039、COH-E345）

V3 沿用了宽背包的偏移量，旧的同化纹还会横向缩放。侧后方能同时看到工具、光带和背罐之间的空隙。修复后工具卡扣连接两道束箍，青色细纹沿金属表面逐段显现。备用角色将两者固定在皮带上。

[同机位细节对照](artifacts/haven/keeper-pack/compare.png) · [原帧](artifacts/haven/keeper-pack/before.png) · [修复后](artifacts/haven/keeper-pack/side.png) · [满同化](artifacts/haven/keeper-pack/high.png) · [卸下工具](artifacts/haven/keeper-pack/unloaded.png) · [坐姿](artifacts/haven/keeper-pack/seat.png) · [转身迈步](artifacts/haven/keeper-pack/step.png) · [备用角色](artifacts/haven/keeper-pack/fallback.png)

- 在开发服务上执行 `node tools/qa/check-keeper-pack.mjs`。隔离浏览器进入正式游戏，测试脚本指定装备状态和同化值，未覆盖自然积累过程。前后两次均使用 720p 档、同化值 26、水平角 −0.93、俯仰角 −0.15，保留原图并按相同区域裁出对照图。
- 分别检查同化值 0、1、26 和 100。零时纹路隐藏，后面三档依次增长。卸下工具仍显示同化纹。满同化时，纹路顶点到背罐金属表面的最远距离为 2.39 毫米，两处卡扣到束箍的最近顶点距离均约 0.30 毫米。
- 坐下、起身、转身、行走共采样 222 帧。跟踪 164 个随骨骼运动的金属顶点，相对挂点位移小于 0.01 毫米。柄尾最低约 0.600 米，椅面高 0.460 米。仅覆盖本次动作与机位，视觉待人评。
- `npm run build` 通过，保留现有大文件警告。对构建产物执行 `tools/qa/check-keeper-haven.mjs` 和 `tools/qa/check-showroom.mjs`，进入、休息、行走、继续、异常资源回退通过。陈列室 93 个条目，300 次采样无缺失或报错。

## 2026-12-13 · 潮钟泵堂第二版

制作人指出初版精细但过于整齐，有游乐园感。该反馈已在工坊第 10 步初版登记为「需修改」。第二版从场景整体调整明暗、造型和动作，实景对照使用相同机位。原画和初版可回看。**第二版视觉与操作感受待人评审。**

[初版与第二版对照](../art/workshop/station-review-02/compare.jpg) · [氛围修订稿](../art/workshop/station-concept-02/direction.jpg) · [正式构建抵达](artifacts/haven/tide-house-v2/release.png) · [正式构建坐下](artifacts/haven/tide-house-v2/rest.png) · [外海](../art/workshop/station-exterior-02/sea-air.png) · [东廊](../art/workshop/station-districts-02/east.png) · [裂隙](../art/workshop/station-districts-02/rift.png)

### COH-E342　正式流程与机械运动

- 本机独立 Chrome 档案经主菜单进入正式净化点，开发服务只读场景位置。用鼠标和键盘操作，不写入角色位置。[首次](artifacts/haven/tide-house-v2/journey.txt)与[第二次](artifacts/haven/tide-house-v2/repeat.txt)均完成坐下起身、续档、[登阶](../art/workshop/station-routes-02/ramp.jpg)、[储藏](../art/workshop/station-review-02/storage-panel.jpg)、[蜕变](../art/workshop/station-review-02/growth-panel.jpg)、下楼、[核心](../art/workshop/station-review-02/core-panel.jpg)、[净化](../art/workshop/station-review-02/purifier-panel.jpg)、[供奉](../art/workshop/station-review-02/offering-panel.jpg)、[出击整备](../art/workshop/station-review-02/rift-panel.jpg)、[回到长椅](../art/workshop/station-routes-02/return.jpg)。逐站按 E 开启、检查交互目标、Esc 关闭。脚本为 `tools/haven/smoke.mjs`。
- `npm run build` 通过，Vite 提示部分打包文件超过 500 kB。预览构建包时，`check-keeper-haven.mjs` 验证 V3、环绕、移动、坐姿、继续及资源失败时的备用人物。`check-game-display.mjs` 经裂隙出击至晶化林床，在两场景切换 240p、360p、480p、720p 并验证设置留存。
- `tools/haven/check-machinery.mjs` 以 60 Hz 采样 3720 帧，泵轮转过一周，活塞行程约 0.955 米。核对曲柄销与连杆两端、行程上下限，测试五台装置的亮度变化和脉冲位置、消退。裂隙距离地面不超过 7 厘米和下方的 2099 个顶点均未越出开口。该检查只验证顶点与机构关系。
- `layout.mjs --check`、`motion.ts`、`check-movement.ts`、`check-interaction.ts`、`npm run check:haven-narration` 通过。脚本覆盖 2261 条楼梯采样线的双向通行、接近范围、遮挡、层高与旁白。见[检查输出](artifacts/haven/tide-house-v2/checks.txt)。

### COH-E343　建模工坊与陈列室

[第二版归档](artifacts/haven/tide-house-v2/archive.jpg) · [整关巡览](artifacts/haven/tide-house-v2/overview.jpg) · [灰模上层](artifacts/haven/tide-house-v2/mass.jpg) · [成品上层](artifacts/haven/tide-house-v2/full.jpg) · [总平面](../art/workshop/station-layout-02/plan.png) · [步行动线](../art/workshop/station-routes-02/route.png)

构建包通过 `tools/haven/check-workshop.mjs` 和 `tools/qa/check-showroom.mjs`。在十个阶段检查两版入口，逐项加载第二版 48 个文件，检查初版反馈、旧泵站参考、四种分层、暂停、返回、灰模和成品各走上东廊一次。陈列室 93 项共 300 次显示，无空项或控制台错误。风雨改由整关统一生成后，固定在 1.2 秒复拍全景、步行、双闸、东廊、沉城和建筑层全景，六张与归档逐字节一致。

巡览使用样例装置状态和固定机位，正式游戏另有玩家手灯、交互读数与独立镜头。地面积水与海面为近似反射。以上自动检查不覆盖付费修复、供奉消耗、蜕变购买、长期平衡、跨机型性能或视觉终审。

## 2026-12-13 · 潮钟泵堂初版记录

本段仅记录 COH-E340 和 COH-E341。初版氛围已收到修改意见。本机自动检查使用独立 Chrome 档案。图中的帧率采样只说明本次运行情况，未经长时间或多机型测试。

### 工坊和构建

[原画](../art/workshop/station-concept-01/tidehouse.png)　[总平面](../art/workshop/station-layout-01/plan.png)　[路线图](../art/workshop/station-routes-01/route.png)　[工坊归档](artifacts/haven/tide-house/archive.jpg)　[灰模上层](artifacts/haven/tide-house/mass.jpg)　[全景](artifacts/haven/tide-house/overview.jpg)　[正式构建的抵达镜头](artifacts/haven/tide-house/release.png)

- `npm run build` 完成 TypeScript 与 Vite 构建。Vite 报告部分产物超过 500 kB。静态包的陈列室检查覆盖 93 项、300 次显示，未发现空白模型或浏览器错误。既有工坊的分组、骨骼和动作、版本、评审及写入限制也通过隔离回归。
- 对静态包运行 `node tools/haven/check-workshop.mjs`。逐一打开 10 个阶段的 43 个文件，核对重建前版本、动态暂停、四种分层和返回链接。分别在灰模和完整场景用 V3 从出生点操控上楼。
- `node tools/qa/check-keeper-haven.mjs` 对静态包验证默认 V3、转身、拉远、坐下起身、移动、继续和无效资源回退。`node tools/qa/check-game-display.mjs` 从主菜单进入，在泵堂经裂隙实际出击至晶化林床，检查两场景 240p、360p、480p、720p 和保存的设置。
- 完整场景单独使用巡览机位、样例装置状态和当前游戏的光照及像素处理。湿石与海面使用着色器近似反射。归档第 10 步的前两项取自巡览，其余是游戏画面。六站特写在推荐操作点检查面板，下面另列连续走访的独立证据。历史截图来自 COH-E339，源版本为 `e7f90ee2` 的 `station.ts` 和 `drowned-city.ts`。未把历史评价移给新关卡。

### 从出生点连续走访

`node tools/haven/smoke.mjs` 从本机开发服务的普通主菜单进入，先验证长椅、环绕和继续存档。重新进入后用鼠标和键盘控制守灯人，无坐标写入或换层指令。测试通过开发环境的只读场景查询取得目标和实际位置。每站都按 E 打开、检查相机目标、用 Esc 关闭。核心、储藏、净化器另查名称与完整度。没有执行付费修复、供奉消耗、蜕变购买或全程结算。

[抵达](artifacts/haven/tide-house/arrival.jpg) → [石阶](artifacts/haven/tide-house/ramp.jpg) → [上层](artifacts/haven/tide-house/gallery.jpg) → [储藏](artifacts/haven/tide-house/storage-panel.jpg) → [蜕变](artifacts/haven/tide-house/growth-panel.jpg) → 下楼 → [核心](artifacts/haven/tide-house/core-panel.jpg) → [净化](artifacts/haven/tide-house/purifier-panel.jpg) → [供奉](artifacts/haven/tide-house/offering-panel.jpg) → [裂隙整备](artifacts/haven/tide-house/rift-panel.jpg) → [返回炉边](artifacts/haven/tide-house/return.jpg)。[运行记录](artifacts/haven/tide-house/journey.txt)包含位置与操作目标。

### 导航和操作范围

- `node --import tsx tools/haven/motion.ts` 按 1 毫米间隔取 2,261 条横向位置，逐帧核对上下楼、两侧极值、中线、长帧和 17 次侧向碰撞。另用正式移动函数完成 59.4 米往返。第 04 步图纸用的是这条模拟路线的 828 个采样点，和上面的鼠标键盘路线顺序不同。
- `node --import tsx tools/last-light/check-movement.ts` 和 `node --import tsx tools/last-light/check-interaction.ts` 各通过 10 组。覆盖裂口、上下层凹口、斜向滑行、后侧阻挡、操作边距离和目标切换。温室改为圆形底座后，实测矩形操作边会使斜向贴近者失去交互。现在用前半圆真实弧距，检验 1,371 个有效距离和两侧 45° 连续接近。另拒绝 933 个背面点、18 个超距点和 7 个受楼梯缺口阻挡的点。
- 复测修正过两处取景和测试问题。净化器帆棚扩大后遮住读数所需空间，已拉远并抬高该装置取景。供奉台原测试的停车容差可能让角色停在范围外，现把接近目标放在操作区内侧，游戏的 1.4 米距离保持不变。

### 可编辑源与复现

修改 `data/tide-house-floors.csv` 的有序轮廓与端点标记，或 `data/tide-house.csv` 的操作方向和碰撞体。运行 `node tools/haven/layout.mjs`，用 `--check` 验证生成结果。美术几何、材质、灯光与动画分布在 [haven](../../src/systems/haven) 下的 `station.ts`、`tide-*.ts`、`drowned-city.ts`。保留主层和上层的边段顺序，改变顶点数量时需同步检查护栏和工棚分段。

在项目根目录运行浏览器脚本。测试环境可用 `PLAYWRIGHT_MODULE` 与 `CHROME_PATH` 指向外部安装。通过 `SHOWROOM_URL` 指定巡览、陈列室或守灯人测试服务，通过 `DEV_URL` 指定完整走访或画面设置测试服务。完整走访需要开发模式。命令 `TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/haven/capture.mjs <新目录>` 输出可旋转灰模和固定时刻的巡览图。同样的环境下运行 `node --import tsx tools/haven/plan.mjs <新目录>` 生成图纸，运行 `node --import tsx tools/haven/check-machinery.mjs` 检查机械和裂口。上述两条命令均使用 `TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json`。归档产出与用户评审分开保存，后续修改请另存新版本。

---

以下为旧版泵站记录，适用当时的几何和角色版本。

## 2026-12-13 · 守灯人 V3 正式接入

COH-E339。运行 `npm run build`，通过 HTTP 提供 dist 目录。使用独立 Chrome 环境，从不带查询参数的[游戏主菜单](../../index.html)开始。窗口为 1152 × 768，场景为 1080 × 720。

- [首次进入](artifacts/haven/keeper-v3/haven.png)、[旋转视角](artifacts/haven/keeper-v3/front.png)、[炉边坐下](artifacts/haven/keeper-v3/rest.png)。按 E 起身后可以移动。
- [刷新后继续](artifacts/haven/keeper-v3/resume.png)仍使用 V3。将浏览器收到的 GLB 响应临时替换为无效数据，再次读档时显示[备用角色](artifacts/haven/keeper-v3/fallback.png)。本机文件保持原状。
- 复测用例见 [check-keeper-haven.mjs](../../tools/qa/check-keeper-haven.mjs)。正式资源与工坊第 10 步 GLB 及构建输出逐字节一致。只验证了新局、继续、移动、休息和载入失败回退，未覆盖所有装备组合及长期帧率。

## 切换 V3 之前的场景记录

2026-12-12 工作树，COH-E320。正式入口为项目根页。Chrome 使用隔离配置，窗口 1152×768，游戏逻辑画面 960×640。所有图片均为完整浏览器截图。

## 操作与画面

| 场景 | 检查方式 |
| --- | --- |
| [初次抵达](artifacts/haven/arrival.jpg) | 从主菜单按 Enter，检查越肩构图、披肩、背具、地坪、坡道和暗日。浏览器没有请求旧净化点图层。 |
| [呼吸面罩](artifacts/haven/mask.jpg) | 原地拖动鼠标绕到正面。按方向键转回，再按 W，核对移动方向。 |
| [炉边](artifacts/haven/hearth.jpg) | 在出生点按 E 坐下，再按 E 起身，核对提示与角色姿势。 |
| [西坡](artifacts/haven/ramp.jpg) · [上层](artifacts/haven/gallery.jpg) · [回望沉城](artifacts/haven/tide.jpg) | 刷新后从主菜单继续。鼠标转向，按 W 从出生点走上西坡到达二层，再拉远转身。 |
| [核心](artifacts/haven/core-panel.jpg) · [储藏](artifacts/haven/storage-panel.jpg) · [净化器](artifacts/haven/purifier-panel.jpg) | 定位到正式操作边，按 E 查看名称、完整度和投入面板。检查 Esc 关闭。 |
| [供奉](artifacts/haven/offering-panel.jpg) · [培养藏](artifacts/haven/growth-panel.jpg) · [整备](artifacts/haven/rift-panel.jpg) | 检查交互目标与镜头联动，核对整备人物在相机前方且位于左侧。 |

## 复现

- 开启开发服务，运行 `node tools/haven/smoke.mjs`。可通过 `DEV_URL`、`PLAYWRIGHT_MODULE`、`CHROME_PATH` 和 `HAVEN_SHOTS` 指定地址、依赖、浏览器及截图目录。默认访问 3177 端口。脚本确认创建了 coh-save-v1，刷新后记录仍存在且没有待重试写入。六站矩阵单独使用合法脚点和指定朝向，交互仍由场景处理。没有逐站从出生点步行，也没有对原存档做压力测试。
- `node --import tsx tools/haven/motion.ts` 验证 30 组视角与方向组合、对角限速、西坡上下行。旧场地的 `tools/last-light/check-movement.ts` 10 项和 `check-interaction.ts` 8 项检查通过，覆盖原有脚底碰撞、站位和七处操作资格。
- 本次角色模型统计包含背具、装备和按状态显示的部件。面数仅作复杂度记录。未做跨显卡或低配机验证。需要 WebGL 2 和半浮点渲染支持。镜头贴紧障碍时会暂时隐藏遮住视野的人物。没有对所有位置的穿插、同化变化及人眼观感作保证。

## 构建与归返

`npm run build` 通过，Vite 提示主包超过 500 kB。构建后在隔离的生产预览中运行 `node tools/crystal/smoke.mjs --defeat`，确认主菜单进入、出生点向左行走、E 打开整备、选择低污染并出发。固定种子 3 的晶化林床成功创建 WebGL 画面，鼠标锁定与背包切换正常。阵亡后按 R，裂隙画布移除，净化点显示归来报告。测试未覆盖主动撤离分支。

本轮浏览器测试统计人物层共 200,744 个三角面，包含按状态显隐的部件。主菜单、继续记录、炉边和上楼均使用隔离档实际输入。两层之间的连续行走样本在坡道中段高约 1.34 米，到达上层高 2.60 米。整备人物投影在逻辑画面横向约 75 至 260 像素，纵向约 106 至 568 像素。六处操作均可打开与关闭，三处具备完整度的设备均通过名称及读数可见性检查。
