# 重做一次裂隙实战对照

[方案](../../docs/design-notes/keeper-field.md)说明为什么改。[实测记录](../../docs/qa/keeper-field.md)说明如何判断结果。以下命令都从项目根目录执行。实机试玩使用隔离存档。

## 只检查已有结果

- `npm run check:field-routes:report` 先解包历史版独立 HTML，重算当时的 313 趟、武器案例和页面内容。随后检查第 14 版的 90 张地图、270 趟路线、换装与随机行程以及读档对照。两批记录分别核算，不启动游戏。
- `npm run check:field-routes:reader` 在空白 Chrome 上下文中用文件地址打开同一份 HTML，检查筛选、导出、时间轴、武器、构筑、照片和窄屏排版。页面不依赖网络。
- `npm run check:field-pressure` 检查追击、呼援、扑击和原有压力系统。`npm run check:field-routes` 检查统计口径、实付、满污、存读和九张地图。`-- --all` 换成固定的 90 张。`-- --holdout` 换成另一套 90 张，包含种子 0、1 和最大无符号 32 位整数。
- `npm run check:field-routes:legacy` 用改版前的配置与依赖摘要重建旧局，逐张核对 90 个实际种子和存档签名。`before.json` 与 `previous-policy.json` 是实施前记录，不随新表更新。
- `npm run check:field-routes:identity -- --all` 在 Node 和浏览器分别执行同一份地图配方，对齐 90 张地图的签名。也用真实战斗投影和准线组件核对旁敌、核心、追击和视野边界。它不启动一次行程。

## 复现一趟天气

正式游戏每次确认新出发都会抽取天气。开发服只传 `?rift=ruptured-film&seed=156` 时固定地图，天气仍随机。要在当前天气表下固定两者，可以追加 `&weatherSeed=0`。地图工坊和 R100 练习场也接受 `weatherSeed`。正式构建忽略开发服的指定值，存档和图集直接恢复已记录的具体天气。

[实机工具](../crystal/browser.mjs)的 `withRift` 默认在固定地图比较时把两个种子设为同一个数，与离线配方工厂的默认值对应。传 `weatherSeed: null` 只固定地图，传 `natural: true` 让两者都随机。只需核对工坊重抽、试玩、正式出发与继续时，运行 `npm run check:map-workshop:roll`。

## 第 16 版的天气、巡逻与三条搜撤路线

对照已归档的结果时，`npm run check:map-workshop:environment` 核对固定 90 图的 270 趟实战、两组重污染的三轮实战、准备耗时、补测和图集。单独核对首组初测、首组复测、第二组留样各 90 趟时，依次用 `npm run check:map-workshop:first-independent`、`npm run check:map-workshop:independent` 和 `npm run check:map-workshop:replication`。这些检查采用行程创建时的天气。第 15 版保留 `npm run check:map-workshop:report`、`check-districts.ts --candidate` 和两项工坊脚本的 `--r15` 选项。第 14 版地图使用 `check-districts.ts --legacy`。新出发只写当前版本的记录。

### 直达与搜撤的第三套巡逻

[直达复测](../../docs/qa/rift-exit-coverage.md)使用独立的[重污染图集](../../docs/qa/artifacts/rift-environment/exit.html)。其中固定组 30 张图有 90 趟实战，其余地图只展示直达路线。`node --import tsx tools/map-workshop/exit-atlas.mjs --check` 直接读取归档，核对底图和既有行程，不启动游戏。

以下是第三套部署冻结后的实测步骤。原始出发与地图生成来自 `f1d2e833a`。如果天气表或现行巡逻规则已经变了，复现实战要用该版本的独立工作树。数据检查和图集生成在现行工作树运行。不要用新出发直接覆盖同名历史文件。

```sh
set -e
export RIFT_TEMP="$(mktemp -d)"
for group in fixed; do
  export CAPTURE_DIR="$RIFT_TEMP/$group"
  mkdir -p "$CAPTURE_DIR"
  export JOBS="$CAPTURE_DIR/jobs.json"
  export DISTRICT_MAPS="$CAPTURE_DIR/maps.csv"
  node --import tsx tools/field-routes/exit-campaign.mjs --jobs "$group" > "$JOBS"
  seeds=$(node -e 'console.log([...new Set(require(process.env.JOBS).map(p=>p.seed))].join(","))')
  node --import tsx tools/field-pressure/check-districts.ts --csv --exit --grade=severe --seeds="$seeds" > "$DISTRICT_MAPS"
  node --import tsx tools/field-routes/browser.mjs
  node --import tsx tools/field-routes/exit-campaign.mjs --capture "$group" > "$CAPTURE_DIR/trips.jsonl"
done
```

