# 守灯人制作工具

[阶段成果、源文件与实机检查](../../docs/art/workshop/keeper-review-01/README.md)对应 COH-F048 和 COH-F039。所有命令均从仓库根目录执行。产出先写入临时目录，避免改动已留档的版本和评审。

## 重新建模

本次使用 Blender 5.2.2 LTS 自带的 Python 与 NumPy。脚本从第 03 步的 `keeper-fit.blend` 读取 A 姿势网格、关节和权重。脚本将毫米转换成 Blender 使用的米。角色面朝 Blender 的 −Y，导出后面朝 Three.js 的 +Z，向上为 +Y。

```bash
BL=/Applications/Blender.app/Contents/MacOS/Blender
OUT="$(mktemp -d)"
echo "$OUT"
build_keeper_stage() {
  "$BL" -b --factory-startup --disable-autoexec --python-exit-code 1 \
    -P tools/keeper/build.py -- --out "$OUT" "$@"
}
build_keeper_stage --name rig       --stage 4 --blend
build_keeper_stage --name clothes   --stage 5
build_keeper_stage --name gear      --stage 6
build_keeper_stage --name binding   --stage 7 --clips 行走 坐下与起身 举灯观察
build_keeper_stage --name animation --stage 8
build_keeper_stage --name final     --stage 10 --blend
for scene in rig final; do
  "$BL" -b --disable-autoexec "$OUT/$scene.blend" --python-exit-code 1 -P tools/keeper/check.py
done
```

- `outfit.py` 生成服装裁片、披肩、内襟与腰包。`portrait.py` 生成头颈、滤面、软管、背罐和背带。`accessories.py` 生成手套、靴子与灯。
- `motion.py` 由脚跟、脚掌和膝盖方向求解腿部动作，再调节骨盆、肩颈和手臂。`bake.py` 将每一帧的姿态写入骨骼曲线。提灯按握点加速度和重力做阻尼摆动。衣摆与腰包按步态和屈髋程度跟随。
- `surface.py` 定义材料基础色。`patina.py` 根据固定种子生成纹理，用周边表面的遮蔽程度调整顶点色。源文件保留可编辑的材质节点和单件网格。导出时才合并网格并按材质分组，写入每个顶点最多四根骨骼的权重。
- 09 与 10 共用 `final.glb`。10 的归档名为 `keeper.glb` 和 `keeper.blend`。若手工调整 Blender 文件，另存一份再导出，重新生成会从第 03 步开始。生成脚本在导出后整理动作顺序，把随手移动的灯芯写入 glTF 的点光源扩展。泵站复用原有灯光，按灯芯世界坐标更新位置。

## 单独更新净化点慢走和跑步

调整 `motion.py` 中的步态后，使用第 08 步烘焙两段骨骼动画。临时文件只需要原骨架和配件网格。该阶段跳过贴图生成，仍会记录衣摆、腰包和提灯的运动。`--quick` 会关闭动画烘焙，这里请保持默认设置。

```bash
OUT="$(mktemp -d)"
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P tools/keeper/build.py -- --stage 8 --only accessories --out "$OUT" --name pace --clips 慢走 跑步
python3 tools/keeper/merge-pace.py "$OUT/pace.glb" public/haven/keeper-v3.glb
```

`merge-pace.py` 使用 Python 3 标准库。每次合并都从 `docs/art/workshop/keeper-review-01/keeper.glb` 读取原始守灯人，按骨骼名称匹配动画轨道，将慢走和跑步依次附在原七段动作之后。脚本只写入指定的输出文件。正式模型的网格、蒙皮、材质、贴图和灯芯沿用归档数据。重复执行时，脚本会从归档重新生成正式文件，正式文件中另行修改的内容不会保留。

## 图片、视频与浏览器检查

开发服务默认使用 `http://127.0.0.1:3177/`。可通过 `SHOWROOM_URL` 指定其他端口。浏览器脚本使用 Playwright，可设置 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指定本机模块入口及 Chrome 可执行文件。

```bash
node tools/keeper/plates.mjs "$OUT"
node tools/keeper/views.mjs "$OUT/final.glb" "$OUT/frames" '{"reel":true,"w":840,"h":920,"cols":[0]}'
ffmpeg -framerate 30 -i "$OUT/frames/%04d.jpg" -an -c:v libx264 -pix_fmt yuv420p -crf 16 -preset fast -movflags +faststart "$OUT/keeper.mp4"
node tools/qa/check-keeper.mjs
KEEPER_SHOTS="$OUT/haven" node tools/qa/check-keeper-haven.mjs
```

`plates.json` 保存每张图使用的机位、动作和归一化时间。渲染脚本使用项目内的 Three.js 加载真实 GLB。短片以每秒 30 帧输出 819 帧。这里只在编码短片时需要带 H.264 编码器的 FFmpeg。

两项浏览器检查读取工坊已收录的版本。第一项会阻止工坊写入，逐项检查图片、转台、骨架和片段。第二项在独立浏览器环境里经过主菜单进入泵站，使用实际按键、拖动和滚轮检查坐起与移动。静态复测时用 HTTP 服务提供 `npm run build` 生成的目录，将 `SHOWROOM_URL` 指向该服务再运行两项检查。
