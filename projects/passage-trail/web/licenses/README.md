# Optional local model / 可选本地模型

The core search uses text. If you run `python tools/prepare_semantic.py`, it retrieves pinned files and builds a local browser bundle. Check the upstream terms before distributing the resulting files.

默认按字词检索。选择安装语义搜索时，脚本会下载固定版本资源，验证后在本地生成网页扩展。分发该扩展之前，请查阅相应的上游条款。

* [BGE small zh v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5) · [model license](https://github.com/FlagOpen/FlagEmbedding/blob/master/LICENSE)
* [Quantized ONNX files](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781)
* [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) · [license](https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE) · [third-party notices](https://github.com/microsoft/onnxruntime/blob/v1.22.0/ThirdPartyNotices.txt)