同一冻结版本运行中断后，保持 `JOBS`、`CAPTURE_DIR` 和 `DISTRICT_MAPS` 不变并重复最后两条命令。已写完的行程会保留。正式验收单独归档了跨主机待机的七次补测。用 `node --import tsx tools/field-routes/interruption.mjs --jobs 2` 或 `--jobs 3` 取得对应的出发参数，使用对应历史版本分别保存到 `$RIFT_TEMP/interruption-2` 和 `$RIFT_TEMP/interruption-3`，再运行 `node --import tsx tools/field-routes/interruption.mjs --capture "$RIFT_TEMP"`。重跑不能覆盖第一份成绩。

保持当前仓库内的清单和实战不变，可以重新生成直达路线的地形与守卫采样。以下命令只输出到临时目录。要重建正式图集，把 `--survey` 和随后的临时输出路径一并去掉。只改页面代码时可用 `exit-atlas.mjs --refresh-reader` 复用已经核验的图面。

```sh
export RIFT_TEMP="$(mktemp -d)"
node --import tsx tools/map-workshop/atlas-maps.ts --exit > "$RIFT_TEMP/plans.json"
node --import tsx tools/map-workshop/exit-atlas.mjs "$RIFT_TEMP/plans.json" --survey "$RIFT_TEMP/preview.html"
node tools/map-workshop/check-exit-reader.mjs "$RIFT_TEMP/preview.html"
```

### 从净化点出发

先用正式的新行程配方生成 90 张地图，再让浏览器从空白存档进入泵堂，步行到裂隙入口。每张图用相同起始行装分别主动交战、尝试避战和首战后早撤。九组初测覆盖每个世界的三档污染。全量运行会保留同目录已有行程，补齐另外 261 趟。改过生成或战斗逻辑后须换新目录。运行器依次启动独立的浏览器上下文，操作键盘和鼠标，按固定时步推进游戏。它知道地图和未发现的出口，不代表新玩家能看懂路线。

```sh
export CAPTURE_DIR="$(mktemp -d)"
export DISTRICT_MAPS="$CAPTURE_DIR/r16-maps.csv"
node --import tsx tools/field-pressure/check-districts.ts --csv > "$DISTRICT_MAPS"
RIFT_TRACE=1 FIELD_PORT=5286 node --import tsx tools/field-routes/district-runs.mjs --smoke > "$CAPTURE_DIR/smoke.log"
RIFT_TRACE=1 FIELD_PORT=5286 node --import tsx tools/field-routes/district-runs.mjs --all > "$CAPTURE_DIR/all.log"
node --import tsx tools/field-routes/grade-report.mjs --environment --write
```

最后一条命令核对地图身份、配方、设施数、开场视距、结算和战斗记录，在本次目录中写出独立的 `r16-runs.jsonl`。复查归档时，在未设置 `CAPTURE_DIR` 的终端指定 `DISTRICT_DIR` 为行程文件所在目录，`DISTRICT_MAPS` 为同批次的 90 图 CSV，运行 `node --import tsx tools/field-routes/grade-report.mjs --environment`。行程的 `space` 记录实际水平移动距离、最高和最低落脚高度、位于上层、经过桥下以及中心进入屋檐投影的毫秒数。时间大于零只能说明到过该位置。报告分别统计观察机会、命中敌人的交战、击杀、带货撤离和脚本未完成的行程，保留失败种子。

如需记录准备耗时，用 `node tools/field-routes/district-timings.mjs --environment "$CAPTURE_DIR/smoke.log" "$CAPTURE_DIR/all.log" > "$CAPTURE_DIR/prepare.csv"` 抽取工作线程和主线程的测量值。只传完整且互不重叠的日志，工具会拒绝错配、重复和缺项。未指定输入时，它核对已归档的 [270 条准备时长](../../docs/qa/rift-space-r16-prepare.csv)，打印中位数、第 90 百分位和最慢样本。实测条件和限制参见[实战说明](../../docs/qa/rift-environment.md)。

