---
name: region-check
description: Compare a binary reference mask with an integer label PNG after an annotation migration, detect missing labels and excess pixels, and explain coverage versus IoU. Use for aligned grayscale PNG masks, defect relabeling reviews and segmentation regression checks.
---

# 核对旧标记落到了哪个编号

1. 在项目根目录运行 `node bin/region-check.cjs --help`。从当前 Skill 可用 `../../bin/region-check.cjs` 定位命令。需要 Node 22.15 或更新版本。独立复制 Skill 时同时保留仓库，或指向已安装的 `region-check` 命令。
2. 先核实两张标记同图、同方向、同裁切，旧图为二值，新图为原始编号。若只有彩色预览，先取得原始灰度 PNG。对第一个输入里的所有非零点，工具只接受一个非零值。
3. 运行 `node bin/region-check.cjs OLD.png NEW.png`。有明确目标编号才附 `--id N`。只使用任务已给的验收门槛。需要图示时打开 `index.html#layers`，可另加原图。
4. 反馈目标编号、原面积、交集、旧图独有、新图独有、覆盖率与交并比。解释一处最值得人工看的位置。退出码 2 表示留给人复核，1 表示无有效结果。分母为零不填 0。
5. 对照类别表再考虑改名。保留原件，未经指示不要写回、改号或外传。
