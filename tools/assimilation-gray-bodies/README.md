# 六族灰材构型 / B0-art.1

仅用于离线形体审查，不是运行时角色生成器。范围、判据与缺陷见[本批QA](../../docs/qa/assimilation-gray-bodies-2026-10-24.md)，造型真相见[美术设计](../../docs/art/assimilation-appearance-study.md#six-family-body-design)。

```sh
node --import tsx tools/assimilation-gray-bodies/export.mjs
```

只写 `docs/art/previews/assimilation-gray-bodies/`，不启动服务器、游戏、浏览器或读写存档。使用已安装的 `tsx` 和 `sharp`，复用Last Light几何栅格。

`model.ts` 是可编辑的作者空间几何：Y向上，+Z向前，原点在接地中心；身体81、工具82、灯座83、载物部84。`feet/lamp/grip/toolTip/pack` 是位置，`forward` 是方向向量。所有模型共用相机和正斜角，灰材只读几何法线及AO。

每族输出透明底灰材、整体剪影、去配件身体剪影、法线、深度和0.8倍率重新栅格的尺度参照。法线RGB编码[-1,1]，A为覆盖；深度RG为 `(cameraDepth + 80) × 256` 的uint16，B=4，A为覆盖。这些检查通道不是已接入的运行时纹理合同。

`manifest.json` 包含源哈希、几何数量、边界、锚点、纯身体剪影两两重合率与离线导出耗时。位置锚点投影为画布坐标；`projectedAnchors.forward` 是相对于投影原点的方向差。运行内存、全向动画、攻击时序、真实受光和碰撞须在后续批次另验，不能从本批机器检查推断通过。

新增或改形后先检查 `overview.png` 的实际尺度一排，再看放大图；不能仅用三角数或剪影重合率裁决艺术质量。没有获准扩大范围时，不批量增加朝向、动作或混合比例。
