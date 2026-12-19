"""MakeHuman CC0 base mesh -> morphed body with joints/weights for the game's rig.
Units: metres, Y up, +Z forward, +X = character's left."""
import json, os, numpy as np
from glbio import qfrom,qmul,qinv,qrot
MH=os.environ.get('MH_DATA','/home/claude/src_assets/makehuman/makehuman/data')
JOINTS=['hips','spine','chest','upper','neck','head','clavL','shoulderL','elbowL','handL','clavR','shoulderR','elbowR','handR','thighL','kneeL','footL','toeL','thighR','kneeR','footR','toeR']
PARENT={'hips':None,'spine':'hips','chest':'spine','upper':'chest','neck':'upper','head':'neck','clavL':'upper','shoulderL':'clavL','elbowL':'shoulderL','handL':'elbowL','clavR':'upper','shoulderR':'clavR','elbowR':'shoulderR','handR':'elbowR','thighL':'hips','kneeL':'thighL','footL':'kneeL','toeL':'footL','thighR':'hips','kneeR':'thighR','footR':'kneeR','toeR':'footR'}
def load_obj():
    V=[];VT=[];F={};g=None
    for l in open(f'{MH}/3dobjs/base.obj'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): VT.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g=l[2:].strip()
        elif l.startswith('f '): F.setdefault(g,[]).append([tuple(int(y) for y in x.split('/')[:2]) for x in l.split()[1:]])
    return np.array(V),np.array(VT),F
def target(V,name,w=1.0):
    for l in open(f'{MH}/targets/{name}.target'):
        if l.startswith('#') or not l.strip(): continue
        i,x,y,z=l.split();V[int(i)]+=w*np.array([float(x),float(y),float(z)])
def jointof(b):
    s='L' if b.endswith('.L') else 'R' if b.endswith('.R') else ''
    n=b.split('.')[0]
    if n in('root','pelvis'): return 'hips'
    if n in('spine05','spine04'): return 'spine'
    if n=='spine03': return 'chest'
    if n in('spine02','spine01','breast'): return 'upper'
    if n.startswith('neck'): return 'neck'
    if n=='clavicle' or n=='shoulder01': return 'clav'+s
    if n.startswith('upperarm'): return 'shoulder'+s
    if n.startswith('lowerarm'): return 'elbow'+s
    if n=='wrist' or n.startswith('finger') or n.startswith('metacarpal'): return 'hand'+s
    if n.startswith('upperleg'): return 'thigh'+s
    if n.startswith('lowerleg'): return 'knee'+s
    if n=='foot': return 'foot'+s
    if n.startswith('toe'): return 'toe'+s
    return 'head'
def make(targets,height,grip=True):
    V,VT,F=load_obj()
    for n,w in targets: target(V,n,w)
    sk=json.load(open(f'{MH}/rigs/default.mhskel'));W=json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']
    H=lambda b,e='head':V[sk['joints'][sk['bones'][b][e]]].mean(0)
    body=sorted({i for f in F['body'] for i,_ in f});body=np.array(body)-1
    y0=V[body,1].min();s=height/(V[body,1].max()-y0)
    V=(V-[0,y0,0])*s
    # full weight matrices: own joints
    nv=len(V);WJ=np.zeros((nv,len(JOINTS)));FW={}
    for b,l in W.items():
        j=JOINTS.index(jointof(b))
        for i,w in l: WJ[i,j]+=w
        if b.startswith('finger'): FW[b]=l
    # smooth knee/elbow falloff is already in the MakeHuman weights; normalise
    WJ/=np.maximum(WJ.sum(1,keepdims=True),1e-9)
    if grip:
        for S in 'LR':
            wr=H('wrist.'+S);k2=H('finger2-1.'+S);k5=H('finger5-1.'+S);mid=H('finger3-1.'+S)
            axis=(k5-k2)/np.linalg.norm(k5-k2);fw=(mid-wr)/np.linalg.norm(mid-wr)
            palm=np.cross(axis,fw)
            # make sure curling goes towards the thumb/palm side
            th=H('finger1-3.'+S)-mid
            sg=1 if np.dot(np.cross(axis,fw),th)>0 else -1
            for f in range(2,6):
                for k,a in ((3,0.95),(2,1.45),(1,1.15)):   # distal first so parents carry children
                    bones=[f'finger{f}-{q}.{S}' for q in range(k,4)];p=H(f'finger{f}-{k}.{S}')
                    rot(V,bones,FW,p,axis*sg,a,sk)
            for k,a in ((3,0.5),(2,0.45),(1,0.25)):
                bones=[f'finger1-{q}.{S}' for q in range(k,4)];p=H(f'finger1-{k}.{S}');rot(V,bones,FW,p,axis*sg,a,sk)
    P={'hips':(H('upperleg01.L')+H('upperleg01.R'))/2*[0,1,1]}
    P['hips'][1]+=0.03*height/1.8;P['spine']=H('spine05','tail');P['chest']=H('spine03');P['upper']=H('spine02')
    P['neck']=H('neck01');P['head']=H('head')
    for S in 'LR':
        P['clav'+S]=H('clavicle.'+S);P['shoulder'+S]=H('upperarm01.'+S);P['elbow'+S]=H('lowerarm01.'+S);P['hand'+S]=H('wrist.'+S)
        P['thigh'+S]=H('upperleg01.'+S);P['knee'+S]=H('lowerleg01.'+S);P['foot'+S]=H('foot.'+S);P['toe'+S]=(H('toe2-1.'+S)+H('toe3-1.'+S))/2
        P['mid'+S]=(H('finger3-1.'+S));P['k2'+S]=H('finger2-1.'+S);P['k5'+S]=H('finger5-1.'+S)
    return dict(V=V,VT=VT,F=F,W=WJ,P=P,body=body,H=H)
