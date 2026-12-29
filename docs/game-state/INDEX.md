# COH · 游戏现状地图

[游戏全貌](atlas.html#overview) · [系统关系](atlas.html#relations) · [知识状态](atlas.html#status) · [维护方式](README.md)

守灯人必须深入裂隙寻找薪柴，带回补给维持净化点。搜索越久，能带回的东西越多，身体也可能越来越适应某一地。下一趟换了地方，熟悉的优势就会变成危险。

共 55 项功能，372 条历史证据。当前有 0 项功能需要复核。接入不代表已通过体验验收。

从功能号或文件查实现与证据，运行 `npm run -s state:trace -- --find 关键词`。查当前变更，运行 `npm run state:audit`。

## 玩法详情

- [同化与疗愈](atlas.html#COH-F054) · [原则](atlas.html#COH-F054/rules) · [试算](atlas.html#COH-F054/sim) · [实测](atlas.html#COH-F054/proof)

## 核心循环与出入游戏

从主菜单、净化点到出击和归来。稳定度上限有记录，终局内容仍处于规划阶段。

- [COH-F001 · 出击、搜取、归来与维持净化点](atlas.html#COH-F001)　已接入　[登记](features/journey.json)
- [COH-F002 · 标题菜单、新游戏与继续记录](atlas.html#COH-F002)　已接入　[登记](features/journey.json)
- [COH-F003 · 去向、污染程度与临行准备](atlas.html#COH-F003)　已接入　[登记](features/journey.json)
- [COH-F004 · 撤离、死亡与归返结算](atlas.html#COH-F004)　已接入　[登记](features/journey.json)
- [COH-F005 · 资源加载与场景过渡](atlas.html#COH-F005)　已接入　[登记](features/journey.json)
- [COH-F053 · 终局内容与后续持续供给](atlas.html#COH-F053)　设计阶段　[登记](features/journey.json)

## 操作、生存与视野

第一人称移动、视距、污染与装备共同影响搜撤。净化点使用越肩视角。

- [COH-F006 · 玩家移动、转向与碰撞](atlas.html#COH-F006)　已接入　[登记](features/control.json)
- [COH-F007 · 有限视野与不可照亮的空间空洞](atlas.html#COH-F007)　已接入　[登记](features/control.json)
- [COH-F008 · 当趟污染与抗性](atlas.html#COH-F008)　已接入　[登记](features/control.json)
- [COH-F009 · 近战、锁定与受击](atlas.html#COH-F009)　已接入　[登记](features/control.json)
- [COH-F010 · 生命、负重与行动属性](atlas.html#COH-F010)　已接入　[登记](features/control.json)

## 地图、地表与探索

正式新行程在晶化林床、余烬脊和破膜盆地展开。档位决定压力，具体布局仍由种子生成。旧配方按存档恢复。

- [COH-F011 · 裂隙去向与随机地图](atlas.html#COH-F011)　已接入　[登记](features/world.json)
- [COH-F012 · 共享多层地表与材料表现](atlas.html#COH-F012)　已接入　[登记](features/world.json)
- [COH-F013 · 遭遇、搜索点与撤离点](atlas.html#COH-F013)　已接入　[登记](features/world.json)
- [COH-F014 · 探索记忆、小地图与已知退路](atlas.html#COH-F014)　已接入　[登记](features/world.json)
- [COH-F052 · 完整裂隙世界条件空间设计](atlas.html#COH-F052)　已接入　[登记](features/world.json)

## 敌人、危险与识别

地面敌人、危险地形与重污染巨兽共同影响退路。敌人是否主动攻击也受主源影响。

- [COH-F015 · 地面敌人感知与行为](atlas.html#COH-F015)　已接入　[登记](features/threat.json)
- [COH-F016 · 地面与空中的环境危险](atlas.html#COH-F016)　已接入　[登记](features/threat.json)
- [COH-F017 · 地面群落的形体与受光](atlas.html#COH-F017)　已接入　[登记](features/threat.json)
- [COH-F018 · 遭遇低语与被发现提示](atlas.html#COH-F018)　已接入　[登记](features/threat.json)

## 物品、武器与能力

搜索和交战可获得物件。带回后供奉、鉴定、装配，物件的实物状态跨趟保留。

- [COH-F019 · 主动翻找与一次揭晓](atlas.html#COH-F019)　已接入　[登记](features/items.json)
- [COH-F020 · 污染物目录与供奉鉴定](atlas.html#COH-F020)　已接入　[登记](features/items.json)
- [COH-F021 · 工具、被动能力与破封](atlas.html#COH-F021)　已接入　[登记](features/items.json)
- [COH-F022 · 武器、品质、词缀与耐久](atlas.html#COH-F022)　已接入　[登记](features/items.json)
- [COH-F023 · 实物归属与统一库存](atlas.html#COH-F023)　已接入　[登记](features/items.json)
- [COH-F024 · 搜索、击杀掉落与定向偏好](atlas.html#COH-F024)　已接入　[登记](features/items.json)
- [COH-F025 · 旧污染物与旧局版本兼容](atlas.html#COH-F025)　已接入　[登记](features/items.json)
- [COH-F055 · 防具、初始行装与提灯](atlas.html#COH-F055)　已接入　[登记](features/items.json)

## 净化点、成长与经济

潮钟泵堂提供修复、供奉、蜕变和疗愈。潮汐和冲击让归来产生后续影响。

- [COH-F026 · 净化点步行与六处交互](atlas.html#COH-F026)　已接入　[登记](features/hub.json)
- [COH-F027 · 薪柴修复与装置出击收益](atlas.html#COH-F027)　已接入　[登记](features/hub.json)
- [COH-F028 · 供奉槽、防御反应与成熟](atlas.html#COH-F028)　已接入　[登记](features/hub.json)
- [COH-F029 · 永久蜕变、容量成长与装置加厚](atlas.html#COH-F029)　已接入　[登记](features/hub.json)
- [COH-F030 · 潮汐、冲击与预告](atlas.html#COH-F030)　已接入　[登记](features/hub.json)
- [COH-F031 · 净化稳定度与长期状态](atlas.html#COH-F031)　已接入　[登记](features/hub.json)
- [COH-F054 · 污染、持久同化与培养藏疗愈](atlas.html#COH-F054)　已接入 · 玩法详情　[登记](features/assimilation.json)

## 菜单、报告与 HUD

入口与行装说明去向和风险，裂隙内显示紧急信息，归来报告说明结果，培养藏确认前展示消耗。

- [COH-F032 · 裂隙战况与装备显示](atlas.html#COH-F032)　已接入　[登记](features/interface.json)
- [COH-F033 · 净化点 HUD 与就近交互提示](atlas.html#COH-F033)　已接入　[登记](features/interface.json)
- [COH-F034 · 存续报告及已见物件](atlas.html#COH-F034)　已接入　[登记](features/interface.json)
- [COH-F035 · 随身身体查询、拾获与交换](atlas.html#COH-F035)　已接入　[登记](features/interface.json)
- [COH-F036 · 行动结果与归来侵蚀报告](atlas.html#COH-F036)　已接入　[登记](features/interface.json)
- [COH-F037 · 暂停、记录菜单与失焦保护](atlas.html#COH-F037)　已接入　[登记](features/interface.json)
- [COH-F038 · 面板共同交互与信息呈现](atlas.html#COH-F038)　已接入　[登记](features/interface.json)

## 角色、美术与声音

泵堂、试装与裂隙共用守灯人的穿戴状态。第一人称双臂、投影和越肩视角各有表现范围。

- [COH-F039 · 守灯人的身份、行装与动作](atlas.html#COH-F039)　已接入　[登记](features/audiovisual.json)
- [COH-F040 · 敌人/污染形态与物件图标](atlas.html#COH-F040)　已接入　[登记](features/audiovisual.json)
- [COH-F041 · 场景音乐、环境声与动作音效](atlas.html#COH-F041)　已接入　[登记](features/audiovisual.json)
- [COH-F042 · 基地装置、边界与标题场景表现](atlas.html#COH-F042)　已接入　[登记](features/audiovisual.json)

## 世界观与叙事

已定位世界设定与实际玩家载体；任务日志、NPC 对话和章节内容未找到正式入口，不虚构实现。

- [COH-F043 · 世界主题与游戏内叙事载体](atlas.html#COH-F043)　已接入　[登记](features/narrative.json)

## 存档、失败与恢复

保存身体、去向和在途配方。新行程按当前规则生成，已承诺的旧局有独立恢复路径。

- [COH-F044 · 正式存档与在途完整恢复](atlas.html#COH-F044)　已接入　[登记](features/persistence.json)
- [COH-F045 · 拒写重试、坏记录救援与明确弃局](atlas.html#COH-F045)　已接入　[登记](features/persistence.json)

## 语言、设置与可达性

主菜单和暂停菜单可调整画面。语言选择和无障碍覆盖还有待核查。

- [COH-F046 · 语言资源与默认语言选择](atlas.html#COH-F046)　待核实　[登记](features/accessibility.json)
- [COH-F047 · 设置与无障碍覆盖边界](atlas.html#COH-F047)　已接入　[登记](features/accessibility.json)

## 开发入口与退役方向

开发工具可以展示未正式开放的内容。旧样本、候选方案及停用实验保留来源，不能据此判断游戏已接入。

- [COH-F048 · 开发练习场、敌人检视、战斗场与模型陈列室](atlas.html#COH-F048)　开发工具　[登记](features/development.json)
- [COH-F049 · 世界方向查看与隔离搜撤体验](atlas.html#COH-F049)　开发工具　[登记](features/development.json)
- [COH-F050 · 已终止的早期空间探索](atlas.html#COH-F050)　停用　[登记](features/development.json)
- [COH-F051 · 装备图谱、试配与构筑实验室](atlas.html#COH-F051)　开发工具　[登记](features/development.json)

[有效约束与历史决策](atlas.json) · [验证记录](evidence.json) · [来源归属](ownership.json) · [历史核账](migration.json)
