import torch,sys
from net import Net
m=Net(); m.load_state_dict(torch.load(sys.argv[1])); m.eval()
import torch.nn as nn
# batch-norm is folded by the exporter; the size stays free so tall pages work too
torch.onnx.export(m,torch.zeros(1,1,384,512),'read.onnx',input_names=['x'],output_names=['seg','heat','box'],dynamic_axes={'x':{2:'h',3:'w'},'seg':{2:'a',3:'b'},'heat':{2:'c',3:'d'},'box':{2:'c',3:'d'}},opset_version=17,dynamo=False)
import onnxruntime as o,numpy as np,os
s=o.InferenceSession('read.onnx'); x=np.random.rand(1,1,512,384).astype(np.float32); print([float(np.abs(a-b.detach().numpy()).max()) for a,b in zip(s.run(None,{'x':x}),m(torch.from_numpy(x)))],os.path.getsize('read.onnx'))
