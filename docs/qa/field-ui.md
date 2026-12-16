# 正式游戏菜单与 HUD

下文记录 12 月 12 日的版本。当前界面见[第二版实机记录](last-lamplighter-ui-v2.md)。

2026-12-12 工作树，COH-E321。覆盖 F002、F003、F005、F032–038、F042。正式菜单使用原场景入口，未增加单独的菜单演示模式。

标题相关截图记录的是 E321 的版本。后续正式开始页见 [守灯人开始页](harbour-title.md)。

## 画面与操作

泵站的日蚀、潮水和提灯贯穿标题、仪表与手记。暖金菱形和亮边标出焦点，潮汐和污染采用青绿，危急与永久损失使用朱红，同时给出文字后果。完整度和污染分开读，污染指针不代替数字。按 Tab 在净化点查看报告，在裂隙查看随身。随身允许世界继续，Esc 打开的系统菜单会暂停行动。退出确认默认保留当前进度。

| 场景 | 实机截图 |
| --- | --- |
| 标题和记录 | [标题](artifacts/field-ui/title.jpg) · [继续记录](artifacts/field-ui/continue.jpg) · [覆盖确认](artifacts/field-ui/overwrite.jpg) · [泵站暂停](artifacts/field-ui/pause.jpg) · [清除记录](artifacts/field-ui/confirm.jpg) |
| 净化点 | [炉边](artifacts/field-ui/home.jpg) · [装置](artifacts/field-ui/status.jpg) · [物件](artifacts/field-ui/status1.jpg) · [潮汐](artifacts/field-ui/status2.jpg) · [蜕变](artifacts/field-ui/status3.jpg) |
| 近景装置 | [核心](artifacts/field-ui/core.jpg) · [净化器](artifacts/field-ui/purifier.jpg) · [储藏](artifacts/field-ui/storage.jpg) · [供奉台](artifacts/field-ui/offering.jpg) · [培养藏](artifacts/field-ui/growth.jpg) · [疗愈](artifacts/field-ui/healing.jpg) |
| 裂隙入口 | [污染选择](artifacts/field-ui/prep.jpg) · [重污染说明](artifacts/field-ui/severe.jpg) · [装备与耐久](artifacts/field-ui/equipment.jpg) · [准备中](artifacts/field-ui/preparing.jpg) |
| 裂隙 | [视角提示](artifacts/field-ui/rift.jpg) · [探索](artifacts/field-ui/locked.jpg) · [随身](artifacts/field-ui/pack.jpg) · [暂停](artifacts/field-ui/pauseRift.jpg) · [放弃确认](artifacts/field-ui/abandon.jpg) |
| 受控状态 | [物品交换](artifacts/field-ui/exchange.jpg) · [危急与占漆](artifacts/field-ui/affliction.jpg) · [保存重试](artifacts/field-ui/retry.jpg) · [阵亡](artifacts/field-ui/lost.jpg) · [放弃](artifacts/field-ui/abandoned.jpg) · [撤离](artifacts/field-ui/survived.jpg) · [冲击报告](artifacts/field-ui/impact.jpg) |
| 其他状态 | [启动](artifacts/field-ui/boot.jpg) · [载入](artifacts/field-ui/title-loading.jpg) · [行程恢复失败](artifacts/field-ui/title-abandon.jpg) · [泵站重试](artifacts/field-ui/save-retry.jpg) · [修复预览](artifacts/field-ui/repair.jpg) · [中污染](artifacts/field-ui/medium.jpg) |

## 验证边界

- 在独立 Chrome 用户目录运行开发版。以 1152×768 窗口检查 960×640 逻辑画面，主流程记录 32 个状态，补充检查 6 个状态。检查主面板、页头、操作栏和行装区域溢出、关键区域出屏及脚本错误。截图另作目视检查。装置操作使用合法站位和实际 E 键，未模拟走完全部路程。
- 先切到重污染查看风险，再选低污染出发。进入晶化林床后检查鼠标视角、随身、暂停、放弃确认及取消。重载标题确认有继续记录，打开覆盖提示后保留存档。开发服使用固定种子参数 156。
- 受控状态使用真实组件和人工输入，覆盖长物品名、两侧勾选、生命 8、污染 100、满载、占漆、翻找进度和重试按钮。结算示例在泵站调用正式面板，检查阵亡、放弃、撤离与冲击报告的文字和关闭行为。未用这些样例推断实战掉落、存储故障或交易成功率。
- 净化器和储藏柜投影较宽。完整度两侧都没有空间时，界面寻找安全的垂直位置。检查了稳定帧的可见度和透明度。疗愈页将净化器与潮汐并排显示，单独复跑泵站检查，确认底部禁用原因可见。
- 随机重污染出发曾在正式提交前触发生成器 60 秒上限，游戏返回泵站。此次未改生成器，未验证该档在所有种子下都能完成出发。未覆盖所有旧存档、硬件或长时间游戏。最终观感待用户体验。

## 复现与结果

浏览器脚本支持通过环境变量 PLAYWRIGHT_MODULE 和 CHROME_PATH 指定本机依赖与 Chrome 路径。开发服地址通过 DEV_URL 指定，默认使用 3177 端口。复查预兆时使用干净启动的开发服，避免热更新后重复加载状态模块。

| 命令 | 已检查内容 |
| --- | --- |
| `node tools/qa/check-field-ui.mjs` | 全路径通过。截图默认保存在 /tmp/ui-art。追加参数 home 可只运行泵站与受控面板。追加 edges 检查启动、载入和恢复失败界面、泵站保存重试、修复预览与中污染。该组暂缓一个图片请求，并用测试输入触发标题状态、储备和重试提示。 |
| `node tools/qa/check-forecast-hud.mjs /tmp/forecast-results.json` | GAME_URL 指向开发服，13 种公开预兆状态通过，包括实际购买、历史预兆和不披露内部倍率。 |
| `node tools/qa/check-rift-hud-polish.mjs` | COH_QA_BASE_URL 指向开发服，读数着色、对齐、同化提交、滚动焦点和旧协议通过。 |
| `node --import tsx tools/qa/check-i30-integrity-placement.ts` 和 `node --import tsx tools/qa/check-i30-integrity-lifecycle.ts` | 15198 项位置检查、213 项观察与淡入淡出检查通过。 |
| `npm run check:inventory`、`npm run check:inventory-loot`、`npm run check:preparation`、`npm run check:haven-narration` | 库存、翻找、整备和泵站旁白检查通过。 |
| `node tools/qa/capture-rift-pressure-hud.mjs` | 正式组件中受控设定三组负重与同化值。颜色、键鼠打开和收起随身、游戏继续运行等 19 项检查通过。 |
| `npm run build` 和 `node tools/crystal/smoke.mjs --defeat` | 正式构建通过，Vite 提示存在超过 500 kB 的包。首次脚本等待进入净化点超时，改为等待标题按钮可操作后再按回车，进入场景的等待上限由 12 秒调至 30 秒。正式首页开始，按键步行至入口，选择低污染，进入[晶化林床](artifacts/field-ui/production.jpg)，锁定视角、打开随身、实际阵亡后按 R 归返，检查归来报告。种子 3 通过。 |

索引已增补界面实现与运行证据。全库检查仍报告既有来源指纹漂移和 6 个未登记的历史空间生成检查文件，未重置全库基线。历史证据不等于本次实机结论。
