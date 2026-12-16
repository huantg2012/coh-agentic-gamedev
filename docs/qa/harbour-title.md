# 守灯人开始页

下文记录 12 月 12 日的版本。当前界面见[第二版实机记录](last-lamplighter-ui-v2.md)。

2026-12-12 工作树，COH-E322。正式入口为游戏根地址，对应 F002、F005、F042。

![无存档的开始页](artifacts/harbour-title/start.jpg)

## 画面与操作

守灯人站在泵站门外，提灯照着湿漉漉的码头。海对岸只剩一片沉城，头顶的建筑却还在向下生长。日蚀徽记与手绘中文字标留在门内的暗部。主画面为本次原创生成的 1536×1024 绘景，正式资源使用 WebP。独立的透明画布绘制灯焰、湿地反光、日冕、海面、雨滴和余烬，刷新频率上限为每秒 30 帧。低动态偏好下仅显示绘景。

| 操作 | 实机结果 |
| --- | --- |
| 开始 | [向灯光收暗](artifacts/harbour-title/depart.jpg)，从[净化点](artifacts/harbour-title/haven.jpg)炉火附近重新显现。主菜单与动效节点退出。 |
| [继续](artifacts/harbour-title/continue.jpg) | 保留原记录中的装置、潮汐、出击、成长、薪柴。 |
| [重新开始](artifacts/harbour-title/confirm.jpg) | 方向键和 Enter 进入确认，默认保留记录。按 Esc 原始字节不变。 |
| [损坏记录](artifacts/harbour-title/damaged.jpg) | 先测试取消并比较原始字节，再用隔离的坏档明确确认替换，核对新记录完整。 |
| [存储不可读](artifacts/harbour-title/unavailable.jpg) | 仍在标题并显示原因，不进入净化点。 |
| [取消载入](artifacts/harbour-title/loading.jpg)与[恢复失败](artifacts/harbour-title/interrupted.jpg) | 注入已开放世界的在途记录，暂停生成线程并取消，随后注入线程错误。恢复失败默认保留进度，两次退出均比较原始字节。 |

## 复现与边界

- `npm run build` 通过。Vite 仍提示有大于 500 kB 的包。运行 `node_modules/.bin/vite preview --port 4198 --host 127.0.0.1`，另开终端运行 `OPENING_PRODUCTION_URL=http://127.0.0.1:4198/ node tools/qa/check-opening-production.mjs`。可通过 PLAYWRIGHT_MODULE、CHROMIUM_EXECUTABLE_PATH、OPENING_PRODUCTION_OUT 指定运行依赖、浏览器与输出。
- 正式构建在独立 Chrome 上通过 [14 组检查](artifacts/harbour-title/result.json)。还检查了动态区域像素变化、失焦后冻结、长按回车防误触、运行中切换减少动态效果、菜单与底栏间距、页面异常与资源请求。
- 使用项目的恢复测试配置运行 `tools/recovery/check-save-replacement.ts` 和 `tools/recovery/check-async-destroy.ts`。11 项记录替换检查与两项场景销毁检查均通过。测试改用仍开放的在途样本，确保销毁时真的有生成任务等待取消。
- 浏览器失焦事件、损坏记录和生成线程故障为测试触发。未动玩家存档，未用这些结果推断所有在途存档的实际恢复、长时性能或跨设备表现。观感待用户实机体验。
- 单独阻断背景图片请求，确认出现[重新载入](artifacts/harbour-title/retry.png)。恢复请求后按 Enter 载入，确认场景只创建一个天气画布，再按空格完成减少动态效果模式的入场。此项未计入上述 14 组。
- 全库状态检查仍提示历史来源指纹与工作树不同，另有 6 个既有的空间生成检查脚本尚未登记。未重置历史基线。
