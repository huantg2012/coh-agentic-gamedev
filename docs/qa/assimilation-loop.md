# 同化循环验收

2026-12-29 · [玩法规格](../specs/system-assimilation-healing.md) · [游戏 UI 规范](../design-notes/ui-art-overhaul.md) · [现状地图中的玩家旅程](../game-state/atlas.html#COH-F054/journey/0)

守灯人只能在相应的裂隙里获得当地同化。回到净化点，玩家可以保留、定向疗愈或广谱疗愈。以下记录将新档实战和指定初始条件的界面检查分开。

## 玩家能否看清选择

| 玩家此刻要判断什么 | 用什么画面核对 | 实际观察 |
| --- | --- | --- |
| 去余烬脊有多危险 | [行装册中的致命排斥](artifacts/assimilation-loop/lethal-warning.png) | 在册页里交代主源、去向、一击可能丧命以及回培养藏的退路。默认返回行装。取消后保留试装和预估，重新确认才能冒险出发 |
| 携带三种同化，哪种正在生效 | [行装](artifacts/assimilation-loop/three-forecast.png) · [背包](artifacts/assimilation-loop/three-bag.png) · [培养藏](artifacts/assimilation-loop/three-primary.png) | 同一组受控数据在三处都显示总同化 36%，晶化林床 26% 为主源，余烬脊 6%，破膜盆地 4%。去余烬脊仍按林床的 26% 排斥 |
| 选中余烬脊会不会换主源 | [选次源](artifacts/assimilation-loop/three-sources.png) · [展开详情](artifacts/assimilation-loop/three-details.png) | 余烬脊 6% → 0%，总量 36% → 30%。主源仍是林床。鼠标点过主源再用方向键，焦点、选择标记和预览同时移到次源。V 只切换右页，左侧和消耗栏保持可见 |
| 治疗主源要放弃什么 | [双来源首屏](artifacts/assimilation-loop/target-preview.png) · [效果对照](artifacts/assimilation-loop/target-details.png) | 晶化林床 28% → 22%。在故地更容易被发现，异地更易逃生。定向用一次归返机会，薪柴 0，无额外冲击 |
| 净化点要付什么代价 | [仍有机会时选择广谱](artifacts/assimilation-loop/broad-opportunity.png) · [实际冲击](artifacts/assimilation-loop/healed.png) | 广谱按比例减轻全部来源。确认前列出一次冲击、薪柴 0 和机会失效。结算报告给出实际损伤。两张图取自不同记录 |
| 结果还没确定时，能知道什么 | [主源并列](artifacts/assimilation-loop/tie-preview.png) · [去向已抽定](artifacts/assimilation-loop/drawn.png) | 新并列预览只写候选，当前主源仍在左列。已抽定去向保持可见。关闭、重开、预览都不会替玩家抽签 |

三源培养藏使用正式场景和受控归返记录。行装、背包、双源、并列和门槛用正式组件在隔离页面中验证。主源明确、次源被选、机会已用、净化器不足 25 点、来源不明和零同化分别检查。未达到条件时可查阅来源，确认按钮不可用。

## 从第一次接触到第一次主动疗愈

同一份新档从标题进入，步行到出发口。固定地图种子 156，自动输入控制移动、搜寻、交战和撤离。没有预先写入同化、薪柴、装备或疗愈机会。

1. 在[出发口](artifacts/assimilation-loop/contact-gate.png)选择低污染晶化林床。[进场时](artifacts/assimilation-loop/contact-field.png)没有主源。搜完一处时污染约 29，搜完第二处时约 62，首次获得当地 6% 同化。[撤离回执](artifacts/assimilation-loop/contact-receipt.png)区分首次深入和满污停留。见[首趟记录](artifacts/assimilation-loop/contact.json)。
2. 首次归返免冲击，带回 8 薪柴。[培养藏仍显示林床 6%](artifacts/assimilation-loop/return-keep.png)，定向不可用。Esc 保留离开，读档后身体、装置、去向、薪柴均未改变。
3. 第二趟仍去林床，搜了三处，仍为 6%。[归返冲击结算](artifacts/assimilation-loop/opportunity.png)后获得一次定向机会。在[培养藏确认](artifacts/assimilation-loop/return-target.png)后林床 6% → 0%，主源消失。薪柴维持 16，核心、储藏、净化器完整度保持 63、64、47。再读档没有退还机会。见[两次操作前后存档](artifacts/assimilation-loop/adjustments.json)。
4. 另开新档，在中污染晶化林床满污停留约 27 秒，获得约 0.36% 同化，带回 1 薪柴。取消广谱后无变化，重新打开并确认后身体清零，薪柴仍为 1，三台装置从 70、70、70 变为 63、47、64。读档后只记一次冲击。见[广谱记录](artifacts/assimilation-loop/cycle.json)。

## 主源、恢复与复跑

受控高同化出击把初始主源设为晶化林床 100%。去[重污染林床](artifacts/assimilation-loop/friendly.json)全程未遭追击并成功撤离，去[重污染余烬脊](artifacts/assimilation-loop/lethal.json)在该路线阵亡。并列场景从余烬脊 6% 出发，在林床搜完第二处形成 6% 与 6% 的并列，连续两次关闭并重载后主源、强度与方向都没变。初始条件和路线不同，不能由这两趟推算死亡率。

[同图九趟实战](assimilation-primary.md#同图九趟实战)沿用上一版采样，回归检查复核数据和正式算法。旧报告中的基地操作仅留作历史记录。长期取舍、首次接触是否自然和实际阅读负担仍需真人试玩。

- `npm run check:assimilation-primary` 验算同化规则、存档与既有对照数据。
- `npm run check:assimilation-ui` 自行启动本机测试页，检查键鼠、来源、消耗、可用条件、预览与确认。设置 `CAPTURE_DIR` 可留图。
- `npm run check:assimilation-journey` 使用独立浏览器存档跑正式出击、归返、保留、定向、广谱和读档。设置 `CAPTURE_DIR` 可留图和存档摘要。
- 需要复拍三来源装置时，在本机 Vite 运行期间设置 `COH_REVIEW_BASE_URL` 为该服务地址、`CAPTURE_DIR` 为输出目录，运行 `COH_CAPTURE_PREVIEW_ONLY=1 node tools/qa/capture-assimilation.mjs`。
