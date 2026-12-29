# 留色台 · Spectral Desk

[English](README.md) · [Agent 技能](SKILL.md) · [表格格式](docs/INPUT.md) · [CIE 数据来源与许可](reference/NOTICE.md)

两盏灯把白板照得几乎一样，换成花朵和布样，哪盏更接近原来的颜色？留色台能比较整组样品，也能在只能补量一处时，找出可能改变选灯结果的那件。只有两张照片的灰阶读数，也能先检查是否值得重拍。

![程序绘制的石竹在原灯与甲灯下的对比。甲灯让变化最大的一件少变色，另两件各自更适合乙灯。](docs/desk.png)

## 先查灰阶，直接打开就能用

用新版 Chrome 或 Edge 打开 [index.html](index.html)。在「检查灰阶」页，两块灰片的红通道变化无法用同一比例解释。检查反光和曝光后再拍一张。点「用我的数据」，按 [gray.csv](examples/gray.csv) 的格式填入两次拍摄的灰片读数。

也可以在项目目录用 Node.js 22.13 或更高版本运行，无需 npm 依赖。

```sh
node bin/spectral-desk.cjs gray examples/gray.csv --synthetic
```

示例返回 `gray.state = "retake"`。换成 `examples/still.csv` 则为 `compatible`，只代表灰阶能用这套比例解释，彩色物件仍可能偏色。

## 比较两盏灯

选灯需要 [CIE 1931 2° 标准观察者表](reference/NOTICE.md)。以下准备命令只从 CIE 下载公开表格，核对官方 SHA-256，不发送样品或工作单。

```sh
node scripts/prepare.cjs --download
node scripts/prepare.cjs --check
node bin/spectral-desk.cjs compare examples/lamps.csv examples/materials.csv --synthetic
```

已拿到原表时，可改用 `node scripts/prepare.cjs --from CIE_xyz_1931_2deg.csv`。只用浏览器也可以，在 `index.html` 选「按样品选灯 → 载入标准表」，每次打开时选取 [CIE 原始 CSV](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv)。不要用表格软件另存原表。

执行准备命令后，打开生成的 **ready.html**，就能离线查看图中三件合成样品。点「平均变化」，选灯结果会变。

| 关心什么 | 甲灯 | 乙灯 | 选择 |
|---|---:|---:|---|
| 让变化最大的一件少变色 | 5.62 | 7.43 | 甲灯 |
| 让整组平均变化更小 | 4.88 | 4.62 | 乙灯 |

色差 ΔE₀₀ 越小，估算的颜色越接近原灯。命令行加 `--goal average` 可切换为平均变化。用自己的数据时，去掉 `--synthetic`。[灯谱表](examples/lamps.csv) 第一列写波长 nm，后面依次是原灯和各备选灯的相对功率。[样品表](examples/materials.csv) 每列写一种材料的反射率，取值 0–1。波长覆盖 380–780 或 400–700 nm，间隔至多 10 nm。

## 只能借仪器量一处

```sh
node bin/spectral-desk.cjs measure examples/lamps.csv examples/calibration.csv examples/rgb.csv examples/spots.csv --synthetic --work before.spectral.json
node bin/spectral-desk.cjs resume before.spectral.json --reading examples/reading.csv --work after.spectral.json --out visit.csv
```

在「只量一处」里，估计波动最大的是雾蓝，预计能让整组色差减少最多的是松绿。点「试着量松绿」，这组合成读数会让选择从乙灯改为甲灯。

程序用本批色卡的反射谱和 RGB 在本机拟合核岭回归，再用相近色卡的预测误差试算补量的作用。需要原灯与两盏候选灯的光谱、配好对的色卡数据、同一条件下拍到的样品 RGB。只有一张普通照片还不能选灯。详见[数据格式](docs/INPUT.md)与[计算方法](docs/METHODS.md)。

## 哪些结果要留给人判断

- `blocked` 有值或 `choice` 为空时，先排查问题或核对并列结果。光泽、荧光、发光材料、局部阴影和校准色卡覆盖不足都会影响判断。屏幕预览只供参考，重要样品请现场试灯。
- `*.spectral.json` 能恢复工作进度，包含全部原始表格。报告也可能有样品名和预测光谱。分享前请检查文件。[Agent 技能](SKILL.md)说明如何让助手在本机操作。
- 直接运行 `node tests/accept.cjs` 可测灰阶和缺表提示。准备标准表后再跑一次即测完整流程。`node scripts/examples.cjs` 核对合成数据。界面验证用 `node tests/setup.mjs`，准备后另跑 `node tests/browser.mjs`。如未找到浏览器，将 `SPECTRAL_BROWSER` 指向 Chrome 或 Edge 程序。
- 自写代码和合成样例采用 [MIT](LICENSE)。标准表和生成的 `ready.html` 内含的表格沿用 [CC BY-SA 4.0](reference/NOTICE.md)。请将这两个生成文件保留在本地。
