# COH

COH is a workspace for building games with an AI assistant. Describe the experience you want, the scope of the change and how you want to judge the result. The assistant can work directly from the relevant code, assets and design notes.

[Getting started · 中文](START-HERE.md) · [Browser guide](START-HERE.html) · [Project conventions](CLAUDE.md)

## Branches

- `master` contains the reusable framework, document templates and standalone tools.
- `coh` contains *Last Lamplighter* (《最后的守灯人》).

## 启动 Last Lamplighter · Launcher

先安装 Node.js 和 npm，在 `coh` 分支的项目根目录运行以下命令。

```sh
npm start
```

在 macOS 上，也可以在访达中双击项目根目录下的 [启动最后的守灯人.command](启动最后的守灯人.command)。

首次启动时，脚本会按需安装依赖。它会复用已有的本地服务或启动新服务，然后打开浏览器。若浏览器没有自动打开，请访问终端打印的地址，通常是 [本地启动页](http://127.0.0.1:3177/launcher.html)。

启动页提供正式游戏、模型陈列室、建模工坊、武器动作工坊、装备系统和**地图工坊**。运行本地服务的终端窗口需要保持打开，按 `Ctrl+C` 即可停止服务。

在地图工坊生成底图后，可以修改地形、设施、物资、敌群和天气，再进入「06 空间验证」比较路线与视线。第一人称试玩使用独立的内存存档。可按[地图验收步骤](docs/qa/rift-space-p01.md#建议复现顺序)在同一个位置试走桥面与桥下。

## Optional tools

- [Game state](.agents/skills/game-state/SKILL.md) maps player-facing features to sources and evidence. Its Node.js scripts also run independently.
- [Game review](.agents/skills/game-review/SKILL.md) helps assess a game or a specific part of it.
- [Art pipeline](tools/art-pipeline/) provides standalone processing and validation for game assets.

The two project skills are available by explicit request. Earlier role-based workflows are documented in [the historical guides](guides/README.md).

## License

This framework is part of an active development project. License TBD.