def rot(V,bones,FW,p,axis,a,sk):
    w=np.zeros(len(V))
    for b in bones:
        for i,x in FW.get(b,[]): w[i]+=x
    for b in bones:                    # move the joint helper cubes too
        for e in('head','tail'):
            if e=='head' and b==bones[0]: continue
            w[sk['joints'][sk['bones'][b][e]]]=1
    idx=np.nonzero(w)[0];c,s=np.cos(a),np.sin(a);d=V[idx]-p
    r=d*c+np.cross(axis,d)*s+axis*(d@axis)[:,None]*(1-c);V[idx]+=(r-d)*w[idx,None].clip(0,1)
def bind(P):
    """World rotation of each joint in the mesh's A-pose, relative to the T-pose rig whose joints are axis aligned."""
    Q={'hips':np.array([0,0,0,1.])}
    I=np.array([0,0,0,1.])
    for j in('hips','spine','chest','upper','neck','head'): Q[j]=I
    for S,sx in(('L',1),('R',-1)):
        X=np.array([sx,0,0.]);Y=np.array([0,-1.,0])
        Q['clav'+S]=I
        Q['shoulder'+S]=qfrom(X,P['elbow'+S]-P['shoulder'+S]);Q['elbow'+S]=qfrom(X,P['hand'+S]-P['elbow'+S])
        # hand: X along fingers, knuckle line index->pinky points backwards (-Z) in T-pose, palms down
        fx=P['mid'+S]-P['hand'+S];fx/=np.linalg.norm(fx);kz=P['k2'+S]-P['k5'+S];kz-=fx*(kz@fx);kz/=np.linalg.norm(kz)
        m=np.stack([fx*sx,np.cross(kz,fx*sx),kz],1);Q['hand'+S]=mat2q(m)
        Q['thigh'+S]=qfrom(Y,P['knee'+S]-P['thigh'+S]);Q['knee'+S]=qfrom(Y,P['foot'+S]-P['knee'+S]);Q['foot'+S]=I;Q['toe'+S]=I
    return Q
def mat2q(m):
    t=np.trace(m)
    if t>0: s=np.sqrt(t+1)*2;return np.array([(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4])
    i=np.argmax(np.diag(m));j,k=(i+1)%3,(i+2)%3;s=np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2;q=np.zeros(4)
    q[i]=s/4;q[3]=(m[k,j]-m[j,k])/s;q[j]=(m[j,i]+m[i,j])/s;q[k]=(m[k,i]+m[i,k])/s;return q
def offsets(P,Q):
    """Local joint offsets of the axis-aligned rig."""
    return {j:(P[j] if PARENT[j] is None else qrot(qinv(Q[PARENT[j]]),P[j]-P[PARENT[j]])) for j in JOINTS}
