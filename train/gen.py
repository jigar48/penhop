# teaching pages, as the model sees them
import sys,random,pickle,cv2,numpy as np,os
from page import *
cv2.setNumThreads(1); k,n=int(sys.argv[1]),int(sys.argv[2]); S=pickle.load(open('sketch.pkl','rb')); S={a:b for a,b in S.items() if a[0]=='teach'}; os.makedirs('t',exist_ok=True)
moods=[None]*6+['tidy','messy','touching','lined','grid','shadow','dark','tilt','blur','pencil','small','crowded','doodles','blank']
I,G,O,B,Q=[],[],[],[],[]
for i in range(n):
    rng=random.Random(100000*k+i+7); m=rng.choice(moods)
    if m=='blank' and rng.random()<.5: m=None
    X,g,o,b=make(S,'teach',rng,m); f=flat(X); q=f.shape[0]>f.shape[1]; z=(384,512) if q else (512,384); r=lambda a:cv2.resize(a,z,interpolation=cv2.INTER_AREA)
    t=lambda a:a.T if q else a   # tall pages are kept lying down and stood up again later
    I.append(t((r(f)*255).astype(np.uint8))); h=(z[0]//2,z[1]//2); G.append(t(cv2.resize(g,h,interpolation=cv2.INTER_AREA))); O.append(t(cv2.resize(o,h,interpolation=cv2.INTER_AREA))); B.append(np.array([[c,*[v/2 for v in x]] for c,*x in b],np.float32).reshape(-1,5)); Q.append(q)
np.savez(f't/{k}.npz',I=np.stack(I),G=np.stack(G),O=np.stack(O),Q=np.array(Q)); pickle.dump(B,open(f't/{k}.pkl','wb'))
