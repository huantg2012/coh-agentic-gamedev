# COH 项目约定

按用户希望玩家获得的体验和本次交付范围选择实现方法。直接处理任务，按需查看相关代码、素材和设计记录。用户点名时再使用项目技能。旧指南中的分工、模型选择和制作流程仅供历史参考。

- 通用框架在 `master` 维护，再合入游戏分支。具体游戏的实现、数据和进度留在游戏分支。
- 策划数据从 `data/*.csv` 生成。规则变化时原地更新相应系统规格。同一系统保留一份有效规格。
- 以玩家实际入口判断接入情况。按风险和用户指定范围验证，说明实际观察和仍待确认的部分。试玩遵循用户授权，使用隔离存档。

改动游戏 UI 前先读[游戏 UI 规范](docs/design-notes/ui-art-overhaul.md)，对照相邻的正式界面。交付时核对实际画面、键鼠、退出路径，以及首屏能否看清对象、代价和后果。

需要了解项目现状时，可查 `docs/progress/current-iteration.md`、`docs/game-state/INDEX.md` 和对应实现。开发入口见 [START-HERE.md](START-HERE.md)。

从[游戏现状地图](docs/game-state/atlas.html)看玩家循环和系统关系。[同化与疗愈](docs/game-state/atlas.html#COH-F054)是完整样板。改动玩法前可用 `npm run -s state:trace -- --find 文件名或函数名` 查设计和实测。启动、开发和构建前会自动检查来源并按需刷新地图。改规则时用 `npm run state:audit` 核对影响，只复核命中的功能。调参也可直接运行 `npm run state:sync`。无需重置全局基线或逐件登记资料。详见 [Game State 维护说明](docs/game-state/README.md)。

涉及装备、污染物、功能性消耗品、武器动作、裂隙关卡、敌群、战斗需求或污染节奏时，先查 [COH-ARS-01 至 09 后续要求](docs/tasks/arsenal-field-requirements.md)。关卡、敌群、撤离和污染节奏任务须先读 **[COH-ARS-03 武器与关卡配套](docs/tasks/arsenal-field-requirements.md#field)**。正式新行程用 `data/rift-field-pressure.csv`、`data/rift-field-encounters.csv` 和 `data/rift-titans.csv`。改动后用 `npm run generate:field-pressure` 生成，运行 `npm run check:field-pressure` 与 `npm run check:field-routes`。参照[实测记录](docs/qa/keeper-field.md)分别验证可选择的遭遇、实际交战与带货撤离。

正式新行程使用[装备规则](docs/specs/system-player-weapons.md)与[统一库存](docs/specs/system-field-inventory.md)，策划表在 `data/arsenal-*.csv`。启动页的「装备系统」打开 `equipment.html`，用正式数据查物件、代价、动作与构筑。保留[总案](docs/design-notes/keeper-arsenal.md)、[公共效果](docs/design-notes/keeper-effects.md)、[构筑对照](docs/design-notes/keeper-builds.md)与[原能力和破封](docs/design-notes/contaminant-consumables.md)作为设计依据。新增实物先组合公共规则，逐件核对异化代价和武器动作。恢复和原能力须共用同一件污染物。执行 `npm run check:arsenal` 验算规则。`npm run check:arsenal:browser` 用隔离档验入口，附加 `-- weapons` 可逐把检查实战。见[检查路径与范围](docs/qa/arsenal.md)和[逐件动作、持握及命中](docs/qa/artifacts/arsenal/index.html)。

**所有新模型与改版都必须先走[建模工坊流程](docs/dev/model-showroom.md#制作阶段)。** 开工时参考[建模精研](docs/dev/model-showroom.md#建模精研)和[开工提纲](docs/dev/model-brief.md)，先说明原用途、环境变化与玩家要做的判断，再决定结构。改版时沿制作依据回看采用的图稿，继承设计理由，按新对象重定形态与尺寸。行装按[行装归档说明](docs/art/outfit/README.md)执行。先有造型原画与独立的正侧背结构设计，再据图制作素模。穿戴件还须绑定并检查动作，之后处理材质与整体验收。只从工坊已归档的成品发布游戏模型和物品图。禁止直接向正式目录生成模型，禁止用模型渲染图倒补前序设计。修订另存版本，制作人评审状态只由制作人填写。
