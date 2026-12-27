# 武器动作工坊

**裂隙当前采用的动作**　棍 4 件、矛 5 件、锤 4 件和刀 5 件已经在新行程中使用终版三连击。链锤和警棍已退出动作工坊和新行程。工坊按原动作时间显示，实战按每把武器的速度和角色构筑调整。下文的「游戏原版」用于历史对照。详见[分武器参数、检视和实战](../qa/field-melee.md)。

运行 `npm start`，从启动页打开[武器动作工坊](http://127.0.0.1:3177/weapon-motion.html)。桌面工作区左侧是武器动作库，中间是第一人称预览和时间轴，右侧是当前版本、攻击时序、跟踪点和游戏原版的动作说明。工坊只读正式武器数据，不写入游戏存档或建模工序。

## 第一人称体验模式

在页首点击「体验模式」，带着当前武器进入训练场，也可以直接打开[长矛练习](../../weapon-motion.html?weapon=long_spear&practice=1)或[羊角锤练习](../../weapon-motion.html?weapon=claw_hammer&practice=1)。假人固定在场地中央，地面大圈间隔 1 米，小刻度间隔 25 厘米，箭头指向靶心。右下角的靶距是玩家到靶座中心的水平距离。

- 用 WASD 移动，按住 Shift 快走。点击场地后用鼠标转向，也可以用方向键或按住右键拖动。左键或空格轻点一次出一击，连点接招，按住持续攻击。按 Esc 暂停并释放鼠标，切出窗口也会暂停。
- 按 Q、E 或用左下角菜单换武器。每次换武器或按 R 复位，角色回到对应的试打距离，命中记录归零。可单独开关镜头跟进和音效。点击「返回工坊」回到当前武器的预览。未换武器时，恢复进入前的版本和暂停帧。
- 18 件有三连击的武器默认使用「实战范围」。训练场把起始站位标成该武器的距离上限，以立柱底部为固定参照点。每击都用[正式判定](../../src/systems/arsenal/projection.ts)检查横向覆盖，还要求瞄准高度落在假人的皮面上。命中时优先用模型实际扫到的部位播放火花。支架、地面、镜头位移和假人的退让都不会延长射程。按钮上的米数是训练场距离。
- 点「实战范围」可切换成「轨迹判定」，逐击检查模型与皮面实际相交的位置。在这种调试方式下，不同部位的曲率会造成擦过或落空。检查游戏射程时请切回「实战范围」。
- 另外 10 件武器使用动态握持单击。没有专用触靶动作的近战武器会补测瞄准方向的近战距离，鱼叉按瞄准方向和射程检测。体验模式只用于试手感，不结算正式战斗伤害、耐久或存档。

用 `npm run check:arsenal:browser -- practice` 验证进出工坊、移动、转向、命中和挥空，用 `npm run check:arsenal:browser -- practice-weapons` 逐把验证 28 件武器的起始站位。连击和假人几何检查分别运行 `node --import tsx tools/arsenal/practice-combo.mjs` 和 `node --import tsx tools/arsenal/practice-contact.mjs`。

## 选择武器和版本

- 按 `/` 搜索名称、武器编号或动作。还可以按武器类别、三连击编排进度筛选。左侧每行的三格对应三击，进度只统计已经编排的连击。评审结论和是否接入游戏分开显示。
- 工坊里的 28 把基础武器都能选择「游戏原版」和动态握持试作。工坊默认打开羊角锤已验收的三连击。四把锤、四件棍类武器、五件矛类武器和五把刀都有三连击。其余 10 把武器默认展示各自的动态握持，可以切换命中、挥空、先空后中的连续出手和加速片段。
- 先按原速观察，再拖动时间轴或曲线暂停。按左右方向键逐帧，按空格播放或暂停，按 F 回到第一人称。点「放大视图」隐藏两侧面板，按 Esc 恢复。切换版本时会尽量对齐接触和回收阶段。
- 点击底部「转台」旁的「地面网格」可显示固定在场景中的地面参照。每小格 25 厘米，每大格 1 米。网格默认关闭，切换武器、版本或隐藏训练假人时保留开关状态，评审链接也会记录这个设置。
- [用地面网格观察短矛重刺](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&grid=1&focus=1&bones=0&kick=1)。播放时看靶座两侧的格线，切换「镜头跟进」对照前冲和回震。暂停后镜头恢复固定，仍可用网格观察武器和假人的相对位置。
- 在「攻击时序」中点击某一击，直接查看接触帧。末速按接触前最后 1 毫秒原片的位移与实际播放该段动作所需的攻击时间计算。观看倍速不改变末速。挥空取本应接触的时刻。
- 「复制评审链接」保留武器、版本、片段、攻速、播放速度和已选的检查项。暂停时还会保留时间。旧建模工坊的 `view=attack` 链接会转到独立页面，缺少版本号时沿用旧入口的游戏原版。
- 页首可返回当前武器的建模归档或装备详情。建模工坊继续负责持握绑定和全身动作检查。「裂隙已采用」标明当前实战版本。工坊中切换试作不会改写裂隙配置。

## 读懂第四条速度曲线

前三条分别测量右肩、右肘和右手握点。第四条和轨迹跟踪同一个实体点，右侧会说明取点依据。按钮和图例随当前攻击部位变化。

| 类型 | 取点和读数范围 |
| --- | --- |
| [短矛原版](../../weapon-motion.html?weapon=short_spear&draft=0&velocity=1&trace=1&at=0.2)等刚性武器 | 按动作表的标定坐标在已装配的武器表面找最近点。记录该点在模型中的位置，随后跟随模型运动。 |
| [短矛三连击](../../weapon-motion.html?weapon=short_spear&draft=25&velocity=1&trace=1&at=0.72&side=1) | 三刺都跟踪装配后燧石尖端的同一处实体顶点。右侧视角能看清矛尖和握点沿矛轴一同前进。 |
| [匕首三连击](../../weapon-motion.html?weapon=dagger&draft=25&velocity=1&trace=1&at=0.604)等挥砍版 | 每刀单独跟踪首次接触头靶的刃口顶点。匕首第二击取对侧刃。切换顶点时断开轨迹，速度曲线的每个区间用同一顶点求两端位置。 |
| [链镰](../../weapon-motion.html?weapon=chain_sickle&velocity=1&trace=1) | 在链条伸展时选定链头表面的一点，随关节运动。原动作在命中切换时存在跳位，轨迹在此断开，速度分两边计算。 |
| [鱼枪](../../weapon-motion.html?weapon=speargun&velocity=1&trace=1)等投射武器 | 跟踪近景模型发射部件的最前端。曲线无法推算实战弹道或射程。 |
| [羊角锤](../../weapon-motion.html?weapon=claw_hammer&draft=10&velocity=1&at=0.6015) | 正手和过顶重砸跟踪平锤面中心，反手跟踪先接触的叉尖。换端时分开计算，避免跨越锤头产生虚假的速度峰值。 |
| [铁锤](../../weapon-motion.html?weapon=iron_hammer&draft=10&hits=111&focus=1) | 正手和过顶重砸跟踪方锤面中心，反手跟踪背面先触靶的下角。 |
| [木槌](../../weapon-motion.html?weapon=mallet&draft=10&hits=111&focus=1) | 正手和过顶重砸跟踪圆槌面中心，反手跟踪背面的下缘。 |
| [尖锤](../../weapon-motion.html?weapon=pick_hammer&draft=10&hits=111&focus=1) | 正手和过顶重砸跟踪凿头尖端，反手跟踪另一端的平锤面下缘。 |
| [撬棍](../../weapon-motion.html?weapon=crowbar&draft=25&hits=111&velocity=1&at=0.6255&focus=1) | 重击版、蓄势版和示范版都依次跟踪弯头外侧、弯钩的一根叉尖和弯头背棱。每次换面都断开轨迹，保留固定的模型顶点来测速度。 |

## 锤类三连击试作

铁锤、木槌和尖锤与羊角锤共用[三段单击和六段衔接](../../src/dev/showroom/hammer-combo.ts)。打开三连击后，可以逐击切换命中和挥空，或开启「连打 3→1」。全中时，三击依次在 290、602、1165 毫秒触靶。单看第一击、第二击和第三击的链接编号依次为 `draft=7`、`8`、`6`，前两击为 `9`，三连击为 `10`。三把新锤各自保留之前的动态握持（`draft=5`）和游戏原版（`draft=0`）。

[锤头与握点配置](../../src/dev/showroom/hammer-heads.ts)记录每把锤的握柄位置和两端接触点。工坊按实际柄形拟合手指，反手按锤头宽度调整横向行程。尖锤的弯柄沿掌心方向装配，过顶时右肩内收，让较长的凿头仍能击中同一个假人。四把锤的三连击已接入裂隙。

## 刀类动作学习与设计

<a id="blade-cut"></a>

### 五把刀的挥砍版

[双机位分镜和参考录像分析](first-person-blade-motion.html)使用工坊的手臂、武器和假人采样。按 1 至 3 切换招式。第一人称看刃口如何过靶，后上方看右肩、肘、掌面和提灯。分别选择三刀的结果后，可按同一组合进入工坊。

1. [正手斜斩](../../weapon-motion.html?weapon=sabre&draft=21&bones=0&kick=1)。右肩后收时屈肘提刀，拳先过中线，刀刃从右上斜切到左下。左手把灯收向身侧，给随挥让路。
2. [反手回撩](../../weapon-motion.html?weapon=sabre&draft=24&hits=11&bones=0&kick=1)。右拳还在往左下走，前臂已经开始翻转。四把单刃刀用同一侧刃向右上切出。[双刃匕首](../../weapon-motion.html?weapon=dagger&draft=24&hits=11&bones=0&kick=1)保留握法，改用另一侧刃，肘和掌面随之调整。
3. [高位重斩](../../weapon-motion.html?weapon=sabre&draft=23&bones=0&kick=1)。回撩带起右臂，肘向右后上方引，握刀的手高过头顶。肩先转回，拳还在上升，随后肘向前下方展开。主刃从靶头右上方切入。靶面先让位，刃口短暂受阻，肩和拳继续下沉，带刀向左下方切出。挥空时手臂走完更长的弧线才回收。

#### 肩、肘和手腕怎样配合

举臂时，锁骨会抬高并后收，肩胛骨会向上旋转、向后倾斜。[肩关节复合体三维实测](https://pubmed.ncbi.nlm.nih.gov/19181982/)记录了这组联动。[正手扣杀的高速摄影分析](https://www.jstage.jst.go.jp/article/sobim/18/3/18_KJ00000971912/_article/-char/en)说明了转体、转肩与手部加速的时序。这里借用上肢发力顺序，刀路和握法按单手持刀另行设计。

[工坊手臂](../../src/dev/showroom/blade-take.ts)没有独立肩胛骨。动画用右肩位移和上臂旋转表现抬臂，保持上臂和前臂长度不变。过靶前 148 毫秒，右肘比肩高约 9.7 厘米。接下来的 61 毫秒里，肩先向前约 5.7 厘米，拳仍向上约 4.4 厘米。触靶时肘还弯着约 29～35°（工坊显示的肘内角约为 145～151°），腕弯约 6～8°。这些数值来自模型采样，只用于复查这套动作。

[每把刀的三个刃口顶点](../../src/dev/showroom/blade-edges.ts)各自对应一套过靶姿势和速度。逐击选择命中或挥空，会改变[下一刀如何借随挥起手](../../src/dev/showroom/blade-strokes.ts)。打开「镜头跟进」后，暂停时保留当前刀的镜头。关闭跟进或显示骨架、轨迹即可切回固定机位。暂停后换刀，工坊会按同一击距过靶时刻的时间差对齐。

#### 第三刀的随挥对照

下表按原速从三连击起点计时。从[短刀高位蓄势](../../weapon-motion.html?weapon=short_knife&draft=25&hits=111&at=1.005&bones=0&kick=1)逐帧前进，或打开[弯刀第三刀的随挥对照](../../weapon-motion.html?weapon=sabre&draft=25&hits=111&at=1.295&bones=0&kick=1)，切换第三刀的命中与挥空。最后一列是过靶后 76 毫秒内，同一刃口顶点相对场景向下的位移。数值不计镜头运动，也不代表伤害或力的大小。

体验模式会根据玩家的位置和视角，检查从刃根至刀尖的[整段开刃轮廓](../../src/dev/showroom/blade-edges.ts)。工坊取过靶前 48 毫秒至过靶后 42 毫秒，前两刀每隔 6 毫秒记录一次刀刃位置，第三刀每隔 3 毫秒记录一次。重斩过靶时弧线较陡，增加采样可以减少贴身时把刃根误判为命中的情况。刀柄和刀背不计入这段检查。此项检测只用于试打，正式战斗按武器每击的距离、宽度、目标数和视线遮挡结算。

| 武器与试放 | 三次过靶（毫秒） | 收刀结束 / 连打周期（毫秒） | 第三刀向下位移，命中 / 挥空（厘米） |
| --- | --- | --- | --- |
| 短刀 · [全中](../../weapon-motion.html?weapon=short_knife&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=short_knife&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=short_knife&practice=1) | 224、606、1153 | 1700 / 1593 | 41.5 / 54.3 |
| 匕首 · [全中](../../weapon-motion.html?weapon=dagger&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=dagger&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=dagger&practice=1) | 223、604、1150 | 1697 / 1590 | 42.2 / 54.3 |
| 砍刀 · [全中](../../weapon-motion.html?weapon=machete&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=machete&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=machete&practice=1) | 259、676、1258 | 1805 / 1698 | 38.3 / 53.8 |
| 弯刀 · [全中](../../weapon-motion.html?weapon=sabre&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=sabre&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=sabre&practice=1) | 246、650、1219 | 1766 / 1659 | 40.3 / 53.6 |
| 剔骨刀 · [全中](../../weapon-motion.html?weapon=boning_knife&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=boning_knife&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=boning_knife&practice=1) | 230、618、1171 | 1718 / 1611 | 41.1 / 53.3 |

## 矛类动作学习与设计

<a id="spear-turn"></a>

### 五件矛的转体版

[钩矛双机位分镜](spear-three-thrusts.html)保留第一轮转体试作的离线取样，当前时序见下表。页面默认停在第一刺第 7 帧，用左右方向键对照「重刺版」和「新稿」。重刺版第 1 至 7 帧右肘向外走，握点却向内退，第 8 至 12 帧握点又向外补了 11.6 厘米。转体版第 1 至 7 帧，握点向外走约 10.8 厘米，同时回拉约 7.4 厘米。

第二刺原本按背面示范设计，右手被身体挡住后误判了翻掌方向。补拍的第一人称示范中，2.1 至 2.5 秒能看见拳往下收时远端先竖起。3.4 秒左右杆头先从下方入画，握点随后出现。工坊把落点从圆扣移到头靶下缘，右肘留在右侧，杆尾在拳的左下方，矛尖沿右前上方刺出。录像用于辨认动作方向，下面的时间来自工坊原速。
#### 从步战录像到第一人称

- 观察[《骑马与砍杀 2》步兵枪术，17 分 30 秒](https://www.bilibili.com/video/BV1Jp4y1R74a/?t=1050)。从角色背后看，枪尖随着对手移动保持指向，随后持枪手由右侧送出。[TaleWorlds 的战斗设计说明](https://www.taleworlds.com/en/Games/Bannerlord/Blog/32)讨论了质量、刺速和接触前的加速距离。这里采用步战出枪的先后次序，骑乘速度和伤害算法没有带入本作。
- 对照[《骑士精神 2》单手矛第一人称片段，1 分 27 秒](https://www.bilibili.com/video/BV1sJ4m1g7Bj/?t=87)。矛尖从低处进入，接触后对手的身体先失衡，持矛手稍后收回。开场待机只看得见杆身前段。[Torn Banner 的动作更新](https://chivalry2.com/2021/08/10/update-house-galencourt/)把单手矛的一种横击改为不同的刺击，后来又[放慢了接续节奏](https://chivalry2.com/2022/03/28/patch-2-4-2/)。本作保留三条不同刺线，用转肩、翻臂和引肘高度区分，三击均在同一距离判定。
- 右肘在待机时下沉，握点回到肋旁，杆尾自然离开画面。起势时右肩转开，肘同时外展后引，拳随上臂抬起。前两击都在触靶前 70 毫秒确定杆轴，肩和肘沿着出手方向推进，最后加速伸臂。握点与矛尖一起走，手腕不承担纠正刺线的任务。第一刺压入上胸，第二刺从下方送入，第三刺从高处压下。
- [镜头曲线](../../src/dev/weapon-motion/impact-view.ts)让视线落后于持矛手。用 900 × 600、工坊原速、长矛全中复测，从接触到尖端收住，固定镜头下前两击握点净位移约 132、152 像素，矛尖约 55、64 像素。开启跟进后，握点分别约 148、145 像素，矛尖约 78、78 像素。[骨架检查](../../tools/arsenal/check-grips.mjs)同时测量实际轴向行程和屏幕净位移，以免镜头抖动掩盖停手。
- 下表取自[动作曲线](../../src/dev/showroom/spear-turn.ts)和[随动时序](../../src/systems/motion/thrust.ts)。击中部位用于假人演示。裂隙里角色沿玩家当前朝向出手，三击的模型接触点都落在准线和同一纵深上。命中后发生的位移只影响画面。


| 动作 | 单击接触 | 连击全中 / 全空 | 触靶后的动作 |
| --- | ---: | ---: | --- |
| [引肘正刺](../../weapon-motion.html?weapon=short_spear&draft=21&bones=0) | 302 毫秒 | 302 / 302 毫秒 | 胸靶随矛尖走 38 毫秒，矛尖在 85 毫秒收住，共前送 21.7 厘米。肩在 107 毫秒收住，125 毫秒开始抽回。挥空前探 27.9 厘米。 |
| [反手上刺](../../weapon-motion.html?weapon=short_spear&draft=22&bones=0) | 372 毫秒 | 906 / 880 毫秒 | 下颌跟随 42 毫秒。矛尖沿右前上方再走 24.4 厘米，92 毫秒收住。肩在 115 毫秒收住，134 毫秒开始抽回。挥空前探 30.9 厘米。 |
| [高位突击](../../weapon-motion.html?weapon=short_spear&draft=23&bones=0) | 420 毫秒 | 1563 / 1509 毫秒 | 靶头随尖端走 50 毫秒，矛尖在 102 毫秒收住，共前送 27.6 厘米。肩在 129 毫秒收住，146 毫秒开始抽回。挥空前探 33.2 厘米。 |

[前两刺](../../weapon-motion.html?weapon=hook_spear&draft=24&hits=11&bones=0&kick=1)可以逐帧看翻臂。全中三击长 2125 毫秒，全空长 2072 毫秒。连续按住时，下一轮分别在 1983 和 1930 毫秒起手。三刺都有独立的镜头跟进，只有命中才回震。启用地面网格后，网格放在与体验模式相同的立柱底部，长矛的配重尾能从低处通过。下表链接均使用转体版。暂停时可直接切换武器对照同一帧。

在体验模式点击「实战范围」切换到「轨迹判定」后，工坊从每件[矛头模型](../../src/dev/showroom/spear-heads.ts)取出尖端和刃缘的顶点，按时间顺序检查各点扫过的路径。三叉戟的三根叉齿分别取样。向侧面平移再打出第二刺，可以检查侧齿能否擦到头靶。矛尖到视点之间的空隙不参与判定。工坊的速度曲线仍跟踪同一个主尖端，方便比较各击的加速与制动。

| 武器 | 观察位置 | 试放 |
| --- | --- | --- |
| 短矛 | 正手转反手时的虎口和杆尾 | [全中](../../weapon-motion.html?weapon=short_spear&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=short_spear&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=short_spear&practice=1) |
| 长矛 | 配重尾和提灯的间距 | [全中](../../weapon-motion.html?weapon=long_spear&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=long_spear&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=long_spear&practice=1) |
| 三叉戟 | 翻臂时两侧叉齿随手转动，中齿先接触 | [全中](../../weapon-motion.html?weapon=trident&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=trident&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=trident&practice=1) |
| 猎矛 | 横挡与叶刃的朝向 | [全中](../../weapon-motion.html?weapon=boar_spear&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=boar_spear&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=boar_spear&practice=1) |
| 钩矛 | 直尖领入，倒钩随前臂转开 | [全中](../../weapon-motion.html?weapon=hook_spear&draft=25&hits=111&focus=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=hook_spear&draft=25&hits=000&focus=1&bones=0&kick=1) · [试打](../../weapon-motion.html?weapon=hook_spear&practice=1) |

### 初版分镜

[矛类武器的实拍分析与三连击分镜](first-person-spear-motion.html)可以直接用浏览器打开。切换短矛、长矛、三叉戟、猎矛或钩矛，对照玩家视角和右侧视图，查看中线平刺、沉身低刺和提手重刺。数字键 1 至 3 选击，左右方向键看前后姿势。每一击都可以单独切换命中和挥空。

分镜使用现有模型和握持骨架摆姿。页面里的平靶用于检查尖端接触，图中的线段连接离散姿势。单击基础时间沿用武器表，定线与接续时间是试作建议。五件矛都可以把分镜里选好的命中组合带入工坊。

### 五件矛共用的重刺版

五件矛沿用短矛的中线平刺、沉身低刺、提手重刺和镜头跟进。工坊根据[每件武器的实体尖端和握点](../../src/dev/showroom/spear-heads.ts)调整假人的位置，再从触点反推握点和肩位。每件武器的三刺都对准同一座假人。播放时可以逐击切换结果，也可以按空格暂停，再点左侧的另一件矛，比较同一时刻的姿势。

| 武器 | 速度和轨迹的取点 | 原速预览 | 观察重点 |
| --- | --- | --- | --- |
| 长矛 | 菱形矛尖 | [全中](../../weapon-motion.html?weapon=long_spear&draft=20&hits=111&focus=1&grid=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=long_spear&draft=20&hits=000&focus=1&grid=1&bones=0&kick=1) · [第三击挥空](../../weapon-motion.html?weapon=long_spear&draft=20&hits=110&focus=1&grid=1&bones=0&kick=1) | 蓄势时配重尾收在右侧。观察矛尖到达前，长杆是否已对准靶心。 |
| 三叉戟 | 中齿 | [全中](../../weapon-motion.html?weapon=trident&draft=20&hits=111&focus=1&grid=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=trident&draft=20&hits=000&focus=1&grid=1&bones=0&kick=1) · [第三击挥空](../../weapon-motion.html?weapon=trident&draft=20&hits=110&focus=1&grid=1&bones=0&kick=1) | 三齿横排，长出的中齿先到。第三击挥空时，看两侧齿与靶头之间的净空。 |
| 猎矛 | 叶形刃尖 | [全中](../../weapon-motion.html?weapon=boar_spear&draft=20&hits=111&focus=1&grid=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=boar_spear&draft=20&hits=000&focus=1&grid=1&bones=0&kick=1) · [第三击挥空](../../weapon-motion.html?weapon=boar_spear&draft=20&hits=110&focus=1&grid=1&bones=0&kick=1) | 双侧横挡随杆前送，叶形刃尖先接触靶面。 |
| 钩矛 | 直尖 | [全中](../../weapon-motion.html?weapon=hook_spear&draft=20&hits=111&focus=1&grid=1&bones=0&kick=1) · [全空](../../weapon-motion.html?weapon=hook_spear&draft=20&hits=000&focus=1&grid=1&bones=0&kick=1) · [第三击挥空](../../weapon-motion.html?weapon=hook_spear&draft=20&hits=110&focus=1&grid=1&bones=0&kick=1) | 直尖抵靶，侧钩跟在后面。观察退出时的转腕和钩口与提灯的距离。 |

每件矛都能单看三次出手（`draft=16`、`17`、`18`）、前两击（`19`）和完整三连击（`20`）。开启「连打 3→1」可检查收矛到再次出手的衔接。只有短矛保留早期的让位版和定格版。正式战斗以这套动作为基础，逐击计算接触时间、距离和宽度。

检查握姿时，先拉远镜头，让肩、肘、腕同时入画，再转到正面看拇指一侧。打开「接触检查」，对照[钩矛起手](../../weapon-motion.html?weapon=hook_spear&draft=20&hits=111&at=0&contacts=1&bones=0)和[第一刺触靶](../../weapon-motion.html?weapon=hook_spear&draft=20&hits=111&at=.238&contacts=1&bones=0)。腕角只反映手掌相对前臂的弯折。为了检查手是否拧反，工坊会扣除腕部弯折，再沿前臂轴观察小指根指向食指根的方向，测量它与肘部指向肩部的方向之间的夹角。「前臂转角」显示这个骨架估算值。肘部完全伸直时参考平面消失，读数显示为「—」。

运行 `npm run check:arsenal:grips -- short_spear long_spear trident boar_spear hook_spear` 检查握持、姿势、镜头和接续。运行 `node --import tsx tools/arsenal/club-contact.mjs short_spear long_spear trident boar_spear hook_spear` 逐毫秒检查武器、训练假人、手套和提灯的接触。

<a id="spear-follow"></a>

### 短矛三连击 · 重刺版

先看[原速全中](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&focus=1&bones=0&kick=1)和[第三击挥空](../../weapon-motion.html?weapon=short_spear&draft=20&hits=110&focus=1&bones=0&kick=1)。右拳从肋边刺向上胸，随肩下沉追刺胸前圆扣，再从低位提到肩侧，向前下方重刺头靶内圈。前两击保持一致，第三击都在 1043 毫秒经过同一位置。重刺版保留了让位版触靶前的手臂轨迹。

下表记录工坊攻速 ×1 时的动作。单击时间从各自起点算。全中和全空的时间都从第一击起手算，挥空取本应触靶的时刻。最后一列是挥空后矛尖沿原方向多走的距离。

| 单击 | 单击接触（毫秒） | 全中 / [全空](../../weapon-motion.html?weapon=short_spear&draft=20&hits=000&focus=1)（毫秒） | 命中至回抽（毫秒） | 矛尖末速（米/秒） | 挥空前探（厘米） |
| --- | ---: | ---: | ---: | ---: | ---: |
| [中线平刺](../../weapon-motion.html?weapon=short_spear&draft=16&focus=1) | 238 | 238 / 238 | 48 | 7.34 | 8.2 |
| [沉身低刺](../../weapon-motion.html?weapon=short_spear&draft=17&focus=1) | 176 | 550 / 535 | 40 | 6.96 | 8.1 |
| [提手重刺](../../weapon-motion.html?weapon=short_spear&draft=18&focus=1&repeat=1) | 354 | 1043 / 1015 | 146 | 9.44 | 33.2 |

#### 对照第三刺

关闭「镜头跟进」，先看手臂自身的随动。[定格版](../../weapon-motion.html?weapon=short_spear&draft=10&hits=111&focus=1&kick=0)触靶即停。[让位版](../../weapon-motion.html?weapon=short_spear&draft=15&hits=111&focus=1&kick=0)的矛尖在触靶后 28 毫秒就停住，前送 5.45 厘米，30 帧播放时这段动作不足一帧。[重刺版](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&focus=1&kick=0)把前送延长到 102 毫秒。在 900 × 600 的固定玩家视角里，从触靶到矛尖停住，握点的屏幕净位移从约 36 像素增至 146 像素，矛尖从约 16 像素增至 69 像素。

1. [重刺命中](../../weapon-motion.html?weapon=short_spear&draft=18&clip=0&repeat=1&focus=1&kick=1)时，矛尖和握点推着头靶上同一点走了 19.4 厘米。触靶后第 50 毫秒[靶面退开](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&side=1&at=1.093&kick=0)，第 102 毫秒[矛尖停住](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&side=1&at=1.145&kick=0)，共前送约 27.6 厘米。肩继续向前下方压，肘部回弯，第 129 毫秒[右肩收住](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&side=1&bones=1&at=1.172&kick=0)，第 146 毫秒[开始回抽](../../weapon-motion.html?weapon=short_spear&draft=20&hits=111&at=1.189&kick=0)。
2. [重刺挥空](../../weapon-motion.html?weapon=short_spear&draft=18&clip=1&repeat=1&focus=1&kick=1)时，拳和矛尖穿过预定接触点，第 112 毫秒[前探到最远处](../../weapon-motion.html?weapon=short_spear&draft=20&hits=110&at=1.155&side=1&kick=0)。此时肘仍有余量。暂停后切换第三击的命中与挥空，工坊保留相对接触时刻的时间。

打开「镜头跟进」后，[第一人称镜头](../../src/dev/weapon-motion/impact-view.ts)在提拳时略向后撤，出手时随身体前冲，晚于右肩刹住，再随抽矛回正。只有命中时，视线才会被短促地顶起。暂停、侧视或显示骨架和轨迹时恢复固定机位，方便量动作。

[手臂](../../src/dev/showroom/short-spear-strokes.ts)和[假人](../../src/dev/showroom/strike-pad.ts)使用[同一套时刻与位移](../../src/dev/showroom/short-spear-follow.ts)。假人绕腰后仰并下沉，脱离后继续退开。混合连击中，第三击挥空时假人提前向左后方避开。以上幅度为第一人称动画的设计值。硬靶的处理见[动作参考与判断依据](first-person-weapon-motion.md#follow-through)。

- [前两击先空后中](../../weapon-motion.html?weapon=short_spear&draft=19&hits=01&focus=1)在第二刺后收回待机。[中、空、中连打](../../weapon-motion.html?weapon=short_spear&draft=20&hits=101&loop=1&focus=1)中，第二刺继续前探，第三刺提前到 1030 毫秒。[六段过渡](../../src/dev/showroom/short-spear.ts)分别继承命中和挥空的手臂、握力与提灯速度。开启连打后，第三刺从回抽直接接入第一刺的蓄势。
- [动态握持](../../weapon-motion.html?weapon=short_spear&draft=5&at=.2)和[游戏原版](../../weapon-motion.html?weapon=short_spear&draft=0&at=.2)保留。工坊使用单独的试作节奏，假人按时间轴受击。实战依照装备速度调整此时间轴，按真实命中结果选择动作分支。
- 运行 `npm run check:arsenal:grips -- short_spear` 检查指节、入射方向和连击衔接。`node --import tsx tools/arsenal/club-contact.mjs short_spear` 按毫秒检查整件武器与假人、提灯的三角面。`npm run check:arsenal:browser -- motion` 复查工坊入口、倍速、混合连打和逐帧链接。

## 棍类动作学习与设计

[棍类武器的动作参考与三连击设计稿](first-person-club-motion.html)可以直接用浏览器打开。图解保留了学习阶段为每件武器单独设计的方案。在页内逐击切换命中和挥空后，可以带着所选组合打开工坊的重击版。

### 四件棍类武器共用的重击版

在工坊筛选「棍」或搜索「重击版」，先看正手斜扫、反手回扫、向下挥落。暂停后直接点左侧另一件棍类武器，工坊会保留重击版或蓄势版的片段、当前时间、命中选择、攻速、播放速度和连打设置。可以停在同一帧，比较不同握柄和触面的朝向。

| 武器 | 全命中 | 全挥空 | 空 → 中 → 空 | 握持和触面 |
| --- | --- | --- | --- | --- |
| 撬棍 | [播放](../../weapon-motion.html?weapon=crowbar&draft=25&hits=111) | [播放](../../weapon-motion.html?weapon=crowbar&draft=25&hits=000) | [连打](../../weapon-motion.html?weapon=crowbar&draft=25&hits=010&loop=1) | 依次用弯头外侧、叉尖和背棱触靶。 |
| 棒球棍 | [播放](../../weapon-motion.html?weapon=baseball_bat&draft=25&hits=111) | [播放](../../weapon-motion.html?weapon=baseball_bat&draft=25&hits=000) | [连打](../../weapon-motion.html?weapon=baseball_bat&draft=25&hits=010&loop=1) | 右手握细柄，反手调整横向行程，让粗端的另一侧先触靶。 |
| 拐杖 | [播放](../../weapon-motion.html?weapon=cane&draft=25&hits=111) | [播放](../../weapon-motion.html?weapon=cane&draft=25&hits=000) | [连打](../../weapon-motion.html?weapon=cane&draft=25&hits=010&loop=1) | 反手时小指内收，给弯柄让位。三击都用杖身远端。 |
| 伸缩棍 | [播放](../../weapon-motion.html?weapon=telescopic_baton&draft=25&hits=111) | [播放](../../weapon-motion.html?weapon=telescopic_baton&draft=25&hits=000) | [连打](../../weapon-motion.html?weapon=telescopic_baton&draft=25&hits=010&loop=1) | 棍身保持展开，逐击跟踪末节实际接触的表面。 |

重击版在[蓄势曲线和六段衔接](../../src/dev/showroom/crowbar-windup.ts)上调整[出手、急停和回弹的时序](../../src/dev/showroom/club-impact.ts)。肩肘先动，前臂在蓄势阶段提前翻转，手握住柄带着远端加速。命中时右拳停住，提灯继续摆动。光照视图里，皮屑从实际触点散开。右手离靶时，假人的头部先弹开，胸口跟着偏转。挥空时，棍身按原方向继续甩过，手臂顺势带入下一击。

第一人称播放时，正手和反手会让镜头向相反方向短暂震动，第三击的震动以竖向为主。可用「命中震动」关闭。系统设置了减弱动态效果时，工坊默认关闭震动。暂停、侧视、手部特写或检查骨架和轨迹时，镜头保持稳定。

| 重击版，攻速 ×1 | 全中触靶时间 | 全空经过时间 | 命中停顿 | 撬棍触点末速，蓄势版 → 重击版 |
| --- | --- | --- | --- | --- |
| [正手斜扫](../../weapon-motion.html?weapon=crowbar&draft=21&at=0.272) | 272 ms | 272 ms | 56 ms | 10.20 → 16.83 米/秒 |
| [反手回扫](../../weapon-motion.html?weapon=crowbar&draft=22&at=0.206) | 626 ms | 584 ms | 48 ms | 10.41 → 17.48 米/秒 |
| [向下挥落](../../weapon-motion.html?weapon=crowbar&draft=23&at=0.294) | 1065 ms | 986 ms | 84 ms | 11.31 → 19.71 米/秒 |

单看三击分别用 `draft=21`、`22`、`23`，[前两击](../../weapon-motion.html?weapon=crowbar&draft=24&hits=11)用 `24`，完整三连击用 `25`。攻速 ×1 时，全中用时 1721 毫秒，全空用时 1642 毫秒。若第一击挥空，第二击提前 42 毫秒。若第二击挥空，第三击再提前 37 毫秒。每击都可单独切换结果，第三击可以接回第一击。

[触点配置](../../src/dev/showroom/club-heads.ts)记录了棒球棍、拐杖和伸缩棍各自的模型顶点、靶位与肩肘调整量。警棍已从动作工坊移除，旧的警棍评审链接会打开撬棍。警棍也退出新行程的装备和掉落池，旧件回营后封存。

### 撬棍的历次试作

工坊默认播放[重击版](../../weapon-motion.html?weapon=crowbar&draft=25&hits=111&focus=1)。暂停后可以切换到[蓄势版](../../weapon-motion.html?weapon=crowbar&draft=20&hits=111&focus=1)（16 至 20）、「示范版」（11 至 15）或「初稿」（6 至 10）。工坊保留当前击次与命中选择，分别按出手、停顿和回收的进度对齐。动态握持（`draft=5`）和游戏原版（`draft=0`）仍可查看。

蓄势版沿用示范版的接触姿势、弯头朝向、触靶时间和命中停顿。[蓄势曲线](../../src/dev/showroom/crowbar-windup.ts)只调整躯干、上臂、前臂和挥动节奏。第一击后收右肩、抬高拳头，第二击向左多带一段再翻手，第三击在上举时就翻掌，让肘先下沉。挥空时弯头按入射速度继续前进，再逐渐回到原有的随挥节奏。三击之间按上一击有无受阻分别编排衔接。

在下表的时间点暂停，切到「示范版」看蓄势幅度，再点命中帧看两版重合。表中行程按全命中、攻速 ×1 的三维握点每毫秒累加，从待机或前一击停顿结束算到拳头达到最高处（反手取最左处）。末速取触靶前最后 1 毫秒的实体触点位移。两个数值都按示范版、蓄势版的次序列出。

| 全命中蓄势帧 | 握点行程（厘米） | 弯头末速（米/秒） |
| --- | --- | --- |
| [抬拳 184 ms](../../weapon-motion.html?weapon=crowbar&draft=20&hits=111&focus=1&at=0.184) | 28.9 → 34.9 | 7.41 → 10.20 |
| [左侧翻手 553 ms](../../weapon-motion.html?weapon=crowbar&draft=20&hits=111&focus=1&at=0.553) | 24.5 → 31.9 | 7.73 → 10.41 |
| [上举 1038 ms](../../weapon-motion.html?weapon=crowbar&draft=20&hits=111&focus=1&at=1.038) | 42.3 → 49.2 | 7.78 → 11.31 |

#### 示范版和初稿

示范版按制作人手持条状物击打玩偶熊的实拍重排三击。约 2.50 秒，掌心和拇指一侧可见，握点在远端左下。约 4.63 秒，手背朝向镜头，拳头向右上越过目标，远端仍在左边。约 6.57 秒，拳头先降到目标下方，器物近乎竖直。实拍只提供画面中的方向和先后，工坊保留钢制撬棍的形状、左手提灯、硬靶停顿和原片节奏。示范视频未纳入仓库。

[初稿](../../weapon-motion.html?weapon=crowbar&draft=10&hits=111&at=1.195&focus=1)参考了法国萨瓦特联合会的[单手棍对练](https://www.dailymotion.com/video/x6fixw4)和[交叉横击教学](https://www.batoncanne.com/canne-de-combat/lateral-croise/)，第二击先向胸前提手，第三击横扫。[示范版](../../weapon-motion.html?weapon=crowbar&draft=15&hits=111&at=1.195&focus=1)保留原有的单击计时，第二击从低处翻手，第三击向下挥落。

| 单击预览 | 单击通过 / 停顿结束 | 全命中时触靶 | 全挥空时通过 | 挥空后的去向 |
| --- | --- | --- | --- | --- |
| [正手斜扫](../../weapon-motion.html?weapon=crowbar&draft=11&focus=1) | 308 / 344 ms | 308 ms | 308 ms | 拳带弯头走向左下，左手把灯让到胯外。 |
| [反手回扫](../../weapon-motion.html?weapon=crowbar&draft=12&focus=1) | 236 / 267 ms | 700 ms | 658 ms | 从左下向右上回扫，右拳继续抬起。 |
| [向下挥落](../../weapon-motion.html?weapon=crowbar&draft=13&focus=1) | 342 / 391 ms | 1195 ms | 1116 ms | 拳在下、弯头在上，沿接近竖直的路线下行，从低处提回。 |

单击时间从各段起手算起。比较[全命中](../../weapon-motion.html?weapon=crowbar&draft=15&hits=111&focus=1)与[全挥空](../../weapon-motion.html?weapon=crowbar&draft=15&hits=000&focus=1)时，先看右手在接触帧停住或继续随挥。命中停顿分别为 36、31、49 毫秒，左手和灯身仍在动。再比较[前两击](../../weapon-motion.html?weapon=crowbar&draft=14&hits=01&focus=1)和[空、中、空连打](../../weapon-motion.html?weapon=crowbar&draft=15&hits=010&loop=1&focus=1)。前两击挥空可分别提前 42、37 毫秒接出下一击，第三击挥空后走得更远，接回首击要多用 56 毫秒。

[示范版原片](../../src/dev/showroom/crowbar-demonstration.ts)先给出三段挥空，命中从各自的接触姿势分出。两版共用[握力、灯和转段时间](../../src/dev/showroom/crowbar-combo.ts)，各自编排六条手臂接续路线。[三个触点](../../src/dev/showroom/crowbar-take.ts)分别落在模型顶点 12896、13382、11022 上。按假人靶面网格复测，三个点到表面的距离都小于 0.2 毫米。这里的接触和假人反应都由工坊预演，正式战斗仍用原动作和原判定。

沿触靶前 34 毫秒的握点位移方向量取握点相对触点的领先量，三击约为 13.9、21.2、11.3 厘米。用前臂的朝向变化校正食指与小指根部的连线后，触靶前 60 毫秒绕前臂的累计转角从旧版约 55°、52°、75° 降至约 21°、23°、21°。这些量描述姿势和运动先后，不能直接换算成腕部受力。

为让角色保留屈肘的余地，示范版把同一个靶心移近 7.3 厘米、抬高 1.1 厘米，三击共用这个位置。若假设反作用力沿圆靶表面的法线，腕关节到这条线的垂距就是估算的力臂。三击的力臂从旧版约 33、33、24 厘米增至约 34、38、37 厘米。两版的触点和靶位都不同，工坊也没有测量接触力。评审时应把翻手幅度和实际承力分开看。

## 扩展动作库

[动作库](../../src/dev/weapon-motion/library.ts)按正式装备目录中的武器编号建立条目。每件武器保留自己的版本编号、显示名、用途和评审状态。新增专用动作时，在[采样器](../../src/dev/weapon-motion/weapon-study.ts)中接入动作，向该武器的版本列表追加独立编号，并在连击条目中按顺序引用各单击。保留旧编号的含义，确保旧链接仍能复现。确认[跟踪点](../../src/dev/weapon-motion/attack-point.ts)、挥空和停顿后，再复核握持、接续和提灯。制作人验收状态以本人确认为准。

## 羊角锤历史版本与评审入口

[第一人称武器动作设计 · 羊角锤 V1–V6](first-person-weapon-motion.md)记录了如何选定挥砸动作、用速度曲线定位减速、让双手动态握持，以及如何保留锤面轨迹来调整掌柄角和肘位。[三连击制作复盘](first-person-weapon-motion.md#combo)解释了如何确定反手的接触点、借随挥换向，以及检查循环接缝的速度。

[羊角锤三连击](../../weapon-motion.html?weapon=claw_hammer&draft=10&hits=111&focus=1)依次演示正手斜砸、反手回击和 V6 过顶重砸。原速全中时，三次接触分别在 290、602、1165 毫秒。可以逐击切换命中和挥空，分别选择 0.8、1、1.25 倍攻速。第一击挥空时，反手提前 65 毫秒到达。第二击挥空时，过顶重砸提前 61 毫秒到达。假人按所选片段后仰避让或受击，工坊不运行战斗判定。

- [单看反手回击](../../weapon-motion.html?weapon=claw_hammer&draft=8&focus=1)从第一击命中版的左下收势起手。这个姿势取自第一击起手后第 483 毫秒。第 184 毫秒叉尖接触，停到第 211 毫秒后抽离。第 658 毫秒回到待机，默认停播。[接触前的速度图](../../weapon-motion.html?weapon=claw_hammer&draft=8&velocity=1&at=0.1835&focus=1)和轨迹都跟踪实际接触的那根叉尖。
- [前两击](../../weapon-motion.html?weapon=claw_hammer&draft=9&hits=11&focus=1)在反手后收招。切换到三连击，右臂会借上扬的余势进入 V6 第 156 毫秒的姿势。速度图在平锤面和叉尖之间分段计算，点击图例可以跳到当前一击各部位的速度峰值。
- [连打 3 → 1](../../weapon-motion.html?weapon=claw_hammer&draft=10&hits=111&loop=1&focus=1)把第三击的回收直接接到下一轮蓄力，时间轴首尾处于同一段抬臂动作。关闭连打后，第三击会收回待机。复制链接会保存命中组合、攻速和连打选择。

[羊角锤第一击 · 正手斜砸](../../weapon-motion.html?weapon=claw_hammer&draft=7&focus=1)是三连击的第一段试作。链接默认以原速播放，关闭辅助线。单次用时 796 毫秒，第 290 毫秒由平锤面接触正前方，命中时停到第 324 毫秒。右臂横过身前后，单击回到与 V6 相同的待机姿势。选「随挥最左」可定位平锤面中心向左走得最远的时刻。此版本提供命中、挥空和攻速 ×1.25，保留 V1 至 V6 的原片段。切换版本会按起手、接触、停顿结束和回收对齐。

- 在[接触前的速度图](../../weapon-motion.html?weapon=claw_hammer&draft=7&velocity=1&bones=1&side=1&rightOnly=1&at=0.2895&focus=1)往回拖到 269.5 毫秒。按[速度分解方法](first-person-weapon-motion.md#怎样判断发力是否连贯)计算，最后 20 毫秒握点沿锤面运动方向的速度从 7.83 降至 7.32 米/秒，锤面相对握点的同向速度从 4.28 升至 5.45 米/秒。锤面继续加速至 12.77 米/秒。
- 打开[右肘命中帧](../../weapon-motion.html?weapon=claw_hammer&draft=7&elbow=1&bones=1&angles=1&at=0.290&focus=1)。右肘低于肩约 54 毫米，低于腕约 52 毫米，腕角 2.4°，掌柄角 59.8°。切到「V6 · 斜握沉肘」可比较过顶重砸的接触姿势。
- 对照[命中停顿结束](../../weapon-motion.html?weapon=claw_hammer&draft=7&at=0.324&focus=1)和[同一时刻的挥空](../../weapon-motion.html?weapon=claw_hammer&draft=7&clip=1&at=0.324&focus=1)。挥空时锤面已经多向左走了约 29 厘米。命中时右手承力不动，左手仍在侧移，灯身继续绕提梁摆动。

[游戏原版的慢放](../../weapon-motion.html?weapon=claw_hammer&draft=0&trace=1&speed=0.25)可对照工坊试作。游戏原版用游戏的双臂骨架、持灯和武器控制器重放原地出手。画面亮区对应游戏的 3∶2 画幅。

打开[羊角锤 V6 · 斜握沉肘](../../weapon-motion.html?weapon=claw_hammer&draft=6&elbow=1&bones=1&angles=0&velocity=0&at=0.394&focus=1)会停在第 394 毫秒。来回切换 V5 和 V6，观察右肘和袖子上缘相对手腕的位置。打开骨架后，左上角显示肘关节角度以及肘相对同侧肩的高度。「右肘视角」可以恢复对照机位，按 F 回到玩家视角。

沿时间轴从第 330 毫秒拖到命中。V6 中右肘随上臂下沉，锤柄逐渐斜过掌心，锤面中心的轨迹和朝向与 V5 相同。打开「握持角度」对比两版命中帧，掌柄角从 70° 变为 53°，右肘从高于肩 5.9 厘米变为低于肩 3.2 厘米。切到「挥空」继续拖到第 412 毫秒，观察收势前的惯性。

打开[羊角锤 V5 · 动态握持](../../weapon-motion.html?weapon=claw_hammer&draft=5&hand=R&contacts=1&angles=1&bones=0&at=0.394&focus=1)会停在命中帧。切到 V4 看同一帧的腕部轮廓，再切回 V5，从第 308 毫秒拖到第 394 毫秒。锤面仍走 V4 的轨迹，右掌与锤柄的夹角从 92° 收到 70°。点击已选中的特写按钮退出，或按 F 回到第一人称。

- 选择「右手特写」或「左手特写」，拖动画面转动视角，滚轮缩放。「看掌心」可以检查拇指和指尖。复制链接会保留放大视图、所选手、掌心或手背、曲线和接触检查选项。
- 「握持角度」每 2 毫秒采样一次，另采接触和停顿结束帧。腕角取前臂与手掌纵轴的三维夹角，伸直为 0°。右掌与握柄轴比较，左掌与提梁在握点处的切线比较。蓝、白、橙三条辅助线分别表示前臂、手掌和持物方向。
- 「接触检查」按手套蒙皮与握柄截面估算最小间距，单位为毫米。负值表示嵌入，正值表示分离。点击手指名称或掌心可单独标记对应位置，再点一次恢复全部。「拇→指」显示拇指与其他手指表面采样点之间的距离，只能判断接近程度。检查范围限于握持区域，无法推算握力。

评审时先看[第一人称原速播放](../../weapon-motion.html?weapon=claw_hammer&draft=6&bones=0&angles=0&velocity=0&focus=1)中玩家能看到的 3∶2 画面。允许掌心和握柄在遮挡处穿插。若发现握柄穿出手背、手指悬空、握点滑动或手腕突折，再用特写和接触读数定位。负值本身不作为验收失败的依据。

更换手套、握柄或提梁模型后，运行 `node --import tsx tools/arsenal/fit-grips.mjs` 重新生成握姿表，再运行 `npm run check:arsenal:grips` 检查骨骼、接触间距、攻击点和握姿复现。脚本会逐把检查锤、棍、矛和刀的两击、三击收招和循环，核对换端、换面或换刃、触靶、挥空与接续。可用 `npm run check:arsenal:grips -- sabre` 单查弯刀。另用 `node --import tsx tools/arsenal/club-contact.mjs sabre` 逐毫秒检查弯刀与假人、提灯和手套的相交情况。

运行 `node --import tsx tools/arsenal/club-contact.mjs`，逐毫秒检查四件棍类武器与假人、提灯的网格是否相交，并在接触前后检查手套。每件覆盖三段单击的命中与挥空、前两击的 4 种组合、三击收招和循环各 8 种组合。用 `npm run check:arsenal:browser -- motion` 检查工坊交互。

打开[羊角锤 V4 · 连贯挥砸](../../weapon-motion.html?weapon=claw_hammer&draft=4&velocity=1&side=1&rightOnly=1&bones=1&at=0.3765)，可以停在第 376.5 毫秒，切换到「V3 · 转肩挥砸」比较同一时刻的骨架和速度曲线。V4 保留了 V3 的肩、上臂和命中姿势，调整了前臂展开和手腕下转的时机。拖动时间轴观察第 350 到 394 毫秒，绿色的手部握点曲线开始下降，橙色的锤面曲线继续上升。

打开[羊角锤 V3 · 转肩挥砸](../../weapon-motion.html?weapon=claw_hammer&draft=3&bones=0)可以原速预览。第一人称骨架只有双臂，工坊用两肩之间的转轴表现躯干转动。蓄力时右肩后撤，右臂抬起，锤头绕到拳后。右肩开始前送时，锤头仍在后绕。肘先向前下方走，随后拳头下降，锤头最后越过最高点。左肩随转身后撤，左手将灯让到一旁，灯身继续摆动。

从 [V2 · 过顶重砸](../../weapon-motion.html?weapon=claw_hammer&draft=2&bones=0)到 V6 的单击都用时 1030 毫秒。命中时锤面在第 394 毫秒接触，停顿 48 毫秒后右臂继续向左下方收。挥空时锤头直接越过接触位置，在更低处减速。单次命中和加速片段可开关「训练假人」。假人的受击动作按同一条时间轴播放，工坊没有运行游戏碰撞判定。

从[右侧骨架第 300 毫秒](../../weapon-motion.html?weapon=claw_hammer&draft=3&side=1&bones=1&rightOnly=1&at=0.300)逐帧向前看，切换 V3 和 V2 比较拳头下降时右肘的方向。打开骨架后，两版单击会按时间顺序列出右肩、肘、拳头握点和锤面的最高点。切换到[「V1 · 斜砸」](../../weapon-motion.html?weapon=claw_hammer&draft=1&bones=0)或「游戏原版」时，工坊会分别对齐起手、接触、停顿结束和收势。复制链接会保留版本。各版试作仅供工坊预览。

打开[羊角锤速度曲线](../../weapon-motion.html?weapon=claw_hammer&draft=3&velocity=1&side=1&rightOnly=1&bones=1&at=0.3645)，可在同一坐标系比较右肩、右肘、右手握点和平锤面中心的三维线速度。四条线共用米每秒刻度。图例显示当前速度、整段峰值及其时间。点击图例可以跳到相应的速度峰值。拖动曲线或时间轴都能暂停并查看同一姿势。橙色区间标记命中停顿。

绘制速度曲线时，工坊每隔 1 毫秒按动作原始时间采样一次，计算相邻三维位置间的距离，除以近景模型的放大倍数和实际片段时间差，将速度标在区间中点。接触和停顿结束处分段计算，接触瞬间显示停顿侧的速度。切换「攻速 ×1.25」会改变片段时间和速度，观看倍速与相机角度不影响读数。曲线只表示相对第一人称骨架参考系的速度大小，无法直接测出关节力矩或撞击力。

- 拖动时间轴即可暂停。左右方向键或「上帧」「下帧」按每秒 60 帧步进。空格播放或暂停。暂停后切换「命中」「挥空」可对照同一时刻。「连击」先挥空再命中。「攻速 ×1.25」会缩短攻击间隔，播放倍速只改变观看速度。
- 橙色区间表示命中停顿。点击时间轴上方的按钮，可直接查看判定时刻和停顿结束时的姿势。工坊每秒采样 240 次估算锤头最高点。V2 至 V6 按三维高度估算，并标出锤面中心重新入画的时刻，其他下砸片段按画面高度估算。轨迹上每个小点相隔 1/60 秒，白点标记判定时刻，圆环跟随所选时间。
- 点击「右侧视角」和「只看右臂」检查肩、肘、腕的配合。右肘角度由骨骼位置计算，接近 180° 时手臂接近伸直。按 F 回到第一人称。暂停时「复制评审链接」会保存片段、时间、骨架、轨迹和右臂显示选项。