地图 CSV 的 `sentry_front_205` 与 `sentry_centred_1400ms` 分别检查入口哨兵在出发时是否位于 205 像素内的前方视野，以及 1.4 秒后是否仍在中央视野。两者采用历史几何口径。`fog_initial_count`、`fog_first_ms`、`fog_seen`、`fog_gap_ms` 分别记录当前污染档的初始可辨认敌人数、第一次辨认敌人所需的毫秒数、沿途可辨认的不同敌人数，以及最长的视野空档毫秒数。脚本固定新档污染与同化，按未警戒巡逻轨迹每 100 毫秒取样，先原地观察 2 秒再走向出口。浏览器实战另行计算。

### 首组复测与第二组留样

首组最初在调整巡逻前登记，第一次独立实战后促成新方案。`--first-independent` 只读这次初测。修改后的首组复测和第二组留样各用一个新的空目录。独立组的请求种子见[环境设计记录](../../docs/design-notes/rift-environment.md)。`space.climate` 保存天气与遮蔽时间。位置样本的末三项为当时的强度、脚步听距百分比和所在区域。听距缩短的时间只能说明玩家在移动时得到过天气掩护，不能据此推断敌人一定漏听。

```sh
export CAPTURE_DIR="$(mktemp -d)"
export DISTRICT_MAPS="$CAPTURE_DIR/independent.csv"
SEEDS="$(node --import tsx tools/field-routes/independent.mjs)"
node --import tsx tools/field-pressure/check-districts.ts --grade=severe --seeds="$SEEDS" --csv > "$DISTRICT_MAPS"
RIFT_TRACE=1 FIELD_PORT=5286 node --import tsx tools/field-routes/district-runs.mjs --independent > "$CAPTURE_DIR/independent.log"
node --import tsx tools/field-routes/grade-report.mjs --environment --independent --write
node tools/field-routes/district-timings.mjs --environment --independent "$CAPTURE_DIR/independent.log" > "$CAPTURE_DIR/independent-prepare.csv"
unset CAPTURE_DIR DISTRICT_MAPS
```

上方脚本复测首组。全段再执行一次，把 `independent` 换成 `replication`，从 [replication.mjs](replication.mjs) 读取第二组的种子。不能只改目录名，出发清单和计时脚本也要改用 `--replication`。同一进程不得将两个标志混用。

### 用第 15 版补跑相同的独立进攻

原始记录见[首组 30 趟](../../docs/qa/artifacts/rift-environment/r15-independent-attacks.jsonl)和[第二组 30 趟](../../docs/qa/artifacts/rift-environment/r15-replication-attacks.jsonl)。取自正式入口，使用上一版代码 `0e7093695`。本轮出发时未使用任何旧版结果选种或选岗。需要复跑时，在单独的临时工作树准备该提交及相同的项目依赖，并将环境变量 `RIFT_PREVIOUS` 设为其绝对路径。先将当前版的独立组归档准备好。以下命令在新版目录执行，只在子进程里切换版本。首次和中断后续跑应检查旧版工作树中没有其他变动。

```sh
OLD_RESULTS="$(mktemp -d)"
node --import tsx tools/field-routes/independent-control.mjs --jobs > "$OLD_RESULTS/jobs.json"
(cd "$RIFT_PREVIOUS" && JOBS="$OLD_RESULTS/jobs.json" CAPTURE_DIR="$OLD_RESULTS" FIELD_PORT=5313 node --import tsx tools/field-routes/browser.mjs)
CAPTURE_DIR="$OLD_RESULTS" node --import tsx tools/field-routes/independent-control.mjs --capture > "$OLD_RESULTS/attacks.jsonl"
```

复核第二组时另起一个空目录，两处 `independent-control.mjs` 后都追加 `--replication`。脚本按请求值核对两个版本的地图签名、装备、配方和结算。两组各有 29 对同图进攻。每组换地形的一张都保留在两个版本的原始记录里。独立组没有第 15 版避战或早撤记录，也没有只换天气的预览。用 `npm run check:map-workshop:independent` 检查归档，不启动浏览器。

### 复查余烬脊种子 417 的提前观察时间

重污染的余烬脊 417 在候选方案筛选和正式出发时出现不同次数的完整观察。取一份额外的空目录，按原来的进攻操作连续出发十次，单独复查第二、第五组，从看清到首次发起追击还有多久。固定组仍只认最初的行程。

