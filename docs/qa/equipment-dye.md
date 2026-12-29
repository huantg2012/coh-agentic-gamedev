# 装备受染实测

2026-12-30 · [现行规则](../specs/system-player-weapons.md#受染如何改变装备) · [制作与修订](../art/outfit/README.md#制作或修订四档受染实物)

<a id="weapon-study"></a>

## 在用武器的四档材质

[查看 18 款、72 件成品](artifacts/arsenal/weapon-series-11.webp)。每款从左到右依次为沾染、侵染、深染、尽染。启动页的「装备系统」可以切换实物，「建模工坊」保留每档的画稿、侧光近照、持握和实战动作。

- 四件 10 版样板原样应用。其余 68 件使用 11 版。65 件的素模、绑定和动画与前版逐字节一致，铁锤后三档重做了击面和锤颈。12 版只记录实战近景。母型、旧装备、防具和战斗规则均未改动。
- 发布范围取自在用武器表和品质表。逐档核对游戏模型、图标、低模孔口、贴图通道和材质槽。所有模型合计从 67,485,656 降至 66,030,596 字节，三角面从 1,424,489 降至 1,416,407。逐件绘制批次、贴图数量和分辨率均未增加，全套合计仍是 628 批、648 张贴图。游戏只加载选中的档位。
- [尽染砍刀抽样](artifacts/arsenal/weapon-series-machete.json)用同一款同一档的上版成品作对照。在 M4 Pro、Chrome、Metal 上，每版每场景采集 5 段共 2,160 帧。第一人称绘制耗时中位数均为 2.1 毫秒，第 95 百分位均为 3.8 毫秒。试穿中位数均为 2.2 毫秒，第 95 百分位从 3.7 到 3.6 毫秒。两处均无新增资源请求。这组数据只代表采样设备与场景。
- 复核时保留了几处旧造型的差异。深染匕首的开孔侧与画稿相反，侵染棒球棍的卷边盖住白星一角。深染与尽染木槌从侧孔可见部分柄榫。部分武器的端部在扬手或挥空时会离开第一人称视野。

| 工坊对照 | 观察部位 |
| --- | --- |
| [铁锤 · 尽染](../art/workshop/outfit-iron_hammer_d4-surface-11/detail.webp) | 端面和锤腹连为一体。木颈收进箍内，铜夹下仍能辨认桦木横纹。 |
| [棒球棍 · 尽染](../art/workshop/outfit-baseball_bat_d4-surface-11/detail.webp) | 梣木沿翻口分流，红漆的磨痕延续到棍背。 |
| [长矛 · 尽染](../art/workshop/outfit-long_spear_d4-surface-11/detail.webp) | 对照旗布的翻边、星纹和金属扣环。 |
| [砍刀 · 尽染](../art/workshop/outfit-machete_d4-surface-11/detail.webp) | 蓝灰氧化层在缺口处磨薄。[六姿态实战近景](../art/workshop/outfit-machete_d4-review-12/first-person.webp)可看握位和出手。 |

## 四件 10 版材质样板

![工坊 10 版光照实拍，依次为沾染铁锤、尽染撬棍、尽染拐杖、尽染伸缩棍](artifacts/arsenal/weapon-finish-10.webp)

[查看四件试样的侧光局部](artifacts/arsenal/weapon-finish-10-detail.webp)

工坊 10 版沿用 09 版的造型。选择「材质与纹理 → 材质试样」，先看光照模式下的转面，再看「同造型 · 与 09 版材质对照」。下表的对照图左侧为 09 版，右侧为 10 版，两侧使用相同镜头与光照。这四件已按全档应用指示发布，原工坊试样的留档说明保留当时状态。

| 武器 | 本轮复核重点 | 对照 |
| --- | --- | --- |
| [铁锤·沾染](../../model-showroom.html?study=workshop&model=outfit%2Firon_hammer_d1&stage=surface&revision=outfit-iron_hammer_d1-surface-10&viewMode=光照) | 看锤面与侧壁的粗糙度、木颈的桦木短横纹和皮带边缘。击面中央仍有同向斜痕。 | [材质对照](../art/workshop/outfit-iron_hammer_d1-surface-10/finish.webp) |
| [撬棍·尽染](../../model-showroom.html?study=workshop&model=outfit%2Fcrowbar_d4&stage=surface&revision=outfit-crowbar_d4-surface-10&viewMode=光照) | 看六棱杆上的红漆剥落、裂脉和钩尖的露钢。副钩内弯的青色反光仍偏亮。 | [材质对照](../art/workshop/outfit-crowbar_d4-surface-10/finish.webp) |
| [拐杖·尽染](../../model-showroom.html?study=workshop&model=outfit%2Fcane_d4&stage=surface&revision=outfit-cane_d4-surface-10&viewMode=光照) | 木孔随杖腰分叉，象牙向银套处积色。眼睛上方的刻痕较直。 | [材质对照](../art/workshop/outfit-cane_d4-surface-10/finish.webp) |
| [伸缩棍·尽染](../../model-showroom.html?study=workshop&model=outfit%2Ftelescopic_baton_d4&stage=surface&revision=outfit-telescopic_baton_d4-surface-10&viewMode=光照) | 检查钢管、残余铜环与深蓝皮革的分色及转面高光。尾端宝石的白星仍有明显镶饰感。 | [材质对照](../art/workshop/outfit-telescopic_baton_d4-surface-10/finish.webp) |

四件的素模、绑定和动画文件与 09 版逐字节一致。材质模型逐件验证了顶点坐标与三角形索引，合计 83,225 个三角面、39 个绘制批次和 38 张 256 × 256 贴图，文件合计从 3,924,340 降至 3,861,640 字节。独立复核通过，未代填制作人意见。

[同造型性能采样](artifacts/arsenal/weapon-finish-crowbar.json)使用 `OUTFIT_BENCH_REVISION=09 OUTFIT_BENCH_SAMPLE=crowbar_d4 OUTFIT_BENCH_ROUNDS=18 npm run check:arsenal:dye-perf`。M4 Pro、Chrome、Metal，每版每场景 5 段合计 2,160 帧。第一人称绘制耗时中位数和第 95 百分位在两版均为 1.5 和 2.2 毫秒，试穿两版均为 1.9 和 3.0 毫秒。仅代表这两种场景的抽样。

## 09 版造型试样

![工坊光照模式实拍，依次为沾染铁锤、尽染撬棍、尽染拐杖和尽染伸缩棍。各自按窗口高度取景。](artifacts/arsenal/weapon-study-09.webp)

从「建模工坊 → 材质与纹理」打开「造型试样」。切到光照模式，拖动看侧后方。右栏可直接看正式版与试样、三视素模、四档并排和第一人称。四档图只有目标档位采用试样。下表链接指向同一工坊的档案 09，界面中的 V 序号按每件物品实际留下的版本数显示。

| 可旋转试样 | 看哪里 | 对照 | 三角面，正式版 → 试样 | 绘制批次 |
| --- | --- | --- | ---: | ---: |
| [铁锤·沾染](../../model-showroom.html?study=workshop&model=outfit%2Firon_hammer_d1&stage=surface&revision=outfit-iron_hammer_d1-surface-09&viewMode=光照) | 端面与锤腹连为一体，木颈收进铁箍，锚纹左上长出矿物珠。皮柄比其余三档更暗。 | [侧光](../art/workshop/outfit-iron_hammer_d1-surface-09/detail.webp) · [四档](../art/workshop/outfit-iron_hammer_d1-surface-09/grades.webp) | 16,139 → 15,200 | 9 → 9 |
| [撬棍·尽染](../../model-showroom.html?study=workshop&model=outfit%2Fcrowbar_d4&stage=surface&revision=outfit-crowbar_d4-surface-09&viewMode=光照) | 副钩和主钩分开。裂脉从铜套下方撕开红漆。保留击打面后顶孔略扁。 | [侧光](../art/workshop/outfit-crowbar_d4-surface-09/detail.webp) · [三视](../art/workshop/outfit-crowbar_d4-surface-09/form.webp) | 30,461 → 28,305 | 13 → 13 |
| [拐杖·尽染](../../model-showroom.html?study=workshop&model=outfit%2Fcane_d4&stage=surface&revision=outfit-cane_d4-surface-09&viewMode=光照) | 两股乌木在腰间前后交错。为给指腹留空，银套下比原画收得更紧。木纤维的亮边更均匀。 | [侧光](../art/workshop/outfit-cane_d4-surface-09/detail.webp) · [三视](../art/workshop/outfit-cane_d4-surface-09/form.webp) | 22,941 → 21,560 | 10 → 10 |
| [伸缩棍·尽染](../../model-showroom.html?study=workshop&model=outfit%2Ftelescopic_baton_d4&stage=surface&revision=outfit-telescopic_baton_d4-surface-09&viewMode=光照) | 卷脊跨过三道套管接缝，孔腔错位并向顶球收窄。侧光下银管偏暖，和金接头色差较小。 | [侧光](../art/workshop/outfit-telescopic_baton_d4-surface-09/detail.webp) · [三视](../art/workshop/outfit-telescopic_baton_d4-surface-09/form.webp) | 18,969 → 18,160 | 7 → 7 |

- 独立检查从导出的网格测量。18 项中旧版未过 13 项，按表中顺序分别为 6、3、1、3 项。试样全部通过。拐杖两版都能看见两个孔，但腰间检查区里能测到前后两层的面积从 1.48% 增至 85.66%。试样、照片、独立复核和原画的对应关系见各档案的 `record.json → inspection`。用错图标、缺少结构观察、实物指纹失效和未获制作人通过均已验证会被拦截。
- 四件均检查握点、提灯和三击接触，三件棍类另检查连击轨迹。手套局部最大估算嵌入依次为 1.36、0.80、1.27、0.55 毫米。该数值描述握持时手与物件的接触，锤颈木材穿出铁箍另用正背面遮挡检查。
- [性能采样](artifacts/arsenal/weapon-study-crowbar.json)选三角面最多的尽染撬棍。两次都用同款同档、同一套动作，只替换实际载入的武器。M4 Pro、Chrome、Metal，每版每场景分五段采集 2,160 帧。第一人称绘制耗时中位数为 1.6 → 1.6 毫秒，第 95 百分位为 2.9 → 2.9 毫秒。试穿为 2.1 → 2.1 和 3.6 → 3.5 毫秒。两种场景的绘制批次分别保持 47 和 35。结果仅覆盖该设备和两个展示场景。

## 此前四档武器的结构修订

![尽染拐杖、三叉戟、木槌和砍刀。上排为修订前，下排为本版](artifacts/arsenal/weapon-dye-structure.webp)

上排取自前一版工坊成品，下排取自本版。每列使用同一机位和灯光。拐杖的乌木沿槽分开，三叉戟外齿向下卷回，木槌在三道铁箍之间开孔，砍刀的日芒刻纹引向三个楔孔。查看 [18 款四档成品](artifacts/arsenal/weapon-dye-grades.webp)，每行从左到右为沾染、侵染、深染、尽染。[上一版角印对照](artifacts/arsenal/dye-workmanship.webp)保留备查。

- 18 款在用武器共 72 件，尽染棒球棍沿用已核对的材料试样。只替换这些实物及物品图。母型、旧藏、防具、动作与玩法数值没有改动。原画、三视图和前一版工坊工序保留。
- 制作阶段对比减面前的母材。高档再从实物文件检查 234 条穿孔视线，所有材质均需让开。用实心木棒外加零件和上一版尽染棒球棍分别验证了拦截行为。侵染拐杖的凸起沿杖身向下收，对应握姿检查的最大估算嵌入从 6.52 降至 1.31 毫米。伸缩棍末节、撬棍弯头和匕首刀背均在命中前做过净空修订。四档握持检查通过，仍测得最高约 2.70 毫米的手套局部嵌入，出现在铁锤掌心处。
- 与修订前同一批 72 件相比，顶点从 1,016,539 降至 962,258，三角面从 1,464,100 降至 1,424,489，模型合计从 69,894,692 降至 67,485,656 字节。绘制批次合计保持 628。这些数是资产合计，单次出击只取对应实物。
- [本版性能采样](artifacts/arsenal/weapon-dye-machete.json)按现有脚本比较砍刀母型搭配与尽染搭配。M4 Pro、Chrome、Metal，每组 5 段共 2,160 帧。第一人称绘制耗时中位数 2.4 → 2.4 毫秒，第 95 百分位 5.3 → 5.1 毫秒。试穿中位数 4.2 → 4.1 毫秒，第 95 百分位 5.7 → 5.7 毫秒。两种场景各自的绘制批次不变。这项抽样不代表整关帧率。

## 先看四处取舍

| 在游戏中操作 | 观察结果 | 对照画面 |
| --- | --- | --- |
| 把侵染撬棍的「加固」定向换成「专攻」 | 确认前可见失去加固Ⅰ、成熟耐久 83 → 75、只打 1 个目标、伤害增加 6 点、供奉 3 → 4 点。改造后仍是侵染，只能换一次 | [供奉台](artifacts/arsenal/dye-offering.webp) |
| 躯干从深染换成尽染，试穿「加衬帆布短衣·卸甲」 | 常驻减伤 10 → 12 点，交换花掉 12 点。实际减伤从 10 变为 0，负重上限从 16 变为 19。取消试穿恢复原装 | [行装](artifacts/arsenal/dye-trial.webp) |
| 试穿「窄边钢盔·掩声」或「耐磨钉靴·涉险」 | 掩声生效后可见视距支出和两项消声收益。涉险同时碰到两项上限时，首屏给出两项实际增量和各自未生效的部分 | [掩声](artifacts/arsenal/dye-hood.webp) · [涉险](artifacts/arsenal/dye-wade.webp) |
| 带满 9 点负重再拿一件重 3 点的装备 | 先显示交换后 12 / 9，还需腾出 3。标记一件等重物品后可查看详情，返回保留勾选。确认才移交实物 | [负重不足](artifacts/arsenal/dye-overweight.webp) · [交换时查看](artifacts/arsenal/dye-read-exchange.webp) |

装备图谱的试配和行装的试穿使用同一套规则。在[撬棍图谱](artifacts/arsenal/dye-atlas.webp)切换四档可以比较基础首击与耐久，试配词缀后还能看到实际加成。在[帆布短衣图谱](artifacts/arsenal/dye-atlas-coat.webp)可以单独重现卸甲生效的门槛。行装以库存实物的耐久、身上其余部位和停用状态为准。[跨器型换装](artifacts/arsenal/dye-cross-weapon.webp)保留命中人数、距离、耐久和节奏的差异。[存续报告](artifacts/arsenal/dye-discard.webp)可按受染档检索，丢弃前核对同名装备的剩余耐久。长按中途松手，物件仍在。

### 不靠颜色和排序认出档位

![去色的四把撬棍，按深染、沾染、尽染、侵染排列](artifacts/arsenal/dye-marks.webp)

从 960 × 640 的行装画面截取四个未选中的格子，每把都是撬棍，都剩 13 次。去色后从左到右为深染、沾染、尽染、侵染。逐个检查角印形状、容器边界和浏览器辅助功能树中的档名。这里检验的是画面和读屏文本，尚无玩家盲测数据。

### 什么时候算看见

在晶化林床，把一件尽染装备放在玩家前方 70 单位。[矿堆遮挡](artifacts/arsenal/dye-ground-covered.webp)时没有提前播音、记已见或记入遗留清单。[侧移看清](artifacts/arsenal/dye-ground-side.webp)后只提示一次。抬头离开画面再低头不重复提示。遮挡用装备主体参考点与堆体的实际三角面判定，边缘可能先露出局部。近身有合法拾取提示时，仍可立即辨认物件。

开局携带沾染撬棍，[首次拾获侵染撬棍](artifacts/arsenal/dye-first.webp)时能看到基础伤害 22–28 → 29–35、基础耐久 60 → 75。之前没拿过同款时，只提示实物与去向。

### 损坏后恢复出手

在独立测试档给侵染长矛留一次耐久。命中时先由游戏完成扣费，随后把该时刻写入的存档交给另一地址下的正式包。从标题页选择继续游戏，[末击仍能完成](artifacts/arsenal/dye-strike.webp)。在攻击提示首次出现前，长矛只请求了 `long_spear_d2.glb`。收招后手上为空，消耗凭据和武器总损耗与读档前相同。

用同一份存档回到开发版，选择放弃本趟。[行动记录](artifacts/arsenal/dye-spent.webp)仍能从实物去向中找到侵染档名和损毁结果。另一次持沾染撬棍[连续出手后撤离](artifacts/arsenal/dye-transit.webp)，两次命中逐次列出耐久，档印只打一次。画面顶部的测试栏只在隔离环境中出现。

## 检查范围

- 玩家拿到的装备沿用原有品质编号。实测涵盖 18 把开放武器、56 件防具、四档共 296 件成品。武器手感、命中污染、同化主源和污染物品质各自沿用原规则。历史器型在工坊保留。本次不做旧存档迁移或兼容验收。
- [逐件验算](../../tools/arsenal/dye-check.ts)遍历 5,687 种有效前缀和机制搭配，覆盖 27 种特殊效果。前缀从Ⅱ变Ⅲ时有 23 种刚好足以发动交换，其中掩声 5 种、卸甲 1 种、涉险 17 种。逐件核对正反向比较、实际装备与停用后的净值。另验负重只余 0.6 增长空间时，投入 12 点防护能实际增加的负重为 0.6。
- 用固定种子 0–9,999 分别生成四档帆布短衣，机制命中数依次为 0、2,471、3,448、3,946。10,000 件尽染前缀全是Ⅲ，后缀有 2,393 件为Ⅱ、3,661 件为Ⅲ，其余为机制。这是指定档位后的抽样，不能当成裂隙出货率。
- 以隔离档进入正式战斗，18 把武器各测四档。八个防具部位轮换各自七款造型。每趟对实际巡逻敌人先命中再挥空，核对手上模型、物品栏、伤害、污染、耐久和资源请求。控制目标的朝向使用测试辅助，攻击范围、命中和扣费由游戏判定。命中扣 1 次，挥空不扣。另验揭晓、满载、换物、带回、失去和在途恢复。
- [实物流转检查](../../tools/arsenal/dye-lifecycle.ts)为 74 款装备的每个档位分别创建独立库存，按游戏规则生成词缀。第一趟放下再取、带回并供奉，第二趟穿出后死亡，第三趟再得同款同档后放弃，第四趟带回另一档，第五趟重新带回原档。296 组的同款同档带回率均为 2/3，首次携出率均为 1/2，遗失后均用 3 趟重新带回。另用 72 组武器损坏测试，核对重复结算不多扣，损坏不算遗失。此组预设流程只验证记账口径。
- [库存快照回归](../../tools/arsenal/check-inventory-snapshot.ts)用 400 件可改造物品打开仓库和整备。一次读取库存，汇总在身效果及同类替补。两处均消除了逐件扫描造成的 16 万次穿戴判断。仓库保留改造候选，整备省去未显示的候选。

## 看实物和工序

[工坊记录](artifacts/arsenal/dye-workshop.webp) · [拐杖](../art/workshop/outfit-cane_d4-review-08/review.webp) · [钢盔](../art/workshop/outfit-head_steel_d4-review-01/review.webp) · [帆布短衣](../art/workshop/outfit-coat_canvas_d4-review-04/review.webp)

每件受染实物都可查造型原画、正侧背、素模、绑定、动作、材质和整体验收。工坊按选中成品追溯画稿与历史版本。自动校验不代填制作人评审。短背心和肩甲的受染位置可能在第一人称视野外，图标、试穿和全身动作可看清差异。

首次接入时逐毫秒走查 72 件受染武器的握持与提灯，共检查 1,098,384 处间距。曾在拐杖的食指处测得最大估算嵌入 7.81 毫米，把凸起移至杖身后，侵染、深染和尽染均降到 1.28 毫米。全组最大 2.76 毫米。棍、矛、刀另做武器、灯、手套与靶面的网格接触检查，四档合计 3,361,280 次采样。外衣换装时收起原披肩的 810 个三角面，35 件外衣通过披肩缝线及腰带、鞋靴交叉换装检查。

首次接入时在同一台机器上从 207 份最新成品重新拍摄第一人称验收画面。205 份逐字节一致，链镰和鱼枪两件历史器型的局部像素差异在原有容差内。四档受染画面全部逐字节一致。

## 资源开销

下表把同一款的四个档位分别与该款母型对照，再累加。[预算检查](../../tools/outfit/dye/check.mjs)逐件拦截超出母型的成品。母型列按每款四次计算，表示等量对照。一次出击只加载对应档的物件。

| 检查项 | 母型等量对照 | 四档实物 |
| --- | ---: | ---: |
| 顶点数 | 7,938,008 | 6,561,324 |
| 三角面数 | 11,833,520 | 9,419,074 |
| 近景使用的三角面数 | 2,013,504 | 1,639,534 |
| 绘制批次合计 / 近景 | 1,632 / 624 | 1,632 / 624 |
| 内嵌图片数 | 1,096 | 1,096 |
| GLB 字节数 | 542,776,240 | 453,719,436 |

全量安装会变大。按十进制计，新增游戏模型约 454 MB、图标 4.19 MB、双格式揭晓音约 45 KB。首次接入的整套构建另外带约 3.09 GB 新增工坊素材，包含四档各阶段文件和近景复核版本。浏览器进入游戏时无须下载这些工坊档案。正式构建保留档案的相对路径，直接复制媒体文件，避免同时读入构建进程。逐字节复核全部 5,380 条工坊记录引用的 8,935 个文件，一致。

[资源回收检查](../../tools/qa/check-outfit-resources.ts)用真实模型和加载器、可记录关闭次数的模拟位图，验证多处同时穿戴、退出再进入、淘汰和解析中取消。地面物件连续不可见 0.75 秒后交还模型。若模型加载时已经看不见，重新可见时才编译。缓存保留最多 14 个模板，有人使用的模型不强制淘汰。此项检查跟踪对象的使用和释放，无法测出整机显存峰值。

### 首次接入时的性能抽样

各抽一套棍、矛、锤、刀搭配，比较母型与结构变化最大的尽染。使用 Apple M4 Pro、Chrome、WebGL 2 和 Metal。第一人称按 960 × 640 回放命中与挥空，全身试穿按 840 × 1248 转身。预热后交替绘制相同动作，每帧等待读回一个像素，包含姿态更新和绘制等待。每组双方各采 5 段，每段 720 帧。[原始读数](artifacts/arsenal/dye-perf.json)保留各段耗时、搭配和资源计数。

表中数值是每组汇总的第 95 百分位耗时，即约 95% 的采样帧在该时间内完成。单位为毫秒，箭头从母型指向尽染。

| 样本 | 第一人称 | 全身试穿 |
| --- | ---: | ---: |
| 撬棍、钢盔和帆布短衣 | 2.4 → 2.3 | 4.1 → 4.1 |
| 长矛与整套防具 | 1.8 → 1.7 | 5.0 → 4.8 |
| 羊角锤与背架外套 | 3.8 → 3.8 | 4.8 → 4.7 |
| 砍刀与整套防具 | 3.6 → 3.6 | 6.0 → 6.1 |

这八个样本的绘制批次都未增加，未额外请求其他档的模型。砍刀全身试穿的中位数从 4.4 变为 4.5 毫秒，尾部耗时同样增加 0.1 毫秒。分段配对后，各组中位数及第 95 百分位的差值中位数均在 ±0.1 毫秒内。样本限于本机的装备绘制，不能据此推断其他硬件或整关帧率。

## 复查方法

日常按改动部位选择检查。规则改动运行 `npm run check:arsenal`。浏览器检查用独立 Chrome 进程和隔离存档。实际持握和性能各选一种有代表性的搭配即可。设置 `ARSENAL_PROOFS` 后浏览器会保存截图，性能检查还会保存各组读数。

```sh
node tools/arsenal/browser.mjs fit body dye-ui dye-field
node tools/arsenal/browser.mjs extract run search terrain melee focus
ARSENAL_DYE=4 node --import tsx tools/arsenal/check-grips.mjs crowbar
npm run check:keeper-motion
npm run check:rift-render
npm run check:arsenal:dye-motion
npm run check:arsenal:near
OUTFIT_BENCH_SET=machete npm run check:arsenal:dye-perf
npm run build
npm run check:arsenal:dist
npm run check:arsenal:release
node tools/arsenal/browser.mjs replay
```
