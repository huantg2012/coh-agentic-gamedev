# 晶化林床 · 角色建模与验证

本目录保留第一人称晶化林床的制作脚本。灰模、路线、模型转面、步行、落足和近身检查也可用 `--kilns` 检查[余烬脊](../cinder/README.md)，或用 `--basin` 检查[破膜盆地](../basin/README.md)。[整关记录](../../docs/qa/crystal-first-person.md)列出场景、十种生物、真实视野和独立存档的验证方法。[陈列室](../../docs/dev/model-showroom.md)给出整关、单件和动作入口。

## 从设定到实机

第一轮人形试作先拼模型再补绘双人图，已撤下。本轮先拆出人物各自的三视原画，确定轮廓、比例、负重和悬挂位置。双臂重新从[守灯人原画](../../docs/art/workshop/keeper-concept-03/keeper-concept.png)和[服装三视图](../../docs/art/workshop/keeper-views-03/keeper-views.png)出发，先画持灯和探手姿势，再画右手的手背、侧缘和掌面。

造型以人工确定的截面、曲面、比例、权重和动作关键帧写入 Blender Python 脚本。三套角色都读取[净化点守灯人所用的连续人体底模](../../docs/art/workshop/keeper-body-01/README.md)，即 Dan Ulrich 的 CC0 人体网格。脚本重塑对应部位，分别制作衣物、装具、表面、骨架与动作。图像作为设计依据供建模时对照，脚本不读取原画像素。模型没有贴上原画或以平面替代侧背面。灯具独立制作，运行时将它的提梁对准左手。

| 对象 | 造型依据 | 建模前的三视原画 | 实际几何转面 | 可编辑工程 |
| --- | --- | --- | --- | --- |
| 双臂 | [持灯与探手](../../docs/art/workshop/rift-hands-concept-02/hands.png) | [右手](../../docs/art/workshop/rift-hands-views-02/design.png) | [右手](../../docs/art/workshop/rift-hands-views-02/orthographic.png) | [双臂](../../docs/art/workshop/rift-hands-binding-02/arms.blend) · [提灯](../../docs/art/workshop/rift-hands-gear-02/lantern.blend) |
| [负晶行者](bearer/README.md) | [双人图左侧](../../docs/art/workshop/rift-bearer-concept-02/biped.png) | [行者](../../docs/art/workshop/rift-bearer-views-02/design.png) | [行者](../../docs/art/workshop/rift-bearer-views-02/orthographic.png) | [行者](../../docs/art/workshop/rift-bearer-binding-02/bearer.blend) |
| [鸣骨祭司](choir/README.md) | [双人图右侧](../../docs/art/workshop/rift-bearer-concept-02/biped.png) | [祭司](../../docs/art/workshop/rift-choir-views-02/design.png) | [祭司](../../docs/art/workshop/rift-choir-views-02/orthographic.png) | [祭司](../../docs/art/workshop/rift-choir-binding-02/choir.blend) |

建模前的手部设计和三个角色的三视图采用 AI 绘制。[图像生成记录](references.md)保存当时的提示词。表中右手转面使用未加载屈伸动作的绑定姿态。行者与祭司的成品在游戏中各有三套互斥的嵌晶，打开工程时应单独显示其中一套。工坊的素模、骨架、服装与装备阶段分别保存几何文件。成品 GLB 与游戏使用的文件逐字节相同。

## 查看和复核动作