```sh
export CAPTURE_DIR="$(mktemp -d)"
node --import tsx tools/field-routes/sighting-repeat.mjs --jobs > "$CAPTURE_DIR/jobs.json"
JOBS="$CAPTURE_DIR/jobs.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/sighting-repeat.mjs --capture > "$CAPTURE_DIR/r16-ridge-417.jsonl"
node --import tsx tools/field-routes/sighting-repeat.mjs --check
```

前三个程序产生复测记录，最后一个核对仓库中的原始十趟与表格。真实首帧经过的时间取决于渲染，固定步进从交控后开始。

### 用同时期的代码再跑三组进攻

这组复跑使用第二套巡逻和桥台修正后的 `bc8b3247e`。如果本机的新出发已改用后续规则，应在保留相同规则的历史代码中采集。

2027-01-01 登记。已知固定组与首组复测的结果，第二组第一轮仍在采集。桥台遮挡修正后，另外对三组所有重污染地图各再进攻一次，共 90 趟。清单只由三份预先登记的请求值生成，装备和操作不变，不按首轮结果选图。每组分别报告观察达标数、两次都达标数、决策、撤离、带回两处目标和改变结论的请求值。初始状态、地图签名、天气、操作和结算不一致时应先核对记录，不能用后来成绩替代原始成绩。

```sh
export CAPTURE_DIR="$(mktemp -d)"
node --import tsx tools/field-routes/sighting-repeat.mjs --all --jobs > "$CAPTURE_DIR/jobs.json"
JOBS="$CAPTURE_DIR/jobs.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/sighting-repeat.mjs --all --capture > "$CAPTURE_DIR/r16-attack-repeat.jsonl"
node --import tsx tools/field-routes/sighting-repeat.mjs --all --check
```

最后一步核对的是仓库里保留的 90 趟和文档表格。余烬脊 417 另测的十趟只用于查看一种失效方式，不混入此处。

### 复核与重建地图工坊的图集

[验收记录](../../docs/qa/rift-environment.md)解释对照范围。[独立图集](../../docs/qa/artifacts/rift-environment/index.html)可从文件系统打开。开发服的「地图工坊」也可以直接跳到同一世界、档位和请求种子。图集只读归档，不读取存档或导入草案。

- `npm run check:map-workshop:environment` 检查固定组、两批重污染、独立复跑与随机样本，重算验收文档的实战、环境、站位与耗时对照表，再核对图集中的数据和阅读器代码。它不重新生成游戏地图。单独运行 `node tools/field-routes/district-tables.mjs --environment` 可查看表格行。
- `npm run check:map-workshop:reader` 用 Chrome 在离线页面筛选、跳转关键事件、刷新定位，然后在临时端口启动开发服，对照同一地图的路线、暴露时间与工坊返回链接。
- 如需重建地图图形，先核对 [204 张图的输入及估算](../../docs/qa/rift-environment.md)，再在项目根目录运行以下命令。第一步按归档配方逐图核对签名，并输出简化后的地形和路线。第二步会更新独立页面。90 张固定图和两批各 30 张重污染图都有三种路线的实战。首组初测单列在文档中，图集只显示首组复测。其余 54 张补充图和历史留样只显示生成与推演结果。

```sh
RIFT_TEMP=$(mktemp -d)
node --import tsx tools/map-workshop/atlas-maps.ts --environment > "$RIFT_TEMP/geometry.json"
node tools/map-workshop/atlas.mjs --environment "$RIFT_TEMP/geometry.json"
npm run check:map-workshop:environment
```

可以另外复查草案复原、桥屋选址与翻找站位。以下命令只在上面的临时目录写文件。第一行检查三地共 204 张图的两套选址规则，按实际地面步行测算每一处非安全物资的首个可用时段。原位未在抵达后一分钟内找到完整空档，或至少还要等 2.4 秒时，额外核对附近可往返的站位。未找到更早机会也保留记录，后八列为空。第二行按主路、绕路及桥面、桥下的组合重算 1,224 条路线。核对归档时应逐表比较，避免用一套新数据配另一套旧地形。

```sh
SEAT_CSV="$RIFT_TEMP/seats.csv" STATION_CSV="$RIFT_TEMP/arrivals.csv" node --import tsx tools/map-workshop/check-trial.ts --cohort --sites > "$RIFT_TEMP/sites.csv"
node --import tsx tools/map-workshop/check-rehearsal.ts --all > "$RIFT_TEMP/travel.csv"
for item in arrivals seats sites travel; do diff -q "docs/qa/rift-space-r16-$item.csv" "$RIFT_TEMP/$item.csv"; done
```

