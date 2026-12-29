# 对一下 · PairCheck

[English](README.md) · [Agent 技能](SKILL.md) · [文件格式](docs/INPUT.md) · [MIT 许可](LICENSE)

一盘布样，数目和颜色都对，但好像有两片放反了。把参照照片和今天的照片放在一起，点开可疑位置看原图。查过实物后，还能把疑问留到下一次复拍。

![两盘程序绘制的布样。第 3 格和第 10 格的橙色与蓝色互换，右侧显示两格的对照。](docs/board.png)

## 先试一次

用新版 Chrome 或 Edge 打开 [index.html](index.html)。无需服务器、账号或密钥。

1. 点 **3** 或 **10**，放大两张图的同一处。再点「只换光」，看看位置没动时会出现什么提示。
2. 点「翻背签」。三块深灰太像，当前误差下，2 和 10 互换、6 和 10 互换都说得通。两种摆法都涉及 **10 号**。翻看它的背签，在示例里填入原位 **2**，就只剩第一种解释。
3. 点「用我的照片」，选参照照片和待核照片，支持 JPEG、PNG、WebP。填行列数，在两张图上分别从左上开始，顺时针点四个角上**样片的中心**。散放的物件选「逐个点」，按相同的位置顺序各标 4–144 处，点「开始核对」。
4. 看取样框有没有压到边缘。拿不准就点「记下核对结果 → 仍有疑问」，填 `3,10` 和备注，选「记下并保存 → 工作单」。下次用「打开工作单」接着查，或点「再核一张」补拍。

## 同一机位连核几张

进入项目目录，使用 Node.js 22.13 或更高版本。无需安装 npm 依赖。输出请用新文件名。

```sh
node bin/paircheck.cjs inspect examples/cloth.json --work first.paircheck.json
node bin/paircheck.cjs batch first.paircheck.json examples/cloth-c.png --synthetic --work again.paircheck.json --out audit.csv
node bin/paircheck.cjs inspect again.paircheck.json --out readings.json
```

第一轮的 `decision.pairs` 是 `[[3,10]]`。第二轮显示 `quiet`，没有明确的一对。**批量追加会沿用末轮点位**，仅适用于机位、裁切、盘面和照片尺寸都没变的情况。需要重新标点时请用网页。`--synthetic` 只给本次追加的合成图片做标记。

自己的照片可先在网页里保存工作单。也可以把 [cloth.json](examples/cloth.json) 复制到两张 PNG 旁，换掉文件名、位置和名称，删除 `"synthetic": true`。命令行接受不透明、非隔行的 8 位 PNG。位置按行从 1 起编号。详见[输入和导出约定](docs/INPUT.md)与 [Node 库](lib/jobs.cjs)。

## 什么时候该翻实物

- 程序用固定规则比较局部颜色，也可加入纹理。没有预训练模型。反光、相近颜色、标点偏移或多对换位都会影响判断。没有提示也可能放错。
- 只有另有记录能确认**恰好一对换位**，才查看未过提示线的第一候选。原样摆放也可能猜出一对。先看背签，再决定要不要动实物。
- 两张照片都只在本机处理。`*.paircheck.json` 能续办，含处理后的照片、点位、备注和背签编号。PNG 核对单有局部照片。CSV 与 JSON 报告不含照片，仍可能有备注。保留原图，对外分享前逐项检查。

## 复核安装

```sh
node tests/accept.cjs
node scripts/examples.cjs
node tests/browser.mjs
```

最后一项需要 Chrome 或 Edge，找不到时设置 `PAIR_BROWSER` 指向浏览器程序。运行 `node bin/paircheck.cjs inspect examples/invalid.json` 会因两张照片点数不同而退出，退出码为 2。示例和截图均来自[程序绘制的样片](app/fixtures.js)。命令行选用转图脚本时，另用 Python 3.10+ 在虚拟环境中安装 [Pillow 11.2.1](requirements-photos.txt)。直接用网页无需这一步。

[Agent 使用说明](SKILL.md)列出可执行命令、结果字段和人工复核的边界。
