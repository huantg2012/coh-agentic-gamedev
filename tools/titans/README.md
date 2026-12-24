# 三只重污染巨兽的制作说明

[工坊各阶段入口](../../docs/dev/model-showroom.md#重污染巨兽) · [画稿输入、文字设定和图稿路径](references.json) · [首轮袭击画面](../../docs/qa/artifacts/rift-field-pressure/index.html#giant)

## 画稿到模型

1. 在失声潮林、倒灰窑场和悬潮船墓的文字设定下，使用 AI 绘图工具分别绘制场景原画。每张画都从文字开始，输入图像为空。画面中的栈桥、窑群和残舟让人读出巨兽的大小。
2. 各以对应的场景原画为唯一图片参考，补画同一生物的正面、左向侧面和背面。工坊保留的 `views-01` 曾参考初版模型，已标记为历史。此轮实际采用 `views-02/design.png`。画稿决定轮廓，轴心和不可见处的连接由建模时补全。三幅画之间的细小差异允许按关节活动范围调整。
3. 按三视设计稿量取主要轮廓，手工编写 Blender 中的网格截面、关节位置与蒙皮权重。脚本的每个控制点都用图稿坐标表达。正视图的中线为横向零点，纵向按图稿像素从上到下计，前后位置从侧面图的左边缘向右量。Blender 在建网格时将坐标转成场景单位。
4. 先导出无骨架素模，再完成骨骼绑定和动作。在静止姿态计算遮蔽，把关节缝隙、切面色差和磨损写入顶点颜色，叠加法线纹理与粗糙度各异的材质。成品从同一套网格和动作导出。最后渲染成品正交投影复核轮廓，另拍实机画面复核玩家视角。

| 模型及脚本 | 正面与背面中线 x | 侧面基准点 (x, y) | 每像素对应场景单位 | 骨骼 | 造型取舍 |
| --- | --- | --- | --- | --- | --- |
| [缄声冠鹿](stag.py) | 230、1548 | (821, 470) | 0.19 | 18 | 从正面确定两角外张宽度，从侧面确定后掠长度。肋骨从背脊垂下，腹下的悬根可以摆动。 |
| [吞窑巨像](kiln.py) | 320、1457 | (892, 400) | 0.166 | 28 | 每肩三条吊链在正视图有两条重叠。肩轮与陶臂共轴，短钩和三根长钳指各有两节。 |
| [负舟鲸](whale.py) | 198、1779 | (865, 390) | 0.181 | 15 | 用正面确定胸鳍外张幅度，用侧面确定鳍尖和船底曲线，用背面确定尾叶宽度。 |

打开工坊「整体验收」内的 Blender 工程后，可在大纲视图展开「依据」集合。四个参考对象默认隐藏，分别对应场景原画、正视、右视和背视。在相应正交视口打开叠加显示和参考对象，并将骨架临时切换为静止姿态，即可对齐。前后两条中线的数值针对各自图稿的分辨率。

## 动作与实机

`Patrol` 是八秒巡游循环，`Strike` 是一次完整袭击。动作按每秒 30 帧生成。出手前留 0.6 秒引入，预警长度和多次落击间隔来自 [rift-titans.csv](../../data/rift-titans.csv)。修改时序后应重新生成对应动作。第一人称关卡和陈列室用同一个 [titanActor](../../src/systems/rift-sky/titan-view.ts) 采样动作。重返旧行程时，动画依行程内保存的时间重新映射。伤害由 [TitanHunt](../../src/systems/titan-hunt.ts) 在锁定的地面位置结算。

## 导出到工作目录

本轮使用 Blender 5.2.2。脚本在项目根目录运行。默认导出三只巨兽，在命令末尾加 `stag`、`kiln` 或 `whale` 可只做一只。输出路径应选在工坊记录目录之外，以便检查后另存新版本。

```sh
OUT="$(mktemp -d)"
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --python-exit-code 1 --python tools/titans/build.py -- --out "$OUT"
```

[build.py](build.py) 检查原画和三视图各自的版本、归属、源图和先后顺序。每个子目录包含 `body.glb`、`rig.glb`、`animation.glb`、`final.glb` 和独立的 `.blend` 工程。它不会自动替换线上文件或历史记录。

Blender 导出的 `final.glb` 保留工作网格。先在单独目录生成三个细节等级，再用游戏版绘制成品投影。启动项目的 Vite 开发服务并提供 Playwright 后，在同一终端运行以下命令，生成材质局部图和成品转面。使用其他开发端口时调整 `DEV_URL`。Playwright 安装在项目外时，`PLAYWRIGHT_MODULE` 可以指向它的入口文件。

```sh
TITAN_MASTER="$OUT" node tools/creature-art/bake.mjs "$OUT/game" titans/stag titans/kiln titans/whale
for kind in stag kiln whale; do
  mkdir -p "$OUT/plates/$kind"
  cp "$OUT/game/titans/$kind.glb" "$OUT/plates/$kind/final.glb"
done
DEV_URL=http://127.0.0.1:3177 node tools/field-pressure/elevations.mjs "$OUT/plates"
```

游戏读取 `public/titans/<种类>.glb`。最新的 `titan-<种类>-review-03/final.glb` 与对应游戏文件逐字节相同。第 3 版增加极远景索引，原画、三视稿、制作母版、近景与远景沿用第 2 版。每条后续记录的 `basedOn` 指向实际用到的上一步，`project` 指向本版可编辑工程。评审由制作人单独填写。
