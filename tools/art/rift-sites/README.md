# 三地裂隙设施的制作与发布

先看[九件设施图册](../../../docs/qa/artifacts/rift-environment/sites.html)。图册从仓库读取本轮的文件，可以离线比较各个阶段。需要旋转、分件查看或填写评审时，运行 `npm start`，从[建模工坊](../../../docs/dev/model-showroom.md)进入对应设施。

## 先画清楚守灯人会走过的地方

[设计底稿](briefs.md)保留了每件设施各自的造型原画、正侧背美术设计所用的参考与指令。地域原画决定建筑曾经做什么、哪些部件还在工作，以及污染从哪里侵入。桥面、窗台和门洞随后按同一把尺排布。美术稿里受构图影响的透视和比例以第二张尺寸图为准。

| 地域 | 设计如何落在构件上 | 成品档案 |
|---|---|---|
| [晶化林床](grove/README.md) | 废水文站还留着水尺、断管和滤筒。活根沿旧水渠缠绕，晶体沿受力处顶起屋脊。 | [根窟](../../../docs/art/workshop/rift-sites-grove-shelter-review-v03/record.json) · [盘根桥](../../../docs/art/workshop/rift-sites-grove-crossing-review-v03/record.json) · [补给筐](../../../docs/art/workshop/rift-sites-grove-supply-review-v02/record.json) |
| [余烬脊](kilns/README.md) | 运炭钢轨接入装料棚，砖口向上张开。制动轮、耐火砖和槽门留下不同的磨痕。 | [装料棚](../../../docs/art/workshop/rift-sites-kilns-shelter-review-v03/record.json) · [高架](../../../docs/art/workshop/rift-sites-kilns-crossing-review-v02/record.json) · [炭槽](../../../docs/art/workshop/rift-sites-kilns-supply-review-v02/record.json) |
| [破膜盆地](soundings/README.md) | 旧船肋承托挂水的膜，低矮货舱仍有舷窗。钙壳沿旧水线上攀，绳缆和排水孔留在栈桥两侧。 | [货舱](../../../docs/art/workshop/rift-sites-soundings-shelter-review-v03/record.json) · [栈桥](../../../docs/art/workshop/rift-sites-soundings-crossing-review-v02/record.json) · [系缆架](../../../docs/art/workshop/rift-sites-soundings-supply-review-v02/record.json) |

每个 `record.json` 用 `basedOn` 指向采用的上一步版本。进入三视图阶段，第一张画的是造型、材料与各面关系，第二张是[单独绘制的正投影](plates/draw.mjs)。正投影绘图程序只读取尺寸和手绘轮廓，不载入三维模型。房屋以低窗为正面，侧面检查两端能否连通，背面交代实墙。桥梁需要同时看纵向坡道和横向桥洞。补给掩体需要标出顶面、载物和绳结的高度。修订时先保存一份新的设计，保留已归档的前一版。

### 定尺与方向

制图和建模都使用地图单位。从低窗一侧看，U 轴向右、V 轴朝向观察者、H 轴朝上。桥从有水尺、卷轮或系缆环的长边看。建筑按同一原点分别建前柱、窗台、后墙和屋面。通道进深或墙长变化时，屋顶与支承点独立适配。桥的平段从 U = −48 到 48，两侧接坡各 96。桥板和横梁合用 5 的厚度。低掩体区分架体和载物。地图工坊手放的矮掩体单独使用当地低墙构件，按 24 × 24 的占地适配，每件单独计算屋檐遮蔽。

## 从无色素模到可旋转的成品

素模阶段按图制作梁柱、拱券、绳索、舷肋、屋面等分件。材质阶段再分配颜色、表面纹理和金属反光。每个 GLB 都是可单独打开的三维文件，带材质的文件内嵌所用贴图。当前游戏按尺寸装配的源程序在[设施目录](../../../src/systems/crystal/sites/)，平地标准件与素模逐面比对。地图中的房间宽度、屋檐长度、坡面和朝向来自生成器。

下列命令从仓库根目录运行。用新的临时目录生成工作文件，分阶段核对后从建模工坊记录新版本。示例只导出晶化林床的建筑。去掉 `grove shelter` 两个参数可导出全部标准件。绘制素模与材质预览需要 Blender 5。渲染脚本支持在分隔符 `--` 后加入 `--draft`，可快速查看遮挡与接缝。

```sh
work=$(mktemp -d)
node tools/art/rift-sites/plates/draw.mjs "$work/plates"
node --import tsx tools/art/rift-sites/export.ts "$work" grove shelter
blender -b --factory-startup -t 6 -P tools/art/rift-sites/turntable.py -- "$work/grove-shelter-body.glb"
node --import tsx tools/art/rift-sites/textures.ts "$work"
SITE_TILES="$work/tiles" node --import tsx tools/art/rift-sites/export.ts "$work" grove shelter
blender -b --factory-startup -t 6 -P tools/art/rift-sites/turntable.py -- "$work/grove-shelter-surface.glb"
```

本轮有 16 种基础材质。每种都有一张底色图、一张表现小尺度凹凸的切线法线图和一张记录金属度与粗糙度等信息的组合图。木纹、窑砖、玻璃裂面和钙壳使用不同的纹理。遮蔽、水线、烟斑和磨边跟随构件旋转。工坊和游戏都按当前天气计算露天的湿边、积雪和落灰。

## 在地图里看成品

[拍摄脚本](scenes.mjs)从地图工坊操作「沙盘近看」和「天气光照」。地图与天气使用两个独立的种子，图册链接保留取景时的组合，便于重拍。正常出发不使用拍摄脚本。屋内、桥面和桥下照片使用玩家眼高，属于工坊预览。剖视只暂时隐藏所选屋顶。项目保留[本轮实景与通行说明](../../../docs/qa/rift-environment.md#建筑从哪些方向验收)。

```sh
SITE_SHOTS="$work/field" node tools/art/rift-sites/scenes.mjs
node --import tsx tools/art/rift-sites/pack.ts "$work/site-pbr.bin"
cmp "$work/site-pbr.bin" src/systems/crystal/sites/site-pbr.bin
node --import tsx tools/map-workshop/check-structures.ts --archive
```

`pack.ts` 默认只读整体验收记录，按本轮成品版本从九个 GLB 提取共 48 张贴图。同名图必须字节一致，游戏只需装载一份。下一轮发布时应同步更新脚本和图册指向的版本。建模工坊将「已留档」和「待评审」分开显示。制作人通过「写评审」记录对当前版本的意见。
