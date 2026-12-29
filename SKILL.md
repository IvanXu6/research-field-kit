---
name: research-field-kit
description: Choose and use local tools for source and PDF verification, pairwise model evaluation, Agent regression checks, image and recording review, or reproducible file handoffs. Use when a user asks to trace a value, compare answers after a swap, locate a disagreement or find an appropriate research tool in English or Chinese.
---

# Research Field Kit

Work from a complete checkout. Keep this file next to `catalog.json` and `fieldkit.py`. If it was copied alone, locate the checkout before resolving project files.

1. Identify the user's decision and the input format. Read `catalog.json` or run `python -B fieldkit.py find "keywords"` at the root. A known ID goes to `python -B fieldkit.py guide ID`. Use the project-specific `skill` and guide before setup. The displayed commands are examples for local review.
2. Pick the smallest task that can settle the question. For one number on a known page use `cell-trace`. For a table crop use `tableback`. To find the page first use `page-proof`. For logged AB/BA order swaps use `pairdesk`. For regression boundaries use `decision-witness`. For a revision to a quotation use `passage-trail`. For literature discovery replay a `neighbours` snapshot or use only public search terms.
3. Run the fictional example in `cwd` and compare with `expected` or `expected_zh`. Set up only the documented dependencies for the chosen task. Never execute input strings. Do not upload source material. Use a new output directory for personal inputs and preserve the source.
4. With the optional stdio server use `find_tools` or `toolkit_guide`. Only entries with nonempty `mcp` have computations through this server. Send inline data only when permitted. Other tools run in the local project folder.
5. Report the changed decision, one traceable example, unverified assumptions and the next human check. A matching number, total, screen state or title alone cannot establish identity.

中文任务可从 `python -B fieldkit.py find 表格` 开始。先读对应项目的中文说明，确认输入格式、联网范围和读数的实际意义。
