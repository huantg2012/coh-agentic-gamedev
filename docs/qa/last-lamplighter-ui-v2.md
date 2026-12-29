# Last Lamplighter 第二版界面实机记录

2026 年 12 月 16 日。从游戏首页可以直接开始或继续，`launcher.html` 也已更新。这里收录了 66 张游戏画面，可以打开[实机截图目录](artifacts/last-lamplighter-ui-v2/)或对照[交互效果稿](../art/last-lamplighter-ui-v2/README.md)。效果稿单独保留，运行游戏无需读取评审文件。

| 主菜单 | 潮钟泵堂 |
| --- | --- |
| ![继续游戏](artifacts/last-lamplighter-ui-v2/title.webp) | ![炉边的常驻信息](artifacts/last-lamplighter-ui-v2/haven.webp) |
| 晶化林床 | 退潮螺面试戴 |
| ![探索](artifacts/last-lamplighter-ui-v2/forest.webp) | ![试装前后](artifacts/last-lamplighter-ui-v2/trial.webp) |

## 如何读这份记录

- **实机**指从游戏入口进入场景，用键盘或鼠标操作并观察实际界面。检查使用独立的 Chromium 浏览器环境。部分路线通过项目检查入口定位到装置、资源点或出口。翻找、拾取、撤离和返回仍由游戏处理。
- **受控**指在隔离场景里准备指定库存、同化值、战斗读数或错误条件，再由游戏界面显示。有些截图在单帧停住以便观察过场和受击。截图只转换了存储格式。检查没有读取或覆盖玩家的正式存档。
- **组件**指在浏览器中调用正式界面组件并检查读数、布局或按键。**代码**指核对入口与实现。每行的验证只涵盖列出的操作，未逐一触发所有历史记录或随机事件。
- 玩家看到的主色是灰白和海绿。锈红表示危险、损失或需要确认的动作。标题原画、灯焰、装备模型和材质保留原有光色。字号跟随游戏画布缩放，改变场景渲染分辨率不改界面的逻辑尺寸。

## 45 组入口与状态

### 启动、记录与场景交接

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 01 | 启动器 | 实机 | [启动器](artifacts/last-lamplighter-ui-v2/launcher.webp)把进入正式游戏放在首位，三处工具入口在下方。此处和标题页只显示英文游戏名。 |
| 02 | 启动载入 | 实机、受控 | [进度条](artifacts/last-lamplighter-ui-v2/boot.webp)随资源载入推进，等待模型和标题原画时继续显示阶段提示。暂缓请求检查中间帧。另在打包版拦截标题原画，[加载失败](artifacts/last-lamplighter-ui-v2/missing.webp)时焦点落在重新载入。恢复请求后按 Enter 回到菜单，未新建存档。 |
| 03 | 主菜单 | 实机 | [继续游戏](artifacts/last-lamplighter-ui-v2/title.webp)选中时显示潮数、潮相、出击次数和稳定度。[无存档的标题页](artifacts/last-lamplighter-ui-v2/intro.webp)只列出新游戏和画面设置。 |
| 04 | 替换记录 | 实机、受控 | [标题页](artifacts/last-lamplighter-ui-v2/keep.webp)和[泵堂确认页](artifacts/last-lamplighter-ui-v2/overwrite.webp)都说明清除范围，默认保留记录。[记录损坏](artifacts/last-lamplighter-ui-v2/damaged.webp)时可以主动确认替换。[无法访问存储](artifacts/last-lamplighter-ui-v2/denied.webp)时禁止新建。 |
| 05 | 载入与旧局恢复 | 实机、受控 | 已有记录可以从标题继续。[载入中](artifacts/last-lamplighter-ui-v2/loading.webp)可以取消。[在途记录无法恢复](artifacts/last-lamplighter-ui-v2/recovery.webp)时说明放弃后果，默认保留。取消后比对原记录，逐字节相同。 |
| 06 | 画面设置 | 实机 | [画面设置](artifacts/last-lamplighter-ui-v2/settings.webp)列出 720p、480p、360p、240p。标题和暂停页共用选项，无法持久保存时显示仅本次有效。 |
| 07 | 进场与操作交接 | 实机 | 标题淡出后进入泵堂。场景绘制第一帧后，玩家可以操作角色，取消生成返回可操作的泵堂。 |

