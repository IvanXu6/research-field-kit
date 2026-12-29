# Cut Cues

English · [简体中文](README.zh-CN.md) · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

Give a two-person interview one camera example and see **which other shots it would change**. In the example, cues 2 and 5 are short replies with the same timing pattern. An edit to cue 2 can hide a tear in cue 5.

![Teaching a shot for line 2 also replaces the fox in line 5 with the penguin. The editor offers a one-line exception.](docs/workflow.png)

### Try the editor

Run `python -B start.py` in this directory with Python 3.11+ and a recent Edge or Chrome. The editor uses only the standard library and opens a free port on 127.0.0.1. On Windows you can also run [打开别切.cmd](打开别切.cmd). Use `--no-open` to print the local address without launching a browser.

1. Click the film title and choose **搬走那天** (moving day). Select cue 2 and click the penguin on the left. The preview shows the original and proposed shots for cue 5.
2. Choose **第 5 句照旧** (keep 5 unchanged), then **用一条规则** (use a single rule). **撤销** undoes the change.
3. For your own footage choose **导入素材** (import). To change cameras mid-sentence, use **导出 → 一句里换镜**. Save the timeline before closing that dialog. End the local session through **… → 关闭本机剪辑室**.

### Work from captions only

This CLI requires no video, server or database. Run the fictional locker example in a fresh directory under the project.

```sh
python -B cut.py examples/locker.srt --teach 2=L --duration-ms 15000 --out try1
```

Both strategies report `also_changes: [5]` in `try1/review.json`. To teach one choice, protect the second reply and insert a cut 1,450 ms into cue 4, run the first line below. The second applies the reusable lesson to the next script.

```sh
python -B cut.py examples/locker.srt --teach 2=L --hold 5=R --switch 4=1450:L:R --engine simple --duration-ms 15000 --out try2
python -B cut.py examples/later.srt --style try2/next.style.json --out next
```

- Use a [UTF-8 SRT](examples/locker.srt). Prefix each cue with `[L]` or `[R]` according to screen position. Use `W` for the wide camera in a shot choice. Up to 600 non-overlapping cues and 10 minutes. Pass the actual video duration in milliseconds if it extends beyond the captions.
- `--teach` transfers. `--hold` and `--switch` affect this edit only. The first switch in `try2/selected.cuts.json` is at 7,350 ms. Times are in milliseconds with an exclusive end. The file works in Cue Glance. Check duration and camera sides manually because the cut list carries no source hash.
- For an optional 720p render, run `python -B conform.py original.mp4 try2/selected.cuts.json edited.mp4` using the corresponding source and a local FFmpeg 7.1 with libx264 and AAC. Browser MP4 output depends on WebCodecs and codec support. All included cartoons, scripts and captions are original and fictional.

### Agent use and privacy

Follow [SKILL.md](SKILL.md). Preview affected cues before saving a reusable lesson. These [rules](director.py) use timing, speaker position and subtitle features. They cannot see expressions or determine intent. Exit 2 indicates a rejected CLI input or output.

The browser keeps video on the device and sends captions only to the local process. Its SQLite file `data/room.sqlite` retains choices, book titles and derived features. Use `--db` with a separate path for each editor. Keep databases, media and output files out of the shared source.

## Verify locally

```sh
python -B -m unittest -q
```
