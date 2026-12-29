# 来源和计算方法

- 原创练习图由 [generate.py](examples/generate.py) 使用 OpenCV 的几何图形、内置笔画字形和固定随机种子绘制。第二张使用给定的四个角点做透视变换，测量位置由变换矩阵生成。两张图没有真实地点或人员。这是做定位检验用的合成图对。
- [XFeat 原论文](https://arxiv.org/abs/2404.19174)与 [VerLab 官方实现](https://github.com/verlab/accelerated_features/tree/e92685f57f8318b18725c5c8c0bd28c7fe188d9a)描述局部特征、关键点和可靠度分支。本项目按发布的张量名编写 CPU 推理适配器，依据官方 [网络结构](https://github.com/verlab/accelerated_features/blob/e92685f57f8318b18725c5c8c0bd28c7fe188d9a/modules/model.py) 解释检查点，稀疏采样参照 [推理实现](https://github.com/verlab/accelerated_features/blob/e92685f57f8318b18725c5c8c0bd28c7fe188d9a/modules/xfeat.py)。没有打包上游源码和参数。
- [固定权重](https://github.com/verlab/accelerated_features/blob/e92685f57f8318b18725c5c8c0bd28c7fe188d9a/weights/xfeat.pt)在完整版安装时取得，长度 6,247,949 字节。加载前核对 SHA-256，用 PyTorch 在 CPU 以 weights_only 模式读取。上游仓库有 [Apache-2.0 许可](https://github.com/verlab/accelerated_features/blob/e92685f57f8318b18725c5c8c0bd28c7fe188d9a/LICENSE)。模型使用与再分发请另查上游适用条款。
- 基础版按 [OpenCV 特征匹配与单应变换示例](https://docs.opencv.org/4.x/d1/de0/tutorial_py_feature_homography.html) 所述思路，采用 SIFT 与双向最近邻比值过滤，阈值 0.78。XFeat 选双向最相近且余弦相似度至少 0.82 的点。两幅图都限制最大处理边 1280。坐标换回原图尺度。
- 两种方法各自从候选随机取四对点，做规范化线性估计。随机种子 4791，2048 次，在输出图的 4 像素内计入支持。再以支持点重估。至少 12 对且占候选三成，支持范围不能过窄。以上是工程选择，不提供误差上界。交互版可以改为四对人工锚点确定同一变换。
- [依赖清单](dependencies.json)列出公开二进制包、模型地址和摘要。PyTorch、OpenCV、NumPy、Pillow 等由安装器另行获取，遵循各自条款。原创部分采用 [MIT 许可](LICENSE)。
