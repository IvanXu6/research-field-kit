# 别切

[English](README.md) · 简体中文 · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

给一段双人访谈示范一次，先看**还有哪些镜头会跟着变**。示例里，第 2 句和第 5 句都是短短一声“嗯”。第一处想让镜头留在左边，第二处却可能因此错过狐狸眼里的泪。

![预演显示第 5 句也会从狐狸换成企鹅，可以选择第 5 句照旧。](docs/workflow.png)

### 打开剪辑室

准备 Python 3.11+ 和新版 Edge 或 Chrome。在本目录运行 `python -B start.py`，Windows 也可以双击 [打开别切.cmd](打开别切.cmd)。只用标准库，服务仅在 127.0.0.1 上选择空闲端口。`--no-open` 只打印本机地址。

1. 点片名换到 **搬走那天**。选第 2 句，再点左边的企鹅。预演会并排展示第 5 句原来的画面和即将改成的画面。
2. 点 **第 5 句照旧**，再选 **用一条规则**。回到分镜，第二声“嗯”仍拍狐狸。点 **撤销** 可以一起撤回。
3. 用自己的视频点 **导入素材**。想在一句话中途换人，选 **导出 → 一句里换镜**。关闭窗口前先导出时间点。结束时从 **… → 关闭本机剪辑室** 退出。

### 只用字幕试一次

命令行不需要视频、服务或剪法数据库。在本目录试下面这段虚构的寄存柜对话，输出使用新目录。

```sh
python -B cut.py examples/locker.srt --teach 2=L --duration-ms 15000 --out try1
```

两种剪法的 `also_changes` 都指向第 5 句。打开 `try1/review.json` 看原因。下面第一条把第 2 句作为示范，第 5 句单独指定右边，第 4 句开始后 1450 毫秒从左切右。第二条把示范用到下一段字幕。

```sh
python -B cut.py examples/locker.srt --teach 2=L --hold 5=R --switch 4=1450:L:R --engine simple --duration-ms 15000 --out try2
python -B cut.py examples/later.srt --style try2/next.style.json --out next
```

- 参考 [UTF-8 字幕](examples/locker.srt)，每句前按画面位置写 `[左]` 或 `[右]`。选机位时用 `L`、`R`、`W` 表示左、右、双人。最多 600 句、10 分钟，字幕不能重叠。片尾留白时请填完整片长。
- `--teach` 会影响下部片。`--hold` 与 `--switch` 只对本次剪辑生效。打开 `try2/selected.cuts.json`，第一刀在第 7350 毫秒。区间不含结束时刻。镜头表可交给《余光》，但没有绑定原片，需要核对片长和左右位置。
- 需要 720p 成片时，可对匹配的原片运行 `python -B conform.py original.mp4 try2/selected.cuts.json edited.mp4`。需另有 FFmpeg 7.1，含 libx264 和 AAC。网页导出 MP4 依赖 WebCodecs 和浏览器编码支持。内置插画短片、剧本和字幕均为原创虚构材料。

### 给助手用时

参考 [SKILL.md](SKILL.md)，先呈现连带改动，再决定是否保留可复用的示范。[剪辑规则](director.py)根据时长、发言位置和字幕线索判断，看不到表情，也推断不了意图。命令行输入或输出不合要求时返回 2。

原视频留在设备上，字幕只发给本机进程。数据库 `data/room.sqlite` 保存选择、剪法本的名称和提取的线索。可用 `--db` 为不同使用者分别指定路径。不要分享个人数据库、媒体和导出文件。

## 本机验证

```sh
python -B -m unittest -q
```
