# 重做一次裂隙实战对照

[方案](../../docs/design-notes/keeper-field.md)说明为什么改。[实测记录](../../docs/qa/keeper-field.md)说明如何判断结果。以下命令都从项目根目录执行。实机试玩遵守项目的单独授权约定。

## 只检查已有结果

- `npm run check:field-routes:report` 在本机解包已发布的独立 HTML。它逐趟检查装备、地图签名、收益、伤害、命中、耐久和污染账，再重算配对、分组、武器案例和页面内容。不启动游戏。
- `npm run check:field-routes:reader` 在空白 Chrome 上下文中用文件地址打开同一份 HTML，检查筛选、导出、时间轴、武器、构筑、照片和窄屏排版。页面不依赖网络。
- `npm run check:field-pressure` 检查追击、呼援、扑击和原有压力系统。`npm run check:field-routes` 检查统计口径、实付、满污、存读和九张地图。`-- --all` 换成固定的 90 张。`-- --holdout` 换成另一套 90 张，包含种子 0、1 和最大无符号 32 位整数。
- `npm run check:field-routes:legacy` 用改版前的配置与依赖摘要重建旧局，逐张核对 90 个实际种子和存档签名。`before.json` 与 `previous-policy.json` 是实施前记录，不随新表更新。
- `npm run check:field-routes:identity -- --all` 在 Node 和浏览器分别执行同一份地图配方，对齐 90 张地图的签名。也用真实战斗投影和准线组件核对旁敌、核心、追击和视野边界。它不启动一次行程。

## 重新取样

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

### 本次取样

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
