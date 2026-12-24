# Loads the human sketches (Quick, Draw!, CC BY 4.0) and splits them for good: teaching, practice and sealed never share a sketch.
import json,pickle,zlib,numpy as np
KINDS=['face','house','star','zigzag','mushroom']; OTHER=['circle','square','triangle','line','squiggle','cloud','tree','flower','sun','fish','cat']
def part(k): h=zlib.crc32(k.encode())%20; return 'sealed' if h<4 else 'check' if h<6 else 'build' if h<7 else 'teach'
if __name__=='__main__':
    out={}
    for c in KINDS+OTHER:
        for l in open(f'qd/{c}.ndjson'):
            try: d=json.loads(l)
            except Exception: continue
            if not d['recognized']: continue
            L=out.setdefault((part(d['key_id']),c),[]); 
            if len(L)<(9000 if part(d['key_id'])=='teach' else 700): L.append((d['key_id'],[np.array(s,np.float32).T for s in d['drawing']]))
    pickle.dump(out,open('sketch.pkl','wb')); print({k:len(v) for k,v in out.items()})
