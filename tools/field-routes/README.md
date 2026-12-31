# 重做一次裂隙实战对照

[方案](../../docs/design-notes/keeper-field.md)说明为什么改。[实测记录](../../docs/qa/keeper-field.md)说明如何判断结果。以下命令都从项目根目录执行。实机试玩遵守项目的单独授权约定。

## 只检查已有结果

- `npm run check:field-routes:report` 先解包历史版独立 HTML，重算当时的 313 趟、武器案例和页面内容。随后检查第 14 版的 90 张地图、270 趟路线、换装与随机行程以及读档对照。两批记录分别核算，不启动游戏。
- `npm run check:field-routes:reader` 在空白 Chrome 上下文中用文件地址打开同一份 HTML，检查筛选、导出、时间轴、武器、构筑、照片和窄屏排版。页面不依赖网络。
- `npm run check:field-pressure` 检查追击、呼援、扑击和原有压力系统。`npm run check:field-routes` 检查统计口径、实付、满污、存读和九张地图。`-- --all` 换成固定的 90 张。`-- --holdout` 换成另一套 90 张，包含种子 0、1 和最大无符号 32 位整数。
- `npm run check:field-routes:legacy` 用改版前的配置与依赖摘要重建旧局，逐张核对 90 个实际种子和存档签名。`before.json` 与 `previous-policy.json` 是实施前记录，不随新表更新。
- `npm run check:field-routes:identity -- --all` 在 Node 和浏览器分别执行同一份地图配方，对齐 90 张地图的签名。也用真实战斗投影和准线组件核对旁敌、核心、追击和视野边界。它不启动一次行程。

## 第 15 版的三维地图与实战对照

先用正式的新行程配方生成 90 张地图，再让浏览器从空白存档进入泵堂，步行到裂隙入口。每张图用相同起始行装分别主动交战、尝试避战和首战后早撤。九组初测覆盖每个世界的三档污染。全量运行会保留同目录已有行程，补齐另外 261 趟。改过生成或战斗逻辑后须换新目录。运行器依次启动独立的浏览器上下文，操作键盘和鼠标，按固定时步推进游戏。它知道地图和未发现的出口，不代表新玩家能看懂路线。

```sh
export CAPTURE_DIR="$(mktemp -d)"
export DISTRICT_MAPS="$CAPTURE_DIR/r15-maps.csv"
node --import tsx tools/field-pressure/check-districts.ts --csv > "$DISTRICT_MAPS"
RIFT_TRACE=1 FIELD_PORT=5286 node --import tsx tools/field-routes/district-runs.mjs --smoke > "$CAPTURE_DIR/smoke.log"
RIFT_TRACE=1 FIELD_PORT=5286 node --import tsx tools/field-routes/district-runs.mjs --all > "$CAPTURE_DIR/all.log"
node --import tsx tools/field-routes/grade-report.mjs --districts --write
```

最后一条命令核对地图身份、配方、设施数、开场视距、结算和战斗记录，在本次目录中写出独立的 `r15-runs.jsonl`。复查归档时，在未设置 `CAPTURE_DIR` 的终端指定 `DISTRICT_DIR` 为行程文件所在目录，`DISTRICT_MAPS` 为同批次的 90 图 CSV，运行 `node --import tsx tools/field-routes/grade-report.mjs --districts`。行程的 `space` 记录实际水平移动距离、最高和最低落脚高度、位于上层、经过桥下以及中心进入屋檐投影的毫秒数。时间大于零只能说明到过该位置。报告分别统计观察机会、命中敌人的交战、击杀、带货撤离和脚本未完成的行程，保留失败种子。