### 潮钟泵堂

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 08 | 在场信息 | 实机、组件 | [泵堂常驻信息](artifacts/last-lamplighter-ui-v2/haven.webp)分置下方两角。13 组预告读数覆盖目标与强度分别未知、部分辨明和精确显示。 |
| 09 | 移动与靠近 | 实机 | 接近时显示当前动作。[宽屏下的裂隙入口](artifacts/last-lamplighter-ui-v2/gate.webp)显示出击次数与预计冲击。 |
| 10 | 炉边与自语 | 实机 | [炉边](artifacts/last-lamplighter-ui-v2/fireside.webp)保留守灯人的自语、潮相、薪柴和起身提示。 |
| 11 | 装置标识 | 实机 | [核心](artifacts/last-lamplighter-ui-v2/core.webp)与[净化器](artifacts/last-lamplighter-ui-v2/purifier.webp)的标识按镜头投影放在装置旁或下方，避免挡住装置主体。 |
| 12 | 薪柴投入 | 受控 | 三台装置使用实际储备与修复公式。[储藏柜](artifacts/last-lamplighter-ui-v2/storage.webp)分别显示小、中、大份的取整效果，并提示下一次收益变化需要投入多少薪柴。 |
| 13 | 投入的例外 | 受控、代码 | 检查零投入、五份调整和收益未跨档。满值、额外修复、写入失败与提交中的禁用逻辑按代码核对。 |
| 14 | 供奉 | 实机、受控 | [空台](artifacts/last-lamplighter-ui-v2/offering.webp)、[供奉候选](artifacts/last-lamplighter-ui-v2/vow.webp)、[满槽](artifacts/last-lamplighter-ui-v2/full.webp)。装满四槽后取下一件，核对容量回到 3/4。未鉴定的物件不会提前显示成熟后的名称和能力。 |
| 15 | 培养藏 · 蜕变 | 受控、组件 | [蜕变](artifacts/last-lamplighter-ui-v2/growth.webp)可比较本级与下级的效果、门槛和消耗。检查首次刻入后候选与已刻入列表的变化。 |
| 16 | 培养藏 · 疗愈 | 受控 | [疗愈预览](artifacts/last-lamplighter-ui-v2/heal.webp)从 37.2% 到 22.2%，同时列出周期、冲击、净化器要求及失去部分适应的代价。 |
| 17 | 存续报告 | 实机、组件 | Tab 开合，方括号切页。[核心](artifacts/last-lamplighter-ui-v2/ledger.webp)、[储藏柜](artifacts/last-lamplighter-ui-v2/cabinet.webp)、[净化器](artifacts/last-lamplighter-ui-v2/distiller.webp)有各自的立面图。[潮汐页](artifacts/last-lamplighter-ui-v2/tide.webp)另有曲线、预告和稳定度。用加长的内容检查 Shift 加上下键和翻页键，右页滚动时左边保持选中，换装置后回到页首。 |
| 18 | 库存与发现 | 受控 | [库存](artifacts/last-lamplighter-ui-v2/catalog.webp)可筛选与排序，[已见物件](artifacts/last-lamplighter-ui-v2/known.webp)单独说明发现记录和实际持有的区别。 |
| 19 | 物件检视 | 实机、受控 | 按物件种类显示耐久、抗性、视距、供奉进度或使用次数。翻阅物件详情时保留左侧位置。 |
| 20 | 库存操作 | 受控 | 待供奉物有前往供奉台的入口。短按并松开永久丢弃后，等待超过长按时限，核对隔离库存数量不变。 |

