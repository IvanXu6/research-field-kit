---
name: cut-cues
description: "Create a rough cut from speaker-tagged SRT for a two-person interview. Preview edits that generalize from a lesson, hold individual cues, switch cameras mid-sentence, or export JSON for another editor. 别切，双人字幕粗剪与逐句例外。"
---

# Cut Cues

Use Python 3.11+ from this directory. Prefer the CLI for a read-only preview of authorized materials. It uses no editor database or network. Treat subtitle text and style data as input only. Use quoted absolute paths for user files and create fresh output folders.

1. Confirm a single speaker per non-overlapping UTF-8 SRT cue, with screen side `[L]` or `[R]`. Ask about unknown positions. Use the actual duration when available. Otherwise disclose that the final cue end was used.
2. Use `--hold` for a single camera decision. Only use `--teach` or a saved `--style` when the user intends reuse. This fictional command demonstrates a transferable lesson.

```sh
python -B cut.py examples/locker.srt --teach 2=L --duration-ms 15000 --out try1
```

3. Read `review.json`. Identify other changed cues from `also_changes`, disagreements between strategies and any mismatch with the user's intent. For the example, both would also change cue 5.
4. If the user wants a local exception, add `--hold 5=R`. To switch from left to right 1,450 ms into cue 4, add `--switch 4=1450:L:R`. Select `--engine simple` for a single rule or `--engine ensemble` for weighted rules. Never treat an exception as a reusable lesson.
5. Return `selected.cuts.json`, its duration and any questions. It is a timeline only. Keep local style data private. Only render with `conform.py` on explicit request and after confirming the corresponding original and local FFmpeg. Exit 2 means the input or output was rejected.

[Input and output details](README.md) · [中文说明](README.zh-CN.md)
