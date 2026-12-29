# Dependencies and illustration

The source, the toy tile matrices and the diagram in this directory are original. The diagram uses the coordinates from [tray.json](examples/tray.json) and the counts from the example report. No real industrial data, model or external class dictionary is included.

Python 3.10+ handles plain [PGM](https://netpbm.sourceforge.net/doc/pgm.html) and [PPM](https://netpbm.sourceforge.net/doc/ppm.html) with maximum value 255. PNG support comes from separately installed [Pillow 11.2.1](https://pypi.org/project/pillow/11.2.1/) under its [upstream license](https://github.com/python-pillow/Pillow/blob/11.2.1/LICENSE). The optional version is pinned in [requirements-png.txt](requirements-png.txt).

## 数据与依赖

瓷片矩阵和图解为自编用例。图解中的位置来自示例清单，数值可由检查命令复算。没有真实数据集或官方名称表。纯文本图使用标准库，PNG 需单独安装上述版本的 Pillow，沿用上游许可。本目录的原创部分适用 [MIT](LICENSE)。
