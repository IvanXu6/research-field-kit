# Paired Replay

English · [简体中文](README.zh-CN.md) · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

If a team can review four alerts a day, which issues would each method catch? Freeze two equal-sized lists, then compare them against the same later feedback. In the [fictional event report](examples/report.html) both methods catch **2 of 4**. Only A finds the poster date. Only B finds the inaccessible entrance.

![An equal four-alert budget produces two correct tags per method. The table below shows which decisions differ.](docs/workflow.png)

### Run the two steps

Run these in order from this directory with Python 3.11+ and the standard library. No model or account is needed. Open `result/report.html` in a browser.

```sh
python -B replay.py freeze examples/predictions.csv --budget 4 --out locked
python -B replay.py score examples/predictions.csv --plan locked/plan.json --feedback examples/feedback.csv --out result
```

The two lists share two slots. There is one shared hit and one unique hit on each side. Method B used two slots on cases with no reported correction. Method A used one slot on a case with unclear feedback. The HTML report is in Chinese. Use `report.json` or `decisions.csv` for machine-readable results.

### Replay your own decisions

1. Pick a case unit, a feedback window, a shared vocabulary and a budget **before reading feedback**. Give both methods the same cases. Follow [predictions.csv](examples/predictions.csv). Scores 1–3 each require one issue tag. Use 0 with an empty tag for no alert. Ties use input row order. Both sides need enough positive scores.
2. Run `freeze`. Keep the original prediction bytes and store the printed plan digest independently. Give the evaluator only the blind `locked/feedback.csv` and the case evidence.
3. Label every ID once as in [feedback.csv](examples/feedback.csv). Use `corrected` with the observed tag or several separated by `|`. Use `quiet` for no observed correction and `unclear` for absent or ambiguous evidence. Leave the tag empty for both.
4. Run `score` against the filled file. Pass `--pin` with the saved digest if available. Use new output directories. Exit 2 signals an input or output problem.

Use UTF-8 CSV with the exact headers, at most 5,000 cases and 10 MiB per file. Keep tags and IDs to 80 characters, starting with a letter, digit or underscore. Spaces, dots and hyphens are allowed inside.

### Agent use and limits

[SKILL.md](SKILL.md) keeps ranking separate from feedback. Use random IDs and generic issue tags. Never pass raw conversations. The report contains every ID and its tags. Keep it local.

A hit requires a selected alert and an exact tag match. Unclear feedback still consumes a slot. Silence does not prove correctness. See `tie` for sensitivity to row order. Fixed budgets and repeated cases can make the pairs dependent. Treat the paired counts and exact test as descriptive. This replay cannot establish hours saved or improvement in live use.

## Verify locally

```sh
python -B -m unittest -q
```