如需记录准备耗时，用 `node tools/field-routes/district-timings.mjs "$CAPTURE_DIR/smoke.log" "$CAPTURE_DIR/all.log" > "$CAPTURE_DIR/prepare.csv"` 抽取工作线程和主线程的测量值。只传完整且互不重叠的日志，工具会拒绝错配、重复和缺项。未指定输入时，它核对已归档的 [270 条准备时长](../../docs/qa/rift-space-r15-prepare.csv)，打印中位数、第 90 百分位和最慢样本。实测条件和限制参见[实战说明](../../docs/qa/rift-space-p01.md#实战对照)。

地图 CSV 的 `sentry_front_205` 与 `sentry_centred_1400ms` 分别检查入口哨兵在出发时是否位于 205 像素内的前方视野，以及 1.4 秒后是否仍在中央视野。两者采用历史几何口径。`fog_initial_count`、`fog_first_ms`、`fog_seen`、`fog_gap_ms` 分别记录当前污染档的初始可辨认敌人数、第一次辨认敌人所需的毫秒数、沿途可辨认的不同敌人数，以及最长的视野空档毫秒数。脚本固定新档污染与同化，按未警戒巡逻轨迹每 100 毫秒取样，先原地观察 2 秒再走向出口。浏览器实战另行计算。

### 复核与重建地图工坊的图集

[验收记录](../../docs/qa/rift-space-p01.md)解释对照范围。[独立图集](../../docs/qa/artifacts/rift-space/index.html)可从文件系统打开。开发服的「地图工坊」也可以直接跳到同一世界、档位和请求种子。图集只读归档，不读取存档或导入草案。

- `npm run check:map-workshop:report` 检查 90 图的 270 趟原始对照、独立复跑与随机样本，重算验收文档中的七张实战表，再核对图集中的数据和阅读器代码。它不重新生成游戏地图。单独运行 `node tools/field-routes/district-tables.mjs` 可查看表格行。
- `npm run check:map-workshop:reader` 用 Chrome 在离线页面筛选、跳转关键事件、刷新定位，然后在临时端口启动开发服，对照同一地图的路线、暴露时间与工坊返回链接。
- 如需重建地图图形，先核对 [144 张图的输入及估算](../../docs/qa/rift-space-p01.md#复算与复验)，再在项目根目录运行以下命令。第一步按当前正式配方逐图核对签名，并输出简化后的地形和路线。第二步会更新独立页面。没有归档实战的补充组和留出组只显示生成与推演结果。

```sh
RIFT_TEMP=$(mktemp -d)
node --import tsx tools/map-workshop/atlas-maps.ts > "$RIFT_TEMP/geometry.json"
node tools/map-workshop/atlas.mjs "$RIFT_TEMP/geometry.json"
npm run check:map-workshop:report
```

图集上方统计随筛选条件变化。撤离、入室和桥上桥下按趟数计，决策与目标达成按地图计。「配对早撤成功」的分母仅限可配对的进攻与早撤行程。选定事件后可以复制浏览器地址，再打开会恢复世界、档位、请求种子、路线和事件。图集中轨迹的采样间隔约一秒。工坊「上次试走」使用本地试玩产生的更密集轨迹，两者独立。

### 补充样本独立复跑

9 趟固定进攻检查各世界和档位。另选 9 趟复跑未取到目标、未接战、走上高架或同图换策略的案例。最后 9 趟取消固定地图和步长，用正常时钟从净化点出发，分别尝试进攻、避战与贪搜。随机出发只约束档位和输入策略，世界可能重复。它们不替换首轮记录。下列命令只写临时目录，端口已占用时可以换一个。

```sh
RIFT_TEMP=$(mktemp -d)
export CAPTURE_DIR="$RIFT_TEMP/fixed"
export FIELD_PORT=5292
node --import tsx tools/field-routes/district-runs.mjs --smoke
node --import tsx tools/field-routes/district-controls.mjs --cases > "$RIFT_TEMP/cases.json"
JOBS="$RIFT_TEMP/cases.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/jobs.mjs natural > "$RIFT_TEMP/natural.json"
CAPTURE_DIR="$RIFT_TEMP/natural" JOBS="$RIFT_TEMP/natural.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/district-controls.mjs --capture "$RIFT_TEMP/fixed" "$RIFT_TEMP/natural" > "$RIFT_TEMP/r15-controls.jsonl"
unset CAPTURE_DIR FIELD_PORT
```

## 第 14 版的三个污染等级

可直接执行 `node --import tsx tools/field-routes/grade-report.mjs`，用[保存的行程明细](../../docs/qa/artifacts/keeper-field/grade-runs.jsonl)重算九组结果。旧版的 313 趟记录另行保留。

地图检查的 `referenceRadiusPx`、`seen`、`front`、`firstMs` 保留约 10.6 米的历史基准。`openingSight` 单列本次开局的实际辨认范围。它固定初始污染与同化，按正式遮挡和传光规则每 100 毫秒采样，先原地看 2 秒再走向出口。两者都不计追击、战斗和个人污染变化，只用于核对地图。默认的跨引擎地图检查额外包含破膜盆地重污染种子 6 和余烬脊重污染种子 92。这两张图都出现过守卫恰好转身 180° 时在不同引擎里选择不同方向的情况。能打能绕的机会仍由实际试玩时的观察记录判定。

实战用与锁定系统相同的可辨认条件。敌人有生命、在视野中且透光度至少为 0.02 时才计入观察。每次判断机会须持续至少 0.4 秒，采样间断超过 0.125 秒则重新计时。实际锁定还要满足画面角度、遮挡等要求。紧接追逐、同一组敌人、相邻过近的重复观察都不另算。[行程复算](grade-report.mjs)会检查各次观察期间的最低透光度和每一趟的实测开场视距。

以下为第 14 版历史采集步骤。仅在对应版本的检出目录内重建。当前新行程使用第 15 版时，报告工具会拒绝把新数据写入第 14 版明细。

```sh
node --import tsx tools/field-routes/check-sight.ts
export CAPTURE_DIR="$(mktemp -d)"
export LAYOUT="$CAPTURE_DIR/layout.jsonl"
node --import tsx tools/field-routes/layout.ts --all > "$LAYOUT"
export JOBS="$CAPTURE_DIR/jobs.json"
node --import tsx tools/field-routes/jobs.mjs attack avoid return > "$JOBS"
node tools/field-routes/browser.mjs
node --import tsx tools/field-routes/grade-report.mjs
node --import tsx tools/field-routes/grade-report.mjs --write
```

用 `reload` 替换取样命令中的三个路线名即可单独验证追击、巨兽预警、满污染后使用道具的冷读档。除了对照存档时刻和战斗记录，脚本还会在恢复后的画面首次完成、模拟时间尚未前进时，核对左下角的视距米数。[读档记录](../../docs/qa/artifacts/keeper-field/grade-controls.json)中的 `first` 保留这帧的时间、未舍入的视距米数、计算结果与界面读数。`after` 另记交回控制权时的状态，此时游戏可能已向前推进了一帧。恢复后，流雾与场景共用同一行程时钟，视距沿用出发时的规则。

用 `goggles` 另行测量普通护目镜。这组只在出发前给初始撬棍加配无词缀护目镜，按同一进攻策略记录全部 30 张重污染地图的开场视距、实际交战和带货结果。按同一地图、同一巡逻组查找两趟均有判断机会的敌群。先逐组计算戴镜与不戴镜的初见距离差，再取中位数，单位为米。只在一趟出现的巡逻组不参与这项计算。护目镜也会改变负重、抗污和翻找时间。条件改变后另列比较，不能补入 270 趟基准。

另开终端，按下列命令把换装、实时随机和读档结果放在一个独立的目录里。只有最后一步会更新仓库中的额外记录。浏览器截图留在取样目录。

```sh
export CONTROL_DIR="$(mktemp -d)"
node --import tsx tools/field-routes/jobs.mjs goggles natural reload > "$CONTROL_DIR/jobs.json"
CAPTURE_DIR="$CONTROL_DIR" JOBS="$CONTROL_DIR/jobs.json" node tools/field-routes/browser.mjs
node --import tsx tools/field-routes/grade-report.mjs --controls --write-controls
```

## 历史记录与扩展取样

使用本机 Chrome 和项目依赖 `playwright-core`。macOS 下默认使用标准安装路径，可给 `CHROME_PATH`。命令会启动独立的本地 Vite 服务，也可用 `DEV_URL=http://127.0.0.1:端口` 指向同一版本的开发服务。每趟建立并关闭独立浏览器上下文，同批最多十趟共用一个浏览器进程。不会打开或写入个人配置目录。

```sh
export CAPTURE_DIR="$(mktemp -d)"
export LAYOUT="$CAPTURE_DIR/layout.jsonl"
node --import tsx tools/field-routes/layout.ts --all > "$LAYOUT"
export JOBS="$CAPTURE_DIR/jobs.json"
WORLD=crystal-fibre GRADE=medium node --import tsx tools/field-routes/jobs.mjs attack return > "$JOBS"
node tools/field-routes/browser.mjs
node --import tsx tools/field-routes/report.mjs --draft
node tools/field-routes/check-reader.mjs --draft
```

最后两步会生成和检查 `$CAPTURE_DIR/draft.html`。只复现单趟时，可取消 `JOBS` 环境变量，把该对象的 JSON 直接作为 `browser.mjs` 的一个参数。复查已有结果无需重新出发。

### 2026-12-25 的历史取样

`jobs.mjs sample` 固定以下 313 趟，按输入编号选择，失陷也计入。三次读档另列。现有文件和结果不参与确定样本范围。

| 类别 | 趟数 | 取样条件 |
| --- | ---: | --- |
| 常规、避战、早撤、久留 | 90、9、36、3 | 常规每组十张，避战每组种子 2。早撤低中档取种子 2，重档取全部。每档另选一图等到满污 |
| 普通武器、边打边退、换边接敌 | 90、8、7 | 每图 30 件普通武器逐件迎击。另取余烬脊五把鱼叉和少量其他案例换位 |
| 同衣、构筑、高污 | 15、48、1 | 五套同衣各跑三世界中档。12 组分别取基础、单换第一处、单换第二处和合用。高污突围另测合用 |
| 用物、再满污 | 3、1 | 晶化林床中档保留能力、双破封、打断后重试，再单查满污、析污与重新满污 |
| 实时 | 2 | 一次定图和一次自然出发，均为低档 |
| 读档 | 另计 3 次 | 追击、巨兽锁定、首次满污后析污 |

重新制作整份记录时，在上面设定的隔离目录内执行下列命令。只有确需重新取样时才运行浏览器。

```sh
node --import tsx tools/field-routes/jobs.mjs sample reload > "$JOBS"
node tools/field-routes/browser.mjs
node --import tsx tools/field-routes/report.mjs --audit
```

已有同名 JSON 会跳过。浏览器载入或脚本断言失败时会输出错误并保留其他结果，修好后可在原目录重跑缺项。失陷、超时、未拿齐物品或卡在路上都是行程结果，必须保留。玩法、配方或取样条件改变后另建空目录。自然出发和实时帧不会逐帧复刻，固定种子也可能因交控首帧出现小幅时间差。

完整且通过校验后，运行 `node --import tsx tools/field-routes/report.mjs` 才会写入 `docs/qa/artifacts/keeper-field/index.html`。发布前再次执行上面的报告和阅读器检查。

## 证据边界

1. 浏览器从标题页进入泵堂，走到裂隙并选择污染档、整理行装、踏入裂隙。固定地图使用现有开发入口的世界与请求种子参数。装备对照在出发前用正式物品结构预置行装，用原有库存操作占用污染物和两个工具位。基准路线直接用新档。
2. `pilot.mjs` 通过键盘与右键转向事件行动。固定组交控后用 Phaser 的场景步进，每秒 30 步，久留与再满污组每秒 20 步。实时组继续浏览器的正常渲染循环。脚本读取地面可通行范围、污染、巡逻线、敌人状态、资源和实际出口，知道玩家在迷雾里未必知道的路。它不修改位置、生命、污染、敌人、掉落或物品数量。
3. `observe.mjs` 跟踪可见队伍、预兆、追击、每次起手和实付。进入追击的队伍随即记为已遇，不靠反复引怪加分。巨兽锁定单独记录。`metrics.mjs` 由校验器与阅读器共用。未发生的事件不补零。
4. `comparison.mjs` 从实战记录选取带有环境核心位置的截面，以正式攻击范围与目标排序计算换武器后的静态覆盖。保留同类型和其他类型各一件。优先用本件实跑的截面。案例附有来源和时间，不把冻结的一帧当作实际替换后必然命中或必然生还的证明。