选「强攻中玩家未看清就被追击」，图集会定位到强攻途中第一支发起追击、玩家却还没看清的队伍。每组只看首次追击。玩家必须在此前完成对该组的观察。选择「强攻中看清后不足 0.75 秒就被追击」可单看已经看清、但很快遭到追击的组。两种筛选都指向所选行程中的第一处对应事件。点击事件下的链接可在工坊里选中对应的巡逻组。工坊从未警戒的巡逻线开始推演，不会把实战的追击时刻当作巡逻进度。

新版图集的「经桥上」「经桥下」直接链接到工坊的对应走法。两种链接都需要先核对归档签名。工坊只接受当前地图确实可用的走法，不从地址栏读取路径或坐标。对照全程差值时应包含后续任务点，改道后经过同一屋口时守卫可能已离开。

点图集里的「范围重叠」或「间隔短」次数，工坊会按选中的主路或支路、原路线或桥上桥下的走法重新推演，打开第一处事件。链接不提供自定义敌人、时间或坐标。用 `npm run check:map-workshop:intervals` 验证切换组别、从链接定位和找不到事件时的回退。命令前加 `TRIAL_TOUCH=1` 可验证触屏窄版。

图集上方统计随筛选条件变化。撤离、入室和桥上桥下按趟数计，决策与目标达成按地图计。「配对早撤成功」的分母仅限可配对的进攻与早撤行程。选定事件后可以复制浏览器地址，再打开会恢复世界、档位、请求种子、路线和事件。图集中轨迹的采样间隔约一秒。工坊「上次试走」使用本地试玩产生的更密集轨迹，两者独立。

### 从沿线样本看守卫

`npm run check:map-workshop:eyes` 从三地重污染地图的「沿线观察」进入玩家视角。在同一时刻先延后模型请求再加载，比较有无守卫的实际画面。检查换组、转头、回拖同一帧、桥面与桥下、退出后草案内容和存储隔离。只查窄屏时可运行 `TRIAL_TOUCH=1 npm run check:map-workshop:eyes -- crystal-fibre`。用 `npm run check:map-workshop:stations` 从物资来路的终点检查带路线试玩和撤销后的重新定位。

第 16 版沿线推演的未警戒守卫按重污染 76% 的视距与听距，再计墙体和降水。地图准入、翻找站位的干燥时段和第 15 版的历史推演仍按守卫的完整范围检查。切勿沿用旧推演表给新版地图画暴露时间。

### 从天气机位开始试玩

`node --import tsx tools/map-workshop/check-trial.ts --cohort --weather-starts` 按归档配方重建底图，在每处桥面、桥下和屋内分别编译一次临时试玩。检查临时角色位置、地图原出生点、楼层、天气、听距和原始草案，另检查屋顶无法用作出生点。

`node tools/map-workshop/check-weather-browser.mjs --severe --placements` 从三地重污染种子 156 打开工坊。调到最强天气，逐处进入第一人称，退出后回到试走时间轴的开头。脚本核对角色与场景出生点、层级、实际试用配方、开场进度和回看听距。在屋内另转身半圈，并在首个世界斜转 45°、抬头 30°，检查俯仰上下限和重新进入后的站位与朝向。最后导出草案检查内容未变。移除 `--severe` 可改查低污染。普通试玩和定点试玩使用同一个独立的临时游戏页，每次进入时重建游戏状态。

用 `npm run check:map-workshop:scenery` 在三地按需载入试玩布景。离线部分在不同机位核对岸线对雾的影响，关闭布景后检查材质、几何、贴图和实例的释放。浏览器部分从同一机位切换地面、停在同一时刻对照有灯和无灯的屋内，再核对关闭后的画面、天气、草案和撤销。设置 `WEATHER_SHOTS` 可保留截图。

### 核对生成结果与计算耗时

只核对内容时运行 `node tools/field-pressure/replay-generation-ledger.mjs`。它用当前代码重算 204 张第 16 版地图及 12 张旧版地图，逐张核对工作线程返回的完整数据摘要，无需检出旧生成器，也不把耗时用于验收。

[生成对照](../field-pressure/generation-cost.mjs)按请求种子生成地图，从工作线程的返回值中剔除计时字段，再核对其余数据。两侧结果有差异时立即停止。复核时在本版工作树运行，另备带依赖的 `e0b494a26` 和 `b8256f919` 两个工作树。前者是补给位与入口优化前的实现，后者用于正式行程。请等其他重负载结束再测 90 张固定图。

