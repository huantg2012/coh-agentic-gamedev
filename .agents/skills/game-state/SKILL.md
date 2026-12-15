---
name: game-state
description: 仅在用户点名 game-state 时使用。查询或维护游戏功能索引、依赖、接入情况和验证记录，按需生成离线全貌图。
---

# 游戏现状地图

根据请求选择工作范围。查询时从 `docs/game-state/INDEX.md` 或相关功能文件找到入口，再对照当前实现和记录。更新时修改对应的文本源，保留已有证据的日期、适用范围和未决事项。区分设计、正式接入、工作进度和实际验证。

索引入口是 `docs/game-state/atlas.json`。维护时可查[字段格式](references/format.md)和[索引协议](references/protocol.md)。`INDEX.md` 与 `atlas.html` 由同一组文本生成。

## 独立命令

在仓库根目录按需执行。脚本使用 Node.js 18 或更高版本。

```sh
node .agents/skills/game-state/scripts/game-state.mjs init --root .
node .agents/skills/game-state/scripts/game-state.mjs check --root .
node .agents/skills/game-state/scripts/game-state.mjs impact --root . --feature FEATURE_ID
node .agents/skills/game-state/scripts/game-state.mjs impact --root . --since REF
node .agents/skills/game-state/scripts/game-state.mjs render --root . --index-only
node .agents/skills/game-state/scripts/game-state.mjs render --root .
```

首次建图用 `init`。查询影响范围用 `impact`。更新文本源后用 `render --index-only` 刷新索引，需要离线 HTML 时用 `render`。可用 `--atlas` 指定其他入口。

`check` 返回 0 表示结构与登记来源一致，1 表示格式或引用错误，2 提示来源漂移、基线缺失或存在未登记文件。只在实际核对全部变动后用 `node .agents/skills/game-state/scripts/game-state.mjs baseline --root . --reviewed` 记录指纹。验收结论来自对应版本的实际验证。
