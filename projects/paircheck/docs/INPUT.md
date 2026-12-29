# 给脚本和本地助手的输入约定

## 两张 PNG

参照和待核图放进清单所在目录，或它的子目录。相对路径使用正斜杠，禁止 `..`、绝对路径或指到目录外的链接。最简单的方式是复制 [cloth.json](../examples/cloth.json)，再换图名与四角格心，实际照片请删去示例的 `"synthetic": true`。下面是一个 3 行 4 列的完整例子。

```json
{
  "format": "paircheck/input-1",
  "name": "布料架",
  "reference": "reference.png",
  "rounds": [{
    "target": "today.png",
    "label": "上午复拍",
    "mode": "flat",
    "layout": {
      "type": "grid",
      "rows": 3,
      "cols": 4,
      "reference": {"corners": [[0.149,0.226],[0.851,0.226],[0.851,0.774],[0.149,0.774]]},
      "target": {"corners": [[0.179,0.209],[0.843,0.258],[0.865,0.780],[0.133,0.753]]}
    }
  }]
}
```

- 坐标为图像宽高比例。原点在转正后的照片左上角。两张图分别给左上、右上、右下、左下的角格中心，算法为平面格子做透视插值。位置从 1 起按行排列。
- `mode` 用 `flat` 核对中心颜色，`pattern` 比较周围颜色与纹理。`layout.reference`、`layout.target` 可分别填 `radius`，表示小取样框半边长占照片短边的比例，范围 (0, 0.5]。默认取最近两点距离的 14%。纹理框的边长为小框三倍。越界部分使用图像边缘的读数。
- 一张参照可跟 1–60 轮待核图。每轮独立标点。布局可不同，但同一轮两张照片的槽位数及指代须相同。格子至少 2 行、2 列，总数最多 144。
- 散放的物件把上面的 `layout` 整段换成下面的例子。每张图给 4–144 个点。先按空间次序数好位置，别用外观追着物件走。

```json
{
  "type": "free",
  "reference": {"points": [[0.2,0.3],[0.7,0.3],[0.2,0.7],[0.7,0.7]]},
  "target": {"points": [[0.22,0.25],[0.75,0.32],[0.2,0.73],[0.7,0.76]]}
}
```

浏览器支持 JPG、PNG、WebP，处理前按方向转正，透明处铺白。长边上限 4096 像素，总像素不超过 940 万。工作单保存的是处理后的图像，原照片请另行保管。命令行使用 8 位非隔行、不透明 PNG，长短边都至少 36 像素，尺寸同上。命令行按存储通道值读数，建议用标准 sRGB 无配置文件的图片。广色域、色彩配置和 JPEG 解码差异会改变结果。最一致的路径是用网页先下载工作单，在命令行直接读取它。

若已安装 Python 3.10+ 和 Pillow，可选用 `python scripts/to_png.py phone.jpg phone.png` 转为没有方向元数据的 PNG。用 `python -m pip install -r requirements-photos.txt` 可以在自己的虚拟环境安装本项目测试过的版本。转换脚本只处理一张静态照片，不做色彩配置文件校准。网页和两个主要命令都无需 Pillow。

## 工作单与导出

`paircheck/work-1` 将清单的 `reference` 和 `target` 路径换成含 `width`、`height` 和 PNG Base64 内容 `png` 的对象。完整 JSON 限 128 MiB。用网页或 CLI 生成，不必手写。打开时重算，不信任上一次的机器建议。重标或「再核一张」另存一轮，最早的照片和备注都在同一文件内。改名称和人工复核修改的是当前记录。请保留重要的旧版本。

- `review.state` 的 `todo / unsure / yes / no / other` 分别指未核对、有疑问、确认提示、顺序未变、另有换位。`pairs` 是人工确认的位置对，`flags` 是还需查的位置，`memo` 是备注。例子为 `{"state":"unsure","pairs":[],"flags":[3,10],"memo":"侧光太强，重拍"}`。工作单不验证记录者身份，人工标签只表示输入文件中的声明。
- `lookup.limit` 是允许的通道读数浮动。`lookup.known` 中的 `[10,2]` 表示在 10 号读到了原位 2 的背签。纯色模式且至多一对换位时，页面枚举每一种交换和原样摆放。参照同一通道中差值大于 2 的位置要保留先后。若复拍最大的逆序超过两倍浮动，该摆法不符合假设。默认浮动 12 只是演示起点。
- `inspect` 与 `batch` 的终端输出为 `paircheck/summary-1`。`decision.state` 的 `pair / multiple / review / quiet` 分别表示一对、多对、建议检查照片、暂未找到明确的一对。`decision.firstPairDistance` 表示首对试换前后各自的特征距离，越小越像，不能跨模式比较。`order.examplePairs` 最多列十对。`remaining` 才是支持的摆法总数，可能包括原样。
- `--out result.json` 输出 `paircheck/report-1`，含全部采样向量和复核信息。`--out result.csv` 用 UTF-8 BOM，每轮一行，可能被表格当公式的文本前加单引号。两种导出与终端摘要都不带照片，可能仍含敏感备注。`--work name.paircheck.json` 才可续办。
- `batch` 仅复用末轮的取样点和模式，追加同机位、同尺寸的待核照。每次都要确认点位。若追加的图片是合成图，加 `--synthetic` 标记这一批。未标注的输入来源未知。
- 同一目录的 `node -e "const p=require('./lib/jobs.cjs');console.log(p.summary(p.report(p.pack('examples/cloth.json'))))"` 可直接调用 Node 库。正常退出码为 0，输入或输出错误为 2。工具不覆盖已有输出文件。
