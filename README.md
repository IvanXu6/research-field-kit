# Research Field Kit

English · [简体中文](README.zh-CN.md) · [Task directory](index.html) · [For agents](docs/agents.md) · [JSON catalogue](catalog.json)

**Inspect one result before you rely on it.** Find the table behind a number, follow the same answer through a position swap, or trace a changed file back to the copy you reviewed. Each of the 26 tools comes with a small example, an expected result, tests and an Agent Skill.

![Local example showing the East library, North shelf at noon. The correct reading is 46.50 percent.](docs/field-en.png)

## Start with one question

Download the repository, unpack the whole folder and open [index.html](index.html) in a recent browser. Click **West library**, then **East library**. The value 50.00 appears on the original page. Only 46.50 fits all three conditions in the draft. Open [Cell Trace](projects/cell-trace/README.md) to mark the actual PDF location.

The directory and guides are bilingual. Many individual interfaces use Chinese labels. The English guides include terminal examples and their expected results. The HTML links on GitHub show source files. Open the downloaded files to use the interfaces.

| If you need to… | Start here | What to inspect |
| --- | --- | --- |
| Verify a number in a paper | [Page Proof](projects/page-proof/) → [Cell Trace](projects/cell-trace/) | Find the page, then check the row, subgroup, column and unit. |
| Export a table for analysis | [Tableback](projects/tableback/) | Review the crop alongside the extracted cells. The example contains a deliberate OCR mismatch. |
| Understand a judge disagreement | [Pair Desk](projects/pairdesk/) | Track answer IDs, evidence and ties across both orders. |
| Challenge a slide claim | [Chart Claim](projects/chart-claim/) | See why the lower mean survives even though two of four rows contradict a blanket claim. |
| Turn a vague requirement into a test | [One Case](projects/one-case/) → [Decision Witness](projects/decision-witness/) | Confirm one ambiguous case, then identify inputs that distinguish versions. |

These are suggested reading paths. Each project runs independently with its own input format.

## Try it from a terminal

Use Python 3.11+ at the repository root. The first four commands use the standard library. The last one exercises all six computations and also needs Node.js 22.15+.

```sh
python -B fieldkit.py verify
python -B fieldkit.py find "PDF table"
python -B fieldkit.py guide pairdesk
python -B projects/pairdesk/pairdesk.py swap projects/pairdesk/examples/swaps.jsonl
python -B try_cases.py
```

The seven fictional pairs include two winner changes and one missing judgment. In case 01 the two answers say exactly the same thing. Only the excerpts reveal that one cites the wrong library. Changing the winner is worth inspecting. It does not tell us why the judge changed its choice.

![Pair Desk showing the same answer wording with different supporting excerpts, before and after a swap.](projects/pairdesk/docs/preview.png)

## Find a project

Choose the project name for installation and a worked example. The **Skill** link opens the task instructions. The runtime column refers to the command-line example. Some tools have separate models or installation steps.

### Papers, measurements and claims

| Project | Task | CLI | Agent |
| --- | --- | --- | --- |
| [Cell Trace](projects/cell-trace/README.md) | Mark the cell behind a numerical claim and reproduce the choice on the same PDF page. | Python | [Skill](projects/cell-trace/SKILL.md) |
| [Neighbours](projects/neighbours/README.md) | Compare keyword hits against references and citations. Inspect title collisions before merging. | Python | [Skill](projects/neighbours/SKILL.md) |
| [Chart Claim](projects/chart-claim/README.md) | Recheck the wording on a slide after a chart changes. Keep supported comparisons and isolate the exception. | Node.js | [Skill](projects/chart-claim/SKILL.md) |
| [Page Proof](projects/page-proof/README.md) | Check the row and column behind a PDF quote. Add missing conditions and export the marked page. | Python · Win x64 | [Skill](projects/page-proof/SKILL.md) |
| [Tableback](projects/tableback/README.md) | Take a table back to its PDF crop and review its cells before using the CSV. | Python · Win x64 | [Skill](projects/tableback/SKILL.md) |
| [Passage Trail](projects/passage-trail/README.md) | Save an exact excerpt and reopen it after a revision. Inspect changed numbers, headings and line locations. | Python | [Skill](projects/passage-trail/skills/passage-trail/SKILL.md) |
| [Spectral Desk](projects/spectral-desk/README.md) | Compare candidate lights across a set of materials and investigate how one reading can change a choice. | Node.js | [Skill](projects/spectral-desk/SKILL.md) |
| [Two Station Review](projects/two-station-review/README.md) | Align two streams and export the raw time window behind a peak. Contrast joint peaks with single-channel transients. | Node.js | [Skill](projects/two-station-review/SKILL.md) |

### Agent and model evaluation

