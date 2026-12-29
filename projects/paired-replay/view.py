"""No scripts or network access. The only dynamic labels are escaped."""
from html import escape


LABELS = {"hit":"说准", "other":"说错问题", "quiet":"未见纠正", "unclear":"无法判定",
          "silent":"没报", "outside":"未入选", "corrected":"有纠正"}
COLORS = ["#086550", "#bd573c", "#ac8844", "#7a7e91"]


def method(name, stats):
    keys = ("hit", "other", "quiet", "unclear")
    bars = "".join(f'<i style="width:{100*stats[k]/stats["alerts"]:.4f}%;background:{c}"></i>'
                   for c, k in zip(COLORS, keys))
    text = "".join(f'<li><i style="background:{c}"></i>{LABELS[k]} <b>{stats[k]}</b></li>'
                   for c, k in zip(COLORS, keys))
    return f'''<section><h2>方法 {name}<b>说准 {stats["hit"]} / {stats["alerts"]}</b></h2>
    <div class="bar" aria-hidden="true">{bars}</div><ul>{text}</ul></section>'''


def case(row):
    def show(side):
        label = row[side+"_status"]
        return f'<td class="{label}"><b>{LABELS[label]}</b><span>{escape(row[side+"_issue"])}</span></td>'
    return f'''<tr><th scope="row">{escape(row["id"])}</th>{show("a")}{show("b")}
    <td>{LABELS[row["outcome"]]}<span>{escape(row["actual"].replace("|","、"))}</span></td></tr>'''


def table(rows):
    return '''<table><thead><tr><th>编号</th><th>方法 A</th><th>方法 B</th>
    <th>下一次反馈</th></tr></thead><tbody>'''+"".join(map(case,rows))+"</tbody></table>"


def tie(name, stats):
    t = stats["tie"]
    return f'{name} 的末档有 {t["tied"]} 条同分，选 {t["slots"]} 条。换个顺序，命中数可在 {t["min_hits"]} 到 {t["max_hits"]} 之间。'


def render(report, rows):
    a, b = (report["methods"][k] for k in "ab")
    d = b["hit"]-a["hit"]
    title = f'各提醒 {a["alerts"]} 次，'
    if d:
        title += f'{"B" if d>0 else "A"} 多说准 {abs(d)} 次'
    else:
        title += f'两边都说准 {a["hit"]} 次'
    discordant = [r for r in rows if (r["a_status"]=="hit") != (r["b_status"]=="hit")]
    part = table(discordant) if discordant else '<p>两边命中的记录完全相同。</p>'
    pair = report["hit_pairs"]
    groups = report["outcomes"]
    checked = "核对了指定的计划摘要。" if report["checked_external_pin"] else "未提供独立保存的计划摘要。"
    return f'''<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>{title} · 提醒回放</title>
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#f6f5ee;color:#19322c;font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif}}
main{{max-width:930px;margin:auto;padding:54px 28px 70px}}header{{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #b8c7bd;padding-bottom:14px}}
header b{{display:flex;align-items:center;gap:9px}}header b::before{{content:"";display:inline-block;background:#086550;box-shadow:5px -4px #bbcc92;width:12px;height:18px;margin-right:4px}}
header span,small{{font-size:13px;color:#465e55}}h1{{font-size:clamp(26px,4.4vw,43px);letter-spacing:-.04em;line-height:1.33;margin:34px 0 12px}}
p{{margin:8px 0 11px;color:#445950}}.pair{{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:26px 0 24px}}
section{{background:white;padding:20px;border:1px solid #d3ddd3;border-radius:17px}}h2{{font-size:19px;line-height:1.4;margin:32px 0 12px}}
section h2{{display:flex;align-items:center;justify-content:space-between;margin:0 0 16px;font-size:17px}}
section h2 b{{font-size:17px;color:#086550}}.bar{{display:flex;border-radius:5px;overflow:hidden;height:15px}}
ul{{display:grid;grid-template-columns:1fr 1fr;gap:5px 18px;padding:0;margin:14px 0 0;list-style:none;font-size:14px}}
li{{display:flex;align-items:center;gap:6px}}li i{{width:9px;height:9px;border-radius:3px}}li b{{margin-left:auto}}
table{{border-collapse:collapse;table-layout:fixed;width:100%;font-size:14px}}th,td{{padding:11px 10px;text-align:left;overflow-wrap:anywhere;border-bottom:1px solid #d0dbd4;vertical-align:top}}
th:first-child{{width:16%}}thead{{background:#e2eade}}td span{{display:block;color:#465d54}}
.hit b{{color:#00664c}}.other b{{color:#a03e28}}.outside b,.silent b{{font-weight:400;color:#5d665f}}
details{{border-top:1px solid #b8c7bd;margin-top:24px;padding:15px 0 0}}summary{{cursor:pointer;font-weight:bold}}summary:focus-visible{{outline:3px solid #906435}}
footer{{margin-top:23px;overflow-wrap:anywhere}}code{{font:12px monospace}}
@media(max-width:670px){{main{{padding:25px 16px 45px}}.pair{{grid-template-columns:1fr}}section{{padding:15px}}td,th{{padding:9px 4px}}table{{font-size:13px}}p{{font-size:15px}}}}
</style></head><body><main>
<header><b>提醒回放</b><span>两种方法 · 同一批记录</span></header>
<h1>{title}</h1>
<p>两边共选中相同的 {report["same_slots"]} 条。{report["eligible"]} 条反馈中，有 {groups["corrected"]} 条纠正了原来的问题，{groups["quiet"]} 条没有提到纠正，{groups["unclear"]} 条无法判定。</p>
<div class="pair">{method("A",a)}{method("B",b)}</div>
<p>要说准，提醒得排进名单，问题还要和下一次反馈对得上。看不清反馈仍占一个名额。用户没提到纠正，也可能有问题没被发现。</p>
<h2>哪些问题只有一边说准了？</h2>
<p>只有 A 说准 {pair["a_only"]} 条，只有 B 说准 {pair["b_only"]} 条，两边都说准 {pair["both"]} 条。</p>
{part}
<details><summary>查看全部 {len(rows)} 条，包括没有入选的预测</summary>{table(rows)}</details>
<details><summary>如果同分时换个顺序呢？</summary>
<p>{tie("A",a)}</p><p>{tie("B",b)}</p>
<p>两边用同一份文件的原始行序打破平分。上面分别给出每一方的极端情况，两个极端未必能同时发生。结果只描述这批记录。</p></details>
<footer><small>{checked} 计划摘要 <code>{report["plan_sha256"]}</code></small></footer>
</main></body></html>'''