```sh
RIFT_MIDPOINT=/path/to/b8256f919 node tools/field-pressure/generation-cost.mjs /path/to/e0b494a26 fixed > "$CAPTURE_DIR/final.csv"
node tools/field-pressure/generation-triplets.mjs "$CAPTURE_DIR/final.csv"
node tools/field-pressure/verify-generation-ledger.mjs
```

最后一行读取归档，检查 90 张固定图、114 张补充图以及第 14、15 版各 6 张复现图的请求值、实际种子、重试次数和地图签名，并核对固定组的耗时表。重新检查完整输出还需上面生成的文件。取前八列与归档逐行比较即可。补充图及旧版的归档只保留这八列，复测命令如下。

```sh
awk -F, 'FNR>1 { print $1 ":" $2 ":" $3 }' docs/qa/rift-space-r16-{extra,holdout,independent,replication}.csv | xargs node tools/field-pressure/generation-cost.mjs /path/to/b8256f919 > "$CAPTURE_DIR/extended.csv"
for rev in 14 15; do
  RIFT_REVISION=$rev node tools/field-pressure/generation-cost.mjs /path/to/e0b494a26 crystal-fibre:low:156 cinder-ridge:medium:92 ruptured-film:severe:77 crystal-fibre:severe:2 cinder-ridge:severe:2 ruptured-film:low:156 > "$CAPTURE_DIR/legacy-$rev.csv"
done
```

### 比较打包后的新线程

[浏览器对照](../map-workshop/generation-browser-cost.mjs)在同一台机器分别打包第 15 版与本版的最小出发页。准备好含依赖的第 15 版源码目录后，把下例中的路径换成这个目录。以第 15 版正式入口为基准，在当前构建中再分别运行旧配方和新配方。每次都新建真实工作线程，排除每个版本的第一次启动。先加 `--quick` 跑两张图确认环境。完整验收需在没有本次其他重负载任务时运行，避免把机器负载当成优化结果。

```sh
node --import tsx tools/map-workshop/generation-browser-cost.mjs /path/to/0e7093695 > "$CAPTURE_DIR/browser-cost.csv"
node tools/map-workshop/browser-cost-report.mjs "$CAPTURE_DIR/browser-cost.csv"
node tools/map-workshop/browser-cost-report.mjs --check
```

最后一项独立核对已归档数据。它会检查六种执行顺序是否均衡、两个版本各自的地图和行程签名、线程计算总时间是否等于分段之和，以及重试和最终地形的耗时。真实出发前打开行装时允许代码预载，与本组全新线程的结果分开报告。

### 比较立即出发与整理行装后出发

[待命计时](../map-workshop/check-standby-browser.mjs)会用独立目录构建一次最小出发页，启动临时浏览器并顺序测试打包与开发两种环境。计时前应先等其他重负载结束。每对请求使用相同的固定种子，按正式入口生成并接收进度。保存下来的计时使用第二套重污染巡逻。复测当前程序时，脚本对照现行部署。只取第一条开始消息作为线程启动时刻。以前的 `rift-space-r16-standby.csv` 是首轮未启用进度通知的对照，不能将两批合并。确认之前只准加载脚本，不能发送地图请求。两次计时分别运行，每次完成后清理自己的临时服务。

```sh
STANDBY_CSV="$RIFT_TEMP/standby.csv" node tools/map-workshop/check-standby-browser.mjs
STANDBY_CSV="$RIFT_TEMP/immediate.csv" node tools/map-workshop/check-standby-browser.mjs --immediate
cat "$RIFT_TEMP/standby.csv" > "$RIFT_TEMP/rift-space-r16-current-standby.csv"
tail -n +2 "$RIFT_TEMP/immediate.csv" >> "$RIFT_TEMP/rift-space-r16-current-standby.csv"
```

### 比较从标题页继续同一份真实存档

[恢复检查](../map-workshop/check-cold-resume.mjs)在两个临时开发端口分别使用顺序和并行读模的管理器，其他文件使用同一版本。原始存档由实际出征取得，只在临时测试环境内使用。每个世界各取一份记录。所有读档都重新创建浏览器环境。可加 `--quick` 只跑晶化林床的两对恢复。正式复测使用独立新目录。预先读取文件的一组仍需核对是否真的复用了 HTTP 缓存，按资源计时返回的传输字节数判断。另一组只对场景模型施加 400 毫秒响应延迟。

