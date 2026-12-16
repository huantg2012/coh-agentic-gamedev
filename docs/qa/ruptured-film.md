# 破膜盆地「悬潮船墓」实机记录

2026-12-16　[整关工坊](../../model-showroom.html?study=workshop&model=soundings&stage=review) · [无存档漫游](../../model-showroom.html?study=soundings&grade=severe&view=grove) · [十张原画](../../tools/basin/references.md) · [模型与复核命令](../../tools/basin/README.md)

## 视野遮蔽复核

[入场](artifacts/ruptured-film/vision/entry.jpg) · [正常视距](artifacts/ruptured-film/vision/low.jpg) · [原地提高污染](artifacts/ruptured-film/vision/high.jpg)

12 月 16 日在临时浏览器中从净化点进入低污染档，固定种子 156。执行 `node tools/crystal/vision-smoke.mjs --basin`，去掉 `--basin` 可复查晶化林床。后面的发行包截图和漫游记录采集于本次修复前。

- 后退到地图边缘再向第二处藏薪蚌走近，实测可见度依次约为 0、0.19、0.69，蚌心光晕的不透明度依次约为 0、0.24、0.44。站定后通过游戏的污染系统加 78 点污染，视距从约 216 缩到 134，蚌和光晕消失。刷新续局后仍然隐藏。
- 走到泄口旁，将同一敌人的显示模型分别放在无遮挡的近处和视距内被泄口遮挡的可站立位置，前者显示，后者隐藏。未移动模拟中的敌人。
- 使用当前 WebGL 渲染器在不同深度绘制四像素周期条纹，参考视距固定为 216。距眼 35、197、350 个世界像素时，绿色通道明暗差依次约为 147、64.4、1.0。地图边缘叠加高污染时，近处仍为 147。另在水面后方反转条纹，测量水面同一小块区域的平均变化量，近墙为 30.9，远墙为 0.09。两组受控读数分别检查直视和倒影中保留的细节，只代表这次本机样本。

## 从正式入口进入

![发行包随机进入破膜盆地后抬头望向悬船](artifacts/ruptured-film/release-ship.jpg)

[初始视角](artifacts/ruptured-film/release-entry.jpg) · [锁定视角](artifacts/ruptured-film/release-clear.jpg) · [靠近藏薪蚌](artifacts/ruptured-film/release-forward.jpg) · [四次出发的加载记录](artifacts/ruptured-film/release.json)

在构建后的游戏首页按回车进入净化点，步行至裂隙入口，选择污染档、整理行装、出发。每次使用全新的临时浏览器环境，未指定世界或种子，也没有改写随机数。前三次分别在中、重、低污染抽到晶化林床，第四次在中污染抽到破膜盆地。盆地只请求了三份当地生物模型和共用的双臂、提灯。四次均未观测到页面错误。玩家的正式存档没有参与检查。

[34 秒场景短片](artifacts/ruptured-film/soundings.mp4)来自发行包内的模型陈列室。前五个镜头穿过低污染的悬船与泄口，接着七个镜头展示重污染的生物、覆舟和悬钟，最后一个镜头回到中污染的浮灯。现场渲染共 816 帧，1080 × 720，每秒 24 帧，无声。漫游相机可以贴近物件，生物处于观察状态。交战与实际可见范围请看下方游戏截图。

## 从翻找到回程

开发环境使用 `?rift=ruptured-film&seed=156` 固定对照样本。三个污染档各用独立的临时存档。脚本读取角色坐标和地面支撑信息来决定按键或转向，沿正式路线移动。三个档位都走过净化点入口、开始翻找、松手中断、完成翻找、刷新页面、继续行程、步行至浮灯、撤离结算和回到净化点。

| 污染档 | 有效种子 | 泄口 | 翻找点 | 物种 | 撤离时完整度 | 撤离时污染 | 带回薪柴 | 记录 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 低 | 156 | 8 | 16 | 5 | 100 | 18.44 | 1 | [步行](artifacts/ruptured-film/low/walk.json) · [寻路图](../art/workshop/soundings-routes-01/low.png) · [结算](artifacts/ruptured-film/low/settled.jpg) |
| 中 | 1994243856 | 10 | 17 | 8 | 100 | 20.16 | 1 | [步行](artifacts/ruptured-film/medium/walk.json) · [寻路图](../art/workshop/soundings-routes-01/medium.png) · [结算](artifacts/ruptured-film/medium/settled.jpg) |
| 重 | 156 | 16 | 16 | 10 | 94 | 28.52 | 1 | [步行](artifacts/ruptured-film/severe/walk.json) · [寻路图](../art/workshop/soundings-routes-01/severe.png) · [结算](artifacts/ruptured-film/severe/settled.jpg) |

中污染首轮内容部署未通过准入，生成器保留几何种子 156，在同一地形上重试部署。表内数量只描述这组样本。寻路图展示静态碰撞校验，步行记录另有实际位置采样。工坊里的玩家视角来自同一种子的另一轮实走，污染值会随停留时间变化。

