import torch,torch.nn as nn,torch.nn.functional as F
def cb(a,b,s=1,k=3): return nn.Sequential(nn.Conv2d(a,b,k,s,k//2,bias=False),nn.BatchNorm2d(b),nn.ReLU(True))
class R(nn.Module):
    def __init__(s,c): super().__init__(); s.a=cb(c,c); s.b=nn.Sequential(nn.Conv2d(c,c,3,1,1,bias=False),nn.BatchNorm2d(c))
    def forward(s,x): return F.relu(x+s.b(s.a(x)))
class Net(nn.Module):
    """ink picture in; out: what each bit of ink is (paper, ground, shape) at half size, and shape middles and sizes at a quarter"""
    def __init__(s,c=(16,32,64,96,128),K=5):
        super().__init__(); s.i=cb(1,c[0],2,5); s.d=nn.ModuleList([nn.Sequential(cb(c[k],c[k+1],2),R(c[k+1]),*([R(c[k+1])] if k>0 else [])) for k in range(4)])
        s.u=nn.ModuleList([cb(c[k+1],c[k],1,1) for k in range(4)]); s.r=nn.ModuleList([cb(c[k],c[k]) for k in range(4)]); s.seg=nn.Conv2d(c[0],3,1); s.h=cb(c[1],48); s.heat=nn.Conv2d(48,K,1); s.box=nn.Conv2d(48,4,1); nn.init.constant_(s.heat.bias,-3.5)
    def forward(s,x):
        f=[s.i(x)]
        for d in s.d: f.append(d(f[-1]))
        y=f[4]; q=None
        for k in (3,2,1,0):
            y=s.r[k](F.interpolate(s.u[k](y),scale_factor=2.,mode='nearest')+f[k])
            if k==1: q=y
        h=s.h(q); return s.seg(y),s.heat(h),s.box(h)
