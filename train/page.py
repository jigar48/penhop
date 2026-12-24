# Makes one page: human sketches and hand-like ground lines on paper, then a phone photo of it. Returns photo, and the right answer.
import cv2,numpy as np,pickle,math,random
from sketch import KINDS,OTHER
W,H=1024,768
def smooth(p,n=2):
    for _ in range(n):
        if len(p)<3: return p
        a=p[:-1]*.75+p[1:]*.25; b=p[:-1]*.25+p[1:]*.75; q=np.empty((2*len(a),2),np.float32); q[0::2]=a; q[1::2]=b; p=np.vstack([p[:1],q,p[-1:]])
    return p
def ink(m,strokes,w,rng):
    """pen strokes with a slightly uneven width"""
    for s in strokes:
        s=smooth(s); t=rng.uniform(0,6)
        if len(s)==1: cv2.circle(m,tuple(np.round(s[0]*8).astype(int).tolist()),int(w*4.5),255,-1,cv2.LINE_AA,3); continue
        for i in range(len(s)-1):
            a,b=s[i],s[i+1]; k=max(1,round(w*(1+.22*math.sin(t+i*.35)))); cv2.line(m,tuple(np.round(a*8).astype(int).tolist()),tuple(np.round(b*8).astype(int).tolist()),255,k,cv2.LINE_AA,3)
def fit(sk,cx,bottom,size,rng,tilt=8):
    pts=np.vstack(sk); lo=pts.min(0); hi=pts.max(0); s=size/max(1,(hi-lo).max()); c=(lo+hi)/2; a=math.radians(rng.uniform(-tilt,tilt)); R=np.array([[math.cos(a),-math.sin(a)],[math.sin(a),math.cos(a)]],np.float32)
    q=[((p-c)*s)@R.T for p in sk]; al=np.vstack(q); off=np.array([cx,bottom-al[:,1].max()],np.float32); return [p+off for p in q]
def hand(a,b,rng,wob):
    n=max(3,int(np.hypot(*(np.array(b)-a))/45)); t=np.linspace(0,1,n)[:,None]; p=np.array(a,np.float32)*(1-t)+np.array(b,np.float32)*t; p[1:-1]+=np.random.RandomState(rng.randrange(1<<30)).randn(n-2,2)*wob; return p.astype(np.float32)
def ground(x0,x1,y,rng):
    k=rng.random(); wob=rng.uniform(.3,4); w=x1-x0
    if k<.42: return [hand((x0,y),(x1,y+rng.uniform(-10,10)),rng,wob)],lambda x:y
    if k<.56:
        d=rng.uniform(-.35,.35)*w; return [hand((x0,y),(x1,y+d),rng,wob)],lambda x:y+d*(x-x0)/w
    if k<.68:
        A,f,p=rng.uniform(8,26),rng.uniform(.6,1.8)*2*math.pi/w,rng.uniform(0,6); g=lambda x:y+A*math.sin(f*(x-x0)+p); X=np.linspace(x0,x1,max(6,int(w/22))); return [np.array([[x,g(x)] for x in X],np.float32)],g
    if k<.8: # box, sometimes shaded
        h=rng.uniform(18,70); s=[np.vstack([hand((x0,y),(x1,y),rng,wob),hand((x1,y),(x1,y+h),rng,wob),hand((x1,y+h),(x0,y+h),rng,wob),hand((x0,y+h),(x0,y),rng,wob)])]
        if rng.random()<.5: st=rng.uniform(9,18); s+=[np.array([[x,y+3],[x-h*.5 if x-h*.5>x0 else x0,y+h-3]],np.float32) for x in np.arange(x0+st,x1,st)]
        return s,lambda x:y
    if k<.9: # stairs
        n=rng.randint(3,6); d=rng.choice([-1,1])*rng.uniform(16,30); p=[(x0,y)]; 
        for i in range(n): p+=[(x0+w*(i+1)/n,y+d*i)]+([(x0+w*(i+1)/n,y+d*(i+1))] if i<n-1 else [])
        return [np.array(p,np.float32)+np.random.RandomState(rng.randrange(1<<30)).randn(len(p),2).astype(np.float32)*wob*.5],lambda x:y+d*min(n-1,max(0,int((x-x0)/w*n)))
    if k<.95: return [hand((x0,y),(x1,y),rng,wob),hand((x0,y+rng.uniform(5,12)),(x1,y+rng.uniform(5,12)),rng,wob)],lambda x:y
    return [hand((x0,y),(x1,y),rng,wob)]+[hand((x,y+2),(x-8,y+14),rng,1) for x in np.arange(x0+10,x1,rng.uniform(14,26))],lambda x:y
