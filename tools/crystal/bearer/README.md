# 晶化林床 · 负晶行者

这套脚本只生产负晶行者。Blender 从项目内已跟踪的 [keeper-fit.blend](../../../docs/art/workshop/keeper-body-01/keeper-fit.blend) 读取连续人体拓扑和原始权重。人体基础网格是 Dan Ulrich 的 Body Male – Realistic，来自 Blender Human Base Meshes 1.4.1，许可证为 CC0。[底模来源说明](../../../docs/art/workshop/keeper-body-01/README.md)记录了出处。

`anatomy.py` 和 `relief.py` 重塑肩带、胸肋、四肢、指趾并建立 70 骨的新骨架。`panels.py` 负责错层裙甲和贴合衣褶的腰索。`pressure.py` 负责面钟、承重罐、鞍垫、挂索和附壳。`crystals.py` 逐枚生成棱晶。`weather.py` 从表面位置与纹理坐标生成接触阴影和 27 张内嵌贴图。`motion.py` 求解腿部关节并烘焙动作。构建不需要原画文件、联网或其他模型脚本。

## 构建与验证

在仓库根目录执行。以下命令使用 Blender 5.2.2、Node.js 22 和项目已安装的 Three.js。构建、核验和转面出图都使用同一个 `out` 目录。

```sh
src=tools/crystal/bearer
out="$(mktemp -d)"
blender=/Applications/Blender.app/Contents/MacOS/Blender

"$blender" -b --factory-startup -t 4 --python-exit-code 1 -P "$src/build.py" -- --out "$out"
"$blender" -b --factory-startup -t 4 --python-exit-code 1 -P "$src/contacts.py" -- "$out"
node "$src/verify.mjs" "$out"
```

- `body.glb` 是绑定前的灰色素模，带内层遮布。`rig.glb` 是同一造型的蒙皮检查件。
- `cloth.glb` 加入裙甲、腰索与垂饰。`gear.glb` 展示中污染装备的完整装配。
- `final.blend` 保留可编辑零件、源网格、动作和贴图。默认展示中污染。在大纲视图中打开 `BearerRig` 并显示视图叠加层即可查看骨架。
- `final.glb` 合并同材质批次并去除盔内与腰封内的隐藏皮肤。要做快速试样，给构建命令增加 `--quick --name proof`，程序只输出半分辨率贴图的 `proof.glb`。

`contacts.py` 先比对 GLB 与母模的晶体顶点集合，再按母模的 `Deposit` 属性分离每枚棱晶。编号 0 是承重罐内的结晶座。脚本在全部 229 个动作帧上检查晶座与罐壁的三角面交叉，逐枚检测晶根与承托物接触，检查棱晶有没有穿入面钟。三档合计 5267 次晶根检测。

`verify.mjs` 通过 Three.js 加载并克隆实际导出的骨架，按每秒 60 次采样，检查动作衔接、脚底高度、支撑期步滑、分档节点与材质。无窗口测试只读取图像数据结构，实际贴图解码与渲染由下节完成。

## 出图

`plates.mjs` 用独立浏览器加载本地 GLB 和 Three.js。安装了 Playwright 和 Chromium 的环境可直接运行。如果使用独立安装的浏览器和 Playwright，分别将 `CHROME_PATH` 和 `PLAYWRIGHT_MODULE` 指向浏览器可执行文件与 Playwright 的 ESM 入口。以下命令沿用上面的路径变量。

```sh
export BEARER_OUT="$out"
node "$src/plates.mjs" body figure
node "$src/plates.mjs" cloth fitting
node "$src/plates.mjs" gear armour
for view in orthographic pollution material march lunge severe
do
  node "$src/plates.mjs" final "$view"
done
```

相机参数保存在 `views.json`。命令的第一个参数是 GLB 文件名，第二个是镜头名与输出 PNG 文件名，都省略扩展名。可用环境变量 `PLATES` 传入自定义的 JSON 镜头配置。

## 接入

Three.js 中单位为米，面朝 +Z，脚底位于 Y=0。每次只显示一个晶体节点。程序从节点的 `userData.crystalCount` 可读出实际建模数量。

| 节点 | 枚数 | 位置 | 静止总高 | 实绘三角面 |
| --- | ---: | --- | ---: | ---: |
| `CrystalLow` | 2 | 罐口短晶 | 2.168 米 | 164655 |
| `CrystalMedium` | 4 | 罐口三枚、前臂一枚 | 2.275 米 | 165117 |
| `CrystalSevere` | 17 | 罐口六枚、前臂三枚、两肩四枚、背部两枚、掌背和胫骨各一枚 | 2.360 米 | 168096 |

`Mask` 是面钟骨，`Eye` 是透光中心，`BearerLens` 和 `BearerLumen` 分别是镜片和光芯材质。`FootL`、`FootR` 是足骨。站立循环 `Idle` 长 4.2 秒。`Walk` 在原地完成两步，周期 1.2 秒，前进距离 0.69632 米，每步 0.34816 米。实际位移乘以模型缩放。`Windup`、`Strike`、`Recover` 依次为 27、11、24 帧的动作区间，按 30 帧每秒烘焙，首尾共享相同姿势。
