"""Six small computations using the distributed CLI entry points. No MCP dependency."""
import json,sys,argparse
from fieldkit import HERE,dispatch

def read(rel):
    return (HERE/'projects'/rel).read_text('utf-8-sig')
def cases():
    return {
        'pairs':dict(mode='swap',records=[json.loads(v) for v in read('pairdesk/examples/swaps.jsonl').splitlines()]),
        'plan':dict(task=json.loads(read('probe-choice/examples/boxes.json')),observed={'size':[60]}),
        'orders':dict(approved=read('room-delta/examples/approved.csv'),revised=read('room-delta/examples/offset.csv')),
        'chart':dict(table=read('chart-claim/samples/light.csv'),claim='新模型的准确率每一项都高于基线，平均准确率也更高。'),
        'witness':dict(csv=read('decision-witness/examples/variants.csv')),
        'audit':dict(csv=read('decision-witness/examples/predictions.csv'))
    }
def run(key,payload):
    r=dispatch(key,payload)
    if 'error' in r:raise SystemExit(str(r))
    if key=='orders':ans=[[o['id'],o['net']] for o in r['orders'] if o['status']=='review']
    elif key=='plan':ans=r['choice']['first']
    elif key=='pairs':ans=r['counts']['flip']
    elif key=='chart':ans=r['status']
    elif key=='witness':ans=[o['input'] for o in r['selected']]
    else:ans=r['overall']['net_same_pair']
    target={'pairs':2,'orders':[['PO-43',0]],'plan':'mass','chart':'revise','witness':['20','21'],'audit':3}
    if ans!=target[key]:raise ValueError(f'{key}: {ans!r}')
    return ans

def main():
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8')
    data=cases()
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--input',choices=list(data),help='Write one JSON input object instead of running the checks.')
    a=ap.parse_args()
    if a.input:print(json.dumps(data[a.input],ensure_ascii=True))
    else:print(json.dumps({k:run(k,v) for k,v in data.items()},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
