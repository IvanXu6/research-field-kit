# 双台回看

[English](README.md) · [Agent 使用说明](SKILL.md) · [可选 CPU 模型](model/README.zh-CN.md) · [MIT 许可](LICENSE)

两台传感器各录了 32 秒。哪一段两边最像，哪一段只有一边特别亮？把这两处放在一起看，再留出四分之一秒原始样本交给同事复查。

![模拟数据在 16.387 秒两台共同起伏，13.623 秒只有 L1 明显突出](docs/preview.png)

在本机打开 [index.html](index.html)，先点「归零」再「对齐」。对比「两台最相似」和「单台更突出」。点「全部 32 秒」浏览全程，点击图或按方向键移动。「导出记录」保存摘要和备注，「截取 CSV」保留原始双台值与相对秒数。

## 先找回一段已知时移

在本目录用 **Node.js 22 或以上版本**运行，无需安装依赖或提供真实观测。

```sh
node samples/compare.cjs
node bin/review.cjs sample --out pair.csv
node bin/review.cjs scan pair.csv --rate 2048 --out summary.json
node bin/review.cjs clip pair.csv --rate 2048 --at 13.625 --out excerpt.csv
```

自制波形在 **16.387 秒**附近最相似。把 L1 向右平移 7 个分析采样点，约 6.84 毫秒，相关系数为 −0.910。L1 单独的突发出现在 **13.623 秒**附近。截取的 CSV 包含表头和 512 对原始值。输出请用新文件名。

两种排名都在第 12 到 20 秒中寻找。前者以 1024 Hz 分析，尝试前后各 10 个采样点以内的时移，找局部相关系数绝对值最大的位置。后者看同一时段和频带附近，一台比另一台突出多少。用 `node bin/review.cjs sample --mode quiet --out noise.csv` 生成纯噪声再分析，仍然能找到第一名。排名只帮助选段，无法判定新发现、仪器故障或事件概率。

## 换成自己的记录

点「打开文件」或替换命令里的 `pair.csv`。准备恰好 32 秒的 UTF-8 CSV，表头 `H1,L1`，两列可交换。每行两个有限数值，不加时间列，不留缺测。支持 1024、2048、4096、8192、16384 Hz。2048 Hz 时需 65,536 对值，另加表头。文件上限 32 MiB。请回原始记录确认同步和采集质量。截出的短片段无法直接作为 32 秒输入。

`--gps` 设置起始时刻，`--at` 设置相对秒数，`--lag` 手动平移只影响比较，截取的样本不动。摘要保存时间和备注，复算请保留源文件。命令完成返回 0，输入或文件出错返回 2。

## 接入与复现

`const review = require('./')` 后用 `review.scan(review.source(csv, {rate: 2048}))`，可参考[可运行示例](samples/compare.cjs)。`node tests/run.cjs` 复核，`node scripts/build.cjs` 重建网页。[Agent 使用说明](SKILL.md)列出本地处理步骤。

基础工具使用信号处理方法。[可选 Windows 步骤](model/README.zh-CN.md)支持 HDF5 转换和 96 秒 Aframe 模型复算，需另装依赖并主动获取权重。模型记录含最后 32 秒波形。片段、记录和备注都应按原始材料保管。

代码和自制示例采用 [MIT 许可](LICENSE)。项目未附外部观测、权重或第三方软件。另行下载的内容沿用上游条款。
