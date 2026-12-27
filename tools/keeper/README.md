# 守灯人制作工具

[第 04 版的站姿与实机检查](../../docs/art/workshop/keeper-review-04/README.md)沿用[首版](../../docs/art/workshop/keeper-review-01/README.md)的原画、三视图、素模和骨架。工坊保留了[第 02 版](../../docs/art/workshop/keeper-review-02/README.md)和[第 03 版](../../docs/art/workshop/keeper-review-03/README.md)供对照。所有命令均从仓库根目录执行。产出先写入临时目录，避免改动已留档的版本和评审。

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

## 步态与发布

调整 `motion.py` 中的步态后，可在第 08 步只烘焙两段骨骼动画来预览。此时要保留外套，检查跑步时脚跟与后摆之间的间距。`--quick` 会关闭动画烘焙，预览时请保持默认设置。

```bash
build_keeper_stage --name pace --stage 8 --clips 慢走 跑步
```

第 08 和 10 步完整导出时会一次性写入九段动作。第 10 步运行 `check.py` 后，将该版本的模型与源文件另存到工坊，正式目录的 `public/haven/keeper-v3.glb` 从整体验收归档中的 `keeper.glb` 复制。历史工具 `merge-pace.py` 只用于复现首版，运行它会重新带入首版的旧披肩和站姿。

## 图片、视频与浏览器检查

浏览器脚本默认使用仓库的 `playwright-core` 和本机 Chrome，可设置 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH` 指定其他路径。将 `SHOWROOM_URL` 和 `DEV_URL` 设为本次开发服务的地址，脚本默认访问 `http://127.0.0.1:3177/`。

```bash
node tools/keeper/plates.mjs "$OUT"
node tools/keeper/plates.mjs "$OUT" compare shoulder boots shape
node tools/keeper/views.mjs "$OUT/final.glb" "$OUT/frames" '{"reel":true,"w":840,"h":920,"cols":[0]}'
ffmpeg -framerate 30 -i "$OUT/frames/%04d.jpg" -an -c:v libx264 -pix_fmt yuv420p -crf 16 -preset fast -movflags +faststart "$OUT/keeper.mp4"
node tools/qa/check-keeper.mjs
node --import tsx tools/keeper/check-stance.mjs
KEEPER_SHOTS="$OUT/haven" node tools/qa/check-keeper-haven.mjs
KEEPER_SHOTS="$OUT/pack" node tools/qa/check-keeper-pack.mjs
```

`plates.json` 保存每张图使用的机位、动作和归一化时间。上面两条出图命令任选一条。第一条生成整套图，第二条只渲染对照。正面和肩肘以第 03 版为基准，靴型和无贴图轮廓以第 02 版为基准。站姿检查调用 `proportions.mjs`，用水平面或垂直于前臂的平面截取着装模型，比较第 02 版和当前版的宽度。渲染脚本使用项目内的 Three.js 加载真实 GLB。短片以每秒 30 帧输出 819 帧。这里只在编码短片时需要带 H.264 编码器的 FFmpeg。

工坊检查会阻止评审写入，逐项检查新旧图片、转台、骨架和片段。站姿检查逐帧读取工坊待机的骨骼，定期测量蒙皮后的衣摆、披肩与四肢，并逐件试穿防具。净化点检查在独立浏览器里通过主菜单进入泵站，使用实际按键、拖动和滚轮检查坐起与移动。背罐检测依赖开发环境。静态复测时用 HTTP 服务提供 `npm run build` 生成的目录，将 `SHOWROOM_URL` 指向该服务再运行工坊与净化点检查。
