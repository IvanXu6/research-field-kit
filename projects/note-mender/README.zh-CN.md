# 留哪份 · 图归原处

[English](README.md) · [Agent 用法](SKILL.md) · Node.js 20.19+ · npm 9+ · MIT

同步后多出一份旧稿，里面有潮位图和西门路线图。新稿把观鸟记录移到了后半篇，入口也改成了东门。**把潮位图补回去，西门图留在旧稿，两篇原文都保留。**

![左边是旧稿的潮位图，右边是新稿第 13、15 行之间的候选位置。可以放回、跳过或另选位置。](docs/placement.png)

## 先试这两篇稿件

在本机用 Chrome 或 Edge 打开 [index.html](index.html)，不装依赖就能比较笔记。第一组选“把两版交给补图”，下载 `note-pair.json`。

补图和命令行复核需要在本项目目录安装 [markdown-it 15.2.2](THIRD_PARTY.md) 及其锁定依赖。首次安装需联网或已有缓存，随后可以离线使用。

```sh
npm ci --ignore-scripts --no-audit --no-fund
```

1. 打开 [repair.html](repair.html)，点 **打开我的稿件 → 读取两版对照文件**。选刚才的文件，点 **查找插图**。
2. 退潮觅食和飞回红树林之间正好能放回潮位图。点旧图文件名，选 `examples/tide.png`，确认 **使用这张图 → 放在这里**。
3. 西门图两侧也有完全匹配的句子。点 **新稿**，往下多读一句，就会看到入口已改到东门。返回后点 **跳过**，预览并下载 ZIP。中途离开可用 **处理进度** 保存和恢复。

## 用命令行复现

每个 `--out` 都要指向新目录，父目录应已存在。

```sh
node mend.cjs review "examples/vault/bay - copy.md" examples/vault/bay.md --vault examples/vault --out plan
```

打开 `plan/review.txt` 或 `plan/plan.json`。两张图都有位置建议，第一张的第一个位置 `F1:1` 对应新稿的**第 13、15 行之间**。这个例子选第一张，跳过第二张。

```sh
node mend.cjs apply "examples/vault/bay - copy.md" examples/vault/bay.md plan/plan.json --place F1:1 --skip F2 --asset F1=examples/tide.png --out fixed
```

预期 `inserted=1`、`skipped=1`、`held=0`。查看 `fixed/repaired.md`、`fixed/figures-restored/01-tide.png` 和 `fixed/receipt.json`。回执记录原文和副本的文件指纹。样例保留 Wiki 图片语法，需要支持这种语法的阅读器显示图片。

## 换成自己的资料

- `review 旧稿.md 新稿.md` 默认保留第二篇。获准读取整个共同目录时加 `--vault 目录`，在 `review.json` 检查入链、同名歧义、链接去向和跳过项。只读两篇时，其他链接的去向会标为 `unverified`。
- `apply` 只执行明确选择。`--place F1:1` 确认候选，`--skip F2` 明确跳过，没决定的保留为 `hold`。用 `--asset F1=photo.png` 给出图片，改名后可加 `--original F1=old.png` 要求字节相同。只要链接时明确加 `--links-only`。其他相对链接仍用原文，移动副本后需核对。
- 输入或计划变化、两图落到同一处、原图字节不符、目录已存在时以 **2** 退出。原稿有改动就重新生成计划。成功为 **0**，返回 JSON。磁盘写入失败可能留下不完整的新目录，请先检查回执。

### 文字一样，链接指向哪里

```sh
node mend.cjs scan examples/vault --out groups
node mend.cjs review examples/vault/east/guide.md examples/vault/west/guide.md --vault examples/vault --out schedules
node mend.cjs scan examples/recordings --pair-key record_id --out recordings
```

第一条无需 npm 依赖。在 `groups/groups.json` 可以看到 9 篇笔记组成 4 组，另有 1 处同名歧义。

第二条比较两篇文字相同的借阅说明。它们链接到的轮值表写着不同的关门时间。`schedules/review.json` 里的 `oldOnlyLines` 为 0，`changedLinks[0].comparison` 为 `differentSection`。这两篇都值得留。

第三条按共同页首字段找出改名又改写的两篇记录。在 `recordings/groups.json` 的 `fieldPairs.pairs` 中，只有 `jetty.md` 写了 `photo/sign.png`。只读前 200 行中唯一的顶层单行字段，跨目录或同值超过两篇时保留待定。编号相同也可能是刻意保留的版本。

## 使用边界与隐私

处理可信的 UTF-8 Markdown。支持独占一行的本地 Markdown 图片和常见 Wiki 图片。行内图片、远程地址、HTML、复杂列表、表格和插件自定义链接请人工核对。上下文吻合也可能是作者有意删图，是否仍适用由读者决定。

目录最多 6,000 篇、单篇 1 MiB、合计 48 MiB。直接比较每稿最多 4 MiB、3.5 万行、130 万个 UTF-16 单元。命令行最多 100 张旧图、3 万个位置组合。图片单张 20 MiB，导出合计 80 MiB。

程序不会按正文路径自动取图。对照和进度文件是明文，可能含两稿全文、图片及其元数据。Agent 请读 [SKILL.md](SKILL.md)，只访问获准资料，每个位置都要由人确认。

```sh
node --test tests/mend.test.cjs
node scripts/build.cjs
```

13 组测试覆盖重复段落、改名图片、输入变动和 ZIP 导出。库接口见 [vault.cjs](src/vault.cjs) 的 `scan/compare` 与 [mend.cjs](src/mend.cjs) 的 `plan/render`。中文和英文保留相邻原句时都可先用文字版。[可选中文模型与来源](THIRD_PARTY.md) · [MIT 许可](LICENSE)
