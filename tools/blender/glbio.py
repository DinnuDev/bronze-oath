"""Minimal GLB reader: node hierarchy + animation sampling (numpy only)."""
import json, struct, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(np.asarray(a,float),-1,0);bx,by,bz,bw=np.moveaxis(np.asarray(b,float),-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(q): return np.asarray(q,float)*np.array([-1,-1,-1,1.])
def qrot(q,v):
    q=np.asarray(q,float);v=np.asarray(v,float);u=q[...,:3];w=q[...,3:4]
    t=2*np.cross(u,v);return v+w*t+np.cross(u,t)
def qfrom(a,b):
    """shortest rotation taking direction a to b"""
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);w=1+a@b
    if w<1e-6: return np.array([0,0,1,0.])
    q=np.array([*c,w]);return q/np.linalg.norm(q)
class GLB:
    def __init__(s,path):
        b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.bin=b[28+n:]
        s.nodes=s.j['nodes'];s.name={x.get('name'):i for i,x in enumerate(s.nodes)}
        s.parent=[-1]*len(s.nodes)
        for i,x in enumerate(s.nodes):
            for c in x.get('children',[]): s.parent[c]=i
        s.order=[];st=[i for i,p in enumerate(s.parent) if p<0]
        while st:
            i=st.pop();s.order.append(i);st+=s.nodes[i].get('children',[])
        s.anims={a['name']:a for a in s.j.get('animations',[])}
    def acc(s,i):
        a=s.j['accessors'][i];v=s.j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);c=NC[a['type']];d=CT[a['componentType']]
        arr=np.frombuffer(s.bin,d,a['count']*c,o).reshape(a['count'],c).astype(float)
        if a.get('normalized'): arr=np.maximum(arr/np.iinfo(d).max,-1)
        return arr
    def rest(s):
        n=len(s.nodes);T=np.zeros((n,3));R=np.tile([0,0,0,1.],(n,1))
        for i,x in enumerate(s.nodes):
            T[i]=x.get('translation',[0,0,0]);R[i]=x.get('rotation',[0,0,0,1])
        return T,R
    def world(s,T,R):
        """T,R (...,nodes,k) local -> world"""
        WT=T.copy();WR=R.copy()
        for i in s.order:
            p=s.parent[i]
            if p>=0: WR[...,i,:]=qmul(WR[...,p,:],R[...,i,:]);WT[...,i,:]=WT[...,p,:]+qrot(WR[...,p,:],T[...,i,:])
        return WT,WR
    def sample(s,name,fps=30):
        a=s.anims[name];T0,R0=s.rest();dur=max(s.j['accessors'][x['input']]['max'][0] for x in a['samplers'])
        n=int(round(dur*fps))+1;t=np.minimum(np.arange(n)/fps,dur);T=np.tile(T0,(n,1,1));R=np.tile(R0,(n,1,1))
        for c in a['channels']:
            sm=a['samplers'][c['sampler']];ti=s.acc(sm['input'])[:,0];v=s.acc(sm['output']);nd=c['target']['node'];p=c['target']['path']
            if p=='scale': continue
            k=np.clip(np.searchsorted(ti,t,'right')-1,0,max(len(ti)-2,0));k2=np.minimum(k+1,len(ti)-1)
            f=np.where(ti[k2]>ti[k],(t-ti[k])/np.maximum(ti[k2]-ti[k],1e-9),0).clip(0,1)[:,None]
            if sm.get('interpolation')=='STEP': f=f*0
            A,B=v[k],v[k2]
            if p=='rotation':
                B=np.where((A*B).sum(-1,keepdims=True)<0,-B,B);q=A+(B-A)*f;R[:,nd]=q/np.linalg.norm(q,axis=-1,keepdims=True)
            else: T[:,nd]=A+(B-A)*f
        return t,T,R
