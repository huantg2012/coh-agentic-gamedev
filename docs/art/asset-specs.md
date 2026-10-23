---
status: ACTIVE
created-by: art agent
created-date: 2026-07-22
last-modified: 2026-10-24
---

# 资产规格

## 同化控制新增资产登记（设计候选，COH-F054/039/023）

以下为2026-10-24候选，不覆盖旧目录的已实现状态。历史32px人物规格不能作为本批角色造型的上限。

- 六族角色模型、混合、功能锚点、动作、同源全身立绘和独立性能预算：[身体美术正文](assimilation-appearance-study.md#six-family-body-design)。世界局部画布以64×80为工程起点，立绘首件160×224；实际游玩尺度与碰撞不随画布扩大。
- 三类五件控制装备：24×24图标、32×32地上物、64×64详情立绘；同item跨品质同图，未知外壳不泄露身份。构造、挂载和分批数量：[物件美术正文](contaminant-item-icons.md#assimilation-control-equipment-art)。
- 源稿/导出/消费版本保持同一身份，当前没有这批新资产或正式加载入口。按B0-art首件通过后再定生产清单，不能以文档登记冒称资产齐备。

## 命名规范

### 视觉资产
```
[类型]-[区域]-[名称]-[变体/状态].png

类型：tile- | spr- | ui- | fx-
区域：pp- | rift- | shared-

示例：
  tile-pp-floor-concrete-01.png
  tile-rift-wall-crystal-straight.png
  spr-shared-player-idle-down.png
  spr-pp-module-core-healthy.png
  ui-hud-chaos-bar-bg.png
  fx-rift-contam-pulse-01.png
```

### 音频资产
```
[类型]-[场景]-[名称].[ogg|mp3]

类型：bgm- | amb- | sfx-
场景：pp- | rift- | ui- | shared- | impact-

示例：
  bgm-pp-isolation-drone.ogg
  sfx-ui-click.ogg
  sfx-shared-player-step-metal.ogg
  amb-rift-alien-atmosphere.ogg
```

## 视觉资产规格

| 类型 | 前缀 | 尺寸 | 格式 | 背景 | 说明 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| 环境 Tile | tile- | 32x32 px | PNG-8/24 | 不透明 | 排列为 512px 宽 tileset |
| 玩家 Sprite | （无 PNG） | 32×32 | 启动时绘制 | 透明 | 出击成品：`player-sprite-dense.ts` + `player-lamp-aura.ts`（DEC-068） |
| 敌人（渗透体） | （无 PNG） | 32×32 | 启动时绘制 | 透明 | **成品**（DEC-066）。碰撞仍 20。`src/entities/infiltrator-sprite.ts` |
| 敌人（改写体） | （无 PNG） | 32×48 | 启动时绘制 | 透明 | **成品**（DEC-066）。`docs/art/rewriter-sprite.md` |
| 敌人（覆盖体） | spr-rift-enemy- | 48x48 / 64x64 px | PNG-24 | 透明 | 未做；来源另议 |
| 可交互物（小） | spr- | 16x16 px | PNG-24 | 透明 | 薪柴、消耗品 |
| 可交互物（中） | spr- | 32x32 px | PNG-24 | 透明 | 撤离点标记 |
| 净化点模块 | spr-pp-module- | 64x64 / 96x96 px | PNG-24 | 透明 | 多状态（健康/受损/严重受损） |
| UI 元素 | ui- | 可变 | PNG-24 | 透明 | HUD 元素；简单几何优先代码绘制 |
| 粒子/特效 | fx- | 8x8 / 16x16 px | PNG-24 | 透明 | 小尺寸粒子图 |

## 后处理规格

> **管线输入的铁律**：后处理管线的输入是**单块 tile 或单个 sprite 的原始素材图**（一张输入图 = 一个原子资产）。整场景概念图/效果图只用于验证美术方向，**不作为资产喂给管线、不参与平铺**——把整场景图降采样成 32px 再平铺只会得到噪点。场景表现力来自运行时合成（多 tile + 过渡 tile + 覆盖层 decal + 光照 + 有限视野），详见 `docs/art-direction.md` §9.1 / §14。

正式视觉资产通过仓库根目录的 `tools/art-pipeline/` 在构建期离线处理，不属于游戏运行时 `src/` 的一部分。每类资产使用独立配置：

- 后处理配置：`docs/art/pipeline.*.config.json`
- 锁定色板：`docs/art/palette.json`（或由配置中的 `paletteFile` 指向的同目录色板文件）

配置至少声明输入与输出位置、处理阶段及其顺序、目标尺寸和机器验收条件；常用阶段包括去背、调色、降采样、色板量化与裁切补齐。锁定色板定义本游戏允许写入最终资产的颜色集合，供量化与验收共同使用。具体色值、尺寸和阈值由本项目的美术方向及资产需求确定，不写入通用工具。

- **美术 Agent**：为正式资产产出和维护后处理配置、锁定色板及验收标准。
- **程序 Agent**：运行 `npm run art:postprocess -- --config <配置路径>` 与 `npm run art:verify -- --config <配置路径>`，按验证命令退出码确认机器验收结果。
- **人**：运行外部生图工具，并在机器验收通过后完成最终审美判断。

### Spritesheet 规格

- Tileset 宽度固定 512px（每行 16 个 32x32 tile）
- 角色 spritesheet 为水平条带（horizontal strip），一行排列所有帧。**渗透体 / 改写体没有 spritesheet**（DEC-066）。玩家出击是程序加厚像素 + 灯尘（DEC-068），不是方块人。角色 HOW：`docs/art/actor-pixels.md`。
- 帧间无间距（或固定 0px spacing, 0px margin）
- 文件尾部不留多余空白行

### 渲染规格

| 参数 | 值 |
| ---- | -- |
| 游戏逻辑分辨率 | 640x480 (20x15 tiles) |
| 渲染缩放 | 2x |
| 实际画布尺寸 | 1280x960 |
| 缩放插值 | Nearest Neighbor（像素锐利） |

## 音频资产规格

| 类型 | 前缀 | 时长 | 主格式 | 备用格式 | 码率 | 采样率 | 循环 |
| ---- | ---- | ---- | ------ | -------- | ---- | ------ | ---- |
| BGM | bgm- | 90-180s | OGG | MP3 | 128kbps | 44.1kHz | 是（crossfade 首尾） |
| 环境音 | amb- | 30-120s | OGG | MP3 | 96kbps | 44.1kHz | 是（无缝） |
| UI 音效 | sfx-ui- | 0.03-0.4s | OGG | MP3 | 128kbps | 44.1kHz | 否 |
| 游戏音效 | sfx- | 0.1-1.5s | OGG | MP3 | 128kbps | 44.1kHz | 否（少数循环） |

### 响度标准

| 类型 | 目标 LUFS | 峰值上限 (dBTP) |
| ---- | --------- | --------------- |
| BGM | -24 ~ -20 | -3 |
| 环境音 | -28 ~ -24 | -6 |
| UI 音效 | -18 ~ -14 | -1 |
| 游戏音效 | -20 ~ -16 | -1 |

## 目录结构

```
assets/
├── tilesets/
│   ├── pp-tileset.png
│   └── rift-tileset.png
├── sprites/
│   ├── player.png              ← 出击玩家现行是程序像素，不是这张 PNG
│   ├── enemy-infiltrator.png   ← 不存在；成品是程序像素（DEC-066）
│   ├── enemy-rewriter.png      ← 不存在；成品是程序像素（DEC-066）
│   ├── enemy-overwriter.png
│   ├── interactables.png
│   └── pp-modules.png
├── ui/
│   ├── hud-elements.png
│   └── icons.png
├── fx/
│   └── particles.png
├── audio/
│   ├── bgm/
│   ├── ambient/
│   └── sfx/
│       ├── ui/
│       ├── player/
│       ├── enemy/
│       └── system/
└── _sources/              ← AI 生成原文件 + prompt 记录（不进 build）
```

## 文件大小预算

| 类别 | 预算 | 说明 |
| ---- | ---- | ---- |
| 全部 Tileset | < 500KB | PNG-8 极受限调色板，压缩率高 |
| 全部 Sprite | < 300KB | 小尺寸、少帧数 |
| UI 资产 | < 100KB | 大部分用代码绘制 |
| 全部音频 | < 5MB | BGM 体积最大（约 1-2MB 每首） |
| **总资产** | **< 8MB** | 首屏 < 2MB（按场景按需加载） |