### 裂隙入口与备行

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 21 | 污染选择 | 实机 | 用方向键切换[低污染](artifacts/last-lamplighter-ui-v2/low.webp)、[中污染](artifacts/last-lamplighter-ui-v2/medium.webp)、[重度污染](artifacts/last-lamplighter-ui-v2/severe.webp)。版画、准备建议和深处资源同步变化，行前只显示能够确定的污染等级。 |
| 22 | 行装和模型 | 实机、受控 | [初始装备](artifacts/last-lamplighter-ui-v2/kit.webp)使用当前守灯人模型。可切换部位、拖动转身、按 V [近看](artifacts/last-lamplighter-ui-v2/mask.webp)。[挂饰空位](artifacts/last-lamplighter-ui-v2/charm.webp)说明解锁方式。 |
| 23 | 试装与装配 | 受控 | [退潮螺面](artifacts/last-lamplighter-ui-v2/trial.webp)预览抗污 13% → 24%、视距 14% → 9%、负重 6.4 → 6.8。Enter 确认，切至[防护服页](artifacts/last-lamplighter-ui-v2/coat.webp)核对装配后读数。 |
| 24 | 出发确认 | 实机、代码 | 试装未提交时明确提示按现有装配出发。正常从行装页出发，保留 Shift + Enter。缺少必要装备、超重和提交中的限制沿用游戏判断。 |
| 25 | 临行和切换 | 实机 | [临行](artifacts/last-lamplighter-ui-v2/preparing.webp)跟随实际准备阶段。Esc 取消前后的存档字节一致。一次生成达到原有 60 秒超时后返回泵堂，后续再次进入成功。 |

### 裂隙

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 26 | 第一人称视野 | 实机 | [晶化林床](artifacts/last-lamplighter-ui-v2/forest.webp)和[余烬脊](artifacts/last-lamplighter-ui-v2/ash.webp)使用同一套边缘信息。初入提示在锁定鼠标后收起，准星和翻找进度共享画面中心。 |
| 27 | 生存状态 | 实机、受控、组件 | [完整度降至 25](artifacts/last-lamplighter-ui-v2/wounded.webp)后，暂停场景绘制，在同一帧[叠加测试读数](artifacts/last-lamplighter-ui-v2/critical.webp)，核对满污染、重载、同化与装备。完整度跌入危急区时增加文字和颜色提示。零同化收起，打开背包仍可查看。同化变化随提交刷新，旧局混乱值 150 仍有溢出表现。 |
| 28 | 随身与装备 | 实机、受控 | [负重和在手装备](artifacts/last-lamplighter-ui-v2/burden.webp)显示当前与上限。检查负重变色、主动位、被动位、耐久和空位隐藏。 |
| 29 | 地图与方向 | 实机、代码 | 从“退路未见”到“退路已记”，核对朝向和已见区域。屏外方位和深渊旧影的显示条件按代码核对。 |
| 30 | 感知与受击 | 实机、受控、代码 | 用检查入口安排站位。按空格[挥击](artifacts/last-lamplighter-ui-v2/swing.webp)，敌人[追击并反击](artifacts/last-lamplighter-ui-v2/melee.webp)后，完整度 100 → 85、耐久 60 → 59。锁定和受击方向出现在左前方，中心保留准星。怀疑、搜索和多源合并按代码核对。 |
| 31 | 场地危险 | 受控 | [占漆](artifacts/last-lamplighter-ui-v2/paint.webp)与[占空](artifacts/last-lamplighter-ui-v2/danger.webp)取用场地数据，显示来源、异常、减速、每秒伤害和污染增量。 |
| 32 | 工具与残留 | 受控、代码 | 检查两个主动位、一个被动位、抗污数值和剩余时间同时出现，旧局专用的工具预览只核对代码。 |
| 33 | 遭遇与独白 | 代码 | 遭遇、观察、阈值提示在现有事件和冷却条件下出现，翻找、背包和结算时让位。没有逐条触发全部随机文本。 |
| 34 | 拾取与翻找 | 实机 | 长按 E [翻找](artifacts/last-lamplighter-ui-v2/search.webp)，得到 1 份薪柴和绗帆防护服。[收获通知](artifacts/last-lamplighter-ui-v2/loot.webp)分行显示。物件放回地面后可以按 E [重新拾取](artifacts/last-lamplighter-ui-v2/pickup.webp)。 |
| 35 | 裂隙背包 | 实机、组件 | [背包](artifacts/last-lamplighter-ui-v2/burden.webp)明确世界继续运行。已装配物件只读。[排序](artifacts/last-lamplighter-ui-v2/sort.webp)可用键鼠，第一次按 Esc 只关选项。刷新同化时保留选中项和滚动位置。 |
| 36 | 交换与容量 | 实机、组件 | [附近与本趟拾获](artifacts/last-lamplighter-ui-v2/exchange.webp)显示拿取和放下的重量。实机从 3 预览至 4.5，取消后仍为 3。组件检查 4.5 → 5.7 超限，标记放下后变为 4.2。 |
| 37 | 撤离 | 实机 | 用检查入口定位到出口，见[撤离提示](artifacts/last-lamplighter-ui-v2/exit.webp)后按 E。结算中的物件和薪柴与翻找所得一致，按 R 返回。 |

