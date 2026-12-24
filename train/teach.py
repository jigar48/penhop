import torch,numpy as np,pickle,time,random,math,sys,torch.nn.functional as F
from net import Net
torch.set_num_threads(4); torch.manual_seed(0); N=int(sys.argv[1]); BS=12
D=[np.load(f't/{k}.npz') for k in range(4)]; I=np.concatenate([d['I'] for d in D]); G=np.concatenate([d['G'] for d in D]); O=np.concatenate([d['O'] for d in D]); Q=np.concatenate([d['Q'] for d in D]); B=sum([pickle.load(open(f't/{k}.pkl','rb')) for k in range(4)],[]); L,P=np.where(~Q)[0],np.where(Q)[0]; print(len(I),len(P),flush=True)
def batch(rng):
    p=rng.random()<.25; ix=rng.sample(list(P if p else L),BS); x,s,hm,bx,w=[],[],[],[],[]
    for i in ix:
        a,g,o,b=I[i],G[i],O[i],B[i].copy()
        if p: a,g,o=a.T,g.T,o.T
        if rng.random()<.5: a,g,o=a[:,::-1],g[:,::-1],o[:,::-1]; W=g.shape[1]*2; b[:,[1,3]]=W-b[:,[3,1]]
        a=np.clip(a.astype(np.float32)/255*rng.uniform(.6,1.4),0,1); h,W=g.shape[0]//2,g.shape[1]//2
        t=np.zeros(g.shape,np.int64); t[g>70]=1; t[o>70]=2; t[(t==0)&(np.maximum(g,o)>18)]=-1
        H=np.zeros((5,h,W),np.float32); R=np.zeros((4,h,W),np.float32); K=np.zeros((h,W),np.float32); yy,xx=np.mgrid[0:h,0:W]
        for c,x0,y0,x1,y1 in b/np.float32([1,4,4,4,4]):
            cx,cy=(x0+x1)/2,(y0+y1)/2; sg=max(.8,min(x1-x0,y1-y0)/9); e=np.exp(-((xx+.5-cx)**2+(yy+.5-cy)**2)/2/sg**2); H[int(c)]=np.maximum(H[int(c)],e); jx,jy=min(W-1,int(cx)),min(h-1,int(cy)); H[int(c),jy,jx]=1; m=e>.35; R[:,m]=np.stack([xx+.5-x0,yy+.5-y0,x1-xx-.5,y1-yy-.5])[:,m]/8; K[m]=1
        x.append(a.copy()); s.append(t); hm.append(H); bx.append(R); w.append(K)
    f=lambda v:torch.from_numpy(np.stack(v)); return f(x)[:,None],f(s),f(hm),f(bx),f(w)[:,None]
if len(sys.argv)>2:
    # draws the targets on the ink, to see that they sit on the shapes
    import cv2; x,t,H,R,K=batch(random.Random(3)); o=[]
    for i in range(4):
        a=cv2.cvtColor((255-x[i,0].numpy()*255).astype(np.uint8),8); h=cv2.resize(H[i].max(0)[0].numpy(),(a.shape[1],a.shape[0])); a[...,1]=(a[...,1]*(1-h*.8)).astype(np.uint8); s=cv2.resize(t[i].numpy().astype(np.uint8),(a.shape[1],a.shape[0]),interpolation=0); a[s==1]=(200,120,0); o.append(a[:384,:384])
        for c,j,k in (H[i]==1).nonzero().tolist(): q=R[i,:,j,k].numpy()*8; cv2.rectangle(a,(int((k+.5-q[0])*4),int((j+.5-q[1])*4)),(int((k+.5+q[2])*4),int((j+.5+q[3])*4)),(0,0,255),1); cv2.putText(a,'FHSZM'[c],(k*4,j*4),0,.5,(0,0,255),1)
    cv2.imwrite('targets.png',np.hstack(o)); sys.exit()
m=Net().to(memory_format=torch.channels_last); print(sum(p.numel() for p in m.parameters())/1e6,'M'); opt=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=1e-2); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda s:min(1,(s+1)/100)*(.02+.98*.5*(1+math.cos(math.pi*s/N)))); cw=torch.tensor([.3,1.,1.5]); t0=time.time(); r=np.zeros(3); rng=random.Random(1)
import concurrent.futures as cf; ex=cf.ThreadPoolExecutor(1); nx=ex.submit(batch,rng)
for s in range(N):
    x,t,H,R,K=nx.result(); nx=ex.submit(batch,rng)
    with torch.autocast('cpu',dtype=torch.bfloat16): a,h,b=m(x.to(memory_format=torch.channels_last))
    a,h,b=a.float(),h.float().clamp(-12,12),b.float(); p=h.sigmoid(); pos=(H==1).float(); l2=-(pos*(1-p)**2*F.logsigmoid(h)+(1-pos)*(1-H)**4*p**2*F.logsigmoid(-h)).sum()/pos.sum().clamp(min=1); l1=F.cross_entropy(a,t,cw,ignore_index=-1); l3=((b-R).abs()*K).sum()/K.sum().clamp(min=1)/4
    (l1*2+l2+l3).backward(); torch.nn.utils.clip_grad_norm_(m.parameters(),5); opt.step(); opt.zero_grad(); sch.step(); r=r*.98+.02*np.array([l1.item(),l2.item(),l3.item()]) if s else np.array([l1.item(),l2.item(),l3.item()])
    if s%50==0: print(s,np.round(r,3),round(time.time()-t0),flush=True)
    if s%500==499 or s==N-1: torch.save(m.state_dict(),'net.pt')
print('done')
