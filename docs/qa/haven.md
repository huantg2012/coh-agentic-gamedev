# 旧泵站实机记录

2026-12-12 工作树，COH-E320。正式入口为项目根页。Chrome 使用隔离配置，窗口 1152×768，游戏逻辑画面 960×640。所有图片均为完整浏览器截图。

## 操作与画面

| 场景 | 检查方式 |
| --- | --- |
| [初次抵达](artifacts/haven/arrival.jpg) | 从主菜单按 Enter，检查越肩构图、披肩、背具、地坪、坡道和暗日。浏览器没有请求旧净化点图层。 |
| [呼吸面罩](artifacts/haven/mask.jpg) | 原地拖动鼠标绕到正面。按方向键转回，再按 W，核对移动方向。 |
| [炉边](artifacts/haven/hearth.jpg) | 在出生点按 E 坐下，再按 E 起身，核对提示与角色姿势。 |
| [西坡](artifacts/haven/ramp.jpg) · [上层](artifacts/haven/gallery.jpg) · [回望沉城](artifacts/haven/tide.jpg) | 刷新后从主菜单继续。鼠标转向，按 W 从出生点走上西坡到达二层，再拉远转身。 |
| [核心](artifacts/haven/core-panel.jpg) · [储藏](artifacts/haven/storage-panel.jpg) · [净化器](artifacts/haven/purifier-panel.jpg) | 定位到正式操作边，按 E 查看名称、完整度和投入面板。检查 Esc 关闭。 |
| [供奉](artifacts/haven/offering-panel.jpg) · [培养藏](artifacts/haven/growth-panel.jpg) · [整备](artifacts/haven/rift-panel.jpg) | 检查交互目标与镜头联动，核对整备人物在相机前方且位于左侧。 |

## 复现

- 开启开发服务，运行 `node tools/haven/smoke.mjs`。可通过 `DEV_URL`、`PLAYWRIGHT_MODULE`、`CHROME_PATH` 和 `HAVEN_SHOTS` 指定地址、依赖、浏览器及截图目录。默认访问 3177 端口。脚本确认创建了 coh-save-v1，刷新后记录仍存在且没有待重试写入。六站矩阵单独使用合法脚点和指定朝向，交互仍由场景处理。没有逐站从出生点步行，也没有对原存档做压力测试。
- `node --import tsx tools/haven/motion.ts` 验证 30 组视角与方向组合、对角限速、西坡上下行。旧场地的 `tools/last-light/check-movement.ts` 10 项和 `check-interaction.ts` 8 项检查通过，覆盖原有脚底碰撞、站位和七处操作资格。
- 本次角色模型统计包含背具、装备和按状态显示的部件。面数仅作复杂度记录。未做跨显卡或低配机验证。需要 WebGL 2 和半浮点渲染支持。镜头贴紧障碍时会暂时隐藏遮住视野的人物。没有对所有位置的穿插、同化变化及人眼观感作保证。

## 构建与归返

`npm run build` 通过，Vite 提示主包超过 500 kB。构建后在隔离的生产预览中运行 `node tools/crystal/smoke.mjs --defeat`，确认主菜单进入、出生点向左行走、E 打开整备、选择低污染并出发。固定种子 3 的晶化林床成功创建 WebGL 画面，鼠标锁定与背包切换正常。阵亡后按 R，裂隙画布移除，净化点显示归来报告。测试未覆盖主动撤离分支。

本轮浏览器测试统计人物层共 200,744 个三角面，包含按状态显隐的部件。主菜单、继续记录、炉边和上楼均使用隔离档实际输入。两层之间的连续行走样本在坡道中段高约 1.34 米，到达上层高 2.60 米。整备人物投影在逻辑画面横向约 75 至 260 像素，纵向约 106 至 568 像素。六处操作均可打开与关闭，三处具备完整度的设备均通过名称及读数可见性检查。
