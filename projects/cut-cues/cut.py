"""Turn speaker-labelled subtitles and camera examples into a portable edit list."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

import conform
import director
import studio

VERSION = "0.1.0"
DEFAULT_FRAME = {side: {"w": .56, "x": 0, "y": .394} for side in "LR"}
TAG = re.compile(r"^(?:\[(左|右|L|R)\]|【(左|右)】|(左|右|L|R)\s*[:：])\s*", re.I)


def read(path):
    if not path.is_file() or not 0 < path.stat().st_size <= 1_200_000:
        raise ValueError("请选择 1.2 MB 以内的字幕或剪法。")
    return path.read_bytes()


def ticks(stamp):
    m = re.fullmatch(r"(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{3})", stamp)
    if not m:
        raise ValueError("请使用 00:00:01,250 这样的时间。")
    h, minute, sec, ms = map(int, m.groups())
    return ((h*60+minute)*60+sec)*1000+ms


def parse(text):
    lines = []
    blocks = re.split(r"\n[ \t]*\n+", text.replace("\r\n","\n").replace("\r","\n").lstrip("\ufeff").strip())
    for index, block in enumerate(blocks, 1):
        parts = block.splitlines()
        if parts and parts[0].strip().isdigit():
            parts.pop(0)
        if len(parts)<2 or parts[0].count("-->")!=1:
            raise ValueError(f"第 {index} 条缺少 SRT 时间码或台词。")
        start, end = [ticks(t.strip()) for t in parts[0].split("-->")]
        sentence = " ".join(parts[1:]).strip()
        tag = TAG.match(sentence)
        if not tag:
            raise ValueError(f"第 {index} 条台词前写 [左] 或 [右]。")
        side = "L" if next(x for x in tag.groups() if x).upper() in ("左","L") else "R"
        words = sentence[tag.end():]
        moment = words.startswith(("[反应]","【反应】"))
        if moment:
            words = words[4:].strip()
        lines.append(dict(start=start,end=end,side=side,text=words,moment=moment))
    _, _, masks = studio.validate({"film":"srt", "lines":lines}, allow_srt=True)
    if lines[-1]["end"] > 600000:
        raise ValueError("请截取 10 分钟以内的片段。")
    return lines,masks


def assignments(values, n):
    result={}
    for op in values:
        match=re.fullmatch(r"([1-9]\d*)=([LRW])", op)
        if not match or int(match[1])>n or int(match[1])-1 in result:
            raise ValueError("镜头示例写成 2=L。编号从 1 开始，同一操作中每句只选一次。")
        result[int(match[1])-1]=match[2]
    return result


def switches(values, lines):
    result={}
    for op in values:
        m=re.fullmatch(r"([1-9]\d*)=([1-9]\d*):([LRW]):([LRW])", op)
        if not m or int(m[1])>len(lines) or m[3]==m[4] or int(m[1])-1 in result:
            raise ValueError("句内换镜写成 3=750:L:R。每句只能换一次，前后镜头要不同。")
        i=int(m[1])-1
        at=lines[i]["start"]+int(m[2])
        if at>=lines[i]["end"]:
            raise ValueError(f"第 {i+1} 句的切点须落在台词中间。")
        result[i]=(at, m[3], m[4])
    return result


def pictures(lines, shots, changes, duration):
    track=[]
    def add(at, shot):
        if not track or shot!=track[-1]["shot"]:
            if track:
                track[-1]["end_ms"]=at
            track.append({"shot":shot,"start_ms":at,"end_ms":duration})
    for i,(cue,shot) in enumerate(zip(lines, shots)):
        start = cue["start"] if i else 0
        if i in changes:
            at,left,right = changes[i]
            if start<cue["start"]:
                add(start,shot)
            add(cue["start"],left)
            add(at,right)
        else:
            add(start,shot)
    plan={"format":"bieqie.cuts.v1","duration_ms":duration,"canvas":[1280,720],
          "frame":DEFAULT_FRAME,"clips":track}
    conform.graph(plan)
    return plan


def decide(data, duration=None, style=None, engine=None, teach=(), hold=(), switch=()):
    lines, masks = parse(data.decode("utf-8-sig"))
    duration = lines[-1]["end"] if duration is None else duration
    if not lines[-1]["end"]<=duration<=600000:
        raise ValueError("片长不能短于字幕末尾或超过十分钟。请用整数毫秒。")
    saved=[] if style is None else studio.check_style(style)
    previous="simple" if style and style["format"]=="bieqie.style.v2" else "ensemble"
    mode=engine or previous
    if mode not in ("simple","ensemble"):
        raise ValueError("请使用 simple 或 ensemble。")
    lessons=assignments(teach,len(lines))
    locals_=assignments(hold,len(lines))
    edits=switches(switch,lines)
    if lessons.keys() & locals_.keys():
        raise ValueError("同一句请选示范或只改这句中的一种。")
    if len(saved)+len(lessons)+len(locals_)>studio.LIMIT:
        raise ValueError("一份剪法最多放 250 次选择。")
    proposed=list(saved)
    for is_lesson, decisions in [(True,lessons),(False,locals_)]:
        for i,cam in decisions.items():
            proposed.append({"uid":len(proposed)+1,"film":"srt","index":i,
                             "mask":masks[i],"shot":cam,"teach":is_lesson,"local":not is_lesson})
    before=studio.make_plan("srt",masks,saved,engine=previous)
    result=studio.make_plan("srt",masks,proposed,engine=mode)
    held=set(lessons)|set(locals_)
    tracks={k:(result["simple"]["shots"] if k=="simple" else result["ensemble"]) for k in ("simple","ensemble")}
    report={
        "format":"cut-cues/1","engine":mode,"previous":previous,
        "subtitle_sha256":sha256(data).hexdigest(),
        "duration_ms":duration,"rule":result["simple"]["rule"],
        "diff_from_speaker":[i+1 for i,row in enumerate(lines) if tracks[mode][i]!=row["side"]],
        "also_changes":{k:[i+1 for i,s in enumerate(v)
                           if i not in held and before["shots"][i]!=s] for k,v in tracks.items()},
        "disagreements":[i+1 for i,(x,y) in enumerate(zip(tracks["simple"], tracks["ensemble"])) if x!=y],
        "rows":[{"line":i+1,"start_ms":line["start"],"end_ms":line["end"],"speaker":line["side"],
                 "cues":director.cues(masks[i]),"before":before["shots"][i],
                 "ensemble":tracks["ensemble"][i],"simple":tracks["simple"][i],
                 "choice":"teach" if i in lessons else "local" if i in locals_ else "rule",
                 "switch":dict(at_ms=edits[i][0],first=edits[i][1],last=edits[i][2]) if i in edits else None}
                for i,line in enumerate(lines)]}
    files={"review.json":report}
    for name,shots in tracks.items():
        files[name+".cuts.json"]=pictures(lines,shots,edits,duration)
    files["selected.cuts.json"]=files[mode+".cuts.json"]
    samples=[[x["mask"],x["shot"]] for x in proposed if x["teach"]]
    if samples:
        reusable={"examples":samples,"format":"bieqie.style.v1"}
        if mode=="simple":
            reusable.update(format="bieqie.style.v2", engine="simple")
        studio.check_style(reusable)
        files["next.style.json"]=reusable
    return files


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--version",action="version",version=VERSION)
    ap.add_argument("subtitle",type=Path)
    ap.add_argument("--duration-ms",type=int,help="use full source duration, not the subtitle end")
    ap.add_argument("--style",type=Path,help="a previously exported .style.json")
    ap.add_argument("--engine",choices=("simple","ensemble"))
    for key,example in [("teach","2=L"),("hold","5=R"),("switch","3=750:L:R")]:
        ap.add_argument("--"+key,action="append",default=[],metavar=example)
    ap.add_argument("--out",type=Path,required=True)
    args=ap.parse_args()
    try:
        if args.out.exists() or args.out.is_symlink():
            raise ValueError("输出目录已存在，请换新目录。")
        style=json.loads(read(args.style).decode("utf-8-sig")) if args.style else None
        if args.style and not isinstance(style,dict):
            raise ValueError("请使用完整的 .style.json。")
        files=decide(read(args.subtitle),args.duration_ms,style,args.engine,args.teach,args.hold,args.switch)
        args.out.mkdir(exist_ok=False,parents=True)
        for name,data in files.items():
            with (args.out/name).open("x",encoding="utf-8",newline="\n") as f:
                f.write(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
        info=files["review.json"]
        print(json.dumps({k:info[k] for k in ["engine","duration_ms","also_changes","disagreements","diff_from_speaker"]}|
                         {"clips":len(files["selected.cuts.json"]["clips"]),"files":list(files),
                          "duration_from_last_cue":args.duration_ms is None}))
    except (studio.Invalid, OSError, ValueError, RecursionError) as e:
        print(json.dumps({"error":str(e)},ensure_ascii=False),file=sys.stderr)
        return 2
    return 0


if __name__=="__main__":
    if hasattr(sys.stdout,"reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())

