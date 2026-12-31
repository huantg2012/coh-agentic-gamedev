# 使用 COH

直接描述你想实现的效果和关心的细节。例如「让守灯人从慢走自然过渡到跑步，接入正式游戏。只检查配速和姿态。」

## 打开《最后的守灯人》

在 `coh` 分支的仓库根目录运行 `npm start`，从启动页进入正式游戏、模型陈列室、建模工坊、武器动作工坊、装备系统或[地图工坊](map-workshop.html)。地图工坊用正式生成器复现裂隙，编辑结果可导出为独立草案。进入「06 空间验证」可比较路线、试走草案并回看受伤和翻找位置。也能打开[离线裂隙图集](docs/qa/artifacts/rift-space/index.html)，选择一次实战再回工坊复现底图。详见[操作示例和验收记录](docs/qa/rift-space-p01.md)。开发命令和项目资料随游戏分支提供。

- 了解当前工作可查 `docs/progress/current-iteration.md` 和 `docs/progress/roadmap.md`。
- 查找已有功能可从 `docs/game-state/INDEX.md` 进入相应实现、系统规格或实机记录。
- 核对体验时说明想看的场景、机位、操作和验证范围。

## 可选工具

| 需要 | 使用方式 |
| --- | --- |
| 查询或维护功能地图 | 点名 `$game-state`，或直接运行[索引工具](guides/12-project-state.md) |
| 评审整款游戏或某个模块 | 点名 `$game-review` 并说明评审对象 |
| 处理或检查美术资源 | 按需使用 [art-pipeline](tools/art-pipeline/) |

## 维护框架

通用配置和模板先在 `master` 修改，再合入游戏分支。游戏分支独立维护具体玩法、内容和进度。参见[项目约定](CLAUDE.md)与[历史指南](guides/README.md)。