```sh
CAPTURE_DIR="$RIFT_TEMP/continued" node tools/map-workshop/check-cold-resume.mjs dd21abe2e
node tools/map-workshop/check-cold-resume.mjs --check "$RIFT_TEMP/continued/cold-resume.jsonl"
node tools/map-workshop/check-cold-resume.mjs --check
```

最后一行只读归档。要验证地图和模型异步失败的先后顺序、读档期间换档或关闭场景、历史配方与缓存命中等情况，使用 Node 22.14 或提供相同模块替换接口的环境。

```sh
TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --unhandled-rejections=strict --experimental-test-module-mocks --import tsx --import ./tools/recovery/register-css.mjs tools/recovery/check-cold-crystal.mjs
```

### 保留只启用天气时的行程

[天气对照脚本](weather-control.mjs)读取最初第 16 版天气预览的 30 趟重污染进攻。采集时使用的是没有换岗标记的出发工厂。脚本逐图重建预览配方，检查分组、装备、出生位置、实际种子、天气、脚步遮蔽和结算。当前正式工厂会加入新岗，不能将它的结果写入这组对照。复查时先完成固定组、[逐图校验](../field-pressure/check-environment-parity.ts)和三个版本的签名，再执行以下命令。

```sh
node --import tsx tools/field-routes/weather-control.mjs
```

### 补充样本独立复跑

9 趟固定进攻检查各世界和档位。另选 9 趟复跑未取到目标、未接战、走上高架或同图换策略的案例。最后 9 趟取消固定地图和步长，用正常时钟从净化点出发，分别尝试进攻、避战与贪搜。随机出发只约束档位和输入策略，世界可能重复。它们不替换首轮记录。下列命令只写临时目录，端口已占用时可以换一个。

```sh
RIFT_TEMP=$(mktemp -d)
export CAPTURE_DIR="$RIFT_TEMP/fixed"
export FIELD_PORT=5292
node --import tsx tools/field-routes/district-runs.mjs --smoke
node --import tsx tools/field-routes/district-controls.mjs --environment --cases > "$RIFT_TEMP/cases.json"
JOBS="$RIFT_TEMP/cases.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/jobs.mjs natural > "$RIFT_TEMP/natural.json"
CAPTURE_DIR="$RIFT_TEMP/natural" JOBS="$RIFT_TEMP/natural.json" node --import tsx tools/field-routes/browser.mjs
node --import tsx tools/field-routes/district-controls.mjs --environment --capture "$RIFT_TEMP/fixed" "$RIFT_TEMP/natural" > "$RIFT_TEMP/r16-controls.jsonl"
unset CAPTURE_DIR FIELD_PORT
```

## 第 14 版的三个污染等级

可直接执行 `node --import tsx tools/field-routes/grade-report.mjs`，用[保存的行程明细](../../docs/qa/artifacts/keeper-field/grade-runs.jsonl)重算九组结果。旧版的 313 趟记录另行保留。

地图检查的 `referenceRadiusPx`、`seen`、`front`、`firstMs` 保留约 10.6 米的历史基准。`openingSight` 单列本次开局的实际辨认范围。它固定初始污染与同化，按正式遮挡和传光规则每 100 毫秒采样，先原地看 2 秒再走向出口。两者都不计追击、战斗和个人污染变化，只用于核对地图。默认的跨引擎地图检查额外包含破膜盆地重污染种子 6 和余烬脊重污染种子 92。这两张图都出现过守卫恰好转身 180° 时在不同引擎里选择不同方向的情况。能打能绕的机会仍由实际试玩时的观察记录判定。

实战用与锁定系统相同的可辨认条件。敌人有生命、在视野中且透光度至少为 0.02 时才计入观察。每次判断机会须持续至少 0.4 秒，采样间断超过 0.125 秒则重新计时。实际锁定还要满足画面角度、遮挡等要求。紧接追逐、同一组敌人、相邻过近的重复观察都不另算。[行程复算](grade-report.mjs)会检查各次观察期间的最低透光度和每一趟的实测开场视距。

以下为第 14 版历史采集步骤。仅在对应版本的检出目录内重建。报告工具会拒绝把其他算法版本的结果写入第 14 版明细。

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

### 核查换岗过程和单独留样