行者与祭司的 GLB 保留五段基础动画。运行时的 `biped-motion.ts` 在其上调整重心、手足和背负物。`animal-motion.ts` 独立计算猎犬和织晶蛛的步态。`cast-motion.ts` 根据战斗帧选择攻击、受击和退场，`hand-motion.ts` 负责双臂的轨迹与反应。完整动作可在[工坊](../../docs/dev/model-showroom.md#查看角色动作)切换。单独打开原始 GLB 只能看到其中的基础动作。

在项目根目录执行下列命令即可离线检查。第一项核对四种移动污染体的起手差异、死亡后移除和遮挡，以及四套挥击的定点采样。第二项检查握姿、翻找中断和场景道具。第三项列出各姿势的足底高度，供观察接地误差。

```sh
node --import tsx tools/crystal/check-motion.mjs
node --import tsx tools/crystal/check-props.mjs
node --import tsx tools/crystal/check-feet.mjs
```

正式入口的净化点和晶化林床共用 `public/haven/keeper-v3.glb`。净化点的七段基础动作由行进、转向、休息和待机状态触发。`check-motion.mjs` 在同一个表现帧中更新双臂和投影，核对四式挥击、翻找收手、倒地和退场释放。正式攻击只由战斗系统推进，工坊的播放器不会进场。

### 修改第一人称挥击

调整默认攻速时修改 `data/crystal-attack-speed.csv` 的 `base_interval_ms`。其余两列控制装备和成长合并后的倍率上下限。`data/crystal-swings.csv` 给出原始招式顺序、阶段时长、命中停顿、提前按键时间以及重落半宽。`hand-motion.ts` 控制右手、肘部、左手和提灯。

正式 `RiftScene` 只在三维晶化林床通过 `CombatHooks.getAttackSpeedModifiers(weaponDefinitionId)` 提供 `equipmentMultiplier` 和 `growthMultiplier`。修改 `data/weapons.csv` 的 `attack_speed_multiplier` 或 `data/upgrades.csv` 的 `attack_speed_bonus_per_level` 后运行 `npm run codegen`。后者是每级增量，已购等级乘以该列后累加至基础倍率 1。例如两项分别为 1.1 和 1.2 时，合计每秒出手次数提高 32%。每击只在开始时取值一次，升级和换装无需改动轨迹。工坊按默认攻速取样，播放倍速只用于观察。

调整上述表格、动作、骨架、右手持物或镜头后，在项目根目录执行以下命令。

```sh
node --import tsx tools/crystal/bake-swings.mjs
npm run check:crystal-swings
```

生成脚本加载正式手臂和提灯，按有效期等距采样持物端点 `GripContact` 的 33 个位置，换算成世界镜头的水平角和画面高度，写入 `src/generated/crystal-swings.ts`。命中角度需要保持单向变化，重落的高度需要单向穿过准星。检查会比对生成文件，再用战斗系统和工坊采样同一组命中、空挥与连续动作。检查同时测量掌背轴与前臂轴在三维空间和第一人称画面里的夹角。调整关键帧时让握拳和手肘一起走弧线，避免单靠弯曲手腕把端点移到准星。流程不启动游戏或访问存档。

## 从空目录复建

在已安装项目依赖的仓库根目录运行。复核环境为 Blender 5.2.2 LTS、Node.js 22、Playwright 与支持 WebGL 2 的 Chrome。将 `BLENDER` 设为可执行文件路径。若未指定，脚本会从 PATH 查找 `blender`。Playwright 安装在其他位置时，将 `PLAYWRIGHT_MODULE` 指向其 `index.mjs`，将 `CHROME_PATH` 指向浏览器程序。

```sh
export BLENDER="/Applications/Blender.app/Contents/MacOS/Blender"
out="$(mktemp -d)"
node tools/crystal/check-cast.mjs "$out" --build
```

脚本要求输出目录为空，依次生成双臂、灯具和两个人形，运行各自的几何检查，然后核对游戏的四份成品和工坊的十一份中间模型。去掉 `--build` 可以重复核对已有输出。脚本不会发布文件、读取存档或启动游戏。Blender 在给上臂截口封面时可能打乱三角形顺序。检查器依照面朝向、每个顶点的位置、法线、纹理坐标、骨骼和权重核对这两份中间模型。其余模型只允许切线的方向分量在导出时出现末位舍入差异，其余数据必须一致。换用不同版本的导出器时，文件结构也可能变化。

## 双臂和提灯

- `arms/glove.py` 按腕部平面分离并重塑守灯人的手。手背、指根、虎口到掌面保持连接。`arms/pose.py` 逐指设置屈伸、外展和拇指对握，动作以每秒 30 帧烘焙到第 0 至 40 帧。左右分别使用 19 根骨骼。每只手的 15 根指骨控制手指，其余四根控制掌、前臂、肘褶及上臂。
- `arms/sleeve.py` 以不同截面构造厚油布、翻皮内衬与袖褶。`arms/grain.py` 和 `surface.py` 制作磨耗、油蜡和布纹。`arms/verify.py` 每隔半帧检查手套主表面的自相交，并沿弯曲的灯柄复核四指接触。
- `lantern/lamp.py` 构造提梁、灯罩、内外玻璃和灯芯。`lantern/patina.py` 生成表面。`lantern/verify.py` 同时复核工程及回读的 GLB，包括握柄截面、玻璃壁厚、通风孔和提梁摆动。
- 游戏的 `gear-hand.ts` 把握点和肘部目标换算到关节坐标。`hand-lamp.ts` 分别转动提梁和灯体。`equipment.ts` 根据真实的行走、打击、翻找与受击时间驱动近景。单独打开双臂 GLB 可查看握拳与张开，查看完整动作请使用[陈列室](../../model-showroom.html?study=workshop&model=hands%2Freach&stage=rig&view=live&bones=1&at=0.65)。

只重做双臂和提灯时可在新目录运行下列命令。两个人形各自的命令见上表。

```sh
out="$(mktemp -d)"
run_blender_script() {
  script="$1"
  shift
  "$BLENDER" --background --factory-startup --disable-autoexec --python-exit-code 1 -P "$script" -- "$@"
}
run_blender_script tools/crystal/arms/build.py --out "$out/arms" --all
run_blender_script tools/crystal/arms/verify.py "$out/arms"
node tools/crystal/arms/plates.mjs "$out/arms/orthographic.png" "$out/arms/final.glb"
run_blender_script tools/crystal/lantern/build.py --output "$out/lantern"
run_blender_script tools/crystal/lantern/verify.py "$out/lantern"
```
