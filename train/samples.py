# The four sample pages: sketches by real people (teaching part), laid out as levels and put on "photographed" paper by the computer.
import pickle,random,cv2,json,numpy as np
from page import *
S=pickle.load(open('sketch.pkl','rb')); O='../public/samples/'; import os; os.makedirs(O,exist_ok=True)
L={
'first-hop':dict(mood='tidy',seed=3,lines=[[(40,640),(400,634)],[(480,560),(700,556)],[(770,470),(985,474)],[(420,380),(650,372)]],things=[('face',9,110,628,92),('star',4,330,570,62),('star',6,590,480,64),('star',9,530,320,60),('zigzag',8,585,553,56),('house',2,905,466,125)]),
'mushroom-hill':dict(mood='grid',seed=8,lines=[[(40,690),(200,684),(330,640),(470,650),(600,690),(700,690)],[(470,360),(700,350)],[(770,300),(980,306)],[(120,430),(330,436)]],things=[('face',5,95,678,96),('mushroom',4,610,680,92),('star',5,240,400,64),('star',12,400,560,62),('star',4,610,300,62),('house',3,890,298,130)]),
'zigzag-pit':dict(mood='shadow',seed=21,lines=[[(40,330),(290,326)],[(360,420),(520,424)],[(590,500),(760,496)],[(60,700),(980,694)],[(815,590),(960,586)]],things=[('face',8,100,320,92),('star',13,440,350,62),('zigzag',10,420,692,120),('zigzag',14,640,690,86),('star',1,670,440,62),('house',14,890,578,118),('star',6,160,640,60),('mushroom',12,250,692,84)]),
'too-far':dict(mood='lined',seed=5,lines=[[(40,650),(330,644)],[(740,330),(985,326)]],things=[('face',10,120,638,96),('star',9,250,560,62),('star',4,800,270,62),('house',6,905,318,128)],doodles=[]),
}
T=[]
for n,l in L.items():
    X,g,o,B=make(S,'teach',random.Random(l['seed']),None,l); cv2.imwrite(O+n+'.jpg',X,[1,86]); T.append(cv2.resize(X,(640,480)))
cv2.imwrite('samples.jpg',np.vstack([np.hstack(T[:2]),np.hstack(T[2:])]))
K={}
for k,i in [('face',9),('house',2),('star',4),('zigzag',8),('mushroom',4)]:
    q=S[('teach',k)][i][1]; a=np.vstack(q); lo,hi=a.min(0),a.max(0); s=40/(hi-lo).max(); off=(48-(hi-lo)*s)/2; K[k]=''.join('M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in ((p-lo)*s+off)) for p in q)
open('../src/app/sketches.ts','w').write('// One drawing of each kind, by real people. From Quick, Draw! by Google (CC BY 4.0).\nimport type { Kind } from "../types.ts";\nexport const SKETCHES: Record<Kind, string> = '+json.dumps(K,indent=2)+';\n')
