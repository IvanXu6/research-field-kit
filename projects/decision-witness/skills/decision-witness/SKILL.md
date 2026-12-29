---
name: decision-witness
description: Pick the smallest set of inputs that distinguishes 2–7 observed software versions or compare a model's first choices with the answers users saw. Use with CSV behavior records, regression handoffs, answer withholding, and Agent release reviews.
---

Use `decision-witness` from this package, or `node bin/witness.cjs` at the repository root. Only load local CSV data. Do not run an unreviewed application to obtain predictions.

- For version columns, run `pick versions.csv`. The first column must be `input`, followed by 2–7 unique version names. Report the selected inputs and all pairs that remain tied on the supplied rows. If the user or a requirement identifies the approved output column, `test versions.csv --expect COLUMN` prints a Python test. Otherwise ask about the behavior that matters. Never infer correctness from majority vote or column order.
- For paired model evaluation use `audit predictions.csv`. The exact headings are `input,group,truth,before,show_before,after,show_after`. Require logged first choices even where they were hidden. Show flags are 0 or 1. Preserve grouped results and mistakes. Separate the net effect on rows where both first choices were correct from changes on the remaining rows. The latter combines changes in first choice and presentation.
- For an ambiguous layout check, agree on the geometry first. `alignment.js` checks a single rendered line of heading text over the total visible numeric extent and right alignment of values. Use after fonts load. State which viewports were checked and when decimal-point alignment would require a different test.
- Use one concrete changed input to explain the recommendation. Mark predictions from unverified labels as exploratory.
