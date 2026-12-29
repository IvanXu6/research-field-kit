# 数据、模型和依赖

- `examples/desk.html` 是本项目编写的本地报价示范页面。随附的 `desk.mp4` 由隔离浏览器实际填写和重开这张表单录制。客户名和报价均为虚构。没有声音、用户桌面、真实客户资料或第三方视频。保留原应用源码供核对操作。原创录屏与页面见 [MIT 许可](LICENSE)。
- 识别使用 [PP-OCRv6](https://arxiv.org/abs/2606.13108) 的官方 [small 检测](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx/tree/28fe5895c24fd108c19eb3e8479f4ab385fbfc62)和 [small 识别](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx/tree/b8f84f0b80c529de40b4fbb3544b84fa7233a513)。由识别模型配置读取字符表。矩形扩张与解码参考 [DB 后处理](https://github.com/PaddlePaddle/PaddleOCR/blob/main/ppocr/postprocess/db_postprocess.py)和 [CTC 解码](https://github.com/PaddlePaddle/PaddleOCR/blob/main/ppocr/postprocess/rec_postprocess.py)。模型卡标注 Apache-2.0。
- 语义匹配使用 [Granite Embedding 97M Multilingual R2](https://huggingface.co/ibm-granite/granite-embedding-97m-multilingual-r2/tree/d0638e6c9b1f30388df3fd3187951b547c422883) 官方 AVX2 量化 ONNX 与分词器。模型卡标注 Apache-2.0。按 [Granite 论文](https://arxiv.org/abs/2605.13521)及模型配置使用归一化的首词元向量。实际只对画面文字和问句做匹配。
- 局部画面变化和前后状态的思路参考 [T2T §2.3.1](https://arxiv.org/html/2611.18715v1)。本程序不依赖录音、日志、鼠标位置或在线模型。
- [依赖锁](dependencies.json)给出全部外部文件的固定地址、大小和摘要。运算使用 NumPy、OpenCV、ONNX Runtime、PyYAML 与 Tokenizers。视频经 [PyAV](https://pyav.org/) 调用 FFmpeg 读写，编码使用 libx264。打包脚本只收源码和自制示例，不包含这些二进制文件、第三方模型或已安装环境。如计划分发运行时、变更视频编码方式或商用，须另行核查对应库、编解码器和模型权利。