def make(S,part,rng,mood=None,layout=None):
    """mood: tidy, messy, touching, lined, grid, shadow, dark, tilt, blur, pencil, small, crowded, doodles, blank (or None for any mix)"""
    portrait=rng.random()<.25; w,h=(H,W) if portrait else (W,H); pw=rng.uniform(2.2,6.5); base=rng.uniform(52,120); touch=.5
    if mood=='small': base=rng.uniform(34,52); pw=rng.uniform(1.8,3)
    if mood=='touching': touch=1
    if mood=='tidy': pw=rng.uniform(3,5); touch=.15
    objs=[]; gm=np.zeros((h,w),np.uint8); om=np.zeros((h,w),np.uint8); solid=[]
    take=lambda c:rng.choice(S[(part,c)])[1]
    boxes=[]
    if layout:
        portrait=layout.get('tall',False); w,h=(H,W) if portrait else (W,H); gm=np.zeros((h,w),np.uint8); om=gm.copy(); pw=layout.get('pen',4)
        for l in layout['lines']: solid.append(smooth(np.array(l,np.float32)) if len(l)>2 else hand(l[0],l[1],rng,1.6))
        for k,i,cx,b,z in layout['things']:
            q=fit(S[(part,k)][i][1],cx,b,z,rng,3); ink(om,q,pw,rng); a=np.vstack(q); objs.append([KINDS.index(k),*a.min(0),*a.max(0)])
        for k,i,cx,b,z in layout.get('doodles',[]): solid+=fit(S[(part,k)][i][1],cx,b,z,rng,3)
        ink(gm,solid,pw,rng); mood=layout['mood']
    def clear(b,pad=4): return all(b[2]+pad<c[0] or b[0]-pad>c[2] or b[3]+pad<c[1] or b[1]-pad>c[3] for c in boxes)
    if mood!='blank' and not layout:
        rows=rng.randint(3,5) if mood!='crowded' else rng.randint(5,6); G=[]
        for r in range(rows):
            y=h*(.22+.68*(r+.5+rng.uniform(-.2,.2))/rows); x=w*rng.uniform(.03,.2)
            while x<w*.86:
                l=rng.uniform(.14,.5)*w; e=min(x+l,w*.97)
                if e-x>70:
                    s,f=ground(x,e,y,rng); G.append((x,e,f)); solid+=s
                x=e+rng.uniform(.05,.2)*w
                if rng.random()<.25: break
        want=['face','house']+['star']*rng.randint(1,6)+['zigzag']*rng.randint(0,4)+['mushroom']*rng.randint(0,3)
        if mood=='crowded': want+=['star']*4+['zigzag']*2+['mushroom']*2
        if mood is None and rng.random()<.15: want=want[rng.randint(0,2):]
        for k in want:
            for _ in range(25):
                z=base*rng.uniform(.75,1.3)*{'face':1,'house':1.35,'star':.8,'zigzag':1.1,'mushroom':1}[k]; g=rng.choice(G); cx=rng.uniform(g[0]+z*.4,g[1]-z*.4) if g[1]-g[0]>z else (g[0]+g[1])/2
                gap=0 if rng.random()<touch else rng.uniform(3,14)
                b=g[2](cx)-gap+(rng.uniform(0,5) if gap==0 else 0) if k!='star' or rng.random()<.15 else g[2](cx)-rng.uniform(.5,1.9)*base
                q=fit(take(k),cx,b,z,rng,25 if k=='star' else 9); a=np.vstack(q); bx=[*a.min(0),*a.max(0)]
                if bx[0]<4 or bx[1]<4 or bx[2]>w-4 or bx[3]>h-4 or not clear(bx): continue
                if min(bx[2]-bx[0],bx[3]-bx[1])<6: continue
                # not across other ground
                t=np.zeros((h,w),np.uint8); ink(t,solid,3,random.Random(1)); x0,y0,x1,y1=[int(v) for v in bx]
                if (t[y0:max(y0+1,int(y1-(y1-y0)*.18)),x0:x1]>0).mean()>.012: continue
                objs.append([KINDS.index(k),*bx]); boxes.append(bx); ink(om,q,pw,rng); break
        if mood=='doodles' or rng.random()<.3:
            for _ in range(rng.randint(1,4)):
                z=base*rng.uniform(.7,2); cx,b=rng.uniform(z,w-z),rng.uniform(z+8,h-8); q=fit(take(rng.choice(OTHER)),cx,b,z,rng); a=np.vstack(q); bx=[*a.min(0),*a.max(0)]
                if bx[0]>3 and bx[1]>3 and bx[2]<w-3 and bx[3]<h-3 and clear(bx): boxes.append(bx); solid+=q
        ink(gm,solid,pw,rng)
    # paper
    R=np.random.RandomState(rng.randrange(1<<30)); P=np.ones((h,w,3),np.float32)*np.array([rng.uniform(.86,1) for _ in range(3)],np.float32); P+=cv2.resize(R.randn(h//4,w//4,1).astype(np.float32),(w,h))[...,None]*.008
    kind={'lined':'lined','grid':'grid'}.get(mood) or (rng.choices(['plain','lined','grid','dots'],[6,2,1.3,.6])[0] if mood in(None,'messy','shadow','tilt') else 'plain')
    if kind!='plain':
        st=rng.uniform(20,42); c=np.array(rng.choice([(.93,.78,.66),(.8,.8,.8),(.75,.86,.78)]),np.float32); f=rng.uniform(.45,1); L=np.zeros((h,w),np.uint8)
        if kind=='dots':
            for y in np.arange(st,h,st):
                for x in np.arange(st,w,st): cv2.circle(L,(int(x),int(y)),1,255,-1)
        else:
            for y in np.arange(st*rng.uniform(1,3),h,st): cv2.line(L,(0,int(y)),(w,int(y)),255,1)
            if kind=='grid':
                for x in np.arange(st,w,st): cv2.line(L,(int(x),0),(int(x),h),255,1)
        a=(L/255.*f)[...,None]; P=P*(1-a)+P*c*a
        if kind=='lined' and rng.random()<.5: x=int(w*rng.uniform(.06,.14)); cv2.line(P,(x,0),(x,h),(.62,.62,.93),1)
    pen=np.array(rng.choice([(.12,.1,.1),(.1,.1,.12),(.55,.2,.12),(.6,.25,.1),(.2,.18,.7),(.25,.45,.15)]),np.float32); o=rng.uniform(.8,1)
    if mood=='pencil' or (mood is None and rng.random()<.15): pen=np.array([.42]*3,np.float32); o=rng.uniform(.5,.85)
    allink=np.maximum(gm,om)/255.; 
    if mood=='pencil': allink=allink*np.clip(.8+.3*cv2.resize(R.randn(h//2,w//2).astype(np.float32),(w,h)),.3,1)
    a=(allink*o)[...,None]; P=P*(1-a)+pen*a
    # the photo
    tw,th=(H,W) if portrait else (W,H); persp={'tidy':.01,'tilt':.13}.get(mood,.05); full=rng.random()<.55
    src=np.float32([[0,0],[w,0],[w,h],[0,h]]); m=-rng.uniform(0,.03) if full else rng.uniform(.01,.09)
    dst=np.float32([[tw*(m+rng.uniform(0,persp)),th*(m+rng.uniform(0,persp))],[tw*(1-m-rng.uniform(0,persp)),th*(m+rng.uniform(0,persp))],[tw*(1-m-rng.uniform(0,persp)),th*(1-m-rng.uniform(0,persp))],[tw*(m+rng.uniform(0,persp)),th*(1-m-rng.uniform(0,persp))]])
    ang=math.radians(rng.uniform(-1,1)*{'tidy':1,'tilt':12}.get(mood,4)); c=np.float32([tw/2,th/2]); dst=((dst-c)@np.float32([[math.cos(ang),math.sin(ang)],[-math.sin(ang),math.cos(ang)]])+c).astype(np.float32); M=cv2.getPerspectiveTransform(src,dst)
    desk=np.ones((th,tw,3),np.float32)*np.array(rng.choice([(.2,.33,.5),(.1,.1,.12),(.55,.6,.65),(.3,.4,.45),(.8,.82,.85)]),np.float32); gr=cv2.resize(R.randn(th//6,3).astype(np.float32),(tw,th))[...,None]; desk=np.clip(desk*(1+.12*gr),0,1)
    on=cv2.warpPerspective(np.ones((h,w),np.float32),M,(tw,th),flags=cv2.INTER_LINEAR)[...,None]; X=cv2.warpPerspective(P.astype(np.float32),M,(tw,th),flags=cv2.INTER_AREA)*on+desk*(1-on)
    yy,xx=np.mgrid[0:th,0:tw].astype(np.float32); d=rng.uniform(0,6.28); lx=(xx/tw-.5)*math.cos(d)+(yy/th-.5)*math.sin(d); light=1+lx*rng.uniform(0,.55)
    if mood=='shadow' or rng.random()<.2:
        c0=rng.uniform(-.3,.3); d2=rng.uniform(0,6.28); s=(xx/tw-.5)*math.cos(d2)+(yy/th-.5)*math.sin(d2); light*=1-rng.uniform(.25,.55)/(1+np.exp(-(s-c0)*rng.uniform(12,120)))
    light*=rng.uniform(.25,.42) if mood=='dark' else rng.uniform(.6,1.05); X=X*light[...,None]*np.array([rng.uniform(.82,1),rng.uniform(.93,1),1],np.float32)
    bl=rng.uniform(1.6,2.8) if mood=='blur' else rng.uniform(0,1.1)
    if bl>.3: X=cv2.GaussianBlur(X,(0,0),bl)
    X=X+R.randn(*X.shape).astype(np.float32)*rng.uniform(.004,.02 if mood!='dark' else .045); X=(np.clip(X,0,1)*255).astype(np.uint8); X=cv2.imdecode(cv2.imencode('.jpg',X,[1,rng.randint(55,93)])[1],1)
    wm=lambda a:cv2.warpPerspective(a,M,(tw,th),flags=cv2.INTER_LINEAR); B=[]
    for k,x0,y0,x1,y1 in objs:
        q=cv2.perspectiveTransform(np.float32([[[x0,y0],[x1,y0],[x1,y1],[x0,y1]]]),M)[0]; a,b=q.min(0),q.max(0); a=np.clip(a,0,[tw,th]); b=np.clip(b,0,[tw,th])
        if min(b-a)>5: B.append([int(k),*[round(float(v),1) for v in (*a,*b)]])
    return X,wm(gm),wm(om),B
def flat(bgr):
    """evens out the light: how much darker than the paper around it, 0 to 1. The app does the same."""
    g=bgr.astype(np.float32)@np.float32([.114,.587,.299]); h,w=g.shape; s=cv2.resize(g,(w//4,h//4),interpolation=cv2.INTER_AREA); b=cv2.blur(cv2.dilate(s,np.ones((9,9))),(15,15)); b=cv2.resize(b,(w,h),interpolation=cv2.INTER_LINEAR); return np.clip((1-g/np.maximum(b,8))*1.6,0,1)
if __name__=='__main__':
    S=pickle.load(open('sketch.pkl','rb')); T=[]
    import time; t=time.time()
    for i,m in enumerate(['tidy','messy','touching','lined','grid','shadow','dark','tilt','blur','pencil','small','crowded']):
        rng=random.Random(i+50); X,g,o,B=make(S,'teach',rng,m); 
        for k,x0,y0,x1,y1 in B: cv2.rectangle(X,(int(x0),int(y0)),(int(x1),int(y1)),[(0,200,255),(0,0,255),(0,180,0),(255,0,255),(255,120,0)][k],2)
        c=np.zeros((768,1024,3),np.uint8); c[:min(768,X.shape[0]),:X.shape[1]]=X[:768]; cv2.putText(c,m,(10,30),0,1,(0,0,255),2); T.append(cv2.resize(c,(512,384)))
    print((time.time()-t)/12,'s each'); cv2.imwrite('pages.jpg',np.vstack([np.hstack(T[i:i+4]) for i in (0,4,8)]))
