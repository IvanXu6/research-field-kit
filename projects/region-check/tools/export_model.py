"""Static 224 x 224 DINOv2 S/14, frozen ImageNet normalisation, CLS and pooled tokens.
No remote code, no network, no training. Match the browser model to the PyTorch checkpoint."""
from pathlib import Path
from hashlib import sha256
import os,hashlib,json,sys,argparse
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path,help='Local model.safetensors and config.json from the pinned revision')
    p.add_argument('out',type=Path,help='New .onnx output file')
    args=p.parse_args()
    if args.out.suffix!='.onnx' or args.out.exists():p.error('Choose a new .onnx path')
    for name,digest in [('config.json','1809f83e3bdb1609a501a610ad4a742f4fd8ae44d72ca4aa0df52d1f2ac8628d'),('model.safetensors','ae1e99fcefd534ed978cdeb8326f08030c96e28b7a81ffcbc98a857c84d14be1')]:
        if sha256((args.source/name).read_bytes()).hexdigest()!=digest:raise ValueError(name)
    os.environ.update(HF_HUB_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',TRANSFORMERS_OFFLINE='1')
    os.environ.update(OMP_NUM_THREADS='2',MKL_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1',CUDA_VISIBLE_DEVICES='-1')

    import torch,numpy as np,onnx,onnxruntime as ort
    from transformers import Dinov2Model

    torch.set_num_threads(2)
    m,r=Dinov2Model.from_pretrained(str(args.source),local_files_only=True,trust_remote_code=False,
        use_safetensors=True,attn_implementation='eager',output_loading_info=True)
    for k in ('missing_keys','unexpected_keys','mismatched_keys','error_msgs'):
        if r.get(k):raise ValueError(str(r[k])[:300])
    class Vector(torch.nn.Module):
        def __init__(self,core):
            super().__init__()
            self.backbone=core
            self.register_buffer('mu',torch.tensor([.485,.456,.406])[None,:,None,None])
            self.register_buffer('sd',torch.tensor([.229,.224,.225])[None,:,None,None])
        def forward(self,x):
            z=self.backbone(pixel_values=(x/255-self.mu)/self.sd).last_hidden_state
            return torch.nn.functional.normalize(z[:,0],dim=1),torch.nn.functional.normalize(z[:,1:].mean(1),dim=1)
    v=Vector(m).eval()
    out=args.out
    x=torch.from_numpy(np.random.default_rng(2801).integers(0,256,size=(1,3,224,224)).astype('float32'))
    if not out.exists():
        torch.onnx.export(v,x,out.as_posix(),input_names=['rgb'],output_names=['cls','pooled'],opset_version=17,
                          do_constant_folding=True,dynamo=False)
    onnx.checker.check_model(str(out))
    opt=ort.SessionOptions();opt.intra_op_num_threads=2;opt.inter_op_num_threads=1
    net=ort.InferenceSession(str(out),sess_options=opt,providers=['CPUExecutionProvider'])
    metrics=[]
    with torch.inference_mode():
        for example in [x,torch.ones_like(x)*127,torch.arange(224).reshape(1,1,224,1).expand_as(x).float()]:
            true=v(example)
            y=net.run(None,{'rgb':example.numpy().copy()})
            delta=[max(abs(a.numpy()-b).ravel()) for a,b in zip(true,y)]
            print('max |delta|',delta)
            if max(delta)>=5e-4:raise ValueError('Different vectors')
            metrics.append([float(t)for t in delta])
    report={'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'size':out.stat().st_size,
            'max_abs':metrics,'torch':torch.__version__,'ort':ort.__version__,'onnx':onnx.__version__}

    print(report)
if __name__=='__main__':main()
