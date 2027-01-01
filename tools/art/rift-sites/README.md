# 三地裂隙设施的制作与发布

先看[九件设施图册](../../../docs/qa/artifacts/rift-environment/sites.html)。图册从仓库读取本轮的文件，可以离线比较各个阶段。需要旋转、分件查看或填写评审时，运行 `npm start`，从[建模工坊](../../../docs/dev/model-showroom.md)进入对应设施。

## 先画清楚守灯人会走过的地方

[建筑设计说明](../rift-habitats/README.md)记录了三座新建筑的原用途、异常侵蚀和室内选择。[桥、补给掩体与旧建筑底稿](briefs.md)保留其余六件设施与旧房型的设计指令。

| 地域 | 设计如何落在构件上 | 成品档案 |
|---|---|---|
| [晶化林床](grove/README.md) | 鲸根卷起页岩形成弯拱，水尺把暗渠和露天泄洪道分开。 | [鲸根分水闸](../../../docs/art/workshop/rift-sites-grove-shelter-review-v04/record.json) · [盘根桥](../../../docs/art/workshop/rift-sites-grove-crossing-review-v03/record.json) · [补给筐](../../../docs/art/workshop/rift-sites-grove-supply-review-v02/record.json) |
| [余烬脊](kilns/README.md) | 运炭钢轨止于火膛，环廊通向侧面的塌口。制动轮、耐火砖和槽门留下不同的磨痕。 | [回火环窑](../../../docs/art/workshop/rift-sites-kilns-shelter-review-v04/record.json) · [高架](../../../docs/art/workshop/rift-sites-kilns-crossing-review-v02/record.json) · [炭槽](../../../docs/art/workshop/rift-sites-kilns-supply-review-v02/record.json) |
| [破膜盆地](soundings/README.md) | 旧船肋承托挂水的膜，错开的隔板遮住中舱。钙壳沿旧水线上攀，绳缆和排水孔留在栈桥两侧。 | [裂舷捕鲸船](../../../docs/art/workshop/rift-sites-soundings-shelter-review-v04/record.json) · [栈桥](../../../docs/art/workshop/rift-sites-soundings-crossing-review-v02/record.json) · [系缆架](../../../docs/art/workshop/rift-sites-soundings-supply-review-v02/record.json) |

每个 `record.json` 用 `basedOn` 指向采用的上一步版本。三地建筑的[独立三视图](../rift-habitats/plates/draw.mjs)画出同尺度正、侧、背面，附水平剖面。尺寸详图叠加行走路线、视线遮挡和屋面范围。[桥和补给掩体的正投影](plates/draw.mjs)分别标出坡道与桥下净高、载物与绳结的高度。制图不读取三维模型。修订时先保存一份新的设计，保留已归档的前一版。

### 定尺与方向

制图和建模都使用地图单位。面向来水、装料拱或破舷，U 轴向右、V 轴朝向观察者、H 轴朝上。桥从有水尺、卷轮或系缆环的长边看。各地建筑按独立平面分件，随选址整体旋转。旧行程仍按低窗、后墙和双端直廊的比例装配。桥的平段从 U = −48 到 48，两侧接坡各 96。桥板和横梁合用 5 的厚度。低掩体区分架体和载物。地图工坊手放的矮掩体单独使用当地低墙构件，按 24 × 24 的占地适配，每件单独计算屋檐遮蔽。

## 从无色素模到可旋转的成品

素模阶段按图制作梁柱、拱券、绳索、舷肋、屋面等分件。材质阶段再分配颜色、表面纹理和金属反光。每个 GLB 都是可单独打开的三维文件，带材质的文件内嵌所用贴图。当前游戏按尺寸装配的源程序在[设施目录](../../../src/systems/crystal/sites/)，平地标准件与素模逐面比对。建筑通道的宽度和遮雨范围来自各自的设计，位置与朝向由生成器决定。

下列命令从仓库根目录运行。用新的临时目录生成工作文件，分阶段核对后从建模工坊记录新版本。示例只导出晶化林床的建筑。去掉 `grove shelter` 两个参数可导出全部标准件。绘制素模与材质预览需要 Blender 5。渲染脚本支持在分隔符 `--` 后加入 `--draft`，可快速查看遮挡与接缝。

```sh
work=$(mktemp -d)
node --import tsx tools/art/rift-habitats/plates/draw.mjs "$work/plates"
node --import tsx tools/art/rift-sites/export.ts "$work" grove shelter
blender -b --factory-startup -t 6 -P tools/art/rift-sites/turntable.py -- "$work/grove-shelter-body.glb"
node --import tsx tools/art/rift-sites/textures.ts "$work"
SITE_TILES="$work/tiles" node --import tsx tools/art/rift-sites/export.ts "$work" grove shelter
blender -b --factory-startup -t 6 -P tools/art/rift-sites/turntable.py -- "$work/grove-shelter-surface.glb"
```

本轮有 16 种基础材质。每种都有一张底色图、一张表现小尺度凹凸的切线法线图和一张记录金属度与粗糙度等信息的组合图。木纹、窑砖、玻璃裂面和钙壳使用不同的纹理。遮蔽、水线、烟斑和磨边跟随构件旋转。工坊和游戏都按当前天气计算露天的湿边、积雪和落灰。

## 在地图里看成品

[拍摄脚本](scenes.mjs)从地图工坊操作「沙盘近看」和「天气光照」。地图与天气使用两个独立的种子，图册链接保留取景时的组合，便于重拍。正常出发不使用拍摄脚本。屋内、桥面和桥下照片使用玩家眼高，属于工坊预览。新建筑沿眼高剖开并标出可选走法，旧房型保留拆顶查看。项目保留[本轮实景与通行说明](../../../docs/qa/rift-environment.md#建筑从哪些方向验收)。

```sh
SITE_SHOTS="$work/field" node tools/art/rift-sites/scenes.mjs
node --import tsx tools/art/rift-sites/pack.ts "$work/site-pbr.bin"
cmp "$work/site-pbr.bin" src/systems/crystal/sites/site-pbr.bin
node --import tsx tools/map-workshop/check-structures.ts --archive
```

`pack.ts` 默认只读整体验收记录，按本轮成品版本从九个 GLB 提取共 48 张贴图。同名图必须字节一致，游戏只需装载一份。下一轮发布时应同步更新脚本和图册指向的版本。建模工坊将「已留档」和「待评审」分开显示。制作人通过「写评审」记录对当前版本的意见。
