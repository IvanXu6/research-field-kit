---
name: room-delta
description: Trace changes in a room schedule or bill of quantities to purchase orders using stable line IDs. Use for approved and revised CSVs when the reviewer needs to see moved rooms, offsetting quantity edits or missing rows before checking an order.
---

Run `room-delta approved.csv revised.csv` or `node bin/room-delta.cjs approved.csv revised.csv` at the project root.

1. Check that the rows cover the same scope. Confirm stable line IDs, the same count unit for an item, and one order per approved line. Keep leading zeros. Require the stated CSV fields in README.md. Do not infer identity from display names, row position or similar spelling.
2. Read `totals`, `orders` and `unassigned`. Give the reviewer the order number, line ID, room, and previous and revised counts for each change. Even when net change is zero, inspect the allocation to rooms. For mixed items, the net is intentionally null.
3. Separate an explicit zero from an absent line. Escalate a changed room, changed item or missing mapping for manual review. An unresolved line takes precedence at the order level. Still state any other confirmed quantity edits. Do not assign a new line to an existing order without evidence.
4. With `--check`, exit 1 means review is required, 2 means invalid input and 0 means the two tables agree on the compared fields. This tool reads data only. Never use its output as authority to modify a purchase order.
