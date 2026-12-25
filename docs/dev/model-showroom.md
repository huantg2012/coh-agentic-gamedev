# 模型陈列室

双击项目根目录的 `启动最后的守灯人.command`（macOS），或在项目根目录运行 `npm start`，即可打开[统一启动页](http://127.0.0.1:3177/launcher.html)。正式游戏、模型陈列室、建模工坊和[装备系统](http://127.0.0.1:3177/equipment.html)各自在新标签页打开。[行装图录](../art/outfit/index.html)保留为工坊离线档案。已有开发服务时，在它的地址后加 `/launcher.html` 即可。`npm run dev` 默认也会打开启动页。

原有的 `启动模型陈列室.command` 和 `启动正式游戏.command` 仍可直达陈列室和游戏主菜单。三个启动器共用本机服务，优先检查 127.0.0.1 的 3177、3000 和 3188 端口。首次启动服务的终端窗口需要保持打开。浏览器按地址与端口区分存档，换端口后可能看不到原有进度。

## 查看角色动作

[第一人称武器动作设计 · 羊角锤 V1–V6](first-person-weapon-motion.md)记录了如何选定挥砸动作、用速度曲线定位减速、让双手动态握持，以及如何保留锤面轨迹来调整掌柄角和肘位。[三连击制作复盘](first-person-weapon-motion.md#combo)解释了如何确定反手的接触点、借随挥换向，以及检查循环接缝的速度。

[羊角锤三连击](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=10&hits=111&focus=1)依次演示正手斜砸、反手回击和 V6 过顶重砸。原速全中时，三次接触分别在 290、602、1165 毫秒。可以逐击切换命中和挥空，分别选择 0.8、1、1.25 倍攻速。第一击挥空时，反手提前 65 毫秒到达。第二击挥空时，过顶重砸提前 61 毫秒到达。假人按所选片段后仰避让或受击，工坊不运行战斗判定。

- [单看反手回击](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=8&focus=1)从第一击命中版的左下收势起手。这个姿势取自第一击起手后第 483 毫秒。第 184 毫秒叉尖接触，停到第 211 毫秒后抽离。第 658 毫秒回到待机，默认停播。[接触前的速度图](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=8&velocity=1&at=0.1835&focus=1)和轨迹都跟踪实际接触的那根叉尖。
- [前两击](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=9&hits=11&focus=1)在反手后收招。切换到三连击，右臂会借上扬的余势进入 V6 第 156 毫秒的姿势。速度图在平锤面和叉尖之间分段计算，点击图例可以跳到当前一击各部位的速度峰值。
- [连打 3 → 1](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=10&hits=111&loop=1&focus=1)把第三击的回收直接接到下一轮蓄力，时间轴首尾处于同一段抬臂动作。关闭连打后，第三击会收回待机。复制链接会保存命中组合、攻速和连打选择。

[羊角锤第一击 · 正手斜砸](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=7&focus=1)是三连击的第一段试作。链接默认以原速播放，关闭辅助线。单次用时 796 毫秒，第 290 毫秒由平锤面接触正前方，命中时停到第 324 毫秒。右臂横过身前后，单击回到与 V6 相同的待机姿势。选「随挥最左」可定位平锤面中心向左走得最远的时刻。此版本提供命中、挥空和攻速 ×1.25，保留 V1 至 V6 的原片段。切换版本会按起手、接触、停顿结束和回收对齐。

- 在[接触前的速度图](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=7&velocity=1&bones=1&side=1&rightOnly=1&at=0.2895&focus=1)往回拖到 269.5 毫秒。按[速度分解方法](first-person-weapon-motion.md#怎样判断发力是否连贯)计算，最后 20 毫秒握点沿锤面运动方向的速度从 7.83 降至 7.32 米/秒，锤面相对握点的同向速度从 4.28 升至 5.45 米/秒。锤面继续加速至 12.77 米/秒。
- 打开[右肘命中帧](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=7&elbow=1&bones=1&angles=1&at=0.290&focus=1)。右肘低于肩约 54 毫米，低于腕约 52 毫米，腕角 2.4°，掌柄角 59.8°。切到「V6 · 斜握沉肘」可比较过顶重砸的接触姿势。
- 对照[命中停顿结束](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=7&at=0.324&focus=1)和[同一时刻的挥空](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=7&clip=1&at=0.324&focus=1)。挥空时锤面已经多向左走了约 29 厘米。命中时右手承力不动，左手仍在侧移，灯身继续绕提梁摆动。

查看[羊角锤的第一人称攻击](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&trace=1)时，在武器流程的「攻击动作」选择「第一人称」。工坊用游戏的双臂骨架、持灯和武器控制器重放原地出手，默认以 0.25 倍速播放。画面亮区对应游戏的 3∶2 画幅。「归档产出」保留全身演示和历史图片，「当前模型」单独展示武器。

打开[羊角锤 V6 · 斜握沉肘](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=6&elbow=1&bones=1&angles=0&velocity=0&at=0.394&focus=1)会停在第 394 毫秒。来回切换 V5 和 V6，观察右肘和袖子上缘相对手腕的位置。打开骨架后，左上角显示肘关节角度以及肘相对同侧肩的高度。「右肘视角」可以恢复对照机位，按 F 回到玩家视角。

沿时间轴从第 330 毫秒拖到命中。V6 中右肘随上臂下沉，锤柄逐渐斜过掌心，锤面中心的轨迹和朝向与 V5 相同。打开「握持角度」对比两版命中帧，掌柄角从 70° 变为 53°，右肘从高于肩 5.9 厘米变为低于肩 3.2 厘米。切到「挥空」继续拖到第 412 毫秒，观察收势前的惯性。

打开[羊角锤 V5 · 动态握持](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=5&hand=R&contacts=1&angles=1&bones=0&at=0.394&focus=1)会停在命中帧。切到 V4 看同一帧的腕部轮廓，再切回 V5，从第 308 毫秒拖到第 394 毫秒。锤面仍走 V4 的轨迹，右掌与锤柄的夹角从 92° 收到 70°。点击已选中的特写按钮退出，或按 F 回到第一人称。

- 选择「右手特写」或「左手特写」，拖动画面转动视角，滚轮缩放。「看掌心」可以检查拇指和指尖。复制链接会保留放大视图、所选手、掌心或手背、曲线和接触检查选项。
- 「握持角度」每 2 毫秒采样一次，另采接触和停顿结束帧。腕角取前臂与手掌纵轴的三维夹角，伸直为 0°。右掌与握柄轴比较，左掌与提梁在握点处的切线比较。蓝、白、橙三条辅助线分别表示前臂、手掌和持物方向。
- 「接触检查」按手套蒙皮与握柄截面估算最小间距，单位为毫米。负值表示嵌入，正值表示分离。点击手指名称或掌心可单独标记对应位置，再点一次恢复全部。「拇→指」显示拇指与其他手指表面采样点之间的距离，只能判断接近程度。检查范围限于握持区域，无法推算握力。

评审时先看[第一人称原速播放](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=6&bones=0&angles=0&velocity=0&focus=1)中玩家能看到的 3∶2 画面。允许掌心和握柄在遮挡处穿插。若发现握柄穿出手背、手指悬空、握点滑动或手腕突折，再用特写和接触读数定位。负值本身不作为验收失败的依据。

所有武器都可以在工坊切换「游戏原版」和「动态握持」。羊角锤有专门编排的双手动作，其他武器按各自握柄形状和动作类型调整握姿。更换手套、握柄或提梁模型后，运行 `node --import tsx tools/arsenal/fit-grips.mjs` 重新生成握姿表，再运行 `npm run check:arsenal:grips` 检查骨骼、接触间距、攻击点和握姿复现。启动开发服务后可用 `npm run check:arsenal:browser -- motion` 检查工坊交互。

打开[羊角锤 V4 · 连贯挥砸](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=4&velocity=1&side=1&rightOnly=1&bones=1&at=0.3765)，可以停在第 376.5 毫秒，切换到「V3 · 转肩挥砸」比较同一时刻的骨架和速度曲线。V4 保留了 V3 的肩、上臂和命中姿势，调整了前臂展开和手腕下转的时机。拖动时间轴观察第 350 到 394 毫秒，绿色的手部握点曲线开始下降，橙色的锤面曲线继续上升。

打开[羊角锤 V3 · 转肩挥砸](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=3&bones=0)可以原速预览。第一人称骨架只有双臂，工坊用两肩之间的转轴表现躯干转动。蓄力时右肩后撤，右臂抬起，锤头绕到拳后。右肩开始前送时，锤头仍在后绕。肘先向前下方走，随后拳头下降，锤头最后越过最高点。左肩随转身后撤，左手将灯让到一旁，灯身继续摆动。

从 [V2 · 过顶重砸](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=2&bones=0)到 V6 的单击都用时 1030 毫秒。命中时锤面在第 394 毫秒接触，停顿 48 毫秒后右臂继续向左下方收。挥空时锤头直接越过接触位置，在更低处减速。单次命中和加速片段可开关「训练假人」。假人的受击动作按同一条时间轴播放，工坊没有运行游戏碰撞判定。

从[右侧骨架第 300 毫秒](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=3&side=1&bones=1&rightOnly=1&at=0.300)逐帧向前看，切换 V3 和 V2 比较拳头下降时右肘的方向。打开骨架后，两版单击会按时间顺序列出右肩、肘、拳头握点和锤面的最高点。切换到[「V1 · 斜砸」](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=1&bones=0)或「游戏原版」时，工坊会分别对齐起手、接触、停顿结束和收势。复制链接会保留版本。各版试作仅供工坊预览。

打开[羊角锤速度曲线](../../model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack&draft=3&velocity=1&side=1&rightOnly=1&bones=1&at=0.3645)，可在同一坐标系比较右肩、右肘、右手握点和平锤面中心的三维线速度。四条线共用米每秒刻度。图例显示当前速度、整段峰值及其时间。点击图例可以跳到相应的速度峰值。拖动曲线或时间轴都能暂停并查看同一姿势。橙色区间标记命中停顿。

绘制速度曲线时，工坊每隔 1 毫秒按动作原始时间采样一次，计算相邻三维位置间的距离，除以近景模型的放大倍数和实际片段时间差，将速度标在区间中点。接触和停顿结束处分段计算，接触瞬间显示停顿侧的速度。切换「攻速 ×1.25」会改变片段时间和速度，观看倍速与相机角度不影响读数。曲线只表示相对第一人称骨架参考系的速度大小，无法直接测出关节力矩或撞击力。

- 拖动时间轴即可暂停。左右方向键或「上帧」「下帧」按每秒 60 帧步进。空格播放或暂停。暂停后切换「命中」「挥空」可对照同一时刻。「连击」先挥空再命中。「攻速 ×1.25」会缩短攻击间隔，播放倍速只改变观看速度。
- 橙色区间表示命中停顿。点击时间轴上方的按钮，可直接查看判定时刻和停顿结束时的姿势。工坊每秒采样 240 次估算锤头最高点。V2 至 V6 按三维高度估算，并标出锤面中心重新入画的时刻，其他下砸片段按画面高度估算。轨迹上每个小点相隔 1/60 秒，白点标记判定时刻，圆环跟随所选时间。
- 点击「右侧视角」和「只看右臂」检查肩、肘、腕的配合。右肘角度由骨骼位置计算，接近 180° 时手臂接近伸直。按 F 回到第一人称。暂停时「复制链接」会保存片段、时间、骨架、轨迹和右臂显示选项。

打开建模工坊，在「动作制作」选择「当前模型」，从下方片段列表挑选动作。点暂停后可以逐帧前进、后退或拖动时间条。复制链接会保留片段，暂停时还会保留时间。带历史版本号的归档链接仍打开对应文件。

第一人称双臂按[三个第一人称裂隙的默认攻速](../specs/system-combat.md#攻速倍率)播放。用 1 倍播放观察出手节奏，放慢播放可以查看接触和回稳。工坊的播放速度不会改变角色属性。

- 在第一人称双臂的[正手斜落](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=3)、[反手回扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=4)、[纵向重落](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=5)和[横向挥扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=13)之间切换。对照[四次命中](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=14)和[全部空挥](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=15)，可以看出持物碰到目标后如何停住和回弹。用 0.25 倍速播放[横扫双目标](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=16)可观察两次停顿。工坊只显示动作，接触时刻由预设目标方位计算。
- [守灯人全身演练](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=9)可对照[双臂反手回扫](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=4)和[空手撑扶](../../model-showroom.html?study=workshop&model=hands&stage=animation&view=live&clip=12)。工坊与正式游戏共用守灯人 V3 的全身骨骼控制。工坊可单独观察发力和重心。正式裂隙里，第一人称双臂按玩家输入连击，日光下的全身投影跟随真实握点、受击和倒地过程。泵堂内不开放战斗。
- [负晶行者跪倒与碎裂](../../model-showroom.html?study=workshop&model=Bearer&stage=animation&view=live&clip=11)、[鸣骨祭司振扇探掌](../../model-showroom.html?study=workshop&model=Choir&stage=animation&view=live&clip=5)、[裂颌猎犬侧扑](../../model-showroom.html?study=workshop&model=Hound&stage=animation&view=live&clip=5)和[织晶蛛回钩](../../model-showroom.html?study=workshop&model=Loom&stage=animation&view=live&clip=5)均可切换追逐、三种攻击、左右受击和死亡。「死亡」保留最终落姿，「倒地与碎裂」展示落地到碎晶散开的衔接。六种群落可以单独查看受击和消散。

## 其他打开方式

制作人可以在 COH 项目里说“陈列室”“查看模型”或“查看模型 织晶蛛”。本机的 Codex 口令由个人技能 `coh-showroom` 处理。其他机器可以在项目根目录执行 `npm run showroom`、`npm run 陈列室` 或 `npm run 查看模型 -- 织晶蛛`。启动器会优先复用已运行的本地服务，直接打开 `model-showroom.html`。页面独立运行，不访问游戏存档。

## 整关建模

### 在陈列室和工坊切换模型细节

三个第一人称裂隙共 30 种普通生物，每种各有低、中、重污染三档。另有 3 只重污染巨兽。这 93 个条目在游戏、陈列室和建模工坊中共用三档模型。LOD 指模型的细节等级。污染档决定长出哪些组织或佩戴哪些装备。LOD 决定用多少三角面画出同一档的造型。

- [陈列室的负舟鲸](../../model-showroom.html?model=titan%2Fwhale&lod=2&lodSplit=0.5&lodPair=02)和[工坊的负舟鲸](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=review&lod=2&lodSplit=0.5&lodPair=02)可以直接左右对照。左边显示近景 LOD 0，右边显示极远景 LOD 2。用组合菜单还能选择 0 / 1 或 1 / 2，检查相邻两档的轮廓。两边共用镜头和动作。拖动竖线，或选中竖线后按左右方向键。点击任一档可恢复单独查看。复制链接会保留细节等级和分界线位置。
- 工坊从怪物原画开始。点击「当前模型 · LOD」或「整体验收」进入三维预览。原画、三视设计稿和历史模型转面有各自的标注。人形最新的绑定文件、兽类最新的骨骼文件和巨兽最新的成品文件也能切换三档。要查看游戏额外装配的晶体、尾流及实时生成的群落，请用「当前模型 · LOD」。原画、素模和旧版文件保留各自的内容。
- 面数按选中时可见的网格和重复实例统计。一处群落的实例数会随生长范围改变。巨兽本体外还有 370 个三角面用于绘制烟流、水花或晶屑，工坊直接打开归档 GLB 时只统计本体。灯光、透明像素和着色器的开销需另外衡量。
- 模型控件同时显示三角面、有效顶点和当前帧的绘制次数。有效顶点指网格实际引用的顶点。绘制次数来自当前摄影棚渲染，包含模型的光斑，排除标尺。左右对照时分别统计两侧。游戏内的太阳阴影、气氛与手部另计。
- 在[陈列室](../../model-showroom.html?model=soundings%2FLoom%2Fsevere&lodDistance=180)或[建模工坊](../../model-showroom.html?study=workshop&model=soundings%2FLoom%2Fsevere&stage=review&lodDistance=180)点击「模拟游戏距离」。拖动距离滑杆，点击「正面」或「侧面」切换估算方向。控件按游戏的 69° 垂直视角、3∶2 宽高比和实际主体尺寸计算占比，显示无战斗时在该距离停稳后的推荐档位。群落使用样本的实例分布。巨兽使用到飞行原点的空间距离。摄影棚旋转和缩放只用于看清造型。单档查看时调整距离会应用建议，点击档位按钮可退出模拟并固定网格。
- 链接中的 `lodDistance` 记录世界像素距离，`lodSide=1` 表示侧面。原有 `lod` 和 `lodSplit` 继续有效。`lod=2` 单独查看极远景，`lodPair=02` 表示左侧 LOD 0、右侧 LOD 2。旧版文件仅显示该文件实际拥有的档位。游戏自动选档使用[三档规则](../design-notes/rift-creature-lod.md)，模拟器显示无动作保护时的稳定结果。

[面数预算与导出步骤](../../tools/creature-art/README.md)说明了模型如何进入游戏。[怪物 LOD 优化方案](../design-notes/rift-creature-lod.md)记录了游戏的升降阈值、动作保护与三关采样结果。

### 重污染巨兽

工坊按**原画 → 三视图 → 形体素模 → 骨骼与变形 → 动作制作 → 材质与纹理 → 整体验收**记录本轮制作。选中巨兽后，工坊先打开原画。每个后续阶段的「制作依据」会打开它实际采用的上一版文件。要看最后做出的模型，点击「整体验收」或切到「当前模型」。

| 巨兽 | 01 | 02 | 03 | 04 | 05 | 06 | 07 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 缄声冠鹿 | [原画](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=concept) | [三视设计稿](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=views) | [素模](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=body) | [骨架](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=rig) | [低头聚晶](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=animation) | [材质](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=surface) | [成品与实机](../../model-showroom.html?study=workshop&model=titan%2Fstag&stage=review) · [工程](../art/workshop/titan-stag-review-02/stag.blend) |
| 吞窑巨像 | [原画](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=concept) | [三视设计稿](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=views) | [素模](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=body) | [骨架](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=rig) | [开炉三击](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=animation) | [材质](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=surface) | [成品与实机](../../model-showroom.html?study=workshop&model=titan%2Fkiln&stage=review) · [工程](../art/workshop/titan-kiln-review-02/kiln.blend) |
| 负舟鲸 | [原画](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=concept) | [三视设计稿](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=views) | [素模](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=body) | [骨架](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=rig) | [扬尾起潮](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=animation) | [材质](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=surface) | [成品与实机](../../model-showroom.html?study=workshop&model=titan%2Fwhale&stage=review) · [工程](../art/workshop/titan-whale-review-02/whale.blend) |

首版曾先做模型，又用模型转面辅助绘制三视图。该稿和投影保留在三视图的「历史」选项中。本轮先用文字设定生成场景原画，随后只给绘图工具提供这张原画和造型说明，绘制正面、侧面和背面。建模时依据侧面图的纵向轮廓和正背面的宽度确定网格与关节。工坊把从最终模型导出的同尺度正交投影放在「整体验收」，供对照画稿。归档进度与制作人的评审结论分别记录。

[制作说明](../../tools/titans/README.md)列出了各模型的测量方式、动作时序和导出步骤。工程文件内嵌画稿，可在 Blender 大纲视图的「依据」集合逐张显示。

整关链接把时间停在入场后 1.2 秒。切换污染档可比较同一世界的天空、地表和入场构图。单体链接只展示巨兽及其动作。实际预警范围、遮挡和受击请看[实机对照](../qa/artifacts/rift-field-pressure/index.html#giant)。

| 世界 | 单体转面 | 入场构图 |
| --- | --- | --- |
| 晶化林床 | [缄声冠鹿](../../model-showroom.html?model=titan%2Fstag) | [失声潮林](../../model-showroom.html?study=grove&grade=severe&view=spawn&time=1.2&pause=1) |
| 余烬脊 | [吞窑巨像](../../model-showroom.html?model=titan%2Fkiln) | [倒灰窑场](../../model-showroom.html?study=kilns&grade=severe&view=spawn&time=1.2&pause=1) |
| 破膜盆地 | [负舟鲸](../../model-showroom.html?model=titan%2Fwhale) | [悬潮船墓](../../model-showroom.html?study=soundings&grade=severe&view=spawn&time=1.2&pause=1) |

### 裂隙 · 悬潮船墓

[整关工坊](../../model-showroom.html?study=workshop&model=soundings&stage=concept)收录破膜盆地的十个制作阶段。检索「破膜盆地」可查看整关、11 件场景与交互物件、10 种生物各三档，共 42 项。选[负蚌潜夫](../../model-showroom.html?study=workshop&model=soundings%2FBearer&stage=views)可比较三视原画和实物转面。切到[扇壳藏薪蚌](../../model-showroom.html?study=workshop&model=soundings%2Ffan&stage=animation&view=live)可以播放开壳与取空的动作。

[整关漫游](../../model-showroom.html?study=soundings&grade=severe&view=grove)在独立页面使用正式生成器，请求种子 156。机位包括[悬船](../../model-showroom.html?study=soundings&grade=low&view=packet)、[覆舟](../../model-showroom.html?study=soundings&grade=severe&view=whaler)与[返潮浮灯](../../model-showroom.html?study=soundings&grade=severe&view=exit)。切换到步行即可沿实际通行边界移动。漫游不创建存档。翻找和战斗的现场记录见[实机验收](../qa/ruptured-film.md)。

### 裂隙 · 倒灰窑场

[整关工坊](../../model-showroom.html?study=workshop&model=kilns&stage=concept)记录余烬脊从原画到[实机验收](../../model-showroom.html?study=workshop&model=kilns&stage=review)的十个阶段。第三步可旋转三档灰模，第六步列出重污染样本里的十种生物，第九步可逐帧比较灰流、风幡、吊斗和回风钟。

[整关漫游](../../model-showroom.html?study=kilns&grade=severe&view=grove)使用正式生成器和种子 92。可以在低、中、重污染间切换，单看行走灰模、窑场结构、天幕与远景。选步行后用 WASD 移动，按住右键或用方向键转向。漫游不启动战斗、翻找或存档。游戏内的出发与实走见[专项记录](../qa/cinder-ridge.md)。

工坊为余烬脊归档了 45 个条目，包括整关、14 件场景与交互物件、10 种生物各三档。输入「余烬脊」也能找到原始模型文件。共用的原画、骨架和成品也会在对应阶段显示。可对照[重污染负窑人](../../model-showroom.html?study=workshop&model=kilns%2FBearer%2Fsevere&stage=binding)、[低污染司风者](../../model-showroom.html?study=workshop&model=kilns%2FChoir%2Flow&stage=binding)，也可以拖动[瓷巢翻找](../../model-showroom.html?study=workshop&model=kilns%2Fnest&stage=animation)的时间轴。

### 裂隙 · 失声潮林

[整关工坊](../../model-showroom.html?study=workshop&model=grove&stage=concept)有十个阶段。布局、行走灰模和路线各有低、中、重污染三个样本。第 03 步可切换三个静态灰模 GLB，第 06 步保留猎犬与织晶蛛早期的基础 GLB。两档游戏网格见[猎犬](../../model-showroom.html?study=workshop&model=Hound&stage=rig)和[织晶蛛](../../model-showroom.html?study=workshop&model=Loom&stage=rig)的「骨骼与变形」。两个人形的完整骨架、动作和三档晶体网格分别保存在各自的绑定阶段。点「当前模型」可以检查游戏采用的动作和嵌晶。[第 10 步](../../model-showroom.html?study=workshop&model=grove&stage=review)的三档记录来自独立临时存档。定点接敌的截图单独标明。

[整关巡览](../../model-showroom.html?study=grove&grade=severe&view=spawn)可选三档污染，种子固定为 156。切换完整场景、行走灰模、林床结构、天幕与远景。选择出生点、空洞、信标、地貌或生物机位，按暂停键可固定画面。点「从出生点步行」后用 WASD 移动，用右键或方向键转向。这里不触发战斗、翻找或存档。

共 108 个条目，含整关、30 种生物与分档组合、23 个地貌样本、26 个手臂和物件条目、27 个环境与动态景观条目，以及破碎晶簇。低、中、重污染各用独立模型条目，输入「裂隙 猎犬 重污染」可缩小范围。旧的薪柴堆链接会跳到[断纤晶结](../../model-showroom.html?model=landmark%2Ffractured-fibres)。[拨纤动作](../../model-showroom.html?study=workshop&model=hands%2Freach&stage=rig&view=live&bones=1&at=0.65)可暂停、逐帧或反向拖动。没有固定周期的场景动态提供 30 秒观察窗口。

九组设定共十张 AI 原画。原有三张独立绘制的三视设计稿。本轮又依据失声潮林的原画补绘了兽类、附地群落和浮空群落的三视设计稿。设定图由主条目保管，其余条目标明「共用设定」，独立评审不共用。旧版分色图仅作历史技术参考。详见[实机与陈列室验证](../qa/crystal-first-person.md)。

[双臂](../../model-showroom.html?study=workshop&model=hands&stage=views)、[负晶行者](../../model-showroom.html?study=workshop&model=Bearer&stage=views)、[鸣骨祭司](../../model-showroom.html?study=workshop&model=Choir&stage=views)各有十个阶段。第二步可对照造型原画与模型。素模、骨架、服装、装备和绑定阶段提供独立 GLB。两个人形各自的三档共用未分档的素模、骨架、服装和装备，绑定后才切换实际嵌晶。原始人形文件默认展示中污染组合。双臂的第一人称机位取自实际近景镜头。可在右手特写中单看掌骨和十五根指骨，或切换到油布袖口查看肘腕关节。四个可编辑的 Blender 文件和从空目录复建的命令见[制作记录](../../tools/crystal/README.md)。

### 净化点 · 潮钟泵堂

选择「净化点 · 潮钟泵堂」，进入[建模工坊](../../model-showroom.html?study=workshop&model=station&stage=concept)。左侧按整关概念图、空间与分区、可行走灰模、动线与碰撞、建筑与结构、装置与陈设、海域与远景、材质与光照、机关与环境动态、整关验收依次留档。第 03 步有独立的灰模 GLB。每一步的版本菜单都可切换初版与第二版。[第 07 步「海域与远景」](../../model-showroom.html?study=workshop&model=station&stage=exterior)另有 V3「逆海」，从该步进入整关巡览会直接打开[逆海机位](../../model-showroom.html?study=tide&stage=exterior&view=undertow)。选「沉城」可回到第二版的取景角度。第 01 步初版为整关原画，第二版为三维取景的氛围修订稿。第 10 步另有重建前的历史泵站、初版反馈和[同机位对照](../art/workshop/station-review-02/compare.jpg)。历史泵站不参与潮钟泵堂的版本编号。归档图片与 GLB 是当时的快照，“当前模型”和“整关巡览”始终反映工作树或构建包中的实现。

从页头打开[整关巡览](../../model-showroom.html?study=tide)。左键拖动环绕，右键平移，滚轮缩放。机位菜单可以快速定位到双闸、温室或炉边。切到完整场景或行走灰模，点“从出生点步行”，使用 WASD 移动。灰模与成品共用行走和碰撞规则。巡览可以暂停环境动态，保留自由移动。它不读写游戏档案，E 键操作、真实装备、修复及出击请在[正式游戏](../../index.html)验证。

整关源文件和复现命令见[净化点实机记录](../qa/haven.md)。泵堂和潮林分别使用 `station` 与 `grove` 的整关阶段，不会改变人物、单体装置和怪物的步骤。新增产出或评审仍沿用工坊原有的追加保存规则。

[行者转面](../../model-showroom.html?study=pixel&model=Bearer&lines=720&view=original)从背筒一侧观察。拖动旋转，滚轮推近，按空格对比原图和像素画面，按 F 复位。

## 建模工坊

在陈列室选中模型，点击顶部的“建模工坊”。[守灯人整体验收](../../model-showroom.html?study=workshop&model=keeper&stage=review)默认打开《潮痕》V3 的成品模型。版本菜单保留重做前的光照画面。返回陈列室时会恢复所选模型和进入时的显示模式。

在工坊顶部点击“搜索模型”或按 `/`，输入名称、编号、分组、所属场景或源文件路径。用空格组合关键词，例如“提灯 装备”。列表优先显示名称或编号完全匹配的模型。按 ↑ ↓ 选择，回车打开，也可直接点击结果。按 Esc 或点击其他区域取消。取消或选中当前模型时，阶段、版本与正在查看的文件保持不变。

### 守灯人《潮痕》V3

工坊已留档 10 步。可在[穿戴绑定](../../model-showroom.html?study=workshop&model=keeper&stage=binding)查看三组动作，或在[成品](../../model-showroom.html?study=workshop&model=keeper&stage=review&clip=5)打开举灯观察，再切换其余六段动作。第 09 步有布料、皮革、金属和玻璃的近景。第 10 步保留多角度画面、像素小样与泵站实景。[动作短片、Blender 源文件与检查记录](../art/workshop/keeper-review-01/README.md)存放在项目里。

[摄影棚](../../model-showroom.html?model=keeper)、[灯与晶](../../model-showroom.html?study=pixel&model=keeper)和[正式游戏泵站](../../index.html)默认使用 `public/haven/keeper-v3.glb`。正式游戏从主菜单开始或继续时读写本机存档。可在陈列室单独选择[守灯人（旧版）](../../model-showroom.html?model=keeper-legacy)对照。

### 制作阶段

| 模型 | 阶段顺序 |
| --- | --- |
| 玩家与人形 NPC（角色分类） | 原画 → 三视图 → 人体素模 → 骨骼绑定 → 服装建模 → 装备建模 → 服装与装备绑定 → 动作制作 → 材质与纹理 → 整体验收 |
| 第一人称双臂 | 沿用角色十步，重点检查手指、袖口、握点和镜头遮挡 |
| 怪物 | 原画 → 三视图 → 形体素模 → 骨骼与变形 → 动作制作 → 材质与纹理 → 整体验收 |
| 装置和带动画片段的源文件 | 造型原画 → 三视图 → 形体素模 → 关节与约束 → 运转动画 → 材质与纹理 → 整体验收 |
| 静态装备、环境、地貌和其他静态源文件 | 造型原画 → 三视图 → 形体素模 → 材质与纹理 → 整体验收 |

### 操作与评审

1. 左右方向键切换阶段。阶段用稳定编号归档，调整顺序后仍可打开旧链接和历史记录。标注“旧版参考”的版本保留原件与评审，不计入本轮留档进度。没有产出的阶段显示“待制作”。
2. 每个阶段完成一稿后，点击“记录产出”，填写版本名和制作说明，选择 PNG、JPG、WebP 或自带资源的 GLB。一次可以记录 1 到 12 个文件，合计上限 64 MB。查看三维模型时也能直接保存当前视图的 PNG 截图。需要以后重新旋转查看时，保存独立的 GLB 文件。
3. 在“版本记录”中选择版本和文件。滚轮缩放图片，放大后拖动平移。三维文件沿用陈列室的旋转、缩放、白模、纹理等功能。点击“当前模型”可查看陈列室现状，点击“归档产出”可返回原文件。“复制链接”保留当前模型、阶段、版本和文件。
4. “写评审”将结论与意见追加到选中版本。每个新版本初始为“待评审”。左侧阶段状态取最新版本的最后一条评审。旧版的意见始终保留。通过要由制作人确认。留档进度只统计本轮有产出的阶段，评审结论单独显示。

### 绑定与动作检查

- [第 4 步骨骼绑定](../../model-showroom.html?study=workshop&model=keeper&stage=rig)没有独立版本时，工坊可借用最新素模版本中的 GLB，并标明“素模参考”。带骨架的模型可以切换骨架透视，数字代表骨骼数。连线显示关节父子关系，末端没有独立子关节时只显示关节原点。截图包含当前可见的骨架。
- [第 7 步服装与装备绑定](../../model-showroom.html?study=workshop&model=keeper&stage=binding)单独保存穿戴后的变形和跟随测试。检查抬臂、屈膝、迈步时的袖口、衣摆、软管和握点。该步骤由制作人检查，工坊不会自动判定穿模。
- [第 8 步动作制作](../../model-showroom.html?study=workshop&model=keeper&stage=animation)可切换 GLB 中的动作片段，拖动时间轴即暂停。上帧和下帧按每秒 30 帧检查，时间以秒显示。播放支持 0.25、0.5、1、2 倍速和循环。打开“过渡”后，播放中切换片段会混合最多 0.25 秒。暂停时切换直接查看新片段的起点。复制链接可保留骨架开关、片段和暂停位置。
- 守灯人的“当前模型”保留七段原动作和六段全身演练，另有净化点正式使用的[慢走](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=13)与[跑步](../../model-showroom.html?study=workshop&model=keeper&stage=animation&view=live&clip=14)。旧版从程序姿势采样出待机、慢走、坐下与起身、跑步。第 03 步素模只含骨架，未带动作片段。参考预览均不自动生成阶段版本。其他仅由程序实时驱动的模型可以暂停和调速，缺少独立片段时不显示时间轴。

本机开发服务把文件保存在 `docs/art/workshop/<版本编号>/`。每版独立存放 `record.json`、原件与后续的 `review-*.json`。换浏览器后访问同一项目服务即可查看。更新工作树后刷新页面。工坊只在本机开发服务中允许追加记录，静态构建包含当时全部原件和评审，只支持查看与下载。存入工坊不会自动提交 Git 或替换游戏中的模型。

守灯人的四组旧版留档均由陈列室现有模型导出，包含外套白模、面罩、背具、提灯、全身纹理和光照视图。守灯人重做的[原画 V3](../art/workshop/keeper-concept-03/keeper-concept.png)和[三视图 V3](../art/workshop/keeper-views-03/keeper-views.png)使用 A 姿势，提灯放在原画的角色旁边。两阶段各有三版，见[绘制记录](../art/workshop/keeper-prompts.md)。制作人已选定 V3。[第 3 步人体素模](../../model-showroom.html?study=workshop&model=keeper&stage=body&revision=keeper-body-01)已收录独立 GLB、素模三视图、V3 轮廓对照与关节图。尺寸依据和 Blender 源文件见[素模记录](../art/workshop/keeper-body-01/README.md)。

## 灯与晶 · 像素小样

点击陈列室顶部的“像素小样”打开 `model-showroom.html?study=pixel`。顶部可以切换泵站守灯人和晶林负晶行者。拖动旋转、滚轮拉近、F 复位。空格在全像素画面和分屏对比间切换，分屏中线可拖动。暂停后仍可调整镜头和抖色。

两组小场景使用独立布景和灯光。负晶行者使用冷灰雾、铁灰晶柱和暖色逆光，青绿色集中在眼部、晶簇和裂纹。切换回泵站会恢复原有灯光。“原图”展示小样当前机位未经像素化的画面。像素版默认使用 720p，16∶9 画面按 1280 × 720 采样，其他画幅按比例调整宽度。也可切换至 480p、360p 或 240p。链接中的 lines 参数保留所选档位。原图和像素版共用同一条曝光和色调映射曲线。像素版在 Oklab 色彩空间里分别处理实体的明暗和颜色，按深度差加深局部轮廓。天空保留连续渐变。远处的浓雾和叠加光晕逐渐减弱色阶。开启抖色后，实体使用有序明度抖色，天空仅在输出时加入不足一级的灰度变化。底部的曝光补偿可在 −1.5 到 +1.5 EV 之间调整，点击数值恢复默认。正式净化点和晶化林床共用这套像素处理。陈列室的控制项独立，正式游戏在主菜单或 Esc 菜单的“画面设置”中选档。正式游戏为 3∶2 画幅，默认 1080 × 720。

原图和像素版都使用四倍多重采样来平滑晶刺边缘。小样和正式晶林共用晶柱与岩地材质。晶柱的细纹随距离逐渐并入较宽的矿脉，地面反光跟随岩层起伏。可在负晶行者画面暂停后缓慢拖动镜头，查看右上方晶柱和右下方湿地。拉近后可检查负晶行者肩部晶簇、面罩、前臂和下颌细丝。详见[角色近景验证](../qa/crystal-first-person.md#负晶行者近景coh-e329)和[环境运镜验证](../qa/crystal-first-person.md#晶林运镜稳定性coh-e328)。

[泵站对比](../qa/artifacts/pixel-study/keeper-compare.png) · [晶林对比](../qa/artifacts/pixel-study/bearer-compare.png) · [近景](../qa/artifacts/pixel-study/detail.png)

## 查看模型

- 用左侧分类筛选角色、怪物、装备、装置、环境、地貌和源文件。按 `/` 搜索名称、编号或文件路径。按回车显示第一项，方向键左右切换筛选结果。
- 左键旋转，右键平移，滚轮缩放。`F` 恢复取景，`Z` 切换专注模式。点击右侧模型结构中的节点可单独查看，点击“显示全部”还原。
- 数字键 `1` 到 `6` 依次切换光照、白模、纹理、线框、法线和 UV 棋盘格。UV 是贴图与模型表面的对应坐标。暗红表示没有这组坐标。程序纹理可直接按空间位置计算，模型没有 UV 也可以有纹理。
- “对比”在相同机位下显示两种效果，可以拖动分界线。主光方位、曝光和背景可调。“转台”旋转视角，“动画”暂停或恢复已接入的动态效果。
- “复制链接”保留模型编号、查看模式和选中的 LOD。“导出画面”保存当前视口的 PNG，包含背景及已启用的网格，不包含面板。
- 摄影棚采用独立布光。纹理模式对标准材质保留贴图、顶点色和程序底色，去掉光照计算。体积雾、空间空洞等自定义着色器保留原效果，在白模、线框等模式下显示用于渲染效果的几何体。面数和顶点数按可见实例累加。动态模型的读数取选中时刻。

## 自动收录范围

`COH-F048` 在开发服务中实时读取模型目录。打包时 Vite 把当前目录写入 `dist/showroom-models.json`。静态部署更新需要重新构建。

1. `public/` 及子目录下的 GLB、glTF、OBJ、FBX、PLY、STL 文件会按路径收录。多个顶层节点可以单独查看。OBJ 读取几何，建议使用自带材质的 GLB。Blender 工程请先导出游戏使用的模型。
2. `src/dev/showroom/` 中的接入代码直接调用游戏生成器。怪物使用与游戏相同的生成数据，修改 CSV 后沿用该表的正式生成流程。泵站、沉城、林床和地貌按场景节点、装置或形状枚举收录。动态场景使用固定预览输入。模型结构可以继续查看子节点。程序生成的随机世界展示代表性样本。
3. 新增独立程序生成器时，在 `src/` 下提供 `*.models.ts`，默认导出一个接收 `Registry` 的函数。调用生成器后用 `add` 提供稳定编号、中文名称、分类、来源路径、所属场景、根节点以及可选的动画更新函数。参照 `haven.models.ts`。Vite 自动发现这类文件。构建检查会标出依赖图中未被接入的、直接创建三维网格的生产模块。它无法推断任意新函数的调用参数，也无法判断已接入模块内所有条件分支是否被采样。
4. 收录范围是游戏三维模型。二维贴图、旧像素精灵、全屏后处理、纯粒子天气和独立实验原型不单列。总条目数包含场景组合、可拆部件和源文件。

## 验证

`node tools/qa/check-workshop.mjs` 启动隔离的临时项目，检查搜索、键盘选取、输入法合成事件、取消与旧版保留、分类流程、骨架透视与截图、动作切换和逐帧、暂停链接、文件直达、图片缩放、GLB 绘制、截图、评审、版本留存、切换模型、返回显示模式及本机写入限制。与陈列室检查共用 Playwright 和 Chrome 的环境变量。

`tools/qa/check-pixel-study.mjs` 分别检查两名角色躯干的颜色数量和晶林天空的渐变，覆盖四档分辨率与 720p 抖色开关。COH-E330 同机位补测时，关闭抖色，负晶行者右侧暖色天空 131 × 282 像素区域中，相邻两行同列任一 RGB 通道相差超过 7 的像素对由 898 降至 46，共 36,811 对。星屑也会计入。

`tools/qa/check-showroom.mjs` 通过浏览器检查名称直达、筛选、部件、分屏、导出和逐模型渲染。可用 `SHOWROOM_URL` 指定 Vite 服务根地址。`tools/qa/check-showroom-sync.mjs` 会创建临时资产目录，自动验证增、改、删。测试读取 `PLAYWRIGHT_MODULE` 和 `CHROME_PATH`，也可直接使用环境中的 Playwright 与 Chromium。
