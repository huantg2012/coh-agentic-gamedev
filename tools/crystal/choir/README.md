# 鸣骨祭司

`tools/crystal/choir` 只生产晶化林床的鸣骨祭司。构建时，Blender 从 [已入库的 CC0 人体底稿](../../../docs/art/workshop/keeper-body-01/README.md) 取出连续体表和原始权重，重塑躯干、四肢、手指和前足。罩巾、残袍、面壳、骨管、悬链、铜钟和棱晶都由独立网格构成。脚本根据布纹、骨层、锈蚀和皮肤纹理生成材质，并对穿戴后的各部位烘焙局部遮蔽。

## 构建

在项目根目录使用 Blender 5.2。将输出目录设在工作区外，避免覆盖正在审核的资产。

```sh
BLENDER="/Applications/Blender.app/Contents/MacOS/Blender"
OUT="$(mktemp -d)"
"$BLENDER" --background --factory-startup --disable-autoexec \
  --python-exit-code 1 -P tools/crystal/choir/build.py -- --out "$OUT" --process
```

| 文件 | 对应内容 |
| --- | --- |
| `body.glb` | 带内衬遮挡的未绑定素模 |
| `rig.glb` | 使用正式骨架的素模 |
| `cloth.glb` | 身体与试穿裁片 |
| `gear.glb` | 分裂面壳、十根骨管、背脊、四座铜钟及中度晶体 |
| `final.blend` | 按部件保留的源文件，内含贴图、骨架、五段 Blender 动作。默认显示中度晶体 |
| `final.glb` | 实机与陈列室共用的完整模型。加载后只开启选定档位的晶体网格 |

脚本内部以毫米建模，导出单位为米。Three 中正面朝 +Z，地面位于 Y = 0。模型使用 88 根骨骼，头骨名为 `Mask`，白色眼珠的中心骨为 `Eye`，发光材质为 `ChoirPearl`，双足为 `FootL` 和 `FootR`。

## 污染档位与动作

三个同级网格各自带有 `extras.crystalCount`，Three 通过 `node.userData.crystalCount` 读取。每档都包含该档全部晶体。共用部分为 153,056 个三角面。

| 网格 | 棱晶分布 | 整体三角面 |
| --- | --- | ---: |
| `CrystalLow` | 最上方三管各一枚，共 3 枚 | 153,410 |
| `CrystalMedium` | 上方五管各有主晶与次生晶，共 10 枚 | 154,236 |
| `CrystalSevere` | 十管各有主晶、次生晶和两枚顺管生长的嵌晶，另有五枚背晶、两枚肘晶，共 47 枚 | 158,602 |

`Idle` 循环 4 秒。`Walk` 每 1.6 秒走两步，每步 0.42 米，实机按模型比例与位移同步播放。`Windup`、`Strike`、`Recover` 分别为 1、0.4、1 秒，按顺序衔接并回到待机起始姿态。构建时根据骨管悬点加速度计算四组阻尼摆，并将悬链、钟身与钟舌的运动分别写入骨骼。

## 自检

先安装项目已有的 Three 依赖。浏览器自检使用 Playwright 及其配套 Chromium，也可通过环境变量 `PLAYWRIGHT_MODULE` 指向 Playwright 的模块入口，并通过 `CHROME_PATH` 指向本机浏览器。自检只加载指定 GLB 和本地 Three 模块。

```sh
node tools/crystal/choir/check.mjs "$OUT" > "$OUT/check.json"
"$BLENDER" --background --factory-startup --disable-autoexec "$OUT/final.blend" \
  --python-exit-code 1 -P tools/crystal/choir/check-contact.py
```

- 浏览器从实机文件读取动画和贴图，用 `SkeletonUtils.clone` 克隆角色并逐帧检查支撑足、步长、下摆、骨骼运动和动作衔接。
- 检查器按顶点位置合并硬边，重新计算互相独立的棱晶数。每枚晶根有 12 条棱线，每条线段只与所属骨管、背骨或肘部皮肤三角面求交。每枚至少三条不同棱线命中才算通过。输出中的 `sockets` 保留逐枚命中数。
- Blender 脚本在实际蒙皮后的几何上检查手掌和指节与罩巾、面壳、骨管及铜钟的接触。每秒采样 30 帧，出招阶段加密至每秒 60 帧。这个检查只覆盖上述对象，衣片间的重叠、轮廓和材质仍需目视复核。
