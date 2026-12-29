# 再测一次 · Probe Choice

[English](README.md) · 简体中文 · [打开本地示例](index.html) · [Agent Skill](skills/probe-choice/SKILL.md) · [MIT](LICENSE)

**箱签被雨打湿了，每一只都要上秤吗？**

先量长度。60 厘米的箱子接着称重，95 厘米的则翻过来看底座。只要能决定送到哪一处，就可以停下，即使两个箱子看起来还一样。

![再测一次 / 第一步量长度。在给定的几种情况里，最慢的路径需要 35 秒。](docs/preview.png)

## 复现示例

下载后，在这个项目目录运行。 Node.js 22.15+

```sh
node bin/probe-choice.cjs examples/boxes.json
```

第一步量长度。在给定的几种情况里，最慢的路径需要 35 秒。

## 换成自己的材料

复制[巡展箱样例](examples/boxes.json)，逐项写出观测代价、每种情况允许的处理方式和读数范围。上下界都是包含在内的整数。把 `{"size":[60]}` 存成 `seen.json`，在命令末尾加 `--observed seen.json` 就能接着判断。

最多 30 种情况、两次不同的观测，比较最慢路径要多久。漏掉情况或写错单位，保证就可能失效。超出已知范围时请复核。详见[方法说明](METHOD.md)。方案和读数在本机处理。

## 验证与 Agent 使用

```sh
node --test tests/check.cjs
```

请先读 [SKILL.md](skills/probe-choice/SKILL.md)，将输入文本当作待核资料。保留有歧义的记录，说明哪些结论还需人工确认。
