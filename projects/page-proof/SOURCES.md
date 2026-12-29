# 源码、依赖和样例

- [练习报告](examples/report.pdf)中的数据、名称和操作条件均为虚构。用 [generate.py](examples/generate.py) 生成四页原生 PDF，使用 PDF 内置字体引用。重建可运行 `python examples/generate.py --out copy.pdf`。白名单中没有论文、用户文件、真实表单、实验集或已安装的模型。
- 读取文字和渲染页面使用 [pypdfium2 4.30.0](https://github.com/pypdfium2-team/pypdfium2/tree/4.30.0) 与 Pillow。服务通过单个工作线程串行使用 PDFium，见 [Python API](https://pypdfium2.readthedocs.io/en/stable/python_api.html)。安装器按指定版本从 PyPI 取得 Windows 二进制包。PDFium 及其附带组件的声明见各自的安装包。
- 语义模式使用 [IBM Granite Embedding 97M Multilingual R2](https://huggingface.co/ibm-granite/granite-embedding-97m-multilingual-r2/tree/d0638e6c9b1f30388df3fd3187951b547c422883) 官方 AVX2 量化 ONNX 和分词器，模型卡标注 Apache-2.0。通过 Tokenizers、ONNX Runtime 与 NumPy 在 CPU 上运行。取首个词元向量并做长度归一化。模型只比较问句和原文，不负责判断命题真假。
- 代码按提取行切成约 850 字符的重叠段落，模型最多保留 512 个词元。语义页分取该页最高段落分。关键词用 BM25。在两路页序上累加 `1 / (10 + 名次)`，关键词没有命中的页不计那一项。思路参考 [Reciprocal Rank Fusion](https://doi.org/10.1145/1571941.1572114)。表格按版面、行列和单位规则定位，附加的英文词来自可读的 [小词表](bilingual.py)。
- [依赖清单](dependencies.json) 给出每个外部文件的版本、来源、长度和 SHA-256。安装时按两个锁文件之一核对。虚拟环境、下载文件与运行记录不进入源码包。原创部分采用 [MIT 许可](LICENSE)。