### 结算、暂停与例外

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 38 | 本趟结果 | 实机、受控 | [撤离](artifacts/last-lamplighter-ui-v2/return.webp)、[放弃](artifacts/last-lamplighter-ui-v2/lost.webp)、[阵亡](artifacts/last-lamplighter-ui-v2/death.webp)分别显示结果，均已返回净化点。阵亡画面取自敌人追击并击倒守灯人的实机过程。另用受控场地伤害与长清单检查返回、翻页和固定返回键。 |
| 39 | 归程与冲击 | 实机、受控 | [首次归来](artifacts/last-lamplighter-ui-v2/exempt.webp)三台装置均为 70/100，不出现红色损伤动画。[普通冲击](artifacts/last-lamplighter-ui-v2/impact.webp)和[疗愈周期](artifacts/last-lamplighter-ui-v2/cycle.webp)用受控结算数据检查。 |
| 40 | 揭晓与里程碑 | 受控 | [供奉变化](artifacts/last-lamplighter-ui-v2/reveal.webp)核对成熟、收存和四槽排列。[翻到页尾](artifacts/last-lamplighter-ui-v2/forecast.webp)查看供奉作用、预告对照、潮汐和稳定度。 |
| 41 | 暂停与失焦 | 实机、受控 | [泵堂暂停](artifacts/last-lamplighter-ui-v2/pause.webp)和[裂隙暂停](artifacts/last-lamplighter-ui-v2/paused.webp)各有对应操作。[放弃本趟](artifacts/last-lamplighter-ui-v2/abandon.webp)默认保留，Enter 验证返回。标题的失焦检查使用浏览器事件。 |
| 42 | 保存阻塞 | 受控 | [泵堂重试](artifacts/last-lamplighter-ui-v2/retry.webp)和[裂隙结算重试](artifacts/last-lamplighter-ui-v2/retryrift.webp)会保持可操作。测试触发重试界面并检查按钮回调，未破坏真实存档。 |
| 43 | 通知与共用行为 | 实机、组件 | 检查短讯队列、禁用、按键连发、空态、减少动态效果和长页翻阅。长列表在列内滚动，关闭及确认操作留在可见区域。 |

### 工具与历史边界

| 序号 | 入口 | 验证 | 操作与观察 |
| --- | --- | --- | --- |
| 44 | 工具出口 | 实机、代码 | 启动器保留模型陈列室、建模工坊、武器动作工坊和装备系统。工具内部、开发者诊断和评审页不纳入正式游玩界面。 |
| 45 | 历史入口 | 代码 | 移除没有正式打开路径的旧行装面板、装置标识条及旧样式，清理对应的查询与关闭调用。可继续旧局的路径仍保留。 |

## 复查范围

- 开发版用正式场景检查实机画面。主要截图为 1440 × 960，另检查了 1152 × 768、1264 × 1000 与 834 × 469。为便于捕捉特定阶段，部分检查限制了测试浏览器绘制频率或在截图时暂时停帧。没有调整游戏的场景质量设置。
- [裂隙 HUD 与背包组件检查](../../tools/qa/check-rift-hud-polish.mjs)、[同化实景检查](../../tools/qa/capture-assimilation-hud-correction.mjs)、[预告读数](../../tools/qa/check-forecast-hud.mjs)和[启动及重试检查](../../tools/qa/check-field-ui.mjs)的 `edges` 路径均已通过。
- 运行 `npm run build` 并将产物输出到独立临时目录。构建通过，Vite 提示部分分包超过 500 kB。[打包版根入口检查](../../tools/qa/check-opening-production.mjs)的 14 项检查全部通过，覆盖动态标题、失焦、减少动态效果、新建、继续、覆盖和中断恢复。游戏未请求评审目录内的资源。
- 该版内置中文文案，游戏先读取玩家已保存的语言偏好，再看页面指定的语言，最后才根据浏览器判断。此轮没有补齐全游戏英文翻译。未做跨设备性能测试、全量历史存档迁移或无关玩法回归。
