# 余烬脊 · 倒灰窑场

[八张原画和实际提示词](references.md) · [制作阶段](../../model-showroom.html?study=workshop&model=kilns&stage=concept) · [重污染漫游](../../model-showroom.html?study=kilns&grade=severe&view=grove) · [实机与验证记录](../../docs/qa/cinder-ridge.md)

## 画面从哪里来

内置 imagegen 绘制整关、窑群、地表与瓷巢、窑工双人图、两张角色三视图、兽形和群落。建模时对照原画确定比例、轮廓、颜色和连接方式。游戏只读取三维资产、程序生成的表面和实际关卡数据。

| 对象 | 建模来源与脚本 | 成品与工程 |
| --- | --- | --- |
| 负窑人 | [三视原画](../../docs/art/workshop/kilns-stoker-views-01/stoker.png) · [建模](stoker.py) | [实际转面](../../docs/art/workshop/kilns-stoker-views-01/orthographic.webp) · [Blender](../../docs/art/workshop/kilns-stoker-binding-01/stoker.blend) · [GLB](../../public/cinder/stoker.glb) |
| 司风者 | [三视原画](../../docs/art/workshop/kilns-reader-views-01/reader.png) · [建模](reader.py) | [实际转面](../../docs/art/workshop/kilns-reader-views-01/orthographic.webp) · [Blender](../../docs/art/workshop/kilns-reader-binding-01/reader.blend) · [GLB](../../public/cinder/reader.glb) |
| 掘灰獾、瓷腹蠹 | [原画](../../docs/art/workshop/kilns-beasts-concept-01/beasts.png) · [建模](beasts.py) | [Blender](../../docs/art/workshop/kilns-beasts-binding-01/beasts.blend) · [GLB](../../public/cinder/beasts.glb) |

两名窑工沿用[负晶行者](../../docs/art/workshop/rift-bearer-binding-02/bearer.blend)与[鸣骨祭司](../../docs/art/workshop/rift-choir-binding-02/choir.blend)工程中的人体、布料基础、权重、骨架和五段动作。原始人体来自 [Dan Ulrich 的 CC0 网格](../../docs/art/workshop/keeper-body-01/README.md)。[构建脚本](build.py)选出需要的基础网格，分部位处理表面，再装上新做的头脸、负重、风轮和分档瓷甲。[forming.py](forming.py)处理曲面和关节权重，[firing.py](firing.py)生成表面纹理与遮蔽。掘灰獾和瓷腹蠹从截面和关节独立建模，游戏根据实际位移与动作状态计算足端。守灯人的双臂、提灯和装备继续使用原第一人称资源。

[场景入口](../../src/systems/cinder/ridge.ts)根据本次地图布置地表、岩体和窑群。[倒灰](../../src/systems/cinder/updraft.ts)从每个空洞的真实边线上升。[窑场](../../src/systems/cinder/works.ts)安排外围建筑、烟道和索道。[天幕](../../src/systems/cinder/ash-sky.ts)和[表面](../../src/systems/cinder/fired.ts)使用着色器。[瓷巢和回风钟](../../src/systems/cinder/landmarks.ts)跟随翻找与撤离状态。[群落](../../src/systems/cinder/colonies.ts)与[现场渲染](../../src/systems/crystal/colonies.ts)共用接触区域。

## 在临时目录重建

本轮使用 Blender 5.2.2 LTS。在仓库根目录执行。`BLENDER` 指向 Blender 程序。以下步骤只输出到新建目录。

```sh
output="$(mktemp -d)"
"$BLENDER" --background --factory-startup --python-exit-code 1 --python tools/cinder/build.py -- stoker --out "$output"
"$BLENDER" --background --factory-startup --python-exit-code 1 --python tools/cinder/build.py -- reader --out "$output"
"$BLENDER" --background --factory-startup --python-exit-code 1 --python tools/cinder/beasts.py -- --out "$output"
```

加 `--proof` 可做小样。正式导出保留两名窑工的素模、骨架、衣装、装具、成品和源文件。兽形工程把两种生物分别挂在独立根节点下。每个成品都包含三个污染档，游戏和工坊只显示所选档。

`node tools/cinder/publish.mjs "$output"` 会校验正式 GLB 的关键节点、动作或污染档，写入 `public/cinder` 和首版工坊对应文件。可先追加 `--check` 对比本地已有的导出物和游戏资源，这个选项只读。已有评审的版本应保留原文件并通过工坊提交新版本。修改[生物表](../../data/cinder-fauna.csv)后用 `node tools/cinder/codegen.mjs` 重新生成数据。

## 复核

`npm run check:cinder` 在本地检查旧配方、三档生成、场景与碰撞、取空状态、绑定、落足和资源一致性。`fixtures/pre-kilns.json` 来自重做前的 `48fcc08ca`，保存中污染种子 92 的第 14 版配方。它不含玩家存档。

浏览器脚本使用独立的 Playwright 环境，`DEV_URL` 指向本项目的 Vite 开发服务。若 Playwright 与 Chrome 位于项目外，分别将 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指向模块入口和程序。以下图和数据仍写入临时目录。

```sh
export TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json
for grade in low medium severe
do
  node --import tsx tools/crystal/route.mjs "$output/paths/$grade" "$grade" --kilns
done
node tools/crystal/blockout.mjs "$output/grey" --kilns
node tools/cinder/elevations.mjs "$output/views"
node tools/crystal/plates.mjs "$output/plates" --kilns
node tools/cinder/tour.mjs "$output/tour"
node tools/cinder/check-workshop.mjs
CAPTURE_DIR="$output/walk" node tools/crystal/grade-walk.mjs --kilns --resume
CAPTURE_DIR="$output/fights" node tools/crystal/encounter-smoke.mjs --kilns
```

如需重录[窑场短片](../../docs/qa/artifacts/cinder-ridge/kilns.mp4)，将 `DEV_URL` 指向运行中的发行包预览服务。脚本在独立漫游页按每秒 24 帧逐帧推进场景，使用工坊的相机控制器。以下合成步骤需要带有 libx264 的 FFmpeg。

```sh
node tools/cinder/reel.mjs "$output/frames"
ffmpeg -framerate 24 -i "$output/frames/%04d.png" -frames:v 636 -an -c:v libx264 -crf 20 -pix_fmt yuv420p -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709' -x264-params 'colorprim=bt709:transfer=bt709:colormatrix=bt709:aq-mode=3' -preset slow -movflags +faststart "$output/kilns.mp4"
```

工坊检查也可以指向构建后的预览服务。漫游与测试将种子固定为 92，正式游戏按当次出发生成。步行检查通过键鼠走到撤离点。近身检查仅将守灯人放在目标能感知的可站立点，用实际行为和画面核对动作。
