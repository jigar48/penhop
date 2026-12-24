# Practice pages for the build and check parts: the photo plus the right answer. The sealed part is made by the same script, once, at the very end.
import sys,random,pickle,json,os,cv2
from page import *
part,n=sys.argv[1],int(sys.argv[2]); S=pickle.load(open('sketch.pkl','rb')); S={a:b for a,b in S.items() if a[0]==part}; out=sys.argv[3]; os.makedirs(out,exist_ok=True)
moods=['tidy','messy','touching','lined','grid','shadow','dark','tilt','blur','pencil','small','crowded','doodles','blank']; A=[]
for i in range(n):
    m=moods[i%len(moods)]; rng=random.Random(f'{part}-{i}'); X,g,o,B=make(S,part,rng,m); f=f'{i:03d}-{m}'; cv2.imwrite(f'{out}/{f}.jpg',X,[1,92]); w=X.shape[1]//2,X.shape[0]//2
    a=np.zeros((w[1],w[0]),np.uint8); a[cv2.resize(g,w,interpolation=cv2.INTER_AREA)>90]=1; a[cv2.resize(o,w,interpolation=cv2.INTER_AREA)>90]=2; cv2.imwrite(f'{out}/{f}.png',a*100)
    A.append(dict(file=f,mood=m,w=X.shape[1],h=X.shape[0],things=[[KINDS[b[0]],*b[1:]] for b in B]))
json.dump(A,open(f'{out}/answers.json','w'))
