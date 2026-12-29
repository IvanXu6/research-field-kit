# Sources

The sample rows, SVG avatars and 178 short [topic examples](src/prototypes.json) are synthetic. The text-only version runs without npm dependencies. [The ZIP writer](src/zip.js) stores uncompressed UTF-8 entries. [The optional classifier](src/head.js) fits a ridge model in memory using the bundled synthetic prompts. User data is never added to training. The web page uses an optional encoder to suggest a topic, never to accept a policy.

样例编号、矢量头像和 178 条动作短句均为自编。默认文字版无需 npm 依赖。可选模式只用内置例句在内存中拟合分类器，用户的名单和需求不会参加训练。语义匹配只建议要核对的动作。原创部分适用 [MIT](LICENSE)。

## Optional Chinese encoder

Normal CLI and browser use requires no model. The optional web mode uses a local quantized conversion of [BGE-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5/blob/7999e1d3359715c523056ef9478215996d62a620/README.md) and [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0). The base model card lists MIT. Review the conversion terms separately and the [runtime license](https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE) before use. No model, vocabulary or runtime is shipped.

Only if you want this mode and may download public dependencies, run from the project directory with Python 3.10+ and Node.js. The first command contacts the Hugging Face model catalog and npm for about 45 MB. It sends no document or list content.

```sh
python -B scripts/prepare_model.py --download
node scripts/build.cjs --model
```

The [preparation script](scripts/prepare_model.py) requires the exact conversion revision `75c43b069aac4d136ba6bc1122f995fedcfd2781`, checks file lengths and SHA-256 fingerprints, and refuses to overwrite an existing asset. It prints the resolved model page. If that revision is no longer listed, supply its repository ID via `--repo` with `--download`, or replace `--download` with `--from-dir FOLDER` containing `model_quantized.onnx`, `tokenizer.json` and `ort.tgz`. All bytes must match the pinned files.

Reload the local page after building. To revert to text matching, run `node scripts/build.cjs`. Generated `assets/bge-zh.js` is for local use only. Keep this directory out of source distributions.

## 可选本机模型

命令行和默认网页都不需要模型。上面的第一条命令会访问 Hugging Face 与 npm，按固定版本取回约 45 MB 的公开资源，不发送文稿或名单。第二条命令只为网页开启中文语义匹配。使用前请核对模型转换版本和运行时的使用条件。

离线准备可用 `python -B scripts/prepare_model.py --from-dir FOLDER` 代替第一条，文件名见上方。脚本检查版本对应的大小与 SHA-256，已有模型文件时停止。重新运行 `node scripts/build.cjs` 即可恢复文字版。请把生成的 `assets/bge-zh.js` 留在本机。
