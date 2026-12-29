"""Optional local, offline re-render of a .cuts.json against the user's source clip."""
import argparse
import json
import math
import re
import shutil
import subprocess
import tempfile
from pathlib import Path


def executable(program=None):
    if program is not None:
        if not program.is_file():
            raise ValueError('指定的 FFmpeg 不存在。')
        return str(program.resolve())
    path=shutil.which('ffmpeg')
    if path:
        return path
    raise ValueError('请用 --ffmpeg 指定已有的 FFmpeg 可执行文件，或在网页里直接保存视频。')


def check(ok):
    if not ok:
        raise ValueError('请使用本版本导出的完整 .cuts.json 清单。')


def graph(plan):
    check(isinstance(plan,dict) and plan.get('format')=='bieqie.cuts.v1')
    duration=plan.get('duration_ms')
    check(type(duration) is int and 0 < duration <= 600000)
    clips=plan.get('clips')
    # At most one extra camera change per subtitle and an optional leading gap.
    check(isinstance(clips,list) and 1<=len(clips)<=1201)
    prev=0
    ranges={'L':[], 'R':[], 'W':[]}
    for part in clips:
        check(isinstance(part,dict))
        a,b,cam=part.get('start_ms'),part.get('end_ms'),part.get('shot')
        check(type(a) is int and type(b) is int and prev==a and a<b<=duration)
        check(cam in ('L','R','W'))
        ranges[cam].append(f'gte(t,{a/1000:.3f})*lt(t,{b/1000:.3f})')
        prev=b
    check(prev==duration)
    f=plan.get('frame')
    check(isinstance(f,dict))
    def crop(params,center):
        check(isinstance(params,dict))
        w,x,y=params.get('w'),params.get('x'),params.get('y')
        check(all(type(v) in (float,int) and -1<=v<=1 and math.isfinite(v) for v in (x,y,w)))
        check(.34<=w<=1 and abs(x)<=.18 and 0<=y<=1)
        return (f"crop='min(iw*{w:.5f},ih*16/9)':'min(ih,iw*{w:.5f}*9/16)':"
                f"'max(0,min(iw-ow,iw*{x+center:.5f}-ow/2))':'(ih-oh)*{y:.5f}':exact=1,"
                "scale=1280:720:flags=lanczos,setsar=1")
    left,right=crop(f.get('L'),.25),crop(f.get('R'),.75)
    wide=crop(dict(w=1,x=0,y=.5),.5)
    l_on='+'.join(ranges['L']) or '0'
    r_on='+'.join(ranges['R']) or '0'
    return ';'.join([
        "[0:v:0]setpts=PTS-STARTPTS,split=3[s0][s1][s2]",
        f"[s0]{wide}[wide]",f"[s1]{left}[left]",f"[s2]{right}[right]",
        f"[wide][left]overlay=enable='{l_on}'[base]",
        f"[base][right]overlay=enable='{r_on}',format=yuv420p[out]"
    ])


def nominal_rate(binary, video):
    # Overlay can drop nominal timing metadata and produce a zero-duration
    # last sample in MP4. Explicitly pick a constant rate for this offline edit.
    probe=subprocess.run([binary,'-nostdin','-hide_banner','-protocol_whitelist','file,pipe',
                          '-i',str(video.resolve())],capture_output=True,timeout=20)
    for line in probe.stderr.decode('utf-8','replace').splitlines():
        if re.match(r'^\s*Stream #.*Video:',line):
            found=re.search(r'\b(\d+(?:\.\d+)?) fps\b',line)
            if found and 1<=float(found.group(1))<=120:
                fps=found.group(1)
                return {'23.98':'24000/1001','29.97':'30000/1001','59.94':'60000/1001'}.get(fps,fps)
            break
    return '30'


def local_render(movie, cuts, dest, ffmpeg=None):
    for file in [movie,cuts]:
        if not file.is_file():
            raise ValueError(f'找不到文件 {file.name}')
    if dest.exists() or dest.is_symlink() or dest.suffix.lower()!='.mp4':
        raise ValueError('请选择一个未使用的 .mp4 文件名，已有文件不会被覆盖。')
    if cuts.stat().st_size>512000:
        raise ValueError('剪辑清单过大。')
    plan=json.loads(cuts.read_text(encoding='utf-8-sig'))
    filters=graph(plan)
    binary=executable(ffmpeg)
    rate=nominal_rate(binary,movie)
    cmd=[binary,'-hide_banner','-loglevel','error','-nostdin','-n',
         '-protocol_whitelist','file,pipe','-threads','2','-i',str(movie.resolve()),
         '-filter_complex_threads','2','-filter_complex',filters,'-map','[out]','-map','0:a:0?',
         '-map_metadata','-1','-map_chapters','-1','-t',f"{plan['duration_ms']/1000:.3f}",
         '-fps_mode','cfr','-r:v',rate,'-c:v','libx264','-threads','2','-crf','18','-preset','fast','-c:a','aac','-b:a','192k',
         '-movflags','+faststart',str(dest.resolve())]
    if len(filters)>20000:
        # Keep long filter graphs below the Windows process argument limit.
        with tempfile.TemporaryDirectory(prefix='bieqie-filter-', dir=dest.parent) as folder:
            source=Path(folder)/'cuts.txt'
            source.write_text(filters,encoding='ascii')
            i=cmd.index('-filter_complex')
            cmd[i:i+2]=['-filter_complex_script',str(source)]
            subprocess.run(cmd,check=True)
    else:
        subprocess.run(cmd,check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description='按导出的镜头时间点和取景重剪源视频。保留第一条音轨，不压入字幕。')
    parser.add_argument('movie',type=Path)
    parser.add_argument('cuts',type=Path)
    parser.add_argument('dest',type=Path)
    parser.add_argument('--ffmpeg',type=Path,help='已有的 FFmpeg 可执行文件')
    args=parser.parse_args()
    try:
        local_render(args.movie,args.cuts,args.dest,args.ffmpeg)
    except (OSError, ValueError, subprocess.CalledProcessError,subprocess.TimeoutExpired) as e:
        parser.exit(1, '导出没有完成。'+('请检查源视频和 FFmpeg。' if isinstance(e,subprocess.CalledProcessError) else str(e))+'\n')
    print('完成',args.dest)

