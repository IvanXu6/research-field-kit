# Cue Glance

English · [简体中文](README.zh-CN.md) · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

Find the one-second reply your current edit cuts away from. Two replies in the [fictional subtitles](examples/moving.srt) are the same word. The second is when the fox starts to cry. Keep just that close-up, then return to the camera the original edit would have used.

Open [index.html](index.html) locally in a current Edge or Chrome. Choose **试剪第二声“嗯”** (try the second reply). Toggle **原剪法** (original) and **试剪** (preview). Use **保留特写** (keep) and **导出** (export). The 22-second illustrated sample is silent and needs no server, account or model.

![The second short reply is selected at 9.375 seconds. Previewing the right-hand shot reveals a tear.](docs/workflow.png)

### Find, then decide

Run from this directory with Node.js 22+, no npm packages. The first command writes a draft only.

```sh
node glance.mjs find --video examples/moving.mp4 --subs examples/moving.srt --base examples/left.cuts.json --hidden --out review
```

The caption midpoints are 3,025 and 9,375 ms. Inspect `review/listen.txt` or open `review/review.yuguang.json` and the original MP4 together in the page. To keep just the second reaction on the right, run this command.

```sh
node glance.mjs pick --video examples/moving.mp4 --draft review/review.yuguang.json --take m2=8680:10210:R --out final
```

The result is a five-shot `final/edit.cuts.json`, an SRT marker track and a reusable draft. The right close-up runs from 8,680 ms to just before 10,210 ms. Outside that interval the original timeline is preserved. Use `--drop m2` on the new draft to remove it. Write to a new directory each time. Invalid input returns 2.

### Bring a two-person interview

- For the CLI use a non-fragmented, landscape H.264 MP4, optionally with AAC, 1.5 seconds to 10 minutes and up to 256 MiB. Place one speaker on each side. Supply UTF-8 SRT or VTT. Prefix cues with `[L]` or `[R]`. A short cue lasts at most one second.
- `--hidden` checks whether the labeled side was off camera at the cue midpoint. It requires an existing shot plan such as [left.cuts.json](examples/left.cuts.json). Without one, omit both `--base` and `--hidden`. Check guessed sides manually. The CLI does not interpret facial expressions.
- Browser MP4 export depends on codec support. Optional rendering with Python 3.11+ and FFmpeg 7.1 with libx264 and AAC uses `python -B conform.py examples/moving.mp4 final/edit.cuts.json movie.mp4`.
- Optional head-motion search uses a separate local build. Run `python -B build.py --download --out vision.html` only if you want the [two pinned third-party assets](SOURCES.md). It requires Python 3.11+ and internet access once. Motion can reflect reading notes or speaking. It cannot establish agreement.

### Agent use and privacy

[SKILL.md](SKILL.md) separates finding a candidate from accepting a cut. Keep media and transcripts local. Drafts contain a video digest and shot choices. Plain shot plans have no source digest, so check duration and camera positions. The default page includes only [original illustrations and code](SOURCES.md). No model or dependency downloads occur when it opens.

## Verify locally

```sh
node --test test-glance.mjs
```
