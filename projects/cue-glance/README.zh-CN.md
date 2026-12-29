# 余光

[English](README.md) · 简体中文 · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

两次短回应说的都是“嗯”，第二次狐狸却掉了一滴泪。把原片、字幕和现有剪法放到一起，找到镜头切走的那一秒。留下特写，结束时接回原本应该出现的画面。

用新版 Edge 或 Chrome 在本机打开 [index.html](index.html)。点 **试剪第二声“嗯”**，在 **原剪法** 和 **试剪** 之间切换。决定保留时点 **保留特写**，再点 **导出**。内置的 22 秒原创插画短片没有声音，无需服务器、账号或模型。

![选中第二声“嗯”，试剪右边的 1.53 秒特写，能看到狐狸眼里的泪。](docs/workflow.png)

### 先找位置，再决定要不要剪

在本目录使用 Node.js 22+ 运行，不需要 npm 包。第一条命令只生成草稿。

```sh
node glance.mjs find --video examples/moving.mp4 --subs examples/moving.srt --base examples/left.cuts.json --hidden --out review
```

两处[短回应](examples/moving.srt)的中点在第 3025 和 9375 毫秒。可以读 `review/listen.txt`，也可以把 `review/review.yuguang.json` 和原片一起拖进网页。若只保留第二次右侧特写，运行下面这条。

```sh
node glance.mjs pick --video examples/moving.mp4 --draft review/review.yuguang.json --take m2=8680:10210:R --out final
```

得到五段画面的 `final/edit.cuts.json`、SRT 标记和可重开的草稿。第 8680 毫秒开始拍右边，到第 10210 毫秒接回原剪法。区间之外的镜头保持原样。对新草稿用 `--drop m2` 可撤下这一刀。每次输出到新目录，输入有误返回 2。

### 换自己的双人访谈

- 命令行使用普通非分片 H.264 横屏 MP4，可带 AAC。片长 1.5 秒至 10 分钟，最多 256 MiB。左右各一人，配 UTF-8 的 SRT 或 VTT 字幕，句首标 `[左]` 或 `[右]`。短句指时长不超过一秒的字幕。
- `--hidden` 需要[现有镜头表](examples/left.cuts.json)，判断字幕中点时画面有没有拍到标明的说话方。没有镜头表时去掉 `--base` 和 `--hidden`。左右没标清时请亲自核对。命令行无法判断表情的含义。
- 网页导出 MP4 依赖浏览器编码支持。另有 Python 3.11+ 和 FFmpeg 7.1（含 libx264 与 AAC）时，可用 `python -B conform.py examples/moving.mp4 final/edit.cuts.json movie.mp4` 输出成片。
- 需要找低头抬头的动作时，另行运行 `python -B build.py --download --out vision.html`。仅这步需要 Python 3.11+ 和联网取得[两个固定版本的外部文件](SOURCES.md)。看笔记或说话也会低头，动作不能代表同意。

### 给助手用时

[SKILL.md](SKILL.md) 将推荐位置和确认修改分开。原片和字幕留在本机。草稿含视频摘要和机位选择，单独的镜头表没有绑定原片，请核对片长和座位。默认网页只带[原创材料和代码](SOURCES.md)，打开时不下载模型或其他依赖。

## 本机验证

```sh
node --test test-glance.mjs
```
