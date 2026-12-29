# 可选的视觉比较

核对图层和按颜色查找都能直接离线使用。需要比较形状与纹理时，可以在本机附加 DINOv2-S/14。模型只在点按钮时载入。只把自己按下列流程生成的扩展放入项目。

1. 取 [Meta DINOv2 small 固定版本](https://huggingface.co/facebook/dinov2-small/tree/ed25f3a31f01632728cabb09d1542f84ab7b0056) 中的 `config.json` 与 `model.safetensors`，保存在同一个目录，比如 `../dino`。取 [ONNX Runtime Web 1.22.0 原始 tgz](https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz) 为 `../ort.tgz`。下载由使用者自行决定，脚本本身不联网。
2. 在单独的 Python 环境里准备依赖。这里核对过的版本是 torch 2.6.0、transformers 5.12.0、onnx 1.17.0、onnxruntime 1.22.0、safetensors 和 NumPy。两条命令均在本项目根目录运行。
3. 完成后重新打开 index.html，进入「按图查找」，点「用视觉模型比较」。还原时用干净的源码包重新解压到新目录。

```sh
python tools/export_model.py ../dino ../small.onnx
python tools/add_model.py ../small.onnx ../ort.tgz
```

第一步验证权重与配置指纹，在输入内部加 ImageNet 归一化。固定为 RGB、单张、224 × 224、0 至 255，取标准化的 CLS 及池化向量，并对三个输入与 PyTorch 比较。第二步验证模型与运行库，生成约 133 MB 的 `assets/model.js` 并开启 `assets/optional.js`。已有同名模型会停止写入。导出时请准备额外的内存和磁盘空间。

两次本机导出的图优化不同，三组测试向量均与其 PyTorch 对照相符。目前只接收下列两种核验过的 ONNX 摘要。版本差异导致的其它导出会被拒绝，颜色和标记工具仍可使用。

```text
04b17d735749382382582c184b95a5c1962463fb17552e56ede604e9672ca367
21b6ba8fc56a415cb11c3b1bec6c6d9471a64535132e612c758c447c6f4c1a65
```

相关权利归各上游作者。参阅 [DINOv2 的 Apache 2.0 许可](https://github.com/facebookresearch/dinov2/blob/main/LICENSE)、[ONNX Runtime 的 MIT 许可](https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE) 与 [第三方声明](https://github.com/microsoft/onnxruntime/blob/v1.22.0/ThirdPartyNotices.txt)。随源码分发的内容不包括上述二进制组件。若另行分发生成的组合文件，需要单独处理相应许可、声明与修改说明。
