# 余烬脊「倒灰窑场」实机记录

2026-12-15　[整关工坊](../../model-showroom.html?study=workshop&model=kilns&stage=review) · [无存档漫游](../../model-showroom.html?study=kilns&grade=severe&view=grove) · [原画](../../tools/cinder/references.md) · [制作与复核命令](../../tools/cinder/README.md)

## 从游戏入口看

[发行版落点](artifacts/cinder-ridge/release-entry.jpg) · [索道下的灰流](artifacts/cinder-ridge/release-view.jpg) · [加载记录](artifacts/cinder-ridge/release.json)

在生产构建中，从主菜单走到净化点裂隙入口，选择污染档，整理行装后出发。三次各用新的隔离浏览器环境，没有在地址里指定世界或种子，也没有覆盖随机数。中污染和[重污染](artifacts/cinder-ridge/release-severe.jpg)抽到余烬脊，低污染抽到[晶化林床](artifacts/cinder-ridge/release-forest.jpg)。进场提示均使用世界正式名称。三次都只加载了所在世界的三份生物模型，以及共享的守灯人双臂与提灯。

[26.5 秒窑场漫游](artifacts/cinder-ridge/kilns.mp4)来自发行包的模型陈列室。前四个镜头取自低污染，后六个取自重污染。巡览按每秒 24 帧推进现场渲染，共 636 帧，分辨率 1080 × 720，无声。相机绕选定对象移动。漫游会展示完整的生物模型和陈设，不触发交战，也不代表战斗中的可见距离。

## 走完一次出发

在开发环境用 `?rift=cinder-ridge&seed=92` 固定对照样本。每个档位使用新的临时浏览器存档。从主菜单进入净化点，用键盘走到裂隙入口。进入后依次中断翻找、完成翻找、刷新、续玩、步行至回风钟、撤离结算、返回净化点。脚本读取实时坐标和地面支撑来决定按键或转向，全程没有更改角色位置、库存和战斗状态。

| 污染档 | 空洞 | 翻找点 | 物种 | 撤离时完整度 | 撤离时污染 | 带回薪柴 | 现场记录 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 低 | 8 | 16 | 5 | 91 | 22.96 | 1 | [步行](artifacts/cinder-ridge/low/walk.json) · [路线图](../art/workshop/kilns-routes-01/low.png) · [结算](artifacts/cinder-ridge/low/settled.jpg) |
| 中 | 10 | 17 | 8 | 82 | 34.10 | 1 | [步行](artifacts/cinder-ridge/medium/walk.json) · [路线图](../art/workshop/kilns-routes-01/medium.png) · [结算](artifacts/cinder-ridge/medium/settled.jpg) |
| 重 | 16 | 16 | 10 | 92 | 56.23 | 1 | [步行](artifacts/cinder-ridge/severe/walk.json) · [路线图](../art/workshop/kilns-routes-01/severe.png) · [结算](../art/workshop/kilns-review-01/severe-settled.jpg) |

[翻找前](../art/workshop/kilns-review-01/low-deposit.jpg) · [伸手](../art/workshop/kilns-review-01/severe-reach.jpg) · [取空后](../art/workshop/kilns-review-01/low-spent.jpg) · [续玩后](../art/workshop/kilns-review-01/low-resumed.jpg) · [遇见熔蜡瘤](../art/workshop/kilns-review-01/medium-trail-0.jpg) · [钟下的司风者](../art/workshop/kilns-review-01/severe-trail-2.jpg) · [回风钟](../art/workshop/kilns-review-01/severe-exit.jpg)

三次续玩时的位置、朝向、俯仰角、携带量和瓷巢取空状态均保留。表中数量只描述这个种子。路线图由角色碰撞体沿地表逐段扫过得出，步行记录另存实际输入后的采样点。

## 生物和动作

[负窑人靠近](artifacts/cinder-ridge/Bearer-001.jpg) · [近身](artifacts/cinder-ridge/Bearer-023.jpg) · [动作记录](artifacts/cinder-ridge/Bearer.json)

[司风者靠近](artifacts/cinder-ridge/Choir-002.jpg) · [出手](artifacts/cinder-ridge/Choir-048.jpg) · [动作记录](artifacts/cinder-ridge/Choir.json)

这两组近身检查使用单独的重污染临时存档。测试把守灯人放在目标附近的可站立位置，保留敌人的实际感知、追逐和攻击。两名窑工均出现待机、蓄势、出手和收势。另以正式模型离线抽查两名窑工、掘灰獾、瓷腹蠹的六种状态，每种 120 帧，共 2880 帧。[落足记录](artifacts/cinder-ridge/feet.json)保留各阶段最低点和最差帧。

## 数据和兼容性

- `npm run check:cinder` 检查三档成品、空洞接地线、视线高度的遮挡边界、灰粒起点、外围陈设、瓷巢取空与打断、分档绑定和落足。三档地图签名分别是 `d22250ba`、`0a82ae82`、`5004fd1d`。
- 使用改动前版本 `48fcc08ca` 提取的[旧余烬脊配方](../../tools/cinder/fixtures/pre-kilns.json)重建旧局。中污染种子 92 仍得到原签名 `0793ed09`，沿用旧视角。没有拿玩家存档做迁移测试。
- 另外用 17、20261215、1780932364 和 4294967295 各生成三档，12 份地图均完成生成。这些样本用于观察颗粒地貌的跨度变化，没有逐张实走。
- [选关检查](artifacts/cinder-ridge/selection.json)分别统计 32768 次无历史抽选和有近期记录的抽选。连续两次相同的比例从 49.82% 降至 36.03%。`npm run check:crystal` 核对了旧晶化林床配方和 72 次新出发的世界、种子与档位，`npm run check:atmosphere` 核对了氛围文案。
- `npm run build` 完成。工坊收录 45 个条目，共 252 份首版记录和 337 个媒体文件，计入共用原画与模型后覆盖 320 个制作阶段。发行包抽查了三维灰模、两名窑工和两种兽形的独立预览、瓷巢翻找与生物动作。原有晶化林床的工坊也已复查，覆盖 108 个条目、757 个媒体文件和动作预览。美术效果待人工评审。

## 已知边界

1. 重污染种子 92 撤离时，掘灰獾 `ENM_INF_03` 结束跨图追逐，返回巡逻点出现一次开发日志警告。[单独跟踪](artifacts/cinder-ridge/return-path.json)的 69 个位置都有身体支撑。用最后一个采样点前往 `(212, 340)` 离线重算时，现有上限 3000 个搜索节点内没有找到路线，放宽离线上限后在 4746 个节点找到路线。没有改动通用寻路规则。该样本可撤离，未验证玩家长时间留在场内时它是否能回到原路线。
2. 旧工具 `tools/enemy-world-pilot/check-deployment.mjs` 在校验第 13 版晶化林床直接构造配方时失败。使用相同的低污染参数和种子 92，改动前版本 `48fcc08ca` 也在第 26 行失败。本次没有放宽旧配方校验。上面的旧局重建仅验证第 14 版已保存的余烬脊样本。
