# 带入自己的读数

选灯和补量需要先[准备 CIE 原表](../README.zh-CN.md)。灰阶检查可以直接使用。

## 文件与单位

UTF-8，逗号或制表符分隔。可有 UTF-8 BOM。表头、行数和列数以[完整示例](../examples/lamps.csv)为准。第一行一定要是表头。一张表不超过 6 MB，工作单不超过 40 MB。省略空行，名称去首尾空格后按 Unicode NFC 匹配，区分大小写。每张表内部名称唯一，1–60 个字符。请使用简短编号，不含逗号、引号、控制字符或尖括号，不以公式符号开头。示例不支持带换行或内嵌引号的复杂 CSV。

| 表 | 第一行举例 | 内容 |
|---|---|---|
| [lamps.csv](../examples/lamps.csv) | `nm,原灯,甲灯,乙灯` | 相对光谱功率，每个波长非负。原灯加 1–64 个备选，精测模式必须恰有两个备选。各列可用不同倍率。 |
| [materials.csv](../examples/materials.csv) | `nm,朱红石竹,紫罗兰,青绿石竹` | 1–256 个位置的反射率，0–1。 |
| [calibration.csv](../examples/calibration.csv) | `nm,C01,C02,…` | 12–200 个校准色块的反射率。要能覆盖所拍展品的颜色。 |
| [rgb.csv](../examples/rgb.csv) | `id,r,g,b` | 每行一个色卡位置，与校准表**列名**对应。可以打乱行序。 |
| [spots.csv](../examples/spots.csv) | `id,r,g,b` | 2–32 个待测位置，每行一个样品名及三通道读数。 |
| [reading.csv](../examples/reading.csv) | `nm,松绿` | 一列精测反射率。列名来自待测名单，必须覆盖原始计算波段。再次添加会替换原读数。 |
| [gray.csv](../examples/gray.csv) | `id,r0,g0,b0,r1,g1,b1` | 两张照片中同一块灰排成一行。每个通道 0–255，顺序为参照、复拍。至少两种明暗，最多 12 格。 |

光谱波长须递增，间隔不超过 10 nm，程序线性插值到 1 nm。默认先试 380–780 nm，缺两端时切到 400–700 nm。可用 `--band 380-780` 强制完整，或 `--band 400-700` 统一较窄波段。短测量不自动截短此前的结果。宽表单列只用第一列到末列覆盖范围，勿外推。这里输入辐射功率谱，光子计数谱请先换成能量谱。

同一批校准和待测 RGB 必须同机、同曝光、同灯、同白平衡、同一数字尺度。支持 0–255 范围内的小数，同批都用 0–1 也可以。灰阶诊断使用单独的 8 位 sRGB 尺度。两种表不要混用。适合在同一张图里取平整材料的中心区域，排除过曝、阴影和反光。

## 命令行与工作单

```sh
node bin/spectral-desk.cjs --help
node bin/spectral-desk.cjs compare examples/lamps.csv examples/materials.csv --goal average --work set.spectral.json --synthetic
node bin/spectral-desk.cjs resume set.spectral.json --goal worst --out worst.json
node bin/spectral-desk.cjs measure examples/lamps.csv examples/calibration.csv examples/rgb.csv examples/spots.csv --gray examples/gray.csv --synthetic
```

工作单 `.spectral.json` 只保存输入表格和选项。命令行和网页都能打开，无需重新指定源 CSV。工作单采用 `format: "spectral-desk/work-1"`，`task` 为 `compare`、`measure` 或 `gray`。`tables` 里的每个值是含表头的实际 CSV 文本。`synthetic` 是输入来源标记，脚本处理合成数据时请主动加 `--synthetic`。这个标记不参与学习或选择。

程序返回码 0 表示读数已经算完。若 `blocked` 有值，仍需先排除问题。返回码 2 表示输入、路径或输出错误，标准错误给出 JSON 原因。脚本不覆盖已有文件。`--work` 和 `--out` 同时使用会各写一个文件，磁盘错误后请核查两者。

## Node.js 库

在项目根目录保存为 `my-check.cjs`，用 `node my-check.cjs` 运行。

```js
const fs = require('node:fs');
const desk = require('./lib/index.cjs');
const read = key => fs.readFileSync('examples/' + key + '.csv', 'utf8');
const result = desk.run({
  format: desk.format, task: 'compare', goal: 'worst', synthetic: true,
  tables: { lamps: read('lamps'), materials: read('materials') }
});
console.log(result.choice === null ? '并列' : result.candidates[result.choice].id);
fs.writeFileSync('check.csv', desk.toCSV(result), {flag:'wx'});
```

默认最大变化 `worst`，仅按样品选灯支持平均变化 `average`。`choice` 与 `priorChoice` 为候选数组下标，从 0 开始，原灯单列为 `reference`。并列或无法建议时保留 `null`。所有示例可用[生成程序](../scripts/generator.cjs)复建。合成灯在 5 nm 网格上构造近同白点的不同谱。样品叠加平滑色带，合成 RGB 用三条宽响应曲线积分。颜色和位置经过挑选，让两种目标和两种量法能给出不同选择。

- `compare` 的 `points[].delta` 是每个位置相对原灯的 ΔE₀₀，`evaluations` 列平均、最大和受影响最大的位置。`cost` 对应当前目标。`candidates[].duv` 是白点之间的 u′v′ 欧氏距离，与黑体轨迹无关。
- `measure` 的 `cost` 仍保留精测前估计，精测后整组读数在 `updated.cost`。`points[].center` 是受限到 0–1 的预测反射率，`spread` 是候选色差的总体标准差，`value` 是预计减少的最大色差。`suggestion`、`uncertain` 是两个候选位置的数组下标，遇到并列保留表中第一处。先看 `action`。`retake` 为先校准或重拍，`hold` 为改善预估低，`measure` 为建议补量，`review` 为已读入光谱。
- `gray.state` 分 `unusable`、`retake` 与 `compatible`，分别指无效、通道有冲突、当前模型下可相容。`checks` 和 `loose` 分别使用 ±1、±2 两个容差。额外提供这张表只会阻止不合格输入直接选灯，不会自动校正数据。