`node --import tsx tools/field-routes/watch-iterations.mjs` 读取[开发轮次记录](../../docs/qa/artifacts/rift-environment/patrol-iterations.jsonl)。首轮固定重污染进攻各跑一次。后续每次先核对 30 张完整签名，只有签名变化的地图才需要跑新的进攻。命令逐轮打印这些地图的前后差别，每列依次为观察达标、首战后有选择、成功撤离、带齐两处薪柴并撤离的数量。一个种子在不同轮次可能出现多次，不应把这些行相加。正式复测会在清空的临时目录中重新跑完整三路。

追加 `--replay` 时，命令改为检查[回退一次失败换岗后的整轮复跑](../../docs/qa/artifacts/rift-environment/patrol-replay.jsonl)。其中 30 趟全部从头出发。这个阶段尚未修正成图后的翻找空档。追加 `--stations` 可以复查[成图后修正翻找站位的第二次整轮复跑](../../docs/qa/artifacts/rift-environment/patrol-stations.jsonl)，脚本还会比对这 30 趟与正式验收的地图签名、初始装备和交控状态。开发轮次、两次复跑和最终行程各自分开。

`node --import tsx tools/field-pressure/check-environment-parity.ts --issues` 专门复测 5 张问题地图的 6 处物资。包含等待、移位和调整两名守卫的远端折返点。以 `--all` 代替 `--issues` 可与完整的 90 张归档逐图比较。用 `--extensions` 则检查另 54 张沿用自旧版的地图，包含必须同时调整翻找站位和折返点的余烬脊重污染 426618553。用 `--independent`、`--replication` 分别检查第一组和第二组重污染地图。以 `npm run check:map-workshop:stations` 在三个世界分别点选物资，复核站位、抵达后的空档、附近站位和导出前后草案一致性。

独立组的 `same_layout` 记录第 15 版与本版在同一请求下是否仍为同图。运行 `node --import tsx tools/field-pressure/check-environment-parity.ts --rerolled` 单独检查第一组换图的晶化林床 2435346600，再加 `--replication` 可检查第二组换图的余烬脊 616303327。脚本先确认旧站位被看见以及正式版本各次拒绝的原因，再以旧版规则独立重建本版最终选中的提案。重建只用于核对最终地表上的物资、守卫、时段与部署变化，不能替代真实出发或算作同图收益。所有其他独立样本仍必须逐项对应。

`node --import tsx tools/field-routes/branch-records.mjs` 核对第二套布岗规则在选择期间的 61 趟新增进攻。`node tools/field-routes/environment-tables.mjs` 重算天气、换岗和准备耗时。加 `--first-independent`、`--independent` 或 `--replication` 时分别计算对应 30 张重污染图。加 `--check` 则与[验收记录](../../docs/qa/rift-environment.md)中的表格逐行核对。这些命令不需要启动浏览器。

### 从桥面、桥下和屋内恢复

```sh
export CAPTURE_DIR="$(mktemp -d)"
for world in crystal-fibre cinder-ridge ruptured-film; do
  node tools/map-workshop/check-surface-recovery.mjs "$world" --shelter --hearing || break
done
node --import tsx tools/map-workshop/check-surface-recovery.mjs --archive --collect > "$CAPTURE_DIR/recovery.jsonl"
node --import tsx tools/map-workshop/check-surface-recovery.mjs --archive --hearing --collect > "$CAPTURE_DIR/hearing.jsonl"
node --import tsx tools/map-workshop/check-surface-recovery.mjs --archive
node --import tsx tools/map-workshop/check-surface-recovery.mjs --archive --hearing
```

每个世界从空白浏览器档案进入低污染 156。脚本用实际移动输入上桥、走下桥、穿过桥腹和进屋，分别在三处刷新页面，经标题页继续同一趟。第一条归档命令把这次采集的九份结果与已存地图及冻结天气比对，输出到临时目录。加 `--hearing` 时，脚本在场景步进时按冻结配方独立推算室外听距，逐次核对传入敌人系统的系数和敌人实际感知半径。归档保留五种状态的次数和最低倍率出现时的样本。末两条命令只核对仓库里的九份[恢复帧](../../docs/qa/artifacts/rift-environment/r16-weather-recovery.jsonl)和[感知样本](../../docs/qa/artifacts/rift-environment/r16-hearing.jsonl)，不打开浏览器，也不会覆盖本机存档。
