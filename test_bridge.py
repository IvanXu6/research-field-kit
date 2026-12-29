"""Round-trip tests. Run in a clean extracted copy with Node 22.15+ and mcp 2.4.1."""
from pathlib import Path
import sys,json,unittest
from mcp import Client,StdioServerParameters
ROOT=Path(__file__).resolve().parent
def get(p):return (ROOT/'projects'/p).read_text('utf-8-sig')
class Transport(unittest.IsolatedAsyncioTestCase):
    async def test_bridge(self):
        config=StdioServerParameters(command=sys.executable,args=['-B',str(ROOT/'fieldkit.py'),'serve'])
        async with Client(config,read_timeout_seconds=35) as client:
            items=(await client.list_tools()).tools
            self.assertEqual({t.name for t in items},{'toolkit_guide','find_tools','summarize_pairs','plan_observation','compare_orders','check_chart_claim','select_witnesses','audit_signals'})
            self.assertTrue(all(t.annotations.read_only_hint and not t.annotations.open_world_hint for t in items))
            calls=[]
            async def call(name,**kwargs):
                result=await client.call_tool(name,kwargs)
                self.assertFalse(result.is_error,result.content)
                self.assertIsInstance(result.structured_content,dict)
                calls.append(name)
                return result.structured_content
            self.assertEqual(len((await call('toolkit_guide'))['projects']),len(json.loads((ROOT/'catalog.json').read_text('utf8'))))
            self.assertIn('probe-choice',(await call('toolkit_guide',project_id='probe-choice'))['skill'])
            self.assertIn('error',await call('toolkit_guide',project_id='../x'))
            self.assertEqual((await call('find_tools',query='换序'))['matches'][0]['id'],'pairdesk')
            records=[json.loads(t) for t in get('pairdesk/examples/swaps.jsonl').splitlines()]
            self.assertEqual((await call('summarize_pairs',mode='swap',records=records))['counts']['flip'],2)
            self.assertIn('error',await call('summarize_pairs',mode='swap',records=[{'file':'example.json'}]))
            task=json.loads(get('probe-choice/examples/boxes.json'))
            self.assertEqual((await call('plan_observation',task=task))['choice']['cost'],35)
            self.assertEqual((await call('plan_observation',task=task,observed={'size':[60]}))['choice']['first'],'mass')
            self.assertEqual((await call('plan_observation',task=task,observed={'size':[95]}))['choice']['first'],'ribs')
            self.assertEqual((await call('plan_observation',task=task,observed={'size':[60],'mass':[12]}))['actions'],['送灯光台'])
            self.assertEqual((await call('plan_observation',task=task,observed={'size':[65]}))['status'],'outside')
            self.assertIn('error',await call('plan_observation',task={'file':'../README.md'}))
            before=get('room-delta/examples/approved.csv')
            x=await call('compare_orders',approved_csv=before,revised_csv=get('room-delta/examples/offset.csv'))
            self.assertEqual([(d['id'],d['net']) for d in x['orders'] if d['status']=='review'],[('PO-43',0)])
            self.assertIn('error',await call('compare_orders',approved_csv='../a',revised_csv=before))
            x=await call('select_witnesses',csv=get('decision-witness/examples/variants.csv'))
            self.assertEqual([o['input'] for o in x['selected']],['20','21'])
            x=await call('audit_signals',csv=get('decision-witness/examples/predictions.csv'))
            self.assertEqual(x['overall']['net_same_pair'],3)
            x=await call('check_chart_claim',table=get('chart-claim/samples/light.csv'),claim='新模型的准确率每一项都高于基线，平均准确率也更高。')
            self.assertEqual(x['status'],'revise');self.assertIn('7 项',x['answer'])
            self.assertIn('error',await call('check_chart_claim',table='a,b,c\n0,1,2',claim='a',better='invalid'))
            self.assertIn('error',await call('select_witnesses',csv='a'*161000))
            print(json.dumps(dict(protocol=str(client.protocol_version),tools=len(items),calls=len(calls)),ensure_ascii=False))
if __name__=='__main__':unittest.main()
