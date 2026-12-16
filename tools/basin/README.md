# 破膜盆地 · 悬潮船墓

[十张设计原画和提示词](references.md) · [整关制作记录](../../model-showroom.html?study=workshop&model=soundings&stage=concept) · [重污染走览](../../model-showroom.html?study=soundings&grade=severe&view=grove) · [实机与检查记录](../../docs/qa/ruptured-film.md)

## 造型与源文件

整关原画先确定低视点下的海面、船和透光膜，再拆分成船舶、礁岸、器物、船员、兽形与六种危险群落。原画保留在工坊。运行时使用地图生成器输出的地形、三维模型和实时材质。

| 对象 | 参考和建模 | 工程与成品 |
| --- | --- | --- |
| 负蚌潜夫 | [三视原画](../../docs/art/workshop/soundings-diver-views-01/diver.png) · [建模脚本](diver.py) | [正交转面](../../docs/art/workshop/soundings-diver-views-01/orthographic.webp) · [Blender](../../docs/art/workshop/soundings-diver-binding-01/diver.blend) · [GLB](../../public/basin/diver.glb) |
| 听潮妇 | [三视原画](../../docs/art/workshop/soundings-cantor-views-01/cantor.png) · [建模脚本](cantor.py) | [正交转面](../../docs/art/workshop/soundings-cantor-views-01/orthographic.webp) · [Blender](../../docs/art/workshop/soundings-cantor-binding-01/cantor.blend) · [GLB](../../public/basin/cantor.glb) |
| 鳍鬣獭、寄舟蟹 | [双兽原画](../../docs/art/workshop/soundings-beasts-concept-01/beasts.png) · [建模脚本](littoral.py) | [Blender](../../docs/art/workshop/soundings-beasts-binding-01/beasts.blend) · [GLB](../../public/basin/beasts.glb) |

[制作入口](make.py)复用项目已有的人形素模、动作骨架和[余烬脊导出工具](../cinder/build.py)。[壳与装具](shellwork.py)、[铜锈和盐渍](tarnish.py)由盆地的制作脚本生成。模型包含三档附着物。人形使用骨骼动画，兽形由[程序步态](../../src/systems/crystal/animal-motion.ts)驱动步足、钳和尾。生物名称和效果来自[盆地生物表](../../data/basin-fauna.csv)，修改表后执行 `node tools/basin/codegen.mjs`。

[场景入口](../../src/systems/basin/basin.ts)读取本局的地形、通行范围和出入口。[泄口](../../src/systems/basin/clefts.ts)沿空洞边线生成暗水、壳缘和破膜。[悬船](../../src/systems/basin/dividend.ts)与[覆舟](../../src/systems/basin/keel.ts)分居两端。[悬海](../../src/systems/basin/tide.ts)、[银鱼](../../src/systems/basin/shoal.ts)和[湿滩倒影](../../src/systems/basin/refraction.ts)随视角与时间变化。[藏薪蚌和浮灯](../../src/systems/basin/landmarks.ts)直接读交互状态。[危险群落](../../src/systems/basin/colonies.ts)沿用现场的占地与密度场。

## 在临时目录重建模型

本轮使用 Blender 5.2.2。将 `BLENDER` 指向 Blender 可执行程序，以下命令在项目根目录执行。

```sh
output="$(mktemp -d)"
for role in diver cantor beasts
do
  "$BLENDER" --background --factory-startup --python-exit-code 1 --python tools/basin/make.py -- "$role" --out "$output"
done
```

加 `--proof` 可以只导出低精度小样。正式导出时，人形还会保留素模、骨架、服装和装具四份阶段模型。`node tools/basin/publish.mjs "$output" --check` 逐字节核对同一批导出物、归档和游戏文件。去掉 `--check` 会在检查整批模型后覆盖 `public/basin` 和工坊首版模型文件。已评审的版本应保留原文件，后续版本另行归档。

## 关卡与工坊复核

`npm run check:basin` 检查生成表、旧配方恢复、三档新地图、脚下与眼高的遮挡边线、搜寻与撤离状态、骨架和足底位置。`fixtures/pre-basin.json` 是此次接入前从工作区生成的第 14 版中污染配方，种子 156。它不含个人游戏存档。

浏览器检查使用独立的 Playwright 环境。开发服务用 `DEV_URL` 指定。可通过 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 使用项目外的 Playwright 与浏览器。近身测试需要支持鼠标锁定的 Chrome。以下产物都写入临时目录。

```sh
export TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json
node --import tsx tools/basin/check.ts 17 20261216 4294967295
for grade in low medium severe
do
  node --import tsx tools/crystal/route.mjs "$output/paths/$grade" "$grade" --basin
done
node tools/crystal/blockout.mjs "$output/grey" --basin
node tools/basin/elevations.mjs "$output/views"
node tools/crystal/plates.mjs "$output/plates" --basin
node tools/basin/tour.mjs "$output/tour"
node tools/basin/check-workshop.mjs
CAPTURE_DIR="$output/walk" node tools/crystal/grade-walk.mjs --basin --resume
CAPTURE_DIR="$output/fights" node tools/crystal/encounter-smoke.mjs --basin
mkdir -p "$output/vision"
CAPTURE_DIR="$output/vision" node tools/crystal/vision-smoke.mjs --basin
```

`grade-walk.mjs` 使用键鼠从净化点走到裂隙入口，验证翻找、中断、续局、撤离与结算。`encounter-smoke.mjs` 另开临时局，把玩家放到目标能感知的可站立位置，记录正式行为驱动的追近和攻击。工坊与定点检查请求种子 156。正式出发随机选关和取种。

## 重录漫游短片

将 `DEV_URL` 指向发行包预览地址。独立的漫游页使用现场相机控制器，按每秒 24 帧推进动画。以下命令需要能编码 H.264 的 FFmpeg。

```sh
node tools/basin/reel.mjs "$output/frames"
ffmpeg -framerate 24 -i "$output/frames/%04d.png" -frames:v 816 -an -c:v libx264 -crf 19 -pix_fmt yuv420p -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709' -x264-params 'colorprim=bt709:transfer=bt709:colormatrix=bt709:aq-mode=3' -preset slow -movflags +faststart "$output/soundings.mp4"
```
