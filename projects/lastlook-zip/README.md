# LastLook ZIP

English · [简体中文](README.zh-CN.md) · [Agent Skill](SKILL.md) · [MIT](LICENSE) · 0.1.0

A teammate will send a ZIP you reviewed earlier. The filename and size match. **Did the rule inside change?** If you can send the original, use it. Otherwise, keep a small record independently and check the file at handoff.

Open [index.html](index.html) locally in recent Edge or Chrome. Choose **试一个换错版本的例子** (try a swap), then **换成同名文件** (switch versions). The fictional queue sends a 35-minute wait to a person under the original 20-minute rule. The 90-minute version keeps it with the bot. Both internal manifests pass.

![At 35 minutes one version routes to a person and the other to a bot despite two valid internal manifests.](docs/workflow.png)

### See the actual difference

Run from this directory using Python 3.11+ and the standard library. The first command creates three tiny ZIPs from [authored text](fixtures.py) in a new folder. No archive is distributed with the source.

```sh
python -B fixtures.py --samples-only sample
python -B lastlook.py compare sample/swapped/handoff.zip --base sample/reviewed/handoff.zip --out files.json --html review.html
```

Open `review.html`. Two files changed, `policy.json` and its checksum list. `files.json` reports `byte_match=false`. A successful `compare` means the comparison ran. The person responsible still decides whether to accept the new rule.

### Keep a separate record

Run `record` only against the file a person actually reviewed. Keep the JSON somewhere the repackaging process cannot change. Run each line separately. The last two checks deliberately return 1.

```sh
python -B lastlook.py record sample/reviewed/handoff.zip --inventory --out kept.json
python -B lastlook.py check sample/reviewed/handoff.zip --ref kept.json
python -B lastlook.py check sample/swapped/handoff.zip --ref kept.json
python -B lastlook.py check sample/repacked/handoff.zip --ref kept.json
```

| Check result | Meaning |
| --- | --- |
| 0 · `same_version` | Same bytes at the time of the check |
| 1 · `different_version` | The ZIP changed. An inventory can locate affected files |
| 1 · `same_files_different_zip` | Same member contents. In this example only the packing date differs |
| 1 · `manifest_error` | The internal checksum list fails |
| 2 | Invalid input, unsupported format or output already exists |

The browser compares size and SHA-256 only. The CLI reads Store or Deflate ZIPs in memory without extracting them. Up to 32 MiB per ZIP, 64 MiB expanded, 512 entries. A root `SHA256SUMS.txt`, if present, must cover every other file. Use `--scope` with `compare` to check expected paths, for example `{"changed":["policy.json","SHA256SUMS.txt"]}`.

### Agent use and privacy

[SKILL.md](SKILL.md) explains how to compare without executing, submitting or approving files. Never create a new baseline from the incoming file to make a failed check pass. A record carries no reviewer signature. Replacing both the record and the file defeats this check. Omit `--inventory` to keep member names out of the record. HTML previews may include original text. Keep them local.

## Verify locally

```sh
python -B -m unittest -q
```
