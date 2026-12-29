# What ships with Cue Glance / 素材与依赖

[English guide](README.md) · [中文说明](README.zh-CN.md)

## Included / 随代码提供

The silent 22-second [sample](examples/moving.mp4) is an original rendering of the Cut Cues illustrated scene **Moving Day**. A penguin and a fox are drawn with canvas code. There is no live recording or audio track. The [captions](examples/moving.srt) are fictional. The [initial plan](examples/left.cuts.json) keeps the left shot through both short replies. The example draft can be regenerated with the `find` command in the guide.

[示例视频](examples/moving.mp4)来自《别切》的原创插画短片《搬走那天》。企鹅和狐狸由画布代码绘制，片长 22 秒，无真人影像或音轨。[字幕](examples/moving.srt)是虚构台词。[原剪法](examples/left.cuts.json)让两次短回应都留在左侧镜头。用说明中的 `find` 命令可以重建示例草稿。

[build.py](build.py) compiles the local [web sources](web/) and example into a single offline page. Rebuild with Python 3.11+ in a new file. The default page includes no third-party model, scripts or runtime.

用 Python 3.11+ 运行下面的命令，可以从[网页源码](web/)和示例重新生成离线网页，不带第三方模型、脚本或运行库。

```sh
python -B build.py --out offline.html
```

## Optional local motion search / 按需构建动作版

The [preparation script](vision_assets.py) accepts the following public inputs only. The project MIT license covers the original code and fixtures. Third-party assets retain their own terms. Do not redistribute a locally generated model page without checking those terms.

[准备脚本](vision_assets.py)只接受下表的固定版本。项目 MIT 许可覆盖自写代码和原创样例。外部资源遵循各自条款，若要另行分发含模型的网页，请先核对适用条件。

| Input / 来源 | Bytes | SHA-256 |
| --- | ---: | --- |
| [Google MediaPipe Tasks Vision 1.5.0](https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz) | 19119284 | `a7c5ae711487d0d68b30d8d725d8fd468f89b3573a80d37d22879cab57db1350` |
| [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) | 3758596 | `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` |

Use either explicit downloads or two already verified local files. Choose a new output file each time.

任选一条命令。第一条从上游获取资源，第二条用已备好的本地文件。每次使用新的输出文件名。

```sh
python -B build.py --download --out vision.html
python -B build.py --runtime tasks-vision-1.5.0.tgz --model face_landmarker.task --out local-vision.html
```

The builder checks sizes and hashes, disables the JavaScript metrics queue and transport, verifies the modified loader, and keeps the runtime's LICENSE and NOTICE available in the help dialog. It leaves model and WebAssembly bytes unchanged. No package is installed. Use the [upstream project guide](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) for model details.

脚本核对大小与摘要，关闭 JavaScript 运行统计队列和发送功能，再核对调整后的加载器。运行库原有的 LICENSE 和 NOTICE 可从生成页面的使用说明中取得，模型与 WebAssembly 内容保持原样。此过程不安装软件。[模型说明](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)

