"""Print a local example only. An MCP client may have a different configuration schema."""
from pathlib import Path
from importlib.metadata import version,PackageNotFoundError
import sys,json,shutil,subprocess,re,argparse

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--toml',action='store_true')
    flags=parser.parse_args()
    if sys.version_info<(3,11):parser.error('Use Python 3.11+.')
    try:
        if version('mcp')!='2.4.1':parser.error('Run in the environment with mcp==2.4.1.')
    except PackageNotFoundError:parser.error('Run in the environment with mcp==2.4.1.')
    node=shutil.which('node')
    if not node:parser.error('Node.js 22.15+ is required for the five computations.')
    out=subprocess.check_output([node,'--version'],timeout=5,text=True)
    v=re.fullmatch(r'v(\d+)\.(\d+)\.\d+',out.strip())
    if not v or (int(v[1]),int(v[2]))<(22,15):parser.error('Use Node.js 22.15+.')
    command=str(Path(sys.executable).absolute())
    params=['-B',str(Path(__file__).resolve().with_name('fieldkit.py')),'serve']
    desc=dict(command=command,args=params)
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8')
    if flags.toml:
        print('[mcp_servers.fieldkit]')
        for k,v in desc.items():print(k+' = '+json.dumps(v,ensure_ascii=False))
    else:print(json.dumps(dict(mcpServers=dict(fieldkit=desc)),ensure_ascii=False,indent=2))

if __name__=='__main__':main()