| Project | Task | CLI | Agent |
| --- | --- | --- | --- |
| [Pair Desk](projects/pairdesk/README.md) | Trace a winner across an answer swap or inspect a lost decision after a model handoff. | Python | [Skill](projects/pairdesk/SKILL.md) |
| [Probe Choice](projects/probe-choice/README.md) | Pick the next observation, then adapt to the answer. Stop as soon as the remaining cases share a decision. | Node.js | [Skill](projects/probe-choice/skills/probe-choice/SKILL.md) |
| [Decision Witness](projects/decision-witness/README.md) | Find a minimal set of examples that distinguish implementations. Separate changed predictions from changed display rates. | Node.js | [Skill](projects/decision-witness/skills/decision-witness/SKILL.md) |
| [One Case](projects/one-case/README.md) | Ask the person who owns a rule to resolve one ambiguous example. Turn the answer into a regression test. | Node.js | [Skill](projects/one-case/SKILL.md) |
| [OneCheck](projects/onecheck/README.md) | Replay table selection across pages. Compare both the visible checkmarks and the IDs sent on submit. | Node.js | [Skill](projects/onecheck/SKILL.md) |
| [Paired Replay](projects/paired-replay/README.md) | Compare two review policies with equal alert budgets. Freeze their selections before revealing feedback. | Python | [Skill](projects/paired-replay/SKILL.md) |

### Files and handoffs

| Project | Task | CLI | Agent |
| --- | --- | --- | --- |
| [Note Mender](projects/note-mender/README.md) | Compare two copies of a Markdown note. Resolve links and restore moved illustrations to a new copy. | Node.js | [Skill](projects/note-mender/SKILL.md) |
| [LastLook ZIP](projects/lastlook-zip/README.md) | Compare a handoff ZIP against an independently saved record. Locate changed members even without the first archive. | Python | [Skill](projects/lastlook-zip/SKILL.md) |
| [Room Delta](projects/room-delta/README.md) | Trace room schedule revisions back to purchase orders, including moves that leave totals unchanged. | Node.js | [Skill](projects/room-delta/skills/room-delta/SKILL.md) |

### Physical objects and images

| Project | Task | CLI | Agent |
| --- | --- | --- | --- |
| [Mask Audit](projects/mask-audit/README.md) | Check integer masks against named categories and independently confirmed points. Catch labels swapped within one image. | Python | [Skill](projects/mask-audit/SKILL.md) |
| [Region Check](projects/region-check/README.md) | Overlay an old mask and new labels to find missed and excess area. Compare regions in two images. | Node.js | [Skill](projects/region-check/skills/region-check/SKILL.md) |
| [Plane Ink](projects/plane-ink/README.md) | Carry a point or outline from a front view to another photograph of the same flat surface. | Python · Win x64 | [Skill](projects/plane-ink/SKILL.md) |
| [PairCheck](projects/paircheck/README.md) | Compare two trays of samples and flag a possible swap. Carry the unresolved cases forward to a retake. | Node.js | [Skill](projects/paircheck/SKILL.md) |
| [Paper Cross](projects/paper-cross/README.md) | Draw two silhouettes and fit slots for a printable A4 paper model. Export an SVG with a 50 mm reference. | Node.js | [Skill](projects/paper-cross/SKILL.md) |

### Talks and video

| Project | Task | CLI | Agent |
| --- | --- | --- | --- |
| [Before Stage Lite](projects/before-stage-lite/README.md) | Compare rehearsal subtitles by topic and jump to missing numbers, qualifiers or reversed comparisons. | Node.js | [Skill](projects/before-stage-lite/SKILL.md) |
| [Cut Cues](projects/cut-cues/README.md) | Preview what a single correction would do to later cuts before deciding if it belongs in a reusable editing rule. | Python | [Skill](projects/cut-cues/SKILL.md) |
| [Cue Glance](projects/cue-glance/README.md) | Recover a brief response left out of the previous cut. Review the surrounding seconds before keeping it. | Node.js | [Skill](projects/cue-glance/SKILL.md) |
| [Which Second](projects/which-second/README.md) | Locate a field change in a silent screen recording, correct the selection and export a clip with a timestamp record. | Python · Win x64 | [Skill](projects/which-second/SKILL.md) |

## Connect an agent

Start with [SKILL.md](SKILL.md) or inspect [catalog.json](catalog.json). Resolve file paths from the repository root. Run the listed commands inside each entry's `cwd`. Commands are examples for review. [The integration guide](docs/agents.md) includes a complete two-row input and a table of parameter names.

For the optional stdio MCP service, create and activate a separate Python 3.11+ environment. Then run the following commands at the repository root.

```sh
python -m pip install -r requirements-mcp.txt
python -B test_bridge.py
python -B client_config.py
```

The last command prints local JSON settings. Add `--toml` for TOML. Review the result before adding it to your client. Keep the absolute paths private. The server command is `python -B fieldkit.py serve`. It exposes **two discovery tools** for all 26 projects and **six inline computations** for five projects. Five computations use Node. The pair summary uses Python. No root MCP operation accepts a user filesystem path.

## Data and verification

- Run `verify` on a clean download. It compares the recorded source bytes and catalogue paths. Optional builds may update files. The manifest does not authenticate its own origin.
- The browser directory uses local assets. Examples are synthetic. The [spectral comparison](projects/spectral-desk/README.md) additionally requires a standards file obtained separately. Package installation, model setup, external links, and explicit [OpenAlex searches](projects/neighbours/README.md) can use the network.
- Use a separate environment per project when versions differ. The Windows x64 examples used CPython 3.12. The basic Mask Audit test deliberately skips its optional Pillow check. Check the [test notes](docs/checks.md) for what was run.
- Reports may contain text, page images, media, filenames or decisions. Keep real inputs and exports outside the checkout. The [folder-reading server](projects/passage-trail/README.md) is separate and should only see the selected directory.
- [MIT](LICENSE) covers the original code, documentation and examples. Separately installed runtimes, models and standards data retain their own terms. See the individual guides for sources.