| 检查点 | 实机画面 |
| --- | --- |
| 深壳藏薪蚌 | [接近](../art/workshop/soundings-review-01/low-deposit.jpg) · [伸手](../art/workshop/soundings-review-01/low-reach.jpg) · [取空](../art/workshop/soundings-review-01/low-spent.jpg) · [续局](../art/workshop/soundings-review-01/low-resumed.jpg) |
| 扇壳藏薪蚌 | [进入](../art/workshop/soundings-review-01/medium-entry.jpg) · [伸手](artifacts/ruptured-film/medium/reach.jpg) · [取空](artifacts/ruptured-film/medium/spent.jpg) · [续局](artifacts/ruptured-film/medium/resumed.jpg) |
| 重污染路线 | [落点](../art/workshop/soundings-review-01/severe-entry.jpg) · [穿过垂涎囊](../art/workshop/soundings-review-01/severe-trail-1.jpg) · [浮灯下撤离](../art/workshop/soundings-review-01/severe-exit.jpg) |

中断时蚌壳回到原位，蚌心仍可见，携带量不变。继续翻找时上壳转动，取空后上壳侧翻并露出空腔。三次续局都恢复了角色位置、朝向、俯仰角、薪柴数量和蚌壳取空状态。步行记录中的 `lidRoll` 是上壳绕局部 Z 轴的旋转角，单位为弧度。

## 船员、动物与群落

为观察近身动作，另开两次重污染行程。脚本把守灯人放在目标附近可站立的位置，敌人随后自行发现、追近并攻击。两个目标均经过待机、蓄势、出手和恢复。下表列出片段中的代表帧，数据文件保留完整采样以及截图编号。

| 目标 | 可见采样 | 距离小于 31 时眼部投影的最大纵向绝对值 | 图片与动作 |
| --- | ---: | ---: | --- |
| 负蚌潜夫 | 98 | 0.832 | [靠近](artifacts/ruptured-film/Bearer-003.jpg) · [蓄势](artifacts/ruptured-film/Bearer-025.jpg) · [命中](artifacts/ruptured-film/Bearer-031.jpg) · [数据](artifacts/ruptured-film/Bearer.json) |
| 听潮妇 | 127 | 0.588 | [靠近](artifacts/ruptured-film/Choir-003.jpg) · [蓄势](artifacts/ruptured-film/Choir-038.jpg) · [命中](artifacts/ruptured-film/Choir-042.jpg) · [数据](artifacts/ruptured-film/Choir.json) |

眼部投影以屏幕中心为 0，上下边缘的绝对值均为 1。两组都低于近身检查的 0.95。两名船员和两只动物各检查六个动作阶段，每阶段 120 帧，共 2,880 帧。[足底高度范围](artifacts/ruptured-film/feet.json)覆盖支撑足与模型最低点。

[鳍鬣獭](../art/workshop/soundings-districts-01/severe-full-ENM_INF_03.webp) · [寄舟蟹](../art/workshop/soundings-districts-01/severe-full-beast.webp) · [垂涎囊](../art/workshop/soundings-districts-01/severe-full-colony3.webp) · [针口葵](../art/workshop/soundings-districts-01/severe-full-colony.webp) · [锯缘蚌](../art/workshop/soundings-districts-01/severe-full-colony2.webp) · [气泡幕](../art/workshop/soundings-districts-01/severe-full-volume3.webp) · [赤鳞游群](../art/workshop/soundings-districts-01/severe-full-volume.webp) · [丧钟水母](../art/workshop/soundings-districts-01/severe-full-volume2.webp)

## 接入与检查边界

- 新出发使用 `first-person-v4`。重做前的[中污染配方](../../tools/basin/fixtures/pre-basin.json)保留原二维视角，生成标识仍是 `9095e6d0`。新局基准三档依次为 `207c0e75`、`ea0ee335`、`dc50c5f8`。
- 对[额外三个种子](artifacts/ruptured-film/terrain.json)分别生成低、中、重污染，共九张地图。检查每处暗水在高度 0、29、32 的边线，以及船体、卷浪和悬索与可走区域的关系。这九张仅做离线检查。
- [选关记录](artifacts/ruptured-film/selection.json)覆盖三个世界。每种策略取样 32,768 次，连续抽到同一关的比例从等权时的 33.57% 降至启用近期到访权重时的 19.01%。新接入没有调整该权重。
- 工坊包含整关、11 件物件和十种生物各三档，共 42 项，305 个制作阶段。共用原画和模型合并后是 242 条记录、325 份展示文件。归档未代填人工评审。
- `npm run build` 和三个第一人称裂隙的专项检查通过。构建仍提示部分 JavaScript 文件超过 500 kB。旧的 `tools/qa/check-three-world-pool.ts` 在遍历全目录时会因未开放的 `ash-strata/low` 配方校验失败而停止。用本次开工前保留的工作区也能复现相同错误。本次保留了原校验和其余 105 个世界的关闭状态，没有把三个已开放世界的检查结果推广到全目录。
