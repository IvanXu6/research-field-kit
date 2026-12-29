# 借光 · 十字插片纸样

[English](README.md) · [Agent 使用说明](SKILL.md) · [MIT 许可](LICENSE)

把两片卡纸排在一张 A4 上。A 从底边剪，B 从顶端剪，两道缝各到一半，插好后底边就能对齐。

![左边拖动松树轮廓，右边预览两片开缝方向相反的 A4 纸样](docs/preview.png)

在本机打开 [index.html](index.html)，点 A 或 B，拖动圆点改轮廓，也可以选一层调左右宽度。「存设计」保存下次能继续改的 JSON，「存 SVG」保存纸样。刷新前请先保存。

## 做一张纸样

网页无需安装。命令行在本目录用 **Node.js 22 或以上版本**运行，无需安装依赖。

```sh
node bin/draft.cjs check samples/peaks.json
node bin/draft.cjs draw samples/peaks.json --out pattern.svg
```

两片均高 90 mm，开缝长 45 mm、宽 0.5 mm，校准线长 50 mm。输出请用新文件名。另试 `node bin/draft.cjs check samples/invalid.json`，A 片第 2 层缩到了中心线，程序指出位置并返回 2。

打印选 A4 和 **100% 实际大小**，关闭缩放、页眉页脚。先量黑线，应为 50 mm。普通纸设缝宽 0，沿虚线剪一刀。厚卡纸先用边角料试缝。B 立在下面，A 从上插入。没有打印机时，打开 5 mm 方格照着描。

## 自己定尺寸

从 [山峰](samples/peaks.json) 或 [松树与花瓶](samples/pines.json) 改起。每层依次是 `[距顶部百分比, 向左毫米数, 向右毫米数]`。例如 80 mm 高的卡片中，`[45,22,18]` 表示距顶部 36 mm，从中心线向左 22 mm、向右 18 mm。

- 设计用 UTF-8 JSON，最多 256 KiB。写明标题 `title`、高度 `height`（60 到 92 mm）、缝宽 `slot`（0 或 0.25 到 2 mm）、方格开关 `grid` 和两片 `pieces`。每片都有名称 `name` 和轮廓 `profile`。
- 每片 2 到 40 层，首层为 0，末层为 100，相邻至少增加 1。左右各 4 到 73 mm。每层只有一段，无法表达镂空或分叉。
- 程序按厚度均匀、平整的纸片估算重心投影离支撑边缘的距离。纸张弯曲、松紧和站立效果需实物试做。SVG 里有说明和辅助线，只供手剪，不能直接当切割机刀路。

## 接入与复现

`const kit = require('./')` 后用 `kit.summary(design)` 取得尺寸，`kit.svg(design)` 生成纸样。命令成功返回 0，输入或文件出错返回 2。`node tests/run.cjs` 验证，`node scripts/build.cjs` 重建网页。

所有处理在本机完成。导出的 SVG 和 JSON 会保留标题与片名。[Agent](SKILL.md) 应核对单位、另存新文件，打印交给使用者。代码和原创示例按 [MIT 许可](LICENSE)提供。
