# 裂隙设施在雨、雪和落灰中的表面变化

2026-12-31。三地的桥面、屋顶和物资掩体均使用[正式场景的设施建造器](../../../src/systems/crystal/rift-structures.ts)。本次调整只改变光照下的颜色、反光和粗糙度。碰撞、遮挡、通行净空和三角面都沿用原件。

## 在固定机位看前后变化

以下画面取自模型陈列室的整关巡览。为了单独判断表面变化，采样时使用第 15 版的低污染底图，在同一机位停在第 1.2 秒，固定光照、雾和风值 35，直接向设施材质传入两档强度。镜头只在采样进程里添加。画面未叠加降水粒子，不能用来判断整场天气的强度、听距或战斗体验。

| 地图和构件 | 强度 0 | 强度 85 |
|---|---|---|
| 晶化林床 156 · 盘根桥 | ![干燥桥面](crystal-fibre-deckFilm-0.webp) | ![结晶青脉之间留有积雪](crystal-fibre-deckFilm-85.webp) |
| 结晶根窟 | ![干燥鳞瓦](crystal-fibre-roofFilm-0.webp) | ![积雪在鳞瓦上形成疏密不同的斑块](crystal-fibre-roofFilm-85.webp) |
| 编根补给筐 | ![木匣与布袋](crystal-fibre-stockFilm-0.webp) | ![箱盖上的雪比侧面多](crystal-fibre-stockFilm-85.webp) |
| 余烬脊 92 · 运炭高架 | ![无落灰的钢制踏板](cinder-ridge-deckFilm-0.webp) | ![浮灰下能分辨钢轨和警示色](cinder-ridge-deckFilm-85.webp) |
| 装料棚 | ![干燥的风帽](cinder-ridge-roofFilm-0.webp) | ![铁皮和压条上积灰](cinder-ridge-roofFilm-85.webp) |
| 窑砖炭槽 | ![炭块和护框](cinder-ridge-stockFilm-0.webp) | ![炭块积灰、壁砖仍为红色](cinder-ridge-stockFilm-85.webp) |
| 破膜盆地 156 · 断舷栈桥 | ![干燥栈桥](ruptured-film-deckFilm-0.webp) | ![木板变暗，沿水膜出现高光](ruptured-film-deckFilm-85.webp) |
| 残存货舱 | ![干燥舱顶](ruptured-film-roofFilm-0.webp) | ![光沿船板和肋骨反射](ruptured-film-roofFilm-85.webp) |
| 系缆补给架 | ![木板和缆绳](ruptured-film-stockFilm-0.webp) | ![雨后仍能看清暖色绑绳](ruptured-film-stockFilm-85.webp) |

[晶林初稿](grove-tread-before.webp)的强雪几乎遮住了青脉。末轮让通行带、凸出的晶脉和钢轨少积雪灰，边缘和下凹接缝保留更多。晶林桥面中心的固定样本平均增亮值从 77.62 降至 21.54。余烬脊同一位置的落灰增亮值从 27.02 降至 10.59，远端铁轨与黄漆重新可辨。盆地的湿木迎光时有亮斑，背光和物资架背阴处表现偏弱，主要能看到板面变暗。保留这种角度差异，避免让阴影里的木头自行发亮。

## 2027-01-01 同机位复查

| 问题 | 修复前 | 修复后 |
|---|---|---|
| 破膜盆地桥底出现规则亮方格 | ![分片的每条边都有亮线](underpass-before.webp) | ![桥板和横梁保留，分片边缘不再磨白](underpass-after.webp) |
| 晶化林床根窟入口的草穗和碎岩掩住通道 | ![草穗伸入双开口之间](aisle-before.webp) | ![高草向柱脚退让](aisle-after.webp) |

第一行使用按正式构件搭建的固定检查场景。旧材质把紧贴地形的每个小面片都当成独立面板。现在只在实际桥板和屋面外沿画磨损。第二行在整关展厅从根窟向外看。散布仍使用相同位置和随机序列，在两个开口之间缩小高草和碎岩，离开通道时逐渐恢复高度。晶林夹具中共有 246 个实例调整了尺寸。参考[实际行程里的桥下](../artifacts/rift-environment/ruptured-film-underpass-resumed.png)与[根窟入口](../artifacts/rift-environment/crystal-fibre-shelter.png)。上方的天气材质对照保留了修复前的版本。

## 独立验证

在仓库根目录运行以下命令。第一个脚本用单独的 Chrome 配置与临时 Vite 缓存，默认只监听本机 5429 端口，可设置 `SITE_PORT`。第二个脚本将当前九件设施逐面比对建模工坊归档，并检查朝向、门宽和屋长变化后的净空。

```sh
node tools/map-workshop/check-structure-weather.mjs
TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-structures.ts --archive --variants
```

[独立材质测试](../../../tools/map-workshop/check-structure-weather.mjs)在平地放置相同构件，使用固定正交镜头和灯光，分别取 128 × 56 像素。下表记录强度 85 相对干燥时的平均 RGB 通道差，通道取值范围为 0–255。风向列改用斜视镜头，在雨强 85 下将风从 −87 切至 87，记录每个像素 RGB 平均值变化的绝对值，再取整张样本的平均数。该列只检验反光方向，其他列只取各世界常见天气。这些读数来自测试场景，不能直接套到上面的整关截图上。

| 世界 | 天气 | 桥面中心 | 屋面 | 补给顶面 | 反转风向的平均差 |
|---|---|---:|---:|---:|---:|
| 晶化林床 | 雪 | +21.54 | +35.19 | +35.29 | 14.69 |
| 余烬脊 | 灰 | +10.59 | +16.76 | +13.58 | 13.49 |
| 破膜盆地 | 雨 | −15.29 | −13.54 | −11.12 | 15.58 |

三个世界均交叉检查雨、雪和灰。强度 85 的露天表面平均变化都大于强度 25。屋内和桥下的试放掩体、天花板和桥底对照样本均小于 0.05。切回晴天或清除天气后，各样本与未接入天气的静态材质也都相差小于 0.05。

[设施材质](../../../src/systems/crystal/rift-site-parts.ts)按屋顶和桥面的投影范围计算遮蔽，让檐口和桥沿逐渐过渡。向上的面沿已有接缝与磨损分布着色。雨天的反光随视角、风向和可用光量变化。三地各保留三次绘制，分别有 58,020、49,970 和 61,328 个三角面。切换天气无需重编译着色器，也未增加纹理。这里没有测量不同显卡上的帧耗时。效果只跟随当时的天气，未模拟停雨后的蒸发、融雪或脚印。
