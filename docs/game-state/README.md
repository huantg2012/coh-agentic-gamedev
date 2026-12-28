# Game State · 从玩家选择查到实现

**先打开[同化与疗愈](knowledge/COH-F054.html)。** 这是首个完整样板。浏览器断网可用，试算不读写游戏存档。想了解其他系统，可以从[全局地图](atlas.html)或[功能索引](INDEX.md)进入。

| 想回答的问题 | 从哪里看 |
| --- | --- |
| 为什么玩家会主动疗愈？ | 在[玩法抉择](knowledge/COH-F054.html#choice)里对照四种决定，先看消耗，再看两地结果。 |
| 玩家从哪里接触它，怎么知道自己的选择生效了？ | 沿[玩家旅程](knowledge/COH-F054.html#journey)点开实机图。每一步都能展开实现、回归测试和原始证据。 |
| 为什么只让一个来源生效？改了会波及谁？ | 在[规则与关联](knowledge/COH-F054.html#rules)按原则、函数或文件搜索。选择关联系统，再查设计取舍和已搁置方案。 |
| 调一个值，结果会怎样？ | [试算](knowledge/COH-F054.html#sim)可以改身体、去向和档位。[迭代](knowledge/COH-F054.html#diff)会在相同条件下对比两版参数。 |
| 实际玩过吗？ | [实测](knowledge/COH-F054.html#proof)列出测试版本、同图对照、固定条件和仍需真人验证的问题。 |

## 日常只维护变化的事实

| 这次改了什么 | 要做的事 |
| --- | --- |
| 无关内容 | 不用更新知识文件。`npm run build` 前会自动做增量检查，知识提醒不会卡住游戏构建。 |
| 只调 `data/assimilation.csv` 已有数值 | 运行 `npm run state:sync`。它调用原有生成器，更新正式表、候选表的输入指纹、试算和导览，执行原则断言。无需改写示例、填写报告或重设基线。 |
| 改玩法实现，或调整规则和价格 | 运行 `npm run state:audit` 看命中的原则、代码、测试和证据。只改发生变化的[有效规格](../specs/system-assimilation-healing.md)与相应断言。移动入口或更换证据时再改[引用索引](knowledge/COH-F054.json)。 |
| 只想看这次迭代 | `npm run state:guide -- --since HEAD` 生成 `knowledge/COH-F054.local.html`，不会覆盖共享导览或试算页。也可给任意本地 Git 版本。 |
| 新增实测 | 在 [evidence.json](evidence.json) 保留版本、范围、限制与产物，在功能和引用索引中选用新记录。旧证据保留原结论。只在玩家流程或需要证明的画面变化时重拍相关步骤。 |

`npm run state:guide` 用当前工作区刷新共享导览，自动生成的 HTML 不用手改。单独的[试算页](../design-notes/assimilation-worlds.html)保留已有交互外壳，构建器只替换其 `rules` 脚本。离线快照无法监听仓库。运行 `npm run check:assimilation-primary` 时会自动严格检查导览与断言，再执行同化专项回归。`npm run state:guard -- --full` 可单独运行前一部分。

## Agent 接手与复核

1. 先以功能号或改动入口定位。`npm run -s state:trace -- --feature COH-F054 --json` 返回玩法意图、当前原则、旅程、相关系统、决策和已知限制。`npm run -s state:trace -- --find healingReadout` 反查函数，也可传 `ASSIM-06`、文件、测试或证据编号。`npm run -s state:audit -- --since HEAD --json` 给出改动影响与证据适用性。历史差异和未复核差异分开看。
2. 程序读[地图登记](atlas.json)、[功能记录](features/assimilation.json)、规格里有效章节与正式入口。规格说明应该怎样，代码和表格决定实际怎样，实测记录只证明当时做过什么。发生冲突就记录差异、核对设计并修正来源。不能根据旧截图反推现行规则，不能把离线断言当成真人验收。
3. `state:audit` 和独立 `state:guard` 返回码为 `0` 时，所选范围一致或只有参数调整。`1` 表示引用、数据、断言或派生页失效，先修复或刷新再检查。`2` 表示该功能需要复核。`state:audit` 本身只查来源，不运行玩法。`state:guide` 会保留待复核提示并以 `2` 结束。
4. 只在出现需要复核的变更时，查看 `npm run state:audit -- --feature COH-F054`，核对列表，运行相关测试并记录仍未验证的部分。确认这批变动后，执行 `npm run state:review -- --feature COH-F054 --reviewed --fingerprint <本次复核指纹>`。命令再次校验内容、范围和原则断言，写入该功能的 `.review.json` 并刷新导览。中途改动会使旧指纹失效。该操作不改历史证据或全局基线。

日常检查比较 Git 已提交、暂存、工作区和未跟踪改动。大文件只核对登记的函数、方法及其直接引用的声明。完整检查还会提示再下一层的关联。动态调用、未登记的新入口、实际可玩性与设计意图仍需人判断。历史提交不可用时会标为未知。数值对照固定当前公式与巡兵配置，只替换历史同化参数。旧表缺字段就不推算。

## 接入下一个系统

沿用 Game State 的功能号和证据号。简单功能继续使用原地图。只有跨系统、需要持续解释的玩法才增加 `knowledge/<功能号>.json`。

- 在原规格的现行正文里写清目的。为关键选择分配稳定编号，格式如 `- **ASSIM-06** 玩家确认前能看见消耗和后果。` 已发布编号不挪作他用。保留旧方案时放在归档折叠段中。导览读取首个 `<details` 之前的一、二级标题。旅程以首段作摘要，正文可展开，单独的延伸阅读链接不计入复核。取舍和待验证项读取整节。
- 复制[引用索引](knowledge/COH-F054.json)的结构。`purpose`、`section`、`tradeoffs`、`unknowns` 都是标题。每个旅程节点列相关规则号、`文件#声明`、测试与证据，按顺序放 PNG。第一张图用于该步主画面。测试文件写 `contract('编号', 检查函数)`，从正式模块运行。复用已有回归，不重复搭建整套测试。
- 同一功能的旅程、图证、反查、规则差异、复核和地图链接自动生成。有必要做数值试验的系统才在 `tools/game-state/guide.mjs` 增加正式规则适配。第一次做完按上面的复核流程登记，再运行 `npm run state:view` 发布入口。维护工具本身用 `npm run state:test` 和 `npm run state:browser` 验证，浏览器路径可设 `CHROME_PATH`。

## 全局地图

`npm run state:check` 查全库来源和覆盖。`npm run state:impact -- --feature COH-F054` 查看上下游，`--since HEAD` 查全局文件影响。`state:index` 只刷新文本索引，`state:view` 同时刷新地图和导览。项目层复用 [Game State 协议与渲染器](../../.agents/skills/game-state/SKILL.md)，用 Git 批量查询历史文件，避免逐个启动进程。

全局记录从 2026-09-20 的[首次盘点](../qa/game-state-bootstrap.md)逐步扩充。它按已声明范围扫描，无法保证穷尽所有行为。全局检查返回 `2` 时仍有来源变化或未登记文件。只有完成全库核对后才可以使用 `npm run state:baseline`，维护单个系统无需运行它。
